<?php
require_once __DIR__ . '/db_conn.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== "POST") {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit;
}

$data = json_decode(file_get_contents("php://input"));
$eventName = trim((string) ($data->event ?? ''));
if ($eventName === '') {
    echo json_encode(["status" => "error", "message" => "Event name required."]);
    exit;
}

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    if ($eventName === 'Global') {
        $query = "
            SELECT g.branch, g.term, COUNT(*) AS count
            FROM gmrit g
            WHERE NOT EXISTS (
                SELECT 1 FROM events e
                WHERE e.email = g.email
                  AND e.TransStatus = 'success'
                  AND (e.Affiliated = '1' OR e.Affiliated = 1)
            )
            GROUP BY g.branch, g.term
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->execute();
    } else {
        $query = "
            SELECT g.branch, g.term, COUNT(*) AS count
            FROM gmrit g
            WHERE NOT EXISTS (
                SELECT 1 FROM events e
                WHERE e.email = g.email
                  AND e.Eventname = :event
                  AND e.TransStatus = 'success'
                  AND (e.Affiliated = '1' OR e.Affiliated = 1)
            )
            GROUP BY g.branch, g.term
        ";
        $stmt = $db_conn->prepare($query);
        $stmt->execute([':event' => $eventName]);
    }
    $rawStats = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $normBranch = static function (?string $raw): string {
        $s = strtoupper(trim((string) $raw));
        if ($s === '' || $s === '-' || $s === 'NULL' || $s === 'N/A') return 'UNKNOWN';
        $c = (string) preg_replace('/[^A-Z]/', '', $s);
        if (str_contains($c, 'AIML') || str_contains($c, 'MACHINELEARNING')) return 'AI&ML';
        if (str_contains($c, 'BSCDS') || $c === 'BSDS' || $c === 'DATASCIENCE' || (str_contains($c, 'BSC') && str_contains($c, 'DATA'))) return 'B.Sc DS';
        if (str_contains($c, 'AIDS')) return 'AI&DS';
        if (str_contains($c, 'CYBER')) return 'CYBER';
        if ($c === 'IT' || str_contains($c, 'INFORMATIONTECH')) return 'IT';
        if (str_contains($c, 'CSE') || str_contains($c, 'COMPUTER')) return 'CSE';
        if (str_contains($c, 'ECE') || str_contains($c, 'ELECTRONICS')) return 'ECE';
        if (str_contains($c, 'EEE') || str_contains($c, 'ELECTRICAL')) return 'EEE';
        if (str_contains($c, 'MECH')) return 'MECH';
        if (str_contains($c, 'CIVIL') || $c === 'CE') return 'CIVIL';
        return $s;
    };
    $merged = [];
    foreach ($rawStats as $rs) {
        $nb = $normBranch((string) ($rs['branch'] ?? ''));
        $tr = trim((string) ($rs['term'] ?? ''));
        $k = $nb . '|' . $tr;
        if (!isset($merged[$k])) $merged[$k] = ['branch' => $nb, 'term' => $tr, 'count' => 0];
        $merged[$k]['count'] += (int) ($rs['count'] ?? 0);
    }
    $out = array_values($merged);
    usort($out, fn($a, $b) => strcmp($a['branch'], $b['branch']) ?: strcmp($a['term'], $b['term']));
    echo json_encode(["status" => "success", "data" => $out]);
} catch (Throwable $e) {
    error_log('sc_treasurer_non_registered_stats: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load non-registered stats."]);
}
