<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/pw_common.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

// Database connection using PDO
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
    $userpostdata = json_decode(file_get_contents("php://input"));

    if (!$userpostdata || !isset($userpostdata->email, $userpostdata->password)) {
        echo json_encode(["status" => "error", "message" => "Invalid input data."]);
        exit();
    }

    $email = trim($userpostdata->email);
    $password = trim($userpostdata->password);
    // Debug logs

    // Function to check user in both tables
    function checkUser($db_conn, $table, $email, $password)
    {
        // find the account by email, then compare the password (bcrypt hash, or an old plain-text value)
        $stmt = $db_conn->prepare("SELECT * FROM $table WHERE email = :email");
        $stmt->bindParam(':email', $email);
        $stmt->execute();
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row || !sc_pw_check((string) $password, (string) ($row['pass'] ?? ''))) {
            return false;
        }
        // an old plain-text password is turned into a hash now that we know it is right
        if (!sc_pw_is_hash((string) $row['pass'])) {
            try { sc_pw_set($db_conn, $table, $row['email'], (string) $password); } catch (Throwable $e) { error_log('[password] upgrade failed: ' . $e->getMessage()); }
        }
        return $row;
    }

    // Check in gmrit table
    // slow down password guessing: 10 failed tries per address and email in 15 minutes
    $attemptFile = __DIR__ . '/admin_api/state/user_login_attempts.json';
    $attemptKey = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '-') . '|' . strtolower($email));
    $attempts = json_decode((string) @file_get_contents($attemptFile), true) ?: [];
    $recent = array_values(array_filter($attempts[$attemptKey] ?? [], fn($t) => $t > time() - 900));
    if (count($recent) >= 10) {
        echo json_encode(["status" => "error", "message" => "Too many attempts. Please try again in 15 minutes."]);
        exit();
    }
    $user = checkUser($db_conn, 'gmrit', $email, $password);
    if ($user) {
        session_regenerate_id(true); // a new session id at sign-in
        $_SESSION['userid'] = $user['id'];
        $aff = $user['affiliated'];
        $_SESSION['aff'] = $aff;
        $_SESSION['mobile'] = $user['mobile'];
        $_SESSION['myemail'] = $user['email'];
        $_SESSION['access'] = '1';
        $_SESSION['username'] = $user['username'];

        // $_SESSION['profilepic'] = $user['profilepic'];

        $stmt = $db_conn->prepare("UPDATE gmrit SET isLoggedIn = '1' WHERE email = :email");
        $stmt->bindParam(':email', $email);
        $stmt->execute();

        unset($user['pass']);
        echo json_encode(["status" => "success", "message" => "Logged in as Internal", "affiliated" => $aff, "gmruser" => $user, "loggedemail" => $user['email']]);
    } else {
        // Check in non_gmrit table
        $user = checkUser($db_conn, 'non_gmrit', $email, $password);

        if ($user) {
            $aff = $user['affiliated'];
            $_SESSION['aff'] = $aff;
            $_SESSION['userid'] = $user['id'];
            $_SESSION['mobile'] = $user['mobile'];
            $_SESSION['username'] = $user['username'];
            // $_SESSION['profilepic'] = $user['profilepic'];
            $_SESSION['accomodation'] = $user['accomodation'];
            $_SESSION['stepcone_id'] = $user['stepcone_id'];
            $_SESSION['paid_amount'] = $user['paid_amount'];

            $stmt = $db_conn->prepare("UPDATE non_gmrit SET isLoggedIn = '1' WHERE email = :email");
            $stmt->bindParam(':email', $email);
            $stmt->execute();
            $_SESSION['myemail'] = $user['email'];
            unset($user['pass']);
            echo json_encode(["status" => "success", "message" => "Logged in as External", "affiliated" =>  $aff, "nongmruser" => $user]);
        } else {
            $recent[] = time();
            $attempts[$attemptKey] = $recent;
            @file_put_contents($attemptFile, json_encode($attempts), LOCK_EX);
            echo json_encode(["status" => "error", "message" => "Invalid email or password, SignUp first"]);
        }
    }
} else {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
};
