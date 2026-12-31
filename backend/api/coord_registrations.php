<?php
// Department SPOC data endpoint: returns all events + counts + paid registrations strictly within the SPOC's department.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/features.php';
sc_json_headers('GET, POST', 'Content-Type, X-Coord-Token');

$who = sc_coord_require();
$dept = sc_coord_norm_dept((string) ($who['dept'] ?? ''));
$subDept = (string) ($who['sub_dept'] ?? '');

try {
    $db = sc_db();
    sc_attendance_ensure_cols($db);
    $eventsMeta = $dept !== '' ? sc_coord_dept_events($dept) : [];
    $allowedNames = sc_coord_allowed_event_names($who);

    $rows = [];
    if ($allowedNames) {
        $gCols = [];
        try {
            $gCols = array_column($db->query('SHOW COLUMNS FROM gmrit')->fetchAll(PDO::FETCH_ASSOC), 'Field');
        } catch (Throwable $ce) {
            $gCols = [];
        }
        $jntuExpr = in_array('jntu', $gCols, true)
            ? "COALESCE(NULLIF(TRIM(g.jntu), ''), '')"
            : (in_array('jntuno', $gCols, true) ? "COALESCE(NULLIF(TRIM(g.jntuno), ''), '')" : "''");
        $phs = implode(',', array_fill(0, count($allowedNames), '?'));
        $st = $db->prepare("
            SELECT e.*,
                   $jntuExpr AS jntu,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '')
                        ELSE COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '')
                   END AS mobile,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.gender), ''), NULLIF(TRIM(g.gender), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.gender), ''), NULLIF(TRIM(n.gender), ''))
                   END AS Gender,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.branch), ''), NULLIF(TRIM(g.branch), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.branch), ''), NULLIF(TRIM(n.branch), ''))
                   END AS Branch,
                   CASE WHEN e.Affiliated = '0'
                        THEN COALESCE(NULLIF(TRIM(n.term), ''), NULLIF(TRIM(g.term), ''))
                        ELSE COALESCE(NULLIF(TRIM(g.term), ''), NULLIF(TRIM(n.term), ''))
                   END AS Term,
                   n.clg_name AS College
            FROM events e
            LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
            LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
            WHERE e.Eventname IN ($phs) AND e.TransStatus = 'success'
            ORDER BY e.id DESC
        ");
        $st->execute($allowedNames);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    }

    // Aggregate per-event counts for the SPOC overview
    $byEvent = [];
    foreach ($rows as $r) {
        $ev = trim((string) ($r['Eventname'] ?? ''));
        if ($ev === '') continue;
        if (!isset($byEvent[$ev])) {
            $byEvent[$ev] = ['participants' => 0, 'teamsSet' => [], 'internal' => 0, 'external' => 0, 'attended' => 0];
        }
        $byEvent[$ev]['participants']++;
        if (!empty($r['teamId'])) {
            $byEvent[$ev]['teamsSet'][(string) $r['teamId']] = true;
        }
        if ((string) ($r['Affiliated'] ?? '1') === '0') {
            $byEvent[$ev]['external']++;
        } else {
            $byEvent[$ev]['internal']++;
        }
        if ((int) ($r['attended'] ?? 0) === 1) {
            $byEvent[$ev]['attended']++;
        }
    }

    $eventsSummary = [];
    foreach ($eventsMeta as $ev) {
        $name = trim((string) ($ev['name'] ?? ''));
        $counts = $byEvent[$name] ?? ['participants' => 0, 'teamsSet' => [], 'internal' => 0, 'external' => 0, 'attended' => 0];
        $eventsSummary[] = array_merge($ev, [
            '_counts' => [
                'participants' => $counts['participants'],
                'teams' => count($counts['teamsSet']),
                'internal' => $counts['internal'],
                'external' => $counts['external'],
                'attended' => $counts['attended'],
            ],
        ]);
    }

    // Cross-department registrations: GMRIT students belonging to THIS SPOC's department
    // who registered (paid) for events hosted by OTHER departments (e.g. Central, CIVIL, MECH, ECE, EEE).
    // Returned separately as `cross_dept_rows` so department event counts & attendance stay strictly scoped.
    $deptBranches = [
        'CSE/IT/AI&ML/AI&DS' => ['CSE', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS'],
        'MECH' => ['MECH'],
        'CIVIL' => ['CIVIL'],
        'ECE' => ['ECE'],
        'EEE' => ['EEE'],
    ][$dept] ?? [];

    $normBranch = static function (string $b): string {
        $c = preg_replace('/[^A-Z]/', '', strtoupper($b));
        if ($c === '') return '';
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
        return $c;
    };

    $eventDeptMap = [];
    try {
        [, $allCatalog] = sc_coord_load_events();
        foreach (($allCatalog['events'] ?? []) as $cat) {
            $catType = (string) ($cat['eventType'] ?? '');
            foreach (($cat['departments'] ?? []) as $dObj) {
                $dKey = sc_coord_norm_dept((string) ($dObj['dept'] ?? $catType));
                foreach (($dObj['events'] ?? []) as $evObj) {
                    $evNm = strtolower(preg_replace('/\s+/', ' ', trim((string) ($evObj['name'] ?? ''))));
                    if ($evNm !== '') $eventDeptMap[$evNm] = $dKey;
                }
            }
        }
    } catch (Throwable $me) {
        $eventDeptMap = [];
    }

    $crossDeptRows = [];
    if ($deptBranches) {
        $gCols2 = [];
        try {
            $gCols2 = array_column($db->query('SHOW COLUMNS FROM gmrit')->fetchAll(PDO::FETCH_ASSOC), 'Field');
        } catch (Throwable $ce) {
            $gCols2 = [];
        }
        $jntuExpr2 = in_array('jntu', $gCols2, true)
            ? "COALESCE(NULLIF(TRIM(g.jntu), ''), '')"
            : (in_array('jntuno', $gCols2, true) ? "COALESCE(NULLIF(TRIM(g.jntuno), ''), '')" : "''");
        $notInClause = $allowedNames
            ? 'AND e.Eventname NOT IN (' . implode(',', array_fill(0, count($allowedNames), '?')) . ')'
            : '';
        $stCross = $db->prepare("
            SELECT e.*,
                   $jntuExpr2 AS jntu,
                   COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), '') AS mobile,
                   COALESCE(NULLIF(TRIM(g.gender), ''), '') AS Gender,
                   COALESCE(NULLIF(TRIM(g.branch), ''), '') AS Branch,
                   COALESCE(NULLIF(TRIM(g.term), ''), '') AS Term,
                   'GMRIT' AS College
            FROM events e
            INNER JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
            WHERE e.Affiliated = '1'
              AND e.TransStatus = 'success'
              $notInClause
            ORDER BY e.id DESC
        ");
        $stCross->execute($allowedNames ?: []);
        foreach ($stCross->fetchAll(PDO::FETCH_ASSOC) as $cr) {
            $nb = $normBranch((string) ($cr['Branch'] ?? ''));
            if (!in_array($nb, $deptBranches, true)) continue;
            $evKey = strtolower(preg_replace('/\s+/', ' ', trim((string) ($cr['Eventname'] ?? ''))));
            $cr['is_other_dept'] = 1;
            $cr['event_dept'] = $eventDeptMap[$evKey] ?? 'OTHER';
            $crossDeptRows[] = $cr;
        }
    }

    Response::success('ok', [
        'dept' => $dept,
        'sub_dept' => $subDept,
        'event' => (string) ($who['event'] ?? ''),
        'events' => $eventsSummary,
        'rows' => $rows,
        'cross_dept_rows' => $crossDeptRows,
    ]);
} catch (Throwable $e) {
    error_log('[coord registrations] ' . $e->getMessage());
    Response::error('Could not load department data.');
}
