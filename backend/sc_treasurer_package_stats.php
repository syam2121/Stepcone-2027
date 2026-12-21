<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/pass_prices.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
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

if ($_SERVER['REQUEST_METHOD'] === "GET") {
    try {
        // Counted by package TYPE (stay flag + bulk transaction), so old and new prices land in the right row.
        // COALESCE(accomodation, '0') ensures NULL accommodation rows are never silently dropped.
        $paid = sc_pass_paid_sql();
        $bulk = sc_pass_bulk_sql();
        $q = function (string $where) use ($db_conn) {
            return $db_conn->query(
                "SELECT COUNT(*) AS count, COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) AS total
                 FROM non_gmrit WHERE $where"
            )->fetch(PDO::FETCH_ASSOC);
        };
        $res500 = $q("$paid AND COALESCE(accomodation, '0') <> '1' AND NOT $bulk");
        $res700 = $q("$paid AND accomodation = '1' AND NOT $bulk");

        // Bulk college passes: prefer authoritative confirmed rows in bulk_registrations (captures exact
        // amount_paid even if students were skipped/unsynced or given a custom batch total), and fall back
        // to any paid bulk-linked non_gmrit rows whose txnid isn't already counted in bulk_registrations.
        $bulkPassCount = 0;
        $bulkPassTotal = 0.0;
        $bulkStayCount = 0;
        $bulkStayTotal = 0.0;
        $countedBulkTxns = [];
        $usedBulkTable = false;

        try {
            $bRows = $db_conn->query(
                "SELECT txnid, amount_paid, package, student_count, students_json, status
                 FROM bulk_registrations
                 WHERE LOWER(TRIM(COALESCE(status, ''))) IN ('success', 'paid', '1')"
            )->fetchAll(PDO::FETCH_ASSOC);
            $usedBulkTable = true;

            $ngByTxn = $db_conn->prepare(
                "SELECT COUNT(*) AS cnt, COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) AS amt,
                        MAX(CASE WHEN accomodation = '1' THEN 1 ELSE 0 END) AS has_stay
                 FROM non_gmrit
                 WHERE TransId = ? AND $paid"
            );

            foreach ($bRows as $br) {
                $tx = trim((string) ($br['txnid'] ?? ''));
                if ($tx !== '') $countedBulkTxns[$tx] = true;

                $students = json_decode((string) ($br['students_json'] ?? ''), true);
                $students = is_array($students) ? $students : [];

                $pkgInt = (int) round((float) ($br['package'] ?? 0));
                $isStay = $pkgInt > 0 ? sc_pass_is_stay($pkgInt) : false;
                if ($pkgInt <= 0 && !empty($students[0]['stay'])) {
                    $isStay = true;
                }

                $cnt = (int) ($br['student_count'] ?? 0);
                if ($cnt <= 0 && $students) $cnt = count($students);

                $amt = (float) ($br['amount_paid'] ?? 0);
                if (($amt <= 0 || $cnt <= 0) && $tx !== '') {
                    $ngByTxn->execute([$tx]);
                    $ngRow = $ngByTxn->fetch(PDO::FETCH_ASSOC);
                    if ($ngRow) {
                        if ($amt <= 0) $amt = (float) ($ngRow['amt'] ?? 0);
                        if ($cnt <= 0) $cnt = (int) ($ngRow['cnt'] ?? 0);
                        if ($pkgInt <= 0 && (int) ($ngRow['has_stay'] ?? 0) === 1) $isStay = true;
                    }
                }

                if ($isStay) {
                    $bulkStayCount += $cnt;
                    $bulkStayTotal += $amt;
                } else {
                    $bulkPassCount += $cnt;
                    $bulkPassTotal += $amt;
                }
            }
        } catch (PDOException $e) {
            $usedBulkTable = false;
        }

        if (!$usedBulkTable) {
            $res375 = $q("$paid AND COALESCE(accomodation, '0') <> '1' AND $bulk");
            $res525 = $q("$paid AND accomodation = '1' AND $bulk");
            $bulkPassCount = (int) $res375['count'];
            $bulkPassTotal = (float) ($res375['total'] ?? 0);
            $bulkStayCount = (int) $res525['count'];
            $bulkStayTotal = (float) ($res525['total'] ?? 0);
        } else {
            // Catch any paid non_gmrit rows linked to a non-Success bulk_registrations txnid so nothing is lost
            $extraRows = $db_conn->query(
                "SELECT TransId, COALESCE(accomodation, '0') AS accom,
                        COUNT(*) AS cnt, COALESCE(SUM(CAST(paid_amount AS DECIMAL(10,2))), 0) AS amt
                 FROM non_gmrit
                 WHERE $paid AND $bulk
                 GROUP BY TransId, COALESCE(accomodation, '0')"
            )->fetchAll(PDO::FETCH_ASSOC);
            foreach ($extraRows as $er) {
                $tx = trim((string) ($er['TransId'] ?? ''));
                if ($tx !== '' && isset($countedBulkTxns[$tx])) continue;
                if ((string) $er['accom'] === '1') {
                    $bulkStayCount += (int) $er['cnt'];
                    $bulkStayTotal += (float) $er['amt'];
                } else {
                    $bulkPassCount += (int) $er['cnt'];
                    $bulkPassTotal += (float) $er['amt'];
                }
            }
        }

        $pp = sc_pass_prices();
        require_once __DIR__ . '/utils/bulk_reg.php';
        $tiers = sc_bulk_tiers();
        // Sort ascending by group size so label reads "10-19 (15% off): ₹510 · 20+ (25% off): ₹450"
        usort($tiers, fn($a, $b) => $a['min'] <=> $b['min']);
        $tierLabel = function (int $base) use ($tiers): string {
            $parts = [];
            foreach ($tiers as $t) {
                $amt = (int) round($base * (100 - $t['percent']) / 100);
                $pct = rtrim(rtrim(number_format((float) $t['percent'], 2, '.', ''), '0'), '.');
                $parts[] = "{$pct}% off: ₹{$amt}";
            }
            return implode(' · ', $parts);
        };
        $bulkPassLabel = $tierLabel((int) $pp['passOnly']);
        $bulkStayLabel = $tierLabel((int) $pp['withStay']);

        $stats = [
            ["key" => "pass", "name" => "Pass only (₹" . $pp['passOnly'] . ")", "count" => (int)$res500['count'], "totalAmt" => (float)($res500['total'] ?? 0)],
            ["key" => "stay", "name" => "Pass with stay (₹" . $pp['withStay'] . ")", "count" => (int)$res700['count'], "totalAmt" => (float)($res700['total'] ?? 0)],
            ["key" => "bulk_pass", "name" => "Bulk pass only (" . $bulkPassLabel . ")", "count" => $bulkPassCount, "totalAmt" => $bulkPassTotal],
            ["key" => "bulk_stay", "name" => "Bulk with stay (" . $bulkStayLabel . ")", "count" => $bulkStayCount, "totalAmt" => $bulkStayTotal]
        ];

        echo json_encode(["status" => "success", "data" => $stats]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
