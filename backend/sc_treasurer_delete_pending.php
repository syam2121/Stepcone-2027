<?php
require_once __DIR__ . '/db_conn.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
// Admin/treasurer only: stops here without a valid admin or treasurer login token.
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit();
}

$data = json_decode(file_get_contents("php://input"));
$transId = trim((string) ($data->TransId ?? ''));
$type = trim((string) ($data->Type ?? ''));

if ($transId === '') {
    echo json_encode(["status" => "error", "message" => "TransId required."]);
    exit();
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $deletedEvents = 0;
    $clearedPasses = 0;

    // 1. Delete unpaid/pending/failed event registration rows ONLY (never touches 'success' or '1').
    if ($type === '' || strcasecmp($type, 'Event') === 0) {
        $stmt = $db_conn->prepare(
            "DELETE FROM events
             WHERE TransId = :tid
               AND LOWER(TRIM(COALESCE(TransStatus, ''))) NOT IN ('success', '1')"
        );
        $stmt->execute([':tid' => $transId]);
        $deletedEvents = $stmt->rowCount();
    }

    // 2. For General Passes (non_gmrit / gmrit), CLEAR the pending transaction fields instead of
    // deleting the student's login account. Never touches confirmed paid rows.
    if ($type === '' || strcasecmp($type, 'Package') === 0) {
        $stmt2 = $db_conn->prepare(
            "UPDATE non_gmrit
             SET TransId = NULL, TransStatus = NULL, paid_amount = '0'
             WHERE TransId = :tid
               AND LOWER(TRIM(COALESCE(TransStatus, ''))) NOT IN ('success', '1')"
        );
        $stmt2->execute([':tid' => $transId]);
        $clearedPasses += $stmt2->rowCount();

        $stmt3 = $db_conn->prepare(
            "UPDATE gmrit
             SET TransId = NULL, TransStatus = NULL
             WHERE TransId = :tid
               AND LOWER(TRIM(COALESCE(TransStatus, ''))) NOT IN ('success', '1')"
        );
        $stmt3->execute([':tid' => $transId]);
        $clearedPasses += $stmt3->rowCount();
    }

    $total = $deletedEvents + $clearedPasses;
    if ($total > 0) {
        $safeTid = preg_replace('/[^A-Za-z0-9_.-]/', '', $transId);
        @file_put_contents(
            __DIR__ . '/admin_api/state/audit.log',
            date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . " TREASURER_DELETE_PENDING {$safeTid} events={$deletedEvents} passes={$clearedPasses}\n",
            FILE_APPEND | LOCK_EX
        );
        $parts = [];
        if ($deletedEvents > 0) $parts[] = "deleted {$deletedEvents} event row" . ($deletedEvents === 1 ? '' : 's');
        if ($clearedPasses > 0) $parts[] = "cleared {$clearedPasses} pending pass attempt" . ($clearedPasses === 1 ? '' : 's') . " (account kept)";
        echo json_encode([
            "status" => "success",
            "message" => "Removed pending transaction {$transId}: " . implode(', ', $parts) . ".",
            "deletedEvents" => $deletedEvents,
            "clearedPasses" => $clearedPasses,
        ]);
    } else {
        echo json_encode([
            "status" => "error",
            "message" => "No pending/failed rows found for this Transaction ID (confirmed paid rows cannot be deleted here).",
        ]);
    }
} catch (Throwable $e) {
    error_log('sc_treasurer_delete_pending: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not delete pending transaction."]);
}
