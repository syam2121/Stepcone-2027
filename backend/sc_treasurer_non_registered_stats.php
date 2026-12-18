<?php
require_once __DIR__ . '/db_conn.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== "POST") {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit;
}

$data = json_decode(file_get_contents("php://input"));
$eventName = trim((string) ($data->event ?? ''));
if ($eventName === '') {
    echo json_encode(["status" => "error", "message" => "Event name required."]);
    exit;
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    if ($eventName === 'Global') {
        $query = "
            SELECT branch, term, COUNT(*) AS count
            FROM gmrit
            WHERE email NOT IN (
                SELECT email FROM events
                WHERE TransStatus = 'success' AND (Affiliated = '1' OR Affiliated = 1)
            )
            GROUP BY branch, term
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->execute();
    } else {
        $query = "
            SELECT branch, term, COUNT(*) AS count
            FROM gmrit
            WHERE email NOT IN (
                SELECT email FROM events
                WHERE Eventname = :event AND TransStatus = 'success' AND (Affiliated = '1' OR Affiliated = 1)
            )
            GROUP BY branch, term
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->execute([':event' => $eventName]);
    }
    echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
} catch (Throwable $e) {
    error_log('sc_treasurer_non_registered_stats: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load non-registered stats."]);
}
