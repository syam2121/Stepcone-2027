<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");


// Database connection using PDO
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
    $userdata = json_decode(file_get_contents("php://input"));

    // Validate the incoming data
    if (!$userdata) {
        echo json_encode(["status" => "error", "message" => "Invalid input data."]);
        exit();
    }


    $studGet = $userdata->participant;

    // Function to check the event in the database
    function checkevent($db_conn, $table)
    {
        $query = "SELECT * FROM $table"; // Use parameterized query
        $stmt = $db_conn->prepare($query);
        $stmt->execute();
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        // never send passwords or one-time codes to the browser
        foreach ($rows as &$r) {
            foreach (array_keys($r) as $col) {
                if (preg_match('/^(pass|password|passwd|pwd|otp|token)/i', $col)) unset($r[$col]);
            }
        }
        unset($r);
        return $rows;
    }
    if ($studGet == "Internal") {
        $userEvent = checkevent($db_conn, 'gmrit');
    } else {
        $userEvent = checkevent($db_conn, 'non_gmrit');
    }

    //  echo $userEvent;
    if ($userEvent) {
        // If data is found, return success with event data
        echo json_encode(["status" => "success", "EventData" => $userEvent]);
    } else {
        // If no data is found, return an error message
        echo json_encode(["status" => "error", "message" => "No data found"]);
    }
} else {
    // Handle invalid request method
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
}
