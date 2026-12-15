<?php
// Public: checks a bulk registration before payment and returns the server's price.
// POST JSON {college, coordinatorName, coordinatorEmail, coordinatorMobile, package: "pass"|"stay", students:[...]}
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/bulk_reg.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); echo json_encode(['ok' => false, 'error' => 'POST only']); exit; }
$in = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($in)) { echo json_encode(['ok' => false, 'error' => 'Nothing was sent.']); exit; }
if (!sc_bulk_open()) { echo json_encode(['ok' => false, 'error' => 'Bulk registration is closed right now.']); exit; }
try {
    $db = sc_bulk_pdo();
    [$coord, $cErr] = sc_bulk_clean_coordinator($in);
    [$students, $sErr] = sc_bulk_clean_students($db, (array) ($in['students'] ?? []));
    [$refCode, $refErr] = sc_bulk_referral($db, $in);
    $stay = ($in['package'] ?? '') === 'stay';
    $q = sc_bulk_quote(count($students), $stay);
    $errors = array_merge($cErr ? ['Please fill: ' . implode(', ', $cErr)] : [], $refErr ? [$refErr] : [], $sErr, (!$sErr && !$q['ok']) ? [$q['error']] : []);
    echo json_encode(['ok' => !$errors, 'errors' => $errors, 'quote' => $q, 'count' => count($students)]);
} catch (Throwable $e) {
    error_log('bulk_check: ' . $e->getMessage());
    echo json_encode(['ok' => false, 'errors' => ['The server could not check the list right now. Please try again in a minute.']]);
}
