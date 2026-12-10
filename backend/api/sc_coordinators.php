<?php
// Admin only: manage department SPOC accounts.
//   POST { action: "list" }
//   POST { action: "save", id?, username, name, dept, sub_dept?, event_name?, email?, mobile?, password? }
//   POST { action: "approve", id }
//   POST { action: "reject", id }
//   POST { action: "delete", id }
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
require dirname(__DIR__) . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$in = Response::input();
$action = (string) ($in['action'] ?? 'list');

try {
    $db = sc_db();
    sc_coord_ensure_table($db);

    if ($action === 'list') {
        $rows = $db->query("SELECT id, username, name, email, mobile, dept, sub_dept, event_name, status, requested_at, created FROM coordinators ORDER BY FIELD(status, 'pending', 'approved', 'rejected'), dept, sub_dept, username")->fetchAll(PDO::FETCH_ASSOC);
        Response::success('ok', ['coordinators' => $rows]);
    }

    if ($action === 'approve' || $action === 'reject') {
        $newStatus = $action === 'approve' ? 'approved' : 'rejected';
        $st = $db->prepare("UPDATE coordinators SET status = :s, reviewed_at = NOW() WHERE id = :id AND status = 'pending'");
        $st->execute([':s' => $newStatus, ':id' => (int) ($in['id'] ?? 0)]);
        if ($st->rowCount() === 0) Response::error('That request was already handled or no longer exists.');
        sc_pw_audit('SPOC_' . strtoupper($newStatus) . ' id=' . (int) ($in['id'] ?? 0));
        Response::success($action === 'approve' ? 'Approved. They can sign in now.' : 'Request rejected.');
    }

    if ($action === 'delete') {
        $st = $db->prepare('DELETE FROM coordinators WHERE id = :id');
        $st->execute([':id' => (int) ($in['id'] ?? 0)]);
        sc_pw_audit('SPOC_DELETED id=' . (int) ($in['id'] ?? 0));
        Response::success('SPOC removed.');
    }

    if ($action === 'save') {
        $id = (int) ($in['id'] ?? 0);
        $username = trim((string) ($in['username'] ?? ''));
        $name = trim((string) ($in['name'] ?? ''));
        $dept = sc_coord_norm_dept((string) ($in['dept'] ?? ''));
        $subDept = trim((string) ($in['sub_dept'] ?? ''));
        $event = trim((string) ($in['event_name'] ?? ''));
        $email = trim((string) ($in['email'] ?? ''));
        $mobile = trim((string) ($in['mobile'] ?? ''));
        $password = trim((string) ($in['password'] ?? ''));

        if ($dept === '' && $event !== '') {
            $maybeDept = sc_coord_norm_dept($event);
            if (in_array($maybeDept, sc_coord_departments(), true)) {
                $dept = $maybeDept;
            }
        }
        if ($dept === '' || !in_array($dept, sc_coord_departments(), true)) {
            Response::error('Choose a valid department (CIVIL, MECH, ECE, EEE, CSE/IT/AI&ML/AI&DS, CENTRAL).');
        }
        if ($dept !== 'CSE/IT/AI&ML/AI&DS') {
            $subDept = '';
        } elseif ($subDept !== '' && !in_array($subDept, sc_coord_cse_roles(), true)) {
            Response::error('For CSE Allied, choose sub-department CSE, IT, AI&ML, or AI&DS.');
        }
        if ($event === '') {
            $event = $subDept !== '' ? "$dept ($subDept)" : $dept;
        }

        if (!preg_match('/^[A-Za-z0-9._-]{3,40}$/', $username)) {
            Response::error('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
        }
        if ($name === '') {
            Response::error('Name is required.');
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('That email address is not valid.');
        }
        if ($password !== '' && strlen($password) < 6) {
            Response::error('Password must be at least 6 characters.');
        }

        $shown = null;
        if ($id > 0) {
            $st = $db->prepare('UPDATE coordinators SET username = :u, name = :n, email = :e, mobile = :m, dept = :dp, sub_dept = :sd, event_name = :ev WHERE id = :id');
            $st->execute([
                ':u' => $username, ':n' => $name, ':e' => $email ?: null, ':m' => $mobile ?: null,
                ':dp' => $dept, ':sd' => $subDept ?: null, ':ev' => $event, ':id' => $id,
            ]);
            if ($password !== '') {
                $db->prepare('UPDATE coordinators SET password_hash = :h WHERE id = :id')->execute([':h' => sc_pw_hash($password), ':id' => $id]);
                $shown = $password;
            }
            sc_pw_audit('SPOC_UPDATED ' . $username . ' dept=' . $dept . ($password !== '' ? ' (password changed)' : ''));
        } else {
            $plain = $password !== '' ? $password : sc_pw_temp(10);
            $st = $db->prepare("INSERT INTO coordinators (username, password_hash, name, email, mobile, dept, sub_dept, event_name, status, reviewed_at) VALUES (:u, :h, :n, :e, :m, :dp, :sd, :ev, 'approved', NOW())");
            $st->execute([
                ':u' => $username, ':h' => sc_pw_hash($plain), ':n' => $name, ':e' => $email ?: null, ':m' => $mobile ?: null,
                ':dp' => $dept, ':sd' => $subDept ?: null, ':ev' => $event,
            ]);
            $shown = $plain;
            sc_pw_audit('SPOC_CREATED ' . $username . ' dept=' . $dept);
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
