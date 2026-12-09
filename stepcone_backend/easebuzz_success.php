<?php
// Easebuzz sends the browser here after an event registration payment (surl).
// A team is marked paid only when the response hash is genuine, the transaction exists,
// and the amount paid equals the amount stored when the payment was started.
require __DIR__ . '/pay_common.php';

$resp = sc_easebuzz_verify($_POST);
$txnid = $resp['txnid'] ?? '';
$easepayid = $resp['easepayid'] ?? '';

$rows = $resp ? sc_rows('SELECT teamId, Eventname, Teamname, name, email, mobile, amount, TransStatus FROM events WHERE TransId = ?', [$txnid]) : [];
$lead = $rows[0] ?? null;
$team_id = $lead['teamId'] ?? '';
$event_name = $lead['Eventname'] ?? '';
$amount_db = $lead['amount'] ?? '';

// unverified: the post did not come from Easebuzz, or the order is unknown
// paid / already: success (already = this page was reloaded)
// mismatch: genuine payment, but not for the amount of this order
// failed: Easebuzz says the payment did not go through
$outcome = 'unverified';
$waLink = $event_name !== '' ? sc_wa_event_link($event_name) : '';

if ($resp && $lead) {
    if (!sc_is_success($resp)) {
        sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
        $outcome = 'failed';
    } elseif (!sc_same_amount($resp['amount'], $amount_db)) {
        error_log("easebuzz_success: amount mismatch for $txnid (paid {$resp['amount']}, expected $amount_db)");
        $outcome = 'mismatch';
    } else {
        $changed = sc_exec("UPDATE events SET TransStatus = 'success' WHERE TransId = ? AND TransStatus <> 'success'", [$txnid]);
        $outcome = $changed > 0 ? 'paid' : 'already';

        // Email every member in the team once, the first time this payment is recorded
        if ($changed > 0) {
            try {
                $table = '';
                $recipients = [];
                foreach ($rows as $m) {
                    $table .= '<tr><td style="border:1px solid #ddd;padding:8px;">' . sc_h($m['name']) . '</td><td style="border:1px solid #ddd;padding:8px;">' . sc_h($m['email']) . '</td><td style="border:1px solid #ddd;padding:8px;">' . sc_h($m['mobile']) . '</td></tr>';
                    $em = strtolower(trim((string) ($m['email'] ?? '')));
                    if ($em !== '' && filter_var($em, FILTER_VALIDATE_EMAIL)) {
                        $recipients[$em] = $m['name'] ?: $lead['name'];
                    }
                }
                $waSection = '';
                if ($waLink !== '') {
                    $waEsc = sc_h($waLink);
                    $waSection = "
                        <div style='margin: 22px 0; padding: 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; text-align: center;'>
                            <p style='margin: 0 0 10px; font-weight: bold; color: #166534;'>Join the Official Event WhatsApp Group for updates &amp; schedules</p>
                            <a href='$waEsc' style='display:inline-block;padding:10px 22px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;'>Join WhatsApp Group</a>
                            <p style='margin: 8px 0 0; font-size: 12px; color: #475569; word-break: break-all;'>$waEsc</p>
                        </div>";
                }
                $profileUrl = sc_h(sc_site_url() . '/profile');

                foreach ($recipients as $toEmail => $toName) {
                    $mail = sc_mailer();
                    $mail->addAddress($toEmail, (string) $toName);
                    $mail->isHTML(true);
                    $mail->Subject = 'STEPCONE 2027 Registration Confirmed: ' . $event_name;
                    $mail->Body = "
        <div style='font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 640px; margin: 0 auto;'>
            <h2 style='color: #4f5625; text-align: center; margin-bottom: 6px;'>STEPCONE 2027 · Event Registration Confirmed</h2>
            <p>Dear <strong>" . sc_h($toName) . "</strong>,</p>
            <p>Your registration for <strong>" . sc_h($event_name) . "</strong> is confirmed (Team: <b style='color: #2563eb;'>" . sc_h($lead['Teamname']) . "</b>).</p>
            <p style='font-size: 1.05em;'><strong>Team ID:</strong> <span style='color: #2563eb;'>" . sc_h($team_id) . "</span></p>
            $waSection
            <p>Team members registered:</p>
            <table style='border-collapse: collapse; width: 100%; margin: 14px 0;'>
                <thead>
                    <tr style='background-color: #f1f5f9;'>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Name</th>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Email</th>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Mobile</th>
                    </tr>
                </thead>
                <tbody>$table</tbody>
            </table>
            <p>You can also view your registration status and WhatsApp group link anytime in your <a href='$profileUrl' style='color: #2563eb; font-weight: bold;'>Student Profile</a>.</p>
            <hr style='border: none; height: 1px; background: #e2e8f0; margin: 20px 0;'>
            <p style='text-align: center; font-size: 0.9em; color: #64748b;'>
                <strong>STEPCONE 2027 Team · GMRIT</strong><br>
                Email: <a href='mailto:stepcone@gmrit.edu.in' style='color: #2563eb;'>stepcone@gmrit.edu.in</a> · Help desk: +91 63000 74335
            </p>
        </div>";
                    sc_send_with_fallback($mail);
                }
            } catch (Throwable $e) {
                error_log('easebuzz_success: mail failed: ' . $e->getMessage());
            }
        }
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    error_log('easebuzz_success: rejected a response that failed verification (txnid ' . substr((string) ($_POST['txnid'] ?? ''), 0, 40) . ')');
}

$ok = in_array($outcome, ['paid', 'already'], true);
$titles = [
    'paid' => 'Payment Successful',
    'already' => 'Payment Successful',
    'failed' => 'Payment Not Completed',
    'mismatch' => 'We Could Not Confirm This Payment',
    'unverified' => 'We Could Not Confirm This Payment',
];
$notes = [
    'paid' => 'Your team is registered. Confirmation emails have been sent to the team.',
    'already' => 'This payment was already recorded. Your team is registered.',
    'failed' => 'The payment did not go through, so nothing was charged for this attempt. You can try again from the events page.',
    'mismatch' => 'The amount received does not match this registration. Please contact the help desk with your transaction ID; do not pay again.',
    'unverified' => 'This page could not verify a payment. If money was taken from your account, contact the help desk with your transaction ID.',
];
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title><?php echo sc_h($titles[$outcome]); ?></title>
    <link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <style>
        @import url("https://fonts.googleapis.com/css2?family=Mulish:wght@200;400;600&display=swap");
        body { font-family: "Mulish", serif; background-color: #0b1020; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
        .box { padding: 20px; background: #0b1020; color: #e6f1ff; border: 2px solid <?php echo $ok ? '#28a745' : '#dc3545'; ?>; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.35); max-width: 880px; width: 96%; }
        .box h2 { color: <?php echo $ok ? '#72fc92' : '#ff6b6b'; ?>; }
        .details { margin: 15px 0; }
        .details p { margin: 8px 0; font-size: 16px; }
        .btn { display: inline-block; padding: 10px 20px; border-radius: 8px; text-decoration: none; cursor: pointer; }
        .btn-go { background-color: #28a745; color: #fff; border: none; }
        .btn-go:hover { background-color: #218838; color: #fff; }
        .result-img { width: 240px; }
    </style>
</head>
<body>
    <div class="box">
        <div class="mb-2 text-center"><strong>STEPCONE</strong></div>
        <div class="d-sm-flex align-items-start gap-4">
            <div class="flex-grow-1">
                <h2><?php echo sc_h($titles[$outcome]); ?></h2>
                <p><?php echo sc_h($notes[$outcome]); ?></p>
                <div class="details">
                    <?php if ($event_name !== ''): ?><p><strong>Event Name:</strong> <?php echo sc_h($event_name); ?></p><?php endif; ?>
                    <?php if ($team_id !== ''): ?><p><strong>Team ID:</strong> <?php echo sc_h($team_id); ?></p><?php endif; ?>
                    <?php if ($amount_db !== ''): ?><p><strong>Amount:</strong> ₹<?php echo sc_h($amount_db); ?></p><?php endif; ?>
                    <?php if ($txnid !== ''): ?><p><strong>Transaction ID (txnid):</strong> <?php echo sc_h($txnid); ?></p><?php endif; ?>
                    <?php if ($easepayid !== ''): ?><p><strong>Easebuzz Payment ID:</strong> <?php echo sc_h($easepayid); ?></p><?php endif; ?>
                    <?php if (!$ok): ?><p><strong>Help desk:</strong> stepcone2027@gmail.com · +91 63000 74335</p><?php endif; ?>
                </div>
                <div class="d-flex flex-wrap gap-2 mt-2">
                    <a href="<?php echo sc_h(sc_site_url()); ?>/profile" class="btn btn-go">Go to Profile</a>
                    <?php if ($ok && $waLink !== ''): ?>
                        <a href="<?php echo sc_h($waLink); ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success text-white">Join Event WhatsApp Group</a>
                    <?php endif; ?>
                </div>
            </div>
            <div>
                <img src="./server_assets/<?php echo $ok ? 'pay_success.png' : 'pay_failure.jpg'; ?>" alt="" class="result-img" />
            </div>
        </div>
    </div>
</body>
</html>
