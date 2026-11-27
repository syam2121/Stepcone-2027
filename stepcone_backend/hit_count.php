<?php
// Visit counter. The website calls this once per browser session (Footer.jsx), not on every page load.
// The count lives in hitcount.txt. The file is locked while it is read and rewritten, so visitors who
// arrive at the same moment are all counted (before, two at once could overwrite each other).
// When deploying, do NOT upload hitcount.txt from your computer: it would replace the live count.
header('Content-Type: application/json');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'GET only']);
    exit;
}

$file = __DIR__ . '/hitcount.txt';
$fp = @fopen($file, 'c+'); // create it if missing, never truncate on open
if (!$fp || !flock($fp, LOCK_EX)) {
    error_log('hit_count: cannot open or lock hitcount.txt');
    http_response_code(500);
    echo json_encode(['error' => 'Unable to update the visit count.']);
    exit;
}

$count = (int) trim((string) stream_get_contents($fp)) + 1;
ftruncate($fp, 0);
rewind($fp);
fwrite($fp, (string) $count);
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['hitcount' => $count]);
