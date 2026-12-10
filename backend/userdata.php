<?php
require_once __DIR__ . '/db_conn.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: *");
header("Access-Control-Allow-Headers: *");
header('Content-Type: application/json');

ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);
session_start();

$db_conn = sc_mysqli();
if (!$db_conn) {
    die(json_encode(["status" => "error", "message" => "Database connection failed"]));
}


if (empty($_SESSION['myemail'])) { echo json_encode(["message" => "No records found"]); exit; }
$email = trim((string) $_SESSION['myemail']);
$affiliated = (string) ($_SESSION['aff'] ?? '');

$table = ($affiliated === '0') ? 'non_gmrit' : 'gmrit';
$stmt = $db_conn->prepare("SELECT * FROM `$table` WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) LIMIT 1");
if (!$stmt) {
    echo json_encode(["message" => "No records found"]);
    $db_conn->close();
    exit;
}
$stmt->bind_param('s', $email);
$stmt->execute();
$result = $stmt->get_result();
$row = $result ? $result->fetch_assoc() : null;
$stmt->close();

if ($row) {
    unset($row['pass']);
    $sess = [
        "userid" => $_SESSION['userid'] ?? null,
        "aff" => $_SESSION['aff'] ?? null,
        "mobile" => $_SESSION['mobile'] ?? null,
        "myemail" => $_SESSION['myemail'] ?? null,
        "username" => $_SESSION['username'] ?? null,
        "access" => $_SESSION['access'] ?? null,
    ];
    if ($affiliated === '0') {
        $sess["accomodation"] = $_SESSION['accomodation'] ?? null;
        $sess["stepcone_id"] = $_SESSION['stepcone_id'] ?? null;
        $sess["paid_amount"] = $_SESSION['paid_amount'] ?? null;
    }
    echo json_encode(["user" => $row, "session" => $sess]);
} else {
    echo json_encode(["message" => "No records found"]);
}


$db_conn->close();
// $useremail=$_SESSION['myemail'];
// $userid=$_SESSION['userid'];
// $username=$_SESSION['mobile'];
// echo $useremail;
// echo $userid;
// echo $username;
// echo session_save_path();
