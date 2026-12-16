<?php
// Student password helpers. Passwords are stored as bcrypt hashes.
// Accounts made before hashing was added still hold plain text; they keep working and each one is converted
// to a hash the first time that student signs in (or when an admin resets it).

const SC_PW_TABLES = ['gmrit', 'non_gmrit'];

function sc_pw_is_hash(string $s): bool
{
    return (bool) preg_match('/^\$2[aby]\$\d{2}\$.{53}$/', $s);
}

function sc_pw_hash(string $plain): string
{
    return password_hash($plain, PASSWORD_BCRYPT, ['cost' => 10]);
}

/** True when $plain is the password stored in $stored (a hash, or an old plain-text value). */
function sc_pw_check(string $plain, string $stored): bool
{
    if ($stored === '') {
        return false;
    }
    return sc_pw_is_hash($stored) ? password_verify($plain, $stored) : hash_equals($stored, $plain);
}

/** The `pass` column must hold 60+ characters for a hash. Widens it once if the live table is narrower. */
function sc_pw_column_ready(PDO $db, string $table): bool
{
    static $ready = [];
    if (!in_array($table, SC_PW_TABLES, true)) {
        return false;
    }
    if (isset($ready[$table])) {
        return $ready[$table];
    }
    try {
        $q = $db->prepare("SELECT CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = 'pass'");
        $q->execute([':t' => $table]);
        $len = $q->fetchColumn();
        if ($len === false) {
            return $ready[$table] = false;       // no such column
        }
        if ($len !== null && (int) $len < 60) {
            $db->exec("ALTER TABLE `$table` MODIFY `pass` VARCHAR(255)");
        }
        return $ready[$table] = true;
    } catch (Throwable $e) {
        error_log('[password] cannot widen ' . $table . '.pass: ' . $e->getMessage());
        return $ready[$table] = false;
    }
}

/** What to put in the `pass` column: a hash when the column can hold it, otherwise the plain text (as before). */
function sc_pw_for_storage(PDO $db, string $table, string $plain): string
{
    return sc_pw_column_ready($db, $table) ? sc_pw_hash($plain) : $plain;
}

/** Save a new password for the student with this email. Returns true if a row was updated. */
function sc_pw_set(PDO $db, string $table, string $email, string $plain): bool
{
    if (!in_array($table, SC_PW_TABLES, true)) {
        return false;
    }
    $st = $db->prepare("UPDATE `$table` SET pass = :p WHERE email = :e");
    $st->execute([':p' => sc_pw_for_storage($db, $table, $plain), ':e' => $email]);
    return $st->rowCount() > 0;
}

/** Find a student by email. Returns [table, row] or null. */
function sc_pw_find(PDO $db, string $email): ?array
{
    foreach (SC_PW_TABLES as $t) {
        $st = $db->prepare("SELECT * FROM `$t` WHERE email = :e LIMIT 1");
        $st->execute([':e' => $email]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            return [$t, $row];
        }
    }
    return null;
}

/** A readable temporary password (no 0/O/1/l/I). */
function sc_pw_temp(int $len = 10): string
{
    $chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $out = '';
    for ($i = 0; $i < $len; $i++) {
        $out .= $chars[random_int(0, strlen($chars) - 1)];
    }
    return $out;
}

/** The public address of the site, e.g. https://gmrit.edu.in/stepcone */
function sc_pw_site_url(): string
{
    if (function_exists('sc_site_base_url')) {
        return sc_site_base_url();
    }
    $c = function_exists('sc_conf') ? sc_conf() : [];
    if (!empty($c['site_url'])) {
        return rtrim((string) $c['site_url'], '/');
    }
    $fwdHttps = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    $https = $fwdHttps || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    return ($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost') . '/stepcone';
}

/** Small JSON file in admin_api/state used for reset links and rate limits (no database change needed). */
function sc_pw_state_file(): string
{
    return dirname(__DIR__) . '/admin_api/state/pw_reset.json';
}

function sc_pw_state_read(): array
{
    $d = json_decode((string) @file_get_contents(sc_pw_state_file()), true);
    return is_array($d) ? $d : ['tokens' => [], 'last' => []];
}

function sc_pw_state_write(array $d): void
{
    @file_put_contents(sc_pw_state_file(), json_encode($d), LOCK_EX);
}

function sc_pw_audit(string $line): void
{
    @file_put_contents(dirname(__DIR__) . '/admin_api/state/audit.log', date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . ' ' . $line . "\n", FILE_APPEND | LOCK_EX);
}

/**
 * One-time "set your password" links for accounts the student did not create themselves (college bulk registration).
 * Same tokens as "Forgot password" (the /reset-password page), only valid longer. Returns [email => link].
 */
function sc_pw_issue_links(array $emails, string $siteUrl, int $ttl = 604800): array
{
    $state = sc_pw_state_read();
    $now = time();
    $state['tokens'] = array_filter($state['tokens'] ?? [], fn($t) => ($t['exp'] ?? 0) > $now);
    $links = [];
    foreach ($emails as $email) {
        $email = strtolower(trim((string) $email));
        if ($email === '' || isset($links[$email])) continue;
        $token = bin2hex(random_bytes(24));
        $state['tokens'][hash('sha256', $token)] = ['email' => $email, 'exp' => $now + $ttl];
        $links[$email] = rtrim($siteUrl, '/') . '/reset-password?token=' . $token;
    }
    if ($links) sc_pw_state_write($state);
    return $links;
}

/** The mail block with the "Set your password" button (bulk registration). */
function sc_pw_set_link_html(string $email, string $link): string
{
    $e = htmlspecialchars($email, ENT_QUOTES, 'UTF-8');
    $l = htmlspecialchars($link, ENT_QUOTES, 'UTF-8');
    return "<div style='margin:16px 0;padding:14px 16px;background:#eff6ff;border:1px solid #93c5fd;border-radius:8px;'>"
        . "<p style='margin:0 0 6px;'><strong>Set your password</strong></p>"
        . "<p style='margin:0 0 12px;'>An account was created for you with the email <strong>$e</strong>. Choose your own password to sign in:</p>"
        . "<p style='margin:0 0 12px;'><a href='$l' style='background:#2f6bff;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;'>Set my password</a></p>"
        . "<p style='margin:0;font-size:13px;color:#555;'>The link works once and is valid for 7 days. If it expires, use <em>Forgot password</em> on the sign-in page."
        . "<br>If the button does not work, copy this address into your browser:<br>$l</p></div>";
}
