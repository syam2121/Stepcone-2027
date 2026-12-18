<?php
require_once __DIR__ . '/db_conn.php';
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

    $query = "
        SELECT
            'Event' AS Type,
            e.Eventname,
            COALESCE($evUserCol, g.username, n.username, '') AS username,
            COALESCE(e.email, g.email, n.email, '') AS email,
            COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '') AS mobile,
            e.TransId,
            e.amount,
            e.TransStatus,
            e.Affiliated,
            $evTimeCol AS live_timestamp
        FROM events e
        LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
        LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
        WHERE (e.TransStatus IS NULL OR e.TransStatus != 'success') AND e.TransId IS NOT NULL AND e.TransId != ''

        UNION ALL

        SELECT
            'Package' AS Type,
            CONCAT('Package ', COALESCE(n.paid_amount, 0)) AS Eventname,
            n.username,
            n.email,
            n.mobile,
            n.TransId,
            n.paid_amount AS amount,
            n.TransStatus,
            '0' AS Affiliated,
            $ngTimeCol AS live_timestamp
        FROM non_gmrit n
        WHERE (n.TransStatus IS NULL OR n.TransStatus NOT IN ('success', '1')) AND n.TransId IS NOT NULL AND n.TransId != ''

        UNION ALL

        SELECT
            'Package' AS Type,
            'Internal Registration' AS Eventname,
            g.username,
            g.email,
            g.mobile,
            g.TransId,
            '300' AS amount,
            g.TransStatus,
            '1' AS Affiliated,
            $gmTimeCol AS live_timestamp
        FROM gmrit g
        WHERE (g.TransStatus IS NULL OR g.TransStatus NOT IN ('success', '1')) AND g.TransId IS NOT NULL AND g.TransId != ''

        ORDER BY live_timestamp DESC
    ";

    $stmt = $db_conn->prepare($query);
    $stmt->execute();
    echo json_encode(["status" => "success", "data" => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
} catch (Throwable $e) {
    error_log('sc_treasurer_fetch_pending: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load pending transactions."]);
}
