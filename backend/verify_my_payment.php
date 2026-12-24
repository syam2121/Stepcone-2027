<?php
// Logged-in student self-check: verifies ONE of their own pending payment transaction IDs
// directly with Easebuzz's official Transaction Retrieve API and updates status immediately.
// Security:
//  - Email always comes from $_SESSION['myemail'], never from the request.
//  - txnid must belong to that signed-in student.
//  - Only marks PAID when Easebuzz returns verified key + reverse SHA-512 hash + matching amount.
//  - 5-second per-session cooldown prevents spamming Easebuzz.
require_once __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';
require_once __DIR__ . '/utils/passwords.php';
session_start();

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    echo json_encode(['status' => 'error', 'message' => 'Invalid request method.']);
    exit();
}

$sessionEmail = trim((string) ($_SESSION['myemail'] ?? ''));
if ($sessionEmail === '') {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Please sign in first.']);
    exit();
}

$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$txnid = trim((string) ($in['txnid'] ?? ''));
$kind = strtolower(trim((string) ($in['kind'] ?? 'event'))); // 'event' | 'pass'
if ($txnid === '' || strlen($txnid) > 80) {
    echo json_encode(['status' => 'error', 'message' => 'Missing transaction ID.']);
    exit();
}

// Per-txnid cooldown (5s)
if (!isset($_SESSION['sc_pay_check_ts']) || !is_array($_SESSION['sc_pay_check_ts'])) {
    $_SESSION['sc_pay_check_ts'] = [];
}
$lastTs = (int) ($_SESSION['sc_pay_check_ts'][$txnid] ?? 0);
if (time() - $lastTs < 5) {
    echo json_encode(['status' => 'pending', 'message' => 'Please wait a few seconds before checking again.']);
    exit();
}
$_SESSION['sc_pay_check_ts'][$txnid] = time();

function sc_stu_eb_post(string $url, array $post): array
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

function sc_stu_eb_retrieve(string $dashBase, string $key, string $salt, string $txnid, string $amount, string $email, string $phone): array
{
    // 1) Easebuzz v2/retrieve (hash: key|txnid|salt)
    $h2 = strtolower(hash('sha512', "$key|$txnid|$salt"));
    [$c2, $r2, $e2] = sc_stu_eb_post("$dashBase/transaction/v2/retrieve", [
        'key' => $key,
        'txnid' => $txnid,
        'hash' => $h2,
    ]);
    if ($c2 >= 200 && $c2 < 300 && $r2 !== '') {
        $j2 = json_decode($r2, true);
        if (is_array($j2) && !empty($j2['status']) && isset($j2['msg']) && is_array($j2['msg'])) {
            $msg = isset($j2['msg'][0]) && is_array($j2['msg'][0]) ? $j2['msg'][0] : $j2['msg'];
            if (!empty($msg['status'])) return ['ok' => true, 'data' => $msg];
        }
    }

    // 2) Fallback: Easebuzz v1/retrieve (hash: key|txnid|amount|email|phone|salt)
    $amtNorm = number_format((float) $amount, 2, '.', '');
    $amtShort = rtrim(rtrim($amtNorm, '0'), '.');
    if (strpos($amtShort, '.') === false) $amtShort .= '.0';
    $cleanPhone = preg_replace('/\D+/', '', $phone);
    $cleanPhone = strlen($cleanPhone) >= 10 ? substr($cleanPhone, -10) : '9999999999';

    foreach ([$amtShort, $amtNorm] as $amtTry) {
        $h1 = strtolower(hash('sha512', "$key|$txnid|$amtTry|$email|$cleanPhone|$salt"));
        [$c1, $r1, $e1] = sc_stu_eb_post("$dashBase/transaction/v1/retrieve", [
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
                if (!empty($msg['status'])) return ['ok' => true, 'data' => $msg];
            }
        }
        if ($e1 !== '') return ['ok' => false, 'error' => 'Could not reach payment gateway right now.'];
    }
    return ['ok' => false, 'error' => $e2 !== '' ? 'Could not reach payment gateway right now.' : 'Payment record not found yet in Easebuzz.'];
}

