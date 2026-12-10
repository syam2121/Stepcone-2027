<?php
// Finishes a password reset: POST { token, password }. The token comes from the emailed link and works once.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
sc_json_headers('POST');

Response::requireMethod('POST');
$in = Response::input();
$token = (string) ($in['token'] ?? '');
$password = trim((string) ($in['password'] ?? ''));
if (!preg_match('/^[a-f0-9]{48}$/', $token)) {
    Response::error('This reset link is not valid. Ask for a new one.');
}
if (strlen($password) < 6) {
    Response::error('Choose a password of at least 6 characters.');
}

$state = sc_pw_state_read();
$key = hash('sha256', $token);
$entry = $state['tokens'][$key] ?? null;
if (!$entry || ($entry['exp'] ?? 0) < time()) {
    Response::error('This reset link has expired or was already used. Ask for a new one.');
}

try {
    $db = sc_db();
    $found = sc_pw_find($db, $entry['email']);
    if (!$found || !sc_pw_set($db, $found[0], $entry['email'], $password)) {
        Response::error('Could not update the password. Please try again.');
    }
} catch (Throwable $e) {
    error_log('[reset] ' . $e->getMessage());
    Response::error('Could not update the password. Please try again.');
}

unset($state['tokens'][$key]);                   // single use
sc_pw_state_write($state);
sc_pw_audit('PASSWORD_RESET_BY_LINK ' . $entry['email']);
Response::success('Your password has been changed. You can sign in now.');
