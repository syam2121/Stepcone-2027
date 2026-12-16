<?php
// Keeps admin-panel data safe across deployments.
//
// Everything the admin panel / SPOC dashboard saves lives inside the folders that get uploaded on a deploy:
//   stepcone_backend/admin_api/content   events, site settings, help desk, WhatsApp links (overrides)
//   stepcone_backend/admin_api/state     site on/off, mail senders, logs
//   stepcone_backend/upload              posters, coordinator photos, certificates
//   stepcone/Assets/events_info/EVENT_SOP/UPDATED   SOPs uploaded by SPOCs
//   stepcone_backend/hitcount.txt        visit counter
// If a deploy deletes or replaces those folders, the admin changes are gone. So a copy of them is kept in a
// folder OUTSIDE the website (by default /home/<account>/stepcone_data, set 'persist_dir' in config.php to change it):
//   * every couple of minutes, new or changed files are copied there (and files the admin deleted are removed);
//   * each folder carries a small marker file. A deploy that wipes or replaces the folder also removes the marker,
//     so on the next request the missing files are copied back from the safe copy (files the deploy brought are kept).

const SC_PERSIST_MARK = '.sc_persist';
const SC_PERSIST_EVERY = 120;   // seconds between copies

function sc_persist_root(): string
{
    static $root = null;
    if ($root !== null) return $root;
    $backend = dirname(__DIR__);
    $cfg = function_exists('sc_conf') ? sc_conf() : [];
    $local = dirname($backend) . '/local_test';
    if (!empty($cfg['persist_dir'])) {
        $cands = [(string) $cfg['persist_dir']];
    } elseif (is_dir($local)) {
        $cands = [$local . '/persist_data'];                    // developer computer
    } else {
        // .../public_html/stepcone/stepcone_backend -> /home/<account>/stepcone_data (outside the website),
        // then next to the site folder (still outside /stepcone, so deploys of /stepcone do not touch it)
        $cands = [dirname($backend, 3) . '/stepcone_data', dirname($backend, 2) . '/.stepcone_data'];
    }
    foreach ($cands as $c) {
        if (is_dir($c) || @mkdir($c, 0750, true)) {
            if (is_writable($c)) {
                if (!is_file($c . '/.htaccess')) @file_put_contents($c . '/.htaccess', "Require all denied\nDeny from all\n");
                return $root = $c;
            }
        }
    }
    return $root = '';
}

/** What is kept safe: key => [path, is_dir] */
function sc_persist_targets(): array
{
    $b = dirname(__DIR__);
    $t = [
        'content' => [$b . '/admin_api/content', true],
        'state' => [$b . '/admin_api/state', true],
        'upload' => [$b . '/upload', true],
        'hitcount' => [$b . '/hitcount.txt', false],
    ];
    if (is_dir(dirname($b) . '/Assets')) {
        $t['sop'] = [dirname($b) . '/Assets/events_info/EVENT_SOP/UPDATED', true];
    }
    return $t;
}

function sc_persist_skip(string $rel): bool
{
    $base = basename($rel);
    return $base === SC_PERSIST_MARK || str_contains($base, '.tmp') || $base === '.lock';
}

/** relative path => [size, mtime] for every file below $dir */
function sc_persist_list(string $dir): array
{
    $out = [];
    if (!is_dir($dir)) return $out;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        if (!$f->isFile()) continue;
        $rel = str_replace('\\', '/', substr($f->getPathname(), strlen($dir) + 1));
        if (sc_persist_skip($rel)) continue;
        $out[$rel] = [$f->getSize(), $f->getMTime()];
    }
    return $out;
}

function sc_persist_copy(string $from, string $to): bool
{
    $d = dirname($to);
    if (!is_dir($d) && !@mkdir($d, 0750, true)) return false;
    $tmp = $to . '.tmp' . bin2hex(random_bytes(3));
    if (!@copy($from, $tmp)) return false;
    @touch($tmp, (int) @filemtime($from));
    if (!@rename($tmp, $to)) { @unlink($tmp); return false; }
    return true;
}

function sc_persist_log(string $line): void
{
    $f = dirname(__DIR__) . '/admin_api/state/audit.log';
    @file_put_contents($f, date('c') . ' - ' . $line . "\n", FILE_APPEND | LOCK_EX);
}

