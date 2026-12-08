<?php
// A student asks for a coordinator account for an event: POST { username, password, name, event_name, mobile, email? }
// The account is saved as PENDING. It cannot sign in, and sees nothing, until an admin approves it
// (Admin -> Coordinators). Open to everyone, so it is limited and checked:
//   - at most 5 requests per network per hour, and at most 8 waiting requests for one event, 150 in all
//   - the event must exist on the website, the username must be free, the password at least 8 characters
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/rate_limit.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('POST');

Response::requireMethod('POST');
$in = Response::input();
$username = trim((string) ($in['username'] ?? ''));
$password = (string) ($in['password'] ?? '');
$name = trim((string) ($in['name'] ?? ''));
$event = trim((string) ($in['event_name'] ?? ''));
$mobile = trim((string) ($in['mobile'] ?? ''));
$email = trim((string) ($in['email'] ?? ''));

if (!preg_match('/^[A-Za-z0-9._-]{3,40}$/', $username)) Response::error('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
if (strlen($password) < 8 || strlen($password) > 100) Response::error('Choose a password of at least 8 characters.');
if ($name === '' || mb_strlen($name) > 100) Response::error('Please enter your full name.');
if (!preg_match('/^[6-9][0-9]{9}$/', $mobile)) Response::error('Enter a 10-digit mobile number.');
if ($email !== '' && (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150)) Response::error('That email address is not valid.');
if (!in_array($event, sc_coord_event_names(), true)) Response::error('Please choose an event from the list.');

[$allowed, $wait] = sc_rl_hit([['coord_request_ip', sc_rl_key((string) ($_SERVER['REMOTE_ADDR'] ?? '0')), 5, 3600]]);
if (!$allowed) Response::error('Too many requests from this network. Please try again later.', ['retry_after' => $wait], 429);

try {
    $db = sc_db();
    sc_coord_ensure_table($db);

    $st = $db->prepare("SELECT COUNT(*) FROM coordinators WHERE status = 'pending' AND event_name = :e");
    $st->execute([':e' => $event]);
    if ((int) $st->fetchColumn() >= 8) Response::error('This event already has several requests waiting for approval. Please contact the STEPCONE team.');
    if ((int) $db->query("SELECT COUNT(*) FROM coordinators WHERE status = 'pending'")->fetchColumn() >= 150) {
        Response::error('Too many requests are waiting right now. Please try again later.');
    }

    $ins = $db->prepare("INSERT INTO coordinators (username, password_hash, name, email, mobile, event_name, status, requested_at)
                         VALUES (:u, :h, :n, :e, :m, :ev, 'pending', NOW())");
    $ins->execute([':u' => $username, ':h' => sc_pw_hash($password), ':n' => $name, ':e' => $email ?: null, ':m' => $mobile, ':ev' => $event]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') Response::error('That username is already taken. Please choose another.');
    error_log('[coord request] ' . $e->getMessage());
    Response::error('Could not send the request. Please try again.');
}
sc_pw_audit('COORDINATOR_REQUESTED ' . $username . ' event=' . $event);
Response::success('Request sent. An admin must approve it before you can sign in.');
