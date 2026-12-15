<?php
// Public, read-only: each active student council member's referral code (shown on their Event Monitors card).
// Only names, photos and codes; never PINs or counts.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/referrals.php';
header('Content-Type: application/json');
header('Cache-Control: public, max-age=300');
try {
    $db = sc_pdo();
    sc_ref_schema($db);
    $out = [];
    foreach ($db->query('SELECT name, photo, code FROM council_members WHERE active = 1 ORDER BY id') as $r) {
        $out[] = ['name' => $r['name'], 'photo' => $r['photo'], 'code' => sc_ref_fmt($r['code'])];
    }
    echo json_encode(['ok' => true, 'codes' => $out]);
} catch (Throwable $e) {
    error_log('referral_codes: ' . $e->getMessage());
    echo json_encode(['ok' => false, 'codes' => []]);
}
