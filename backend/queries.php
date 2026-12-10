<?php
require_once __DIR__ . '/db_conn.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $sessionEmail = isset($_SESSION['myemail']) ? trim((string) $_SESSION['myemail']) : '';
    if ($sessionEmail === '') {
        http_response_code(401);
        echo json_encode(["status" => "error", "message" => "Login required to view your help desk tickets."]);
        exit();
    }
    $stmt = $db_conn->prepare("SELECT * FROM queries WHERE email = :email ORDER BY id DESC LIMIT 50");
    $stmt->execute([':email' => $sessionEmail]);
    echo json_encode(["status" => "success", "tickets" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    exit();
}

if ($method === 'POST') {
    // only a signed-in student can ask; name and email come from the session, not from the request
    $q_mail = (string) ($_SESSION['myemail'] ?? '');
    $q_name = (string) ($_SESSION['username'] ?? '');
    if ($q_mail === '') {
        echo json_encode(["status" => "error", "message" => "Please sign in to send a question."]);
        exit();
    }
    $queryRaisedData = json_decode((string) file_get_contents("php://input"), true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($queryRaisedData)) {
        echo json_encode(["status" => "error", "message" => "Invalid JSON data."]);
        exit();
    }
    $q_query = trim((string) ($queryRaisedData['query'] ?? ''));
    $q_mobile = preg_replace('/\D+/', '', (string) ($queryRaisedData['mobile'] ?? ''));
    $q_category = trim((string) ($queryRaisedData['category'] ?? 'General'));
    $q_subject = trim((string) ($queryRaisedData['subject'] ?? ''));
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

    $cols = [];
    try {
        $cols = $db_conn->query("SHOW COLUMNS FROM queries")->fetchAll(PDO::FETCH_COLUMN);
    } catch (PDOException $e) {
        $cols = [];
    }

    $insertCols = ['username', 'query', 'email', 'mobile'];
    $params = [
        ':username' => $q_name,
        ':query' => $q_query,
        ':email' => $q_mail,
        ':mobile' => $q_mobile,
    ];
    if (in_array('category', $cols, true)) {
        $insertCols[] = 'category';
        $params[':category'] = substr($q_category !== '' ? $q_category : 'General', 0, 60);
    }
    if (in_array('subject', $cols, true)) {
        $insertCols[] = 'subject';
        $params[':subject'] = substr($q_subject, 0, 150);
    }
    if (in_array('status', $cols, true)) {
        $insertCols[] = 'status';
        $params[':status'] = '0';
    }

    $placeholders = array_map(fn($c) => ':' . $c, $insertCols);
    $sql = "INSERT INTO queries (" . implode(', ', $insertCols) . ") VALUES (" . implode(', ', $placeholders) . ")";
    $stmt = $db_conn->prepare($sql);
    $result = $stmt->execute($params);

    if ($result) {
        echo json_encode([
            "status" => "success",
            "message" => "Query Raised Successfully.",
            "ticketId" => (int) $db_conn->lastInsertId(),
        ]);
    } else {
        echo json_encode(["status" => "error", "message" => "Failed to raise query."]);
    }
}
