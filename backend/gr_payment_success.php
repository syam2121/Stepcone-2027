<?php
// Easebuzz sends the browser here after a general registration payment (surl).
// The student is marked paid only when the response hash is genuine, the transaction matches the
// attempt stored for that student, and the amount is one of the two packages.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/pass_prices.php';

$resp = sc_easebuzz_verify($_POST);
$txnid = $resp['txnid'] ?? '';
$easepayid = $resp['easepayid'] ?? '';
$status = $resp['status'] ?? '';
$userEmail = $resp ? ($resp['udf1'] !== '' ? $resp['udf1'] : $resp['email']) : '';
$paid = $resp['amount'] ?? '';

$student = $resp ? sc_row('SELECT username, email, paid_amount, stepcone_id, TransStatus, TransId FROM non_gmrit WHERE email = ? AND TransId = ? LIMIT 1', [$userEmail, $txnid]) : null;

// unverified | paid | already | failed | mismatch
$outcome = 'unverified';
// the paid amount must be one of today's two packages (passPrices in siteConfig.json); with stay or not follows from it
$package = 0;
foreach (sc_pass_standard_amounts() as $amt) {
    if (sc_same_amount($paid, $amt)) $package = (int) $amt;
}
$withStay = $package > 0 && sc_pass_is_stay($package);

