<?php
// Starts an Easebuzz payment for an event registration (called by CheckoutEvent.jsx).
// The price, team size and "closed" status come from the server's events data, never from the browser.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';
session_start();

$EASEBUZZ_KEY  = sc_cfg()['easebuzz_key'];
$EASEBUZZ_SALT = sc_cfg()['easebuzz_salt'];

$EASEBUZZ_BASE = sc_cfg()['easebuzz_base'] ?? 'https://pay.easebuzz.in'; // test copy: a local mock gateway

$SUCCESS_URL = sc_site_url() . '/stepcone_backend/easebuzz_success.php';
$FAIL_URL    = sc_site_url() . '/stepcone_backend/easebuzz_failure.php';

function calculateTotal($x) {
    $total = $x;
    $totalCeiled = ceil($total * 100) / 100; // Ceiling up to 2 decimal places
    return $totalCeiled;
}

// Indian mobile number as typed on the form -> 10 digits, or '' when it is not a valid number
function sc_clean_phone($v) {
    $d = preg_replace('/\D+/', '', (string) $v);
    if (strlen($d) === 12 && strpos($d, '91') === 0) $d = substr($d, 2);
    if (strlen($d) === 11 && $d[0] === '0') $d = substr($d, 1);
    return preg_match('/^[6-9]\d{9}$/', $d) ? $d : '';
}

function make_txnid() {
    return 'SC' . uniqid() . rand(100, 999);
}

function curl_post_form($url, $payload) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/x-www-form-urlencoded',
        ],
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

