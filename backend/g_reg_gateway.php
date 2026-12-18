<?php
// Starts an Easebuzz payment for general registration (prices from siteConfig.json -> passPrices).
// Only those two packages are accepted, and a student who has already paid cannot start again,
// so a cancelled second attempt can never wipe out a real payment.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';
session_start();

$EASEBUZZ_KEY  = sc_cfg()['easebuzz_key'];
$EASEBUZZ_SALT = sc_cfg()['easebuzz_salt'];
$EASEBUZZ_BASE = sc_cfg()['easebuzz_base'] ?? 'https://pay.easebuzz.in'; // test copy: a local mock gateway

$SUCCESS_URL = sc_site_url() . '/stepcone_backend/gr_payment_success.php';
$FAIL_URL    = sc_site_url() . '/stepcone_backend/gr_payment_failure.php';

function calculateTotal($x) {
    $total = $x;
    $totalCeiled = ceil($total * 100) / 100; // Ceiling up to 2 decimals
    return $totalCeiled;
}
function make_txnid() {
    return 'GR' . uniqid() . rand(100, 999);
}
function curl_post_form($url, $payload) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_POSTFIELDS => http_build_query($payload),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 45
    ]);
    $response = curl_exec($ch);
    if ($response === false) {
        $err = curl_error($ch);
        if (PHP_VERSION_ID < 80000) curl_close($ch);
        throw new Exception("cURL error: $err");
    }
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if (PHP_VERSION_ID < 80000) curl_close($ch);
    return [$status, $response];
}
// PayU/Easebuzz hash with udf1..udf10
function easebuzz_hash($key, $txnid, $amount, $productinfo, $firstname, $email, $udfs, $salt) {
    $udfs = array_pad($udfs, 10, '');
    $parts = array_merge([$key, $txnid, $amount, $productinfo, $firstname, $email], $udfs, [$salt]);
    return strtolower(hash('sha512', implode('|', $parts)));
}

// 0) Admin-controlled General Registration gate
$siteCfg = sc_site_config();
if (($siteCfg['registrations']['generalOpen'] ?? true) === false) {
    sc_alert_exit('General registration is currently closed.');
}

// 1) Package: only today's two published prices
$baseAmount = isset($_GET['amount']) ? trim((string) $_GET['amount']) : '';
$prices = sc_pass_prices();
if (!is_numeric($baseAmount) || !in_array((int) round((float) $baseAmount), sc_pass_standard_amounts(), true) || (float) $baseAmount != round((float) $baseAmount)) {
    sc_alert_exit('Please choose the ₹' . $prices['withStay'] . ' (with stay) or the ₹' . $prices['passOnly'] . ' (pass only) package.');
}
$amountStr = sc_money((float) $baseAmount);

// 2) Who is paying: the signed-in student
$email = isset($_SESSION['myemail']) ? trim((string) $_SESSION['myemail']) : '';
if ($email === '') {
    sc_alert_exit('Your session has expired. Please sign in again.');
}
$student = sc_row('SELECT mobile, paid_amount, TransStatus FROM non_gmrit WHERE email = ? LIMIT 1', [$email]);
if (!$student) {
    sc_alert_exit('General registration is only for students from other colleges. Please sign in with the account you registered.');
}
if ((float) ($student['paid_amount'] ?? 0) > 0 || in_array((string) ($student['TransStatus'] ?? ''), ['1', 'success'], true)) {
    sc_alert_exit('You have already completed general registration. To change your package, contact the help desk.');
}

// 3) Phone for the gateway (fallback 9999999999)
$phone = '9999999999';
$digits = preg_replace('/\D+/', '', (string) ($student['mobile'] ?? ''));
if (strlen($digits) >= 10) {
    $phone = substr($digits, -10);
}

// 4) Local transaction id & attempted stay flag, stored so the result pages and manual approval know the package.
//    (paid_amount stays 0 until payment actually succeeds so cancelled attempts never block retry.)
$txnid = make_txnid();
$wantStay = sc_pass_is_stay((int) round((float) $baseAmount)) ? '1' : '0';
try {
    sc_exec("UPDATE non_gmrit SET TransStatus = 'pending', TransId = ?, accomodation = ? WHERE email = ?", [$txnid, $wantStay, $email]);
} catch (mysqli_sql_exception $e) {
    error_log('g_reg_gateway: could not mark pending: ' . $e->getMessage());
    sc_alert_exit('Your payment could not be started. Please try again in a few minutes.');
}

