<?php
require_once __DIR__ . '/db_conn.php';
session_start();

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);



    // Function to check user in both tables
    function isloggedin($db_conn, $table, $email)
    {
        $query = "SELECT * FROM $table WHERE email = :email";
        $stmt = $db_conn->prepare($query);
        $stmt->bindParam(':email', $email);
        $stmt->execute();
        return $stmt->fetch(PDO::FETCH_ASSOC); // Returns user data or false
    }

    // Check in gmrit table
    if ($_SESSION['aff'] == '1') {

        $user = isloggedin($db_conn, 'gmrit', $_SESSION['myemail']);
        if ($user['isLoggedIn'] == '1') {
            echo json_encode(['isLoggedIn' => '1']);
        } else {
            echo json_encode(['isLoggedIn' => '0']);
        }
    } else {

        $user = isloggedin($db_conn, 'non_gmrit', $_SESSION['myemail']);
        if ($user['isLoggedIn'] == '1') {

            echo json_encode(['isLoggedIn' => '1', 'accomodation' => $user['accomodation']]);
        } else {
            echo json_encode(['isLoggedIn' => '0', 'accomodation' =>$user['accomodation']]);
        }
    }
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage();
}

$conn = null;
