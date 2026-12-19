<?php
// Shared Multi-SMTP Mail Pool & Dynamic Round-Robin / Quota-Failover engine for PHPMailer.
// Combines accounts configured in admin_api/config.php (smtp_*, smtp2_*, smtp_accounts[])
// with accounts saved dynamically in admin_api/state/smtp_pool.json.
if (!function_exists('sc_mail_conf')) {

function sc_mail_conf(): array
{
    if (function_exists('sc_conf')) {
        return sc_conf();
    }
    if (function_exists('sc_cfg')) {
        return sc_cfg();
    }
    $local = dirname(__DIR__, 2) . '/local_test/config.local.php';   // repo root; never present on the server
    $f = is_file($local) ? $local : dirname(__DIR__) . '/admin_api/config.php';
    return is_file($f) ? (require $f) : [];
}

function sc_smtp_pool_path(): string
{
    return dirname(__DIR__) . '/admin_api/state/smtp_pool.json';
}

function sc_smtp_usage_path(): string
{
    return dirname(__DIR__) . '/admin_api/state/smtp_usage.json';
}

function sc_smtp_acct_key(array $acct): string
{
    return strtolower(trim((string) ($acct['host'] ?? 'smtp.gmail.com')) . '|' . trim((string) ($acct['user'] ?? '')));
}

function sc_smtp_norm_acct(array $raw, string $source = 'pool'): ?array
{
    $user = trim((string) ($raw['user'] ?? ($raw['smtp_user'] ?? '')));
    $pass = (string) ($raw['pass'] ?? ($raw['smtp_pass'] ?? ''));
    $plain = !empty($raw['plain']);
    // transport: 'smtp' (Gmail, Outlook / Microsoft 365, any SMTP server) or 'phpmail' (the hosting server's own
    // mail system through PHP mail(); no password; 'user' is the From address, usually one on the website's domain)
    $transport = strtolower(trim((string) ($raw['transport'] ?? 'smtp')));
    if (!in_array($transport, ['smtp', 'phpmail'], true)) $transport = 'smtp';
    if ($transport === 'phpmail') {
        if ($user === '') return null;
        $from = trim((string) ($raw['from'] ?? $user)) ?: $user;
        $acct = [
            'id' => trim((string) ($raw['id'] ?? '')) ?: substr(hash('sha256', $source . ':phpmail:' . $user), 0, 12),
            'label' => trim((string) ($raw['label'] ?? '')) ?: $user,
            'host' => 'server mail', 'port' => 0, 'secure' => '', 'user' => $user, 'pass' => '', 'from' => $from,
            'daily_limit' => isset($raw['daily_limit']) ? max(0, (int) $raw['daily_limit']) : 450,
            'enabled' => array_key_exists('enabled', $raw) ? (bool) $raw['enabled'] : true,
            'plain' => false, 'source' => $source, 'transport' => 'phpmail',
        ];
        $acct['key'] = 'phpmail|' . strtolower($user);
        return $acct;
    }
    if ($user === '' || ($pass === '' && !$plain)) {
        return null;
    }
    $host = trim((string) ($raw['host'] ?? ($raw['smtp_host'] ?? 'smtp.gmail.com'))) ?: 'smtp.gmail.com';
    // Strip spaces cleanly if user pasted formatted Gmail 16-char app password like "ieiu kbbl ipjl pmpa"
    if (stripos($host, 'gmail') !== false && preg_match('/^[a-zA-Z]{4}(\s+[a-zA-Z]{4}){3}$/', trim($pass))) {
        $pass = preg_replace('/\s+/', '', $pass);
    }
    $port = (int) ($raw['port'] ?? ($raw['smtp_port'] ?? 587));
    if ($port <= 0) $port = 587;
    $secure = strtolower(trim((string) ($raw['secure'] ?? ($raw['smtp_secure'] ?? ($port === 465 ? 'ssl' : 'tls')))));
    if (!in_array($secure, ['tls', 'ssl', ''], true)) $secure = 'tls';
    $from = trim((string) ($raw['from'] ?? ($raw['smtp_from'] ?? $user))) ?: $user;
    $dailyLimit = isset($raw['daily_limit']) ? max(0, (int) $raw['daily_limit']) : 450;

    $acct = [
        'id' => trim((string) ($raw['id'] ?? '')) ?: substr(hash('sha256', $source . ':' . $host . ':' . $user), 0, 12),
        'label' => trim((string) ($raw['label'] ?? '')) ?: $user,
        'host' => $host,
        'port' => $port,
        'secure' => $secure,
        'user' => $user,
        'pass' => $pass,
        'from' => $from,
        'daily_limit' => $dailyLimit,
        'enabled' => array_key_exists('enabled', $raw) ? (bool) $raw['enabled'] : true,
        'plain' => $plain,
        'source' => $source,
        'transport' => 'smtp',
    ];
    $acct['key'] = sc_smtp_acct_key($acct);
    return $acct;
}

/**
 * Returns all configured SMTP accounts (pool JSON + config.php), optionally filtered to enabled accounts.
 */
function sc_smtp_accounts(bool $onlyEnabled = true): array
{
    $accounts = [];
    $seen = [];
    $push = static function (?array $acct) use (&$accounts, &$seen): void {
        if (!$acct) return;
        $k = $acct['key'];
        if (isset($seen[$k])) return;
        $seen[$k] = true;
        $accounts[] = $acct;
    };

    $poolFile = sc_smtp_pool_path();
    if (is_file($poolFile)) {
        $rawPool = json_decode((string) @file_get_contents($poolFile), true);
        $list = is_array($rawPool['accounts'] ?? null) ? $rawPool['accounts'] : (is_array($rawPool) ? $rawPool : []);
        foreach ($list as $item) {
            if (is_array($item)) $push(sc_smtp_norm_acct($item, 'pool'));
        }
    }

    $c = sc_mail_conf();
    if (!empty($c['smtp_accounts']) && is_array($c['smtp_accounts'])) {
        foreach ($c['smtp_accounts'] as $item) {
            if (is_array($item)) $push(sc_smtp_norm_acct($item, 'config'));
        }
    }

    if (!empty($c['smtp_user']) || !empty($c['smtp_port'])) {
        $push(sc_smtp_norm_acct([
            'id' => 'cfg_primary',
            'label' => 'Primary (config.php)',
            'host' => $c['smtp_host'] ?? 'smtp.gmail.com',
            'port' => !empty($c['smtp_port']) ? (int) $c['smtp_port'] : 587,
            'secure' => !empty($c['smtp_port']) ? '' : ($c['smtp_secure'] ?? 'tls'),
            'user' => $c['smtp_user'] ?? '',
            'pass' => $c['smtp_pass'] ?? '',
            'from' => $c['smtp_from'] ?? ($c['smtp_user'] ?? ''),
            'daily_limit' => $c['smtp_daily_limit'] ?? 450,
            'plain' => !empty($c['smtp_port']) && empty($c['smtp_user']),
            'enabled' => true,
        ], 'config'));
    }

    if (!empty($c['smtp2_user']) && (!empty($c['smtp2_pass']) || !empty($c['smtp2_plain']))) {
        $push(sc_smtp_norm_acct([
            'id' => 'cfg_backup',
            'label' => 'Backup (config.php)',
            'host' => $c['smtp2_host'] ?? 'smtp.gmail.com',
            'port' => (int) ($c['smtp2_port'] ?? 587),
            'secure' => ($c['smtp2_secure'] ?? 'tls') === 'ssl' ? 'ssl' : 'tls',
            'user' => $c['smtp2_user'] ?? '',
            'pass' => $c['smtp2_pass'] ?? '',
            'from' => $c['smtp2_from'] ?? ($c['smtp2_user'] ?? ''),
            'daily_limit' => $c['smtp2_daily_limit'] ?? 450,
            'plain' => !empty($c['smtp2_plain']),
            'enabled' => true,
        ], 'config'));
    }

    if ($onlyEnabled) {
        $accounts = array_values(array_filter($accounts, static fn($a) => !empty($a['enabled'])));
    }
    return $accounts;
}

function sc_smtp_usage_read(): array
{
    $today = date('Y-m-d');
    $f = sc_smtp_usage_path();
    $raw = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null;
    if (!is_array($raw) || ($raw['date'] ?? '') !== $today || !is_array($raw['accounts'] ?? null)) {
        return ['date' => $today, 'accounts' => []];
    }
    return $raw;
}

function sc_smtp_usage_update(callable $mutator): array
{
    $f = sc_smtp_usage_path();
    @mkdir(dirname($f), 0755, true);
    $today = date('Y-m-d');
    $fp = @fopen($f, 'c+');
    if (!$fp) {
        $st = sc_smtp_usage_read();
        $st = $mutator($st);
        @file_put_contents($f, json_encode($st, JSON_PRETTY_PRINT), LOCK_EX);
        return $st;
    }
    flock($fp, LOCK_EX);
    rewind($fp);
    $txt = stream_get_contents($fp);
    $st = $txt ? json_decode($txt, true) : null;
    if (!is_array($st) || ($st['date'] ?? '') !== $today || !is_array($st['accounts'] ?? null)) {
        $st = ['date' => $today, 'accounts' => []];
    }
    $st = $mutator($st);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($st, JSON_PRETTY_PRINT));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $st;
}

