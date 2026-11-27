<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET");
header("Access-Control-Allow-Headers: Content-Type");

session_start();

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die(json_encode(["status" => "error", "message" => "Database connection failed."]));
}

if ($_SERVER['REQUEST_METHOD'] === "GET") {
    try {
        // Union query to get pending transactions from events (Event Regs) and non_gmrit/gmrit (Package Regs)
        // Adjust column selection to match frontend expectation
        $query = "
            SELECT 
                'Event' as Type,
                e.Eventname,
                COALESCE(e.username, g.username, n.username) as username,
                COALESCE(e.email, g.email, n.email) as email,
                COALESCE(g.mobile, n.mobile, e.mobile) as mobile,
                e.TransId,
                e.amount,
                e.TransStatus,
                e.Affiliated,
                e.live_timestamp
            FROM events e
            LEFT JOIN gmrit g ON e.email = g.email AND e.Affiliated = '1'
            LEFT JOIN non_gmrit n ON e.email = n.email AND e.Affiliated = '0'
            WHERE (e.TransStatus IS NULL OR e.TransStatus != 'success') AND e.TransId IS NOT NULL AND e.TransId != ''

            UNION ALL

            SELECT 
                'Package' as Type,
                CONCAT('Package ', n.paid_amount) as Eventname,
                n.username,
                n.email,
                n.mobile,
                n.TransId,
                n.paid_amount as amount,
                n.TransStatus,
                '0' as Affiliated,
                n.live_timestamp
            FROM non_gmrit n
            WHERE (n.TransStatus IS NULL OR n.TransStatus NOT IN ('success', '1')) AND n.TransId IS NOT NULL AND n.TransId != ''

            UNION ALL

            SELECT 
                 'Package' as Type,
                'Internal Registration' as Eventname,
                g.username,
                g.email,
                g.mobile,
                g.TransId,
                '300' as amount, -- Assuming internal fee
                g.TransStatus,
                '1' as Affiliated,
                g.live_timestamp
            FROM gmrit g
            WHERE (g.TransStatus IS NULL OR g.TransStatus NOT IN ('success', '1')) AND g.TransId IS NOT NULL AND g.TransId != ''
            
            ORDER BY live_timestamp DESC
        ";

        $stmt = $db_conn->prepare($query);
        $stmt->execute();
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(["status" => "success", "data" => $data]);
    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