try {
    $cfg = sc_cfg();
    $ebKey = (string) $cfg['easebuzz_key'];
    $ebSalt = (string) $cfg['easebuzz_salt'];
    $ebBase = (string) ($cfg['easebuzz_base'] ?? 'https://pay.easebuzz.in');
    $dashBase = (stripos($ebBase, 'test') !== false)
        ? 'https://testdashboard.easebuzz.in'
        : 'https://dashboard.easebuzz.in';

    if ($kind === 'pass') {
        $stu = sc_row(
            'SELECT username, email, mobile, paid_amount, stepcone_id, TransStatus, TransId FROM non_gmrit WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) AND TransId = ? LIMIT 1',
            [$sessionEmail, $txnid]
        );
        if (!$stu) {
            echo json_encode(['status' => 'error', 'message' => 'Pass transaction not found for your account.']);
            exit();
        }
        if (in_array(strtolower(trim((string) ($stu['TransStatus'] ?? ''))), ['1', 'success'], true)) {
            echo json_encode(['status' => 'success', 'paymentStatus' => 'success', 'message' => 'Your General Pass is already confirmed!']);
            exit();
        }
        $check = sc_stu_eb_retrieve($dashBase, $ebKey, $ebSalt, $txnid, (string) ($stu['paid_amount'] ?? '0'), (string) $stu['email'], (string) ($stu['mobile'] ?? ''));
    } else {
        $evRow = sc_row(
            'SELECT id, Eventname, amount, email, mobile, TransStatus FROM events WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) AND TransId = ? LIMIT 1',
            [$sessionEmail, $txnid]
        );
        if (!$evRow) {
            echo json_encode(['status' => 'error', 'message' => 'Event transaction not found for your account.']);
            exit();
        }
        if (strtolower(trim((string) ($evRow['TransStatus'] ?? ''))) === 'success') {
            echo json_encode(['status' => 'success', 'paymentStatus' => 'success', 'message' => 'Your registration is already confirmed!']);
            exit();
        }
        $check = sc_stu_eb_retrieve($dashBase, $ebKey, $ebSalt, $txnid, (string) $evRow['amount'], (string) $evRow['email'], (string) ($evRow['mobile'] ?? ''));
    }

    if (!$check['ok']) {
        echo json_encode(['status' => 'pending', 'paymentStatus' => 'pending', 'message' => $check['error'] . ' If money was deducted, wait 2 minutes and try again or contact stepcone@gmritdu.edu.in.']);
        exit();
    }

    $msg = $check['data'];
    $ebKeyEcho = (string) ($msg['key'] ?? '');
    if ($ebKeyEcho !== '' && !hash_equals($ebKey, $ebKeyEcho)) {
        echo json_encode(['status' => 'error', 'message' => 'Payment verification failed. Contact the help desk.']);
        exit();
    }
    if (!empty($msg['hash']) && sc_easebuzz_verify($msg) === null) {
        echo json_encode(['status' => 'error', 'message' => 'Payment signature mismatch. Contact the help desk.']);
        exit();
    }

    $ebStatus = strtolower(trim((string) ($msg['status'] ?? '')));
    $ebAmt = (string) ($msg['amount'] ?? '');

    if ($ebStatus === 'success') {
        if ($kind === 'pass') {
            $package = 0;
            foreach (sc_pass_standard_amounts() as $amt) {
                if (sc_same_amount($ebAmt, $amt)) $package = (int) $amt;
            }
            if ($package <= 0) {
                echo json_encode(['status' => 'error', 'message' => 'Paid amount mismatch. Please contact stepcone@gmritdu.edu.in.']);
                exit();
            }
            $withStay = sc_pass_is_stay($package);
            $sid = (string) ($stu['stepcone_id'] ?? '');
            if ($sid === '' || $sid === '0' || $sid === 'Pending') {
                $sid = ($withStay ? 'SGR_S_' : 'SGR_F_') . substr((string) time(), -3) . random_int(111, 999);
            }
            $changed = sc_exec(
                "UPDATE non_gmrit SET TransStatus = '1', paid_amount = ?, accomodation = ?, stepcone_id = ?
                 WHERE TransId = ? AND TransStatus <> '1'",
                [(string) $package, $withStay ? '1' : '0', $sid, $txnid]
            );
            if ($changed > 0) sc_pw_audit("STUDENT_PAY_VERIFY type=pass email=$sessionEmail txnid=$txnid sid=$sid");
            echo json_encode(['status' => 'success', 'paymentStatus' => 'success', 'stepcone_id' => $sid, 'message' => 'Payment verified! Your General Pass is now confirmed.']);
            exit();
        }

        if (!sc_same_amount($ebAmt, $evRow['amount'])) {
            echo json_encode(['status' => 'error', 'message' => 'Paid amount mismatch. Please contact stepcone@gmritdu.edu.in.']);
            exit();
        }
        $allRows = sc_rows('SELECT teamId, Eventname, Teamname, name, email, mobile, amount, TransStatus FROM events WHERE TransId = ?', [$txnid]);
        $changed = sc_exec("UPDATE events SET TransStatus = 'success' WHERE TransId = ? AND TransStatus <> 'success'", [$txnid]);
        if ($changed > 0) {
            sc_pw_audit("STUDENT_PAY_VERIFY type=event email=$sessionEmail txnid=$txnid event={$evRow['Eventname']}");
            try { sc_send_event_confirmation_mails($allRows); } catch (Throwable $me) { error_log('verify_my_payment mail: ' . $me->getMessage()); }
        }
        echo json_encode(['status' => 'success', 'paymentStatus' => 'success', 'message' => 'Payment verified! Your registration is now confirmed.']);
        exit();
    }

    if (in_array($ebStatus, ['failure', 'failed', 'usercancelled', 'dropped', 'bounced'], true)) {
        if ($kind === 'pass') sc_exec("UPDATE non_gmrit SET TransStatus = '0' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
        else sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
        echo json_encode(['status' => 'failed', 'paymentStatus' => 'failed', 'message' => "Easebuzz reports this attempt as '{$ebStatus}'. If money was deducted, contact stepcone@gmritdu.edu.in with txnid {$txnid}."]);
        exit();
    }

    echo json_encode(['status' => 'pending', 'paymentStatus' => 'pending', 'message' => "Payment is still '{$ebStatus}' at Easebuzz. Please check again in 2 minutes."]);
} catch (Throwable $e) {
    error_log('verify_my_payment: ' . $e->getMessage());
    echo json_encode(['status' => 'error', 'message' => 'Could not verify payment right now. Please try again shortly.']);
}
