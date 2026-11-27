<?php
require_once __DIR__ . '/db_conn.php';
session_start();

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];
$db_conn = sc_pdo();
$db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

if ($method === "POST") {
    $data = json_decode(file_get_contents('php://input'), true);
try {
    if ($_SESSION['aff'] == "1") {
        $stmt = $db_conn->prepare("UPDATE gmrit SET isLoggedIn = '0' WHERE email = :email");
        $stmt->bindParam(':email',$_SESSION['myemail'] );
        $stmt->execute();
        echo json_encode(["status" => "success", "message" => " Logout Successfully", "storedSessions" => $_SESSION]);
    } else {
        $stmt = $db_conn->prepare("UPDATE non_gmrit SET isLoggedIn = '0' WHERE email = :email");
        $stmt->bindParam(':email', $_SESSION['myemail']);
        $stmt->execute();
        echo json_encode(["status" => "success", "message" => " Logout Successfully", "storedSessions" => $_SESSION]);
    }
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage();
}
}
$conn = null;
