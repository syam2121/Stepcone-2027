<?php
// Shared helpers for the payment pages.
// - Secrets (database, Easebuzz key/salt, mail login) come from admin_api/config.php, which
//   admin_api/.htaccess refuses to serve. Change them there, in one place.
// - Every gateway response is checked with the Easebuzz reverse hash before anything is written.
// - Prices are read on the server from the events data, never taken from the browser.

ini_set('display_errors', '0');
error_reporting(E_ALL);

// Anything unexpected (for example the database dropping mid-request): log it and tell the person what to do,
// instead of showing a blank page after they may already have paid.
set_exception_handler(function (Throwable $e) {
    error_log('payment page error in ' . basename($_SERVER['SCRIPT_NAME'] ?? '?') . ': ' . $e->getMessage());
    if (!headers_sent()) http_response_code(500);
    echo '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<div style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:24px;border:1px solid #ddd;border-radius:12px">'
        . '<h2 style="margin-top:0">Something went wrong</h2>'
        . '<p>We could not finish this step. If money was taken from your account, it is safe: contact the STEPCONE help desk '
        . '(stepcone@gmritdu.edu.in, +91 80744 74892 P. Khyathi Hasini (Vice-President) or +91 94942 75867 V. V. Pavan Naidu (Joint Secretary 4)) with the transaction ID from your bank or payment app. Please do not pay again.</p></div>';
});

require_once __DIR__ . '/config/mail.php';
use PHPMailer\PHPMailer\PHPMailer;

function sc_cfg(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $local = dirname(__DIR__) . '/local_test/config.local.php';
        $file = is_file($local) ? $local : __DIR__ . '/admin_api/config.php';
        $cfg = is_file($file) ? require $file : [];
        foreach (['db_host', 'db_name', 'db_user', 'easebuzz_key', 'easebuzz_salt'] as $k) {
            if (!isset($cfg[$k]) || $cfg[$k] === '') {
                error_log("pay_common: config value '$k' is missing in admin_api/config.php");
                http_response_code(503);
                exit('Payments are not available right now. Please try again later.');
            }
        }
        if (!array_key_exists('db_pass', $cfg)) {
            $cfg['db_pass'] = '';
        }
    }
    return $cfg;
}

