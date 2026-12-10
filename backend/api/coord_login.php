<?php
// Department SPOC sign-in: POST { username, password } -> { token, username, name, dept, sub_dept, event }
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('POST');

Response::requireMethod('POST');
$in = Response::input();
$username = trim((string) ($in['username'] ?? ''));
$password = (string) ($in['password'] ?? '');
if ($username === '' || $password === '') {
    Response::error('Enter your username and password.');
}

// 10 wrong tries per address and username in 15 minutes
$file = dirname(__DIR__) . '/admin_api/state/coord_login_attempts.json';
$key = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '-') . '|' . strtolower($username));
$all = json_decode((string) @file_get_contents($file), true) ?: [];
$recent = array_values(array_filter($all[$key] ?? [], fn($t) => $t > time() - 900));
if (count($recent) >= 10) {
    Response::error('Too many attempts. Please try again in 15 minutes.');
}

try {
    $db = sc_db();
    sc_coord_ensure_table($db);
    $st = $db->prepare('SELECT username, password_hash, name, email, mobile, event_name, dept, sub_dept, status FROM coordinators WHERE username = :u LIMIT 1');
    $st->execute([':u' => $username]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
} catch (Throwable $e) {
    error_log('[coord login] ' . $e->getMessage());
    Response::error('Could not sign in right now.');
}

if (!$row || !password_verify($password, $row['password_hash'])) {
    $recent[] = time();
    $all[$key] = $recent;
    @file_put_contents($file, json_encode($all), LOCK_EX);
    usleep(400000);
    Response::error('Wrong username or password.');
}

if (($row['status'] ?? 'approved') === 'pending') {
    Response::error('Your request is waiting for an admin to approve it. You can sign in once it is approved.', ['pending' => true]);
}
if (($row['status'] ?? 'approved') === 'rejected') {
    Response::error('This SPOC request was not approved. Please contact the STEPCONE team.');
}

$dept = sc_coord_norm_dept((string) ($row['dept'] ?? ''));
$event = trim((string) ($row['event_name'] ?? ''));
// Backwards compatibility if an older SPOC row had only event_name
if ($dept === '' && $event !== '') {
    $dept = sc_coord_norm_dept($event);
    if (!in_array($dept, sc_coord_departments(), true)) {
        $dept = '';
    }
}
$subDept = trim((string) ($row['sub_dept'] ?? ''));

sc_pw_audit('SPOC_LOGIN ' . $row['username'] . ' dept=' . ($dept ?: $event));
Response::success('Signed in.', [
    'token' => sc_coord_make_token($row['username'], $dept, $subDept, $event),
    'username' => $row['username'],
    'name' => $row['name'],
    'email' => $row['email'] ?? '',
    'mobile' => $row['mobile'] ?? '',
    'dept' => $dept,
    'sub_dept' => $subDept,
    'event' => $event,
]);
