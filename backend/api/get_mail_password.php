<?php
// "Forgot password": emails the student a one-time reset link (valid 30 minutes). Passwords are hashed,
// so the old password can no longer be sent. The reply is the same whether or not the email is registered.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
sc_json_headers('POST');
sc_load_phpmailer();

use PHPMailer\PHPMailer\PHPMailer;

Response::requireMethod('POST');
$in = Response::input();
$email = strtolower(trim((string) ($in['email'] ?? '')));
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    Response::error('Enter your registered email address.');
}
$generic = 'If that email is registered, a password reset link has been sent. It works for 30 minutes.';

try {
    $db = sc_db();
} catch (Throwable $e) {
    error_log('[reset] database: ' . $e->getMessage());
    Response::error('Could not connect to the database.');
}

$found = sc_pw_find($db, $email);
if (!$found) {
    Response::success($generic);               // do not reveal whether the email exists
}
[$table, $user] = $found;

// one link per address every 2 minutes, so nobody can flood a student's inbox
$state = sc_pw_state_read();
$now = time();
$state['tokens'] = array_filter($state['tokens'] ?? [], fn($t) => ($t['exp'] ?? 0) > $now);
if (($state['last'][$email] ?? 0) > $now - 120) {
    Response::success($generic);
}
$token = bin2hex(random_bytes(24));
$state['tokens'][hash('sha256', $token)] = ['email' => $email, 'exp' => $now + 1800];
$state['last'][$email] = $now;
sc_pw_state_write($state);

$link = sc_pw_site_url() . '/reset-password?token=' . $token;
$username = htmlspecialchars((string) ($user['username'] ?? 'student'), ENT_QUOTES, 'UTF-8');

try {
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    sc_smtp($mail);
    $mail->addAddress($email);
    $mail->isHTML(true);
    $mail->Subject = 'StepCone: reset your password';
    $mail->Body = "
<div style='font-family: Arial, sans-serif; color: #333; line-height: 1.6; background-color: #f4f7f6; padding: 20px;'>
  <div style='max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; padding: 20px;'>
    <h2 style='text-align: center; color: #1a4fd6;'>StepCone password reset</h2>
    <p>Dear <strong>$username</strong>,</p>
    <p>We received a request to reset your StepCone password. Press the button below to choose a new one. The link works once and expires in 30 minutes.</p>
    <p style='text-align: center; margin: 24px 0;'>
      <a href='$link' style='background: #2f6bff; color: #fff; padding: 12px 22px; border-radius: 8px; text-decoration: none; font-weight: bold;'>Choose a new password</a>
    </p>
    <p style='font-size: 13px; color: #555;'>If the button does not work, copy this address into your browser:<br>$link</p>
    <p style='font-size: 13px; color: #555;'>If you did not ask for this, ignore this email; your password stays the same.</p>
    <p>Best regards,<br><strong>StepCone Team</strong><br>Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p>
  </div>
</div>";
    $mail->AltBody = "Reset your StepCone password (valid 30 minutes): $link";
    sc_smtp_send($mail, 'StepCone Team');
    Response::success($generic);
} catch (Throwable $e) {
    error_log('[reset] mail: ' . $e->getMessage());
    Response::error('Could not send the email. Please try again in a few minutes.');
}
