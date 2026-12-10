<?php
// Restore a backup made by backup.php:
//   php ops/restore.php /path/to/stepcone-db-20271201-120000.sql.gz --into=stepcone_restore_test
// By default it refuses to write into the LIVE database; restore into a scratch database first to prove the backup works
// (a restore drill), and only then, if you really need to replace live data, add --force-live.
require __DIR__ . '/_common.php';

// options can come before or after the file name (PHP's getopt stops at the first plain argument, so read them by hand)
$o = [];
$file = null;
foreach (array_slice($argv, 1) as $a) {
    if (strncmp($a, '--', 2) === 0) {
        $pair = explode('=', substr($a, 2), 2);
        $o[$pair[0]] = $pair[1] ?? true;
    } elseif ($file === null) {
        $file = $a;
    }
}
if (!$file || !is_file($file)) ops_die('Usage: php ops/restore.php BACKUP.sql.gz --into=DATABASE_NAME [--force-live]');
$into = (string) ($o['into'] ?? '');
if ($into === '' || !preg_match('/^[A-Za-z0-9_]+$/', $into)) ops_die('Give --into=DATABASE_NAME (letters, numbers, underscore).');
$conf = sc_conf();
if (strcasecmp($into, (string) $conf['db_name']) === 0 && !isset($o['force-live'])) {
    ops_die("That is the LIVE database ($into). Restore into a scratch database first, or add --force-live if you are sure.");
}

$mysql = ops_find_bin('mysql', $o['bin'] ?? null);
$login = ops_login_file();
$proc = proc_open([$mysql, '--defaults-extra-file=' . $login, '--default-character-set=utf8mb4', $into],
    [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
if (!is_resource($proc)) { @unlink($login); ops_die('Could not start the mysql client.'); }
$gz = gzopen($file, 'rb');
if (!$gz) { @unlink($login); ops_die('Cannot read the backup file.'); }
while (!gzeof($gz)) {
    $chunk = gzread($gz, 1 << 20);
    if ($chunk === false || $chunk === '') continue;
    if (@fwrite($pipes[0], $chunk) === false) break;
}
gzclose($gz);
fclose($pipes[0]);
$err = stream_get_contents($pipes[2]);
stream_get_contents($pipes[1]);
$status = proc_close($proc);
@unlink($login);
if ($status !== 0) ops_die('Restore failed: ' . trim($err));

// show what arrived
try {
    $db = new PDO("mysql:host={$conf['db_host']};" . (!empty($conf['db_port']) ? "port={$conf['db_port']};" : '') . "dbname=$into;charset=utf8mb4", $conf['db_user'], $conf['db_pass']);
    $rows = [];
    foreach ($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $t) {
        $rows[] = sprintf('  %-28s %8d rows', $t, (int) $db->query('SELECT COUNT(*) FROM `' . str_replace('`', '', $t) . '`')->fetchColumn());
    }
    ops_out("Restored into $into:");
    ops_out(implode(PHP_EOL, $rows));
} catch (Throwable $e) {
    ops_out('Restore finished (could not list the tables: ' . $e->getMessage() . ')');
}
sc_pw_audit('BACKUP_RESTORED ' . basename($file) . ' into ' . $into);
exit(0);
