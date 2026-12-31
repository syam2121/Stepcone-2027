<?php
// Admin-only: Send live department / event-wise registration count email (TODAY's count + TOTAL till date)
// with Excel-compatible CSV attachments (dept-wise and/or event-wise) to Faculty/Student SPOCs or Event Coordinators.
// - recipient_group: 'all' | 'faculty' | 'student' | 'portal' | 'convenors' | 'official' | 'custom'
//                    | 'coordinators_all' | 'coordinators_faculty' | 'coordinators_student'
// - custom_emails: optional comma/newline-separated extra emails
// - dept: 'ALL' | 'CSE/IT/AI&ML/AI&DS' | 'CIVIL' | 'MECH' | 'ECE' | 'EEE' | 'CENTRAL'
// - event_name: optional single-event filter
// - report_date: YYYY-MM-DD (defaults to today in Asia/Kolkata)
// - attach_mode: 'dept' | 'event' | 'both' | 'none'
// - preview: true returns recipients, today/total counts & attachment list without sending
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/coordinators.php';
require_once __DIR__ . '/utils/features.php';
require_once __DIR__ . '/utils/passwords.php';
date_default_timezone_set('Asia/Kolkata');

$isSpocMode = defined('SC_COORD_MAIL_DEPT');
$spocUser = $isSpocMode ? (string) SC_COORD_MAIL_USER : '';
$spocSubDept = $isSpocMode ? (string) (defined('SC_COORD_MAIL_SUB_DEPT') ? SC_COORD_MAIL_SUB_DEPT : '') : '';
$spocAllowedKeys = [];
if ($isSpocMode && defined('SC_COORD_MAIL_ALLOWED_EVENTS') && is_array(SC_COORD_MAIL_ALLOWED_EVENTS)) {
    foreach (SC_COORD_MAIL_ALLOWED_EVENTS as $ae) {
        $ek = strtolower(preg_replace('/\s+/', ' ', trim((string) $ae)));
        if ($ek !== '') $spocAllowedKeys[$ek] = true;
    }
}

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token, X-Coord-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
if (!$isSpocMode) {
    require __DIR__ . '/admin_guard.php';
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit();
}

$in = json_decode(file_get_contents('php://input'), true) ?: [];
$targetDept = $isSpocMode ? (string) SC_COORD_MAIL_DEPT : trim((string) ($in['dept'] ?? 'ALL'));
$branchFilterRaw = trim((string) ($in['branch_filter'] ?? 'ALL'));
$branchFilter = ($branchFilterRaw === '' || strtoupper($branchFilterRaw) === 'ALL') ? 'ALL' : strtoupper($branchFilterRaw);
if ($branchFilter === 'AIML') $branchFilter = 'AI&ML';
if ($branchFilter === 'AIDS') $branchFilter = 'AI&DS';
if ($branchFilter === 'IT&CYBER' || $branchFilter === 'IT + CYBER' || $branchFilter === 'IT / CYBER') $branchFilter = 'IT & CYBER';
$eventFilter = trim((string) ($in['event_name'] ?? ''));
if ($isSpocMode && $eventFilter !== '') {
    $efKey = strtolower(preg_replace('/\s+/', ' ', $eventFilter));
    if (empty($spocAllowedKeys[$efKey])) {
        http_response_code(403);
        echo json_encode(["status" => "error", "message" => "You can only email coordinators for events in your department."]);
        exit();
    }
}
$recipientGroup = strtolower(trim((string) ($in['recipient_group'] ?? ($isSpocMode ? 'coordinators_student' : 'all'))));
$allowedGroups = $isSpocMode
    ? ['coordinators_all', 'coordinators_faculty', 'coordinators_student']
    : ['all', 'faculty', 'student', 'portal', 'convenors', 'official', 'custom', 'coordinators_all', 'coordinators_faculty', 'coordinators_student'];
if (!in_array($recipientGroup, $allowedGroups, true)) $recipientGroup = $isSpocMode ? 'coordinators_student' : 'all';
$isCoordGroup = str_starts_with($recipientGroup, 'coordinators_');
$customEmailsRaw = $isSpocMode ? '' : (string) ($in['custom_emails'] ?? '');
$customEmails = [];
if (trim($customEmailsRaw) !== '') {
    foreach (preg_split('/[\s,;]+/', $customEmailsRaw) as $tok) {
        $tok = trim($tok);
        if ($tok !== '' && filter_var($tok, FILTER_VALIDATE_EMAIL)) {
            $customEmails[strtolower($tok)] = $tok;
        }
    }
}
$customEmails = array_values($customEmails);
$customNote = trim((string) ($in['custom_note'] ?? ''));
$attachMode = strtolower(trim((string) ($in['attach_mode'] ?? 'dept')));
if (!in_array($attachMode, ['none', 'dept', 'event', 'both'], true)) $attachMode = 'dept';
$reportDate = trim((string) ($in['report_date'] ?? ''));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $reportDate)) $reportDate = date('Y-m-d');
$preview = !empty($in['preview']);
$singleEmail = trim((string) ($in['single_email'] ?? ''));
$singleName = trim((string) ($in['single_name'] ?? 'SPOC'));
$singleDept = trim((string) ($in['single_dept'] ?? ''));
$singleEvents = [];
if (!empty($in['single_events']) && is_array($in['single_events'])) {
    foreach ($in['single_events'] as $se) {
        $se = trim((string) $se);
        if ($se !== '') $singleEvents[] = $se;
    }
}
$groupMode = !empty($in['group_mode']);
$groupEmails = [];
if (!empty($in['group_emails']) && is_array($in['group_emails'])) {
    $gSeen = [];
    foreach ($in['group_emails'] as $ge) {
        $gEm = is_array($ge) ? trim((string) ($ge['email'] ?? '')) : trim((string) $ge);
        $gNm = is_array($ge) ? trim((string) ($ge['name'] ?? '')) : '';
        if ($gEm === '' || !filter_var($gEm, FILTER_VALIDATE_EMAIL)) continue;
        $gk = strtolower($gEm);
        if (isset($gSeen[$gk])) continue;
        $gSeen[$gk] = true;
        $groupEmails[] = ['email' => $gEm, 'name' => $gNm];
    }
}
$normTarget = $isSpocMode
    ? sc_coord_norm_dept((string) SC_COORD_MAIL_DEPT)
    : (($targetDept === '' || strtoupper($targetDept) === 'ALL') ? 'ALL' : sc_coord_norm_dept($targetDept));

/** Loads active aboutTeam.json (live admin override first, then bundled/public). */
function sc_load_about_team_json(): array
{
    $files = [
        __DIR__ . '/admin_api/content/aboutTeam.json',
        dirname(__DIR__) . '/Assets/aboutTeam.json',
        dirname(__DIR__) . '/frontend/out/Assets/aboutTeam.json',
        dirname(__DIR__) . '/frontend/public/Assets/aboutTeam.json',
    ];
    foreach ($files as $f) {
        if (!is_file($f)) continue;
        $data = json_decode((string) file_get_contents($f), true);
        if (is_array($data)) return $data;
    }
    return [];
}

/** Builds a UTF-8 BOM CSV string (opens directly in Microsoft Excel with zero warnings). */
function sc_build_csv(array $headers, array $rows): string
{
    $fp = fopen('php://temp', 'r+');
    fwrite($fp, "\xEF\xBB\xBF");
    fputcsv($fp, $headers);
    foreach ($rows as $row) {
        fputcsv($fp, $row);
    }
    rewind($fp);
    $csv = (string) stream_get_contents($fp);
    fclose($fp);
    return $csv;
}

