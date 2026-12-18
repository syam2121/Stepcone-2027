<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/pass_prices.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== "GET") {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit;
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $includeFailed = !empty($_GET['include_failed']) && $_GET['include_failed'] !== '0';
    $pp = sc_pass_prices();
    $passOnlyAmt = (int) $pp['passOnly'];
    $withStayAmt = (int) $pp['withStay'];

    $colOrNull = function (string $table, string $alias, array $candidates) use ($db_conn): string {
        $cols = $db_conn->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($candidates as $c) {
            if (in_array($c, $cols, true)) return "$alias.`$c`";
        }
        return 'NULL';
    };

    $evUserCol = $colOrNull('events', 'e', ['name', 'username']);
    $evTimeCol = $colOrNull('events', 'e', ['live_timestamp', 'created', 'created_at']);
    $ngTimeCol = $colOrNull('non_gmrit', 'n', ['live_timestamp', 'created', 'created_at']);
    $gmTimeCol = $colOrNull('gmrit', 'g', ['live_timestamp', 'created', 'created_at']);

    // By default show only genuinely pending/initiated transactions (exclude failed/cancelled attempts).
    // When include_failed=1 is passed, failed attempts are also returned so a treasurer can manually rescue one.
    $evStatusCond = $includeFailed
        ? "LOWER(TRIM(COALESCE(e.TransStatus, ''))) NOT IN ('success', '1')"
        : "LOWER(TRIM(COALESCE(e.TransStatus, ''))) NOT IN ('success', '1', 'failed', '0')";
    $ngStatusCond = $includeFailed
        ? "LOWER(TRIM(COALESCE(n.TransStatus, ''))) NOT IN ('success', '1')"
        : "LOWER(TRIM(COALESCE(n.TransStatus, ''))) NOT IN ('success', '1', 'failed', '0')";
    $gmStatusCond = $includeFailed
        ? "LOWER(TRIM(COALESCE(g.TransStatus, ''))) NOT IN ('success', '1')"
        : "LOWER(TRIM(COALESCE(g.TransStatus, ''))) NOT IN ('success', '1', 'failed', '0')";

    // Group events by TransId so a multi-member team appears ONCE (one payment = one pending approval)
    // and never duplicates the pending count or amount across team members.
    $query = "
        SELECT
            'Event' AS Type,
            MAX(e.Eventname) AS Eventname,
            MAX(COALESCE($evUserCol, g.username, n.username, '')) AS username,
            MAX(COALESCE(e.email, g.email, n.email, '')) AS email,
            MAX(COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '')) AS mobile,
            e.TransId,
            MAX(CAST(COALESCE(NULLIF(TRIM(e.amount), ''), '0') AS DECIMAL(10,2))) AS amount,
            MAX(COALESCE(NULLIF(TRIM(e.TransStatus), ''), 'pending')) AS TransStatus,
            MAX(e.Affiliated) AS Affiliated,
            COUNT(DISTINCT e.id) AS member_count,
            MAX(COALESCE(e.Teamname, '')) AS Teamname,
            MAX($evTimeCol) AS live_timestamp
        FROM events e
        LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
        LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
        WHERE $evStatusCond
          AND e.TransId IS NOT NULL AND TRIM(e.TransId) <> ''
        GROUP BY e.TransId

        UNION ALL

        SELECT
            'Package' AS Type,
            CASE
                WHEN CAST(COALESCE(n.paid_amount, 0) AS DECIMAL(10,2)) > 0
                    THEN CONCAT('General Pass (₹', CAST(ROUND(n.paid_amount) AS UNSIGNED), ')')
                WHEN n.accomodation = '1'
                    THEN CONCAT('Pass with stay (₹', $withStayAmt, ')')
                ELSE CONCAT('Pass only (₹', $passOnlyAmt, ')')
            END AS Eventname,
            n.username,
            n.email,
            n.mobile,
            n.TransId,
            CASE
                WHEN CAST(COALESCE(n.paid_amount, 0) AS DECIMAL(10,2)) > 0
                    THEN CAST(n.paid_amount AS DECIMAL(10,2))
                WHEN n.accomodation = '1'
                    THEN $withStayAmt
                ELSE $passOnlyAmt
            END AS amount,
            COALESCE(NULLIF(TRIM(n.TransStatus), ''), 'pending') AS TransStatus,
            '0' AS Affiliated,
            1 AS member_count,
            '' AS Teamname,
            $ngTimeCol AS live_timestamp
        FROM non_gmrit n
        WHERE $ngStatusCond
          AND n.TransId IS NOT NULL AND TRIM(n.TransId) <> ''

        UNION ALL

        SELECT
            'Package' AS Type,
            'Internal Registration' AS Eventname,
            g.username,
            g.email,
            g.mobile,
            g.TransId,
            300 AS amount,
            COALESCE(NULLIF(TRIM(g.TransStatus), ''), 'pending') AS TransStatus,
            '1' AS Affiliated,
            1 AS member_count,
            '' AS Teamname,
            $gmTimeCol AS live_timestamp
        FROM gmrit g
        WHERE $gmStatusCond
          AND g.TransId IS NOT NULL AND TRIM(g.TransId) <> ''

        ORDER BY live_timestamp DESC
    ";

    $stmt = $db_conn->prepare($query);
    $stmt->execute();
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Count strictly pending (non-failed) transactions for the KPI badge even when include_failed=1
    $pendingOnlyCount = 0;
    foreach ($rows as $r) {
        $st = strtolower(trim((string) ($r['TransStatus'] ?? '')));
        if ($st !== 'failed' && $st !== '0') $pendingOnlyCount++;
    }

    echo json_encode([
        "status" => "success",
        "data" => $rows,
        "pendingCount" => $pendingOnlyCount,
    ]);
} catch (Throwable $e) {
    error_log('sc_treasurer_fetch_pending: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load pending transactions."]);
}
