<?php
// SPOC scoped event details update: SPOCs can update only safe event details (description, schedule, rounds,
// requirements, coordinators) and ONLY for events inside their own department. Prices, IDs, prizes, other
// departments and global settings are never modifiable here.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('POST', 'Content-Type, X-Coord-Token');

Response::requireMethod('POST');
$who = sc_coord_require();
$allowed = sc_coord_allowed_event_names($who);

$in = Response::input();
$eventName = trim((string) ($in['event_name'] ?? ''));
if ($eventName === '' || !in_array($eventName, $allowed, true)) {
    Response::error('You can only update events belonging to your department.', [], 403);
}

$fields = $in['fields'] ?? null;
if (!is_array($fields)) {
    Response::error('No event updates provided.');
}

$cleanPeople = function ($arr): array {
    if (!is_array($arr)) return [];
    $out = [];
    foreach (array_slice($arr, 0, 20) as $p) {
        if (!is_array($p)) continue;
        $name = trim((string) ($p['name'] ?? ''));
        $details = trim((string) ($p['details'] ?? ''));
        $photo = trim((string) ($p['photo'] ?? ''));
        if ($name === '' && $details === '') continue;
        $item = ['name' => $name, 'details' => $details];
        if ($photo !== '') $item['photo'] = $photo;
        $out[] = $item;
    }
    return $out;
};

$cleanRounds = function ($arr): array {
    if (!is_array($arr)) return [];
    $out = [];
    foreach (array_slice($arr, 0, 15) as $r) {
        if (!is_array($r)) continue;
        $name = trim((string) ($r['name'] ?? ''));
        $details = trim((string) ($r['details'] ?? ''));
        if ($name === '' && $details === '') continue;
        $out[] = ['name' => $name, 'details' => $details];
    }
    return $out;
};

$cleanStrings = function ($arr): array {
    if (!is_array($arr)) return [];
    $out = [];
    foreach (array_slice($arr, 0, 30) as $s) {
        $t = trim((string) $s);
        if ($t !== '') $out[] = $t;
    }
    return $out;
};

try {
    [, $data] = sc_coord_load_events();
    $found = false;
    foreach ($data['events'] as &$cat) {
        if (!isset($cat['departments']) || !is_array($cat['departments'])) continue;
        foreach ($cat['departments'] as &$dp) {
            if (!isset($dp['events']) || !is_array($dp['events'])) continue;
            foreach ($dp['events'] as &$ev) {
                if (trim((string) ($ev['name'] ?? '')) !== $eventName) continue;
                if (array_key_exists('description', $fields)) {
                    $ev['description'] = trim((string) $fields['description']);
                }
                if (array_key_exists('date', $fields)) {
                    $ev['date'] = mb_substr(trim((string) $fields['date']), 0, 120);
                }
                if (array_key_exists('time', $fields)) {
                    $ev['time'] = mb_substr(trim((string) $fields['time']), 0, 160);
                }
                if (array_key_exists('venue', $fields)) {
                    $ev['venue'] = mb_substr(trim((string) $fields['venue']), 0, 160);
                }
                if (array_key_exists('duration', $fields)) {
                    $ev['duration'] = mb_substr(trim((string) $fields['duration']), 0, 160);
                }
                if (array_key_exists('overnight', $fields)) {
                    $ev['overnight'] = (bool) $fields['overnight'];
                }
                if (array_key_exists('rounds', $fields)) {
                    $ev['rounds'] = $cleanRounds($fields['rounds']);
                }
                if (array_key_exists('requirements', $fields)) {
                    $ev['requirements'] = $cleanStrings($fields['requirements']);
                }
                if (array_key_exists('eventGuidelines', $fields)) {
                    $ev['eventGuidelines'] = $cleanStrings($fields['eventGuidelines']);
                }
                if (array_key_exists('facultyCoordinators', $fields)) {
                    $ev['facultyCoordinators'] = $cleanPeople($fields['facultyCoordinators']);
                }
                if (array_key_exists('studentCoordinators', $fields)) {
                    $ev['studentCoordinators'] = $cleanPeople($fields['studentCoordinators']);
                }
                $found = true;
                break 3;
            }
        }
    }
    unset($cat, $dp, $ev);

    if (!$found) {
        Response::error('Event not found.');
    }

    sc_coord_save_events($data);
    sc_pw_audit('SPOC_EVENT_UPDATE ' . ($who['user'] ?? '?') . ' event=' . $eventName);
    Response::success('Event details updated.');
} catch (Throwable $e) {
    error_log('[coord event update] ' . $e->getMessage());
    Response::error('Could not save event updates.');
}
