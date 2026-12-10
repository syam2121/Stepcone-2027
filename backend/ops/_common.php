<?php
// Shared helpers for the command-line tools in this folder (backup.php, restore.php, db_tune.php).
// These run only from a terminal or a scheduled task, never from the web.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/utils/passwords.php';   // sc_pw_audit()

function ops_out(string $line): void
{
    fwrite(STDOUT, $line . PHP_EOL);
}

function ops_die(string $line, int $code = 1): void
{
    fwrite(STDERR, 'ERROR: ' . $line . PHP_EOL);
    exit($code);
}

/** Path of a MySQL client program (mysqldump or mysql): --bin option, config key, PATH, or the usual install folders. */
function ops_find_bin(string $name, ?string $given = null): string
{
    $conf = sc_conf();
    $cands = array_filter([
        $given,
        $conf[$name] ?? null,
        $name,                                         // on PATH
        'C:\\xampp\\mysql\\bin\\' . $name . '.exe',
        'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\' . $name . '.exe',
        '/usr/bin/' . $name, '/usr/local/bin/' . $name, '/usr/local/mysql/bin/' . $name,
    ]);
    foreach ($cands as $c) {
        if ($c === $name) {
            $probe = stripos(PHP_OS_FAMILY, 'Windows') === 0 ? 'where ' . escapeshellarg($c) . ' 2>NUL' : 'command -v ' . escapeshellarg($c) . ' 2>/dev/null';
            $found = trim((string) shell_exec($probe));
            if ($found !== '') return strtok($found, "\r\n");
        } elseif (is_file($c)) {
            return $c;
        }
    }
    ops_die("Could not find $name. Install the MySQL/MariaDB client tools, or pass --bin=/full/path/to/$name");
}

/** A temporary option file holding the login, so the password never appears in the process list. Delete it when done. */
function ops_login_file(string $database = ''): string
{
    $c = sc_conf();
    $q = fn($v) => '"' . str_replace(['\\', '"'], ['\\\\', '\\"'], (string) $v) . '"';
    $txt = "[client]\nhost=" . $q($c['db_host']) . "\nuser=" . $q($c['db_user']) . "\npassword=" . $q($c['db_pass']) . "\n";
    if (!empty($c['db_port'])) $txt .= 'port=' . (int) $c['db_port'] . "\n";
    $f = tempnam(sys_get_temp_dir(), 'scdb');
    file_put_contents($f, $txt);
    @chmod($f, 0600);
    return $f;
}

/** Where backups go by default: repo db/backups when running in the organized repo, else a folder NEXT TO the web folder. */
function ops_default_backup_dir(): string
{
    $repoBackups = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'db' . DIRECTORY_SEPARATOR . 'backups';
    if (is_dir($repoBackups)) {
        return $repoBackups;
    }
    return dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'stepcone_backups';
}

function ops_state_dir(): string
{
    return dirname(__DIR__) . '/admin_api/state';
}
