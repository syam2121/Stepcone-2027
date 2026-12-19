<?php
// Easebuzz sends the browser here when a college bulk payment fails or is cancelled (furl).
// Only a genuine reply for a pending bulk registration is marked Failed; a paid one is never touched.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/bulk_reg.php';
$resp = sc_easebuzz_verify($_POST);
$txnid = (string) ($resp['txnid'] ?? '');
if ($resp && !sc_is_success($resp) && $txnid !== '') {
    sc_bulk_pdo()->prepare("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'")->execute([$txnid]);
}
?>
<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Payment Not Completed</title>
<style>body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#0b1020;color:#e6f1ff;margin:0;padding:24px}.box{max-width:720px;margin:40px auto;padding:22px;border:2px solid #dc3545;border-radius:14px;background:#0f172a}h2{color:#ff6b6b}a{display:inline-block;margin-top:12px;background:#3685e0;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none}</style>
</head><body><div class="box"><strong>STEPCONE 2027 · College Bulk Registration</strong>
<h2>Payment Not Completed</h2><p>The payment did not go through, so nothing was charged and no passes were given. You can try again from the Bulk Registration page.</p>
<?php if ($txnid !== ''): ?><p>Transaction ID: <strong><?php echo sc_h($txnid); ?></strong></p><?php endif; ?>
<p><strong>Help desk:</strong> stepcone@gmritdu.edu.in · +91 80744 74892 · +91 94942 75867</p>
<a href="<?php echo sc_h(sc_site_url()); ?>/bulk-registration">Back to Bulk Registration</a></div></body></html>