// 6) Prepare Easebuzz initiate payload
$productinfo = 'GeneralRegistration';
$firstname   = 'STEPCONE';
$udf1 = $email;          // store email for callback identification
$udf2 = 'GR';            // a short tag
$udf3 = ''; $udf4 = ''; $udf5 = ''; $udf6 = ''; $udf7 = ''; $udf8 = ''; $udf9 = ''; $udf10 = '';

$hash = easebuzz_hash(
    $EASEBUZZ_KEY,
    $txnid,
    $amountStr,
    $productinfo,
    $firstname,
    $email,
    [$udf1,$udf2,$udf3,$udf4,$udf5,$udf6,$udf7,$udf8,$udf9,$udf10],
    $EASEBUZZ_SALT
);

// 7) Try transaction v2 initiate, then v1, then initiateLink
$initiatePayload = [
    "key"         => $EASEBUZZ_KEY,
    "txnid"       => $txnid,
    "amount"      => $amountStr,
    "productinfo" => $productinfo,
    "firstname"   => $firstname,
    "email"       => $email,
    "phone"       => $phone,
    "surl"        => $SUCCESS_URL,
    "furl"        => $FAIL_URL,
    "udf1"        => $udf1,
    "udf2"        => $udf2,
    "udf3"        => $udf3,
    "udf4"        => $udf4,
    "udf5"        => $udf5,
    "udf6"        => $udf6,
    "udf7"        => $udf7,
    "udf8"        => $udf8,
    "udf9"        => $udf9,
    "udf10"       => $udf10,
    "hash"        => $hash
];

