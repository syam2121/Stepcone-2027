<?php
// Server-to-server Easebuzz Webhook endpoint.
// Set this URL in Easebuzz Merchant Dashboard -> Settings -> Webhooks:
//   https://gmrit.edu.in/stepcone/stepcone_backend/easebuzz_webhook.php
//
// Why this matters: even if a student pays via GPay/PhonePe/Paytm and closes their browser
// before returning to easebuzz_success.php, Easebuzz notifies this URL directly so the
// registration is still marked PAID and confirmation emails are sent automatically.
// Security: every POST is verified with Easebuzz's reverse SHA-512 hash AND amount check.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';
require_once __DIR__ . '/utils/passwords.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    echo json_encode(['ok' => true, 'service' => 'stepcone_easebuzz_webhook']);
    exit();
}

// Accept both form-encoded ($_POST) and raw JSON payloads
$payload = $_POST;
if (!$payload) {
    $raw = (string) file_get_contents('php://input');
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) $payload = $decoded;
}

$resp = sc_easebuzz_verify($payload);
if (!$resp) {
    error_log('easebuzz_webhook: rejected invalid signature (txnid ' . substr((string) ($payload['txnid'] ?? ''), 0, 40) . ')');
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Invalid signature']);
    exit();
}

$txnid = (string) ($resp['txnid'] ?? '');
$paidAmt = (string) ($resp['amount'] ?? '');
$statusLower = strtolower((string) ($resp['status'] ?? ''));
$isSuccess = sc_is_success($resp);
$isTerminalFail = in_array($statusLower, ['failure', 'failed', 'usercancelled', 'dropped', 'bounced', 'auto_refunded'], true);

$handled = false;
$action = 'ignored';

