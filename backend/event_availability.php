<?php
// Public read-only live event registration counts & slot availability.
// Used by the frontend to show remaining slots and recommend lower-count open events in the same department when full.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/coordinators.php';

sc_json_headers('GET');
header('Cache-Control: public, max-age=30, stale-while-revalidate=60');

$cacheFile = __DIR__ . '/admin_api/state/availability_cache.json';
$cacheTtl = 30; // seconds: protects MySQL from traffic spikes without stale registration checks
if (is_file($cacheFile) && (time() - (int) @filemtime($cacheFile)) < $cacheTtl) {
    $cached = @file_get_contents($cacheFile);
    if (is_string($cached) && $cached !== '') {
        echo $cached;
        exit();
    }
}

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
                    'slotsFull' => $full,
                ];
            }
        }
    }

    $payload = json_encode(['status' => 'success', 'message' => 'ok', 'availability' => $availability]);
    if ($payload !== false && is_dir(dirname($cacheFile))) {
        $tmp = $cacheFile . '.tmp';
        if (@file_put_contents($tmp, $payload, LOCK_EX) !== false) {
            @rename($tmp, $cacheFile);
        }
    }
    echo $payload !== false ? $payload : '{"status":"success","availability":{}}';
} catch (Throwable $e) {
    error_log('event_availability: ' . $e->getMessage());
    Response::error('Could not compute availability.', [], 500);
}
