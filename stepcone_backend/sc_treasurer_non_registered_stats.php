<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");

session_start();

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die(json_encode(["status" => "error", "message" => "Connection failed."]));
}

if ($_SERVER['REQUEST_METHOD'] === "POST") {
    $data = json_decode(file_get_contents("php://input"));
    $eventName = $data->event;

    if (!$eventName) {
        echo json_encode(["status" => "error", "message" => "Event name required."]);
        exit();
    }

    try {
        // Get non-registered students stats
        // Logic: All GMRIT students - Registered students for this event
        
        $query = "
            SELECT branch, term, COUNT(*) as count
            FROM gmrit 
            WHERE email NOT IN (
                SELECT email FROM events 
                WHERE Eventname = :event 
                AND TransStatus = 'success'
                AND (Affiliated = '1' OR Affiliated = 1)
            )
            GROUP BY branch, term
        ";

        $stmt = $db_conn->prepare($query);
        $stmt->execute([':event' => $eventName]);
        $stats = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["status" => "success", "data" => $stats]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
