<?php
// Easebuzz sends the browser here when an event registration payment fails or is cancelled (furl).
// Only a genuine Easebuzz response can change anything, and only a pending order is marked failed,
// so this page can never undo a payment that already succeeded.
require __DIR__ . '/pay_common.php';

$resp = sc_easebuzz_verify($_POST);
$txnid = $resp['txnid'] ?? '';
$easepayid = $resp['easepayid'] ?? '';
$status = $resp['status'] ?? 'failure';

$lead = $resp ? sc_row('SELECT teamId, Eventname, name, email, amount FROM events WHERE TransId = ? LIMIT 1', [$txnid]) : null;
$team_id = $lead['teamId'] ?? '';
$event_name = $lead['Eventname'] ?? '';
$amount = $lead['amount'] ?? '';

if ($resp && $lead && !sc_is_success($resp)) {
    $changed = sc_exec("UPDATE events SET TransStatus = 'failed' WHERE TransId = ? AND TransStatus = 'pending'", [$txnid]);
    if ($changed > 0) {
        try {
            $mail = sc_mailer();
            $mail->addAddress($lead['email']);
            $mail->isHTML(true);
            $mail->Subject = 'StepCone Event Registration - Payment Failed';
            $mail->Body = "
        <div style='font-family: Arial, sans-serif; line-height: 1.6; color: #333;'>
            <h2 style='color: #dc3545; text-align: center;'>Payment Failed</h2>
            <p>Dear <strong>" . sc_h($lead['name']) . "</strong>,</p>
            <p>Unfortunately, your payment for the event <strong>" . sc_h($event_name) . "</strong> could not be processed.</p>
            <p><strong style='font-size: 1.1em; color: #dc3545;'>Team ID: " . sc_h($team_id) . "</strong></p>
            <div style='background-color: #f8d7da; border: 1px solid #f5c6cb; padding: 12px; border-radius: 4px; margin: 15px 0;'>
                <p style='margin: 0; color: #721c24;'><strong>Amount:</strong> ₹" . sc_h($amount) . "</p>
                <p style='margin: 5px 0 0 0; color: #721c24;'><strong>Transaction ID:</strong> " . sc_h($txnid) . "</p>
            </div>
            <p>Please try again or contact us for assistance.</p>
            <hr style='border: none; height: 1px; background-color: #ddd; margin: 20px 0;'>
            <p style='text-align: center; font-size: 0.9em; color: #555;'>
                <strong>StepCone Team</strong><br>
                Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in' style='color: #007BFF;'>stepcone@gmritdu.edu.in</a><br>
                Contact: +91 80744 74892 · +91 94942 75867
            </p>
        </div>";
            sc_send_with_fallback($mail);
        } catch (Throwable $e) {
            error_log('easebuzz_failure: mail failed: ' . $e->getMessage());
        }
    }
} elseif (!$resp && $_SERVER['REQUEST_METHOD'] === 'POST') {
    error_log('easebuzz_failure: ignored a response that failed verification');
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Payment Failure</title>
    <link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <style>
        @import url("https://fonts.googleapis.com/css2?family=Mulish:wght@200;400;600&display=swap");
        body { font-family: "Mulish", serif; background-color: #0b1020; color: #e6f1ff; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
        .failure-container { padding: 20px; background: #0b1020; border: 2px solid #dc3545; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.35); max-width: 880px; width: 96%; }
        .failure-container h1 { color: #ff6b6b; }
        .details { margin: 20px 0; }
        .details p { margin: 8px 0; font-size: 16px; }
        .btn { display: inline-block; padding: 10px 16px; border-radius: 8px; text-decoration: none; cursor: pointer; }
        .btn-danger { background-color: #dc3545; color: #fff; border: none; }
        .btn-info { background-color: #3685e0; color: #fff; border: none; }
        .fail-img { width: 280px; }
    </style>
</head>
<body>
    <div class="failure-container">
        <div class="mb-2 text-center"><strong>STEPCONE</strong></div>
        <div class="d-sm-flex align-items-start gap-4">
            <div class="flex-grow-1">
                <h1>Payment Failed</h1>
                <p>We’re sorry, your payment could not be processed. Nothing was charged for this attempt.</p>
                <div class="details">
                    <?php if ($event_name !== ''): ?><p><strong>Event:</strong> <?php echo sc_h($event_name); ?></p><?php endif; ?>
                    <?php if ($team_id !== ''): ?><p><strong>Team ID:</strong> <?php echo sc_h($team_id); ?></p><?php endif; ?>
                    <?php if ($amount !== ''): ?><p><strong>Amount:</strong> ₹<?php echo sc_h($amount); ?></p><?php endif; ?>
                    <?php if ($txnid !== ''): ?><p><strong>Transaction ID (txnid):</strong> <?php echo sc_h($txnid); ?></p><?php endif; ?>
                    <?php if ($easepayid !== ''): ?><p><strong>Easebuzz Payment ID:</strong> <?php echo sc_h($easepayid); ?></p><?php endif; ?>
                    <p><strong>Status:</strong> <?php echo sc_h($status); ?></p>
                </div>
                <a class="btn btn-danger" href="<?php echo sc_h(sc_site_url()); ?>/checkout">Retry Payment</a>
                <a class="btn btn-info" href="<?php echo sc_h(sc_site_url()); ?>/">Home</a>
            </div>
            <div>
                <img src="./server_assets/pay_failure.jpg" alt="Payment failed" class="fail-img">
            </div>
        </div>
    </div>
</body>
</html>