/**
 * Sorts accounts dynamically by least sent today then oldest last_used (balanced round-robin),
 * deferring over-limit or cooled-down accounts to the end as fallback.
 */
function sc_smtp_pick_order(array $accounts): array
{
    $usage = sc_smtp_usage_read();
    $now = time();
    $ready = [];
    $deferred = [];

    foreach ($accounts as $idx => $acct) {
        $k = $acct['key'];
        $u = $usage['accounts'][$k] ?? [];
        $sent = (int) ($u['sent'] ?? 0);
        $lastUsed = (int) ($u['last_used'] ?? 0);
        $cool = (int) ($u['cooldown_until'] ?? 0);
        $limit = (int) ($acct['daily_limit'] ?? 450);

        $item = [
            'acct' => $acct,
            'sent' => $sent,
            'last_used' => $lastUsed,
            'cool' => $cool,
            'idx' => $idx,
        ];
        if ($cool > $now || ($limit > 0 && $sent >= $limit)) {
            $deferred[] = $item;
        } else {
            $ready[] = $item;
        }
    }

    $cmp = static function (array $a, array $b): int {
        if ($a['sent'] !== $b['sent']) return $a['sent'] <=> $b['sent'];
        if ($a['last_used'] !== $b['last_used']) return $a['last_used'] <=> $b['last_used'];
        return $a['idx'] <=> $b['idx'];
    };
    usort($ready, $cmp);
    usort($deferred, $cmp);

    return array_map(static fn($x) => $x['acct'], array_merge($ready, $deferred));
}