function sc_safe_filename(string $s): string
{
    $s = trim((string) preg_replace('/[^A-Za-z0-9]+/', '_', $s), '_');
    return substr($s !== '' ? $s : 'Report', 0, 50);
}

/** Extracts last 10 digits of an Indian mobile number from free text. */
function sc_extract_phone10(string $s): string
{
    if (preg_match('/(?:^|\D)([6-9]\d{9})(?:\D|$)/', $s, $m)) {
        return $m[1];
    }
    $digits = preg_replace('/\D+/', '', $s);
    if (strlen($digits) >= 10) {
        $tail = substr($digits, -10);
        if ($tail[0] >= '6') return $tail;
    }
    return '';
}

/** Normalizes a person's name for fuzzy email matching (ignores titles like Dr./Mr./Ms. and punctuation). */
function sc_norm_person_name(string $s): string
{
    $s = strtolower(trim($s));
    $s = preg_replace('/\b(dr|mr|mrs|ms|prof|smt|sri)\.?\s+/i', '', $s);
    $s = preg_replace('/[^a-z]+/', '', $s);
    return $s;
}

/** Resolves a coordinator's branch (CSE, IT, CYBER, AI&ML, AI&DS, CIVIL, MECH, ECE, EEE, BSH) from explicit tag, JNTU roll email, details, or dept. */
function sc_coord_resolve_branch(string $explicit, string $details, string $email, string $deptKey): string
{
    $normTag = static function (string $raw): string {
        $u = strtoupper(trim($raw));
        if ($u === '') return '';
        $c = preg_replace('/[^A-Z]/', '', $u);
        if (str_contains($c, 'AIML') || str_contains($c, 'MACHINELEARNING') || $c === 'ML') return 'AI&ML';
        if (str_contains($c, 'BSCDS') || $c === 'BSDS' || (str_contains($c, 'BSC') && str_contains($c, 'DATA'))) return 'B.Sc DS';
        if (str_contains($c, 'AIDS') || str_contains($c, 'DATASCIENCE')) return 'AI&DS';
        if (str_contains($c, 'CYBER')) return 'CYBER';
        if ($c === 'IT' || preg_match('/\bIT\b/', $u) || str_contains($c, 'INFORMATIONTECH')) return 'IT';
        if (str_contains($c, 'CSE') && !str_contains($c, 'AIML') && !str_contains($c, 'AIDS') && !str_contains($c, 'IT')) return 'CSE';
        if (str_contains($c, 'CIVIL') || preg_match('/\bCE\b/', $u)) return 'CIVIL';
        if (str_contains($c, 'MECH') || preg_match('/\bME\b/', $u)) return 'MECH';
        if (str_contains($c, 'ECE') || str_contains($c, 'ELECTRONICS')) return 'ECE';
        if (str_contains($c, 'EEE') || str_contains($c, 'ELECTRICAL')) return 'EEE';
        if (str_contains($c, 'BSH')) return 'BSH';
        return '';
    };
    $b = $normTag($explicit);
    if ($b !== '') return $b;
    // Student JNTU roll number embedded in email (e.g. 24341a0502@gmrit.edu.in)
    if (preg_match('/^\d{2}34[15]a([0-9a-z]{2})[0-9a-z]{2}@/i', trim($email), $m)) {
        $map = [
            '01' => 'CIVIL', '02' => 'EEE', '03' => 'MECH', '04' => 'ECE',
            '05' => 'CSE', '12' => 'IT', '42' => 'AI&ML', '45' => 'AI&DS', '46' => 'CYBER',
        ];
        $code = strtoupper($m[1]);
        if (isset($map[$code])) return $map[$code];
    }
    $b = $normTag($details);
    if ($b !== '') return $b;
    if (in_array($deptKey, ['CIVIL', 'MECH', 'ECE', 'EEE'], true)) return $deptKey;
    return '';
}

function sc_coord_branch_matches(string $branch, string $filter): bool
{
    if ($filter === '' || $filter === 'ALL') return true;
    $b = strtoupper(trim($branch));
    $f = strtoupper(trim($filter));
    if ($f === 'IT & CYBER') return ($b === 'IT' || $b === 'CYBER');
    if ($f === 'B.SC DS' || $f === 'BSC DS') return ($b === 'B.SC DS' || $b === 'BSC DS');
    return $b === $f;
}

