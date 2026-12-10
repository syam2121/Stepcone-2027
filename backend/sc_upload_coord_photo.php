<?php
// Admin-only portrait photo upload for event coordinators (Faculty / Student): POST multipart (photo_file) with X-Admin-Token.
require_once __DIR__ . '/utils/bootstrap.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');

$file = $_FILES['photo_file'] ?? [];
if (!is_array($file) || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    Response::error('Please choose a valid photo image file.');
}
$size = (int) ($file['size'] ?? 0);
if ($size <= 0 || $size > 5 * 1024 * 1024) {
    Response::error('Coordinator photo must be under 5 MB.');
}

$tmpPath = (string) ($file['tmp_name'] ?? '');
if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
    Response::error('Invalid uploaded file.');
}

$mime = '';
if (class_exists('finfo')) {
    $fi = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string) $fi->file($tmpPath);
} else {
    $mime = (string) (@mime_content_type($tmpPath) ?: '');
}
$mimeMap = [
    'image/webp' => 'webp',
    'image/png' => 'png',
    'image/jpeg' => 'jpg',
    'image/avif' => 'avif',
];
if (!isset($mimeMap[$mime])) {
    Response::error('Only WEBP, PNG, JPG, or AVIF images are allowed.');
}
$ext = $mimeMap[$mime];

$dir = __DIR__ . '/upload/coordinators';
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
    Response::error('Could not prepare coordinator photo directory.');
}
$ht = $dir . '/.htaccess';
if (!is_file($ht)) {
    @file_put_contents($ht, "php_flag engine off\nRemoveHandler .php\nOptions -Indexes\n");
}

$label = preg_replace('/[^a-z0-9]+/i', '_', strtolower((string) ($_POST['label'] ?? 'coord')));
$label = trim($label, '_') ?: 'coord';
$filename = $label . '_' . substr(sha1($label . microtime(true) . random_int(1, 99999)), 0, 8) . '.' . $ext;
$dest = $dir . '/' . $filename;

if (!@move_uploaded_file($tmpPath, $dest)) {
    Response::error('Failed to save coordinator photo.');
}

$publicPath = '/stepcone/stepcone_backend/upload/coordinators/' . $filename;
if (function_exists('sc_pw_audit')) {
    sc_pw_audit('ADMIN_COORD_PHOTO file=' . $filename);
}
Response::success('Coordinator photo uploaded.', ['photo' => $publicPath]);
