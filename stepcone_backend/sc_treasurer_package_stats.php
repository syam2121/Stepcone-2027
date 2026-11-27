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
    die(json_encode(["status" => "error", "message" => "Connection failed."]));
}

if ($_SERVER['REQUEST_METHOD'] === "GET") {
    try {
        // Stats for 500
        $stmt500 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount = 500 AND TransStatus IN ('success', '1')");
        $stmt500->execute();
        $res500 = $stmt500->fetch(PDO::FETCH_ASSOC);

        // Stats for 700+
        $stmt700 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount >= 700 AND TransStatus IN ('success', '1')");
        $stmt700->execute();
        $res700 = $stmt700->fetch(PDO::FETCH_ASSOC);

        $stats = [
            ["name" => "Package 500", "count" => (int)$res500['count'], "totalAmt" => (float)$res500['total']],
            ["name" => "Package 700", "count" => (int)$res700['count'], "totalAmt" => (float)$res700['total']]
        ];

        echo json_encode(["status" => "success", "data" => $stats]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
