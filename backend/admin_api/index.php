<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
cors($CFG);

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$ip = $_SERVER['REMOTE_ADDR'] ?? '0';

// ---- Public: Admin login ------------------------------------------------
if ($action === 'login') {
    if ($method !== 'POST') fail('POST required', 405);
    if (throttle_blocked($ip)) fail('Too many attempts. Try again in 15 minutes.', 429);
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $pass = (string) ($b['password'] ?? '');
    $isAdminOk = hash_equals(strtolower($CFG['admin_email']), $email)
        && password_verify($pass, $CFG['admin_hash']);
    if ($isAdminOk) {
        throttle_clear($ip);
        audit('LOGIN_OK');
        out(['ok' => true, 'role' => 'admin', 'token' => make_token($CFG['secret'], 7 * 86400, 'admin')]);
    }
    throttle_fail($ip);
    usleep(600000);
    audit('LOGIN_FAIL');
    fail('Invalid admin email or password', 401);
}

// ---- Public: Separate Treasurer login -----------------------------------
if ($action === 'treasurer_login') {
    if ($method !== 'POST') fail('POST required', 405);
    if (is_file(TREASURER_OFF_FILE)) {
        fail('Treasurer dashboard is currently turned off by Admin.', 403);
    }
    if (throttle_blocked($ip)) fail('Too many attempts. Try again in 15 minutes.', 429);
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $pass = (string) ($b['password'] ?? '');
    $tr = treasurer_auth_read();
    if (!$tr['enabled'] || $tr['username'] === '' || $tr['password_hash'] === '') {
        fail('Treasurer login is not configured yet. Ask Admin to set credentials in Portal Security.', 403);
    }
    $isTreasurerOk = hash_equals(strtolower($tr['username']), $email)
        && password_verify($pass, $tr['password_hash']);
    if ($isTreasurerOk) {
        throttle_clear($ip);
        audit('TREASURER_LOGIN_OK');
        out([
            'ok' => true,
            'role' => 'treasurer',
            'token' => make_token($CFG['secret'], 12 * 3600, 'treasurer', ['rev' => $tr['rev']]),
        ]);
    }
    throttle_fail($ip);
    usleep(600000);
    audit('TREASURER_LOGIN_FAIL');
    fail('Invalid treasurer username or password', 401);
}

// Public: is the treasurer dashboard turned on? (the /treasurer page shows a blank white page when it is off)
if ($action === 'treasurer_status') {
    $tr = treasurer_auth_read();
    out([
        'ok' => true,
        'treasurer_on' => !is_file(TREASURER_OFF_FILE),
        'treasurer_login_configured' => ($tr['enabled'] && $tr['password_hash'] !== ''),
    ]);
}

// Public: is the website switched on? index.html asks this on every load, so the site stops even on a host
// that ignores the .htaccess switch rule.
if ($action === 'site_status') {
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE)]);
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
        if (!is_dir(STATE_DIR)) @mkdir(STATE_DIR, 0750, true);
        if (@file_put_contents(FLAG_FILE, date('c')) === false) fail('Could not write switch file (check folder permissions)', 500);
    }
    audit('SITE ' . ($on ? 'ON' : 'OFF'));
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE)]);
}

