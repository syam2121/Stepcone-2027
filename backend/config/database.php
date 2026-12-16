<?php
// Settings and database connections, in one place (moved here from db_conn.php, which now just includes this file).
// The values live in admin_api/config.php, which the web server refuses to serve. Change them there only.

function sc_conf(): array
{
    static $c = null;
    if ($c === null) {
        // test copy on a developer's computer: local_test/config.local.php (that folder is never uploaded)
        $local = dirname(__DIR__, 2) . '/local_test/config.local.php';
        $f = is_file($local) ? $local : dirname(__DIR__) . '/admin_api/config.php';
        $c = is_file($f) ? require $f : [];
    }
    return $c;
}

/**
 * Resolve the public base URL dynamically (honoring config site_url override,
 * reverse-proxy HTTPS headers, Host header, and /stepcone vs root mount).
 */
function sc_site_base_url(): string
{
    $c = sc_conf();
    if (!empty($c['site_url'])) {
        return rtrim((string) $c['site_url'], '/');
    }
    $cfHttps = isset($_SERVER['HTTP_CF_VISITOR']) && strpos((string) $_SERVER['HTTP_CF_VISITOR'], '"https"') !== false;
    $fwdHttps = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    $srvHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    $port443 = (string) ($_SERVER['SERVER_PORT'] ?? '') === '443';
    $scheme = ($cfHttps || $fwdHttps || $srvHttps || $port443) ? 'https' : 'http';
    $host = trim((string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'localhost'));
    if (strpos($host, ',') !== false) $host = trim(explode(',', $host)[0]);
    if ($host === '') $host = 'localhost';
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
    $pos = stripos($script, '/stepcone_backend');
    $mount = $pos !== false ? substr($script, 0, $pos) : '/stepcone';
    return rtrim("$scheme://$host$mount", '/');
}

function sc_pdo(): PDO
{
    $c = sc_conf();
    // persistent: the connection to the (remote) database is reused between requests instead of opened again each time
    $pdo = new PDO("mysql:host={$c['db_host']};" . (!empty($c['db_port']) ? "port={$c['db_port']};" : '') . "dbname={$c['db_name']};charset=utf8mb4", $c['db_user'], $c['db_pass'], [PDO::ATTR_PERSISTENT => true]);
    sc_install_once($pdo);   // first run on a new server: create the tables and load the student logins (once)
    return $pdo;
}

/** A PDO connection that throws on errors, as most endpoints want. */
function sc_db(): PDO
{
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    return $db;
}

/** @return mysqli|false */
function sc_mysqli()
{
    $c = sc_conf();
    if (!is_file(sc_install_marker())) { try { sc_pdo(); } catch (Throwable $e) { /* the mysqli connection below reports it */ } }
    return @mysqli_connect('p:' . $c['db_host'], $c['db_user'], $c['db_pass'], $c['db_name'], (int) ($c['db_port'] ?? 3306));
}

require_once __DIR__ . '/install.php';
require_once __DIR__ . '/mail.php';

// admin-panel data survives deployments (safe copy outside the website, restored automatically)
require_once dirname(__DIR__) . '/utils/persist.php';
sc_persist_tick();

// Website ON/OFF switch, third guard: while the admin has the website OFF, every backend endpoint answers with the
// same HTTP 500 page as the .htaccess rule (in case a host ignores that rule). Left open: the admin API (to turn the
// site back on) and the payment return pages (a payment started before the switch still gets recorded).
if (PHP_SAPI !== 'cli' && is_file(dirname(__DIR__) . '/admin_api/state/site_off.flag')) {
    $scPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
    if (!preg_match('#/admin_api/[^/]*$#i', $scPath)
        && !preg_match('#/(easebuzz|gr_payment|bulk_payment)_(success|failure)\.php$#i', $scPath)) {
        require dirname(__DIR__) . '/admin_api/site_off_500.php';
        exit;
    }
}
