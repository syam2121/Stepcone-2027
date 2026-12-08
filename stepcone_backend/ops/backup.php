<?php
// Database backup. Run from a terminal or a scheduled task (see ops/README.md):
//   php ops/backup.php
//   php ops/backup.php --dir=/var/backups/stepcone --keep=40 --copy-to=/mnt/other-disk/stepcone
// What it does: dumps the whole database to a compressed file, checks the file is complete, also zips the saved website
// content (events editor copy and its history), deletes the oldest copies beyond --keep, and optionally copies the new
// files to a second place (another disk, a mounted drive, a synced folder). Exit code 0 = good, 1 = failed.
require __DIR__ . '/_common.php';

$o = getopt('', ['dir::', 'keep::', 'copy-to::', 'bin::']);
$dir = rtrim((string) ($o['dir'] ?? ops_default_backup_dir()), '/\\');
$keep = max(3, (int) ($o['keep'] ?? 30));
$conf = sc_conf();
if (empty($conf['db_name'])) ops_die('No database configured.');

if (!is_dir($dir) && !@mkdir($dir, 0750, true)) ops_die("Cannot create the backup folder: $dir");
$stamp = date('Ymd-His');
$dbFile = $dir . DIRECTORY_SEPARATOR . "stepcone-db-$stamp.sql.gz";

// 1. dump
$dump = ops_find_bin('mysqldump', $o['bin'] ?? null);
$login = ops_login_file();
$cmd = [$dump, '--defaults-extra-file=' . $login, '--single-transaction', '--quick', '--routines', '--triggers',
    '--no-tablespaces', '--hex-blob', '--default-character-set=utf8mb4', $conf['db_name']];
$proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
if (!is_resource($proc)) { @unlink($login); ops_die('Could not start mysqldump.'); }
$gz = gzopen($dbFile, 'wb9');
if (!$gz) { @unlink($login); ops_die("Cannot write $dbFile"); }
$bytes = 0;
while (!feof($pipes[1])) {
    $chunk = fread($pipes[1], 1 << 20);
    if ($chunk === false || $chunk === '') continue;
    $bytes += strlen($chunk);
    gzwrite($gz, $chunk);
}
$err = stream_get_contents($pipes[2]);
gzclose($gz);
$status = proc_close($proc);
@unlink($login);
if ($status !== 0 || $bytes < 200) {
    @unlink($dbFile);
    sc_pw_audit('BACKUP_FAILED ' . substr(preg_replace('/\s+/', ' ', $err), 0, 160));
    ops_die('mysqldump failed: ' . trim($err));
}

// 2. check the file really is a complete dump
$tail = '';
$head = '';
$gzr = gzopen($dbFile, 'rb');
if ($gzr) {
    $head = (string) gzread($gzr, 4096);
    while (!gzeof($gzr)) { $tail = substr($tail . (string) gzread($gzr, 1 << 20), -512); }
    gzclose($gzr);
}
if (strpos($head, 'MySQL dump') === false && strpos($head, 'MariaDB dump') === false || strpos($tail, 'Dump completed') === false) {
    @unlink($dbFile);
    sc_pw_audit('BACKUP_FAILED incomplete dump');
    ops_die('The dump looks incomplete, so it was deleted.');
}
$tables = 0;
$gzr = gzopen($dbFile, 'rb');
while ($gzr && !gzeof($gzr)) { $tables += preg_match_all('/^CREATE TABLE /m', (string) gzread($gzr, 1 << 20)); }
if ($gzr) gzclose($gzr);
@chmod($dbFile, 0640);
$made = [$dbFile];
ops_out(sprintf('Database dump ok: %s  (%s KB, %d tables)', basename($dbFile), number_format(filesize($dbFile) / 1024, 0), $tables));

// 3. the saved website content (events editor copy + history)
$content = dirname(__DIR__) . '/admin_api/content';
if (class_exists('ZipArchive') && is_dir($content)) {
    $zipFile = $dir . DIRECTORY_SEPARATOR . "stepcone-content-$stamp.zip";
    $zip = new ZipArchive();
    if ($zip->open($zipFile, ZipArchive::CREATE) === true) {
        $n = 0;
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($content, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) {
            if ($f->isFile() && !in_array($f->getFilename(), ['.htaccess', '.gitignore'], true)) {
                $zip->addFile($f->getPathname(), substr($f->getPathname(), strlen($content) + 1));
                $n++;
            }
        }
        $zip->close();
        if ($n > 0) { $made[] = $zipFile; ops_out("Website content zipped: $n file(s)"); } else { @unlink($zipFile); }
    }
}

// 4. keep the newest $keep of each kind
foreach (['stepcone-db-*.sql.gz', 'stepcone-content-*.zip'] as $pattern) {
    $all = glob($dir . DIRECTORY_SEPARATOR . $pattern) ?: [];
    rsort($all);                                        // names contain the date, so newest first
    foreach (array_slice($all, $keep) as $old) { @unlink($old); ops_out('Removed old copy: ' . basename($old)); }
}

// 5. optional second place
if (!empty($o['copy-to'])) {
    $to = rtrim((string) $o['copy-to'], '/\\');
    if (!is_dir($to) && !@mkdir($to, 0750, true)) ops_die("Cannot create the second folder: $to");
    foreach ($made as $f) {
        if (!@copy($f, $to . DIRECTORY_SEPARATOR . basename($f)) || filesize($to . DIRECTORY_SEPARATOR . basename($f)) !== filesize($f)) {
            ops_die('Copy to the second place failed for ' . basename($f));
        }
    }
    ops_out("Copied to the second place: $to");
}

// 6. let the health check know
@file_put_contents(ops_state_dir() . '/last_backup.json', json_encode(['time' => time(), 'file' => basename($dbFile), 'bytes' => filesize($dbFile), 'tables' => $tables]));
sc_pw_audit('BACKUP_OK ' . basename($dbFile));
ops_out('Backup finished.');
exit(0);
