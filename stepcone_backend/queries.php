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
    // only a signed-in student can ask; name and email come from the session, not from the request
    $q_mail = (string) ($_SESSION['myemail'] ?? '');
    $q_name = (string) ($_SESSION['username'] ?? '');
    if ($q_mail === '') {
        echo json_encode(["status" => "error", "message" => "Please sign in to send a question."]);
        exit();
    }
    $queryRaisedData = json_decode(file_get_contents("php://input"));
    if (json_last_error() !== JSON_ERROR_NONE || !is_object($queryRaisedData)) {
        echo json_encode(["status" => "error", "message" => "Invalid JSON data."]);
        exit();
    }
    $q_query = trim((string) ($queryRaisedData->query ?? ''));
    $q_mobile = preg_replace('/\D+/', '', (string) ($queryRaisedData->mobile ?? ''));
    if ($q_query === '' || mb_strlen($q_query) > 1000) {
        echo json_encode(["status" => "error", "message" => "Please write your question (up to 1000 characters)."]);
        exit();
    }
    if (!preg_match('/^[6-9][0-9]{9}$/', $q_mobile)) {
        echo json_encode(["status" => "error", "message" => "Enter a 10-digit mobile number."]);
        exit();
    }
    // one question per student every 10 minutes, and a ceiling per network, checked on the server
    require_once __DIR__ . '/utils/rate_limit.php';
    [$allowed, $wait] = sc_rl_hit([
        ['query_email', sc_rl_key($q_mail), 1, 600],
        ['query_ip', sc_rl_key((string) ($_SERVER['REMOTE_ADDR'] ?? '0')), 60, 3600],
    ]);
    if (!$allowed) {
        http_response_code(429);
        echo json_encode(["status" => "error", "message" => "You can send one question every 10 minutes. Please try again in " . ceil($wait / 60) . " minute(s)."]);
        exit();
    }
    $query = "INSERT into queries (username, query, email,mobile) values (:username,:query,:email,:mobile)";
    $stmt = $db_conn->prepare($query);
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
