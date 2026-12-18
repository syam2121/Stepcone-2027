<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/features.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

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
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '')
                        ELSE COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '')
                   END AS mobile,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.gender), ''), NULLIF(TRIM(g.gender), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.gender), ''), NULLIF(TRIM(n.gender), ''))
                   END AS Gender,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.branch), ''), NULLIF(TRIM(g.branch), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.branch), ''), NULLIF(TRIM(n.branch), ''))
                   END AS Branch,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.term), ''), NULLIF(TRIM(g.term), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.term), ''), NULLIF(TRIM(n.term), ''))
                   END AS Term
            FROM $table e
            LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
            LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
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
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '')
                        ELSE COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '')
                   END AS mobile,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.gender), ''), NULLIF(TRIM(g.gender), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.gender), ''), NULLIF(TRIM(n.gender), ''))
                   END AS Gender,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.branch), ''), NULLIF(TRIM(g.branch), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.branch), ''), NULLIF(TRIM(n.branch), ''))
                   END AS Branch,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.term), ''), NULLIF(TRIM(g.term), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.term), ''), NULLIF(TRIM(n.term), ''))
                   END AS Term
            FROM $table e
            LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
            LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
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
