<?php
// Department SPOC endpoint: sends event-wise registration summaries & Excel-ready CSV attachments
// strictly to coordinators of events inside the signed-in SPOC's own department.
// Department scope and allowed events come ONLY from the signed X-Coord-Token — never from the request body.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Coord-Token');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    echo json_encode(['status' => 'error', 'message' => 'Invalid request method.']);
    exit();
}

$who = sc_coord_require();
$dept = sc_coord_norm_dept((string) ($who['dept'] ?? ''));
if ($dept === '') {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => 'No department assigned to this SPOC account.']);
    exit();
}

$allowedNames = sc_coord_allowed_event_names($who);
if (!$allowedNames) {
    echo json_encode(['status' => 'error', 'message' => 'No events found for your department.']);
    exit();
}

define('SC_COORD_MAIL_DEPT', $dept);
define('SC_COORD_MAIL_USER', trim((string) ($who['username'] ?? $who['name'] ?? 'spoc')));
define('SC_COORD_MAIL_SUB_DEPT', trim((string) ($who['sub_dept'] ?? '')));
define('SC_COORD_MAIL_ALLOWED_EVENTS', $allowedNames);

require dirname(__DIR__) . '/sc_spoc_count_mail.php';