try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    sc_coord_ensure_table($db);
    sc_attendance_ensure_cols($db);

    // Detect optional timestamp column on events table
    $evCols = array_column($db->query("SHOW COLUMNS FROM events")->fetchAll(PDO::FETCH_ASSOC), 'Field');
    $timeCol = '';
    foreach (['live_timestamp', 'created_at', 'created'] as $tc) {
        if (in_array($tc, $evCols, true)) {
            $timeCol = $tc;
            break;
        }
    }
    $hasCategory = in_array('category', $evCols, true);

    // 1. Load events catalog (live admin override first)
    [, $evData] = sc_coord_load_events();
    $eventsByDept = [];
    $eventMetaByKey = [];
    $eventCoords = [];
    foreach (($evData['events'] ?? []) as $cat) {
        $catType = (string) ($cat['eventType'] ?? '');
        foreach (($cat['departments'] ?? []) as $d) {
            $deptKey = sc_coord_norm_dept((string) ($d['dept'] ?? $catType));
            foreach (($d['events'] ?? []) as $ev) {
                $name = trim((string) ($ev['name'] ?? ''));
                if ($name === '') continue;
                if ($eventFilter !== '' && strcasecmp($name, $eventFilter) !== 0) continue;
                $meta = [
                    'name' => $name,
                    'dept' => $deptKey,
                    'category' => strtoupper($catType),
                    'fee' => (string) ($ev['registrationFee'] ?? '0'),
                    'target' => (int) ($ev['teamTarget'] ?? 0),
                ];
                $eventsByDept[$deptKey][] = $meta;
                $eventMetaByKey[strtolower(preg_replace('/\s+/', ' ', $name))] = $meta;
                $eventCoords[] = [
                    'name' => $name,
                    'dept' => $deptKey,
                    'faculty' => is_array($ev['facultyCoordinators'] ?? null) ? $ev['facultyCoordinators'] : [],
                    'student' => is_array($ev['studentCoordinators'] ?? null) ? $ev['studentCoordinators'] : [],
                ];
            }
        }
    }

    // 2. Load live confirmed registration rows (with student details for attachments + today/total split)
    $timeExpr = $timeCol !== '' ? "e.`$timeCol` AS live_ts" : "NULL AS live_ts";
    $catExpr = $hasCategory ? "COALESCE(e.category, '') AS game_category" : "'' AS game_category";
    $sql = "
        SELECT e.id, e.Eventname, $catExpr, e.Teamname, e.teamId, e.Teamsize, e.name, e.email,
               e.Affiliated, e.amount, e.TransId, COALESCE(e.attended, 0) AS attended, $timeExpr,
               CASE WHEN e.Affiliated = '0'
                    THEN COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '')
                    ELSE COALESCE(NULLIF(TRIM(e.mobile), ''), NULLIF(TRIM(g.mobile), ''), NULLIF(TRIM(n.mobile), ''), '')
               END AS mobile,
               CASE WHEN e.Affiliated = '0'
                    THEN COALESCE(NULLIF(TRIM(n.branch), ''), NULLIF(TRIM(g.branch), ''), '')
                    ELSE COALESCE(NULLIF(TRIM(g.branch), ''), NULLIF(TRIM(n.branch), ''), '')
               END AS branch,
               CASE WHEN e.Affiliated = '0'
                    THEN COALESCE(NULLIF(TRIM(n.term), ''), NULLIF(TRIM(g.term), ''), '')
                    ELSE COALESCE(NULLIF(TRIM(g.term), ''), NULLIF(TRIM(n.term), ''), '')
               END AS term,
               CASE WHEN e.Affiliated = '0'
                    THEN COALESCE(NULLIF(TRIM(n.clg_name), ''), 'External')
                    ELSE 'GMRIT'
               END AS college
        FROM events e
        LEFT JOIN gmrit g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email))
        LEFT JOIN non_gmrit n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
        WHERE LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1')
        ORDER BY e.Eventname, e.teamId, e.id
    ";
    $allPaidRows = $db->query($sql)->fetchAll(PDO::FETCH_ASSOC);

    $counts = [];
    $rowsByEvent = [];
    foreach ($allPaidRows as $r) {
        $en = trim((string) ($r['Eventname'] ?? ''));
        if ($en === '') continue;
        $k = strtolower(preg_replace('/\s+/', ' ', $en));
        if (!isset($counts[$k])) {
            $counts[$k] = [
                'teams' => [], 'today_teams' => [],
                'participants' => 0, 'today_participants' => 0,
                'internal' => 0, 'external' => 0,
            ];
        }
        $tid = trim((string) ($r['teamId'] ?? ''));
        $tKey = ($tid !== '' && $tid !== '0') ? "t:$tid" : "r:{$r['id']}";
        $counts[$k]['teams'][$tKey] = true;
        $counts[$k]['participants']++;
        if ((string) ($r['Affiliated'] ?? '1') === '1') $counts[$k]['internal']++;
        else $counts[$k]['external']++;

        $ts = trim((string) ($r['live_ts'] ?? ''));
        $isToday = ($ts !== '' && substr($ts, 0, 10) === $reportDate);
        if ($isToday) {
            $counts[$k]['today_teams'][$tKey] = true;
            $counts[$k]['today_participants']++;
        }
        $rowsByEvent[$k][] = $r;
    }

    // 3. Collect recipients according to recipient_group
    $recipientsByDept = [];
    $seenByDept = [];
    $missingEmail = 0;
    $skippedRecipients = [];
    $coordBuckets = []; // emailLower => ['name','email','role','dept','events'=>[],'eventKeys'=>[]]

    $addRecipient = function (string $deptRaw, string $name, string $emailRaw, string $roleLabel, string $subDept = '') use (
        $normTarget, $branchFilter, &$recipientsByDept, &$seenByDept, &$missingEmail
    ): void {
        $dKey = sc_coord_norm_dept($deptRaw);
        if ($dKey === '') return;
        if ($normTarget !== 'ALL' && $dKey !== $normTarget) return;
        $em = trim($emailRaw);
        if ($em === '' || !filter_var($em, FILTER_VALIDATE_EMAIL)) {
            $missingEmail++;
            return;
        }
        $recBranch = sc_coord_resolve_branch($subDept !== '' ? $subDept : $deptRaw, '', $em, $dKey);
        if ($branchFilter !== 'ALL' && !sc_coord_branch_matches($recBranch, $branchFilter)) {
            return;
        }
        $emKey = strtolower($em);
        if (!empty($seenByDept[$dKey][$emKey])) return;
        $seenByDept[$dKey][$emKey] = true;
        $recipientsByDept[$dKey][] = [
            'name' => $name,
            'email' => $em,
            'role' => $roleLabel,
            'sub_dept' => $subDept,
            'branch' => $recBranch,
        ];
    };

    if ($isCoordGroup) {
        // Build server-side email lookup maps:
        // 1. explicit email in events.json (checked per person below)
        // 2. private admin_api/state/coordinator_emails.json (never publicly exposed)
        // 3. gmrit DB mobile match
        // 4. coordinators DB mobile match
        // 5. aboutTeam.json name match
        $phoneToEmail = [];
        $nameToEmail = [];
        $privFile = __DIR__ . '/admin_api/state/coordinator_emails.json';
        if (is_file($privFile)) {
            $priv = json_decode((string) @file_get_contents($privFile), true);
            if (is_array($priv)) {
                foreach (($priv['by_phone'] ?? []) as $phKey => $emVal) {
                    $em = trim((string) $emVal);
                    $ph = sc_extract_phone10((string) $phKey);
                    if ($ph !== '' && filter_var($em, FILTER_VALIDATE_EMAIL)) {
                        $phoneToEmail[$ph] = $em;
                    }
                }
                foreach (($priv['by_name'] ?? []) as $nmKey => $emVal) {
                    $em = trim((string) $emVal);
                    $nk = sc_norm_person_name((string) $nmKey);
                    if ($nk !== '' && filter_var($em, FILTER_VALIDATE_EMAIL)) {
                        $nameToEmail[$nk] = $em;
                    }
                }
            }
        }
        try {
            $gq = $db->query("SELECT email, mobile FROM gmrit WHERE email IS NOT NULL AND email <> '' AND mobile IS NOT NULL AND mobile <> ''");
            while ($gr = $gq->fetch(PDO::FETCH_ASSOC)) {
                $em = trim((string) ($gr['email'] ?? ''));
                if (!filter_var($em, FILTER_VALIDATE_EMAIL)) continue;
                $ph = sc_extract_phone10((string) ($gr['mobile'] ?? ''));
                if ($ph !== '' && !isset($phoneToEmail[$ph])) $phoneToEmail[$ph] = $em;
            }
        } catch (Throwable $ge) { /* ignore optional lookup failure */ }

        try {
            $cq = $db->query("SELECT email, mobile FROM coordinators WHERE email IS NOT NULL AND email <> '' AND mobile IS NOT NULL AND mobile <> ''");
            while ($cr = $cq->fetch(PDO::FETCH_ASSOC)) {
                $em = trim((string) ($cr['email'] ?? ''));
                if (!filter_var($em, FILTER_VALIDATE_EMAIL)) continue;
                $ph = sc_extract_phone10((string) ($cr['mobile'] ?? ''));
                if ($ph !== '' && !isset($phoneToEmail[$ph])) $phoneToEmail[$ph] = $em;
            }
        } catch (Throwable $ce) { /* ignore optional lookup failure */ }

        $team = sc_load_about_team_json();
        foreach (['facultyConvenors', 'facultyCoordinators', 'facultyRepresentatives', 'studentRepresentatives', 'centralSpocs', 'studentCouncil'] as $grpKey) {
            foreach (($team[$grpKey] ?? []) as $member) {
                if (!is_array($member)) continue;
                $em = trim((string) ($member['mail'] ?? $member['email'] ?? ''));
                if (!filter_var($em, FILTER_VALIDATE_EMAIL)) continue;
                $nk = sc_norm_person_name((string) ($member['name'] ?? ''));
                if ($nk !== '' && !isset($nameToEmail[$nk])) $nameToEmail[$nk] = $em;
            }
        }

        // Also merge ALL extra coordinators from backend-only coordinator_mailing_extra.json (full PDF lists —
        // keeps public website event cards clean with 2 POCs while emailing EVERY coordinator of each event!)
        $extraFile = __DIR__ . '/admin_api/state/coordinator_mailing_extra.json';
        $extraByEvent = [];
        if (is_file($extraFile)) {
            $rawExtra = json_decode((string) @file_get_contents($extraFile), true);
            if (is_array($rawExtra)) {
                foreach ($rawExtra as $evTitle => $entries) {
                    if (!is_array($entries)) continue;
                    $ek = strtolower(preg_replace('/\s+/', ' ', trim((string) $evTitle)));
                    $extraByEvent[$ek] = $entries;
                }
            }
        }

        $wantFac = ($recipientGroup === 'coordinators_all' || $recipientGroup === 'coordinators_faculty');
        $wantStu = ($recipientGroup === 'coordinators_all' || $recipientGroup === 'coordinators_student');
        $skippedSeen = [];

        foreach ($eventCoords as $ec) {
            $dKey = $ec['dept'];
            if ($normTarget !== 'ALL' && $dKey !== $normTarget) continue;
            $evName = $ec['name'];
            $evKey = strtolower(preg_replace('/\s+/', ' ', $evName));

            $facList = $ec['faculty'];
            $stuList = $ec['student'];
            if (!empty($extraByEvent[$evKey])) {
                foreach ($extraByEvent[$evKey] as $ex) {
                    if (!is_array($ex)) continue;
                    $exEntry = [
                        'name' => (string) ($ex['name'] ?? ''),
                        'email' => (string) ($ex['email'] ?? ''),
                        'phone' => (string) ($ex['phone'] ?? ''),
                        'branch' => (string) ($ex['branch'] ?? ''),
                        'details' => trim((string) ($ex['branch'] ?? '') . ' ' . (string) ($ex['phone'] ?? '')),
                    ];
                    if (stripos((string) ($ex['role'] ?? ''), 'faculty') !== false) {
                        $facList[] = $exEntry;
                    } else {
                        $stuList[] = $exEntry;
                    }
                }
            }

            $groups = [];
            if ($wantFac) $groups[] = ['role' => 'Faculty Coordinator', 'list' => $facList];
            if ($wantStu) $groups[] = ['role' => 'Student Coordinator', 'list' => $stuList];

            foreach ($groups as $grp) {
                foreach ($grp['list'] as $person) {
                    if (!is_array($person)) continue;
                    $pName = trim((string) ($person['name'] ?? ''));
                    if ($pName === '') continue;
                    $details = (string) ($person['details'] ?? '');
                    $ph = sc_extract_phone10($details . ' ' . (string) ($person['mobile'] ?? '') . ' ' . (string) ($person['phone'] ?? ''));

                    $em = trim((string) ($person['email'] ?? $person['mail'] ?? ''));
                    $source = 'events.json';
                    if ($em === '' || !filter_var($em, FILTER_VALIDATE_EMAIL)) {
                        if ($ph !== '' && isset($phoneToEmail[$ph])) {
                            $cand = $phoneToEmail[$ph];
                            if ($grp['role'] !== 'Faculty Coordinator' || !preg_match('/^\d{2}(34|gr)/i', $cand)) {
                                $em = $cand;
                                $source = 'mobile lookup';
                            }
                        }
                        if ($em === '') {
                            $nk = sc_norm_person_name($pName);
                            if ($nk !== '' && isset($nameToEmail[$nk])) {
                                $cand = $nameToEmail[$nk];
                                if ($grp['role'] !== 'Faculty Coordinator' || !preg_match('/^\d{2}(34|gr)/i', $cand)) {
                                    $em = $cand;
                                    $source = 'team directory';
                                }
                            }
                        }
                    }

                    $pBranch = sc_coord_resolve_branch((string) ($person['branch'] ?? ''), $details, $em, $dKey);
                    if ($branchFilter !== 'ALL' && !sc_coord_branch_matches($pBranch, $branchFilter)) {
                        continue;
                    }

                    if ($em === '') {
                        $missingEmail++;
                        $skKey = strtolower($pName) . '|' . strtolower($evName);
                        if (!isset($skippedSeen[$skKey])) {
                            $skippedSeen[$skKey] = true;
                            $skippedRecipients[] = [
                                'name' => $pName,
                                'role' => $grp['role'],
                                'event' => $evName,
                                'dept' => $dKey,
                                'branch' => $pBranch,
                                'phone' => $ph,
                            ];
                        }
                        continue;
                    }

                    $emKey = strtolower($em);
                    if (!isset($coordBuckets[$emKey])) {
                        $coordBuckets[$emKey] = [
                            'name' => $pName,
                            'email' => $em,
                            'role' => $grp['role'],
                            'dept' => $dKey,
                            'branch' => $pBranch,
                            'source' => $source,
                            'events' => [],
                            'eventKeys' => [],
                        ];
                    } elseif ($coordBuckets[$emKey]['branch'] === '' && $pBranch !== '') {
                        $coordBuckets[$emKey]['branch'] = $pBranch;
                    }
                    if (!isset($coordBuckets[$emKey]['eventKeys'][$evKey])) {
                        $coordBuckets[$emKey]['eventKeys'][$evKey] = true;
                        $coordBuckets[$emKey]['events'][] = $evName;
                    }
                }
            }
        }

        // Keep any custom extra emails in coordinator mode too (gets filtered dept/event summary)
        if ($customEmails) {
            $scopeKey = $normTarget === 'ALL' ? 'ALL' : $normTarget;
            foreach ($customEmails as $em) {
                $emKey = strtolower($em);
                if (!empty($coordBuckets[$emKey])) continue;
                $seenByDept[$scopeKey][$emKey] = true;
                $recipientsByDept[$scopeKey][] = [
                    'name' => $em,
                    'email' => $em,
                    'role' => 'Custom Recipient',
                    'sub_dept' => $scopeKey,
                ];
            }
        }
    }

    if ($recipientGroup === 'faculty' || $recipientGroup === 'student' || $recipientGroup === 'all') {
        $team = sc_load_about_team_json();
        if ($recipientGroup === 'faculty' || $recipientGroup === 'all') {
            foreach (($team['facultyRepresentatives'] ?? []) as $fr) {
                $addRecipient((string) ($fr['dept'] ?? ''), (string) ($fr['name'] ?? 'Faculty SPOC'), (string) ($fr['mail'] ?? ''), 'Faculty SPOC', (string) ($fr['dept'] ?? ''));
            }
        }
        if ($recipientGroup === 'student' || $recipientGroup === 'all') {
            foreach (($team['studentRepresentatives'] ?? []) as $sr) {
                $addRecipient((string) ($sr['dept'] ?? ''), (string) ($sr['name'] ?? 'Student SPOC'), (string) ($sr['mail'] ?? ''), (string) ($sr['designation'] ?? 'Student SPOC'), (string) ($sr['dept'] ?? ''));
            }
        }
    }

    if ($recipientGroup === 'portal') {
        $spocs = $db->query(
            "SELECT id, name, username, email, dept, sub_dept
             FROM coordinators
             WHERE (status = 'approved' OR status IS NULL OR status = '')
             ORDER BY dept, sub_dept, name"
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($spocs as $s) {
            $addRecipient((string) ($s['dept'] ?? ''), (string) $s['name'], (string) ($s['email'] ?? ''), 'SPOC Portal Login', (string) ($s['sub_dept'] ?? ''));
        }
    }

    if ($recipientGroup === 'convenors') {
        $team = sc_load_about_team_json();
        $scopeKey = $normTarget === 'ALL' ? 'ALL' : $normTarget;
        foreach (($team['facultyConvenors'] ?? []) as $fc) {
            $em = trim((string) ($fc['mail'] ?? ''));
            if ($em === '' || !filter_var($em, FILTER_VALIDATE_EMAIL)) continue;
            $emKey = strtolower($em);
            if (!empty($seenByDept[$scopeKey][$emKey])) continue;
            $seenByDept[$scopeKey][$emKey] = true;
            $recipientsByDept[$scopeKey][] = [
                'name' => (string) ($fc['name'] ?? 'Faculty Convenor'),
                'email' => $em,
                'role' => (string) ($fc['designation'] ?? 'Faculty Convenor'),
                'sub_dept' => $scopeKey,
            ];
        }
    }

    if ($recipientGroup === 'official') {
        $scopeKey = $normTarget === 'ALL' ? 'ALL' : $normTarget;
        $em = 'stepcone@gmrit.edu.in';
        $seenByDept[$scopeKey][strtolower($em)] = true;
        $recipientsByDept[$scopeKey][] = [
            'name' => 'STEPCONE 2027 Official',
            'email' => $em,
            'role' => 'Official Mail',
            'sub_dept' => $scopeKey,
        ];
    }

    if (!$isCoordGroup && $customEmails) {
        $scopeKey = $normTarget === 'ALL' ? 'ALL' : $normTarget;
        foreach ($customEmails as $em) {
            $emKey = strtolower($em);
            if (!empty($seenByDept[$scopeKey][$emKey])) continue;
            $seenByDept[$scopeKey][$emKey] = true;
            $recipientsByDept[$scopeKey][] = [
                'name' => $em,
                'email' => $em,
                'role' => 'Custom Recipient',
                'sub_dept' => $scopeKey,
            ];
        }
    }

    $niceDate = date('d M Y', strtotime($reportDate));
    $hasTimeCol = ($timeCol !== '');

    // Helper: build clean, mobile-first, theme-neutral HTML + plain-text + CSV attachments
    // SPOC Portal link is included ONLY when sending to SPOCs (never to event coordinators, convenors, or custom recipients).
    $isSpocAudience = !$isSpocMode && !$isCoordGroup && in_array($recipientGroup, ['portal', 'faculty', 'student', 'all'], true);
    $buildReport = function (string $dKey, array $onlyEvents = [], string $customHeading = '', ?bool $includeSpocLink = null) use ($eventsByDept, $eventMetaByKey, $counts, $rowsByEvent, $reportDate, $niceDate, $hasTimeCol, $attachMode, $customNote, $isSpocMode, $spocSubDept, $normTarget, $isSpocAudience): array {
        $showSpocPortal = ($includeSpocLink !== null) ? $includeSpocLink : ($isSpocAudience && count($onlyEvents) === 0);
        if (count($onlyEvents) > 0) {
            $evs = [];
            $seenEv = [];
            foreach ($onlyEvents as $evName) {
                $ek = strtolower(preg_replace('/\s+/', ' ', trim((string) $evName)));
                if ($ek === '' || isset($seenEv[$ek])) continue;
                if (isset($eventMetaByKey[$ek])) {
                    $seenEv[$ek] = true;
                    $evs[] = $eventMetaByKey[$ek];
                }
            }
        } elseif ($dKey === 'ALL') {
            $evs = [];
            foreach ($eventsByDept as $deptCode => $list) {
                foreach ($list as $item) {
                    $item['dept_label'] = $deptCode === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : $deptCode;
                    $evs[] = $item;
                }
            }
        } else {
            $evs = $eventsByDept[$dKey] ?? [];
        }
        $totTeams = 0; $totTodayTeams = 0; $totPax = 0; $totTodayPax = 0; $totInt = 0; $totExt = 0;
        $rowsHtml = '';
        $plainLines = [];
        $summaryCsvRows = [];
        $deptPartRows = [];
        $eventAttachments = [];
        $idx = 0;

        $partHeaders = ['#', 'Event', 'Category/Game', 'Team ID', 'Team Name', 'Participant Name', 'Email', 'Mobile', 'College', 'Branch', 'Year', 'Type', 'Amount (INR)', 'Registered At'];

        foreach ($evs as $ev) {
            $idx++;
            $k = strtolower(preg_replace('/\s+/', ' ', $ev['name']));
            $c = $counts[$k] ?? ['teams' => [], 'today_teams' => [], 'participants' => 0, 'today_participants' => 0, 'internal' => 0, 'external' => 0];
            $teams = count($c['teams']);
            $todayTeams = count($c['today_teams']);
            $pax = $c['participants'];
            $todayPax = $c['today_participants'];
            $int = $c['internal'];
            $ext = $c['external'];

            $totTeams += $teams;
            $totTodayTeams += $todayTeams;
            $totPax += $pax;
            $totTodayPax += $todayPax;
            $totInt += $int;
            $totExt += $ext;

            $targetTxt = $ev['target'] > 0 ? "{$teams}/{$ev['target']}" : (string) $teams;
            $evEsc = htmlspecialchars($ev['name'], ENT_QUOTES, 'UTF-8');
            $catEsc = htmlspecialchars($ev['category'], ENT_QUOTES, 'UTF-8');
            $subMeta = $catEsc;
            if ($hasTimeCol && ($todayTeams > 0 || $todayPax > 0)) {
                $subMeta .= " &middot; Today: +{$todayTeams}T / {$todayPax}P";
            }

            $rowsHtml .= "<tr>"
                . "<td style='padding:9px 8px 9px 0;border-bottom:1px solid #cbd5e1;border-bottom-color:rgba(148,163,184,0.35);vertical-align:top'>"
                . "<div style='font-weight:600;line-height:1.35'>{$idx}. {$evEsc}</div>"
                . "<div style='font-size:11px;color:#64748b;margin-top:2px'>{$subMeta}</div>"
                . "</td>"
                . "<td style='padding:9px 6px;border-bottom:1px solid #cbd5e1;border-bottom-color:rgba(148,163,184,0.35);text-align:right;white-space:nowrap;vertical-align:top;font-weight:600'>{$targetTxt}</td>"
                . "<td style='padding:9px 6px;border-bottom:1px solid #cbd5e1;border-bottom-color:rgba(148,163,184,0.35);text-align:right;white-space:nowrap;vertical-align:top'>{$pax}</td>"
                . "<td style='padding:9px 0 9px 6px;border-bottom:1px solid #cbd5e1;border-bottom-color:rgba(148,163,184,0.35);text-align:right;white-space:nowrap;vertical-align:top'>{$int}/{$ext}</td>"
                . "</tr>";

            $todayPlain = ($hasTimeCol && ($todayTeams > 0 || $todayPax > 0)) ? " | Today: +{$todayTeams}T/{$todayPax}P" : "";
            $plainLines[] = "{$idx}. {$ev['name']} ({$ev['category']}) — Teams: {$targetTxt} | Pax: {$pax} | Int/Ext: {$int}/{$ext}{$todayPlain}";

            $summaryCsvRows[] = [$idx, $ev['name'], $ev['category'], $ev['fee'], $hasTimeCol ? $todayTeams : 'N/A', $hasTimeCol ? $todayPax : 'N/A', $teams, $ev['target'] ?: '-', $pax, $int, $ext];

            $evRows = $rowsByEvent[$k] ?? [];
            $evCsvRows = [];
            foreach ($evRows as $j => $rr) {
                $rowArr = [
                    $j + 1,
                    $ev['name'],
                    (string) ($rr['game_category'] ?? ''),
                    (string) ($rr['teamId'] ?? ''),
                    (string) ($rr['Teamname'] ?? ''),
                    (string) ($rr['name'] ?? ''),
                    (string) ($rr['email'] ?? ''),
                    (string) ($rr['mobile'] ?? ''),
                    (string) ($rr['college'] ?? ''),
                    (string) ($rr['branch'] ?? ''),
                    (string) ($rr['term'] ?? ''),
                    ((string) ($rr['Affiliated'] ?? '1') === '1') ? 'Internal (GMRIT)' : 'External',
                    (string) ($rr['amount'] ?? '0'),
                    (string) ($rr['live_ts'] ?? ''),
                ];
                $evCsvRows[] = $rowArr;
                $deptPartRows[] = array_merge([count($deptPartRows) + 1], array_slice($rowArr, 1));
            }
            if (($attachMode === 'event' || $attachMode === 'both') && count($evCsvRows) > 0) {
                $eventAttachments[] = [
                    'name' => 'Event_' . sc_safe_filename($ev['name']) . "_{$reportDate}.csv",
                    'content' => sc_build_csv($partHeaders, $evCsvRows),
                ];
            }
        }

        if (count($evs) > 1) {
            $rowsHtml .= "<tr>"
                . "<td style='padding:10px 8px 10px 0;border-top:2px solid #94a3b8;font-weight:700'>Total (" . count($evs) . " events)</td>"
                . "<td style='padding:10px 6px;border-top:2px solid #94a3b8;text-align:right;white-space:nowrap;font-weight:700'>{$totTeams}</td>"
                . "<td style='padding:10px 6px;border-top:2px solid #94a3b8;text-align:right;white-space:nowrap;font-weight:700'>{$totPax}</td>"
                . "<td style='padding:10px 0 10px 6px;border-top:2px solid #94a3b8;text-align:right;white-space:nowrap;font-weight:700'>{$totInt}/{$totExt}</td>"
                . "</tr>";
        }

        $attachments = [];
        $deptSlug = sc_safe_filename($dKey === 'ALL' ? 'All_Departments' : ($dKey === 'CSE/IT/AI&ML/AI&DS' ? 'CSE_Allied' : $dKey));
        if ($attachMode !== 'none') {
            $attachments[] = [
                'name' => "STEPCONE2027_{$deptSlug}_Summary_{$reportDate}.csv",
                'content' => sc_build_csv(
                    ['#', 'Event', 'Category', 'Fee (INR)', "Today Teams ({$reportDate})", "Today Pax ({$reportDate})", 'Total Teams', 'Target Teams', 'Total Pax', 'Internal', 'External'],
                    $summaryCsvRows
                ),
            ];
            if ($attachMode === 'dept' || $attachMode === 'both') {
                $attachments[] = [
                    'name' => "STEPCONE2027_{$deptSlug}_Participants_{$reportDate}.csv",
                    'content' => sc_build_csv($partHeaders, $deptPartRows),
                ];
            }
            if ($attachMode === 'event' || $attachMode === 'both') {
                foreach ($eventAttachments as $ea) $attachments[] = $ea;
            }
        }

        $label = $customHeading !== ''
            ? $customHeading
            : ($dKey === 'ALL'
                ? 'All Departments (Combined Event Summary)'
                : ($dKey === 'CSE/IT/AI&ML/AI&DS' ? 'CSE & Allied (CSE / IT / AI&ML / AI&DS — Combined Events)' : $dKey));
        $labelEsc = htmlspecialchars($label, ENT_QUOTES, 'UTF-8');
        $nowStr = date('d M Y, h:i A');
        $portalUrl = 'https://gmrit.edu.in/stepcone/spocs';

        $attachListHtml = '';
        $attachPlain = '';
        if (count($attachments) > 0) {
            $names = array_map(fn($a) => '<li style="margin:2px 0">' . htmlspecialchars($a['name'], ENT_QUOTES, 'UTF-8') . '</li>', $attachments);
            $attachListHtml = "<div style='margin:16px 0 0;font-size:13px'>"
                . "<strong>Attached CSV sheets (" . count($attachments) . "):</strong>"
                . "<ul style='margin:6px 0 0;padding-left:18px'>" . implode('', $names) . "</ul></div>";
            $attachPlain = "\nAttached CSV sheets (" . count($attachments) . "):\n- " . implode("\n- ", array_column($attachments, 'name')) . "\n";
        }

        $noteSender = $isSpocMode
            ? ('Note from ' . htmlspecialchars($spocSubDept !== '' ? "{$spocSubDept} SPOC" : "{$normTarget} SPOC", ENT_QUOTES, 'UTF-8') . ':')
            : 'Note from STEPCONE Team:';
        $noteHtml = $customNote !== ''
            ? "<div style='margin:14px 0;padding:8px 12px;border-left:3px solid #2563eb;font-size:13px;line-height:1.5'><strong>{$noteSender}</strong><br>" . nl2br(htmlspecialchars($customNote, ENT_QUOTES, 'UTF-8')) . "</div>"
            : '';

        $todayRowHtml = $hasTimeCol
            ? "<tr><td style='padding:3px 12px 3px 0;color:#64748b;white-space:nowrap'>Today ({$niceDate})</td><td style='padding:3px 0;font-weight:600'>{$totTodayTeams} teams ({$totTodayPax} participants)</td></tr>"
            : '';

        $spocFooterHtml = $showSpocPortal
            ? "<p style='margin:16px 0 0;font-size:13px;line-height:1.5'>You can view live lists and unregistered GMRIT students anytime in the <a href='{$portalUrl}' style='color:#2563eb;text-decoration:underline;font-weight:600'>SPOC Portal</a>.</p>"
            : '';
        $spocFooterPlain = $showSpocPortal ? "\nLive lists & unregistered students: {$portalUrl}\n" : '';

        // Transparent canvas + neutral borders so Gmail & Outlook (Mobile/Desktop, Light & Dark themes) render natively without broken colors or horizontal overflow.
        $html = "<div style='font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;max-width:620px;margin:0;padding:4px 2px;font-size:14px;line-height:1.5'>"
            . "<div style='padding-bottom:10px;border-bottom:2px solid #2563eb'>"
            . "<div style='font-size:17px;font-weight:700;line-height:1.3'>STEPCONE 2027 &mdash; Registration Count Summary</div>"
            . "<div style='font-size:13px;color:#64748b;margin-top:3px'>{$labelEsc}</div>"
            . "<div style='font-size:12px;color:#64748b;margin-top:2px'>Report Date: {$niceDate} &middot; Updated {$nowStr} IST</div>"
            . "</div>"
            . $noteHtml
            . "<table role='presentation' style='width:100%;border-collapse:collapse;margin:14px 0 16px;font-size:13px'>"
            . "<tr><td style='padding:3px 12px 3px 0;color:#64748b;white-space:nowrap'>Total Registrations</td><td style='padding:3px 0;font-weight:700'>{$totTeams} teams ({$totPax} participants)</td></tr>"
            . "<tr><td style='padding:3px 12px 3px 0;color:#64748b;white-space:nowrap'>Internal / External</td><td style='padding:3px 0;font-weight:600'>{$totInt} Internal &middot; {$totExt} External</td></tr>"
            . $todayRowHtml
            . "</table>"
            . "<table style='width:100%;border-collapse:collapse;font-size:13px'>"
            . "<thead><tr>"
            . "<th style='padding:7px 8px 7px 0;border-bottom:2px solid #94a3b8;text-align:left;font-size:12px;color:#64748b;font-weight:700'>Event</th>"
            . "<th style='padding:7px 6px;border-bottom:2px solid #94a3b8;text-align:right;font-size:12px;color:#64748b;font-weight:700;white-space:nowrap'>Teams</th>"
            . "<th style='padding:7px 6px;border-bottom:2px solid #94a3b8;text-align:right;font-size:12px;color:#64748b;font-weight:700;white-space:nowrap'>Pax</th>"
            . "<th style='padding:7px 0 7px 6px;border-bottom:2px solid #94a3b8;text-align:right;font-size:12px;color:#64748b;font-weight:700;white-space:nowrap'>Int/Ext</th>"
            . "</tr></thead><tbody>{$rowsHtml}</tbody></table>"
            . $attachListHtml
            . $spocFooterHtml
            . "<div style='margin-top:18px;padding-top:12px;border-top:1px solid #cbd5e1;border-top-color:rgba(148,163,184,0.35);font-size:12px;color:#64748b;line-height:1.5'>"
            . "Regards,<br><strong>STEPCONE 2027 Organizing Team</strong><br>"
            . "GMR Institute of Technology (GMRITDU) &middot; <a href='mailto:stepcone@gmritdu.edu.in' style='color:#2563eb;text-decoration:none'>stepcone@gmritdu.edu.in</a>"
            . "</div>"
            . "</div>";

        $plainText = "STEPCONE 2027 — Registration Count Summary\n"
            . "{$label}\n"
            . "Report Date: {$niceDate} | Updated: {$nowStr} IST\n"
            . ($customNote !== '' ? "\n{$noteSender}\n{$customNote}\n" : '')
            . "\nSummary:\n"
            . "- Total Registrations: {$totTeams} teams ({$totPax} participants)\n"
            . "- Internal / External: {$totInt} Internal, {$totExt} External\n"
            . ($hasTimeCol ? "- Today ({$niceDate}): {$totTodayTeams} teams ({$totTodayPax} participants)\n" : '')
            . "\nEvent Breakdown:\n"
            . implode("\n", $plainLines) . "\n"
            . $attachPlain
            . $spocFooterPlain
            . "\nRegards,\nSTEPCONE 2027 Organizing Team\nGMR Institute of Technology (GMRITDU) | stepcone@gmritdu.edu.in\n";

        return [
            'dept' => $dKey,
            'label' => $label,
            'event_count' => count($evs),
            'today_teams' => $totTodayTeams,
            'today_participants' => $totTodayPax,
            'teams' => $totTeams,
            'participants' => $totPax,
            'attachments' => $attachments,
            'attachment_names' => array_column($attachments, 'name'),
            'html' => $html,
            'text' => $plainText,
        ];
    };

    $summary = [];
    if ($isCoordGroup) {
        foreach ($coordBuckets as $cb) {
            $evLabel = count($cb['events']) === 1 ? $cb['events'][0] : (count($cb['events']) . ' Assigned Events');
            $rep = $buildReport($cb['dept'], $cb['events'], "Event Coordinator Summary — {$evLabel}");
            if ($rep['event_count'] === 0) continue;
            $summary[] = [
                'dept' => $cb['dept'],
                'label' => $evLabel,
                'events' => $rep['event_count'],
                'event_names' => $cb['events'],
                'today_teams' => $rep['today_teams'],
                'today_participants' => $rep['today_participants'],
                'teams' => $rep['teams'],
                'participants' => $rep['participants'],
                'attachment_names' => $rep['attachment_names'],
                'recipients' => [[
                    'name' => $cb['name'],
                    'email' => $cb['email'],
                    'role' => $cb['role'],
                    'sub_dept' => $cb['dept'],
                    'branch' => $cb['branch'] ?? '',
                    'source' => $cb['source'],
                    'events' => $cb['events'],
                ]],
            ];
        }
    }
    foreach ($recipientsByDept as $dKey => $recs) {
        $rep = $buildReport($dKey);
        $summary[] = [
            'dept' => $dKey,
            'label' => $rep['label'],
            'events' => $rep['event_count'],
            'today_teams' => $rep['today_teams'],
            'today_participants' => $rep['today_participants'],
            'teams' => $rep['teams'],
            'participants' => $rep['participants'],
            'attachment_names' => $rep['attachment_names'],
            'recipients' => $recs,
        ];
    }

    if ($preview) {
        echo json_encode([
            "status" => "success",
            "preview" => true,
            "is_coordinator_mode" => $isCoordGroup,
            "report_date" => $reportDate,
            "has_timestamp_col" => $hasTimeCol,
            "missingEmail" => $missingEmail,
            "skippedRecipients" => $skippedRecipients,
            "departments" => $summary,
        ]);
        exit();
    }

    // True Group Mail mode: send ONE shared email with all recipients of the same event/dept together in To:
    if (count($groupEmails) > 0) {
        $dKey = $isSpocMode ? $normTarget : sc_coord_norm_dept($singleDept !== '' ? $singleDept : $normTarget);
        $validGroup = [];
        $derivedEvents = [];
        $derivedEvSeen = [];
        foreach ($groupEmails as $ge) {
            $gk = strtolower($ge['email']);
            if ($isSpocMode) {
                if (!isset($coordBuckets[$gk])) continue;
                $ge['name'] = $coordBuckets[$gk]['name'];
                foreach ($coordBuckets[$gk]['events'] as $evn) {
                    $evk = strtolower(preg_replace('/\s+/', ' ', $evn));
                    if (!isset($derivedEvSeen[$evk])) {
                        $derivedEvSeen[$evk] = true;
                        $derivedEvents[] = $evn;
                    }
                }
            }
            $validGroup[] = $ge;
        }
        if (!$validGroup) {
            http_response_code($isSpocMode ? 403 : 400);
            echo json_encode(["status" => "error", "message" => "No authorized valid recipients in group mail list."]);
            exit();
        }
        $useEvents = $isSpocMode ? $derivedEvents : $singleEvents;
        if (count($useEvents) > 0) {
            $evTitle = count($useEvents) === 1 ? $useEvents[0] : (count($useEvents) . ' Assigned Events');
            $rep = $buildReport($dKey, $useEvents, "Event Coordinator Summary — {$evTitle}");
        } else {
            $rep = $buildReport($dKey);
        }
        if ($rep['event_count'] === 0) {
            echo json_encode(["status" => "error", "message" => "No events found for {$dKey}."]);
            exit();
        }
        $subject = "STEPCONE 2027 — {$rep['label']} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        if ($eventFilter !== '') {
            $subject = "STEPCONE 2027 — {$eventFilter} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        }
        sc_load_phpmailer();
        try {
            $m = new \PHPMailer\PHPMailer\PHPMailer(true);
            $m->isSMTP();
            $m->SMTPAuth = true;
            $m->SMTPSecure = 'tls';
            $m->Port = 587;
            $m->CharSet = 'UTF-8';
            sc_smtp($m);
            foreach ($validGroup as $ge) {
                $m->addAddress($ge['email'], $ge['name'] !== '' ? $ge['name'] : 'Coordinator');
            }
            $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
            $m->isHTML(true);
            $m->Subject = $subject;
            $m->Body = $rep['html'];
            $m->AltBody = $rep['text'];
            foreach ($rep['attachments'] as $att) {
                $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
            }
            try {
                $m->send();
            } catch (Throwable $e1) {
                if (sc_smtp_backup($m)) $m->send();
                else throw $e1;
            }
            $cnt = count($validGroup);
            $auditTag = $isSpocMode ? "SPOC_COORD_GROUP_MAIL by={$spocUser}" : 'SPOC_GROUP_MAIL';
            sc_pw_audit("{$auditTag} count={$cnt} dept={$dKey} date={$reportDate} attach={$attachMode}" . (count($useEvents) === 1 ? " event={$useEvents[0]}" : ''));
            echo json_encode([
                "status" => "success",
                "group_mail" => true,
                "sent" => $cnt,
                "emails" => array_column($validGroup, 'email'),
            ]);
        } catch (Throwable $e) {
            sc_pw_audit(($isSpocMode ? "SPOC_COORD_GROUP_MAIL_FAIL by={$spocUser}" : 'SPOC_GROUP_MAIL_FAIL') . " dept={$dKey}");
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        exit();
    }

    if ($singleEmail !== '') {
        if (!filter_var($singleEmail, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(["status" => "error", "message" => "Invalid recipient email."]);
            exit();
        }
        $dKey = $isSpocMode ? $normTarget : sc_coord_norm_dept($singleDept !== '' ? $singleDept : $normTarget);
        if ($isSpocMode) {
            $emKeyCheck = strtolower($singleEmail);
            if (!isset($coordBuckets[$emKeyCheck])) {
                http_response_code(403);
                echo json_encode(["status" => "error", "message" => "Recipient is not an assigned coordinator for your department."]);
                exit();
            }
            // In SPOC mode, ALWAYS derive assigned events from the server-resolved coordinator bucket
            $singleEvents = $coordBuckets[$emKeyCheck]['events'];
            $singleName = $coordBuckets[$emKeyCheck]['name'];
        }
        if (count($singleEvents) > 0) {
            $evTitle = count($singleEvents) === 1 ? $singleEvents[0] : (count($singleEvents) . ' Assigned Events');
            $rep = $buildReport($dKey, $singleEvents, "Event Coordinator Summary — {$evTitle}");
        } else {
            $rep = $buildReport($dKey);
        }
        if ($rep['event_count'] === 0) {
            echo json_encode(["status" => "error", "message" => "No events found for {$dKey}."]);
            exit();
        }
        $subject = "STEPCONE 2027 — {$rep['label']} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        if ($eventFilter !== '') {
            $subject = "STEPCONE 2027 — {$eventFilter} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        }
        sc_load_phpmailer();
        try {
            $m = new \PHPMailer\PHPMailer\PHPMailer(true);
            $m->isSMTP();
            $m->SMTPAuth = true;
            $m->SMTPSecure = 'tls';
            $m->Port = 587;
            $m->CharSet = 'UTF-8';
            sc_smtp($m);
            $m->addAddress($singleEmail, $singleName !== '' ? $singleName : 'Coordinator');
            $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
            $m->isHTML(true);
            $m->Subject = $subject;
            $m->Body = $rep['html'];
            $m->AltBody = $rep['text'];
            foreach ($rep['attachments'] as $att) {
                $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
            }
            try {
                $m->send();
            } catch (Throwable $e1) {
                if (sc_smtp_backup($m)) $m->send();
                else throw $e1;
            }
            $auditTag = $isSpocMode
                ? "SPOC_COORD_MAIL by={$spocUser}"
                : (count($singleEvents) > 0 ? 'COORD_COUNT_MAIL_ONE' : 'SPOC_COUNT_MAIL_ONE');
            sc_pw_audit("{$auditTag} to={$singleEmail} dept={$dKey} date={$reportDate} attach={$attachMode}");
            echo json_encode(["status" => "success", "sent" => 1, "email" => $singleEmail]);
        } catch (Throwable $e) {
            sc_pw_audit(($isSpocMode ? "SPOC_COORD_MAIL_FAIL by={$spocUser}" : 'SPOC_COUNT_MAIL_FAIL') . " to={$singleEmail} dept={$dKey}");
            echo json_encode(["status" => "error", "message" => $e->getMessage(), "email" => $singleEmail]);
        }
        exit();
    }

    if (!$recipientsByDept && !$coordBuckets) {
        echo json_encode([
            "status" => "error",
            "message" => $missingEmail > 0
                ? "No recipients with valid email addresses found ({$missingEmail} missing email)."
                : "No recipients found for the selected group and department.",
        ]);
        exit();
    }

    sc_load_phpmailer();
    $sent = 0;
    $failed = 0;
    $errors = [];

    // Group coordinators by identical (dept + event list) so every event team gets ONE shared email in To:
    $coordGroups = [];
    foreach ($coordBuckets as $cb) {
        $evSorted = $cb['events'];
        sort($evSorted);
        $gKey = $cb['dept'] . '||' . implode('|', $evSorted);
        if (!isset($coordGroups[$gKey])) {
            $coordGroups[$gKey] = ['dept' => $cb['dept'], 'events' => $cb['events'], 'recipients' => []];
        }
        $coordGroups[$gKey]['recipients'][] = ['email' => $cb['email'], 'name' => $cb['name']];
    }

    foreach ($coordGroups as $cg) {
        $evTitle = count($cg['events']) === 1 ? $cg['events'][0] : (count($cg['events']) . ' Assigned Events');
        $rep = $buildReport($cg['dept'], $cg['events'], "Event Coordinator Summary — {$evTitle}");
        if ($rep['event_count'] === 0) continue;
        $subject = "STEPCONE 2027 — {$rep['label']} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        try {
            $m = new \PHPMailer\PHPMailer\PHPMailer(true);
            $m->isSMTP();
            $m->SMTPAuth = true;
            $m->SMTPSecure = 'tls';
            $m->Port = 587;
            $m->CharSet = 'UTF-8';
            sc_smtp($m);
            foreach ($cg['recipients'] as $rec) {
                $m->addAddress($rec['email'], $rec['name']);
            }
            $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
            $m->isHTML(true);
            $m->Subject = $subject;
            $m->Body = $rep['html'];
            $m->AltBody = $rep['text'];
            foreach ($rep['attachments'] as $att) {
                $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
            }
            try {
                $m->send();
            } catch (Throwable $e1) {
                if (sc_smtp_backup($m)) $m->send();
                else throw $e1;
            }
            $sent += count($cg['recipients']);
        } catch (Throwable $e) {
            $failed += count($cg['recipients']);
            $errors[] = "{$evTitle}: " . $e->getMessage();
        }
    }

    foreach ($recipientsByDept as $dKey => $recs) {
        $rep = $buildReport($dKey);
        if ($rep['event_count'] === 0) continue;
        $subject = "STEPCONE 2027 — {$rep['label']} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        if ($eventFilter !== '') {
            $subject = "STEPCONE 2027 — {$eventFilter} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        }
        try {
            $m = new \PHPMailer\PHPMailer\PHPMailer(true);
            $m->isSMTP();
            $m->SMTPAuth = true;
            $m->SMTPSecure = 'tls';
            $m->Port = 587;
            $m->CharSet = 'UTF-8';
            sc_smtp($m);
            foreach ($recs as $r) {
                $m->addAddress($r['email'], $r['name']);
            }
            $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
            $m->isHTML(true);
            $m->Subject = $subject;
            $m->Body = $rep['html'];
            $m->AltBody = $rep['text'];
            foreach ($rep['attachments'] as $att) {
                $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
            }
            try {
                $m->send();
            } catch (Throwable $e1) {
                if (sc_smtp_backup($m)) $m->send();
                else throw $e1;
            }
            $sent += count($recs);
        } catch (Throwable $e) {
            $failed += count($recs);
            $errors[] = "{$dKey}: " . $e->getMessage();
        }
    }

    sc_pw_audit(($isSpocMode ? "SPOC_COORD_MAIL_BULK by={$spocUser}" : 'SPOC_COUNT_MAIL') . " group={$recipientGroup} dept={$normTarget} date={$reportDate} attach={$attachMode}" . ($eventFilter !== '' ? " event={$eventFilter}" : '') . " sent={$sent} failed={$failed}");

    echo json_encode([
        "status" => $sent > 0 ? "success" : "error",
        "message" => "Daily count mail finished: {$sent} sent" . ($failed > 0 ? ", {$failed} failed" : "") . ($missingEmail > 0 ? " ({$missingEmail} skipped — no email)" : "") . ".",
        "sent" => $sent,
        "failed" => $failed,
        "missingEmail" => $missingEmail,
        "errors" => array_slice($errors, 0, 10),
    ]);
} catch (Throwable $e) {
    error_log('sc_spoc_count_mail: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not send SPOC count emails."]);
}
