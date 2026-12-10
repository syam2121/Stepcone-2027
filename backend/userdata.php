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
$email = mysqli_real_escape_string($db_conn, $_SESSION['myemail']);
$affiliated = $_SESSION['aff'];

if ($affiliated == '0') {
    $sql = "SELECT * FROM non_gmrit WHERE email = '$email'";
    $result = $db_conn->query($sql);
    if ($result->num_rows > 0) {
        while ($row = $result->fetch_assoc()) {
            unset($row['pass']);
            echo json_encode([
                "user" => $row,
                "session" => [
                    "userid" => $_SESSION['userid'] ?? null,
                    "aff" => $_SESSION['aff'] ?? null,
                    "mobile" => $_SESSION['mobile'] ?? null,
                    "myemail" => $_SESSION['myemail'] ?? null,
                    "username" => $_SESSION['username'] ?? null,
                    "accomodation" => $_SESSION['accomodation'] ?? null,
                    "stepcone_id" => $_SESSION['stepcone_id'] ?? null,
                    "paid_amount" => $_SESSION['paid_amount'] ?? null,
                    "access" => $_SESSION['access'] ?? null
                ]
            ]);
        }
    } else {
        echo json_encode(["message" => "No records found"]);
    }
} else {
    $sql = "SELECT * FROM gmrit WHERE email = '$email'";
    $result = $db_conn->query($sql);
    if ($result->num_rows > 0) {
        while ($row = $result->fetch_assoc()) {
            unset($row['pass']);
            echo json_encode([
                "user" => $row,
                "session" => [
                    "userid" => $_SESSION['userid'] ?? null,
                    "aff" => $_SESSION['aff'] ?? null,
                    "mobile" => $_SESSION['mobile'] ?? null,
                    "myemail" => $_SESSION['myemail'] ?? null,
                    "username" => $_SESSION['username'] ?? null,
                    "access" => $_SESSION['access'] ?? null
                ]
            ]);
        }
    } else {
        echo json_encode(["message" => "No records found"]);
    }
}


$db_conn->close();
// $useremail=$_SESSION['myemail'];
// $userid=$_SESSION['userid'];
// $username=$_SESSION['mobile'];
// echo $useremail;
// echo $userid;
// echo $username;
// echo session_save_path();
