<?php
// Easebuzz sends the browser here after a college bulk payment (surl). The passes are given only when the reply's
// hash is genuine, the transaction is a pending bulk registration, and the amount equals the total saved for it.
require __DIR__ . '/pay_common.php';
require_once __DIR__ . '/utils/bulk_reg.php';
require_once __DIR__ . '/utils/passwords.php';

$resp = sc_easebuzz_verify($_POST);
$txnid = (string) ($resp['txnid'] ?? '');
$easepayid = (string) ($resp['easepayid'] ?? '');
$paid = (string) ($resp['amount'] ?? '');
$db = sc_bulk_pdo();
$bulk = null;
if ($resp && $txnid !== '') {
    $st = $db->prepare('SELECT * FROM bulk_registrations WHERE txnid = ? LIMIT 1');
    $st->execute([$txnid]);
    $bulk = $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

// unverified | paid | already | failed | mismatch
$outcome = 'unverified';
$made = $attached = $skipped = 0;
$mailQueue = [];
if ($resp && $bulk) {
    if (!sc_is_success($resp)) {
        $db->prepare("UPDATE bulk_registrations SET status = 'Failed' WHERE txnid = ? AND status = 'Pending'")->execute([$txnid]);
        $outcome = strtolower((string) $bulk['status']) === 'success' ? 'already' : 'failed';
    } elseif (!sc_same_amount($paid, (float) $bulk['amount_paid'])) {
        error_log("bulk_payment_success: amount $paid does not match " . $bulk['amount_paid'] . " for $txnid");
        $outcome = 'mismatch';
    } else {
        // claim the row once: a reload or a second callback cannot hand out passes twice
        $claim = $db->prepare("UPDATE bulk_registrations SET status = 'Success' WHERE txnid = ? AND status <> 'Success'");
        $claim->execute([$txnid]);
        if ($claim->rowCount() === 0) {
            $outcome = 'already';
        } else {
            $outcome = 'paid';
            $students = json_decode((string) $bulk['students_json'], true) ?: [];
            $stay = (int) $bulk['package'] === (int) sc_pass_prices()['withStay'] || !empty($students[0]['stay']);
            $find = $db->prepare('SELECT id, username, paid_amount, TransStatus, stepcone_id FROM non_gmrit WHERE LOWER(TRIM(email)) = ? LIMIT 1');
            foreach ($students as &$s) {
                $email = strtolower((string) $s['email']);
                $per = (string) (int) ($s['perHead'] ?? round((float) $bulk['amount_paid'] / max(1, (int) $bulk['student_count'])));
                $find->execute([$email]);
                $ex = $find->fetch(PDO::FETCH_ASSOC);
                $sid = 'SCB' . ($stay ? 'S' : 'P') . random_int(10000, 99999);
                $pwd = '';
                if ($ex && ((float) $ex['paid_amount'] > 0 || in_array((string) $ex['TransStatus'], ['1', 'success'], true))) {
                    $s['result'] = 'already had a pass (not changed)';     // bought one alone after the list was made
                    $skipped++;
                    continue;
                }
                if ($ex) {
                    $sid = trim((string) $ex['stepcone_id']) !== '' && $ex['stepcone_id'] !== 'Pending' ? $ex['stepcone_id'] : $sid;
                    $db->prepare("UPDATE non_gmrit SET mobile = COALESCE(NULLIF(TRIM(mobile), ''), NULLIF(TRIM(?), ''), ''), paid_amount = ?, accomodation = ?, stepcone_id = ?, TransStatus = '1', TransId = ? WHERE id = ?")
                       ->execute([(string) ($s['mobile'] ?? ''), $per, $stay ? '1' : '0', $sid, $txnid, (int) $ex['id']]);
                    $s['result'] = 'pass added to existing account';
                    $attached++;
                } else {
                    $pwd = 'Sc27@' . substr(str_shuffle('ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'), 0, 6);
                    $db->prepare("INSERT INTO non_gmrit (username, affiliated, clg_name, email, mobile, term, branch, gender, pass, accomodation, paid_amount, stepcone_id, TransStatus, TransId)
                                  VALUES (?, '0', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1', ?)")
                       ->execute([$s['name'], $bulk['college'], $email, $s['mobile'], $s['term'], $s['branch'], $s['gender'], password_hash($pwd, PASSWORD_BCRYPT),
                                  $stay ? '1' : '0', $per, $sid, $txnid]);
                    $s['result'] = 'account created';
                    $made++;
                }
                $s['stepcone_id'] = $sid;
                if (!empty($s['ref'])) {   // the group's referral code: each student counts for that council member
                    require_once __DIR__ . '/utils/referrals.php';
                    sc_ref_record($db, (string) $s['ref'], $email, (string) $s['name'], (string) $bulk['college'], '0');
                }
                $mailQueue[] = ['name' => $s['name'], 'email' => $email, 'sid' => $sid, 'pwd' => $pwd];
            }
            unset($s);
            $db->prepare('UPDATE bulk_registrations SET students_json = ? WHERE txnid = ?')->execute([json_encode($students, JSON_UNESCAPED_UNICODE), $txnid]);
            $bulk['students_json'] = json_encode($students);
        }
    }
}

$ok = in_array($outcome, ['paid', 'already'], true);
$title = $ok ? 'Bulk Registration Successful!' : ($outcome === 'failed' ? 'Payment Not Completed' : 'We Could Not Confirm This Payment');
$note = [
    'paid' => "Payment received. Every student now has a STEPCONE 2027 General Registration pass and gets an email with their sign-in details.",
    'already' => 'This payment was already recorded. The students have their passes.',
    'failed' => 'The payment did not go through, so nothing was charged for this attempt. You can try again from the Bulk Registration page.',
    'mismatch' => 'The amount received does not match this bulk registration. Please contact the help desk with your transaction ID; do not pay again.',
    'unverified' => 'This page could not verify a payment. If money was taken from your account, contact the help desk with your transaction ID.',
][$outcome];
$list = $bulk ? (json_decode((string) $bulk['students_json'], true) ?: []) : [];
$stayLabel = $bulk && (int) $bulk['package'] === (int) sc_pass_prices()['withStay'] ? 'With stay' : 'Pass only';
ob_start();
?>
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="icon" type="image/png" href="./server_assets/stepcone_favicon.png"><title><?php echo sc_h($title); ?></title>
<style>
  body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#0b1020;color:#e6f1ff;margin:0;padding:24px}
  .box{max-width:900px;margin:0 auto;padding:22px;border:2px solid <?php echo $ok ? '#72fc92c1' : '#dc3545'; ?>;border-radius:14px;background:#0f172a}
  h2{color:<?php echo $ok ? '#72fc92' : '#ff6b6b'; ?>;margin:0 0 8px}
  .k{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}
  .k div{background:#111a2e;border:1px solid #243049;border-radius:10px;padding:10px}
  .k b{display:block;font-size:1.1rem}
  table{width:100%;border-collapse:collapse;font-size:.9rem;margin-top:10px}
  th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #243049}
  a.btn{display:inline-block;margin-top:14px;background:#28a745;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none}
</style></head><body><div class="box">
  <div><strong>STEPCONE 2027 · College Bulk Registration</strong></div>
  <h2><?php echo sc_h($title); ?></h2>
  <p><?php echo sc_h($note); ?></p>
  <?php if ($bulk): ?>
  <div class="k">
    <div>College<b><?php echo sc_h($bulk['college']); ?></b></div>
    <div>Students<b><?php echo sc_h($bulk['student_count']); ?></b></div>
    <div>Package<b><?php echo sc_h($stayLabel); ?></b></div>
    <div>Total<b>₹<?php echo sc_h($bulk['amount_paid']); ?></b></div>
  </div>
  <?php endif; ?>
  <?php if ($txnid !== ''): ?><p>Transaction ID: <strong><?php echo sc_h($txnid); ?></strong><?php echo $easepayid !== '' ? ' · Easebuzz ID: ' . sc_h($easepayid) : ''; ?></p><?php endif; ?>
  <?php if ($ok && $list): ?>
  <table><tr><th>#</th><th>Student</th><th>Email</th><th>STEPCONE ID</th></tr>
  <?php foreach ($list as $i => $s): ?><tr><td><?php echo $i + 1; ?></td><td><?php echo sc_h($s['name'] ?? ''); ?></td><td><?php echo sc_h($s['email'] ?? ''); ?></td><td><?php echo sc_h($s['stepcone_id'] ?? '—'); ?></td></tr><?php endforeach; ?>
  </table>
  <p>Each student signs in at the STEPCONE website with their email (new accounts get a link by email to set their own password) and registers for individual events from their profile.</p>
  <?php endif; ?>
  <?php if (!$ok): ?><p><strong>Help desk:</strong> stepcone@gmritdu.edu.in · +91 80744 74892 (P. Khyathi Hasini) · +91 94942 75867 (V. V. Pavan Naidu)</p><?php endif; ?>
  <a class="btn" href="<?php echo sc_h(sc_site_url()); ?>/"><?php echo $ok ? 'Back to STEPCONE' : 'Back to the website'; ?></a>
</div></body></html>
<?php
// send the page first, then the emails (one per student can take a while)
$page = ob_get_clean();
header('Content-Length: ' . strlen($page));
header('Connection: close');
echo $page;
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else { @ob_flush(); flush(); }
if ($outcome !== 'paid') exit;
ignore_user_abort(true);
@set_time_limit(600);
$site = sc_site_url();
// new accounts get a "set your password" link instead of a password in the mail
$setLinks = sc_pw_issue_links(array_column(array_filter($mailQueue, fn($m) => $m['pwd'] !== ''), 'email'), $site);
foreach ($mailQueue as $m) {
    try {
        $mail = sc_mailer();
        $mail->addAddress($m['email'], $m['name']);
        $mail->isHTML(true);
        $mail->Subject = 'STEPCONE 2027 - Your General Registration pass (' . $m['sid'] . ')';
        $cred = $m['pwd'] !== '' && isset($setLinks[$m['email']])
            ? sc_pw_set_link_html($m['email'], $setLinks[$m['email']])
            : "<p>Sign in with your email <strong>" . sc_h($m['email']) . "</strong> and your existing password (forgot it? use <em>Forgot password</em> on the sign-in page).</p>";
        $mail->Body = "<div style='font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:620px;margin:0 auto;'>"
            . "<h2 style='color:#1a7a34;'>STEPCONE 2027 · General Registration confirmed</h2>"
            . "<p>Dear <strong>" . sc_h($m['name']) . "</strong>,</p>"
            . "<p>" . sc_h($bulk['college']) . " has registered you for STEPCONE 2027 (29 &amp; 30 January 2027, GMRIT, Rajam).</p>"
            . "<div style='padding:12px 16px;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;'>"
            . "<div><strong>STEPCONE ID:</strong> " . sc_h($m['sid']) . "</div><div><strong>Package:</strong> " . sc_h($stayLabel) . "</div>"
            . "<div><strong>Transaction:</strong> " . sc_h($txnid) . "</div></div>$cred"
            . "<p>After setting your password, <a href='" . sc_h($site) . "/login'>sign in to STEPCONE 2027</a> and register for individual events from your profile.</p>"
            . "<p style='font-size:12px;color:#64748b;margin-top:16px;'>For enquiries: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p></div>";
        sc_send_with_fallback($mail);
    } catch (Throwable $e) {
        error_log('bulk_payment_success: student mail to ' . $m['email'] . ' failed: ' . $e->getMessage());
    }
}
// summary to the coordinator
try {
    $coordEmail = (string) ($resp['email'] ?? '');
    if (filter_var($coordEmail, FILTER_VALIDATE_EMAIL)) {
        $rows = '';
        foreach ($list as $i => $s) $rows .= '<tr><td>' . ($i + 1) . '</td><td>' . sc_h($s['name'] ?? '') . '</td><td>' . sc_h($s['email'] ?? '') . '</td><td>' . sc_h($s['stepcone_id'] ?? '—') . '</td></tr>';
        $mail = sc_mailer();
        $mail->addAddress($coordEmail);
        $mail->isHTML(true);
        $mail->Subject = 'STEPCONE 2027 - Bulk registration confirmed for ' . $bulk['college'] . ' (' . $bulk['student_count'] . ' students)';
        $mail->Body = "<div style='font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;'>"
            . "<h2 style='color:#1a7a34;'>Bulk registration confirmed</h2>"
            . "<p><strong>College:</strong> " . sc_h($bulk['college']) . "<br><strong>Students:</strong> " . sc_h($bulk['student_count'])
            . "<br><strong>Package:</strong> " . sc_h($stayLabel) . "<br><strong>Total paid:</strong> ₹" . sc_h($bulk['amount_paid'])
            . "<br><strong>Transaction:</strong> " . sc_h($txnid) . "</p>"
            . "<table border='1' cellpadding='6' style='border-collapse:collapse;font-size:13px;'><tr><th>#</th><th>Student</th><th>Email</th><th>STEPCONE ID</th></tr>$rows</table>"
            . "<p>Each student has been emailed their pass; students with a new account also got a link to set their own password.</p>"
            . "<p style='font-size:12px;color:#64748b;margin-top:14px;'>For enquiries: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p></div>";
        sc_send_with_fallback($mail);
    }
} catch (Throwable $e) {
    error_log('bulk_payment_success: coordinator mail failed: ' . $e->getMessage());
}
