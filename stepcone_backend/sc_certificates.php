<?php
// Admin-only Certificate Distribution API:
// - Manages certificate templates & layout placements
// - Lists attendance-eligible participants joined with issued certificates
// - Generates unique SC27-XXXX-XXXX IDs strictly for attended + paid rows and emails certificates
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/certificates.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('GET, POST', 'Content-Type, X-Admin-Token');

$db = sc_db();
sc_cert_ensure_tables($db);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string) ($_GET['action'] ?? ($_POST['action'] ?? ''));

if ($method === 'GET' && ($action === '' || $action === 'list_data')) {
    $tplRows = $db->query('SELECT * FROM `certificate_templates` ORDER BY `event_name` = "DEFAULT" DESC, `event_name` ASC')->fetchAll(PDO::FETCH_ASSOC);
    $templates = [];
    foreach ($tplRows as $tr) {
        $templates[$tr['event_name']] = sc_cert_format_tpl($tr);
    }
    if (!isset($templates['DEFAULT'])) {
        $templates['DEFAULT'] = sc_cert_default_template('DEFAULT');
    }

    // Check optional columns cleanly (`college` on non_gmrit)
    $ngCols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
    $collegeExpr = in_array('college', $ngCols, true)
        ? "CASE WHEN e.Affiliated = '1' THEN 'GMRIT, Rajam' ELSE COALESCE(NULLIF(n.college, ''), 'External Participant') END"
        : "CASE WHEN e.Affiliated = '1' THEN 'GMRIT, Rajam' ELSE 'External Participant' END";

    $sql = "
        SELECT
            e.id, e.Affiliated, e.Eventname, e.Teamname, e.name, e.email, e.mobile, e.teamId,
            e.amount, e.TransStatus, e.TransId, e.attended, e.attended_at,
            COALESCE(g.branch, n.branch, '') AS Branch,
            $collegeExpr AS College,
            c.cert_id, c.status AS cert_status, c.emailed_at, c.issued_at
        FROM `events` e
        LEFT JOIN `gmrit` g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email)) AND e.Affiliated = '1'
        LEFT JOIN `non_gmrit` n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email)) AND e.Affiliated = '0'
        LEFT JOIN `certificates` c ON c.event_row_id = e.id
        WHERE LOWER(TRIM(COALESCE(e.TransStatus, ''))) = 'success'
        ORDER BY e.Eventname ASC, e.attended DESC, e.id DESC
    ";
    $rows = $db->query($sql)->fetchAll(PDO::FETCH_ASSOC);

    Response::success('ok', [
        'templates' => $templates,
        'rows' => $rows,
    ]);
}

Response::requireMethod('POST');

if ($action === 'upload_bg') {
    $eventName = trim((string) ($_POST['event_name'] ?? 'DEFAULT'));
    if ($eventName === '') $eventName = 'DEFAULT';
    if (empty($_FILES['bg_file']) || !is_uploaded_file($_FILES['bg_file']['tmp_name'])) {
        Response::error('Please choose a PNG, JPG, or WEBP background image.');
    }
    $f = $_FILES['bg_file'];
    if ((int) ($f['size'] ?? 0) <= 0 || (int) $f['size'] > 8 * 1024 * 1024) {
        Response::error('Background image must be under 8 MB.');
    }
    $mime = @mime_content_type($f['tmp_name']) ?: '';
    $extMap = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'];
    if (!isset($extMap[$mime])) {
        Response::error('Only PNG, JPEG, and WEBP template backgrounds are supported.');
    }
    $dir = __DIR__ . '/upload/cert_templates';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents($ht, "php_flag engine off\nRemoveHandler .php\nOptions -Indexes\n");
    }
    $slug = preg_replace('/[^A-Za-z0-9_-]+/', '_', $eventName) ?: 'tpl';
    $filename = strtolower($slug) . '_' . date('YmdHis') . '.' . $extMap[$mime];
    if (!@move_uploaded_file($f['tmp_name'], $dir . '/' . $filename)) {
        Response::error('Could not save background image.');
    }
    $publicPath = '/stepcone/stepcone_backend/upload/cert_templates/' . $filename;
    sc_pw_audit('CERT_BG_UPLOAD event=' . $eventName);
    Response::success('Background image uploaded.', ['bg_image' => $publicPath]);
}

$in = Response::input();
if ($action === '') {
    $action = (string) ($in['action'] ?? '');
}

