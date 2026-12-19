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
                sc_send_event_confirmation_mails($rows);
            } catch (Throwable $e) {
                error_log('easebuzz_success: mail failed: ' . $e->getMessage());
            }
        }
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    error_log('easebuzz_success: rejected a response that failed verification (txnid ' . substr((string) ($_POST['txnid'] ?? ''), 0, 40) . ')');
}

$ok = in_array($outcome, ['paid', 'already'], true);
$billUrl = $ok ? sc_site_url() . '/profile?' . http_build_query([
    'autobill' => '1',
    'bill_type' => 'event',
    'txnid' => $txnid,
    'event' => $event_name,
    'teamId' => $team_id,
    'teamName' => $lead['Teamname'] ?? '',
    'amount' => $amount_db,
    'name' => $lead['name'] ?? '',
    'email' => $lead['email'] ?? '',
]) : sc_site_url() . '/profile';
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
                    <?php if (!$ok): ?><p><strong>Help desk:</strong> stepcone@gmritdu.edu.in · +91 80744 74892 (P. Khyathi Hasini, Vice-President) · +91 94942 75867 (V. V. Pavan Naidu, Joint Secretary 4)</p><?php endif; ?>
                </div>
                <div class="d-flex flex-wrap gap-2 mt-2">
                    <a href="<?php echo sc_h($billUrl); ?>" target="_top" class="btn btn-go"><?php echo $ok ? 'View Bill Receipt' : 'Go to Profile'; ?></a>
                    <?php if ($ok && $waLink !== ''): ?>
                        <a href="<?php echo sc_h($waLink); ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success text-white">Join the WhatsApp group</a>
                    <?php endif; ?>
                </div>
            </div>
            <div>
                <img src="./server_assets/<?php echo $ok ? 'pay_success.png' : 'pay_failure.jpg'; ?>" alt="" class="result-img" />
            </div>
        </div>
    </div>
    <?php if ($ok): ?>
    <script>
      setTimeout(function () {
        var dest = <?php echo json_encode($billUrl, JSON_UNESCAPED_SLASHES); ?>;
        try { (window.top || window).location.href = dest; } catch (e) { window.location.href = dest; }
      }, 1200);
    </script>
    <?php endif; ?>
</body>
</html>
