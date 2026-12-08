<?php
// Server-side limits that a visitor cannot get around by clearing cookies (a PHP session limit can be dodged that way).
// Counters live in one small file, admin_api/state/rate_limits.json, so no database change is needed.
// Emails are stored only as hashes.

function sc_rl_file(): string
{
    return dirname(__DIR__) . '/admin_api/state/rate_limits.json';
}

/** Hash a key (an email, an IP) before it is written to the file. */
function sc_rl_key(string $value): string
{
    return substr(hash('sha256', strtolower(trim($value))), 0, 24);
}

/**
 * All-or-nothing check for several limits at once.
 * $rules: list of [bucket, key, max, windowSeconds]. If every rule has room, one hit is recorded for each and
 * [true, 0, null] is returned. Otherwise nothing is recorded and [false, secondsToWait, bucketThatBlocked] is returned.
 */
function sc_rl_hit(array $rules): array
{
    $fp = @fopen(sc_rl_file(), 'c+');
    if (!$fp) {
        error_log('rate limit: cannot open the state file; allowing the request');
        return [true, 0, null];
    }
    flock($fp, LOCK_EX);
    $data = json_decode((string) stream_get_contents($fp), true);
    if (!is_array($data)) $data = [];
    $now = time();
    $keep = 0;
    foreach ($rules as [, , , $w]) $keep = max($keep, (int) $w);
    $keep = max($keep, 3600);

    // forget hits older than the longest window
    foreach ($data as $bucket => $keys) {
        foreach ($keys as $k => $hits) {
            $hits = array_values(array_filter($hits, fn($t) => $t > $now - $keep));
            if ($hits) $data[$bucket][$k] = $hits; else unset($data[$bucket][$k]);
        }
        if (!$data[$bucket]) unset($data[$bucket]);
    }

    foreach ($rules as [$bucket, $key, $max, $window]) {
        $hits = array_filter($data[$bucket][$key] ?? [], fn($t) => $t > $now - $window);
        if (count($hits) >= $max) {
            $wait = max(1, (int) (min($hits) + $window - $now));
            flock($fp, LOCK_UN); fclose($fp);
            return [false, $wait, $bucket];
        }
    }
    foreach ($rules as [$bucket, $key]) {
        $data[$bucket][$key][] = $now;
    }
    ftruncate($fp, 0); rewind($fp);
    fwrite($fp, json_encode($data));
    fflush($fp); flock($fp, LOCK_UN); fclose($fp);
    return [true, 0, null];
}

/** Give back the last hit of a bucket/key (used when sending failed because of OUR side, so the student is not punished). */
function sc_rl_undo(string $bucket, string $key): void
{
    $fp = @fopen(sc_rl_file(), 'c+');
    if (!$fp) return;
    flock($fp, LOCK_EX);
    $data = json_decode((string) stream_get_contents($fp), true);
    if (is_array($data) && !empty($data[$bucket][$key])) {
        array_pop($data[$bucket][$key]);
        if (!$data[$bucket][$key]) unset($data[$bucket][$key]);
        ftruncate($fp, 0); rewind($fp);
        fwrite($fp, json_encode($data));
        fflush($fp);
    }
    flock($fp, LOCK_UN); fclose($fp);
}

/** A small per-day counter (for example how many OTP mails went out through which server), kept in mail_stats.json. */
function sc_stat_inc(string $name): void
{
    $file = dirname(__DIR__) . '/admin_api/state/mail_stats.json';
    $fp = @fopen($file, 'c+');
    if (!$fp) return;
    flock($fp, LOCK_EX);
    $d = json_decode((string) stream_get_contents($fp), true);
    if (!is_array($d)) $d = [];
    $day = date('Y-m-d');
    $d[$day][$name] = ($d[$day][$name] ?? 0) + 1;
    krsort($d);
    $d = array_slice($d, 0, 30, true);          // keep the last 30 days
    ftruncate($fp, 0); rewind($fp);
    fwrite($fp, json_encode($d));
    fflush($fp); flock($fp, LOCK_UN); fclose($fp);
}
