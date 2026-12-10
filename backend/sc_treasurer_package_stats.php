<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/pass_prices.php';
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
        // counted by package TYPE (stay flag + bulk transaction), so old and new prices land in the right row
        $paid = sc_pass_paid_sql(); $bulk = sc_pass_bulk_sql();
        $q = function (string $where) use ($db_conn) {
            return $db_conn->query("SELECT COUNT(*) AS count, SUM(paid_amount) AS total FROM non_gmrit WHERE $where")->fetch(PDO::FETCH_ASSOC);
        };
        $res500 = $q("$paid AND accomodation <> '1' AND NOT $bulk");
        $res700 = $q("$paid AND accomodation = '1' AND NOT $bulk");
        $res375 = $q("$paid AND accomodation <> '1' AND $bulk");
        $res525 = $q("$paid AND accomodation = '1' AND $bulk");
        $pp = sc_pass_prices();

        $stats = [
            ["key" => "pass", "name" => "Pass only (₹" . $pp['passOnly'] . ")", "count" => (int)$res500['count'], "totalAmt" => (float)($res500['total'] ?? 0)],
            ["key" => "stay", "name" => "Pass with stay (₹" . $pp['withStay'] . ")", "count" => (int)$res700['count'], "totalAmt" => (float)($res700['total'] ?? 0)],
            ["key" => "bulk_pass", "name" => "Bulk pass only (₹" . $pp['bulkPassOnly'] . ")", "count" => (int)$res375['count'], "totalAmt" => (float)($res375['total'] ?? 0)],
            ["key" => "bulk_stay", "name" => "Bulk with stay (₹" . $pp['bulkWithStay'] . ")", "count" => (int)$res525['count'], "totalAmt" => (float)($res525['total'] ?? 0)]
        ];

        echo json_encode(["status" => "success", "data" => $stats]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
