<?php
// Public, read-only: is this referral code valid? Used by the sign-up form to confirm a code as it is typed.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/referrals.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');

$code = sc_ref_norm($_GET['code'] ?? '');
if (strlen($code) !== 4) { echo json_encode(['valid' => false]); exit; }
try {
    $db = sc_pdo();
    sc_ref_schema($db);
    $m = sc_ref_find($db, $code);
    echo json_encode($m ? ['valid' => true, 'name' => $m['name'], 'code' => sc_ref_fmt($m['code'])] : ['valid' => false]);
} catch (Throwable $e) {
    error_log('referral_check: ' . $e->getMessage());
    echo json_encode(['valid' => false, 'error' => 'unavailable']);
}
