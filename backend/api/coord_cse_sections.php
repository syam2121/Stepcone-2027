<?php
// CSE SPOC-only Section-Wise Analytics:
// Returns live section-wise participation breakdown (1st-4th Year x Sections A/B/C/D)
// strictly for CSE students, counting paid registrations across ALL STEPCONE 2027 events.
// Enforces CSE SPOC login strictly (sub_dept = 'CSE'); refused for all other department SPOCs.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('GET', 'Content-Type, X-Coord-Token');

$who = sc_coord_require();
$dept = sc_coord_norm_dept((string) ($who['dept'] ?? ''));
$subDept = strtoupper(trim((string) ($who['sub_dept'] ?? '')));
$userName = (string) ($who['username'] ?? ($who['user'] ?? ''));

$isCseSpoc = ($subDept === 'CSE')
    || ($subDept === '' && $dept === 'CSE/IT/AI&ML/AI&DS' && preg_match('/^spoc_cse\b/i', $userName));

if (!$isCseSpoc) {
    Response::error('Section-wise CSE analytics is only available for the CSE SPOC dashboard.', [], 403);
}

function sc_cse_norm_branch(string $b): string
{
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
}

function sc_cse_norm_year(string $term): string
{
    $d = preg_replace('/\D/', '', $term);
    if ($d !== '') return substr($d, 0, 1);
    $w = strtoupper(trim(preg_replace('/\b(YEAR|YR|B\.?TECH)\b/i', '', $term)));
    $map = ['IV' => '4', 'III' => '3', 'II' => '2', 'I' => '1', 'FOURTH' => '4', 'THIRD' => '3', 'SECOND' => '2', 'FIRST' => '1'];
    foreach ($map as $k => $v) {
        if (preg_match('/\b' . $k . '\b/', $w)) return $v;
    }
    return '';
}

function sc_cse_norm_section(string $raw): string
{
    $s = strtoupper(trim($raw));
    if ($s === '') return '';
    if (preg_match('/\b(?:SEC(?:TION)?[\s\-:]*)?([A-F])\b/', $s, $m)) {
        return $m[1];
    }
    return strlen($s) <= 3 ? $s : '';
}

// Load private backend CSE section lookup (generated from Outlook class group rosters)
$secFile = dirname(__DIR__) . '/admin_api/state/cse_sections.json';
$byEmail = [];
$byJntu = [];
$sectionGroups = [];
if (is_file($secFile)) {
    $parsed = json_decode((string) @file_get_contents($secFile), true);
    if (is_array($parsed)) {
        $byEmail = is_array($parsed['by_email'] ?? null) ? $parsed['by_email'] : [];
        $byJntu = is_array($parsed['by_jntu'] ?? null) ? $parsed['by_jntu'] : [];
        $sectionGroups = is_array($parsed['section_groups'] ?? null) ? $parsed['section_groups'] : [];
    }
}

