<?php
// Sends a 6-digit email code for sign-up. The code is kept on the server (in the visitor's session) and is
// NEVER sent back to the browser; verify_otp.php checks what the visitor types.
//
// Limits (all checked on the server, so clearing cookies does not get around them):
//   per email address : 1 code per minute, 5 per hour   (nobody can flood one inbox)
//   per network (IP)  : 200 codes per hour               (nobody can burn the mail account's daily quota)
//   per browser session: 30 seconds apart, 8 per hour   (as before)
// Also: an address that already has an account gets no code (it would only waste mail quota), and if the main
// mail account refuses to send, the optional second account (smtp2_* in admin_api/config.php) is tried.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/pw_common.php';
require_once __DIR__ . '/utils/rate_limit.php';
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

use PHPMailer\PHPMailer\PHPMailer;

sc_load_phpmailer();

function fail($msg, $code = 200, array $extra = [])
{
    http_response_code($code);
    echo json_encode(array_merge(["status" => "error", "message" => $msg], $extra));
    exit;
}

function wait_text(int $s): string
{
    return $s >= 90 ? 'about ' . ceil($s / 60) . ' minutes' : $s . ' seconds';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail('Invalid request method.', 405);
$in = json_decode((string) file_get_contents('php://input'));
if (json_last_error() !== JSON_ERROR_NONE || !isset($in->email) || !isset($in->username)) fail('Email or username is missing.');

$email = trim((string) $in->email);
$username = trim((string) $in->username);
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) fail('Invalid email address.');
if ($username === '' || mb_strlen($username) > 80) fail('Please enter your name first.');

// 1. an address that already has an account does not need a code
try {
    $db = sc_db();
    if (sc_pw_find($db, $email)) {
        fail('This email is already registered. Please sign in instead.', 200, ['registered' => true]);
    }
} catch (Throwable $e) {
    error_log('otp.php: could not check the email: ' . $e->getMessage());   // keep going: sign-up checks again at the end
}

// 2. limits that cannot be dodged by dropping the session cookie
$conf = sc_conf();
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '0');
$emailKey = sc_rl_key($email);
[$allowed, $wait, $which] = sc_rl_hit([
    ['otp_email_min', $emailKey, 1, (int) ($conf['otp_email_cooldown'] ?? 60)],
    ['otp_email_hour', $emailKey, (int) ($conf['otp_email_per_hour'] ?? 5), 3600],
    ['otp_ip_hour', sc_rl_key($ip), (int) ($conf['otp_ip_per_hour'] ?? 200), 3600],
]);
if (!$allowed) {
    sc_stat_inc('otp_limited');
    if ($which === 'otp_ip_hour') fail('Too many codes were requested from this network. Please try again in ' . wait_text($wait) . '.', 429, ['retry_after' => $wait]);
    fail('A code was already sent to this email. Please check your inbox and spam folder, or wait ' . wait_text($wait) . ' before asking again.', 429, ['retry_after' => $wait]);
}

// 3. the per-browser limits as before
$now = time();
$sent = array_values(array_filter($_SESSION['otp_sent'] ?? [], fn($t) => $t > $now - 3600));
if ($sent && $now - end($sent) < 30) { sc_rl_undo('otp_email_min', $emailKey); sc_rl_undo('otp_email_hour', $emailKey); sc_rl_undo('otp_ip_hour', sc_rl_key($ip)); fail('Please wait 30 seconds before asking for another code.', 429); }
if (count($sent) >= 8) { sc_rl_undo('otp_email_min', $emailKey); sc_rl_undo('otp_email_hour', $emailKey); sc_rl_undo('otp_ip_hour', sc_rl_key($ip)); fail('Too many codes requested. Please try again later.', 429); }

$otp = random_int(100000, 999999);
$safeName = htmlspecialchars($username, ENT_QUOTES, 'UTF-8');

function build_otp_mail(string $email, string $safeName, int $otp, bool $backup)
{
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    $mail->Timeout = 15;                         // a dead mail server must not hang the sign-up page
    if ($backup) {
        if (!sc_smtp_backup($mail)) return null;
    } else {
        sc_smtp($mail);
    }
    $mail->addAddress($email);
    $mail->isHTML(true);
    $mail->Subject = 'StepCone Email OTP verification';
    $mail->Body = "
    <div style='font-family: Arial, sans-serif; color: #333; line-height: 1.6; background-color: #f4f7f6; padding: 20px;'>
        <div style='max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); padding: 20px;'>
            <h2 style='text-align: center; color: #4CAF50; font-size: 24px;'>StepCone OTP Verification</h2>
            <p style='font-size: 14px; color: #555;'>Dear <strong>$safeName</strong>,</p>
            <p style='font-size: 14px; color: #555;'>Please use the One-Time Password (OTP) below to verify your email:</p>
            <div style='text-align: center; margin: 20px 0;'>
                <span style='display: inline-block; padding: 8px 17px; font-size: 1.5em; color: #fff; background-color:rgba(10, 100, 196, 0.72); border-radius: 6px; letter-spacing: 2px;'>$otp</span>
            </div>
            <p style='font-size: 13px; color: #555;'>This OTP is valid for <strong>5 minutes</strong>. If you did not request it, please ignore this message.</p>
            <p style='font-size: 14px;'><strong>StepCone Team</strong></p>
        </div>
    </div>";
    $mail->AltBody = "Your StepCone verification code is $otp. It is valid for 5 minutes.";
    return $mail;
}

// 4. send: main account first, then the second one if there is one
$delivered = false;
$reason = '';
try {
    build_otp_mail($email, $safeName, $otp, false)->send();
    $delivered = true;
    sc_stat_inc('otp_sent_main');
} catch (Throwable $e) {
    $reason = $e->getMessage();
    error_log('otp.php main mail failed: ' . $reason);
    try {
        $second = build_otp_mail($email, $safeName, $otp, true);
        if ($second) {
            $second->send();
            $delivered = true;
            sc_stat_inc('otp_sent_backup');
            sc_pw_audit('OTP_MAIL_MAIN_FAILED_USED_BACKUP');
        }
    } catch (Throwable $e2) {
        $reason .= ' | backup: ' . $e2->getMessage();
        error_log('otp.php backup mail failed: ' . $e2->getMessage());
    }
}

if (!$delivered) {
    // our side failed, not the student: give back the limit slots and keep a record for the admin
    sc_rl_undo('otp_email_min', $emailKey);
    sc_rl_undo('otp_email_hour', $emailKey);
    sc_rl_undo('otp_ip_hour', sc_rl_key($ip));
    sc_stat_inc('otp_failed');
    sc_pw_audit('OTP_MAIL_FAILED ' . substr(preg_replace('/\s+/', ' ', $reason), 0, 160));
    fail('We could not send the code right now. Please try again in a few minutes.');
}

// only a code that really went out is remembered
$_SESSION['otp'] = ['hash' => hash('sha256', (string) $otp), 'email' => strtolower($email), 'exp' => $now + 300, 'tries' => 0];
unset($_SESSION['otp_ok_email']);
$sent[] = $now;
$_SESSION['otp_sent'] = $sent;
echo json_encode(["status" => "success", "message" => "OTP sent successfully."]);