// Proof for the app: the server opens its own home page and one backend file the way a visitor would and reports
// the HTTP codes. With the switch OFF both must be 500; with it ON the home page must be 200.
if ($action === 'site_verify') {
    $https = (($_SERVER['HTTPS'] ?? '') !== '' && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if (!preg_match('/^[A-Za-z0-9.-]+(:\d+)?$/', $host)) fail('Unknown host', 400);
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
    $base = preg_replace('#/stepcone_backend/admin_api/[^/]*$#', '', $script);
    $root = ($https ? 'https' : 'http') . '://' . $host . rtrim((string) $base, '/');
    $probe = static function (string $url): int {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_NOBODY => false, CURLOPT_TIMEOUT => 8,
                CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_FOLLOWLOCATION => false, CURLOPT_USERAGENT => 'StepconeAdmin-SiteCheck',
                CURLOPT_HTTPHEADER => ['Cache-Control: no-cache']]);
            curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            curl_close($ch);
            return $code;
        }
        $ctx = stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true, 'follow_location' => 0,
            'header' => "User-Agent: StepconeAdmin-SiteCheck\r\nCache-Control: no-cache\r\n"]]);
        @file_get_contents($url, false, $ctx, 0, 2048);
        $hdr = $http_response_header ?? [];
        return isset($hdr[0]) && preg_match('#\s(\d{3})\s#', $hdr[0] . ' ', $m) ? (int) $m[1] : 0;
    };
    $t = bin2hex(random_bytes(4));
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE),
        'home' => $probe($root . '/?sc_check=' . $t),
        'page' => $probe($root . '/events?sc_check=' . $t),
        'backend' => $probe($root . '/stepcone_backend/health.php?sc_check=' . $t)]);
}

if ($action === 'treasurer') {
    if ($method !== 'POST') fail('POST required', 405);
    $on = (bool) (body()['on'] ?? false);
    if ($on) {
        @unlink(TREASURER_OFF_FILE);
    } else {
        if (!is_dir(STATE_DIR)) @mkdir(STATE_DIR, 0750, true);
        if (@file_put_contents(TREASURER_OFF_FILE, date('c')) === false) fail('Could not write switch file (check folder permissions)', 500);
    }
    audit('TREASURER ' . ($on ? 'ON' : 'OFF'));
    out(['ok' => true, 'treasurer_on' => !is_file(TREASURER_OFF_FILE)]);
}

// ---- Department-wise event registration switches (live siteConfig.json) ---
function sc_load_site_cfg_doc(): array
{
    $override = __DIR__ . '/content/siteConfig.json';
    $fallback = dirname(__DIR__, 2) . '/Assets/siteConfig.json';
    $path = is_file($override) ? $override : (is_file($fallback) ? $fallback : '');
    $doc = ($path !== '') ? json_decode((string) @file_get_contents($path), true) : null;
    if (!is_array($doc)) $doc = [];
    if (!isset($doc['registrations']) || !is_array($doc['registrations'])) $doc['registrations'] = [];
    if (!isset($doc['registrations']['centralOpen'])) $doc['registrations']['centralOpen'] = true;
    if (!isset($doc['registrations']['generalOpen'])) $doc['registrations']['generalOpen'] = true;
    if (!isset($doc['registrations']['departmentsOpen']) || !is_array($doc['registrations']['departmentsOpen'])) {
        $doc['registrations']['departmentsOpen'] = [];
    }
    foreach (['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'] as $dk) {
        if (!array_key_exists($dk, $doc['registrations']['departmentsOpen'])) {
            $doc['registrations']['departmentsOpen'][$dk] = true;
        }
    }
    if (!isset($doc['registrations']['departmentErrors']) || !is_array($doc['registrations']['departmentErrors'])) {
        $doc['registrations']['departmentErrors'] = [];
    }
    return $doc;
}

if ($action === 'dept_gates_get') {
    $doc = sc_load_site_cfg_doc();
    $regs = $doc['registrations'];
    out([
        'ok' => true,
        'generalOpen' => (bool) ($regs['generalOpen'] ?? true),
        'centralOpen' => (bool) ($regs['centralOpen'] ?? true),
        'departmentsOpen' => $regs['departmentsOpen'],
        'departmentErrors' => (object) $regs['departmentErrors'],
    ]);
}

