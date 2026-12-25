<?php
// Public read-only live event registration counts & slot availability.
// Used by the frontend to show remaining slots and recommend lower-count open events in the same department when full.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/coordinators.php';

sc_json_headers('GET');

// Live form-submit verification for Admin App stealth department controls (never cached, separate from siteConfig closed gates).
if (isset($_GET['check'])) {
    header('Cache-Control: no-store, no-cache, must-revalidate');
    $evName = trim((string) ($_GET['event'] ?? ''));
    $cat = trim((string) ($_GET['category'] ?? ''));
    $dept = trim((string) ($_GET['dept'] ?? ''));
    $file = __DIR__ . '/admin_api/state/dept_blocks.json';
    if (is_file($file)) {
        $doc = json_decode((string) @file_get_contents($file), true);
        if (is_array($doc)) {
            $openMap = is_array($doc['open'] ?? null) ? $doc['open'] : [];
            $msgs = is_array($doc['messages'] ?? null) ? $doc['messages'] : [];
            $defaultMsg = 'Something went wrong while connecting to the server. Please try again in a few minutes. (Error 503)';

            // Resolve event's authoritative category & dept from events.json if available
            if ($evName !== '') {
                [, $evDoc] = sc_coord_load_events();
                foreach (($evDoc['events'] ?? []) as $cObj) {
                    $cType = (string) ($cObj['eventType'] ?? '');
                    foreach (($cObj['departments'] ?? []) as $dpObj) {
                        $dCode = (string) ($dpObj['dept'] ?? '');
                        foreach (($dpObj['events'] ?? []) as $evObj) {
                            if (strcasecmp(trim((string) ($evObj['name'] ?? '')), $evName) === 0) {
                                $cat = $cType;
                                $dept = (string) ($evObj['dept'] ?? $dCode);
                                break 3;
                            }
                        }
                    }
                }
            }

            if (strtolower(trim($cat)) === 'central' && array_key_exists('CENTRAL', $openMap) && !(bool) $openMap['CENTRAL']) {
                $m = trim((string) ($msgs['CENTRAL'] ?? ''));
                echo json_encode(['status' => 'error', 'message' => $m !== '' ? $m : $defaultMsg]);
                exit();
            }
            $deptRaw = strtoupper(trim($dept));
            if ($deptRaw !== '' && $openMap) {
                $aliases = ['AI&ML' => 'AIML', 'AI&DS' => 'AIDS', 'MECHANICAL' => 'MECH'];
                $tokens = preg_split('/[\s\/,|]+/', $deptRaw) ?: [];
                foreach ($tokens as $tok) {
                    $tok = $aliases[$tok] ?? $tok;
                    if ($tok !== '' && array_key_exists($tok, $openMap) && !(bool) $openMap[$tok]) {
                        $m = trim((string) ($msgs[$tok] ?? ($msgs['CSE_ALLIED'] ?? '')));
                        echo json_encode(['status' => 'error', 'message' => $m !== '' ? $m : $defaultMsg]);
                        exit();
                    }
                }
            }
        }
    }
    echo json_encode(['status' => 'success']);
    exit();
}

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