// Build PayU/Easebuzz-style hash with udf1..udf10 (even if blank)
function easebuzz_hash($key, $txnid, $amount, $productinfo, $firstname, $email, $udfs, $salt) {
    // Ensure exactly 10 UDFs
    $udfs = array_pad($udfs, 10, '');
    $parts = array_merge([$key, $txnid, $amount, $productinfo, $firstname, $email], $udfs, [$salt]);
    return strtolower(hash('sha512', implode('|', $parts)));
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET' || !isset($_GET['formdata'])) {
    http_response_code(400);
    sc_alert_exit('Invalid request. Please start again from the event page.');
}
{
    // PHP has already URL-decoded the query string; decoding it again turned "+" in emails into spaces.
    $input = json_decode((string) $_GET['formdata'], true);
    if (!is_array($input)) {
        $input = json_decode(urldecode((string) $_GET['formdata']), true);
    }
    if (!is_array($input)) {
        sc_alert_exit('Invalid registration data. Please start again from the event page.');
    }

    $teamName = trim((string) ($input['teamName'] ?? ''));
    $teamLeadEmail = trim((string) ($input['teamLead'] ?? ''));
    $eventName = trim((string) ($input['eventName'] ?? ''));
    $teamMembers = [];
    foreach ((array) ($input['members'] ?? []) as $m) {
        $m = trim((string) $m);
        if ($m !== '') $teamMembers[] = $m;
    }
    if ($teamName === '' || $teamLeadEmail === '' || $eventName === '') {
        sc_alert_exit('Please fill in the team name and the team lead email.');
    }

    // price and limits from the server's copy of the events
    $event = sc_find_event($eventName);
    if (!$event) {
        sc_alert_exit('This event could not be found. Please start again from the event page.');
    }
    $stealthErr = sc_dept_stealth_block_message($event);
    if ($stealthErr !== '') {
        sc_alert_exit($stealthErr);
    }
    if (!sc_is_registration_open($event)) {
        sc_alert_exit(sc_registration_closed_message($event));
    }
    $targetCap = (int) ($event['teamTarget'] ?? 0);
    if ($targetCap <= 0) {
        $targetCap = (int) ($event['internalTeamsTarget'] ?? 0) + (int) ($event['externalTeamsTarget'] ?? 0);
    }
    $isWorkshopEv = strtolower(trim((string) ($event['_category'] ?? ''))) === 'workshops';
    $leadIsExternal = false;
    if ($isWorkshopEv) {
        $extCheck = sc_row('SELECT email FROM non_gmrit WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) LIMIT 1', [$teamLeadEmail]);
        $intCheck = sc_row('SELECT email FROM gmrit WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) LIMIT 1', [$teamLeadEmail]);
        $leadIsExternal = ($extCheck !== null && $intCheck === null);
    }
    if ($targetCap > 0 && !($isWorkshopEv && $leadIsExternal)) {
        $cntRow = sc_row(
            "SELECT COUNT(DISTINCT CASE WHEN teamId IS NOT NULL AND TRIM(teamId) != '' AND TRIM(teamId) != '0' THEN TRIM(teamId) ELSE CONCAT('row-', id) END) AS teams
             FROM events WHERE TRIM(Eventname) = ? AND LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success'",
            [$eventName]
        );
        $filledTeams = (int) ($cntRow['teams'] ?? 0);
        if ($filledTeams >= $targetCap) {
            sc_alert_exit("All slots for \"$eventName\" ($filledTeams/$targetCap teams) are filled. Please choose another open event with lower registration count in this department.");
        }
    }
    $fee = sc_event_fee($event);
    if ($fee === null || $fee <= 0) {
        sc_alert_exit('Registrations for this event are closed.');
    }
    $emails = array_merge([$teamLeadEmail], $teamMembers);
    $lowered = array_map('strtolower', $emails);
    if (count(array_unique($lowered)) !== count($lowered)) {
        sc_alert_exit('Each team member needs a different email address.');
    }
    $maxTeam = max(1, (int) ($event['teamSize'] ?? 1));
    if (count($emails) > $maxTeam) {
        sc_alert_exit("This event allows at most $maxTeam member(s) per team.");
    }
    $teamSize = count($emails);
    // fee label "Per person" (feeUnit in events.json / admin editor): every team member pays the fee
    $perPerson = (bool) preg_match('/person|participant|member|head|candidate/i', (string) ($event['feeUnit'] ?? ''));
    $amountStr = sc_money($perPerson ? $fee * $teamSize : $fee);

    // mobile numbers typed on the form, in the same order as $emails (team lead first).
    // Older pages did not send them: then the number saved on each member's account is used.
    $typedPhones = array_values((array) ($input['phones'] ?? []));
    if ($typedPhones) {
        if (count($typedPhones) !== count($emails)) {
            sc_alert_exit('Please enter a mobile number for every team member.');
        }
        foreach ($typedPhones as $i => $p) {
            $typedPhones[$i] = sc_clean_phone($p);
            if ($typedPhones[$i] === '') {
                sc_alert_exit('Please enter a valid 10-digit mobile number for ' . ($i === 0 ? 'the team lead' : 'member ' . $i) . '.');
            }
        }
    }

    // every member must have a STEPCONE account; external students must have done general registration
    $teamDetails = [];
    foreach ($emails as $email) {
        $member = sc_row('SELECT username, email, mobile, affiliated FROM gmrit WHERE email = ? LIMIT 1', [$email]);
        if (!$member) {
            $member = sc_row('SELECT username, email, mobile, affiliated, paid_amount, TransStatus FROM non_gmrit WHERE email = ? LIMIT 1', [$email]);
        }
        if (!$member) {
            sc_alert_exit("Email $email is not registered with STEPCONE.");
        }
        // external students need a confirmed general pass: any package, standard or bulk, whatever it cost
        $hasPass = (float) ($member['paid_amount'] ?? 0) > 0 && in_array((string) ($member['TransStatus'] ?? ''), ['1', 'success'], true);
        if ((string) $member['affiliated'] === '0' && !$hasPass) {
            sc_alert_exit('Please make sure every external participant has completed general registration (bought the General Pass) before registering for an event.');
        }
        $already = sc_row(
            "SELECT teamId FROM events WHERE TRIM(Eventname) = ? AND LOWER(TRIM(email)) = LOWER(TRIM(?)) AND LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success' LIMIT 1",
            [$eventName, (string) $member['email']]
        );
        if ($already) {
            sc_alert_exit("Email {$member['email']} is already registered and confirmed for \"$eventName\" (Team ID: {$already['teamId']}).");
        }
        $teamDetails[] = $member;
    }
    $teamLeadEmail = (string) $teamDetails[0]['email'];

    // team id and pending rows, under a lock so two teams never get the same id
    $txnid = make_txnid();
    try {
        sc_row("SELECT GET_LOCK('stepcone_team_id', 10) AS got");
        try {
            $row = sc_row('SELECT MAX(CAST(teamId AS UNSIGNED)) AS maxTeamId FROM events');
            $nextTeamId = ($row && $row['maxTeamId']) ? ((int) $row['maxTeamId'] + 1) : 1729;
            foreach ($teamDetails as $i => $member) {
                $mobile = $typedPhones[$i] ?? (string) $member['mobile'];
                sc_exec(
                    "INSERT INTO events (Affiliated, Eventname, Teamname, Teamsize, email, name, mobile, teamId, amount, TransStatus, TransId)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
                    [(string) $member['affiliated'], $eventName, $teamName, (string) $teamSize, (string) $member['email'],
                     (string) $member['username'], $mobile, (string) $nextTeamId, $amountStr, $txnid]
                );
            }
        } finally {
            sc_row("SELECT RELEASE_LOCK('stepcone_team_id') AS released");
        }
    } catch (mysqli_sql_exception $e) {
        error_log('paymentgateway: could not save the registration: ' . $e->getMessage());
        sc_alert_exit('Your registration could not be saved. Please try again in a few minutes.');
    }

    // Build required fields
    $firstname   = 'STEPCONE';
    $phoneRaw    = $typedPhones[0] ?? ($teamDetails[0]['mobile'] ?? '');
    // Ensure 10-digit numeric phone (many accounts enforce this)
    $phone = preg_replace('/\D+/', '', $phoneRaw);
    if (strlen($phone) < 10) {
        $phone = '9999999999';
    } else {
        $phone = substr($phone, -10);
    }

    // Productinfo simple string for consistent hashing
    $productinfo = 'EventRegistration';

    $udf1 = (string)$nextTeamId;
    // Easebuzz rejects Unicode punctuation, symbols (&, /, colons, parens), or overly long values in udf2;
    // callbacks resolve Eventname via TransId in DB, so keep udf2 strictly plain ASCII up to 60 chars.
    $udf2 = strtr($eventName, ["\u{2013}" => '-', "\u{2014}" => '-', "\u{00D7}" => 'x', '&' => 'and', ':' => '-', '/' => '-']);
    $udf2 = trim((string) preg_replace('/\s+/', ' ', (string) preg_replace('/[^A-Za-z0-9 -]+/', ' ', $udf2)));
    if (strlen($udf2) > 60) {
        $udf2 = rtrim(substr($udf2, 0, 60));
    }
    if ($udf2 === '') {
        $udf2 = 'Event';
    }
    $udf3 = $teamLeadEmail;
    // udf4..udf10 blank
    $udf4 = $udf5 = $udf6 = $udf7 = $udf8 = $udf9 = $udf10 = '';

    // Hash with udf1..udf10
    $hash = easebuzz_hash(
        $EASEBUZZ_KEY,
        $txnid,
        $amountStr,
        $productinfo,
        $firstname,
        $teamLeadEmail,
        [$udf1,$udf2,$udf3,$udf4,$udf5,$udf6,$udf7,$udf8,$udf9,$udf10],
        $EASEBUZZ_SALT
    );

    // Try transaction v2 initiate (form-encoded)
    $initiatePayload = [
        "key"         => $EASEBUZZ_KEY,
        "txnid"       => $txnid,
        "amount"      => $amountStr,
        "productinfo" => $productinfo,
        "firstname"   => $firstname,
        "email"       => $teamLeadEmail,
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
        // 1) Preferred: official Easebuzz initiateLink endpoint (returns access key directly)
        $fallbackPayload = [
            "key"         => $EASEBUZZ_KEY,
            "txnid"       => $txnid,
            "amount"      => $amountStr,
            "productinfo" => $productinfo,
            "firstname"   => $firstname,
            "name"        => $firstname,
            "email"       => $teamLeadEmail,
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

                if ($statusL == 1 && is_string($dataL) && strlen($dataL) > 5 && !preg_match('/\s/', $dataL)) {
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

                if ($paymentUrl) {
                    header("Location: " . $paymentUrl);
                    exit;
                }
                if ($accessKey) {
                    header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($accessKey));
                    exit;
                }
                if (is_string($dataL) && !empty($dataL) && !preg_match('/\s/', $dataL)) {
                    header("Location: " . $EASEBUZZ_BASE . "/pay/" . rawurlencode($dataL));
                    exit;
                }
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
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Easebuzz Payment</title>
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">
<style>
  body { margin: 0; background: #0f172a; color: #e2e8f0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; }
  .wrap { max-width: 1200px; margin: auto; padding: 16px; }
  .header { display: flex; align-items: center; justify-content: space-between; }
  .title { font-size: 18px; font-weight: 600; }
  .frame { margin-top: 16px; background: #111827; border-radius: 12px; padding: 8px; min-height: 660px; }
  .hint { margin-top: 12px; font-size: 13px; opacity: 0.8; }
  .btn { display: inline-block; background: #3685e0; color: white; padding: 8px 12px; border-radius: 8px; text-decoration: none; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div class="title">STEPCONE 2027 — Secure Payment</div>
      <a class="btn" href="' . sc_h(sc_site_url()) . '/register">Back</a>
    </div>
    <div id="easebuzz-iframe" class="frame"></div>
    <div class="hint">Complete your payment in the embedded window. Do not refresh during payment. On completion, you will be redirected.</div>
  </div>

  <script src="' . htmlspecialchars($checkoutJs) . '"></script>
  <script>
    document.addEventListener("DOMContentLoaded", function() {
      if (window.easebuzzCheckout && typeof window.easebuzzCheckout.init === "function") {
        window.easebuzzCheckout.init("' . htmlspecialchars($accessKey) . '", {
          mode: "iframe",
          parentElement: document.getElementById("easebuzz-iframe")
        });
      } else {
        alert("Failed to load Easebuzz checkout. Please try again.");
      }
    });
  </script>
</body>
</html>';
            exit;
        }

        // 3) Fallback: non-v2 initiate
        $endpoint_v1 = $EASEBUZZ_BASE . "/transaction/initiate";
        [$s_v1, $r_v1] = curl_post_form($endpoint_v1, $initiatePayload);

        if ($s_v1 >= 200 && $s_v1 < 300) {
            $resp1 = json_decode($r_v1, true);
            $accessKey = $resp1['data']['access_key'] ?? $resp1['access_key'] ?? null;
            $paymentUrl = $resp1['data']['payment_url'] ?? $resp1['payment_url'] ?? null;

            if ($accessKey || $paymentUrl) {
                if ($paymentUrl) {
                    header("Location: " . $paymentUrl);
                    exit;
                }
                $checkoutJs = $EASEBUZZ_BASE . '/js/easebuzz-checkout.js';
                echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Easebuzz Payment</title>
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png"></head><body>
<div id="easebuzz-iframe" style="min-height:660px;"></div>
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
        }

        error_log('paymentgateway: initiation failed | HTTP ' . $s_l . ' | ' . substr((string) $r_l, 0, 300));
        // the payment never started: the team's rows are failed, not left pending
        sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
        sc_alert_exit('Payment could not be started. Easebuzz says: ' . sc_easebuzz_reason($r_l, $s_l) . '. Please try again later or contact the help desk.');
        exit;

    } catch (Exception $e) {
        error_log('paymentgateway: ' . $e->getMessage());
        sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
        sc_alert_exit('Payment could not be started: the server could not reach Easebuzz (' . mb_substr(preg_replace('/[A-Za-z0-9]{20,}/', '***', $e->getMessage()), 0, 120) . '). Please try again in a few minutes.');
        exit;
    }
}
?>
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">