if ($action === 'save_template') {
    $ev = trim((string) ($in['event_name'] ?? 'DEFAULT')) ?: 'DEFAULT';
    $title = trim((string) ($in['title'] ?? 'CERTIFICATE OF PARTICIPATION'));
    $subtitle = trim((string) ($in['subtitle'] ?? 'IS PROUDLY PRESENTED TO'));
    $bodyText = trim((string) ($in['body_text'] ?? ''));
    if ($bodyText === '') {
        $bodyText = sc_cert_default_template($ev)['body_text'];
    }
    $accent = preg_match('/^#[0-9A-Fa-f]{3,8}$/', (string) ($in['accent_color'] ?? '')) ? $in['accent_color'] : '#1d6fb8';
    $secondary = preg_match('/^#[0-9A-Fa-f]{3,8}$/', (string) ($in['secondary_color'] ?? '')) ? $in['secondary_color'] : '#1a7a34';
    $bgImage = trim((string) ($in['bg_image'] ?? ''));
    $sigL = trim((string) ($in['signatory_left'] ?? 'Dr. B. V. Suresh, Convenor'));
    $sigR = trim((string) ($in['signatory_right'] ?? 'Dr. C. L. V. R. S. V. Prasad, Principal'));
    $layout = array_merge(sc_cert_default_layout(), is_array($in['layout'] ?? null) ? $in['layout'] : []);

    $sql = "INSERT INTO `certificate_templates`
        (event_name, title, subtitle, body_text, accent_color, secondary_color, bg_image, signatory_left, signatory_right, layout_json)
        VALUES (:ev, :ti, :sub, :body, :ac, :sc, :bg, :sl, :sr, :lj)
        ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            subtitle = VALUES(subtitle),
            body_text = VALUES(body_text),
            accent_color = VALUES(accent_color),
            secondary_color = VALUES(secondary_color),
            bg_image = VALUES(bg_image),
            signatory_left = VALUES(signatory_left),
            signatory_right = VALUES(signatory_right),
            layout_json = VALUES(layout_json)";
    $st = $db->prepare($sql);
    $st->execute([
        ':ev' => $ev,
        ':ti' => $title,
        ':sub' => $subtitle,
        ':body' => $bodyText,
        ':ac' => $accent,
        ':sc' => $secondary,
        ':bg' => $bgImage,
        ':sl' => $sigL,
        ':sr' => $sigR,
        ':lj' => json_encode($layout),
    ]);
    sc_pw_audit('CERT_TEMPLATE_SAVE event=' . $ev);
    Response::success('Certificate template saved.', ['template' => sc_cert_get_template($db, $ev)]);
}

