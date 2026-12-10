<?php
require_once __DIR__ . '/db_conn.php';
session_start();

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');
ini_set('display_errors', '0');

if (empty($_SESSION['myemail'])) {
    echo json_encode(['isLoggedIn' => '0']);
    exit();
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    function isloggedin($db_conn, $table, $email)
    {
        $query = "SELECT isLoggedIn" . ($table === 'non_gmrit' ? ", accomodation" : "") . " FROM $table WHERE email = :email LIMIT 1";
        $stmt = $db_conn->prepare($query);
        $stmt->bindParam(':email', $email);
        $stmt->execute();
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    $aff = (string) ($_SESSION['aff'] ?? '1');
    $email = (string) $_SESSION['myemail'];

    if ($aff === '1') {
        $user = isloggedin($db_conn, 'gmrit', $email);
        echo json_encode([
            'isLoggedIn' => ($user && ($user['isLoggedIn'] ?? '0') == '1') ? '1' : '0',
        ]);
    } else {
        $user = isloggedin($db_conn, 'non_gmrit', $email);
        echo json_encode([
            'isLoggedIn' => ($user && ($user['isLoggedIn'] ?? '0') == '1') ? '1' : '0',
            'accomodation' => $user['accomodation'] ?? null,
        ]);
    }
} catch (PDOException $e) {
    error_log('isloggedin error: ' . $e->getMessage());
    echo json_encode(['isLoggedIn' => '0']);
}
