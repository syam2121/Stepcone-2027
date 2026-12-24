<?php
// Public, read-only: serves the content saved from the admin editor (events, prices, about pages).
//   ?name=all     one response with every saved set: {"events": {...}, "aboutTeam": {...}, "aboutDev": [...]}
//                 (this is what the website asks for, once per visit)
//   ?name=events  (or aboutTeam / aboutDev) one set on its own
// "Nothing saved yet" answers 204 for "all" (404 for a single name); the website then uses the data bundled in the build.
// Answers are cacheable for a minute and use an ETag, so a returning visitor usually costs this server only a 304.
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

const SETS = ['events', 'aboutTeam', 'aboutDev', 'siteConfig'];
const FRESH_FOR = 60; // seconds a browser may reuse the answer without asking again

$name = $_GET['name'] ?? '';
if ($name !== 'all' && !in_array($name, SETS, true)) {
    http_response_code(404);
    echo '{}';
    exit;
}

$files = [];
foreach (($name === 'all' ? SETS : [$name]) as $set) {
    $f = __DIR__ . '/admin_api/content/' . $set . '.json';
    if (is_file($f)) $files[$set] = $f;
}

header('Cache-Control: public, max-age=' . FRESH_FOR . ', stale-while-revalidate=300');

if (!$files) {
    http_response_code($name === 'all' ? 204 : 404);
    if ($name !== 'all') echo '{}';
    exit;
}

// cheap fingerprint (file times and sizes, no need to read the files to see whether anything changed)
$parts = [];
foreach ($files as $set => $f) {
    $parts[] = $set . ':' . filemtime($f) . ':' . filesize($f);
}
$etagRaw = sha1(implode('|', $parts));
$etag = '"' . $etagRaw . '"';
header('ETag: ' . $etag);
$inm = (string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '');
if ($inm !== '' && (trim($inm) === $etag || strpos($inm, $etagRaw) !== false)) {
    http_response_code(304);
    exit;
}

if ($name !== 'all') {
    readfile($files[$name]);
    exit;
}

// combine without decoding: each file is already valid JSON
$out = [];
foreach ($files as $set => $f) {
    $json = trim((string) file_get_contents($f));
    if ($json === '' || json_decode($json) === null) continue; // skip an unreadable file instead of breaking the rest
    $out[] = json_encode($set) . ':' . $json;
}
echo '{' . implode(',', $out) . '}';