function sc_smtp_apply($mail, array $acct, string $fromName = 'StepCone Team'): void
{
    if (($acct['transport'] ?? 'smtp') === 'phpmail') {
        // the server's own mail system (PHP mail() / sendmail): no sign-in
        $mail->isMail();
        $mail->CharSet = 'UTF-8';
        $mail->Sender = $acct['from'] ?: $acct['user'];   // envelope sender, helps delivery
        $mail->setFrom($acct['from'] ?: $acct['user'], $fromName);
        return;
    }
    $mail->isSMTP();
    $mail->Host = $acct['host'];
    $mail->Port = (int) $acct['port'];
    if (!empty($acct['plain'])) {
        $mail->SMTPAuth = false;
        $mail->SMTPSecure = '';
        $mail->SMTPAutoTLS = false;
    } else {
        $mail->SMTPAuth = true;
        $mail->SMTPSecure = $acct['secure'] ?: 'tls';
        $mail->SMTPAutoTLS = true;
    }
    $mail->Username = $acct['user'];
    $mail->Password = $acct['pass'];
    $mail->Timeout = 15;
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($acct['from'] ?: $acct['user'], $fromName);
    if (method_exists($mail, 'getReplyToAddresses') && empty($mail->getReplyToAddresses())) {
        $mail->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027 Enquiries');
    }
}

/**
 * Dynamically rotates across all configured SMTP accounts and automatically retries next account on failure.
 */
