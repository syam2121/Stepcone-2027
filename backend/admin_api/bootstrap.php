<?php
declare(strict_types=1);

// ---- Shared helpers for the admin API ----------------------------------

$localCfg = dirname(__DIR__, 2) . '/local_test/config.local.php';
$cfgFile = is_file($localCfg) ? $localCfg : __DIR__ . '/config.php';
if (!is_file($cfgFile)) {
    http_response_code(503);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Admin API is not configured. Run: php setup.php <email> <password>']);
    exit;
}
$CFG = require $cfgFile;

const STATE_DIR = __DIR__ . '/state';
const FLAG_FILE = STATE_DIR . '/site_off.flag';
const TREASURER_OFF_FILE = STATE_DIR . '/treasurer_off.flag';   // present = the treasurer dashboard is turned off
const TREASURER_AUTH_FILE = STATE_DIR . '/treasurer_auth.json'; // separate treasurer login credentials (managed via Admin Panel)

function cors(array $cfg): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $reqHost = explode(':', (string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? ''))[0];
    $oriHost = $origin !== '' ? (string) (parse_url($origin, PHP_URL_HOST) ?? '') : '';
    $allowed = array_merge(
        ['https://localhost', 'capacitor://localhost', 'ionic://localhost'],
        $cfg['allowed_origins'] ?? []
    );
    if ($origin !== '' && (
        in_array($origin, $allowed, true) ||
        ($reqHost !== '' && strcasecmp($oriHost, $reqHost) === 0) ||
        preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)
    )) {
        header("Access-Control-Allow-Origin: $origin");
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Headers: Content-Type, X-Admin-Token');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Max-Age: 600');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function out($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function fail(string $msg, int $code = 400): void
{
    out(['ok' => false, 'error' => $msg], $code);
}

function body(): array
{
    $raw = file_get_contents('php://input');
    $j = json_decode($raw ?: '', true);
    return is_array($j) ? $j : [];
}

// ---- Tokens (HMAC-signed, no sessions/cookies needed) -------------------

function b64u(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64u_dec(string $s): string
{
    return (string) base64_decode(strtr($s, '-_', '+/'));
}

function make_token(string $secret, int $ttl, string $sub = 'admin', array $extra = []): string
{
    $claims = array_merge($extra, ['sub' => $sub, 'exp' => time() + $ttl]);
    $p = b64u(json_encode($claims));
    return $p . '.' . b64u(hash_hmac('sha256', $p, $secret, true));
}

function treasurer_auth_read(): array
{
    if (!is_file(TREASURER_AUTH_FILE)) {
        return ['enabled' => false, 'username' => '', 'password_hash' => '', 'rev' => 1, 'updated_at' => ''];
    }
    $d = json_decode((string) @file_get_contents(TREASURER_AUTH_FILE), true);
    if (!is_array($d)) {
        return ['enabled' => false, 'username' => '', 'password_hash' => '', 'rev' => 1, 'updated_at' => ''];
    }
    return [
        'enabled' => !empty($d['enabled']),
        'username' => trim((string) ($d['username'] ?? '')),
        'password_hash' => (string) ($d['password_hash'] ?? ''),
        'rev' => max(1, (int) ($d['rev'] ?? 1)),
        'updated_at' => (string) ($d['updated_at'] ?? ''),
    ];
}

function treasurer_auth_write(array $data): bool
{
    if (!is_dir(STATE_DIR) && !@mkdir(STATE_DIR, 0750, true)) {
        return false;
    }
    $tmp = TREASURER_AUTH_FILE . '.tmp' . bin2hex(random_bytes(3));
    if (@file_put_contents($tmp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX) === false) {
        @unlink($tmp);
        return false;
    }
    if (!@rename($tmp, TREASURER_AUTH_FILE)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

function require_auth(array $cfg, array $allowedSubs = ['admin']): array
{
    $tok = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
    $parts = explode('.', $tok);
    if (count($parts) !== 2) {
        fail('Not authorised', 401);
    }
    $good = b64u(hash_hmac('sha256', $parts[0], $cfg['secret'], true));
    if (!hash_equals($good, $parts[1])) {
        fail('Not authorised', 401);
    }
    $p = json_decode(b64u_dec($parts[0]), true);
    if (!is_array($p) || ($p['exp'] ?? 0) < time()) {
        fail('Session expired', 401);
    }
    $sub = (string) ($p['sub'] ?? '');
    if (!in_array($sub, $allowedSubs, true)) {
        fail('Not authorised', 401);   // coordinator / restricted tokens cannot call higher endpoints
    }
    if ($sub === 'treasurer') {
        if (is_file(TREASURER_OFF_FILE)) {
            fail('Treasurer dashboard is turned off', 403);
        }
        $tr = treasurer_auth_read();
        if (!$tr['enabled'] || $tr['password_hash'] === '' || (int) ($p['rev'] ?? 0) !== (int) $tr['rev']) {
            fail('Session expired. Please sign in again.', 401);
        }
    }
    return $p;
}

// ---- Login throttling (5 failures / 15 min per IP) ----------------------

function throttle_file(): string
{
    return STATE_DIR . '/login_attempts.json';
}

function throttle_load(): array
{
    $d = json_decode((string) @file_get_contents(throttle_file()), true);
    return is_array($d) ? $d : [];
}

function throttle_blocked(string $ip): bool
{
    $d = throttle_load();
    $recent = array_filter($d[$ip] ?? [], fn($t) => $t > time() - 900);
    return count($recent) >= 5;
}

function throttle_fail(string $ip): void
{
    $d = throttle_load();
    $d[$ip] = array_values(array_filter($d[$ip] ?? [], fn($t) => $t > time() - 900));
    $d[$ip][] = time();
    @file_put_contents(throttle_file(), json_encode($d), LOCK_EX);
}

function throttle_clear(string $ip): void
{
    $d = throttle_load();
    unset($d[$ip]);
    @file_put_contents(throttle_file(), json_encode($d), LOCK_EX);
}

function audit(string $line): void
{
    @file_put_contents(
        STATE_DIR . '/audit.log',
        date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . ' ' . $line . "\n",
        FILE_APPEND | LOCK_EX
    );
}

// ---- Database -----------------------------------------------------------

function db(array $cfg): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                "mysql:host={$cfg['db_host']};" . (!empty($cfg['db_port']) ? "port={$cfg['db_port']};" : '') . "dbname={$cfg['db_name']};charset=utf8mb4",
                $cfg['db_user'],
                $cfg['db_pass'],
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
            );
        } catch (PDOException $e) {
            error_log('admin_api db connect failed: ' . $e->getMessage());
            fail('Database unavailable', 503);
        }
        require_once dirname(__DIR__) . '/config/install.php';
        sc_install_once($pdo);   // a brand-new database gets its tables even if the admin opens first
    }
    return $pdo;
}

