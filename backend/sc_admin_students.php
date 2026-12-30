<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/pass_prices.php';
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


// Database connection using PDO
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
    $userdata = json_decode(file_get_contents("php://input"));

    // Validate the incoming data
    if (!$userdata) {
        echo json_encode(["status" => "error", "message" => "Invalid input data."]);
        exit();
    }


    $studGet = (string) ($userdata->participant ?? '');
    $branch = isset($userdata->branch) ? trim((string) $userdata->branch) : '';
    $package = isset($userdata->package) ? trim((string) $userdata->package) : '';

    // Fetch students with optional server-side branch and package filtering
    function checkevent($db_conn, $table, string $branch = '', string $package = '', string $studGet = '')
    {
        $conds = [];
        $params = [];
        if ($branch !== '' && strtoupper($branch) !== 'ALL') {
            $compact = preg_replace('/[^A-Z]/', '', strtoupper($branch));
            $bExpr = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(TRIM(branch)), '&', ''), '-', ''), ' ', ''), '(', ''), ')', ''), '.', '')";
            if (strpos($compact, 'AIML') !== false || strpos($compact, 'MACHINELEARNING') !== false) {
                $conds[] = "($bExpr LIKE '%AIML%' OR $bExpr LIKE '%MACHINELEARNING%')";
            } elseif (strpos($compact, 'BSCDS') !== false || $compact === 'BSDS' || $compact === 'DATASCIENCE' || (strpos($compact, 'BSC') !== false && strpos($compact, 'DATA') !== false)) {
                $conds[] = "($bExpr LIKE '%BSCDS%' OR $bExpr = 'BSDS' OR $bExpr = 'DATASCIENCE' OR ($bExpr LIKE '%BSC%' AND $bExpr LIKE '%DATA%'))";
            } elseif (strpos($compact, 'AIDS') !== false) {
                $conds[] = "($bExpr LIKE '%AIDS%' AND $bExpr NOT LIKE '%BSC%')";
            } elseif (strpos($compact, 'CYBER') !== false && strpos($compact, 'IT') !== false) {
                $conds[] = "($bExpr = 'IT' OR $bExpr LIKE '%INFORMATIONTECH%' OR $bExpr LIKE '%CYBER%')";
            } elseif (strpos($compact, 'CYBER') !== false) {
                $conds[] = "$bExpr LIKE '%CYBER%'";
            } elseif ($compact === 'IT' || strpos($compact, 'INFORMATIONTECH') !== false) {
                $conds[] = "(($bExpr = 'IT' OR $bExpr LIKE '%INFORMATIONTECH%') AND $bExpr NOT LIKE '%CYBER%')";
            } elseif (strpos($compact, 'CSE') !== false || strpos($compact, 'COMPUTER') !== false) {
                $conds[] = "(($bExpr LIKE '%CSE%' OR $bExpr LIKE '%COMPUTER%') AND $bExpr NOT LIKE '%AIML%' AND $bExpr NOT LIKE '%AIDS%')";
            } elseif (strpos($compact, 'MECH') !== false) {
                $conds[] = "$bExpr LIKE '%MECH%'";
            } elseif (strpos($compact, 'CIVIL') !== false || $compact === 'CE') {
                $conds[] = "($bExpr LIKE '%CIVIL%' OR $bExpr = 'CE')";
            } else {
                $conds[] = "UPPER(TRIM(branch)) = UPPER(:branch)";
                $params[':branch'] = $branch;
            }
        }
        if ($table === 'non_gmrit') {
            // by package TYPE (stay flag + bulk transaction), so it keeps working when the prices change
            if (in_array($package, ['stay', '800', '700'], true) || $studGet === 'six') {
                $conds[] = sc_pass_paid_sql() . " AND accomodation = '1' AND NOT " . sc_pass_bulk_sql();
            } elseif (in_array($package, ['pass', '600', '500'], true) || $studGet === 'four') {
                $conds[] = sc_pass_paid_sql() . " AND COALESCE(accomodation, '0') <> '1' AND NOT " . sc_pass_bulk_sql();
            } elseif ($package === 'bulk' || $studGet === 'bulk_students') {
                $conds[] = sc_pass_paid_sql() . ' AND ' . sc_pass_bulk_sql();
            }
        }
        $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
        $stmt = $db_conn->prepare("SELECT * FROM $table" . $where);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        // never send passwords or one-time codes to the browser
        foreach ($rows as &$r) {
            foreach (array_keys($r) as $col) {
                if (preg_match('/^(pass|password|passwd|pwd|otp|token)/i', $col)) unset($r[$col]);
            }
        }
        unset($r);
        return $rows;
    }

    if ($studGet === "Internal") {
        $userEvent = checkevent($db_conn, 'gmrit', $branch, '', $studGet);
    } else {
        $userEvent = checkevent($db_conn, 'non_gmrit', $branch, $package, $studGet);
    }

    // How many events each student is registered for (paid registrations; every team member has an own row,
    // so members count as well as team leads). Used by the "Event registrations" filter in the admin.
    if ($userEvent) {
        $counts = [];
        try {
            $q = $db_conn->query("SELECT LOWER(TRIM(email)) AS e, COUNT(*) AS c, GROUP_CONCAT(DISTINCT Eventname ORDER BY Eventname SEPARATOR ', ') AS names
                FROM events WHERE TransStatus = 'success' AND email IS NOT NULL AND email <> '' GROUP BY LOWER(TRIM(email))");
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $c) $counts[$c['e']] = $c;
        } catch (Throwable $e) {
            error_log('sc_admin_students event counts: ' . $e->getMessage());
        }
        foreach ($userEvent as &$r) {
            $hit = $counts[strtolower(trim((string) ($r['email'] ?? '')))] ?? null;
            $r['event_count'] = $hit ? (int) $hit['c'] : 0;
            $r['event_names'] = $hit ? (string) $hit['names'] : '';
        }
        unset($r);
    }

    //  echo $userEvent;
    if ($userEvent) {
        // If data is found, return success with event data
        echo json_encode(["status" => "success", "EventData" => $userEvent]);
    } else {
        // If no data is found, return an error message
        echo json_encode(["status" => "error", "message" => "No data found"]);
    }
} else {
    // Handle invalid request method
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
}
