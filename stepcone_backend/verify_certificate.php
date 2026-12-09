<?php
// Public read-only Certificate Verification API: GET ?id=SC27-XXXX-XXXX
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/certificates.php';
sc_json_headers('GET');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    Response::error('GET required.');
}

$certId = strtoupper(trim((string) ($_GET['id'] ?? '')));
if ($certId === '' || !preg_match('/^[A-Z0-9-]{6,32}$/', $certId)) {
    Response::error('Please enter a valid STEPCONE Certificate ID (e.g., SC27-XXXX-XXXX).');
}

// Gentle lookup throttle: 40 checks / 5 minutes per IP
$tf = __DIR__ . '/admin_api/state/cert_verify_attempts.json';
$ipHash = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '-');
$all = json_decode((string) @file_get_contents($tf), true) ?: [];
$recent = array_values(array_filter($all[$ipHash] ?? [], fn($t) => $t > time() - 300));
if (count($recent) >= 40) {
    Response::error('Too many verification requests. Please wait a few minutes.');
}
$recent[] = time();
$all[$ipHash] = $recent;
@file_put_contents($tf, json_encode($all), LOCK_EX);

$db = sc_db();
sc_cert_ensure_tables($db);

$st = $db->prepare("
    SELECT c.cert_id, c.Eventname, c.teamId, c.team_name, c.award_label, c.recipient_name, c.recipient_email,
           c.branch, c.college, c.status, c.image_path, c.issued_at, c.revoked_at,
           COALESCE(e.attended, 0) AS attended,
           COALESCE(NULLIF(c.team_name, ''), e.Teamname, '') AS resolved_team_name
    FROM `certificates` c
    LEFT JOIN `events` e ON e.id = c.event_row_id
    WHERE c.cert_id = :cid
    LIMIT 1
");
$st->execute([':cid' => $certId]);
$row = $st->fetch(PDO::FETCH_ASSOC);

if (!$row) {
    echo json_encode([
        'status' => 'success',
        'valid' => false,
        'cert_status' => 'not_found',
        'message' => 'No certificate found for ID ' . $certId . '.',
    ]);
    exit;
}

$isIssued = strtolower((string) ($row['status'] ?? '')) === 'issued' && (int) ($row['attended'] ?? 0) === 1;
$tpl = sc_cert_get_template($db, (string) $row['Eventname']);

// Mask full email slightly for public privacy
$email = (string) ($row['recipient_email'] ?? '');
$maskedEmail = $email;
if (str_contains($email, '@')) {
    [$u, $dom] = explode('@', $email, 2);
    $maskedEmail = substr($u, 0, min(3, strlen($u))) . str_repeat('*', max(1, strlen($u) - 3)) . '@' . $dom;
}

echo json_encode([
    'status' => 'success',
    'valid' => $isIssued,
    'cert_status' => (string) $row['status'],
    'certificate' => [
        'cert_id' => $row['cert_id'],
        'Eventname' => $row['Eventname'],
        'teamId' => $row['teamId'],
        'team_name' => $row['resolved_team_name'],
        'award_label' => $row['award_label'] ?: 'PARTICIPATION',
        'recipient_name' => $row['recipient_name'],
        'masked_email' => $maskedEmail,
        'branch' => $row['branch'],
        'college' => $row['college'],
        'attended' => (int) $row['attended'],
        'image_path' => $isIssued ? (string) ($row['image_path'] ?? '') : '',
        'issued_at' => $row['issued_at'],
        'revoked_at' => $row['revoked_at'],
        'status' => $row['status'],
    ],
    'template' => $tpl,
]);
