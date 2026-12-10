<?php
// The signed-in student's own event registrations (for the Profile page).
// The email comes from the login session, never from the request, so nobody can look up another student.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/features.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');
ini_set('display_errors', '0');
error_reporting(E_ALL);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== "POST") {
    echo json_encode(["status" => "error", "message" => "Invalid request method"]);
    exit;
}
$email = (string) ($_SESSION['myemail'] ?? '');
if ($email === '') {
    echo json_encode(["status" => "error", "message" => "Please sign in first."]);
    exit;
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

    if ($hasCertsTable) {
        $sql = "
            SELECT e.id, e.Eventname, e.Teamname, e.teamId, e.TransStatus, e.amount, e.attended,
                   c.cert_id, c.status AS cert_status
            FROM `events` e
            LEFT JOIN `certificates` c ON c.event_row_id = e.id AND c.status = 'issued'
            WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(:e))
              AND (LOWER(TRIM(COALESCE(e.TransStatus, ''))) = 'success' OR (e.TransId IS NOT NULL AND e.TransId != '0' AND e.TransId != ''))
            ORDER BY e.id DESC
        ";
    } else {
        $sql = "
            SELECT e.id, e.Eventname, e.Teamname, e.teamId, e.TransStatus, e.amount, e.attended,
                   NULL AS cert_id, NULL AS cert_status
            FROM `events` e
            WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(:e))
              AND (LOWER(TRIM(COALESCE(e.TransStatus, ''))) = 'success' OR (e.TransId IS NOT NULL AND e.TransId != '0' AND e.TransId != ''))
            ORDER BY e.id DESC
        ";
    }

    $st = $db->prepare($sql);
    $st->execute([':e' => $email]);
    $events = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $txStatus = strtolower(trim((string) ($row['TransStatus'] ?? 'pending')));
        $confirmed = $txStatus === 'success';
        $attended = $confirmed && ((int) ($row['attended'] ?? 0) === 1);
        $events[] = [
            "id" => (int) ($row['id'] ?? 0),
            "eventName" => $row['Eventname'],
            "teamName" => $row['Teamname'],
            "teamId" => $row['teamId'],
            "TransStatus" => $txStatus,
            "amount" => $row['amount'],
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
