<?php
// Admin-only SOP PDF upload for any event: POST multipart (event_name, sop_file) with X-Admin-Token.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/coordinators.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$eventName = trim((string) ($_POST['event_name'] ?? ''));
if ($eventName === '') {
    Response::error('Choose an event.');
}

$file = $_FILES['sop_file'] ?? [];
try {
    $publicUrl = sc_coord_store_sop_pdf($eventName, $file, 'ADMIN_SOP_UPLOAD');
    Response::success('SOP PDF uploaded and updated.', ['ruleBook' => $publicUrl, 'event_name' => $eventName]);
} catch (Throwable $e) {
    error_log('[admin sop upload] ' . $e->getMessage());
    Response::error('Could not upload SOP PDF.');
}