try {
    // 1. Event registration order (events.TransId)
    $evRows = sc_rows('SELECT teamId, Eventname, Teamname, name, email, mobile, amount, TransStatus FROM events WHERE TransId = ?', [$txnid]);
    if ($evRows) {
        $handled = true;
        $lead = $evRows[0];
        if ($isSuccess) {
            if (!sc_same_amount($paidAmt, $lead['amount'])) {
                error_log("easebuzz_webhook: event amount mismatch for $txnid (paid $paidAmt, expected {$lead['amount']})");
                sc_pw_audit("WEBHOOK_MISMATCH type=event txnid=$txnid paid=$paidAmt expected={$lead['amount']}");
                echo json_encode(['ok' => false, 'error' => 'Amount mismatch']);
                exit();
            }
            $changed = sc_exec("UPDATE events SET TransStatus = 'success' WHERE TransId = ? AND TransStatus <> 'success'", [$txnid]);
            $action = $changed > 0 ? 'event_marked_paid' : 'event_already_paid';
            if ($changed > 0) {
                sc_pw_audit("WEBHOOK_PAID type=event txnid=$txnid event={$lead['Eventname']} amount=$paidAmt");
                try {
                    sc_send_event_confirmation_mails($evRows);
                } catch (Throwable $me) {
                    error_log('easebuzz_webhook: event mail failed: ' . $me->getMessage());
                }
            }
        } elseif ($isTerminalFail) {
            $changed = sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
            $action = $changed > 0 ? 'event_marked_failed' : 'event_unchanged';
            if ($changed > 0) sc_pw_audit("WEBHOOK_FAIL type=event txnid=$txnid status=$statusLower");
        }
    }

    // 2. General Registration Pass (non_gmrit.TransId)
    if (!$handled) {
        $userEmail = $resp['udf1'] !== '' ? $resp['udf1'] : $resp['email'];
        $student = sc_row('SELECT username, email, paid_amount, stepcone_id, TransStatus, TransId FROM non_gmrit WHERE TransId = ? LIMIT 1', [$txnid]);
        if ($student) {
            $handled = true;
            if ($isSuccess) {
                $package = 0;
                foreach (sc_pass_standard_amounts() as $amt) {
                    if (sc_same_amount($paidAmt, $amt)) $package = (int) $amt;
                }
                if ($package <= 0) {
                    error_log("easebuzz_webhook: pass amount mismatch for $txnid (paid $paidAmt)");
                    sc_pw_audit("WEBHOOK_MISMATCH type=pass txnid=$txnid paid=$paidAmt");
                    echo json_encode(['ok' => false, 'error' => 'Pass amount mismatch']);
                    exit();
                }
                $withStay = sc_pass_is_stay($package);
                $sid = (string) ($student['stepcone_id'] ?? '');
                if ($sid === '' || $sid === '0' || $sid === 'Pending') {
                    $sid = ($withStay ? 'SGR_S_' : 'SGR_F_') . substr((string) time(), -3) . random_int(111, 999);
                }
                $changed = sc_exec(
                    "UPDATE non_gmrit SET TransStatus = '1', paid_amount = ?, accomodation = ?, stepcone_id = ?
                     WHERE TransId = ? AND TransStatus <> '1'",
                    [(string) $package, $withStay ? '1' : '0', $sid, $txnid]
                );
                $action = $changed > 0 ? 'pass_marked_paid' : 'pass_already_paid';
                if ($changed > 0) {
                    sc_pw_audit("WEBHOOK_PAID type=pass txnid=$txnid sid=$sid amount=$package");
                    try {
                        $mail = sc_mailer();
                        $mail->addAddress($student['email']);
                        $mail->isHTML(true);
                        $mail->Subject = 'StepCone General Registration - Payment Successful';
                        $mail->Body = "<div style='font-family:Arial,sans-serif;line-height:1.6;color:#333'><h2 style='color:#4CAF50'>StepCone General Registration</h2><p>Dear <strong>" . sc_h($student['username']) . "</strong>,</p><p>Your payment has been confirmed.</p><p><strong>Stepcone ID:</strong> " . sc_h($sid) . "<br><strong>Amount:</strong> ₹" . sc_h($package) . "<br><strong>Transaction ID:</strong> " . sc_h($txnid) . "</p><p>Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p></div>";
                        sc_send_with_fallback($mail);
                    } catch (Throwable $me) {
                        error_log('easebuzz_webhook: pass mail failed: ' . $me->getMessage());
                    }
                }
            } elseif ($isTerminalFail) {
                $changed = sc_exec("UPDATE non_gmrit SET TransStatus = '0' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
                $action = $changed > 0 ? 'pass_marked_failed' : 'pass_unchanged';
                if ($changed > 0) sc_pw_audit("WEBHOOK_FAIL type=pass txnid=$txnid status=$statusLower");
            }
        }
    }

    // 3. Bulk College Registration (bulk_registrations.txnid)
    if (!$handled) {
        try {
            $bulk = sc_row('SELECT id, amount_paid, status FROM bulk_registrations WHERE txnid = ? LIMIT 1', [$txnid]);
            if ($bulk) {
                $handled = true;
                if ($isSuccess && sc_same_amount($paidAmt, (float) $bulk['amount_paid'])) {
                    // Do not silently flip bulk_registrations without creating student accounts; log for admin action.
                    $action = 'bulk_paid_needs_account_sync';
                    sc_pw_audit("WEBHOOK_BULK_PAID_MANUAL txnid=$txnid amount=$paidAmt");
                } elseif ($isTerminalFail) {
                    $changed = sc_exec("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'", [$txnid]);
                    $action = $changed > 0 ? 'bulk_marked_failed' : 'bulk_unchanged';
                    if ($changed > 0) sc_pw_audit("WEBHOOK_FAIL type=bulk txnid=$txnid status=$statusLower");
                }
            }
        } catch (Throwable $be) {
            // bulk_registrations table may not exist on older snapshots
        }
    }

    echo json_encode(['ok' => true, 'txnid' => $txnid, 'handled' => $handled, 'action' => $action]);
} catch (Throwable $e) {
    error_log('easebuzz_webhook error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Internal error']);
}
