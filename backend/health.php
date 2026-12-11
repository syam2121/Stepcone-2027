<?php
// Health check for uptime monitors (UptimeRobot, Better Stack, a cron + curl ...).
//   GET /stepcone/stepcone_backend/health.php          -> 200 {"status":"ok"}  or  503 {"status":"degraded"}   (no details to the public)
//   same URL with the admin token in X-Admin-Token     -> also shows what was checked, disk space, last backup, today's mail counts
// "degraded" means: the database does not answer, the state folder is not writable, or the disk is almost full (under 2%).
// With the admin token and ?smtp=1 it also tries each configured mail account (connect and sign in) and says why one fails.
require_once __DIR__ . '/config/database.php';

header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors', '0');

$state = __DIR__ . '/admin_api/state';
$checks = [];
$warnings = [];

// database
$t = microtime(true);
try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->query('SELECT 1')->fetchColumn();
    $checks['database'] = ['ok' => true, 'ms' => (int) round((microtime(true) - $t) * 1000)];
    // server setting that decides whether reused connections could read old data (the code switches it on per request)
    try {
        $checks['database']['server_autocommit'] = (int) $db->query('SELECT @@GLOBAL.autocommit')->fetchColumn();
        $checks['database']['session_autocommit'] = (int) $db->query('SELECT @@SESSION.autocommit')->fetchColumn();
    } catch (Throwable $e) { /* not important enough to fail the check */ }
} catch (Throwable $e) {
    error_log('health: database: ' . $e->getMessage());
    $checks['database'] = ['ok' => false];
}

// the folder where the switch, logs, reset links and limits are kept
$checks['state_writable'] = ['ok' => is_dir($state) && is_writable($state)];

// disk
$free = @disk_free_space(__DIR__);
$total = @disk_total_space(__DIR__);
$freePct = ($free && $total) ? round($free / $total * 100, 1) : null;
// a shared server reports the whole machine's disk, so only a nearly full disk counts as a failure; under 10% is a warning
$checks['disk'] = ['ok' => $freePct === null || $freePct >= 2, 'free_percent' => $freePct];

$ok = $checks['database']['ok'] && $checks['state_writable']['ok'] && $checks['disk']['ok'];

// extra information only for a signed-in admin
$detail = !empty($_SERVER['HTTP_X_ADMIN_TOKEN']);
if ($detail) {
    require __DIR__ . '/admin_guard.php';          // refuses (401) when the token is not a valid admin token
    $last = json_decode((string) @file_get_contents($state . '/last_backup.json'), true);
    $backup = null;
    if (is_array($last) && !empty($last['time'])) {
        $age = (int) round((time() - $last['time']) / 3600, 0);
        $backup = ['file' => $last['file'] ?? null, 'hours_ago' => $age, 'kb' => (int) round(($last['bytes'] ?? 0) / 1024)];
        if ($age > 36) $warnings[] = "The last database backup is $age hours old.";
    } else {
        $warnings[] = 'No database backup has been recorded yet (run ops/backup.php).';
    }
    if ($freePct !== null && $freePct < 20 && $freePct >= 2) $warnings[] = "The server disk is $freePct% free (this is the whole server, not only this site).";
    $stats = json_decode((string) @file_get_contents($state . '/mail_stats.json'), true);
    $today = is_array($stats) ? ($stats[date('Y-m-d')] ?? []) : [];
    if (($today['otp_failed'] ?? 0) > 0) $warnings[] = ($today['otp_failed']) . ' OTP email(s) failed to send today.';
}

// mail test (admin only): can this server reach the mail account and sign in?
$smtpReport = null;
if ($detail && isset($_GET['smtp'])) {
    sc_load_phpmailer();
    $conf = sc_conf();
    $smtpReport = ['ports' => [], 'accounts' => []];
    foreach ([['smtp.gmail.com', 587], ['smtp.gmail.com', 465], ['smtp.office365.com', 587]] as [$h, $p]) {
        $errno = 0; $errstr = '';
        $fp = @fsockopen($h, $p, $errno, $errstr, 6);
        $smtpReport['ports']["$h:$p"] = $fp ? 'reachable' : ('blocked or unreachable' . ($errstr ? " ($errstr)" : ''));
        if ($fp) fclose($fp);
    }
    $accounts = ['main' => [$conf['smtp_host'] ?? 'smtp.gmail.com', 587, 'tls', $conf['smtp_user'] ?? '', $conf['smtp_pass'] ?? '']];
    if (!empty($conf['smtp2_host'])) $accounts['backup'] = [$conf['smtp2_host'], (int) ($conf['smtp2_port'] ?? 587), ($conf['smtp2_secure'] ?? 'tls'), $conf['smtp2_user'] ?? '', $conf['smtp2_pass'] ?? ''];
    if (!empty($conf['smtp_outlook_user']) && !empty($conf['smtp_outlook_pass'])) {   // the college mailbox, if it is in the settings
        $accounts['college'] = ['smtp.office365.com', 587, 'tls', $conf['smtp_outlook_user'], $conf['smtp_outlook_pass']];
    }
    foreach ($accounts as $name => [$host, $port, $secure, $user, $pass]) {
        $m = new PHPMailer\PHPMailer\PHPMailer(true);
        try {
            $m->isSMTP(); $m->Host = $host; $m->Port = $port; $m->SMTPSecure = $secure; $m->SMTPAuth = true;
            $m->Username = $user; $m->Password = $pass; $m->Timeout = 12;
            $m->smtpConnect();
            $m->smtpClose();
            $smtpReport['accounts'][$name] = "signed in OK as $user";
        } catch (Throwable $e) {
            $smtpReport['accounts'][$name] = 'FAILED for ' . $user . ': ' . substr(preg_replace('/\s+/', ' ', $e->getMessage()), 0, 220);
        }
    }
}

http_response_code($ok ? 200 : 503);
$out = ['status' => $ok ? 'ok' : 'degraded'];
if ($detail) {
    $out += ['checks' => $checks, 'last_backup' => $backup, 'mail_today' => $today, 'site_on' => !is_file($state . '/site_off.flag'),
        'php' => PHP_VERSION, 'time' => date('c'), 'warnings' => $warnings];
    if ($smtpReport) $out['mail_test'] = $smtpReport;
}
echo json_encode($out);
