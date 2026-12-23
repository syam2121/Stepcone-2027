<?php
// Admin-only: Send live department event-wise registration count email to active SPOCs.
// - dept = 'ALL' sends each department its own counts (CSE/IT/AI&ML/AI&DS SPOCs get the combined allied events).
// - dept = 'CIVIL' | 'MECH' | 'ECE' | 'EEE' | 'CSE/IT/AI&ML/AI&DS' | 'CENTRAL' sends only to that department.
// - Optional event_name filters the report to a single event.
// - preview = true returns recipients & counts without sending mail.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/coordinators.php';
require_once __DIR__ . '/utils/features.php';
require_once __DIR__ . '/utils/passwords.php';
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
$recipientGroup = strtolower(trim((string) ($in['recipient_group'] ?? 'all'))); // all | faculty | student | portal
if (!in_array($recipientGroup, ['all', 'faculty', 'student', 'portal'], true)) $recipientGroup = 'all';
$preview = !empty($in['preview']);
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

try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    sc_coord_ensure_table($db);
    sc_attendance_ensure_cols($db);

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

    // 2. Load live confirmed registration counts per event
    $counts = [];
    $q = $db->query(
        "SELECT Eventname, Affiliated, teamId, id, COALESCE(attended, 0) AS attended
         FROM events
         WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) IN ('success', '1')"
    );
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $en = trim((string) ($r['Eventname'] ?? ''));
        if ($en === '') continue;
        $k = strtolower(preg_replace('/\s+/', ' ', $en));
        if (!isset($counts[$k])) {
            $counts[$k] = ['teams' => [], 'participants' => 0, 'internal' => 0, 'external' => 0, 'present' => 0];
        }
        $tid = trim((string) ($r['teamId'] ?? ''));
        $tKey = ($tid !== '' && $tid !== '0') ? "t:$tid" : "r:{$r['id']}";
        $counts[$k]['teams'][$tKey] = true;
        $counts[$k]['participants']++;
        if ((string) ($r['Affiliated'] ?? '1') === '1') $counts[$k]['internal']++;
        else $counts[$k]['external']++;
        if ((int) ($r['attended'] ?? 0) === 1) $counts[$k]['present']++;
    }

    // 3. Collect recipients according to recipient_group (faculty | student | all | portal)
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
                $addRecipient(
                    (string) ($fr['dept'] ?? ''),
                    (string) ($fr['name'] ?? 'Faculty SPOC'),
                    (string) ($fr['mail'] ?? ''),
                    'Faculty SPOC',
                    (string) ($fr['dept'] ?? '')
                );
            }
        }
        if ($recipientGroup === 'student' || $recipientGroup === 'all') {
            foreach (($team['studentRepresentatives'] ?? []) as $sr) {
                $addRecipient(
                    (string) ($sr['dept'] ?? ''),
                    (string) ($sr['name'] ?? 'Student SPOC'),
                    (string) ($sr['mail'] ?? ''),
                    (string) ($sr['designation'] ?? 'Student SPOC'),
                    (string) ($sr['dept'] ?? '')
                );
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
            $addRecipient(
                (string) ($s['dept'] ?? ''),
                (string) $s['name'],
                (string) ($s['email'] ?? ''),
                'SPOC Portal Login',
                (string) ($s['sub_dept'] ?? '')
            );
        }
    }

    // Helper: build HTML + summary for a department
    $buildReport = function (string $dKey) use ($eventsByDept, $counts): array {
        $evs = $eventsByDept[$dKey] ?? [];
        $totTeams = 0; $totPax = 0; $totInt = 0; $totExt = 0; $totPres = 0;
        $rowsHtml = '';
        $idx = 0;
        foreach ($evs as $ev) {
            $idx++;
            $k = strtolower(preg_replace('/\s+/', ' ', $ev['name']));
            $c = $counts[$k] ?? ['teams' => [], 'participants' => 0, 'internal' => 0, 'external' => 0, 'present' => 0];
            $teams = count($c['teams']);
            $pax = $c['participants'];
            $int = $c['internal'];
            $ext = $c['external'];
            $pres = $c['present'];
            $totTeams += $teams;
            $totPax += $pax;
            $totInt += $int;
            $totExt += $ext;
            $totPres += $pres;
            $bg = ($idx % 2 === 0) ? '#f8fafc' : '#ffffff';
            $targetTxt = $ev['target'] > 0 ? "{$teams} / {$ev['target']}" : (string) $teams;
            $evEsc = htmlspecialchars($ev['name'], ENT_QUOTES, 'UTF-8');
            $catEsc = htmlspecialchars($ev['category'], ENT_QUOTES, 'UTF-8');
            $rowsHtml .= "<tr style='background:{$bg}'>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0;text-align:center'>{$idx}</td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0'><strong>{$evEsc}</strong><div style='font-size:11px;color:#64748b'>{$catEsc}</div></td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0;text-align:center'><strong>{$targetTxt}</strong></td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0;text-align:center'>{$pax}</td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0;text-align:center'>{$int} / {$ext}</td>"
                . "<td style='padding:8px 10px;border:1px solid #e2e8f0;text-align:center'>{$pres}</td>"
                . "</tr>";
        }
        $rowsHtml .= "<tr style='background:#0f172a;color:#ffffff;font-weight:bold'>"
            . "<td colspan='2' style='padding:9px 10px;border:1px solid #0f172a'>Total (" . count($evs) . " events)</td>"
            . "<td style='padding:9px 10px;border:1px solid #0f172a;text-align:center'>{$totTeams}</td>"
            . "<td style='padding:9px 10px;border:1px solid #0f172a;text-align:center'>{$totPax}</td>"
            . "<td style='padding:9px 10px;border:1px solid #0f172a;text-align:center'>{$totInt} / {$totExt}</td>"
            . "<td style='padding:9px 10px;border:1px solid #0f172a;text-align:center'>{$totPres}</td>"
            . "</tr>";

        $label = $dKey === 'CSE/IT/AI&ML/AI&DS' ? 'CSE & Allied (CSE / IT / AI&ML / AI&DS — Combined Events)' : $dKey;
        $nowStr = date('d M Y, h:i A');
        $portalUrl = 'https://gmrit.edu.in/stepcone/spocs';
        $html = "<div style='font-family:Segoe UI,Arial,sans-serif;max-width:680px;margin:0 auto;color:#0f172a'>"
            . "<div style='background:#0b1220;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0'>"
            . "<h2 style='margin:0;font-size:18px'>STEPCONE 2027 — Live Department Registration Counts</h2>"
            . "<p style='margin:4px 0 0;font-size:13px;color:#cbd5e1'>{$label} &bull; {$nowStr}</p>"
            . "</div>"
            . "<div style='border:1px solid #e2e8f0;border-top:0;padding:18px 22px;border-radius:0 0 10px 10px;background:#ffffff'>"
            . "<p style='margin:0 0 14px;font-size:14px'>Dear SPOC, here are the latest confirmed (paid) registration counts for your department events:</p>"
            . "<table style='width:100%;border-collapse:collapse;font-size:13px'>"
            . "<thead><tr style='background:#f1f5f9'>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0'>#</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0;text-align:left'>Event</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0'>Teams</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0'>Pax</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0'>Int / Ext</th>"
            . "<th style='padding:8px 10px;border:1px solid #e2e8f0'>Present</th>"
            . "</tr></thead><tbody>{$rowsHtml}</tbody></table>"
            . "<p style='margin:16px 0 0;font-size:13px'>View full participant lists &amp; unregistered GMRIT students anytime in the <a href='{$portalUrl}' style='color:#2563eb;font-weight:600'>SPOC Portal</a>.</p>"
            . "<p style='margin:10px 0 0;font-size:12px;color:#64748b'>For queries, contact <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a>.</p>"
            . "</div></div>";

        return [
            'dept' => $dKey,
            'label' => $label,
            'event_count' => count($evs),
            'teams' => $totTeams,
            'participants' => $totPax,
            'internal' => $totInt,
            'external' => $totExt,
            'present' => $totPres,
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
            'teams' => $rep['teams'],
            'participants' => $rep['participants'],
            'recipients' => $recs,
        ];
    }

    if ($preview) {
        echo json_encode([
            "status" => "success",
            "preview" => true,
            "missingEmail" => $missingEmail,
            "departments" => $summary,
        ]);
        exit();
    }

    if (!$recipientsByDept) {
        echo json_encode([
            "status" => "error",
            "message" => $missingEmail > 0
                ? "No active SPOCs with valid email addresses found for the selected department ({$missingEmail} missing email)."
                : "No active SPOCs found for the selected department.",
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
        $subject = "STEPCONE 2027 — {$rep['label']} Count Update ({$rep['teams']} teams / {$rep['participants']} pax)";
        if ($eventFilter !== '') {
            $subject = "STEPCONE 2027 — {$eventFilter} Count Update ({$rep['teams']} teams / {$rep['participants']} pax)";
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
                $m->AltBody = strip_tags(str_replace(['</tr>', '</p>', '</h2>'], "\n", $rep['html']));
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

    sc_pw_audit("SPOC_COUNT_MAIL group={$recipientGroup} dept={$normTarget}" . ($eventFilter !== '' ? " event={$eventFilter}" : '') . " sent={$sent} failed={$failed}");

    echo json_encode([
        "status" => $sent > 0 ? "success" : "error",
        "message" => "Count update mail finished: {$sent} sent" . ($failed > 0 ? ", {$failed} failed" : "") . ($missingEmail > 0 ? " ({$missingEmail} SPOC(s) skipped — no email)" : "") . ".",
        "sent" => $sent,
        "failed" => $failed,
        "missingEmail" => $missingEmail,
        "errors" => array_slice($errors, 0, 10),
    ]);
} catch (Throwable $e) {
    error_log('sc_spoc_count_mail: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not send SPOC count emails."]);
}
