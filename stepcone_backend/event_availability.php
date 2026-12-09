<?php
// Public read-only live event registration counts & slot availability.
// Used by the frontend to show remaining slots and recommend lower-count open events in the same department when full.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/coordinators.php';

sc_json_headers('GET');
header('Cache-Control: no-cache, must-revalidate');

try {
    $db = sc_db();
    $st = $db->query("
        SELECT TRIM(Eventname) AS name,
               COUNT(*) AS participants,
               COUNT(DISTINCT CASE WHEN teamId IS NOT NULL AND TRIM(teamId) != '' AND TRIM(teamId) != '0' THEN TRIM(teamId) ELSE CONCAT('row-', id) END) AS teams
        FROM `events`
        WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success'
          AND Eventname IS NOT NULL AND TRIM(Eventname) != ''
        GROUP BY TRIM(Eventname)
    ");
    $countsByName = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $countsByName[$r['name']] = [
            'participants' => (int) ($r['participants'] ?? 0),
            'teams' => (int) ($r['teams'] ?? 0),
        ];
    }

    [, $evDoc] = sc_coord_load_events();
    $availability = [];
    foreach (($evDoc['events'] ?? []) as $cat) {
        $catType = (string) ($cat['eventType'] ?? '');
        foreach (($cat['departments'] ?? []) as $dp) {
            $dept = (string) ($dp['dept'] ?? '');
            foreach (($dp['events'] ?? []) as $ev) {
                $name = trim((string) ($ev['name'] ?? ''));
                if ($name === '') continue;
                $c = $countsByName[$name] ?? ['participants' => 0, 'teams' => 0];
                $target = (int) ($ev['teamTarget'] ?? 0);
                if ($target <= 0) {
                    $intT = (int) ($ev['internalTeamsTarget'] ?? 0);
                    $extT = (int) ($ev['externalTeamsTarget'] ?? 0);
                    if ($intT + $extT > 0) $target = $intT + $extT;
                }
                $filled = $c['teams'];
                $full = ($target > 0 && $filled >= $target);
                $availability[$name] = [
                    'name' => $name,
                    'dept' => (string) ($ev['dept'] ?? $dept),
                    'category' => $catType,
                    'teams' => $filled,
                    'participants' => $c['participants'],
                    'teamTarget' => $target,
                    'remainingTeams' => $target > 0 ? max(0, $target - $filled) : null,
                    'slotsFull' => $full,
                ];
            }
        }
    }

    Response::success('ok', ['availability' => $availability]);
} catch (Throwable $e) {
    error_log('event_availability: ' . $e->getMessage());
    Response::error('Could not compute availability.', [], 500);
}
