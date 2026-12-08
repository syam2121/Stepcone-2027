<?php
// Admin only: manage event coordinator accounts.
//   POST { action: "list" }
//   POST { action: "save", id?, username, name, event_name, email?, mobile?, password? }   (password empty on a new account = generated)
//   POST { action: "approve", id }   a student's request becomes an active account
//   POST { action: "reject", id }    the request is refused (the person is told at sign-in)
//   POST { action: "delete", id }
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
require dirname(__DIR__) . '/admin_guard.php';          // stops here without a valid admin token
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$in = Response::input();
$action = (string) ($in['action'] ?? 'list');

try {
    $db = sc_db();
    sc_coord_ensure_table($db);

    if ($action === 'list') {
        $rows = $db->query("SELECT id, username, name, email, mobile, event_name, status, requested_at, created FROM coordinators ORDER BY FIELD(status, 'pending', 'approved', 'rejected'), event_name, username")->fetchAll(PDO::FETCH_ASSOC);
        Response::success('ok', ['coordinators' => $rows]);
    }

    if ($action === 'approve' || $action === 'reject') {
        $newStatus = $action === 'approve' ? 'approved' : 'rejected';
        $st = $db->prepare("UPDATE coordinators SET status = :s, reviewed_at = NOW() WHERE id = :id AND status = 'pending'");
        $st->execute([':s' => $newStatus, ':id' => (int) ($in['id'] ?? 0)]);
        if ($st->rowCount() === 0) Response::error('That request was already handled or no longer exists.');
        sc_pw_audit('COORDINATOR_' . strtoupper($newStatus) . ' id=' . (int) ($in['id'] ?? 0));
        Response::success($action === 'approve' ? 'Approved. They can sign in now.' : 'Request rejected.');
    }

    if ($action === 'delete') {
        $st = $db->prepare('DELETE FROM coordinators WHERE id = :id');
        $st->execute([':id' => (int) ($in['id'] ?? 0)]);
        sc_pw_audit('COORDINATOR_DELETED id=' . (int) ($in['id'] ?? 0));
        Response::success('Coordinator removed.');
    }

    if ($action === 'save') {
        $id = (int) ($in['id'] ?? 0);
        $username = trim((string) ($in['username'] ?? ''));
        $name = trim((string) ($in['name'] ?? ''));
        $event = trim((string) ($in['event_name'] ?? ''));
        $email = trim((string) ($in['email'] ?? ''));
        $mobile = trim((string) ($in['mobile'] ?? ''));
        $password = trim((string) ($in['password'] ?? ''));
        if (!preg_match('/^[A-Za-z0-9._-]{3,40}$/', $username)) {
            Response::error('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
        }
        if ($name === '' || $event === '') {
            Response::error('Name and event are required.');
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('That email address is not valid.');
        }
        if ($password !== '' && strlen($password) < 6) {
            Response::error('Password must be at least 6 characters.');
        }

        $shown = null;
        if ($id > 0) {
            $st = $db->prepare('UPDATE coordinators SET username = :u, name = :n, email = :e, mobile = :m, event_name = :ev WHERE id = :id');
            $st->execute([':u' => $username, ':n' => $name, ':e' => $email ?: null, ':m' => $mobile ?: null, ':ev' => $event, ':id' => $id]);
            if ($password !== '') {
                $db->prepare('UPDATE coordinators SET password_hash = :h WHERE id = :id')->execute([':h' => sc_pw_hash($password), ':id' => $id]);
                $shown = $password;
            }
            sc_pw_audit('COORDINATOR_UPDATED ' . $username . ' event=' . $event . ($password !== '' ? ' (password changed)' : ''));
        } else {
            $plain = $password !== '' ? $password : sc_pw_temp(10);
            $st = $db->prepare("INSERT INTO coordinators (username, password_hash, name, email, mobile, event_name, status, reviewed_at) VALUES (:u, :h, :n, :e, :m, :ev, 'approved', NOW())");
            $st->execute([':u' => $username, ':h' => sc_pw_hash($plain), ':n' => $name, ':e' => $email ?: null, ':m' => $mobile ?: null, ':ev' => $event]);
            $shown = $plain;
            sc_pw_audit('COORDINATOR_CREATED ' . $username . ' event=' . $event);
        }
        Response::success('Saved.', $shown !== null ? ['password' => $shown, 'username' => $username] : ['username' => $username]);
    }

    Response::error('Unknown action.');
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        Response::error('That username is already taken.');
    }
    error_log('[coordinators] ' . $e->getMessage());
    Response::error('Could not save. Please try again.');
}
