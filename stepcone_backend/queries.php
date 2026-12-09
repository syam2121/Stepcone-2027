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
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}


if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $inputData = file_get_contents("php://input");
    $queryRaisedData = json_decode($inputData);

    if (json_last_error() !== JSON_ERROR_NONE) {
        echo json_encode(["status" => "error", "message" => "Invalid JSON data."]);
        exit();
    }

    $q_mail = $queryRaisedData->email;
    $q_query = $queryRaisedData->query;
    $q_name = $queryRaisedData->name;
    $q_mobile = $queryRaisedData->mobile;
    $query = "INSERT into queries (username, query, email,mobile) values (:username,:query,:email,:mobile)";
    $stmt = $db_conn->prepare($query);
    // $stmt = $db_conn->prepare("INSERT into queries (username, query, email, mobile) values (:name, :query, :email, :mobile)");
    $stmt->bindParam(':username', $q_name);
    $stmt->bindParam(':query', $q_query);
    $stmt->bindParam(':email', $q_mail);
    $stmt->bindParam(':mobile', $q_mobile);
    $result = $stmt->execute();


    if ($result) {
        echo json_encode(["status" => "success", "message" => "Query Raised Successfully."]);
    } else {
        echo json_encode(["status" => "error", "message" => "Failed to raise query."]);
    }
}
