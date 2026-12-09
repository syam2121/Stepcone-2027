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
    $st = $db->prepare("SELECT Eventname, Teamname, teamId, TransStatus, amount FROM events WHERE email = :e AND TransId != '0' AND TransId != '' ORDER BY id DESC");
    $st->execute([':e' => $email]);
    $events = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $confirmed = strtolower((string) ($row['TransStatus'] ?? '')) === 'success';
        $events[] = [
            "eventName" => $row['Eventname'],
            "teamName" => $row['Teamname'],
            "teamId" => $row['teamId'],
            "TransStatus" => $row['TransStatus'],
            "amount" => $row['amount'],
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
