<?php
require_once __DIR__ . '/db_conn.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);



$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
    $userpostdata = json_decode(file_get_contents("php://input"));

    if (!$userpostdata || !isset($userpostdata->email)) {
        echo json_encode(["status" => "error", "message" => "Invalid input data."]);
        exit();
    }

    // only the signed-in student's own account; the email in the request is ignored
    $email = (string) ($_SESSION['myemail'] ?? '');
    if ($email === '') {
        echo json_encode(["status" => "error", "message" => "Please sign in first."]);
        exit();
    }

    try {
        $db_conn = sc_pdo();
        $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    } catch (PDOException $e) {
        error_log("Database connection failed: " . $e->getMessage());
        die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
    }




    function checkUser($db_conn, $table, $email)
    {
        $query = "SELECT accomodation FROM $table WHERE email = :email";
        $stmt = $db_conn->prepare($query);
        $stmt->bindParam(':email', $email);
        $stmt->execute();
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    $accomodation =  checkUser($db_conn, 'non_gmrit', $email);
    if (isset($accomodation)) {

        // echo $accomodation;
        echo json_encode(['accomodation' => $accomodation]);
    } else {
        echo json_encode(['accomodation' => "no data found"]);
    }
}