function sc_site_url(): string
{
    $c = sc_cfg();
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

// ---- Database (mysqli, prepared statements only) -------------------------

function sc_db(): mysqli
{
    static $db = null;
    if ($db === null) {
        $c = sc_cfg();
        mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
        try {
            $db = new mysqli($c['db_host'], $c['db_user'], $c['db_pass'], $c['db_name'], (int) ($c['db_port'] ?? 3306));
        } catch (mysqli_sql_exception $e) {
            error_log('pay_common: database connection failed: ' . $e->getMessage());
            http_response_code(503);
            exit('The database is not reachable right now. Please try again in a few minutes.');
        }
    }
    return $db;
}

/** Run a prepared statement. $params are bound as strings unless $types says otherwise. */
function sc_query(string $sql, array $params = [], ?string $types = null): mysqli_stmt
{
    $stmt = sc_db()->prepare($sql);
    if ($params) {
        $types = $types ?? str_repeat('s', count($params));
        $stmt->bind_param($types, ...$params);
    }
    $stmt->execute();
    return $stmt;
}

function sc_rows(string $sql, array $params = []): array
{
    $res = sc_query($sql, $params)->get_result();
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

function sc_row(string $sql, array $params = []): ?array
{
    $rows = sc_rows($sql, $params);
    return $rows[0] ?? null;
}

/** Returns the number of rows changed. */
function sc_exec(string $sql, array $params = []): int
{
    return sc_query($sql, $params)->affected_rows;
}

// ---- Easebuzz ------------------------------------------------------------

const SC_EASEBUZZ_FIELDS = ['status', 'txnid', 'amount', 'productinfo', 'firstname', 'email', 'phone', 'hash', 'key',
    'easepayid', 'error', 'error_Message', 'udf1', 'udf2', 'udf3', 'udf4', 'udf5', 'udf6', 'udf7', 'udf8', 'udf9', 'udf10'];

/**
 * Checks a success/failure redirect from Easebuzz. Returns the trimmed fields when the response
 * hash and merchant key are genuine, otherwise null (someone posted to the page by hand).
 * Hash order is the one in paywitheasebuzz-php-lib/easebuzz-lib/payment.php (_getReverseHashKey):
 * salt|status|udf10|udf9|...|udf1|email|firstname|productinfo|amount|txnid|key
 */
function sc_easebuzz_verify(array $post): ?array
{
    $c = sc_cfg();
    $f = [];
    foreach (SC_EASEBUZZ_FIELDS as $k) {
        $f[$k] = isset($post[$k]) && is_scalar($post[$k]) ? trim((string) $post[$k]) : '';
    }
    if ($f['hash'] === '' || $f['status'] === '' || $f['txnid'] === '' || $f['key'] === '') {
        return null;
    }
    if (!hash_equals((string) $c['easebuzz_key'], $f['key'])) {
        return null;
    }
    $parts = [$c['easebuzz_salt'], $f['status']];
    for ($i = 10; $i >= 1; $i--) {
        $parts[] = $f["udf$i"];
    }
    array_push($parts, $f['email'], $f['firstname'], $f['productinfo'], $f['amount'], $f['txnid'], $f['key']);
    $expected = strtolower(hash('sha512', implode('|', $parts)));
    return hash_equals($expected, strtolower($f['hash'])) ? $f : null;
}

/** Hash for starting a payment: key|txnid|amount|productinfo|firstname|email|udf1..udf10|salt */
function sc_easebuzz_request_hash(string $txnid, string $amount, string $productinfo, string $firstname, string $email, array $udfs): string
{
    $c = sc_cfg();
    $udfs = array_pad(array_values($udfs), 10, '');
    $parts = array_merge([$c['easebuzz_key'], $txnid, $amount, $productinfo, $firstname, $email], $udfs, [$c['easebuzz_salt']]);
    return strtolower(hash('sha512', implode('|', $parts)));
}

function sc_money(float $amount): string
{
    return number_format($amount, 2, '.', '');
}

function sc_same_amount($a, $b): bool
{
    return is_numeric($a) && is_numeric($b) && abs((float) $a - (float) $b) < 0.005;
}

function sc_is_success(array $f): bool
{
    return strtolower($f['status']) === 'success';
}

// ---- Events and prices ---------------------------------------------------

/** Site-wide config (theme, registration gates, popup config). */
function sc_site_config(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $candidates = [
        __DIR__ . '/admin_api/content/siteConfig.json',
        __DIR__ . '/../Assets/siteConfig.json',
        __DIR__ . '/../frontend/out/Assets/siteConfig.json',
        __DIR__ . '/../frontend/public/Assets/siteConfig.json',
        __DIR__ . '/../public/Assets/siteConfig.json',
    ];
    foreach ($candidates as $file) {
        if (!is_file($file)) continue;
        $data = json_decode((string) file_get_contents($file), true);
        if (is_array($data)) {
            $cfg = $data;
            return $cfg;
        }
    }
    $cfg = [];
    return $cfg;
}

/** All events keyed by exact name. Uses the admin editor's saved copy when there is one. */
function sc_events(): array
{
    static $byName = null;
    if ($byName !== null) return $byName;
    $byName = [];
    $candidates = [
        __DIR__ . '/admin_api/content/events.json', // saved from the content editor
        __DIR__ . '/../Assets/events.json',         // the deployed site
        __DIR__ . '/../frontend/out/Assets/events.json',
        __DIR__ . '/../frontend/public/Assets/events.json',
        __DIR__ . '/../public/Assets/events.json',  // legacy local development
    ];
    foreach ($candidates as $file) {
        if (!is_file($file)) continue;
        $data = json_decode((string) file_get_contents($file), true);
        if (!is_array($data)) continue;
        $walk = function ($node, string $cat = '', string $dept = '') use (&$walk, &$byName) {
            if (!is_array($node)) return;
            $nextCat = isset($node['eventType']) && is_string($node['eventType']) ? $node['eventType'] : $cat;
            $nextDept = isset($node['dept']) && is_string($node['dept']) ? $node['dept'] : $dept;
            if (isset($node['name'], $node['registrationFee']) && is_string($node['name'])) {
                if ($nextCat !== '' && !isset($node['_category'])) $node['_category'] = $nextCat;
                if ($nextDept !== '' && !isset($node['_dept'])) $node['_dept'] = $nextDept;
                $byName[trim($node['name'])] = $node;
            }
            foreach ($node as $child) $walk($child, $nextCat, $nextDept);
        };
        $walk($data);
        if ($byName) break;
    }
    return $byName;
}

function sc_find_event(string $name): ?array
{
    $all = sc_events();
    return $all[trim($name)] ?? null;
}

/** Fee for one team, or null when registration is closed or the fee is invalid. (0 is preserved as 0.0.) */
function sc_event_fee(array $event): ?float
{
    if (($event['registrationClosed'] ?? false) === true) return null;
    if (($event['registrationOpen'] ?? true) === false) return null;
    $fee = $event['registrationFee'] ?? null;
    if (is_string($fee)) {
        $fee = trim($fee);
        if (strtolower($fee) === 'closed') return null;
    }
    if (!is_numeric($fee) || (float) $fee < 0) return null;
    return (float) $fee;
}

/** Checks event-level, central-level, and department-level registration toggles from siteConfig. */
function sc_is_registration_open(array $event): bool
{
    if (sc_event_fee($event) === null) return false;
    $regs = sc_site_config()['registrations'] ?? [];
    if (!is_array($regs)) return true;

    $cat = strtolower(trim((string) ($event['_category'] ?? '')));
    if ($cat === 'central' && ($regs['centralOpen'] ?? true) === false) {
        return false;
    }

    $deptRaw = strtoupper(trim((string) ($event['dept'] ?? ($event['_dept'] ?? ''))));
    $deptsOpen = $regs['departmentsOpen'] ?? null;
    if ($deptRaw !== '' && is_array($deptsOpen)) {
        // Handle clusters like "CSE/IT/AI&ML/AI&DS" as well as single codes like "MECH"
        $aliases = ['AI&ML' => 'AIML', 'AI&DS' => 'AIDS', 'MECHANICAL' => 'MECH'];
        $tokens = preg_split('/[\s\/,|]+/', $deptRaw) ?: [];
        $matched = [];
        foreach ($tokens as $tok) {
            $tok = $aliases[$tok] ?? $tok;
            if ($tok !== '' && array_key_exists($tok, $deptsOpen)) {
                $matched[] = (bool) $deptsOpen[$tok];
            }
        }
        if ($matched && !in_array(true, $matched, true)) {
            return false;
        }
    }

    return true;
}

/** Checks Admin App stealth department block (admin_api/state/dept_blocks.json).
 *  Separate from siteConfig.json's normal "closed" gates. Returns glitch error message if blocked, else ''. */
function sc_dept_stealth_block_message(array $event): string
{
    $file = __DIR__ . '/admin_api/state/dept_blocks.json';
    if (!is_file($file)) return '';
    $doc = json_decode((string) @file_get_contents($file), true);
    if (!is_array($doc)) return '';
    $openMap = is_array($doc['open'] ?? null) ? $doc['open'] : [];
    $msgs = is_array($doc['messages'] ?? null) ? $doc['messages'] : [];
    $defaultMsg = 'Something went wrong while connecting to the server. Please try again in a few minutes. (Error 503)';

    $cat = strtolower(trim((string) ($event['_category'] ?? ($event['eventType'] ?? ''))));
    if ($cat === 'central' && array_key_exists('CENTRAL', $openMap) && !(bool) $openMap['CENTRAL']) {
        $m = trim((string) ($msgs['CENTRAL'] ?? ''));
        return $m !== '' ? $m : $defaultMsg;
    }

    $deptRaw = strtoupper(trim((string) ($event['dept'] ?? ($event['_dept'] ?? ''))));
    if ($deptRaw !== '' && $openMap) {
        $aliases = ['AI&ML' => 'AIML', 'AI&DS' => 'AIDS', 'MECHANICAL' => 'MECH'];
        $tokens = preg_split('/[\s\/,|]+/', $deptRaw) ?: [];
        foreach ($tokens as $tok) {
            $tok = $aliases[$tok] ?? $tok;
            if ($tok !== '' && array_key_exists($tok, $openMap) && !(bool) $openMap[$tok]) {
                $m = trim((string) ($msgs[$tok] ?? ($msgs['CSE_ALLIED'] ?? '')));
                return $m !== '' ? $m : $defaultMsg;
            }
        }
    }
    return '';
}

/** Returns error message when a normal Web Admin Panel registration gate is closed. */
function sc_registration_closed_message(array $event): string
{
    $stealth = sc_dept_stealth_block_message($event);
    if ($stealth !== '') return $stealth;
    return 'Registrations for this event or department are currently closed.';
}

// ---- Output helpers ------------------------------------------------------

/** Show a browser alert safely (no HTML/JS injection) and stop. */
/**
 * Easebuzz's own reason when it refuses to create a payment (e.g. "Invalid hash", "Merchant not activated"),
 * short and safe to show: anything that looks like a key, salt or hash is removed.
 */
function sc_easebuzz_reason($raw, $httpStatus): string
{
    $msg = '';
    $j = json_decode((string) $raw, true);
    if (is_array($j)) {
        foreach (['error_desc', 'message', 'error', 'msg'] as $k) {
            if (!empty($j[$k]) && is_string($j[$k])) { $msg = $j[$k]; break; }
        }
        if ($msg === '' && isset($j['data']) && is_string($j['data'])) $msg = $j['data'];
        if ($msg === '' && isset($j['data']) && is_array($j['data'])) {
            foreach (['error_desc', 'message', 'error'] as $k) {
                if (!empty($j['data'][$k]) && is_string($j['data'][$k])) { $msg = $j['data'][$k]; break; }
            }
        }
    } elseif (is_string($raw)) {
        $msg = trim(strip_tags($raw));
    }
    $msg = preg_replace('/[A-Za-z0-9]{20,}/', '***', (string) $msg);
    $msg = trim(preg_replace('/\s+/', ' ', $msg));
    if ($msg === '') $msg = 'no reason given';
    return mb_substr($msg, 0, 160) . ' (HTTP ' . (int) $httpStatus . ')';
}

function sc_alert_exit(string $message, bool $goBack = true): void
{
    $js = json_encode($message, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
    echo '<!DOCTYPE html><meta charset="utf-8"><script>alert(' . $js . ');' . ($goBack ? 'history.back();' : '') . '</script>';
    exit;
}

function sc_h($v): string
{
    return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
}

// ---- Mail ----------------------------------------------------------------

/** Sends a prepared PHPMailer message using dynamic multi-account SMTP rotation + failover. */
function sc_send_with_fallback(PHPMailer $mail, string $fromName = 'StepCone Team'): bool
{
    return sc_smtp_send($mail, $fromName);
}

/** Private per-event WhatsApp invite URL: admin panel setting, then config/whatsapp_links.json, then the event's own field. */
function sc_wa_event_link(string $eventName): string
{
    // set in the admin panel first, then the list shipped with the site (config/whatsapp_links.json)
    foreach ([__DIR__ . '/admin_api/content/whatsapp_links.json', __DIR__ . '/config/whatsapp_links.json'] as $f) {
        if (!is_file($f)) continue;
        $map = json_decode((string) file_get_contents($f), true);
        if (!is_array($map)) continue;
        $url = trim((string) ($map[trim($eventName)] ?? ''));
        if ($url !== '' && preg_match('#^https://#i', $url)) return $url;
    }
    $ev = sc_find_event($eventName);
    $fallback = is_array($ev) ? trim((string) ($ev['whatsappLink'] ?? '')) : '';
    return ($fallback !== '' && preg_match('#^https://#i', $fallback)) ? $fallback : '';
}

/** A PHPMailer object pre-wired with the next ready sender account from the SMTP pool. */
function sc_mailer(): PHPMailer
{
    sc_load_phpmailer();
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    sc_smtp($mail, 'StepCone Team');
    $mail->CharSet = 'UTF-8';
    return $mail;
}

/**
 * Sends team registration confirmation emails (including event WhatsApp group link if configured).
 * Shared by Easebuzz callback and Admin manual payment approval so both stay 100% in sync.
 */
function sc_send_event_confirmation_mails(array $rows): array
{
    require_once __DIR__ . '/utils/event_mail.php';
    $lead = $rows[0] ?? null;
    if (!$lead) return ['sent' => 0, 'failed' => 0, 'wa_attached' => false];
    $eventName = trim((string) ($lead['Eventname'] ?? ''));
    $waLink = $eventName !== '' ? sc_wa_event_link($eventName) : '';
    return sc_render_and_send_confirm_mails(
        $rows,
        $waLink,
        sc_site_url() . '/profile',
        fn() => sc_mailer(),
        fn(PHPMailer $m) => sc_send_with_fallback($m)
    );
}