/** Bring back files a deploy removed. Cheap when nothing is wrong (one is_file per folder). */
function sc_persist_restore(): void
{
    $root = sc_persist_root();
    if ($root === '') return;
    foreach (sc_persist_targets() as $key => [$path, $isDir]) {
        $safe = $root . '/' . $key;
        if (!$isDir) {
            // single file (visit counter): restore when missing or smaller than the saved copy
            if (is_file($safe) && (!is_file($path) || (int) @file_get_contents($path) < (int) @file_get_contents($safe))) {
                sc_persist_copy($safe, $path);
            }
            continue;
        }
        if (is_file($path . '/' . SC_PERSIST_MARK)) continue;          // folder untouched since the last check
        $n = 0;
        if (is_dir($safe)) {
            foreach (sc_persist_list($safe) as $rel => $_) {
                if (!is_file($path . '/' . $rel) && sc_persist_copy($safe . '/' . $rel, $path . '/' . $rel)) $n++;
            }
        }
        if (!is_dir($path)) @mkdir($path, 0750, true);
        if (is_dir($path)) {
            @file_put_contents($path . '/' . SC_PERSIST_MARK, "This folder's admin data is also kept in a safe copy outside the website. Do not delete.\n");
        }
        if ($n > 0) sc_persist_log("PERSIST_RESTORE $key: $n file(s) brought back after a deploy");
    }
}

/** Copy new / changed files to the safe copy; remove files the admin deleted. Runs at most every 2 minutes. */
function sc_persist_backup(bool $force = false): array
{
    $root = sc_persist_root();
    if ($root === '') return ['ok' => false, 'error' => 'No writable folder for the safe copy'];
    $stamp = $root . '/.last_sync';
    if (!$force && is_file($stamp) && time() - (int) @filemtime($stamp) < SC_PERSIST_EVERY) return ['ok' => true, 'skipped' => true];
    $lock = @fopen($root . '/.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return ['ok' => true, 'skipped' => true];
    @touch($stamp);
    $copied = $removed = 0;
    foreach (sc_persist_targets() as $key => [$path, $isDir]) {
        $safe = $root . '/' . $key;
        if (!$isDir) {
            if (is_file($path) && (!is_file($safe) || @filesize($safe) !== @filesize($path) || (int) @filemtime($safe) !== (int) @filemtime($path))) {
                if (sc_persist_copy($path, $safe)) $copied++;
            }
            continue;
        }
        // only a folder we have marked is the real admin data (an unmarked one may be a fresh deploy waiting for restore)
        if (!is_file($path . '/' . SC_PERSIST_MARK)) continue;
        $local = sc_persist_list($path);
        $saved = sc_persist_list($safe);
        foreach ($local as $rel => [$size, $mtime]) {
            if (!isset($saved[$rel]) || $saved[$rel][0] !== $size || $saved[$rel][1] !== $mtime) {
                if (sc_persist_copy($path . '/' . $rel, $safe . '/' . $rel)) $copied++;
            }
        }
        foreach ($saved as $rel => $_) {
            if (!isset($local[$rel]) && @unlink($safe . '/' . $rel)) $removed++;
        }
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    return ['ok' => true, 'copied' => $copied, 'removed' => $removed, 'dir' => $root];
}

/** Called on every request: restore right away if needed, back up after the reply is sent. */
function sc_persist_tick(): void
{
    static $done = false;
    if ($done || PHP_SAPI === 'cli') return;
    $done = true;
    try {
        sc_persist_restore();
    } catch (Throwable $e) {
        error_log('[persist restore] ' . $e->getMessage());
    }
    register_shutdown_function(static function (): void {
        try {
            if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
            sc_persist_backup();
        } catch (Throwable $e) {
            error_log('[persist backup] ' . $e->getMessage());
        }
    });
}

/** For the health page / admin: where the safe copy is and when it last ran. */
function sc_persist_status(): array
{
    $root = sc_persist_root();
    if ($root === '') return ['ok' => false, 'dir' => '', 'last_sync' => 0];
    $n = 0;
    foreach (sc_persist_targets() as $key => [$p, $isDir]) {
        $n += $isDir ? count(sc_persist_list($root . '/' . $key)) : (int) is_file($root . '/' . $key);
    }
    return ['ok' => true, 'dir' => $root, 'last_sync' => (int) @filemtime($root . '/.last_sync'), 'files' => $n];
}