try {
    $db = sc_db();

    // Paid registrations across ALL STEPCONE 2027 events keyed by lowercase email
    $eventsByEmail = []; // email => [normEvKey => displayEvName]
    $entriesByEmail = []; // email => total paid rows
    $stEv = $db->query("SELECT LOWER(TRIM(email)) AS em, TRIM(Eventname) AS ev
                        FROM events
                        WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success'
                          AND email IS NOT NULL AND email <> ''");
    while ($er = $stEv->fetch(PDO::FETCH_ASSOC)) {
        $em = (string) ($er['em'] ?? '');
        $ev = (string) ($er['ev'] ?? '');
        if ($em === '' || $ev === '') continue;
        $ek = strtolower(preg_replace('/\s+/', ' ', $ev));
        if (!isset($eventsByEmail[$em])) $eventsByEmail[$em] = [];
        $eventsByEmail[$em][$ek] = $ev;
        $entriesByEmail[$em] = ($entriesByEmail[$em] ?? 0) + 1;
    }

    $students = [];
    $secBuckets = [];  // "year:section" => stats
    $yearBuckets = []; // "year" => stats
    $totals = [
        'total' => 0,
        'registered' => 0,
        'two_plus' => 0,
        'one_event' => 0,
        'zero_events' => 0,
        'total_entries' => 0,
    ];

    $stGm = $db->query('SELECT * FROM gmrit');
    while ($s = $stGm->fetch(PDO::FETCH_ASSOC)) {
        $branch = sc_cse_norm_branch((string) ($s['branch'] ?? ''));
        if ($branch !== 'CSE') continue;

        $email = trim((string) ($s['email'] ?? ''));
        $emLower = strtolower($email);
        $jntuRaw = (($s['jntu'] ?? '') !== '' && $s['jntu'] !== null)
            ? (string) $s['jntu']
            : (string) ($s['jntuno'] ?? '');
        $jntuUpper = strtoupper(trim($jntuRaw));
        $emPrefix = $emLower !== '' && str_contains($emLower, '@') ? strtoupper(explode('@', $emLower)[0]) : '';

        $year = sc_cse_norm_year((string) ($s['term'] ?? ''));
        $sec = sc_cse_norm_section((string) ($s['section'] ?? ''));

        $lookup = $byEmail[$emLower]
            ?? ($jntuUpper !== '' ? ($byJntu[$jntuUpper] ?? null) : null)
            ?? ($emPrefix !== '' ? ($byJntu[$emPrefix] ?? null) : null);

        if ($sec === '' && is_array($lookup) && !empty($lookup['s'])) {
            $sec = strtoupper(trim((string) $lookup['s']));
        }
        if ($year === '' && is_array($lookup) && !empty($lookup['y'])) {
            $year = trim((string) $lookup['y']);
        }
        if ($year === '') $year = 'Other';
        if ($sec === '') $sec = 'Unassigned';

        $evList = isset($eventsByEmail[$emLower]) ? array_values($eventsByEmail[$emLower]) : [];
        sort($evList, SORT_NATURAL | SORT_FLAG_CASE);
        $evCount = count($evList);
        $entries = (int) ($entriesByEmail[$emLower] ?? $evCount);

        $totals['total']++;
        $totals['total_entries'] += $entries;
        if ($evCount >= 2) {
            $totals['registered']++;
            $totals['two_plus']++;
        } elseif ($evCount === 1) {
            $totals['registered']++;
            $totals['one_event']++;
        } else {
            $totals['zero_events']++;
        }

        $secKey = "{$year}:{$sec}";
        if (!isset($secBuckets[$secKey])) {
            $secBuckets[$secKey] = [
                'key' => $secKey,
                'year' => $year,
                'section' => $sec,
                'group_email' => (string) ($sectionGroups[$secKey] ?? ''),
                'total' => 0,
                'registered' => 0,
                'two_plus' => 0,
                'one_event' => 0,
                'zero_events' => 0,
                'total_entries' => 0,
            ];
        }
        $secBuckets[$secKey]['total']++;
        $secBuckets[$secKey]['total_entries'] += $entries;
        if ($evCount >= 2) {
            $secBuckets[$secKey]['registered']++;
            $secBuckets[$secKey]['two_plus']++;
        } elseif ($evCount === 1) {
            $secBuckets[$secKey]['registered']++;
            $secBuckets[$secKey]['one_event']++;
        } else {
            $secBuckets[$secKey]['zero_events']++;
        }

        if (!isset($yearBuckets[$year])) {
            $yearBuckets[$year] = [
                'year' => $year,
                'total' => 0,
                'registered' => 0,
                'two_plus' => 0,
                'one_event' => 0,
                'zero_events' => 0,
                'total_entries' => 0,
            ];
        }
        $yearBuckets[$year]['total']++;
        $yearBuckets[$year]['total_entries'] += $entries;
        if ($evCount >= 2) {
            $yearBuckets[$year]['registered']++;
            $yearBuckets[$year]['two_plus']++;
        } elseif ($evCount === 1) {
            $yearBuckets[$year]['registered']++;
            $yearBuckets[$year]['one_event']++;
        } else {
            $yearBuckets[$year]['zero_events']++;
        }

        $students[] = [
            'name' => (string) ($s['username'] ?? ''),
            'jntu' => $jntuUpper !== '' ? $jntuUpper : $emPrefix,
            'year' => $year,
            'section' => $sec,
            'gender' => (string) ($s['gender'] ?? ''),
            'mobile' => (string) ($s['mobile'] ?? ''),
            'email' => $email,
            'event_count' => $evCount,
            'events' => $evList,
        ];
    }

    $addPcts = static function (array $b): array {
        $t = max(1, (int) $b['total']);
        $b['pct_registered'] = round(((int) $b['registered'] * 100) / $t, 1);
        $b['pct_two_plus'] = round(((int) $b['two_plus'] * 100) / $t, 1);
        return $b;
    };

    $totals = $addPcts($totals);
    $sections = array_map($addPcts, array_values($secBuckets));
    usort($sections, static function ($a, $b) {
        $ya = is_numeric($a['year']) ? (int) $a['year'] : 99;
        $yb = is_numeric($b['year']) ? (int) $b['year'] : 99;
        if ($ya !== $yb) return $ya <=> $yb;
        $ua = $a['section'] === 'Unassigned' ? 'ZZZ' : $a['section'];
        $ub = $b['section'] === 'Unassigned' ? 'ZZZ' : $b['section'];
        return strcmp($ua, $ub);
    });

    $yearSummary = array_map($addPcts, array_values($yearBuckets));
    usort($yearSummary, static function ($a, $b) {
        $ya = is_numeric($a['year']) ? (int) $a['year'] : 99;
        $yb = is_numeric($b['year']) ? (int) $b['year'] : 99;
        return $ya <=> $yb;
    });

    usort($students, static function ($a, $b) {
        $ya = is_numeric($a['year']) ? (int) $a['year'] : 99;
        $yb = is_numeric($b['year']) ? (int) $b['year'] : 99;
        if ($ya !== $yb) return $ya <=> $yb;
        $sa = $a['section'] === 'Unassigned' ? 'ZZZ' : $a['section'];
        $sb = $b['section'] === 'Unassigned' ? 'ZZZ' : $b['section'];
        if ($sa !== $sb) return strcmp($sa, $sb);
        if ($a['event_count'] !== $b['event_count']) return $a['event_count'] <=> $b['event_count'];
        return strcasecmp($a['jntu'], $b['jntu']);
    });

    Response::success('ok', [
        'branch' => 'CSE',
        'totals' => $totals,
        'year_summary' => $yearSummary,
        'sections' => $sections,
        'students' => $students,
    ]);
} catch (Throwable $e) {
    error_log('[coord cse sections] ' . $e->getMessage());
    Response::error('Could not load CSE section analytics.');
}
