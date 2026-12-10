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
        // Pass only: ₹600 (₹500 earlier)
        $stmt500 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount IN (600, 500) AND TransStatus IN ('success', '1')");
        $stmt500->execute();
        $res500 = $stmt500->fetch(PDO::FETCH_ASSOC);

        // Pass with stay: ₹800 (₹700 earlier)
        $stmt700 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount IN (800, 700) AND TransStatus IN ('success', '1')");
        $stmt700->execute();
        $res700 = $stmt700->fetch(PDO::FETCH_ASSOC);

        // Stats for Bulk 375 & Bulk 525
        $stmt375 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount = 375 AND TransStatus IN ('success', '1')");
        $stmt375->execute();
        $res375 = $stmt375->fetch(PDO::FETCH_ASSOC);

        $stmt525 = $db_conn->prepare("SELECT COUNT(*) as count, SUM(paid_amount) as total FROM non_gmrit WHERE paid_amount = 525 AND TransStatus IN ('success', '1')");
        $stmt525->execute();
        $res525 = $stmt525->fetch(PDO::FETCH_ASSOC);

        $stats = [
            ["name" => "Package 600 (pass only)", "count" => (int)$res500['count'], "totalAmt" => (float)($res500['total'] ?? 0)],
            ["name" => "Package 800 (with stay)", "count" => (int)$res700['count'], "totalAmt" => (float)($res700['total'] ?? 0)],
            ["name" => "Bulk ₹375 (Attend)", "count" => (int)$res375['count'], "totalAmt" => (float)($res375['total'] ?? 0)],
            ["name" => "Bulk ₹525 (Stay)", "count" => (int)$res525['count'], "totalAmt" => (float)($res525['total'] ?? 0)]
        ];

        echo json_encode(["status" => "success", "data" => $stats]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
