<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
cors($CFG);

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$ip = $_SERVER['REMOTE_ADDR'] ?? '0';

// ---- Public: login ------------------------------------------------------
if ($action === 'login') {
    if ($method !== 'POST') fail('POST required', 405);
    if (throttle_blocked($ip)) fail('Too many attempts. Try again in 15 minutes.', 429);
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $pass = (string) ($b['password'] ?? '');
    $ok = hash_equals(strtolower($CFG['admin_email']), $email)
        && password_verify($pass, $CFG['admin_hash']);
    if (!$ok) {
        throttle_fail($ip);
        usleep(600000);
        audit('LOGIN_FAIL');
        fail('Invalid email or password', 401);
    }
    throttle_clear($ip);
    audit('LOGIN_OK');
    out(['ok' => true, 'token' => make_token($CFG['secret'], 7 * 86400)]);
}

// Public: is the treasurer dashboard turned on? (the /treasurer page shows a blank white page when it is off)
if ($action === 'treasurer_status') {
    out(['ok' => true, 'treasurer_on' => !is_file(TREASURER_OFF_FILE)]);
}

// ---- Everything below needs a valid token ------------------------------
require_auth($CFG);

if ($action === 'status') {
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE), 'treasurer_on' => !is_file(TREASURER_OFF_FILE)]);
}

if ($action === 'site') {
    if ($method !== 'POST') fail('POST required', 405);
    $on = (bool) (body()['on'] ?? false);
    if ($on) {
        @unlink(FLAG_FILE);
    } else {
        if (@file_put_contents(FLAG_FILE, date('c')) === false) fail('Could not write switch file (check folder permissions)', 500);
    }
    audit('SITE ' . ($on ? 'ON' : 'OFF'));
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE)]);
}

if ($action === 'treasurer') {
    if ($method !== 'POST') fail('POST required', 405);
    $on = (bool) (body()['on'] ?? false);
    if ($on) {
        @unlink(TREASURER_OFF_FILE);
    } else {
        if (@file_put_contents(TREASURER_OFF_FILE, date('c')) === false) fail('Could not write switch file (check folder permissions)', 500);
    }
    audit('TREASURER ' . ($on ? 'ON' : 'OFF'));
    out(['ok' => true, 'treasurer_on' => !is_file(TREASURER_OFF_FILE)]);
}

if ($action === 'audit_log') {
    $f = STATE_DIR . '/audit.log';
    $lines = is_file($f) ? (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [];
    out(['ok' => true, 'lines' => array_reverse(array_slice($lines, -100))]);
}

if ($action === 'change_admin_password') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $cur = (string) ($b['current_password'] ?? '');
    $next = (string) ($b['new_password'] ?? '');
    if (!password_verify($cur, $CFG['admin_hash'])) fail('Current admin password is incorrect', 403);
    if (strlen($next) < 8) fail('New admin password must be at least 8 characters');
    $newCfg = $CFG;
    $newCfg['admin_hash'] = password_hash($next, PASSWORD_BCRYPT, ['cost' => 12]);
    $cfgPath = __DIR__ . '/config.php';
    $phpOut = "<?php\nreturn " . var_export($newCfg, true) . ";\n";
    if (@file_put_contents($cfgPath, $phpOut, LOCK_EX) === false) fail('Could not write config.php', 500);
    audit('ADMIN_PASSWORD_CHANGED');
    out(['ok' => true, 'token' => make_token($newCfg['secret'], 7 * 86400)]);
}

// Website content editor (events, prices, about pages). No database needed.
require __DIR__ . '/content.php';
if (handle_content_actions($action, $method)) exit;

$pdo = db($CFG);

if ($action === 'tables') {
    $res = [];
    foreach (all_tables($pdo) as $t) {
        $n = (int) $pdo->query('SELECT COUNT(*) FROM ' . q($t))->fetchColumn();
        $res[] = ['name' => $t, 'rows' => $n];
    }
    out(['ok' => true, 'tables' => $res]);
}

