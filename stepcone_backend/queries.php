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

    if (json_last_error() !== JSON_ERROR_NONE || !is_object($queryRaisedData)) {
        echo json_encode(["status" => "error", "message" => "Invalid JSON data."]);
        exit();
    }

    $q_mail = trim((string) ($queryRaisedData->email ?? ''));
    $q_query = trim((string) ($queryRaisedData->query ?? ''));
    $q_name = trim((string) ($queryRaisedData->name ?? 'Guest User'));
    $q_mobile = trim((string) ($queryRaisedData->mobile ?? ''));

    if ($q_name === '') $q_name = 'Guest User';
    if ($q_mail === '' || !filter_var($q_mail, FILTER_VALIDATE_EMAIL)) {
        echo json_encode(["status" => "error", "message" => "Please enter a valid email address."]);
        exit();
    }
    if ($q_query === '') {
        echo json_encode(["status" => "error", "message" => "Please enter your question."]);
        exit();
    }

    $query = "INSERT INTO queries (username, query, email, mobile) VALUES (:username, :query, :email, :mobile)";
    $stmt = $db_conn->prepare($query);
    $stmt->bindParam(':username', $q_name);
    $stmt->bindParam(':query', $q_query);
    $stmt->bindParam(':email', $q_mail);
    $stmt->bindParam(':mobile', $q_mobile);
    $result = $stmt->execute();

    if ($result) {
        $ticketId = (int) $db_conn->lastInsertId();
        echo json_encode([
            "status" => "success",
            "ticketId" => $ticketId,
            "message" => $ticketId > 0 ? "Ticket #$ticketId raised successfully." : "Query raised successfully."
        ]);
    } else {
        echo json_encode(["status" => "error", "message" => "Failed to raise query."]);
    }
}
