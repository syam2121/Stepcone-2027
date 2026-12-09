<?php
// Admin attendance endpoint: mark/unmark Present on confirmed (TransStatus='success') event rows.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/features.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$in = Response::input();
$ids = $in['ids'] ?? (isset($in['id']) ? [$in['id']] : []);
$attended = !empty($in['attended']);
if (!is_array($ids) || !$ids) {
    Response::error('No participant rows selected.');
}

try {
    $db = sc_db();
    $updated = sc_attendance_set($db, $ids, $attended, 'admin', null);
    Response::success('Attendance updated.', ['updated' => $updated, 'attended' => $attended ? 1 : 0]);
} catch (Throwable $e) {
    Response::error($e->getMessage() ?: 'Could not update attendance.');
}