if ($action === 'rows') {
    $t = valid_table($pdo, (string) ($_GET['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    $vis = array_values(array_filter($meta['cols'], fn($c) => !is_secret_col($c)));
    if (!$vis) fail('No visible columns');
    $limit = max(1, min(100, (int) ($_GET['limit'] ?? 25)));
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $search = trim((string) ($_GET['q'] ?? ''));

    $conds = [];
    $params = [];
    if ($search !== '') {
        $conds[] = "CONCAT_WS(' ', " . implode(',', array_map('q', $vis)) . ') LIKE :q';
        $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
    }
    // optional equality filter, e.g. table=events&fcol=Eventname&fval=Robo Race
    $fcol = (string) ($_GET['fcol'] ?? '');
    if ($fcol !== '') {
        if (!in_array($fcol, $vis, true)) fail('Unknown filter column');
        $conds[] = q($fcol) . ' = :f';
        $params[':f'] = (string) ($_GET['fval'] ?? '');
    }
    $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM ' . q($t) . $where);
    $stmt->execute($params);
    $total = (int) $stmt->fetchColumn();

    $order = $meta['pk'] ? ' ORDER BY ' . q($meta['pk']) . ' DESC' : '';
    $sql = 'SELECT ' . implode(',', array_map('q', $vis)) . ' FROM ' . q($t) . $where . $order
        . ' LIMIT ' . $limit . ' OFFSET ' . (($page - 1) * $limit);
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    out([
        'ok' => true, 'columns' => $vis, 'pk' => $meta['pk'],
        'editable' => $meta['pk'] !== null,
        'rows' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit,
    ]);
}

if ($action === 'update') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $t = valid_table($pdo, (string) ($b['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    if ($meta['pk'] === null) fail('This table has no single primary key; editing is disabled');
    $fields = $b['fields'] ?? null;
    if (!is_array($fields) || !$fields) fail('No fields to update');
    $sets = [];
    $params = [];
    $i = 0;
    foreach ($fields as $col => $val) {
        if (!in_array($col, $meta['cols'], true) || $col === $meta['pk'] || is_secret_col($col)) {
            fail('Field not editable: ' . $col);
        }
        if (is_array($val)) fail('Invalid value for ' . $col);
        $sets[] = q($col) . ' = :v' . $i;
        $params[':v' . $i++] = $val;
    }
    $params[':id'] = $b['id'] ?? null;
    // Sync guard: the app sends the values it last saw; refuse if someone changed them since.
    if (isset($b['expected']) && is_array($b['expected'])) {
        $cur = $pdo->prepare('SELECT * FROM ' . q($t) . ' WHERE ' . q($meta['pk']) . ' = :id');
        $cur->execute([':id' => $b['id'] ?? null]);
        $now = $cur->fetch();
        if (!$now) fail('This record no longer exists. Refresh and try again.', 409);
        foreach ($fields as $col => $_) {
            if (array_key_exists($col, $b['expected']) && (string) ($now[$col] ?? '') !== (string) $b['expected'][$col]) {
                fail('This record was changed by someone else (' . $col . '). Refresh to see the latest values.', 409);
            }
        }
    }
    try {
        $stmt = $pdo->prepare('UPDATE ' . q($t) . ' SET ' . implode(',', $sets) . ' WHERE ' . q($meta['pk']) . ' = :id LIMIT 1');
        $stmt->execute($params);
    } catch (PDOException $e) {
        error_log('admin_api update failed: ' . $e->getMessage());
        fail('Update rejected by the database (check the value types)');
    }
    audit("UPDATE $t id=" . json_encode($b['id'] ?? null) . ' fields=' . implode(',', array_keys($fields)));
    out(['ok' => true, 'changed' => $stmt->rowCount()]);
}

if ($action === 'delete') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $t = valid_table($pdo, (string) ($b['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    if ($meta['pk'] === null) fail('This table has no single primary key; deleting is disabled');
    $stmt = $pdo->prepare('DELETE FROM ' . q($t) . ' WHERE ' . q($meta['pk']) . ' = :id LIMIT 1');
    $stmt->execute([':id' => $b['id'] ?? null]);
    audit("DELETE $t id=" . json_encode($b['id'] ?? null));
    out(['ok' => true, 'deleted' => $stmt->rowCount()]);
}

if ($action === 'export') {
    $t = valid_table($pdo, (string) ($_GET['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    $vis = array_values(array_filter($meta['cols'], fn($c) => !is_secret_col($c)));
    $ewhere = '';
    $eparams = [];
    $fcol = (string) ($_GET['fcol'] ?? '');
    if ($fcol !== '') {
        if (!in_array($fcol, $vis, true)) fail('Unknown filter column');
        $ewhere = ' WHERE ' . q($fcol) . ' = :f';
        $eparams[':f'] = (string) ($_GET['fval'] ?? '');
    }
    $stmt = $pdo->prepare('SELECT ' . implode(',', array_map('q', $vis)) . ' FROM ' . q($t) . $ewhere);
    $stmt->execute($eparams);
    audit("EXPORT $t" . ($fcol !== '' ? " $fcol=" . ($_GET['fval'] ?? '') : ''));
    csv_download($t . ($fcol !== '' ? '_' . ($_GET['fval'] ?? '') : ''), $vis, $stmt);
}

// ---- Help Desk queries for Control Centre / admin app -----------------
if ($action === 'queries_list') {
    $filter = strtolower(trim((string) ($_GET['filter'] ?? 'all')));
    $where = '';
    if ($filter === 'open' || $filter === 'pending') {
        $where = " WHERE `status` = '0'";
    } elseif ($filter === 'resolved' || $filter === 'done') {
        $where = " WHERE `status` = '1'";
    }
    $rows = $pdo->query("SELECT * FROM `queries`" . $where . " ORDER BY `status` ASC, `id` DESC")->fetchAll();
    out(['ok' => true, 'queries' => $rows]);
}

if ($action === 'query_reply') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $id = (int) ($b['id'] ?? 0);
    $reply = trim((string) ($b['reply'] ?? ''));
    if ($id <= 0 || $reply === '') fail('id and reply are required');

    $st = $pdo->prepare('SELECT * FROM `queries` WHERE `id` = :id LIMIT 1');
    $st->execute([':id' => $id]);
    $row = $st->fetch();
    if (!$row) fail('Query not found', 404);

    $cols = array_column($pdo->query('SHOW COLUMNS FROM `queries`')->fetchAll(), 'Field');
    $sets = ["`status` = '1'"];
    $params = [':id' => $id];
    if (in_array('reply_text', $cols, true)) {
        $sets[] = '`reply_text` = :rt';
        $params[':rt'] = $reply;
    }
    if (in_array('replied_at', $cols, true)) {
        $sets[] = '`replied_at` = NOW()';
    }
    $pdo->prepare('UPDATE `queries` SET ' . implode(', ', $sets) . ' WHERE `id` = :id LIMIT 1')->execute($params);

    $emailSent = false;
    $to = trim((string) ($row['email'] ?? ''));
    if ($to !== '' && is_file(dirname(__DIR__) . '/phpmailer/src/PHPMailer.php')) {
        require_once dirname(__DIR__) . '/phpmailer/src/Exception.php';
        require_once dirname(__DIR__) . '/phpmailer/src/PHPMailer.php';
        require_once dirname(__DIR__) . '/phpmailer/src/SMTP.php';
        try {
            $mail = new PHPMailer\PHPMailer\PHPMailer(true);
            $mail->isSMTP();
            $mail->SMTPAuth = true;
            $mail->SMTPSecure = 'tls';
            $mail->Port = 587;
            if ((strpos($to, '@gmrit.edu.in') !== false || strpos($to, '@gmritdu.edu.in') !== false) && !empty($CFG['smtp_outlook_user'])) {
                $mail->Host = 'smtp-mail.outlook.com';
                $mail->Username = $CFG['smtp_outlook_user'];
                $mail->Password = $CFG['smtp_outlook_pass'] ?? '';
                $mail->setFrom('stepcone@gmrit.edu.in', 'StepCone Team');
            } else {
                $mail->Host = $CFG['smtp_host'] ?? 'smtp.gmail.com';
                if (!empty($CFG['smtp_port'])) {
                    $mail->Port = (int) $CFG['smtp_port'];
                    $mail->SMTPAuth = false;
                    $mail->SMTPSecure = '';
                    $mail->SMTPAutoTLS = false;
                }
                $mail->Username = $CFG['smtp_user'] ?? '';
                $mail->Password = $CFG['smtp_pass'] ?? '';
                $mail->setFrom($CFG['smtp_from'] ?? ($CFG['smtp_user'] ?? ''), 'StepCone Team');
            }
            $mail->addAddress($to);
            $mail->isHTML(true);
            $mail->Subject = 'Response from STEPCONE Team';
            $uHtml = htmlspecialchars((string) ($row['username'] ?? 'Participant'), ENT_QUOTES, 'UTF-8');
            $qHtml = htmlspecialchars((string) ($row['query'] ?? ''), ENT_QUOTES, 'UTF-8');
            $rHtml = nl2br(htmlspecialchars($reply, ENT_QUOTES, 'UTF-8'));
            $mail->Body = "<p>Dear <strong>$uHtml</strong>,</p><p><strong>Your Query:</strong> $qHtml</p><p><strong>Our Reply:</strong> $rHtml</p><p>Best regards,<br><strong>StepCone Team</strong></p>";
            $emailSent = $mail->send();
        } catch (Throwable $e) {
            error_log('admin_api query_reply mail: ' . $e->getMessage());
        }
    }

    audit("QUERY_REPLY id=$id mail=" . ($emailSent ? 'sent' : 'skipped'));
    out(['ok' => true, 'emailSent' => $emailSent]);
}

// Student-council referrals (members, codes, PINs, targets, referred sign-ups)
require __DIR__ . '/referrals.php';
if (handle_referral_actions($action, $method, $pdo)) exit;

// Event-wise, team and bulk-registration actions
require __DIR__ . '/events.php';
if (handle_events_actions($action, $method, $pdo)) exit;

fail('Unknown action', 404);
