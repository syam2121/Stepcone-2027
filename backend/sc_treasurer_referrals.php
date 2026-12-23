<?php
// Treasurer & Admin referrals view + test-data deletion endpoint.
// Never exposes council member PINs, target settings, or lock controls.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/referrals.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
// Admin/treasurer only: stops here without a valid admin or treasurer login token.
require __DIR__ . '/admin_guard.php';

try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    sc_ref_schema($db);

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $members = [];
        foreach ($db->query('SELECT id, name, code FROM council_members ORDER BY id') as $m) {
            $members[] = [
                'id' => (int) $m['id'],
                'name' => $m['name'],
                'code' => $m['code'],
            ];
        }

        $where = [];
        $args = [];
        $code = sc_ref_norm($_GET['code'] ?? '');
        if ($code !== '') {
            $where[] = 'r.code = ?';
            $args[] = $code;
        }
        $type = trim((string) ($_GET['type'] ?? ''));
        if ($type === 'external') $where[] = "r.affiliated = '0'";
        if ($type === 'gmrit') $where[] = "r.affiliated = '1'";
        $qs = trim((string) ($_GET['q'] ?? ''));
        if ($qs !== '') {
            $where[] = "(r.name LIKE ? OR r.email LIKE ? OR r.college LIKE ? OR COALESCE(NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '') LIKE ?)";
            $like = '%' . $qs . '%';
            array_push($args, $like, $like, $like, $like);
        }

        $sql = "SELECT r.id, r.code, m.name AS member, r.name, r.email, r.college, r.affiliated, r.created,
                       COALESCE(NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '') AS mobile,
                       (LOWER(TRIM(COALESCE(n.TransStatus, ''))) IN ('success', '1') OR EXISTS (SELECT 1 FROM events e WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(r.email)) AND LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1'))) AS paid
                FROM referrals r
                LEFT JOIN council_members m ON m.code = r.code
                LEFT JOIN non_gmrit n ON LOWER(TRIM(n.email)) = LOWER(TRIM(r.email))
                LEFT JOIN gmrit g ON LOWER(TRIM(g.email)) = LOWER(TRIM(r.email))";
        if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
        $sql .= ' ORDER BY r.id DESC LIMIT 2000';

        $st = $db->prepare($sql);
        $st->execute($args);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);

        $totals = ['total' => 0, 'external' => 0, 'gmrit' => 0, 'paid' => 0];
        $sumRow = $db->query(
            "SELECT COUNT(*) AS total,
                    SUM(affiliated = '0') AS external_cnt,
                    SUM(affiliated = '1') AS gmrit_cnt,
                    SUM(referrals.affiliated = '0' AND (LOWER(TRIM(COALESCE(n.TransStatus, ''))) IN ('success', '1') OR EXISTS (SELECT 1 FROM events e WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(referrals.email)) AND LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1')))) AS paid_cnt
             FROM referrals
             LEFT JOIN non_gmrit n ON LOWER(TRIM(n.email)) = LOWER(TRIM(referrals.email))"
        )->fetch(PDO::FETCH_ASSOC);
        if ($sumRow) {
            $totals = [
                'total' => (int) ($sumRow['total'] ?? 0),
                'external' => (int) ($sumRow['external_cnt'] ?? 0),
                'gmrit' => (int) ($sumRow['gmrit_cnt'] ?? 0),
                'paid' => (int) ($sumRow['paid_cnt'] ?? 0),
            ];
        }

        echo json_encode(["status" => "success", "members" => $members, "rows" => $rows, "totals" => $totals]);
        exit();
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode(file_get_contents('php://input'), true) ?: [];
        $ids = [];
        if (isset($in['ids']) && is_array($in['ids'])) {
            foreach ($in['ids'] as $v) {
                $n = (int) $v;
                if ($n > 0) $ids[$n] = $n;
            }
        }
        if (isset($in['id'])) {
            $n = (int) $in['id'];
            if ($n > 0) $ids[$n] = $n;
        }
        $ids = array_values($ids);
        if (!$ids) {
            echo json_encode(["status" => "error", "message" => "No valid referral IDs provided."]);
            exit();
        }
        if (count($ids) > 500) {
            echo json_encode(["status" => "error", "message" => "At most 500 referral rows can be deleted at once."]);
            exit();
        }

        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $st = $db->prepare("DELETE FROM referrals WHERE id IN ($placeholders)");
        $st->execute($ids);
        $deleted = $st->rowCount();

        @file_put_contents(
            __DIR__ . '/admin_api/state/audit.log',
            date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . " TREASURER_DELETE_REFERRALS count={$deleted} ids=" . implode(',', array_slice($ids, 0, 20)) . "\n",
            FILE_APPEND | LOCK_EX
        );

        echo json_encode([
            "status" => "success",
            "deleted" => $deleted,
            "message" => "Deleted {$deleted} referral record" . ($deleted === 1 ? '' : 's') . ".",
        ]);
        exit();
    }

    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
} catch (Throwable $e) {
    error_log('sc_treasurer_referrals: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not process referral request."]);
}
