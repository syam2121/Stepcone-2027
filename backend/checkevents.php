<?php
// The signed-in student's own event registrations (for the Profile page).
// The email comes from the login session, never from the request, so nobody can look up another student.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/features.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');
ini_set('display_errors', '0');
error_reporting(E_ALL);

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'POST' && $method !== 'GET') {
    echo json_encode(["status" => "error", "message" => "Invalid request method"]);
    exit;
}
$email = trim((string) ($_SESSION['myemail'] ?? ''));
if ($email === '') {
    echo json_encode(["status" => "error", "message" => "Please sign in first."]);
    exit;
}

function sc_fetch_student_events(PDO $db, string $email, bool $withAttendance, bool $withCerts): array
{
    $attCol = $withAttendance ? "e.attended" : "0 AS attended";
    if ($withCerts) {
        $sql = "
            SELECT e.id, e.Eventname, e.Teamname, e.teamId, e.TransStatus, e.amount, e.TransId, $attCol,
                   c.cert_id, c.status AS cert_status
            FROM `events` e
            LEFT JOIN `certificates` c ON c.event_row_id = e.id AND c.status = 'issued'
            WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(:e))
              AND (LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1', 'paid', 'pending', 'failed')
                   OR (e.TransId IS NOT NULL AND e.TransId != '0' AND e.TransId != ''))
            ORDER BY e.id DESC
        ";
    } else {
        $sql = "
            SELECT e.id, e.Eventname, e.Teamname, e.teamId, e.TransStatus, e.amount, e.TransId, $attCol,
                   NULL AS cert_id, NULL AS cert_status
            FROM `events` e
            WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(:e))
              AND (LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1', 'paid', 'pending', 'failed')
                   OR (e.TransId IS NOT NULL AND e.TransId != '0' AND e.TransId != ''))
            ORDER BY e.id DESC
        ";
    }
    $st = $db->prepare($sql);
    $st->execute([':e' => $email]);
    return $st->fetchAll(PDO::FETCH_ASSOC);
}

try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    sc_attendance_ensure_cols($db);

    $hasCertsTable = false;
    try {
        $chkCert = $db->query("SHOW TABLES LIKE 'certificates'");
        $hasCertsTable = (bool) ($chkCert && $chkCert->fetchColumn());
    } catch (Throwable $e) {
        $hasCertsTable = false;
    }

    try {
        $rows = sc_fetch_student_events($db, $email, true, $hasCertsTable);
    } catch (Throwable $colErr) {
        // Recover cleanly if stale schema flag skipped adding attended column on a newly imported DB
        $flag = __DIR__ . '/admin_api/state/schema_v27_att.flag';
        if (is_file($flag)) { @unlink($flag); }
        try { sc_attendance_ensure_cols($db); } catch (Throwable $e2) { /* ignore if ALTER restricted */ }
        try {
            $rows = sc_fetch_student_events($db, $email, true, $hasCertsTable);
        } catch (Throwable $e3) {
            $rows = sc_fetch_student_events($db, $email, false, $hasCertsTable);
        }
    }

    $events = [];
    foreach ($rows as $row) {
        $rawStatus = strtolower(trim((string) ($row['TransStatus'] ?? '')));
        if ($rawStatus === '' || $rawStatus === '0') {
            $txStatus = 'pending';
        } elseif ($rawStatus === '1' || $rawStatus === 'paid' || $rawStatus === 'success') {
            $txStatus = 'success';
        } else {
            $txStatus = $rawStatus;
        }
        $confirmed = $txStatus === 'success';
        $attended = $confirmed && ((int) ($row['attended'] ?? 0) === 1);
        $events[] = [
            "id" => (int) ($row['id'] ?? 0),
            "eventName" => $row['Eventname'],
            "teamName" => $row['Teamname'],
            "teamId" => $row['teamId'],
            "TransStatus" => $txStatus,
            "amount" => $row['amount'],
            "TransId" => $row['TransId'] ?? '',
            "attended" => $attended ? 1 : 0,
            "certId" => ($attended && !empty($row['cert_id'])) ? (string) $row['cert_id'] : '',
            // WhatsApp group link is strictly exposed ONLY after confirmed registration completion.
            "whatsappLink" => $confirmed ? sc_wa_get((string) ($row['Eventname'] ?? '')) : '',
        ];
    }
    if ($events) {
        echo json_encode(["status" => "success", "events" => $events]);
    } else {
        echo json_encode(["status" => "error", "message" => "No events found for this email"]);
    }
} catch (Throwable $e) {
    error_log('checkevents: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load your registrations."]);
}
