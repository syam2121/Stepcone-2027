<?php
// Admin-only: upload one student-body logo for the home page. POST multipart (logo_file, name) with X-Admin-Token.
// Only WebP is stored (the admin panel converts PNG/JPG to WebP in the browser before sending).
// Files go to upload/logos, which the admin-data safe copy keeps across deploys.
require_once __DIR__ . '/utils/bootstrap.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$file = $_FILES['logo_file'] ?? [];
if (!is_array($file) || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    Response::error('Please choose a logo image.');
}
$size = (int) ($file['size'] ?? 0);
if ($size <= 0 || $size > 1024 * 1024) {
    Response::error('The logo must be smaller than 1 MB after conversion.');
}
$tmp = (string) ($file['tmp_name'] ?? '');
if ($tmp === '' || !is_uploaded_file($tmp)) {
    Response::error('Invalid uploaded file.');
}
// a WebP file starts with "RIFF....WEBP"
$head = (string) @file_get_contents($tmp, false, null, 0, 12);
if (strlen($head) < 12 || substr($head, 0, 4) !== 'RIFF' || substr($head, 8, 4) !== 'WEBP') {
    Response::error('Only WebP logos are accepted. Use Chrome or Edge so the panel can convert the picture to WebP.');
}

$dir = __DIR__ . '/upload/logos';
if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
    Response::error('Could not prepare the logo folder.');
}
$slug = trim((string) preg_replace('/[^a-z0-9]+/', '_', strtolower((string) ($_POST['name'] ?? 'logo'))), '_') ?: 'logo';
$filename = substr($slug, 0, 40) . '_' . substr(sha1($slug . microtime(true) . random_int(0, PHP_INT_MAX)), 0, 8) . '.webp';
if (!@move_uploaded_file($tmp, $dir . '/' . $filename)) {
    Response::error('Could not save the logo.');
}
@chmod($dir . '/' . $filename, 0644);
Response::success('Logo uploaded.', ['url' => '/stepcone/stepcone_backend/upload/logos/' . $filename]);
