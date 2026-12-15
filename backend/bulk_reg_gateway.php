<?php
// Starts the Easebuzz payment for a college bulk registration. The browser posts the form here (field "data" = JSON).
// Everything is checked again and the price is worked out on the server; a pending bulk_registrations row is saved
// with the student list, and the students get their passes only when Easebuzz confirms the payment.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/bulk_reg.php';

$EASEBUZZ_KEY  = sc_cfg()['easebuzz_key'];
$EASEBUZZ_SALT = sc_cfg()['easebuzz_salt'];
$EASEBUZZ_BASE = sc_cfg()['easebuzz_base'] ?? 'https://pay.easebuzz.in';
$SUCCESS_URL = sc_site_url() . '/stepcone_backend/bulk_payment_success.php';
$FAIL_URL    = sc_site_url() . '/stepcone_backend/bulk_payment_failure.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') sc_alert_exit('Please start from the Bulk Registration page.');
if (!sc_bulk_open()) sc_alert_exit('Bulk registration is closed right now.');
$in = json_decode((string) ($_POST['data'] ?? ''), true);
if (!is_array($in)) sc_alert_exit('The form could not be read. Please try again from the Bulk Registration page.');

try {
    $db = sc_bulk_pdo();
    [$coord, $cErr] = sc_bulk_clean_coordinator($in);
    [$students, $sErr] = sc_bulk_clean_students($db, (array) ($in['students'] ?? []));
    if ($cErr) sc_alert_exit('Please fill: ' . implode(', ', $cErr) . '.');
    [$refCode, $refErr] = sc_bulk_referral($db, $in);
    if ($refErr) sc_alert_exit($refErr);
    if ($sErr) sc_alert_exit("Please fix the student list:\n" . implode("\n", array_slice($sErr, 0, 8)) . (count($sErr) > 8 ? "\n…and " . (count($sErr) - 8) . ' more' : ''));
    $stay = ($in['package'] ?? '') === 'stay';
    $q = sc_bulk_quote(count($students), $stay);
    if (!$q['ok']) sc_alert_exit($q['error']);

    $txnid = 'SCB' . strtoupper(bin2hex(random_bytes(6)));
    // package = the pass bought (600 pass only / 800 with stay); amount_paid = what the college pays in total
    $db->prepare("INSERT INTO bulk_registrations (txnid, college, faculty, amount_paid, package, student_count, students_json, reg_date, status)
                  VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), 'Pending')")
       ->execute([$txnid, $coord['college'], sc_bulk_coordinator_label($coord, $refCode), (string) $q['total'], (string) $q['base'], (string) count($students),
                  json_encode(array_map(fn($s) => $s + ['perHead' => $q['perHead'], 'stay' => $stay ? 1 : 0] + ($refCode !== '' ? ['ref' => $refCode] : []), $students), JSON_UNESCAPED_UNICODE)]);
} catch (Throwable $e) {
    error_log('bulk_reg_gateway: ' . $e->getMessage());
    sc_alert_exit('The bulk registration could not be saved. Please try again in a few minutes.');
}

$amountStr = sc_money((float) $q['total']);
$productinfo = 'BulkRegistration';
$firstname = 'STEPCONE';
$udf = [$txnid, 'BULK', (string) count($students), $stay ? 'stay' : 'pass', '', '', '', '', '', ''];
$hash = strtolower(hash('sha512', implode('|', array_merge([$EASEBUZZ_KEY, $txnid, $amountStr, $productinfo, $firstname, $coord['email']], $udf, [$EASEBUZZ_SALT]))));
$payload = ['key' => $EASEBUZZ_KEY, 'txnid' => $txnid, 'amount' => $amountStr, 'productinfo' => $productinfo, 'firstname' => $firstname, 'name' => $firstname,
            'email' => $coord['email'], 'phone' => $coord['mobile'], 'surl' => $SUCCESS_URL, 'furl' => $FAIL_URL, 'hash' => $hash];
foreach ($udf as $i => $v) $payload['udf' . ($i + 1)] = $v;

function bulk_post(string $url, array $payload): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_POSTFIELDS => http_build_query($payload), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 45]);
    $r = curl_exec($ch);
    if ($r === false) { $e = curl_error($ch); throw new Exception("cURL error: $e"); }
    return [curl_getinfo($ch, CURLINFO_HTTP_CODE), $r];
}

try {
    [$s, $r] = bulk_post($EASEBUZZ_BASE . '/payment/initiateLink', $payload);
    if ($s >= 200 && $s < 300) {
        $j = json_decode($r, true);
        $key = is_array($j) ? ($j['data'] ?? null) : trim((string) $r);
        if (is_array($key)) $key = $key['access_key'] ?? null;
        if (is_array($j) && !empty($j['data']['payment_url'])) { header('Location: ' . $j['data']['payment_url']); exit; }
        if (is_string($key) && strlen($key) > 5 && !preg_match('/\s/', $key) && (!is_array($j) || (int) ($j['status'] ?? 0) === 1)) {
            header('Location: ' . $EASEBUZZ_BASE . '/pay/' . rawurlencode($key));
            exit;
        }
    }
    error_log('bulk_reg_gateway: initiateLink HTTP ' . $s . ' | ' . substr((string) $r, 0, 300));
    $db->prepare("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'")->execute([$txnid]);
    sc_alert_exit('Payment could not be started. Easebuzz says: ' . sc_easebuzz_reason($r, $s) . '. Please try again later or contact the help desk.');
} catch (Throwable $e) {
    error_log('bulk_reg_gateway: ' . $e->getMessage());
    $db->prepare("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'")->execute([$txnid]);
    sc_alert_exit('Payment could not be started: the server could not reach Easebuzz. Please try again in a few minutes.');
}
