<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/features.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");

session_start();

// Database connection using PDO
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    sc_attendance_ensure_cols($db_conn);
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

    if ($userdata->event === "Internal" || $userdata->event === "External") {
        // Exit early for specific events
        echo json_encode(["status" => "error", "message" => "Event not allowed."]);
        exit();
    }

    $event = $userdata->event;


    function checkallevents($db_conn, $table)
    {
        // $stmt = $db_conn->prepare("SELECT * FROM $table where TransStatus = 'success' ");
        $query = "
            SELECT e.*, 
                   COALESCE(g.gender, n.gender) AS Gender, 
                   COALESCE(g.branch, n.branch) AS Branch,
                   COALESCE(g.term, n.term) AS Term
            FROM $table e
            LEFT JOIN gmrit g ON e.email = g.email AND e.Affiliated = '1'
            LEFT JOIN non_gmrit n ON e.email = n.email AND e.Affiliated = '0'
            WHERE e.TransStatus = 'success'
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // Function to check the event in the database
    function checkevent($db_conn, $table, $event)
    {
        // $query = "SELECT * FROM $table WHERE Eventname = :event and TransStatus = 'success' "; // Use parameterized query
        $query = "
            SELECT e.*, 
                   COALESCE(g.gender, n.gender) AS Gender, 
                   COALESCE(g.branch, n.branch) AS Branch,
                   COALESCE(g.term, n.term) AS Term
            FROM $table e
            LEFT JOIN gmrit g ON e.email = g.email AND e.Affiliated = '1'
            LEFT JOIN non_gmrit n ON e.email = n.email AND e.Affiliated = '0'
            WHERE e.Eventname = :event AND e.TransStatus = 'success'
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->bindParam(':event', $event, PDO::PARAM_STR); // Bind parameter safely
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    if ($event == 'allevents') {
        $userEvent = checkallevents($db_conn, 'events');
    } else {
        $userEvent = checkevent($db_conn, 'events', $event);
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
