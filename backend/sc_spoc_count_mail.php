<?php
// Admin-only: Send live department event-wise registration count email (TODAY's count + TOTAL till date)
// with Excel-compatible CSV attachments (dept-wise and/or event-wise) to Faculty/Student SPOCs.
// - recipient_group: 'all' | 'faculty' | 'student' | 'portal' | 'convenors' | 'official' | 'custom'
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

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit();
}

$in = json_decode(file_get_contents('php://input'), true) ?: [];
$targetDept = trim((string) ($in['dept'] ?? 'ALL'));
$eventFilter = trim((string) ($in['event_name'] ?? ''));
$recipientGroup = strtolower(trim((string) ($in['recipient_group'] ?? 'all')));
if (!in_array($recipientGroup, ['all', 'faculty', 'student', 'portal', 'convenors', 'official', 'custom'], true)) $recipientGroup = 'all';
$customEmailsRaw = (string) ($in['custom_emails'] ?? '');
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
$attachMode = strtolower(trim((string) ($in['attach_mode'] ?? 'dept')));
if (!in_array($attachMode, ['none', 'dept', 'event', 'both'], true)) $attachMode = 'dept';
$reportDate = trim((string) ($in['report_date'] ?? ''));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $reportDate)) $reportDate = date('Y-m-d');
$preview = !empty($in['preview']);
$singleEmail = trim((string) ($in['single_email'] ?? ''));
$singleName = trim((string) ($in['single_name'] ?? 'SPOC'));
$singleDept = trim((string) ($in['single_dept'] ?? ''));
$normTarget = ($targetDept === '' || strtoupper($targetDept) === 'ALL') ? 'ALL' : sc_coord_norm_dept($targetDept);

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
    foreach (($evData['events'] ?? []) as $cat) {
        $catType = (string) ($cat['eventType'] ?? '');
        foreach (($cat['departments'] ?? []) as $d) {
            $deptKey = sc_coord_norm_dept((string) ($d['dept'] ?? $catType));
            foreach (($d['events'] ?? []) as $ev) {
                $name = trim((string) ($ev['name'] ?? ''));
                if ($name === '') continue;
                if ($eventFilter !== '' && strcasecmp($name, $eventFilter) !== 0) continue;
                $eventsByDept[$deptKey][] = [
                    'name' => $name,
                    'category' => strtoupper($catType),
                    'fee' => (string) ($ev['registrationFee'] ?? '0'),
                    'target' => (int) ($ev['teamTarget'] ?? 0),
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
                'internal' => 0, 'external' => 0, 'present' => 0,
            ];
        }
        $tid = trim((string) ($r['teamId'] ?? ''));
        $tKey = ($tid !== '' && $tid !== '0') ? "t:$tid" : "r:{$r['id']}";
        $counts[$k]['teams'][$tKey] = true;
        $counts[$k]['participants']++;
        if ((string) ($r['Affiliated'] ?? '1') === '1') $counts[$k]['internal']++;
        else $counts[$k]['external']++;
        if ((int) ($r['attended'] ?? 0) === 1) $counts[$k]['present']++;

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

    $addRecipient = function (string $deptRaw, string $name, string $emailRaw, string $roleLabel, string $subDept = '') use (
        $normTarget, &$recipientsByDept, &$seenByDept, &$missingEmail
    ): void {
        $dKey = sc_coord_norm_dept($deptRaw);
        if ($dKey === '') return;
        if ($normTarget !== 'ALL' && $dKey !== $normTarget) return;
        $em = trim($emailRaw);
        if ($em === '' || !filter_var($em, FILTER_VALIDATE_EMAIL)) {
            $missingEmail++;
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
        ];
    };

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

    if ($customEmails) {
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

    // Helper: build HTML + CSV attachments for a department (or 'ALL' combined)
    $buildReport = function (string $dKey) use ($eventsByDept, $counts, $rowsByEvent, $reportDate, $niceDate, $hasTimeCol, $attachMode): array {
        if ($dKey === 'ALL') {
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
        $totTeams = 0; $totTodayTeams = 0; $totPax = 0; $totTodayPax = 0; $totInt = 0; $totExt = 0; $totPres = 0;
        $rowsHtml = '';
        $summaryCsvRows = [];
        $deptPartRows = [];
        $eventAttachments = [];
        $idx = 0;

        $partHeaders = ['#', 'Event', 'Category/Game', 'Team ID', 'Team Name', 'Participant Name', 'Email', 'Mobile', 'College', 'Branch', 'Year', 'Type', 'Amount (INR)', 'Attendance', 'Registered At'];

        foreach ($evs as $ev) {
            $idx++;
            $k = strtolower(preg_replace('/\s+/', ' ', $ev['name']));
            $c = $counts[$k] ?? ['teams' => [], 'today_teams' => [], 'participants' => 0, 'today_participants' => 0, 'internal' => 0, 'external' => 0, 'present' => 0];
            $teams = count($c['teams']);
            $todayTeams = count($c['today_teams']);
            $pax = $c['participants'];
            $todayPax = $c['today_participants'];
            $int = $c['internal'];
            $ext = $c['external'];
            $pres = $c['present'];

            $totTeams += $teams;
            $totTodayTeams += $todayTeams;
            $totPax += $pax;
            $totTodayPax += $todayPax;
            $totInt += $int;
            $totExt += $ext;
            $totPres += $pres;

            $todayCell = $hasTimeCol ? "{$todayTeams} / {$todayPax}" : '—';
            $bg = ($idx % 2 === 0) ? '#f8fafc' : '#ffffff';
            $targetTxt = $ev['target'] > 0 ? "{$teams} / {$ev['target']}" : (string) $teams;
            $evEsc = htmlspecialchars($ev['name'], ENT_QUOTES, 'UTF-8');
            $catEsc = htmlspecialchars($ev['category'], ENT_QUOTES, 'UTF-8');

            $rowsHtml .= "<tr style='background:{$bg}'>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center'>{$idx}</td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0'><strong>{$evEsc}</strong><div style='font-size:11px;color:#64748b'>{$catEsc}</div></td>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center;color:" . ($todayPax > 0 ? '#15803d;font-weight:bold' : '#64748b') . "'>{$todayCell}</td>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center'><strong>{$targetTxt}</strong></td>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center'>{$pax}</td>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center'>{$int} / {$ext}</td>"
                . "<td style='padding:8px 8px;border:1px solid #e2e8f0;text-align:center'>{$pres}</td>"
                . "</tr>";

            $summaryCsvRows[] = [$idx, $ev['name'], $ev['category'], $ev['fee'], $hasTimeCol ? $todayTeams : 'N/A', $hasTimeCol ? $todayPax : 'N/A', $teams, $ev['target'] ?: '-', $pax, $int, $ext, $pres];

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
                    ((int) ($rr['attended'] ?? 0) === 1) ? 'Present' : 'Absent',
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

        $totTodayCell = $hasTimeCol ? "{$totTodayTeams} / {$totTodayPax}" : '—';
        $rowsHtml .= "<tr style='background:#0f172a;color:#ffffff;font-weight:bold'>"
            . "<td colspan='2' style='padding:9px 10px;border:1px solid #0f172a'>Total (" . count($evs) . " events)</td>"
            . "<td style='padding:9px 8px;border:1px solid #0f172a;text-align:center'>{$totTodayCell}</td>"
            . "<td style='padding:9px 8px;border:1px solid #0f172a;text-align:center'>{$totTeams}</td>"
            . "<td style='padding:9px 8px;border:1px solid #0f172a;text-align:center'>{$totPax}</td>"
            . "<td style='padding:9px 8px;border:1px solid #0f172a;text-align:center'>{$totInt} / {$totExt}</td>"
            . "<td style='padding:9px 8px;border:1px solid #0f172a;text-align:center'>{$totPres}</td>"
            . "</tr>";

        $attachments = [];
        $deptSlug = sc_safe_filename($dKey === 'ALL' ? 'All_Departments' : ($dKey === 'CSE/IT/AI&ML/AI&DS' ? 'CSE_Allied' : $dKey));
        if ($attachMode !== 'none') {
            $attachments[] = [
                'name' => "STEPCONE2027_{$deptSlug}_Summary_{$reportDate}.csv",
                'content' => sc_build_csv(
                    ['#', 'Event', 'Category', 'Fee (INR)', "Today Teams ({$reportDate})", "Today Pax ({$reportDate})", 'Total Teams', 'Target Teams', 'Total Pax', 'Internal', 'External', 'Present'],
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

        $label = $dKey === 'ALL'
            ? 'All Departments (Combined Event Summary)'
            : ($dKey === 'CSE/IT/AI&ML/AI&DS' ? 'CSE & Allied (CSE / IT / AI&ML / AI&DS — Combined Events)' : $dKey);
        $nowStr = date('d M Y, h:i A');
        $portalUrl = 'https://gmrit.edu.in/stepcone/spocs';
        $attachListHtml = '';
        if (count($attachments) > 0) {
            $names = array_map(fn($a) => '<li>' . htmlspecialchars($a['name'], ENT_QUOTES, 'UTF-8') . '</li>', $attachments);
            $attachListHtml = "<div style='margin:14px 0;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px'>"
                . "<strong>Attached Excel-ready CSV sheets (" . count($attachments) . "):</strong>"
                . "<ul style='margin:6px 0 0;padding-left:18px'>" . implode('', $names) . "</ul></div>";
        }
        $todayKpi = $hasTimeCol ? "{$totTodayTeams} teams / {$totTodayPax} pax" : "N/A";
        $html = "<div style='font-family:Segoe UI,Arial,sans-serif;max-width:740px;margin:0 auto;color:#0f172a'>"
            . "<div style='background:#0b1220;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0'>"
            . "<h2 style='margin:0;font-size:18px'>STEPCONE 2027 — Daily &amp; Total Registration Counts</h2>"
            . "<p style='margin:4px 0 0;font-size:13px;color:#cbd5e1'>{$label} &bull; Report Date: {$niceDate} &bull; Sent {$nowStr} IST</p>"
            . "</div>"
            . "<div style='border:1px solid #e2e8f0;border-top:0;padding:18px 22px;border-radius:0 0 10px 10px;background:#ffffff'>"
            . "<table style='width:100%;border-collapse:separate;border-spacing:8px 0;margin:0 -8px 14px'><tr>"
            . "<td style='background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px;width:33%'><div style='font-size:11px;color:#166534;font-weight:700'>TODAY ({$niceDate})</div><div style='font-size:17px;font-weight:800;color:#14532d'>{$todayKpi}</div></td>"
            . "<td style='background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;width:33%'><div style='font-size:11px;color:#1e40af;font-weight:700'>TOTAL TILL NOW</div><div style='font-size:17px;font-weight:800;color:#1e3a8a'>{$totTeams} teams / {$totPax} pax</div></td>"
            . "<td style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;width:33%'><div style='font-size:11px;color:#475569;font-weight:700'>INT / EXT &bull; PRESENT</div><div style='font-size:17px;font-weight:800;color:#0f172a'>{$totInt} / {$totExt} &bull; {$totPres}</div></td>"
            . "</tr></table>"
            . "<table style='width:100%;border-collapse:collapse;font-size:13px'>"
            . "<thead><tr style='background:#f1f5f9'>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>#</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0;text-align:left'>Event</th>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>Today (T/P)</th>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>Total Teams</th>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>Total Pax</th>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>Int / Ext</th>"
            . "<th style='padding:8px 8px;border:1px solid #e2e8f0'>Present</th>"
            . "</tr></thead><tbody>{$rowsHtml}</tbody></table>"
            . $attachListHtml
            . "<p style='margin:14px 0 0;font-size:13px'>View live lists &amp; unregistered GMRIT students anytime in the <a href='{$portalUrl}' style='color:#2563eb;font-weight:600'>SPOC Portal</a>.</p>"
            . "<p style='margin:8px 0 0;font-size:12px;color:#64748b'>For queries, contact <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a>.</p>"
            . "</div></div>";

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
        ];
    };

    $summary = [];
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
            "report_date" => $reportDate,
            "has_timestamp_col" => $hasTimeCol,
            "missingEmail" => $missingEmail,
            "departments" => $summary,
        ]);
        exit();
    }

    if ($singleEmail !== '') {
        if (!filter_var($singleEmail, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(["status" => "error", "message" => "Invalid recipient email."]);
            exit();
        }
        $dKey = sc_coord_norm_dept($singleDept !== '' ? $singleDept : $normTarget);
        $rep = $buildReport($dKey);
        if ($rep['event_count'] === 0) {
            echo json_encode(["status" => "error", "message" => "No events found for department {$dKey}."]);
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
            $m->addAddress($singleEmail, $singleName !== '' ? $singleName : 'SPOC');
            $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
            $m->isHTML(true);
            $m->Subject = $subject;
            $m->Body = $rep['html'];
            $m->AltBody = strip_tags(str_replace(['</tr>', '</p>', '</h2>', '</li>'], "\n", $rep['html']));
            foreach ($rep['attachments'] as $att) {
                $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
            }
            try {
                $m->send();
            } catch (Throwable $e1) {
                if (sc_smtp_backup($m)) $m->send();
                else throw $e1;
            }
            sc_pw_audit("SPOC_COUNT_MAIL_ONE to={$singleEmail} dept={$dKey} date={$reportDate} attach={$attachMode}");
            echo json_encode(["status" => "success", "sent" => 1, "email" => $singleEmail]);
        } catch (Throwable $e) {
            sc_pw_audit("SPOC_COUNT_MAIL_FAIL to={$singleEmail} dept={$dKey}");
            echo json_encode(["status" => "error", "message" => $e->getMessage(), "email" => $singleEmail]);
        }
        exit();
    }

    if (!$recipientsByDept) {
        echo json_encode([
            "status" => "error",
            "message" => $missingEmail > 0
                ? "No active SPOCs with valid email addresses found ({$missingEmail} missing email)."
                : "No active SPOCs found for the selected group and department.",
        ]);
        exit();
    }

    sc_load_phpmailer();
    $sent = 0;
    $failed = 0;
    $errors = [];

    foreach ($recipientsByDept as $dKey => $recs) {
        $rep = $buildReport($dKey);
        if ($rep['event_count'] === 0) continue;
        $subject = "STEPCONE 2027 — {$rep['label']} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        if ($eventFilter !== '') {
            $subject = "STEPCONE 2027 — {$eventFilter} Count ({$niceDate}: +" . ($hasTimeCol ? $rep['today_participants'] : '0') . " | Total: {$rep['participants']} pax)";
        }
        foreach ($recs as $r) {
            try {
                $m = new \PHPMailer\PHPMailer\PHPMailer(true);
                $m->isSMTP();
                $m->SMTPAuth = true;
                $m->SMTPSecure = 'tls';
                $m->Port = 587;
                $m->CharSet = 'UTF-8';
                sc_smtp($m);
                $m->addAddress($r['email'], $r['name']);
                $m->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027');
                $m->isHTML(true);
                $m->Subject = $subject;
                $m->Body = $rep['html'];
                $m->AltBody = strip_tags(str_replace(['</tr>', '</p>', '</h2>', '</li>'], "\n", $rep['html']));
                foreach ($rep['attachments'] as $att) {
                    $m->addStringAttachment($att['content'], $att['name'], 'base64', 'text/csv; charset=UTF-8');
                }
                try {
                    $m->send();
                } catch (Throwable $e1) {
                    if (sc_smtp_backup($m)) $m->send();
                    else throw $e1;
                }
                $sent++;
            } catch (Throwable $e) {
                $failed++;
                $errors[] = $r['email'] . ': ' . $e->getMessage();
            }
        }
    }

    sc_pw_audit("SPOC_COUNT_MAIL group={$recipientGroup} dept={$normTarget} date={$reportDate} attach={$attachMode}" . ($eventFilter !== '' ? " event={$eventFilter}" : '') . " sent={$sent} failed={$failed}");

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
