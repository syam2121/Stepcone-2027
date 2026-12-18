<?php
require_once __DIR__ . '/db_conn.php';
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

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die(json_encode(["status" => "error", "message" => "Connection failed."]));
}

if ($_SERVER['REQUEST_METHOD'] === "POST") {
    $data = json_decode(file_get_contents("php://input"));
    $eventName = $data->event;

    if (!$eventName) {
        echo json_encode(["status" => "error", "message" => "Event name required."]);
        exit();
    }


    $branch = isset($data->branch) ? $data->branch : null;
    $term = isset($data->term) ? $data->term : null;

    try {
        // Resolve schema differences safely (`jntu` vs `jntuno`, optional `section`)
        $gmritCols = [];
        try {
            $gmritCols = $db_conn->query("SHOW COLUMNS FROM gmrit")->fetchAll(PDO::FETCH_COLUMN);
        } catch (PDOException $e) {
            $gmritCols = [];
        }
        $hasJntu = in_array('jntu', $gmritCols, true);
        $hasJntuno = in_array('jntuno', $gmritCols, true);
        if ($hasJntu && $hasJntuno) {
            $jntuCol = "COALESCE(NULLIF(jntu, ''), jntuno) AS jntuno";
        } elseif ($hasJntuno) {
            $jntuCol = 'jntuno';
        } elseif ($hasJntu) {
            $jntuCol = 'jntu AS jntuno';
        } else {
            $jntuCol = "'' AS jntuno";
        }
        $sectionCol = in_array('section', $gmritCols, true) ? 'section' : "'' AS section";

        // Get non-registered students details
        if ($eventName === 'Global') {
            // Check if student has registered for ANY event
            $query = "
                SELECT username, $jntuCol, branch, term, $sectionCol, mobile, email, gender
                FROM gmrit 
                WHERE email NOT IN (
                    SELECT email FROM events 
                    WHERE TransStatus = 'success'
                    AND email IS NOT NULL AND email != ''
                )
            ";
        } else {
            // Check specific event in events table
            $query = "
                SELECT username, $jntuCol, branch, term, $sectionCol, mobile, email, gender
                FROM gmrit 
                WHERE email NOT IN (
                    SELECT email FROM events 
                    WHERE Eventname = :event 
                    AND TransStatus = 'success'
                    AND (Affiliated = '1' OR Affiliated = 1)
                )
            ";
        }

        if ($branch && $branch !== '' && $branch !== 'All') {
            $query .= " AND TRIM(branch) = :branch";
        }
        
        if ($term && $term !== '' && $term !== 'All') {
             // Handle "1st", "2nd" etc or just numbers. Assuming DB has "1", "2" or "I", "II" or similar?
             // User said "1st, 2nd, 3rd". Let's assume standard numerical or convert.
             // Usually it matches exact string in DB 'term' column.
             $query .= " AND term = :term";
        }

        $stmt = $db_conn->prepare($query);
        if ($eventName === 'Global') {
             $params = [];
        } else {
             $params = [':event' => $eventName];
        }
        if ($branch && $branch !== '' && $branch !== 'All') {
            $params[':branch'] = $branch;
        }
        if ($term && $term !== '' && $term !== 'All') {
            $params[':term'] = $term; // Ensure frontend sends matching value likely "1", "2" etc.
        }
        
        $stmt->execute($params);
        $list = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["status" => "success", "data" => $list]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