if ($action === 'dept_gates_set') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $key = strtoupper(trim((string) ($b['key'] ?? '')));
    $open = !empty($b['open']);
    $msg = trim((string) ($b['message'] ?? ''));

    $valid = ['CENTRAL', 'CSE_ALLIED', 'CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];
    if (!in_array($key, $valid, true)) fail('Unknown department key.');

    $doc = sc_load_site_cfg_doc();
    if ($key === 'CENTRAL') {
        $doc['registrations']['centralOpen'] = $open;
        if ($open) unset($doc['registrations']['departmentErrors']['CENTRAL']);
        elseif ($msg !== '') $doc['registrations']['departmentErrors']['CENTRAL'] = $msg;
    } elseif ($key === 'CSE_ALLIED') {
        foreach (['CSE', 'IT', 'AIML', 'AIDS'] as $dk) {
            $doc['registrations']['departmentsOpen'][$dk] = $open;
            if ($open) unset($doc['registrations']['departmentErrors'][$dk]);
            elseif ($msg !== '') $doc['registrations']['departmentErrors'][$dk] = $msg;
        }
        if ($open) unset($doc['registrations']['departmentErrors']['CSE_ALLIED']);
        elseif ($msg !== '') $doc['registrations']['departmentErrors']['CSE_ALLIED'] = $msg;
    } else {
        $doc['registrations']['departmentsOpen'][$key] = $open;
        if ($open) unset($doc['registrations']['departmentErrors'][$key]);
        elseif ($msg !== '') $doc['registrations']['departmentErrors'][$key] = $msg;
    }

    $dir = __DIR__ . '/content';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $target = $dir . '/siteConfig.json';
    $json = json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false || @file_put_contents($target, $json, LOCK_EX) === false) {
        fail('Could not save siteConfig.json (check folder permissions)', 500);
    }
    @unlink(STATE_DIR . '/availability_cache.json');
    audit("DEPT_GATE $key " . ($open ? 'OPEN' : 'STOP') . (!$open && $msg !== '' ? ' msg=' . substr($msg, 0, 80) : ''));

    $regs = $doc['registrations'];
    out([
        'ok' => true,
        'generalOpen' => (bool) ($regs['generalOpen'] ?? true),
        'centralOpen' => (bool) ($regs['centralOpen'] ?? true),
        'departmentsOpen' => $regs['departmentsOpen'],
        'departmentErrors' => (object) $regs['departmentErrors'],
    ]);
}

if ($action === 'audit_log') {
    $f = STATE_DIR . '/audit.log';
    $lines = is_file($f) ? (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [];
    $limit = max(100, min(1000, (int) ($_GET['limit'] ?? 500)));
    out(['ok' => true, 'lines' => array_reverse(array_slice($lines, -$limit)), 'total' => count($lines)]);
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
    out(['ok' => true, 'token' => make_token($newCfg['secret'], 7 * 86400, 'admin')]);
}

if ($action === 'treasurer_auth_get') {
    $tr = treasurer_auth_read();
    out([
        'ok' => true,
        'enabled' => $tr['enabled'],
        'username' => $tr['username'],
        'has_password' => ($tr['password_hash'] !== ''),
        'updated_at' => $tr['updated_at'],
    ]);
}

if ($action === 'treasurer_auth_save') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $cur = treasurer_auth_read();
    if (!empty($b['disable'])) {
        $next = [
            'enabled' => false,
            'username' => $cur['username'],
            'password_hash' => '',
            'rev' => $cur['rev'] + 1,
            'updated_at' => date('c'),
        ];
        if (!treasurer_auth_write($next)) fail('Could not save treasurer credentials', 500);
        audit('TREASURER_LOGIN_DISABLED');
        out(['ok' => true, 'enabled' => false, 'username' => $next['username'], 'has_password' => false, 'updated_at' => $next['updated_at']]);
    }
    $username = trim((string) ($b['username'] ?? $cur['username']));
    $newPass = (string) ($b['new_password'] ?? '');
    if (strlen($username) < 3) fail('Treasurer username/email must be at least 3 characters');
    if (strcasecmp($username, (string) $CFG['admin_email']) === 0) {
        fail('Treasurer username must be different from the Admin email');
    }
    $hash = $cur['password_hash'];
    $rev = $cur['rev'];
    if ($newPass !== '') {
        if (strlen($newPass) < 8) fail('Treasurer password must be at least 8 characters');
        $hash = password_hash($newPass, PASSWORD_BCRYPT, ['cost' => 12]);
        $rev++;
    } elseif ($hash === '') {
        fail('Enter a password (min 8 characters) to enable Treasurer login');
    } elseif (strtolower($username) !== strtolower($cur['username'])) {
        $rev++;
    }
    $next = [
        'enabled' => true,
        'username' => $username,
        'password_hash' => $hash,
        'rev' => $rev,
        'updated_at' => date('c'),
    ];
    if (!treasurer_auth_write($next)) fail('Could not save treasurer credentials', 500);
    audit('TREASURER_CREDENTIALS_UPDATED user=' . $username);
    out(['ok' => true, 'enabled' => true, 'username' => $next['username'], 'has_password' => true, 'updated_at' => $next['updated_at']]);
}

