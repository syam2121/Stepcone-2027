<?php
// Admin/treasurer only: set a student's password. POST { email, password? , notify? }
//  - no "password": a temporary one is generated
//  - "notify": true: the temporary password is also emailed to the student
// The new password is stored as a hash; it is returned once so the admin can read it out. The old one is never shown.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require dirname(__DIR__) . '/admin_guard.php';          // stops here without a valid admin token
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$in = Response::input();
$email = strtolower(trim((string) ($in['email'] ?? '')));
$given = trim((string) ($in['password'] ?? ''));
$notify = !empty($in['notify']);
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    Response::error('A valid student email is required.');
}
if ($given !== '' && strlen($given) < 6) {
    Response::error('The new password must be at least 6 characters.');
}
$plain = $given !== '' ? $given : sc_pw_temp(10);

try {
    $db = sc_db();
    $found = sc_pw_find($db, $email);
    if (!$found) {
        Response::error('No student with that email.');
    }
    sc_pw_set($db, $found[0], $found[1]['email'], $plain);
} catch (Throwable $e) {
    error_log('[admin reset] ' . $e->getMessage());
    Response::error('Could not reset the password.');
}
sc_pw_audit('PASSWORD_RESET_BY_ADMIN ' . $email . ($notify ? ' (emailed)' : ''));

$emailed = false;
if ($notify) {
    try {
        sc_load_phpmailer();
        $mail = new PHPMailer\PHPMailer\PHPMailer(true);
        $mail->isSMTP();
        $mail->SMTPAuth = true;
        $mail->SMTPSecure = 'tls';
        $mail->Port = 587;
        sc_smtp($mail);
        $mail->addAddress($email);
        $mail->isHTML(true);
        $mail->Subject = 'StepCone: your password was reset';
        $name = htmlspecialchars((string) ($found[1]['username'] ?? 'student'), ENT_QUOTES, 'UTF-8');
        $mail->Body = "<div style='font-family: Arial, sans-serif; color: #333; line-height: 1.6;'><p>Dear <strong>$name</strong>,</p>"
            . "<p>The StepCone team has reset your password. Sign in with this temporary password and then change it from your profile:</p>"
            . "<p style='font-size: 18px; letter-spacing: 2px;'><strong>" . htmlspecialchars($plain, ENT_QUOTES, 'UTF-8') . "</strong></p>"
            . "<p>Best regards,<br><strong>StepCone Team</strong></p></div>";
        $mail->AltBody = "Your StepCone password was reset. Temporary password: $plain  (change it from your profile after signing in)";
        sc_smtp_send($mail, 'StepCone Team');
        $emailed = true;
    } catch (Throwable $e) {
        error_log('[admin reset] mail: ' . $e->getMessage());
    }
}

Response::success('Password reset.', ['email' => $email, 'password' => $plain, 'emailed' => $emailed]);
