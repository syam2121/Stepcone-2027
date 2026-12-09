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
        $phs = implode(',', array_fill(0, count($allowedNames), '?'));
        $st = $db->prepare("
            SELECT e.*,
                   COALESCE(g.gender, n.gender) AS Gender,
                   COALESCE(g.branch, n.branch) AS Branch,
                   COALESCE(g.term, n.term) AS Term,
                   n.clg_name AS College
            FROM events e
            LEFT JOIN gmrit g ON e.email = g.email AND e.Affiliated = '1'
            LEFT JOIN non_gmrit n ON e.email = n.email AND e.Affiliated = '0'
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

    Response::success('ok', [
        'dept' => $dept,
        'sub_dept' => $subDept,
        'event' => (string) ($who['event'] ?? ''),
        'events' => $eventsSummary,
        'rows' => $rows,
    ]);
} catch (Throwable $e) {
    error_log('[coord registrations] ' . $e->getMessage());
    Response::error('Could not load department data.');
}
