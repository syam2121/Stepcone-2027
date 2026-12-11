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
    // A reused (persistent) connection can still hold a read snapshot from an earlier request when the server runs
    // with autocommit off: the admin panel and profile then keep seeing old data (new payments, edits made in
    // phpMyAdmin). End any such snapshot and switch autocommit on, so every request reads the current data.
    sc_fresh_session($pdo);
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
    $link = @mysqli_connect('p:' . $c['db_host'], $c['db_user'], $c['db_pass'], $c['db_name'], (int) ($c['db_port'] ?? 3306));
    if ($link) {
        // same as sc_fresh_session(): no stale snapshot left over from an earlier request on this reused connection
        @mysqli_query($link, 'COMMIT');
        @mysqli_autocommit($link, true);
    }
    return $link;
}

/** Ends any transaction left open on a reused connection and turns autocommit on (see sc_pdo). */
function sc_fresh_session(PDO $pdo): void
{
    try {
        $pdo->exec('COMMIT');
        $pdo->exec('SET SESSION autocommit = 1');
    } catch (Throwable $e) {
        error_log('sc_fresh_session: ' . $e->getMessage());
    }
}

require_once __DIR__ . '/install.php';
require_once __DIR__ . '/mail.php';
