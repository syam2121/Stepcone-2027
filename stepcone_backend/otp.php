<?php
// Sends a 6-digit email code for sign-up. The code is kept on the server (in the visitor's session) and is
// NEVER sent back to the browser; verify_otp.php checks what the visitor types. Limits: one code per 30 seconds
// and at most 8 per session per hour, so this cannot be used to flood someone's inbox.
require_once __DIR__ . '/db_conn.php';
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

use PHPMailer\PHPMailer\PHPMailer;

require './phpmailer/src/Exception.php';
require './phpmailer/src/PHPMailer.php';
require './phpmailer/src/SMTP.php';

function fail($msg, $code = 200) { http_response_code($code); echo json_encode(["status" => "error", "message" => $msg]); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail('Invalid request method.', 405);
$in = json_decode((string) file_get_contents('php://input'));
if (json_last_error() !== JSON_ERROR_NONE || !isset($in->email) || !isset($in->username)) fail('Email or username is missing.');

$email = trim((string) $in->email);
$username = trim((string) $in->username);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid email address.');
if ($username === '' || mb_strlen($username) > 80) fail('Please enter your name first.');

$now = time();
$sent = array_values(array_filter($_SESSION['otp_sent'] ?? [], fn($t) => $t > $now - 3600));
if ($sent && $now - end($sent) < 30) fail('Please wait 30 seconds before asking for another code.', 429);
if (count($sent) >= 8) fail('Too many codes requested. Please try again later.', 429);

$otp = random_int(100000, 999999);
$_SESSION['otp'] = ['hash' => hash('sha256', (string) $otp), 'email' => strtolower($email), 'exp' => $now + 300, 'tries' => 0];
unset($_SESSION['otp_ok_email']);
$sent[] = $now;
$_SESSION['otp_sent'] = $sent;

$safeName = htmlspecialchars($username, ENT_QUOTES, 'UTF-8');
try {
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    sc_smtp($mail);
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
    $mail->send();
    echo json_encode(["status" => "success", "message" => "OTP sent successfully."]);
} catch (Throwable $e) {
    error_log('otp.php mail failed: ' . $e->getMessage());
    fail('Failed to send the code. Please try again.');
}
