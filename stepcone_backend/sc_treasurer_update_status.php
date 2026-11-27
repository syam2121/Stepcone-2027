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
    $transId = $data->TransId;

    if (!$transId) {
        echo json_encode(["status" => "error", "message" => "TransId required."]);
        exit();
    }

    try {
        $updated = false;

        // Try 'events'
        $stmt = $db_conn->prepare("UPDATE events SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt->execute([':tid' => $transId]);
        if ($stmt->rowCount() > 0) $updated = true;

        // Try 'non_gmrit'
        $stmt2 = $db_conn->prepare("UPDATE non_gmrit SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt2->execute([':tid' => $transId]);
        if ($stmt2->rowCount() > 0) $updated = true;
        
        // Try 'gmrit'
        $stmt3 = $db_conn->prepare("UPDATE gmrit SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt3->execute([':tid' => $transId]);
        if ($stmt3->rowCount() > 0) $updated = true;

        if ($updated) {
            // record every manual approval in the admin audit log
            @file_put_contents(__DIR__ . '/admin_api/state/audit.log',
                date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . ' TREASURER_APPROVE ' . preg_replace('/[^A-Za-z0-9_.-]/', '', (string) $transId) . "
",
                FILE_APPEND | LOCK_EX);
            echo json_encode(["status" => "success", "message" => "Transaction updated to success."]);
        } else {
            echo json_encode(["status" => "error", "message" => "Transaction ID not found."]);
        }

    } catch (Exception $e) {
        error_log('sc_treasurer_update_status: ' . $e->getMessage());
        echo json_encode(["status" => "error", "message" => "Could not update the transaction."]);
    }
}
?>
