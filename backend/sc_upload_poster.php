<?php
// Admin-only custom poster image upload for any event: POST multipart (event_name, poster_file) with X-Admin-Token.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/coordinators.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$eventName = trim((string) ($_POST['event_name'] ?? ''));
if ($eventName === '') {
    Response::error('Choose an event.');
}

$file = $_FILES['poster_file'] ?? [];
if (!is_array($file) || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    Response::error('Please attach a valid poster image file.');
}
$size = (int) ($file['size'] ?? 0);
if ($size <= 0 || $size > 5 * 1024 * 1024) {
    Response::error('Poster image must be between 1 byte and 5 MB.');
}

$tmpPath = (string) ($file['tmp_name'] ?? '');
if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
    Response::error('Invalid uploaded file.');
}

$mime = '';
if (class_exists('finfo')) {
    $fi = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string) $fi->file($tmpPath);
}
$mimeMap = [
    'image/webp' => 'webp',
    'image/png' => 'png',
    'image/jpeg' => 'jpg',
    'image/avif' => 'avif',
];
if (!isset($mimeMap[$mime])) {
    Response::error('Only WEBP, PNG, JPG, or AVIF poster images are allowed.');
}
$ext = $mimeMap[$mime];

$dir = __DIR__ . '/upload/posters';
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
    Response::error('Could not prepare poster upload directory.');
}

$slug = preg_replace('/[^a-z0-9]+/i', '_', strtolower($eventName));
$slug = trim($slug, '_') ?: 'event';
$filename = $slug . '_' . substr(sha1($eventName . microtime(true)), 0, 8) . '.' . $ext;
$dest = $dir . '/' . $filename;

if (!@move_uploaded_file($tmpPath, $dest)) {
    Response::error('Failed to store poster image.');
}

$publicUrl = '/stepcone/stepcone_backend/upload/posters/' . $filename;

try {
    [, $data] = sc_coord_load_events();
    $found = false;
    foreach ($data['events'] as &$cat) {
        if (!isset($cat['departments']) || !is_array($cat['departments'])) continue;
        foreach ($cat['departments'] as &$dp) {
            if (!isset($dp['events']) || !is_array($dp['events'])) continue;
            foreach ($dp['events'] as &$ev) {
                if (trim((string) ($ev['name'] ?? '')) === $eventName) {
                    $ev['poster'] = $publicUrl;
                    $found = true;
                    break 3;
                }
            }
        }
    }
    unset($cat, $dp, $ev);

    if (!$found) {
        @unlink($dest);
        Response::error('Event not found in catalog.');
    }

    sc_coord_save_events($data);
    if (function_exists('sc_pw_audit')) {
        sc_pw_audit('ADMIN_POSTER_UPLOAD event=' . $eventName . ' file=' . $filename);
    }
    Response::success('Poster uploaded and linked to event.', ['poster' => $publicUrl, 'event_name' => $eventName]);
} catch (Throwable $e) {
    error_log('[admin poster upload] ' . $e->getMessage());
    Response::error('Could not link uploaded poster.');
}
