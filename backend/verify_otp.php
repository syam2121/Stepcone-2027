<?php
// Checks the code a visitor typed against the one kept in their session (see otp.php).
// 5 wrong tries or 5 minutes and the code is dead. A correct code marks that email as verified for sign-up.
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

$in = json_decode((string) file_get_contents('php://input'));
$email = strtolower(trim((string) ($in->email ?? '')));
$code = preg_replace('/\D+/', '', (string) ($in->otp ?? ''));
$o = $_SESSION['otp'] ?? null;

if (!$o || $email === '' || $o['email'] !== $email || time() > $o['exp'] || $o['tries'] >= 5) {
    echo json_encode(["status" => "error", "message" => "That code has expired. Please ask for a new one."]);
    exit;
}
if ($code === '' || !hash_equals($o['hash'], hash('sha256', $code))) {
    $_SESSION['otp']['tries']++;
    echo json_encode(["status" => "error", "message" => "That code is not right."]);
    exit;
}
unset($_SESSION['otp']);
$_SESSION['otp_ok_email'] = $email;
$_SESSION['otp_ok_until'] = time() + 1800;
echo json_encode(["status" => "success"]);