// Website content editor (events, prices, about pages). No database needed.
require __DIR__ . '/content.php';
if (handle_content_actions($action, $method)) exit;

// ---- Multi-SMTP Mail Pool management (rotate across multiple mails dynamically) ---
require_once dirname(__DIR__) . '/config/mail.php';

function admin_smtp_pool_summary(): array
{
    $accounts = sc_smtp_accounts(false);
    $usage = sc_smtp_usage_read();
    $now = time();
    $outAccounts = [];
    $enabledCount = 0;
    $sentTotal = 0;
    $capTotal = 0;
    foreach ($accounts as $a) {
        $u = $usage['accounts'][$a['key']] ?? [];
        $sent = (int) ($u['sent'] ?? 0);
        $failed = (int) ($u['failed'] ?? 0);
        $cool = (int) ($u['cooldown_until'] ?? 0);
        $limit = (int) ($a['daily_limit'] ?? 450);
        if (!empty($a['enabled'])) {
            $enabledCount++;
            $sentTotal += $sent;
            if ($limit > 0) $capTotal += $limit;
        }
        $p = (string) ($a['pass'] ?? '');
        $masked = $p !== '' ? str_repeat('*', max(4, strlen($p) - 4)) . substr($p, -4) : '';
        $status = empty($a['enabled']) ? 'disabled'
            : ($cool > $now ? 'cooldown'
            : (($limit > 0 && $sent >= $limit) ? 'limit_reached' : 'ready'));
        $outAccounts[] = [
            'id' => $a['id'],
            'key' => $a['key'],
            'label' => $a['label'],
            'transport' => $a['transport'] ?? 'smtp',
            'host' => $a['host'],
            'port' => $a['port'],
            'secure' => $a['secure'],
            'user' => $a['user'],
            'pass_masked' => $masked,
            'from' => $a['from'],
            'daily_limit' => $limit,
            'enabled' => (bool) $a['enabled'],
            'source' => $a['source'],
            'sent_today' => $sent,
            'failed_today' => $failed,
            'last_used' => (int) ($u['last_used'] ?? 0),
            'cooldown_until' => $cool,
            'last_error' => (string) ($u['last_error'] ?? ''),
            'status' => $status,
        ];
    }
    return [
        'date' => $usage['date'] ?? date('Y-m-d'),
        'enabled_count' => $enabledCount,
        'sent_today_total' => $sentTotal,
        'daily_capacity_total' => $capTotal,
        'accounts' => $outAccounts,
    ];
}

if ($action === 'smtp_pool_get') {
    out(['ok' => true] + admin_smtp_pool_summary());
}

