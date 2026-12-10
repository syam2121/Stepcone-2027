<?php
// A signed-in student changes their own password: POST { current, password }.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
session_start();
sc_json_headers('POST');

Response::requireMethod('POST');
$email = strtolower((string) ($_SESSION['myemail'] ?? ''));
if ($email === '') {
    Response::error('Please sign in first.');
}
$in = Response::input();
$current = trim((string) ($in['current'] ?? ''));
$new = trim((string) ($in['password'] ?? ''));
if (strlen($new) < 6) {
    Response::error('Choose a password of at least 6 characters.');
}

try {
    $db = sc_db();
    $found = sc_pw_find($db, $email);
    if (!$found || !sc_pw_check($current, (string) ($found[1]['pass'] ?? ''))) {
        Response::error('Your current password is not correct.');
    }
    sc_pw_set($db, $found[0], $found[1]['email'], $new);
} catch (Throwable $e) {
    error_log('[password] change: ' . $e->getMessage());
    Response::error('Could not change the password. Please try again.');
}
sc_pw_audit('PASSWORD_CHANGED ' . $email);
Response::success('Password changed.');