try {
    // 1) Official Easebuzz initiateLink endpoint
    $fallbackPayload = [
        "key"         => $EASEBUZZ_KEY,
        "txnid"       => $txnid,
        "amount"      => $amountStr,
        "productinfo" => $productinfo,
        "firstname"   => $firstname,
        "name"        => $firstname,
        "email"       => $email,
        "phone"       => $phone,
        "surl"        => $SUCCESS_URL,
        "furl"        => $FAIL_URL,
        "udf1"        => $udf1,
        "udf2"        => $udf2,
        "udf3"        => $udf3,
        "udf4"        => $udf4,
        "udf5"        => $udf5,
        "udf6"        => $udf6,
        "udf7"        => $udf7,
        "udf8"        => $udf8,
        "udf9"        => $udf9,
        "udf10"       => $udf10,
        "hash"        => $hash
    ];
    $endpoint_link = $EASEBUZZ_BASE . "/payment/initiateLink";
    [$s_l, $r_l] = curl_post_form($endpoint_link, $fallbackPayload);
    if ($s_l >= 200 && $s_l < 300) {
        $respL = json_decode($r_l, true);
        if (!$respL) {
            $raw = trim($r_l);
            if (!empty($raw) && !preg_match('/\s/', $raw) && strlen($raw) > 5) {
                header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($raw));
                exit;
            }
        } else {
            $statusL = $respL['status'] ?? null;
            $dataL   = $respL['data'] ?? null;
            if ($statusL == 1 && is_string($dataL) && strlen($dataL) > 20 && !preg_match('/\s/', $dataL)) {
                header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($dataL));
                exit;
            }
            $paymentUrl = $respL['data']['payment_url'] ??
                          $respL['data']['payment_link'] ??
                          $respL['data']['link'] ??
                          $respL['payment_url'] ??
                          $respL['payment_link'] ??
                          null;
            $accessKey = $respL['data']['access_key'] ?? null;
            if ($paymentUrl) { header("Location: " . $paymentUrl); exit; }
            if ($accessKey) { header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($accessKey)); exit; }
            if (is_string($dataL) && !empty($dataL) && !preg_match('/\s/', $dataL)) { header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($dataL)); exit; }
        }
    }

    // 2) Fallback: v2 initiate
    $endpoint_v2 = $EASEBUZZ_BASE . "/transaction/v2/initiate";
    [$s_v2, $r_v2] = curl_post_form($endpoint_v2, $initiatePayload);

    $accessKey = null;
    $paymentUrl = null;
    if ($s_v2 >= 200 && $s_v2 < 300) {
        $resp = json_decode($r_v2, true);
        $accessKey = $resp['data']['access_key'] ?? $resp['access_key'] ?? null;
        $paymentUrl = $resp['data']['payment_url'] ?? $resp['payment_url'] ?? null;
    }

    if ($accessKey || $paymentUrl) {
        if ($paymentUrl) {
            header("Location: " . $paymentUrl);
            exit;
        }
        $checkoutJs = $EASEBUZZ_BASE . '/js/easebuzz-checkout.js';
        echo '<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>General Registration Payment</title>
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">
<style>
  body{margin:0;background:#0f172a;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
  .wrap{max-width:1200px;margin:auto;padding:16px}
  .header{display:flex;align-items:center;justify-content:space-between}
  .title{font-size:18px;font-weight:600}
  .frame{margin-top:16px;background:#111827;border-radius:12px;padding:8px;min-height:660px}
  .hint{margin-top:12px;font-size:13px;opacity:.8}
  .btn{display:inline-block;background:#3685e0;color:#fff;padding:8px 12px;border-radius:8px;text-decoration:none}
</style></head>
<body>
  <div class="wrap">
    <div class="header">
      <div class="title">STEPCONE — General Registration</div>
      <a class="btn" href="' . sc_h(sc_site_url()) . '/">Back</a>
    </div>
    <div id="easebuzz-iframe" class="frame"></div>
    <div class="hint">Complete your payment in the embedded window. Do not refresh during payment.</div>
  </div>
  <script src="' . htmlspecialchars($checkoutJs) . '"></script>
  <script>
    document.addEventListener("DOMContentLoaded", function() {
      if (window.easebuzzCheckout && typeof window.easebuzzCheckout.init === "function") {
        window.easebuzzCheckout.init("' . htmlspecialchars($accessKey) . '", { mode: "iframe", parentElement: document.getElementById("easebuzz-iframe") });
      } else { alert("Failed to load Easebuzz checkout. Please try again."); }
    });
  </script>
</body></html>';
        exit;
    }

    // 3) Fallback: non-v2
    $endpoint_v1 = $EASEBUZZ_BASE . "/transaction/initiate";
    [$s_v1, $r_v1] = curl_post_form($endpoint_v1, $initiatePayload);
    if ($s_v1 >= 200 && $s_v1 < 300) {
        $resp1 = json_decode($r_v1, true);
        $accessKey = $resp1['data']['access_key'] ?? $resp1['access_key'] ?? null;
        $paymentUrl = $resp1['data']['payment_url'] ?? $resp1['payment_url'] ?? null;

        if ($paymentUrl) { header("Location: " . $paymentUrl); exit; }
        if ($accessKey) {
            $checkoutJs = $EASEBUZZ_BASE . '/js/easebuzz-checkout.js';
            echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>General Registration Payment</title>
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png"></head>
<body><div id="easebuzz-iframe" style="min-height:660px;"></div>
<script src="' . htmlspecialchars($checkoutJs) . '"></script>
<script>document.addEventListener("DOMContentLoaded", function(){ if(window.easebuzzCheckout){ window.easebuzzCheckout.init("' . htmlspecialchars($accessKey) . '",{mode:"iframe",parentElement:document.getElementById("easebuzz-iframe")}); } else { alert("Failed to load Easebuzz checkout"); } });</script></body></html>';
            exit;
        }
    }

    error_log('g_reg_gateway: initiateLink HTTP ' . $s_l . ' | ' . substr((string) $r_l, 0, 300));
    sc_alert_exit('Payment could not be started. Easebuzz says: ' . sc_easebuzz_reason($r_l, $s_l) . '. Please try again later or contact the help desk.');
    exit;

} catch (Exception $e) {
    error_log('g_reg_gateway: ' . $e->getMessage()); sc_alert_exit('Payment could not be started: the server could not reach Easebuzz (' . mb_substr(preg_replace('/[A-Za-z0-9]{20,}/', '***', $e->getMessage()), 0, 120) . '). Please try again in a few minutes.');
    exit;
}