/** Columns that are never shown, exported or edited. */
function is_secret_col(string $c): bool
{
    return (bool) preg_match('/^(pass|password|passwd|pwd|otp|token|secret)/i', $c);
}

function all_tables(PDO $pdo): array
{
    return $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
}

function valid_table(PDO $pdo, string $t): string
{
    if (!in_array($t, all_tables($pdo), true)) {
        fail('Unknown table', 404);
    }
    return $t;
}

function q(string $ident): string
{
    return '`' . str_replace('`', '``', $ident) . '`';
}

/** @return array{cols: string[], pk: ?string} */
function table_meta(PDO $pdo, string $t): array
{
    $cols = $pdo->query('SHOW COLUMNS FROM ' . q($t))->fetchAll();
    $names = array_column($cols, 'Field');
    $pks = array_column(array_filter($cols, fn($c) => $c['Key'] === 'PRI'), 'Field');
    return ['cols' => $names, 'pk' => count($pks) === 1 ? $pks[0] : null];
}

/** Stream a CSV download. $rows is any iterable of assoc arrays (or a PDOStatement). Never returns. */
function csv_download(string $name, array $header, iterable $rows): void
{
    $safe = trim(preg_replace('/[^A-Za-z0-9_-]+/', '_', $name), '_') ?: 'export';
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $safe . '.csv"');
    header('Cache-Control: no-store');
    $fh = fopen('php://output', 'w');
    fwrite($fh, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel reads it correctly
    fputcsv($fh, $header);
    foreach ($rows as $row) {
        $line = [];
        foreach ($header as $col) {
            $v = $row[$col] ?? '';
            // neutralise spreadsheet formula injection
            if (is_string($v) && $v !== '' && strpos('=+-@', $v[0]) !== false) $v = "'" . $v;
            $line[] = is_scalar($v) || $v === null ? $v : json_encode($v);
        }
        fputcsv($fh, $line);
    }
    fclose($fh);
    exit;
}

// admin-panel data survives deployments (safe copy outside the website, restored automatically)
require_once dirname(__DIR__) . '/utils/persist.php';
sc_persist_tick();
