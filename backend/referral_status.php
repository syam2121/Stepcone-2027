<?php
// A council member checks their own progress with the referral code + 4-digit PIN.
// Returns only what the member needs: counts and the names/colleges of the people they referred (no emails/phones).
// 5 wrong PINs lock that code for 10 minutes.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/referrals.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') exit;

function ref_fail(string $msg, int $code = 200): void { http_response_code($code); echo json_encode(['ok' => false, 'error' => $msg]); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') ref_fail('Send the code and PIN with POST.', 405);

$in = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($in)) $in = $_POST;
$code = sc_ref_norm($in['code'] ?? '');
$pin = preg_replace('/\D/', '', (string) ($in['pin'] ?? ''));
if (strlen($code) !== 4 || strlen($pin) !== 4) ref_fail('Enter your 4-digit referral code and your 4-digit PIN.');

try {
    $db = sc_pdo();
    sc_ref_schema($db);
    $st = $db->prepare('SELECT * FROM council_members WHERE code = ? AND active = 1');
    $st->execute([$code]);
    $m = $st->fetch(PDO::FETCH_ASSOC);
    // same message for "no such code" and "wrong PIN": the page does not reveal which codes exist
    if (!$m) ref_fail('That code and PIN do not match.');
    if ($m['locked_until'] && strtotime($m['locked_until']) > time()) {
        ref_fail('Too many wrong PINs. Try again in ' . max(1, (int) ceil((strtotime($m['locked_until']) - time()) / 60)) . ' minute(s).', 429);
    }
    if (!hash_equals((string) $m['pin'], $pin)) {
        $fails = (int) $m['fail_count'] + 1;
        if ($fails >= 5) $db->prepare('UPDATE council_members SET fail_count = 0, locked_until = DATE_ADD(NOW(), INTERVAL 10 MINUTE) WHERE id = ?')->execute([$m['id']]);
        else $db->prepare('UPDATE council_members SET fail_count = ? WHERE id = ?')->execute([$fails, $m['id']]);
        ref_fail('That code and PIN do not match.');
    }
    $db->prepare('UPDATE council_members SET fail_count = 0, locked_until = NULL, last_seen = NOW(), views = views + 1 WHERE id = ?')->execute([$m['id']]);

    $counts = sc_ref_counts($db);
    $mine = $counts[$m['code']] ?? ['external' => 0, 'gmrit' => 0];
    $ext = 0;
    foreach ($counts as $c) $ext += $c['external'];
    $rows = $db->prepare('SELECT name, college, affiliated, created FROM referrals WHERE code = ? ORDER BY id DESC LIMIT 500');
    $rows->execute([$m['code']]);
    // leaderboard position among active members by external referrals
    $rank = 1;
    foreach ($db->query('SELECT code FROM council_members WHERE active = 1') as $o) {
        if ($o['code'] !== $m['code'] && ($counts[$o['code']]['external'] ?? 0) > $mine['external']) $rank++;
    }
    echo json_encode([
        'ok' => true,
        'member' => ['name' => $m['name'], 'designation' => $m['designation'], 'photo' => $m['photo'], 'code' => sc_ref_fmt($m['code']), 'target' => (int) $m['target']],
        'external' => $mine['external'],
        'gmrit' => $mine['gmrit'],
        'rank' => $rank,
        'overall' => ['target' => sc_ref_overall_target($db), 'external' => $ext],
        'referrals' => $rows->fetchAll(PDO::FETCH_ASSOC),
    ]);
} catch (Throwable $e) {
    error_log('referral_status: ' . $e->getMessage());
    ref_fail('The server could not load this right now. Please try again in a moment.', 503);
}
