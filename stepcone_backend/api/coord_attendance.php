<?php
// SPOC scoped event attendance check-in: marks Present/Absent ONLY on paid (TransStatus='success') rows in SPOC's department.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/features.php';
sc_json_headers('POST', 'Content-Type, X-Coord-Token');

Response::requireMethod('POST');
$who = sc_coord_require();
$allowed = sc_coord_allowed_event_names($who);

$in = Response::input();
$ids = $in['ids'] ?? (isset($in['id']) ? [$in['id']] : []);
$attended = !empty($in['attended']);
if (!is_array($ids) || !$ids) {
    Response::error('No participant rows selected.');
}

try {
    $db = sc_db();
    $updated = sc_attendance_set($db, $ids, $attended, (string) ($who['user'] ?? 'spoc'), $allowed);
    Response::success('Attendance updated.', ['updated' => $updated, 'attended' => $attended ? 1 : 0]);
} catch (RuntimeException $e) {
    if ($e->getMessage() === 'FORBIDDEN_EVENT') {
        Response::error('You can only mark attendance for events in your own department.', [], 403);
    }
    Response::error($e->getMessage());
} catch (Throwable $e) {
    error_log('[coord attendance] ' . $e->getMessage());
    Response::error('Could not update attendance.');
}