if ($action === 'issue_send') {
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    if (!$ids) {
        Response::error('Select at least one attended participant row.');
    }
    $sendMail = array_key_exists('send_mail', $in) ? (bool) $in['send_mail'] : true;
    $imagesMap = is_array($in['images'] ?? null) ? $in['images'] : [];

    $phs = implode(',', array_fill(0, count($ids), '?'));
    $ngCols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
    $collegeExpr = in_array('college', $ngCols, true)
        ? "CASE WHEN e.Affiliated = '1' THEN 'GMRIT, Rajam' ELSE COALESCE(NULLIF(n.college, ''), 'External Participant') END"
        : "CASE WHEN e.Affiliated = '1' THEN 'GMRIT, Rajam' ELSE 'External Participant' END";

    $st = $db->prepare("
        SELECT e.id, e.Affiliated, e.Eventname, e.name, e.email, e.teamId, e.TransStatus, e.attended,
               COALESCE(g.branch, n.branch, '') AS Branch,
               $collegeExpr AS College
        FROM `events` e
        LEFT JOIN `gmrit` g ON LOWER(TRIM(e.email)) = LOWER(TRIM(g.email)) AND e.Affiliated = '1'
        LEFT JOIN `non_gmrit` n ON LOWER(TRIM(e.email)) = LOWER(TRIM(n.email)) AND e.Affiliated = '0'
        WHERE e.id IN ($phs)
    ");
    $st->execute($ids);
    $found = $st->fetchAll(PDO::FETCH_ASSOC);
    if (!$found) {
        Response::error('No matching event registrations found.');
    }

    // Strict constraint: ALL selected rows must be confirmed (paid) AND marked Present (attended = 1).
    foreach ($found as $row) {
        if (strtolower(trim((string) ($row['TransStatus'] ?? ''))) !== 'success') {
            Response::error('Certificate blocked: "' . ($row['name'] ?: $row['email']) . '" has not completed registration payment.');
        }
        if ((int) ($row['attended'] ?? 0) !== 1) {
            Response::error('Certificate blocked: "' . ($row['name'] ?: $row['email']) . '" is not marked Attended in ' . $row['Eventname'] . '. Mark attendance first.');
        }
    }

    $certDir = __DIR__ . '/upload/certificates';
    if (!is_dir($certDir)) @mkdir($certDir, 0750, true);
    $certHt = $certDir . '/.htaccess';
    if (!is_file($certHt)) {
        @file_put_contents($certHt, "php_flag engine off\nRemoveHandler .php\nOptions -Indexes\n");
    }

    $issued = 0;
    $emailed = 0;
    $mailErrors = [];
    $issuedList = [];

    foreach ($found as $row) {
        $evRowId = (int) $row['id'];
        $chk = $db->prepare('SELECT * FROM `certificates` WHERE `event_row_id` = :rid LIMIT 1');
        $chk->execute([':rid' => $evRowId]);
        $existing = $chk->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            $certId = (string) $existing['cert_id'];
            if (($existing['status'] ?? '') !== 'issued') {
                $db->prepare("UPDATE `certificates` SET status = 'issued', revoked_at = NULL, recipient_name = :rn, recipient_email = :re, branch = :br, college = :col WHERE id = :id")
                    ->execute([
                        ':rn' => (string) ($row['name'] ?: $row['email']),
                        ':re' => (string) $row['email'],
                        ':br' => (string) ($row['Branch'] ?? ''),
                        ':col' => (string) ($row['College'] ?? 'GMRIT'),
                        ':id' => (int) $existing['id'],
                    ]);
            }
        } else {
            $certId = sc_cert_generate_id($db);
            $ins = $db->prepare("INSERT INTO `certificates`
                (cert_id, event_row_id, Eventname, teamId, recipient_name, recipient_email, branch, college, status, issued_by)
                VALUES (:cid, :rid, :ev, :tid, :rn, :re, :br, :col, 'issued', 'admin')");
            $ins->execute([
                ':cid' => $certId,
                ':rid' => $evRowId,
                ':ev' => trim((string) $row['Eventname']),
                ':tid' => (string) ($row['teamId'] ?? ''),
                ':rn' => trim((string) ($row['name'] ?: $row['email'])),
                ':re' => trim((string) $row['email']),
                ':br' => trim((string) ($row['Branch'] ?? '')),
                ':col' => trim((string) ($row['College'] ?? 'GMRIT')),
            ]);
        }
        $issued++;

        // Optional canvas PNG binary passed by Admin Studio for direct email attachment
        $pngBinary = null;
        $rawImg = (string) ($imagesMap[(string) $evRowId] ?? '');
        if ($rawImg !== '' && preg_match('#^data:image/png;base64,(.+)$#', $rawImg, $m)) {
            $decoded = base64_decode($m[1], true);
            if ($decoded !== false && strlen($decoded) <= 4 * 1024 * 1024 && substr($decoded, 0, 8) === "\x89PNG\r\n\x1a\n") {
                $pngBinary = $decoded;
                $fileName = preg_replace('/[^A-Za-z0-9_-]+/', '', $certId) . '.png';
                if (@file_put_contents($certDir . '/' . $fileName, $decoded, LOCK_EX) !== false) {
                    $db->prepare('UPDATE `certificates` SET image_path = :p WHERE cert_id = :c')
                        ->execute([':p' => '/stepcone/stepcone_backend/upload/certificates/' . $fileName, ':c' => $certId]);
                }
            }
        }

        $certObj = [
            'cert_id' => $certId,
            'Eventname' => trim((string) $row['Eventname']),
            'recipient_name' => trim((string) ($row['name'] ?: $row['email'])),
            'recipient_email' => trim((string) $row['email']),
        ];
        $issuedList[] = ['event_row_id' => $evRowId, 'cert_id' => $certId];

        if ($sendMail) {
            try {
                if (sc_cert_send_email($certObj, $pngBinary)) {
                    $db->prepare('UPDATE `certificates` SET emailed_at = NOW() WHERE cert_id = :c')->execute([':c' => $certId]);
                    $emailed++;
                }
            } catch (Throwable $me) {
                $mailErrors[] = $certObj['recipient_email'] . ': ' . $me->getMessage();
            }
        }
    }

    sc_pw_audit("CERT_ISSUE count=$issued mailed=$emailed");
    Response::success('Certificates processed.', [
        'issued' => $issued,
        'emailed' => $emailed,
        'issued_list' => $issuedList,
        'mail_errors' => $mailErrors,
    ]);
}

if ($action === 'revoke' || $action === 'restore') {
    $certId = trim((string) ($in['cert_id'] ?? ''));
    if ($certId === '') Response::error('cert_id is required.');
    if ($action === 'revoke') {
        $st = $db->prepare("UPDATE `certificates` SET status = 'revoked', revoked_at = NOW() WHERE cert_id = :c LIMIT 1");
    } else {
        $st = $db->prepare("UPDATE `certificates` SET status = 'issued', revoked_at = NULL WHERE cert_id = :c LIMIT 1");
    }
    $st->execute([':c' => $certId]);
    if ($st->rowCount() === 0) Response::error('Certificate ID not found.');
    sc_pw_audit(strtoupper($action) . ' cert_id=' . $certId);
    Response::success($action === 'revoke' ? 'Certificate revoked.' : 'Certificate restored.', ['cert_id' => $certId]);
}

Response::error('Unknown certificate action.');