function sc_smtp_send($mail, string $fromName = 'StepCone Team'): bool
{
    $accounts = sc_smtp_accounts(true);
    if (!$accounts) {
        throw new RuntimeException('No enabled SMTP mail accounts are configured.');
    }
    $ordered = sc_smtp_pick_order($accounts);
    $lastEx = null;

    foreach ($ordered as $acct) {
        try {
            if (method_exists($mail, 'getSMTPInstance')) {
                $smtp = $mail->getSMTPInstance();
                if ($smtp && $smtp->connected()) {
                    $smtp->quit();
                }
            }
            sc_smtp_apply($mail, $acct, $fromName);
            $mail->send();
            $k = $acct['key'];
            sc_smtp_usage_update(static function (array $st) use ($k): array {
                $cur = $st['accounts'][$k] ?? ['sent' => 0, 'failed' => 0, 'last_used' => 0, 'cooldown_until' => 0, 'last_error' => ''];
                $cur['sent'] = (int) ($cur['sent'] ?? 0) + 1;
                $cur['last_used'] = time();
                $cur['cooldown_until'] = 0;
                $cur['last_error'] = '';
                $st['accounts'][$k] = $cur;
                return $st;
            });
            return true;
        } catch (Throwable $e) {
            $lastEx = $e;
            $msg = substr(preg_replace('/\s+/', ' ', $e->getMessage()), 0, 220);
            error_log('sc_smtp_send failed for ' . $acct['user'] . ': ' . $msg);
            $isDailyQuota = (bool) preg_match('/daily|5\.4\.5|sending limit|quota|exceeded|421.*too many/i', $msg);
            $cooldownUntil = $isDailyQuota ? (strtotime('tomorrow') ?: (time() + 43200)) : (time() + 600);
            $k = $acct['key'];
            sc_smtp_usage_update(static function (array $st) use ($k, $msg, $cooldownUntil): array {
                $cur = $st['accounts'][$k] ?? ['sent' => 0, 'failed' => 0, 'last_used' => 0, 'cooldown_until' => 0, 'last_error' => ''];
                $cur['failed'] = (int) ($cur['failed'] ?? 0) + 1;
                $cur['last_used'] = time();
                $cur['cooldown_until'] = $cooldownUntil;
                $cur['last_error'] = $msg;
                $st['accounts'][$k] = $cur;
                return $st;
            });
        }
    }

    if ($lastEx) throw $lastEx;
    throw new RuntimeException('SMTP delivery failed across all configured accounts.');
}

/** Legacy helper: Fill in the current least-used sender account on a PHPMailer object. */
function sc_smtp($mail, string $fromName = 'StepCone Team'): void
{
    $accounts = sc_smtp_pick_order(sc_smtp_accounts(true));
    if ($accounts) {
        sc_smtp_apply($mail, $accounts[0], $fromName);
        return;
    }
    $c = sc_mail_conf();
    $mail->Host = $c['smtp_host'] ?? 'smtp.gmail.com';
    if (!empty($c['smtp_port'])) {
        $mail->Port = (int) $c['smtp_port']; $mail->SMTPAuth = false; $mail->SMTPSecure = ''; $mail->SMTPAutoTLS = false;
    }
    $mail->Username = $c['smtp_user'] ?? '';
    $mail->Password = $c['smtp_pass'] ?? '';
    $mail->setFrom($c['smtp_from'] ?? ($c['smtp_user'] ?? ''), $fromName);
}

/** Load the bundled PHPMailer classes (once). */
function sc_load_phpmailer(): void
{
    $dir = dirname(__DIR__) . '/phpmailer/src/';
    require_once $dir . 'Exception.php';
    require_once $dir . 'PHPMailer.php';
    require_once $dir . 'SMTP.php';
}

/** Legacy helper: Fill in the next candidate sender account if available. */
function sc_smtp_backup($mail, string $fromName = 'StepCone Team'): bool
{
    $accounts = sc_smtp_pick_order(sc_smtp_accounts(true));
    if (count($accounts) >= 2) {
        sc_smtp_apply($mail, $accounts[1], $fromName);
        return true;
    }
    return false;
}

}
