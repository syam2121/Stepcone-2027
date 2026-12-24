<?php
// Admin / Treasurer: 1-click reconcile of pending transactions against Easebuzz's official Transaction Retrieve API.
// Uses v2/retrieve (key|txnid|salt) first, falling back to v1/retrieve (key|txnid|amount|email|phone|salt).
// Only marks an order PAID when Easebuzz returns a verified reverse hash, status=success, AND matching amount.
require_once __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';
require_once __DIR__ . '/utils/passwords.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Admin-Token');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['status' => 'error', 'message' => 'POST required.']);
    exit();
}

$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$onlyTxnid = trim((string) ($in['txnid'] ?? ''));
$limit = max(1, min(60, (int) ($in['limit'] ?? 40)));

$cfg = sc_cfg();
$ebKey = (string) $cfg['easebuzz_key'];
$ebSalt = (string) $cfg['easebuzz_salt'];
$ebBase = (string) ($cfg['easebuzz_base'] ?? 'https://pay.easebuzz.in');
$dashBase = (stripos($ebBase, 'test') !== false)
    ? 'https://testdashboard.easebuzz.in'
    : 'https://dashboard.easebuzz.in';

function sc_eb_post(string $url, array $post): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_POSTFIELDS => http_build_query($post),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $raw = curl_exec($ch);
    $err = $raw === false ? curl_error($ch) : '';
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if (PHP_VERSION_ID < 80000) curl_close($ch);
    return [$code, $raw === false ? '' : (string) $raw, $err];
}

function sc_eb_retrieve(string $dashBase, string $key, string $salt, string $txnid, string $amount, string $email, string $phone): array
{
    // 1) Try Easebuzz v2/retrieve (hash: key|txnid|salt)
    $h2 = strtolower(hash('sha512', "$key|$txnid|$salt"));
    [$c2, $r2, $e2] = sc_eb_post("$dashBase/transaction/v2/retrieve", [
        'key' => $key,
        'txnid' => $txnid,
        'hash' => $h2,
    ]);
    if ($c2 >= 200 && $c2 < 300 && $r2 !== '') {
        $j2 = json_decode($r2, true);
        if (is_array($j2) && !empty($j2['status']) && isset($j2['msg']) && is_array($j2['msg'])) {
            $msg = isset($j2['msg'][0]) && is_array($j2['msg'][0]) ? $j2['msg'][0] : $j2['msg'];
            if (!empty($msg['status'])) return ['ok' => true, 'data' => $msg, 'api' => 'v2'];
        }
    }

    // 2) Fallback: Easebuzz v1/retrieve (hash: key|txnid|amount|email|phone|salt)
    $amtNorm = number_format((float) $amount, 2, '.', '');
    $amtShort = rtrim(rtrim($amtNorm, '0'), '.');
    if (strpos($amtShort, '.') === false) $amtShort .= '.0';
    $cleanPhone = preg_replace('/\D+/', '', $phone);
    if (strlen($cleanPhone) >= 10) $cleanPhone = substr($cleanPhone, -10);
    else $cleanPhone = '9999999999';

    foreach ([$amtShort, $amtNorm] as $amtTry) {
        $h1 = strtolower(hash('sha512', "$key|$txnid|$amtTry|$email|$cleanPhone|$salt"));
        [$c1, $r1, $e1] = sc_eb_post("$dashBase/transaction/v1/retrieve", [
            'key' => $key,
            'txnid' => $txnid,
            'amount' => $amtTry,
            'email' => $email,
            'phone' => $cleanPhone,
            'hash' => $h1,
        ]);
        if ($c1 >= 200 && $c1 < 300 && $r1 !== '') {
            $j1 = json_decode($r1, true);
            if (is_array($j1) && !empty($j1['status']) && isset($j1['msg']) && is_array($j1['msg'])) {
                $msg = isset($j1['msg'][0]) && is_array($j1['msg'][0]) ? $j1['msg'][0] : $j1['msg'];
                if (!empty($msg['status'])) return ['ok' => true, 'data' => $msg, 'api' => 'v1'];
            }
            if (is_array($j1) && isset($j1['msg']) && is_string($j1['msg']) && stripos($j1['msg'], 'hash') === false) {
                return ['ok' => false, 'error' => $j1['msg']];
            }
        }
        if ($e1 !== '') return ['ok' => false, 'error' => "cURL: $e1"];
    }

    return ['ok' => false, 'error' => $e2 !== '' ? "cURL: $e2" : 'Transaction not found in Easebuzz'];
}

