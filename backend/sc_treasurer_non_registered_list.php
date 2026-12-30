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

        // Get non-registered students details (NOT EXISTS avoids slow O(N*M) NOT IN scans and NULL pitfalls)
        if ($eventName === 'Global') {
            $query = "
                SELECT username, $jntuCol, branch, term, $sectionCol, mobile, email, gender
                FROM gmrit g
                WHERE NOT EXISTS (
                    SELECT 1 FROM events e
                    WHERE e.email = g.email
                      AND e.TransStatus = 'success'
                      AND e.email IS NOT NULL AND e.email != ''
                )
            ";
        } else {
            $query = "
                SELECT username, $jntuCol, branch, term, $sectionCol, mobile, email, gender
                FROM gmrit g
                WHERE NOT EXISTS (
                    SELECT 1 FROM events e
                    WHERE e.email = g.email
                      AND e.Eventname = :event
                      AND e.TransStatus = 'success'
                      AND (e.Affiliated = '1' OR e.Affiliated = 1)
                )
            ";
        }

        if ($branch && $branch !== '' && $branch !== 'All' && strtoupper($branch) !== 'ALL') {
            $bCompact = preg_replace('/[^A-Z]/', '', strtoupper(trim((string) $branch)));
            $bExpr = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(TRIM(branch)), '&', ''), '-', ''), ' ', ''), '(', ''), ')', ''), '.', '')";
            if (strpos($bCompact, 'AIML') !== false) {
                $query .= " AND ($bExpr LIKE '%AIML%' OR $bExpr LIKE '%MACHINELEARNING%')";
            } elseif (strpos($bCompact, 'BSCDS') !== false || $bCompact === 'BSDS' || $bCompact === 'DATASCIENCE' || (strpos($bCompact, 'BSC') !== false && strpos($bCompact, 'DATA') !== false)) {
                $query .= " AND ($bExpr LIKE '%BSCDS%' OR $bExpr = 'BSDS' OR $bExpr = 'DATASCIENCE' OR ($bExpr LIKE '%BSC%' AND $bExpr LIKE '%DATA%'))";
            } elseif (strpos($bCompact, 'AIDS') !== false) {
                $query .= " AND ($bExpr LIKE '%AIDS%' AND $bExpr NOT LIKE '%BSC%')";
            } elseif (strpos($bCompact, 'CYBER') !== false && strpos($bCompact, 'IT') !== false) {
                $query .= " AND ($bExpr = 'IT' OR $bExpr LIKE '%INFORMATIONTECH%' OR $bExpr LIKE '%CYBER%')";
            } elseif (strpos($bCompact, 'CYBER') !== false) {
                $query .= " AND $bExpr LIKE '%CYBER%'";
            } elseif ($bCompact === 'IT' || strpos($bCompact, 'INFORMATIONTECH') !== false) {
                $query .= " AND (($bExpr = 'IT' OR $bExpr LIKE '%INFORMATIONTECH%') AND $bExpr NOT LIKE '%CYBER%')";
            } elseif (strpos($bCompact, 'CSE') !== false) {
                $query .= " AND (($bExpr LIKE '%CSE%' OR $bExpr LIKE '%COMPUTER%') AND $bExpr NOT LIKE '%AIML%' AND $bExpr NOT LIKE '%AIDS%')";
            } elseif (strpos($bCompact, 'MECH') !== false) {
                $query .= " AND $bExpr LIKE '%MECH%'";
            } elseif (strpos($bCompact, 'CIVIL') !== false || $bCompact === 'CE') {
                $query .= " AND ($bExpr LIKE '%CIVIL%' OR $bExpr = 'CE')";
            } else {
                $query .= " AND UPPER(TRIM(branch)) = UPPER(:branch)";
            }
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
        if ($branch && $branch !== '' && $branch !== 'All' && strtoupper($branch) !== 'ALL') {
            $bCompact2 = preg_replace('/[^A-Z]/', '', strtoupper(trim((string) $branch)));
            if (
                strpos($bCompact2, 'AIML') === false &&
                strpos($bCompact2, 'BSCDS') === false &&
                $bCompact2 !== 'BSDS' &&
                $bCompact2 !== 'DATASCIENCE' &&
                strpos($bCompact2, 'AIDS') === false &&
                $bCompact2 !== 'IT' &&
                strpos($bCompact2, 'CYBER') === false &&
                strpos($bCompact2, 'CSE') === false &&
                strpos($bCompact2, 'MECH') === false &&
                strpos($bCompact2, 'CIVIL') === false &&
                $bCompact2 !== 'CE'
            ) {
                $params[':branch'] = $branch;
            }
        }
        if ($term && $term !== '' && $term !== 'All') {
            $params[':term'] = $term; // Ensure frontend sends matching value likely "1", "2" etc.
        }
        
        $stmt->execute($params);
        $list = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($list as &$lr) {
            $bs = strtoupper(trim((string) ($lr['branch'] ?? '')));
            $bc = (string) preg_replace('/[^A-Z]/', '', $bs);
            if ($bc === '') continue;
            if (str_contains($bc, 'AIML') || str_contains($bc, 'MACHINELEARNING')) $lr['branch'] = 'AI&ML';
            elseif (str_contains($bc, 'BSCDS') || $bc === 'BSDS' || $bc === 'DATASCIENCE' || (str_contains($bc, 'BSC') && str_contains($bc, 'DATA'))) $lr['branch'] = 'B.Sc DS';
            elseif (str_contains($bc, 'AIDS')) $lr['branch'] = 'AI&DS';
            elseif (str_contains($bc, 'CYBER')) $lr['branch'] = 'CYBER';
            elseif ($bc === 'IT' || str_contains($bc, 'INFORMATIONTECH')) $lr['branch'] = 'IT';
            elseif (str_contains($bc, 'CSE') || str_contains($bc, 'COMPUTER')) $lr['branch'] = 'CSE';
            elseif (str_contains($bc, 'ECE') || str_contains($bc, 'ELECTRONICS')) $lr['branch'] = 'ECE';
            elseif (str_contains($bc, 'EEE') || str_contains($bc, 'ELECTRICAL')) $lr['branch'] = 'EEE';
            elseif (str_contains($bc, 'MECH')) $lr['branch'] = 'MECH';
            elseif (str_contains($bc, 'CIVIL') || $bc === 'CE') $lr['branch'] = 'CIVIL';
        }
        unset($lr);

        echo json_encode(["status" => "success", "data" => $list]);

    } catch (Exception $e) {
        echo json_encode(["status" => "error", "message" => $e->getMessage()]);
    }
}
?>