if ($resp && $student) {
    if (!sc_is_success($resp)) {
        sc_exec("UPDATE non_gmrit SET TransStatus = '0' WHERE email = ? AND TransId = ? AND TransStatus = 'pending'", [$userEmail, $txnid]);
        $outcome = 'failed';
    } elseif ($package === 0) {
        error_log("gr_payment_success: unexpected amount $paid for $txnid");
        $outcome = 'mismatch';
    } else {
        // keep an existing Stepcone ID; otherwise make one (S = with stay, F = without)
        $sid = (string) ($student['stepcone_id'] ?? '');
        if ($sid === '' || $sid === '0' || $sid === 'Pending') {
            $sid = ($withStay ? 'SGR_S_' : 'SGR_F_') . substr((string) time(), -3) . random_int(111, 999);
        }
        $changed = sc_exec(
            "UPDATE non_gmrit SET TransStatus = '1', paid_amount = ?, accomodation = ?, stepcone_id = ?
             WHERE email = ? AND TransId = ? AND TransStatus <> '1'",
            [(string) $package, $withStay ? '1' : '0', $sid, $userEmail, $txnid]
        );
        $outcome = $changed > 0 ? 'paid' : 'already';

        if ($changed > 0) {
            if ($withStay) {
                $benefitsHtml = "<li><strong>Two-day on-campus accommodation with food.</strong></li>
<li><strong>Access to all STEPCONE events</strong> under General Registration. (Individual event registration required to participate in specific events.)</li>
<li><strong>Complimentary STEPCONE Kit</strong> containing event materials, goodies, and souvenir.</li>
<li><strong>Eligibility to attend</strong> all cultural programs, general events, and overnight events.</li>
<li><strong>Free registration</strong> for Paper Presentation event and one workshop of choice.</li>";
            } else {
                $benefitsHtml = "<li><strong>Accommodation and food are not included</strong> in this package.</li>
<li><strong>Campus access</strong> is permitted between 9:00 AM and 5:00 PM on both days.</li>
<li><strong>Not eligible</strong> to attend cultural programs or overnight events.</li>
<li><strong>Free registration</strong> for Paper Presentation event or one workshop of choice. (Individual event registration required to participate in specific competitions.)</li>";
            }
            try {
                $mail = sc_mailer();
                $mail->addAddress($student['email']);
                $mail->isHTML(true);
                $mail->Subject = 'StepCone General Registration - Payment Successful';
                $mail->Body = "
        <div style='font-family: Arial, sans-serif; line-height: 1.6; color: #333;'>
            <h2 style='color: #4CAF50; text-align: center;'>StepCone General Registration</h2>
            <p>Dear <strong>" . sc_h($student['username']) . "</strong>,</p>
            <p>Congratulations! Your payment for <strong>General Registration</strong> has been received successfully.</p>
            <p><strong style='font-size: 1.2em; color: #007BFF;'>Stepcone ID: " . sc_h($sid) . "</strong></p>
            <div style='background-color: #f0f8ff; border-left: 4px solid #007BFF; padding: 12px; margin: 15px 0;'>
                <p style='margin: 0;'><strong>Amount:</strong> ₹" . sc_h($package) . "</p>
                <p style='margin: 5px 0 0 0;'><strong>Transaction ID:</strong> " . sc_h($txnid) . "</p>
            </div>
            <h3 style='color: #007BFF; margin-top: 20px;'>Your Benefits:</h3>
            <ul style='line-height: 2; color: #555;'>$benefitsHtml</ul>
            <p style='margin-top: 20px; color: #666;'><strong>Important:</strong> Individual event registration is required to participate in specific events. You can register for individual events from your profile.</p>
            <hr style='border: none; height: 1px; background-color: #ddd; margin: 20px 0;'>
            <p style='text-align: center; font-size: 0.9em; color: #555;'>
                <strong>StepCone Team</strong><br>
                Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in' style='color: #007BFF;'>stepcone@gmritdu.edu.in</a><br>
                Contact: +91 80744 74892 · +91 94942 75867
            </p>
        </div>";
                sc_send_with_fallback($mail);
            } catch (Throwable $e) {
                error_log('gr_payment_success: mail failed: ' . $e->getMessage());
            }
        }
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    error_log('gr_payment_success: rejected a response that failed verification');
}

// what to show
$amount_db = $paid;
$stepcone_id = '';
if ($resp && $userEmail !== '') {
    $row = sc_row('SELECT paid_amount, stepcone_id FROM non_gmrit WHERE email = ? LIMIT 1', [$userEmail]);
    if ($row) {
        $amount_db = $row['paid_amount'] ?: $paid;
        $stepcone_id = $row['stepcone_id'];
    }
}
$ok = in_array($outcome, ['paid', 'already'], true);
$billUrl = $ok ? sc_site_url() . '/profile?' . http_build_query([
    'autobill' => '1',
    'bill_type' => 'pass',
    'txnid' => $txnid,
    'stepconeId' => $stepcone_id,
    'amount' => $amount_db,
    'name' => $student['username'] ?? '',
    'email' => $userEmail ?: ($student['email'] ?? ''),
]) : sc_site_url() . '/profile';
$title = $ok ? 'Payment Successful!' : ($outcome === 'failed' ? 'Payment Not Completed' : 'We Could Not Confirm This Payment');
$note = [
    'paid' => 'Your general registration is complete. A confirmation email is on its way.',
    'already' => 'This payment was already recorded. Your general registration is complete.',
    'failed' => 'The payment did not go through, so nothing was charged for this attempt.',
    'mismatch' => 'The amount received does not match a registration package. Please contact the help desk with your transaction ID; do not pay again.',
    'unverified' => 'This page could not verify a payment. If money was taken from your account, contact the help desk with your transaction ID.',
][$outcome];
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png">
<title><?php echo sc_h($title); ?></title>
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<style>
  @import url("https://fonts.googleapis.com/css2?family=Mulish:wght@200;400;600&display=swap");
  body { font-family: "Mulish", serif; background-color: #0b1020; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
  .box { padding: 20px; background: #0b1020; color: #e6f1ff; border: 2px solid <?php echo $ok ? '#72fc92c1' : '#dc3545'; ?>; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.35); max-width: 880px; width: 96%; }
  .box h2 { color: <?php echo $ok ? '#72fc92' : '#ff6b6b'; ?>; }
  .details p { margin: 8px 0; font-size: 16px; }
  .btn { padding: 10px 20px; border-radius: 8px; text-decoration: none; }
  .btn-success { background: #28a745; color: #fff; }
</style>
</head>
<body>
<div class="box">
  <div class="mb-2 text-center"><strong>STEPCONE-2027</strong></div>
  <div class="d-sm-flex align-items-start gap-4">
    <div class="flex-grow-1">
      <h2><?php echo sc_h($title); ?></h2>
      <p><?php echo sc_h($note); ?></p>
      <div class="details">
        <p><strong>General Registration</strong></p>
        <?php if ($amount_db !== ''): ?><p><strong>Amount:</strong> ₹<?php echo sc_h($amount_db); ?></p><?php endif; ?>
        <?php if ($ok): ?><p><strong>Stepcone ID:</strong> <?php echo sc_h($stepcone_id ?: 'Pending'); ?></p><?php endif; ?>
        <?php if ($txnid !== ''): ?><p><strong>Transaction ID (txnid):</strong> <?php echo sc_h($txnid); ?></p><?php endif; ?>
        <?php if ($easepayid !== ''): ?><p><strong>Easebuzz Payment ID:</strong> <?php echo sc_h($easepayid); ?></p><?php endif; ?>
        <?php if (!$ok): ?><p><strong>Help desk:</strong> stepcone@gmritdu.edu.in · +91 80744 74892 (P. Khyathi Hasini, Vice-President) · +91 94942 75867 (V. V. Pavan Naidu, Joint Secretary 4)</p><?php endif; ?>
      </div>
      <a href="<?php echo sc_h($billUrl); ?>" target="_top" class="btn btn-success"><?php echo $ok ? 'View Bill Receipt' : 'Go to Profile'; ?></a>
    </div>
    <div><img src="./server_assets/<?php echo $ok ? 'pay_success.png' : 'pay_failure.jpg'; ?>" alt="" style="width:260px"/></div>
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
