<?php
// SPOC scoped SOP PDF upload: replaces ruleBook PDF for an event within the SPOC's own department.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('POST', 'Content-Type, X-Coord-Token');

Response::requireMethod('POST');
$who = sc_coord_require();
$allowed = sc_coord_allowed_event_names($who);

$eventName = trim((string) ($_POST['event_name'] ?? ''));
if ($eventName === '' || !in_array($eventName, $allowed, true)) {
    Response::error('You can only upload SOPs for events in your own department.', [], 403);
}

$file = $_FILES['sop_file'] ?? [];
try {
    $publicUrl = sc_coord_store_sop_pdf($eventName, $file, 'SPOC_SOP_UPLOAD ' . ($who['user'] ?? '?'));
    Response::success('SOP PDF uploaded and updated.', ['ruleBook' => $publicUrl, 'event_name' => $eventName]);
} catch (Throwable $e) {
    error_log('[coord sop upload] ' . $e->getMessage());
    Response::error('Could not upload SOP PDF.');
}