if ($action === 'smtp_pool_save') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $op = trim((string) ($b['op'] ?? 'add'));
    $poolFile = sc_smtp_pool_path();
    $rawPool = is_file($poolFile) ? json_decode((string) @file_get_contents($poolFile), true) : null;
    $list = is_array($rawPool['accounts'] ?? null) ? $rawPool['accounts'] : (is_array($rawPool) ? $rawPool : []);

    if ($op === 'reset_usage') {
        @unlink(sc_smtp_usage_path());
        audit('SMTP_USAGE_RESET');
        out(['ok' => true] + admin_smtp_pool_summary());
    }

    if ($op === 'delete') {
        $id = trim((string) ($b['id'] ?? ''));
        if ($id === '') fail('Account id required');
        $list = array_values(array_filter($list, static fn($x) => ($x['id'] ?? '') !== $id));
        if (@file_put_contents($poolFile, json_encode(['accounts' => $list], JSON_PRETTY_PRINT), LOCK_EX) === false) {
            fail('Could not write smtp_pool.json', 500);
        }
        audit("SMTP_POOL_DELETE id=$id");
        out(['ok' => true] + admin_smtp_pool_summary());
    }

    if ($op === 'toggle') {
        $id = trim((string) ($b['id'] ?? ''));
        $enabled = !empty($b['enabled']);
        $found = false;
        foreach ($list as &$item) {
            if (($item['id'] ?? '') === $id) {
                $item['enabled'] = $enabled;
                $found = true;
                break;
            }
        }
        unset($item);
        if (!$found) {
            foreach (sc_smtp_accounts(false) as $a) {
                if ($a['id'] === $id) {
                    $a['enabled'] = $enabled;
                    $a['source'] = 'pool';
                    $list[] = $a;
                    $found = true;
                    break;
                }
            }
        }
        if (!$found) fail('SMTP account not found', 404);
        if (@file_put_contents($poolFile, json_encode(['accounts' => $list], JSON_PRETTY_PRINT), LOCK_EX) === false) {
            fail('Could not write smtp_pool.json', 500);
        }
        audit("SMTP_POOL_TOGGLE id=$id enabled=" . ($enabled ? '1' : '0'));
        out(['ok' => true] + admin_smtp_pool_summary());
    }

    if ($op === 'test_send') {
        // send one real test email from one chosen account (not the rotation), so a new Outlook / server-mail
        // sender can be checked before real emails depend on it
        $id = trim((string) ($b['id'] ?? ''));
        $to = trim((string) ($b['to'] ?? ''));
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('Enter the email address to send the test to.');
        $acct = null;
        foreach (sc_smtp_accounts(false) as $a) { if ($a['id'] === $id) { $acct = $a; break; } }
        if (!$acct) fail('Mail account not found', 404);
        sc_load_phpmailer();
        $m = new PHPMailer\PHPMailer\PHPMailer(true);
        try {
            sc_smtp_apply($m, $acct, 'STEPCONE 2027');
            $m->addAddress($to);
            $m->isHTML(true);
            $m->Subject = 'STEPCONE 2027 - test email from ' . $acct['user'];
            $m->Body = '<p>This is a test email from the STEPCONE 2027 admin panel.</p><p>Sender account: <strong>' . htmlspecialchars($acct['user']) . '</strong> ('
                . htmlspecialchars(($acct['transport'] ?? 'smtp') === 'phpmail' ? 'server mail' : $acct['host']) . ')</p><p>If you can read this, the account can send emails.</p>';
            $m->send();
            audit('SMTP_TEST_SEND ok user=' . $acct['user'] . ' to=' . $to);
            out(['ok' => true, 'message' => 'Test email sent from ' . $acct['user'] . ' to ' . $to . '. Check that inbox (and spam).']);
        } catch (Throwable $e) {
            $msg = substr(preg_replace('/\s+/', ' ', $e->getMessage() . ' ' . ($m->ErrorInfo ?? '')), 0, 300);
            audit('SMTP_TEST_SEND failed user=' . $acct['user']);
            out(['ok' => false, 'error' => 'Could not send from ' . $acct['user'] . ': ' . $msg]);
        }
    }

    if ($op === 'bulk_add') {
        $linesText = trim((string) ($b['lines'] ?? ''));
        if ($linesText === '') fail('Paste one account per line: email, app_password');
        $host = trim((string) ($b['host'] ?? 'smtp.gmail.com')) ?: 'smtp.gmail.com';
        $port = max(1, (int) ($b['port'] ?? 587));
        $secure = strtolower(trim((string) ($b['secure'] ?? ($port === 465 ? 'ssl' : 'tls'))));
        $dailyLimit = max(0, (int) ($b['daily_limit'] ?? 450));
        $added = 0;
        foreach (preg_split('/\r\n|\r|\n/', $linesText) as $ln) {
            $ln = trim($ln);
            if ($ln === '' || $ln[0] === '#') continue;
            $parts = preg_split('/\s*[,|;\t]\s*|\s{2,}/', $ln, 3);
            if (count($parts) < 2) {
                $parts = preg_split('/\s+/', $ln, 2);
            }
            $u = trim((string) ($parts[0] ?? ''));
            $p = trim((string) ($parts[1] ?? ''));
            if (stripos($host, 'gmail') !== false) $p = preg_replace('/\s+/', '', $p);
            if ($u === '' || !filter_var($u, FILTER_VALIDATE_EMAIL) || $p === '') continue;
            $id = substr(hash('sha256', $host . ':' . strtolower($u)), 0, 12);
            $replaced = false;
            foreach ($list as &$item) {
                if (strtolower(trim((string) ($item['user'] ?? ''))) === strtolower($u) && strtolower(trim((string) ($item['host'] ?? 'smtp.gmail.com'))) === strtolower($host)) {
                    $item['pass'] = $p;
                    $item['port'] = $port;
                    $item['secure'] = $secure;
                    $item['daily_limit'] = $dailyLimit;
                    $item['enabled'] = true;
                    $replaced = true;
                    break;
                }
            }
            unset($item);
            if (!$replaced) {
                $list[] = [
                    'id' => $id,
                    'label' => $u,
                    'host' => $host,
                    'port' => $port,
                    'secure' => $secure,
                    'user' => $u,
                    'pass' => $p,
                    'from' => $u,
                    'daily_limit' => $dailyLimit,
                    'enabled' => true,
                ];
            }
            $added++;
        }
        if ($added === 0) fail('No valid "email, app_password" lines found.');
        if (@file_put_contents($poolFile, json_encode(['accounts' => $list], JSON_PRETTY_PRINT), LOCK_EX) === false) {
            fail('Could not write smtp_pool.json', 500);
        }
        audit("SMTP_POOL_BULK_ADD count=$added");
        out(['ok' => true, 'added' => $added] + admin_smtp_pool_summary());
    }

    $user = trim((string) ($b['user'] ?? ''));
    $pass = trim((string) ($b['pass'] ?? ''));
    $transport = ($b['transport'] ?? 'smtp') === 'phpmail' ? 'phpmail' : 'smtp';
    $host = trim((string) ($b['host'] ?? 'smtp.gmail.com')) ?: 'smtp.gmail.com';
    $port = max(1, (int) ($b['port'] ?? 587));
    $secure = strtolower(trim((string) ($b['secure'] ?? ($port === 465 ? 'ssl' : 'tls'))));
    if (!in_array($secure, ['tls', 'ssl', ''], true)) $secure = 'tls';
    $from = trim((string) ($b['from'] ?? $user)) ?: $user;
    $label = trim((string) ($b['label'] ?? $user)) ?: $user;
    $dailyLimit = isset($b['daily_limit']) ? max(0, (int) $b['daily_limit']) : 450;
    $enabled = array_key_exists('enabled', $b) ? (bool) $b['enabled'] : true;
    $editId = trim((string) ($b['id'] ?? ''));

    if ($user === '' || !filter_var($user, FILTER_VALIDATE_EMAIL)) {
        fail('A valid sender email address is required.');
    }
    if (stripos($host, 'gmail') !== false && $pass !== '') {
        $pass = preg_replace('/\s+/', '', $pass);
    }

    $updated = false;
    if ($editId !== '') {
        foreach ($list as &$item) {
            if (($item['id'] ?? '') === $editId) {
                $item['label'] = $label;
                $item['host'] = $host;
                $item['port'] = $port;
                $item['secure'] = $secure;
                $item['user'] = $user;
                if ($pass !== '') $item['pass'] = $pass;
                $item['from'] = $from;
                $item['daily_limit'] = $dailyLimit;
                $item['enabled'] = $enabled;
                $item['transport'] = $transport;
                $updated = true;
                break;
            }
        }
        unset($item);
    }
    if (!$updated) {
        if ($pass === '') {
            foreach (sc_smtp_accounts(false) as $a) {
                if (($editId !== '' && $a['id'] === $editId) || strtolower($a['user']) === strtolower($user)) {
                    $pass = $a['pass'];
                    break;
                }
            }
        }
        if ($pass === '' && $transport !== 'phpmail') fail('Enter the password (Gmail: 16-character app password; Outlook: the account password or app password).');
        if ($transport === 'phpmail') { $host = 'server mail'; $port = 0; $secure = ''; $pass = ''; }
        $list[] = [
            'transport' => $transport,
            'id' => $editId !== '' ? $editId : substr(hash('sha256', ($transport === 'phpmail' ? 'phpmail' : $host) . ':' . strtolower($user)), 0, 12),
            'label' => $label,
            'host' => $host,
            'port' => $port,
            'secure' => $secure,
            'user' => $user,
            'pass' => $pass,
            'from' => $from,
            'daily_limit' => $dailyLimit,
            'enabled' => $enabled,
        ];
    }
    if (@file_put_contents($poolFile, json_encode(['accounts' => $list], JSON_PRETTY_PRINT), LOCK_EX) === false) {
        fail('Could not write smtp_pool.json', 500);
    }
    audit("SMTP_POOL_SAVE user=$user limit=$dailyLimit");
    out(['ok' => true] + admin_smtp_pool_summary());
}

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
        sc_load_phpmailer();
        try {
            $mail = new PHPMailer\PHPMailer\PHPMailer(true);
            $mail->addAddress($to);
            $mail->isHTML(true);
            $mail->CharSet = 'UTF-8';
            $mail->Subject = 'Response from STEPCONE Team';
            $uHtml = htmlspecialchars((string) ($row['username'] ?? 'Participant'), ENT_QUOTES, 'UTF-8');
            $qHtml = htmlspecialchars((string) ($row['query'] ?? ''), ENT_QUOTES, 'UTF-8');
            $rHtml = nl2br(htmlspecialchars($reply, ENT_QUOTES, 'UTF-8'));
            $mail->Body = "<p>Dear <strong>$uHtml</strong>,</p><p><strong>Your Query:</strong> $qHtml</p><p><strong>Our Reply:</strong> $rHtml</p><p>Best regards,<br><strong>StepCone Team</strong><br>Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p>";
            $mail->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027 Enquiries');
            if ((strpos($to, '@gmrit.edu.in') !== false || strpos($to, '@gmritdu.edu.in') !== false) && !empty($CFG['smtp_outlook_user'])) {
                try {
                    $mail->isSMTP();
                    $mail->SMTPAuth = true;
                    $mail->SMTPSecure = 'tls';
                    $mail->Port = 587;
                    $mail->Host = 'smtp-mail.outlook.com';
                    $mail->Username = $CFG['smtp_outlook_user'];
                    $mail->Password = $CFG['smtp_outlook_pass'] ?? '';
                    $mail->setFrom($CFG['smtp_outlook_user'] ?: 'stepcone@gmritdu.edu.in', 'StepCone Team');
                    $emailSent = $mail->send();
                } catch (Throwable $oe) {
                    $emailSent = sc_smtp_send($mail, 'StepCone Team');
                }
            } else {
                $emailSent = sc_smtp_send($mail, 'StepCone Team');
            }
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