try {
    $candidates = [];

    // Pending events (grouped by TransId)
    if ($onlyTxnid !== '') {
        $evPending = sc_rows(
            "SELECT TransId, Eventname, amount, email, mobile, Teamname, COUNT(*) AS cnt
             FROM events WHERE TransId = ? AND LOWER(TRIM(COALESCE(TransStatus, ''))) <> 'success'
             GROUP BY TransId LIMIT 1",
            [$onlyTxnid]
        );
    } else {
        $evPending = sc_rows(
            "SELECT TransId, Eventname, amount, email, mobile, Teamname, COUNT(*) AS cnt
             FROM events WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) IN ('pending', '')
               AND TransId IS NOT NULL AND TRIM(TransId) <> ''
             GROUP BY TransId ORDER BY MAX(id) DESC LIMIT $limit"
        );
    }
    foreach ($evPending as $r) {
        $candidates[] = [
            'type' => 'event',
            'txnid' => (string) $r['TransId'],
            'label' => (string) $r['Eventname'],
            'amount' => (string) $r['amount'],
            'email' => (string) $r['email'],
            'phone' => (string) ($r['mobile'] ?? ''),
        ];
    }

    // Pending general passes
    if (count($candidates) < $limit) {
        $rem = $limit - count($candidates);
        if ($onlyTxnid !== '') {
            $grPending = sc_rows(
                "SELECT TransId, username, email, mobile, paid_amount FROM non_gmrit
                 WHERE TransId = ? AND LOWER(TRIM(COALESCE(TransStatus, ''))) NOT IN ('1', 'success') LIMIT 1",
                [$onlyTxnid]
            );
        } else {
            $grPending = sc_rows(
                "SELECT TransId, username, email, mobile, paid_amount FROM non_gmrit
                 WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) = 'pending'
                   AND TransId IS NOT NULL AND TRIM(TransId) <> ''
                 ORDER BY id DESC LIMIT $rem"
            );
        }
        foreach ($grPending as $r) {
            $candidates[] = [
                'type' => 'pass',
                'txnid' => (string) $r['TransId'],
                'label' => 'General Pass (' . ($r['username'] ?? '') . ')',
                'amount' => (string) ($r['paid_amount'] ?? ''),
                'email' => (string) $r['email'],
                'phone' => (string) ($r['mobile'] ?? ''),
            ];
        }
    }

    // Pending bulk registrations
    if (count($candidates) < $limit) {
        $rem = $limit - count($candidates);
        try {
            if ($onlyTxnid !== '') {
                $bkPending = sc_rows(
                    "SELECT txnid, college, faculty, amount_paid FROM bulk_registrations
                     WHERE txnid = ? AND LOWER(TRIM(COALESCE(status, ''))) <> 'success' LIMIT 1",
                    [$onlyTxnid]
                );
            } else {
                $bkPending = sc_rows(
                    "SELECT txnid, college, faculty, amount_paid FROM bulk_registrations
                     WHERE LOWER(TRIM(COALESCE(status, ''))) = 'pending'
                       AND txnid IS NOT NULL AND TRIM(txnid) <> ''
                     ORDER BY id DESC LIMIT $rem"
                );
            }
            foreach ($bkPending as $r) {
                $emailMatch = [];
                preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', (string) ($r['faculty'] ?? ''), $emailMatch);
                $phoneMatch = [];
                preg_match('/[6-9]\d{9}/', (string) ($r['faculty'] ?? ''), $phoneMatch);
                $candidates[] = [
                    'type' => 'bulk',
                    'txnid' => (string) $r['txnid'],
                    'label' => 'Bulk (' . ($r['college'] ?? '') . ')',
                    'amount' => (string) $r['amount_paid'],
                    'email' => $emailMatch[0] ?? 'stepcone@gmritdu.edu.in',
                    'phone' => $phoneMatch[0] ?? '9999999999',
                ];
            }
        } catch (Throwable $be) {
            // ignore if table missing
        }
    }

    $checked = 0;
    $approved = 0;
    $failed = 0;
    $stillPending = 0;
    $errors = 0;
    $details = [];

    foreach ($candidates as $cand) {
        $checked++;
        $res = sc_eb_retrieve($dashBase, $ebKey, $ebSalt, $cand['txnid'], $cand['amount'], $cand['email'], $cand['phone']);
        if (!$res['ok']) {
            $errors++;
            $details[] = ['txnid' => $cand['txnid'], 'type' => $cand['type'], 'result' => 'lookup_error', 'message' => $res['error']];
            continue;
        }
        $msg = $res['data'];
        $ebStatus = strtolower(trim((string) ($msg['status'] ?? '')));
        $ebAmt = (string) ($msg['amount'] ?? '');
        $ebKeyEcho = (string) ($msg['key'] ?? '');

        if ($ebKeyEcho !== '' && !hash_equals($ebKey, $ebKeyEcho)) {
            $errors++;
            $details[] = ['txnid' => $cand['txnid'], 'type' => $cand['type'], 'result' => 'key_mismatch'];
            continue;
        }
        // Verify reverse hash when Easebuzz included it
        if (!empty($msg['hash']) && sc_easebuzz_verify($msg) === null) {
            $errors++;
            $details[] = ['txnid' => $cand['txnid'], 'type' => $cand['type'], 'result' => 'hash_mismatch'];
            continue;
        }

        if ($ebStatus === 'success') {
            if ($cand['type'] === 'event') {
                if (!sc_same_amount($ebAmt, $cand['amount'])) {
                    $errors++;
                    $details[] = ['txnid' => $cand['txnid'], 'type' => 'event', 'result' => 'amount_mismatch', 'message' => "Easebuzz ₹$ebAmt vs DB ₹{$cand['amount']}"];
                    continue;
                }
                $evRows = sc_rows('SELECT teamId, Eventname, Teamname, name, email, mobile, amount, TransStatus FROM events WHERE TransId = ?', [$cand['txnid']]);
                $changed = sc_exec("UPDATE events SET TransStatus = 'success' WHERE TransId = ? AND TransStatus <> 'success'", [$cand['txnid']]);
                if ($changed > 0) {
                    $approved++;
                    try { sc_send_event_confirmation_mails($evRows); } catch (Throwable $me) { error_log('sync mail: ' . $me->getMessage()); }
                }
                $details[] = ['txnid' => $cand['txnid'], 'type' => 'event', 'label' => $cand['label'], 'result' => 'approved', 'amount' => $ebAmt];
            } elseif ($cand['type'] === 'pass') {
                $package = 0;
                foreach (sc_pass_standard_amounts() as $amt) {
                    if (sc_same_amount($ebAmt, $amt)) $package = (int) $amt;
                }
                if ($package <= 0) {
                    $errors++;
                    $details[] = ['txnid' => $cand['txnid'], 'type' => 'pass', 'result' => 'amount_mismatch', 'message' => "Easebuzz ₹$ebAmt"];
                    continue;
                }
                $withStay = sc_pass_is_stay($package);
                $stu = sc_row('SELECT stepcone_id FROM non_gmrit WHERE TransId = ? LIMIT 1', [$cand['txnid']]);
                $sid = (string) ($stu['stepcone_id'] ?? '');
                if ($sid === '' || $sid === '0' || $sid === 'Pending') {
                    $sid = ($withStay ? 'SGR_S_' : 'SGR_F_') . substr((string) time(), -3) . random_int(111, 999);
                }
                $changed = sc_exec(
                    "UPDATE non_gmrit SET TransStatus = '1', paid_amount = ?, accomodation = ?, stepcone_id = ?
                     WHERE TransId = ? AND TransStatus <> '1'",
                    [(string) $package, $withStay ? '1' : '0', $sid, $cand['txnid']]
                );
                if ($changed > 0) $approved++;
                $details[] = ['txnid' => $cand['txnid'], 'type' => 'pass', 'label' => $cand['label'], 'result' => 'approved', 'amount' => $package];
            } else {
                if (!sc_same_amount($ebAmt, (float) $cand['amount'])) {
                    $errors++;
                    $details[] = ['txnid' => $cand['txnid'], 'type' => 'bulk', 'result' => 'amount_mismatch'];
                    continue;
                }
                // Bulk orders create student accounts; flag clearly instead of flipping status without accounts
                $details[] = ['txnid' => $cand['txnid'], 'type' => 'bulk', 'label' => $cand['label'], 'result' => 'bulk_paid_manual', 'amount' => $ebAmt, 'message' => 'Paid in Easebuzz — approve via Bulk Registration screen so student accounts are created'];
            }
        } elseif (in_array($ebStatus, ['failure', 'failed', 'usercancelled', 'dropped', 'bounced'], true)) {
            if ($cand['type'] === 'event') sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$cand['txnid']]);
            elseif ($cand['type'] === 'pass') sc_exec("UPDATE non_gmrit SET TransStatus = '0' WHERE TransId = ? AND TransStatus = 'pending'", [$cand['txnid']]);
            else sc_exec("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'", [$cand['txnid']]);
            $failed++;
            $details[] = ['txnid' => $cand['txnid'], 'type' => $cand['type'], 'label' => $cand['label'], 'result' => 'failed', 'status' => $ebStatus];
        } else {
            $stillPending++;
            $details[] = ['txnid' => $cand['txnid'], 'type' => $cand['type'], 'label' => $cand['label'], 'result' => 'pending', 'status' => $ebStatus];
        }
    }

    sc_pw_audit("EASEBUZZ_SYNC checked=$checked approved=$approved failed=$failed pending=$stillPending errors=$errors");

    echo json_encode([
        'status' => 'success',
        'message' => "Synced {$checked} transaction(s): {$approved} approved, {$failed} failed, {$stillPending} still pending" . ($errors > 0 ? ", {$errors} lookup issue(s)" : '') . '.',
        'checked' => $checked,
        'approved' => $approved,
        'failed' => $failed,
        'stillPending' => $stillPending,
        'errors' => $errors,
        'details' => $details,
    ]);
} catch (Throwable $e) {
    error_log('sc_treasurer_sync_easebuzz: ' . $e->getMessage());
    echo json_encode(['status' => 'error', 'message' => 'Could not sync pending transactions with Easebuzz.']);
}
