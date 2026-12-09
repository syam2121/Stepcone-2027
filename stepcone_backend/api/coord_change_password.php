<?php
// Self-service SPOC password change: POST { current_password, new_password } with X-Coord-Token.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('POST', 'Content-Type, X-Coord-Token');

Response::requireMethod('POST');
$who = sc_coord_require();
$user = (string) ($who['user'] ?? '');
$in = Response::input();
$cur = (string) ($in['current_password'] ?? '');
$next = (string) ($in['new_password'] ?? '');

if ($cur === '' || strlen($next) < 8 || strlen($next) > 100) {
    Response::error('Enter your current password and a new password of at least 8 characters.');
}

try {
    $db = sc_db();
    $st = $db->prepare('SELECT id, password_hash FROM coordinators WHERE username = :u LIMIT 1');
    $st->execute([':u' => $user]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row || !password_verify($cur, $row['password_hash'])) {
        Response::error('Current password is incorrect.');
    }
    $db->prepare('UPDATE coordinators SET password_hash = :h WHERE id = :id LIMIT 1')
        ->execute([':h' => sc_pw_hash($next), ':id' => $row['id']]);
    sc_pw_audit('SPOC_PASSWORD_CHANGED ' . $user);
    Response::success('Password updated.');
} catch (Throwable $e) {
    error_log('[coord change password] ' . $e->getMessage());
    Response::error('Could not update password.');
}
