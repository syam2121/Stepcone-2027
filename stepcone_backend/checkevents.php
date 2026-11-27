<?php
require_once __DIR__ . '/db_conn.php';
// Include necessary headers
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: *");
header("Access-Control-Allow-Headers: *");

ini_set('display_errors', '0');
error_reporting(E_ALL);

// Database connection
$db_conn = sc_mysqli();
if (!$db_conn) {
    die(json_encode(["status" => "error", "message" => "Database connection failed"]));
}

// Retrieve and sanitize input
if ($_SERVER['REQUEST_METHOD'] === "POST") {
    $input = json_decode(file_get_contents("php://input"), true);
    $email = mysqli_real_escape_string($db_conn, $input['myemail']);

    // Query to fetch events for the given email
    $query = "SELECT Eventname, teamId, TransStatus FROM events WHERE email = '$email' AND TransId != '0' AND TransId != ''";
    $result = mysqli_query($db_conn, $query);

    if ($result && mysqli_num_rows($result) > 0) {
        $events = [];
        while ($row = mysqli_fetch_assoc($result)) {
            $events[] = [
                "eventName" => $row['Eventname'],
                "teamId" => $row['teamId'],
                "TransStatus" => $row['TransStatus']
            ];
        }

        // Return the events data as JSON
        echo json_encode(["status" => "success", "events" => $events]);
    } else {
        echo json_encode(["status" => "error", "message" => "No events found for this email"]);
    }
} else {
    echo json_encode(["status" => "error", "message" => "Invalid request method"]);
}

mysqli_close($db_conn);
