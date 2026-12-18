<?php
// College bulk registration (public page /bulk-registration): one coordinator pays the General Registration pass
// for a group of students from another college, at a group discount.
//   10-19 students -> 15% off, 20 or more -> 25% off, on either pass:
//     Pass only  (passOnly, default ₹600): ₹510 / ₹450 per student
//     With stay  (withStay, default ₹800): ₹680 / ₹600 per student
// Base prices come from siteConfig.json -> passPrices; the discount tiers from siteConfig.json -> bulkDiscounts.
// The price is always worked out here on the server, never taken from the browser.
if (defined('SC_BULK_LOADED')) return;
define('SC_BULK_LOADED', true);
require_once __DIR__ . '/pass_prices.php';

const SC_BULK_MIN = 10;
const SC_BULK_MAX = 300;
const SC_BULK_DEFAULT_TIERS = [['min' => 20, 'percent' => 25], ['min' => 10, 'percent' => 15]];

/** PDO for the bulk pages. Uses sc_pdo() where it is loaded; the payment pages (pay_common.php) connect from the same settings. */
function sc_bulk_pdo(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    if (function_exists('sc_pdo')) return $pdo = sc_pdo();
    $c = sc_cfg();
    $pdo = new PDO('mysql:host=' . $c['db_host'] . ';port=' . (int) ($c['db_port'] ?? 3306) . ';dbname=' . $c['db_name'] . ';charset=utf8mb4',
        $c['db_user'], $c['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    return $pdo;
}

function sc_bulk_site_config(): array
{
    foreach ([
        __DIR__ . '/../admin_api/content/siteConfig.json',
        __DIR__ . '/../../Assets/siteConfig.json',
        __DIR__ . '/../../frontend/out/Assets/siteConfig.json',
        __DIR__ . '/../../frontend/public/Assets/siteConfig.json',
    ] as $f) {
        if (!is_file($f)) continue;
        $c = json_decode((string) file_get_contents($f), true);
        if (is_array($c)) return $c;
    }
    return [];
}

/** Discount tiers, biggest group first. */
function sc_bulk_tiers(): array
{
    $raw = sc_bulk_site_config()['bulkDiscounts'] ?? null;
    $tiers = [];
    if (is_array($raw)) {
        foreach ($raw as $t) {
            $min = (int) ($t['min'] ?? 0);
            $pct = (float) ($t['percent'] ?? 0);
            if ($min >= 2 && $pct > 0 && $pct < 100) $tiers[] = ['min' => $min, 'percent' => $pct];
        }
    }
    if (!$tiers) $tiers = SC_BULK_DEFAULT_TIERS;
    usort($tiers, fn($a, $b) => $b['min'] <=> $a['min']);
    return $tiers;
}

/** Is the bulk page open? (General registration gate, plus an optional registrations.bulkOpen switch.) */
function sc_bulk_open(): bool
{
    $reg = sc_bulk_site_config()['registrations'] ?? [];
    if (($reg['generalOpen'] ?? true) === false) return false;
    return ($reg['bulkOpen'] ?? true) !== false;
}

/**
 * Price for $count students. $stay = with-stay pass.
 * Returns ['ok'=>bool, 'error'=>?, 'base','percent','perHead','total','minimum'].
 */
function sc_bulk_quote(int $count, bool $stay): array
{
    $p = sc_pass_prices();
    $base = (int) ($stay ? $p['withStay'] : $p['passOnly']);
    $tiers = sc_bulk_tiers();
    $minimum = min(array_column($tiers, 'min'));
    $out = ['ok' => false, 'error' => null, 'base' => $base, 'percent' => 0, 'perHead' => $base, 'total' => 0, 'minimum' => $minimum];
    if ($count < $minimum) { $out['error'] = "A bulk registration needs at least $minimum students."; return $out; }
    if ($count > SC_BULK_MAX) { $out['error'] = 'At most ' . SC_BULK_MAX . ' students in one bulk registration. Split the list into two.'; return $out; }
    foreach ($tiers as $t) {
        if ($count >= $t['min']) { $out['percent'] = $t['percent']; break; }
    }
    $out['perHead'] = (int) round($base * (100 - $out['percent']) / 100);
    $out['total'] = $out['perHead'] * $count;
    $out['ok'] = true;
    return $out;
}

function sc_bulk_is_gmrit_email(string $email): bool
{
    return (bool) preg_match('/@(gmrit\.edu\.in|gmritdu\.edu\.in|gmrit\.org)$/i', $email);
}

/**
 * Checks the student list. Returns [students, errors]; errors is a list of "Row N: message".
 * A student is refused if the email is a GMRIT one, appears twice, or already has a General Registration pass.
 */
function sc_bulk_clean_students(PDO $db, array $raw): array
{
    $students = [];
    $errors = [];
    $seen = [];
    $branches = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'OTHERS'];
    $paidQ = $db->prepare("SELECT paid_amount, TransStatus FROM non_gmrit WHERE LOWER(TRIM(email)) = ? LIMIT 1");
    $gmQ = $db->prepare("SELECT 1 FROM gmrit WHERE LOWER(TRIM(email)) = ? LIMIT 1");
    foreach (array_values($raw) as $i => $s) {
        $row = $i + 1;
        if (!is_array($s)) { $errors[] = "Row $row: empty"; continue; }
        $name = trim(preg_replace('/\s+/', ' ', (string) ($s['name'] ?? '')));
        $email = strtolower(trim((string) ($s['email'] ?? '')));
        $mobile = preg_replace('/\D+/', '', (string) ($s['mobile'] ?? ''));
        if (strlen($mobile) === 12 && strpos($mobile, '91') === 0) $mobile = substr($mobile, 2);
        $branch = strtoupper(trim((string) ($s['branch'] ?? '')));
        $branch = ['AI&ML' => 'AIML', 'AI&DS' => 'AIDS', 'MECHANICAL' => 'MECH'][$branch] ?? $branch;
        $year = (string) (int) ($s['year'] ?? 0);
        $gender = strtoupper(substr(trim((string) ($s['gender'] ?? '')), 0, 1));
        $bad = [];
        if ($name === '' || mb_strlen($name) > 120) $bad[] = 'name';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 160) $bad[] = 'email';
        if (!preg_match('/^[6-9]\d{9}$/', $mobile)) $bad[] = '10-digit mobile';
        if (!in_array($branch, $branches, true)) $bad[] = 'branch';
        if (!in_array($year, ['1', '2', '3', '4'], true)) $bad[] = 'year (1-4)';
        if (!in_array($gender, ['M', 'F'], true)) $bad[] = 'gender (M/F)';
        if ($bad) { $errors[] = "Row $row" . ($name !== '' ? " ($name)" : '') . ': check ' . implode(', ', $bad); continue; }
        if (isset($seen[$email])) { $errors[] = "Row $row ($name): $email is already in the list (row {$seen[$email]})"; continue; }
        $seen[$email] = $row;
        if (sc_bulk_is_gmrit_email($email)) { $errors[] = "Row $row ($name): GMRIT students do not need a pass"; continue; }
        $gmQ->execute([$email]);
        if ($gmQ->fetchColumn()) { $errors[] = "Row $row ($name): $email is a GMRIT student account"; continue; }
        $paidQ->execute([$email]);
        $ex = $paidQ->fetch(PDO::FETCH_ASSOC);
        if ($ex && ((float) $ex['paid_amount'] > 0 || in_array((string) $ex['TransStatus'], ['1', 'success'], true))) {
            $errors[] = "Row $row ($name): $email already has a General Registration pass";
            continue;
        }
        $students[] = ['name' => $name, 'username' => $name, 'email' => $email, 'mobile' => $mobile, 'branch' => $branch, 'term' => $year, 'gender' => $gender];
    }
    return [$students, $errors];
}

/** Coordinator details (who pays). Returns [coordinator, errors]. */
function sc_bulk_clean_coordinator(array $in): array
{
    $c = [
        'college' => trim(preg_replace('/\s+/', ' ', (string) ($in['college'] ?? ''))),
        'city' => trim(preg_replace('/\s+/', ' ', (string) ($in['city'] ?? ''))),
        'name' => trim(preg_replace('/\s+/', ' ', (string) ($in['coordinatorName'] ?? ''))),
        'role' => trim(preg_replace('/\s+/', ' ', (string) ($in['coordinatorRole'] ?? 'Faculty'))),
        'email' => strtolower(trim((string) ($in['coordinatorEmail'] ?? ''))),
        'mobile' => preg_replace('/\D+/', '', (string) ($in['coordinatorMobile'] ?? '')),
    ];
    if (strlen($c['mobile']) === 12 && strpos($c['mobile'], '91') === 0) $c['mobile'] = substr($c['mobile'], 2);
    $errors = [];
    if (mb_strlen($c['college']) < 3 || mb_strlen($c['college']) > 200) $errors[] = 'College name';
    if (mb_strlen($c['name']) < 2 || mb_strlen($c['name']) > 120) $errors[] = 'Coordinator name';
    if (!filter_var($c['email'], FILTER_VALIDATE_EMAIL)) $errors[] = 'Coordinator email';
    if (!preg_match('/^[6-9]\d{9}$/', $c['mobile'])) $errors[] = 'Coordinator 10-digit mobile';
    if (!in_array($c['role'], ['Faculty', 'Student'], true)) $c['role'] = 'Faculty';
    return [$c, $errors];
}

/**
 * Optional student-council referral code for the whole group. Returns [code, error]: code is '' when none was given.
 * Every student in a paid group is then counted as a referral for that council member.
 */
function sc_bulk_referral(PDO $db, array $in): array
{
    $code = preg_replace('/\D/', '', (string) ($in['referral'] ?? ''));
    if ($code === '') return ['', null];
    require_once __DIR__ . '/referrals.php';
    try {
        sc_ref_schema($db);
        $m = sc_ref_find($db, $code);
        return $m ? [$m['code'], null] : ['', 'That referral code is not valid. Check it, or leave it blank.'];
    } catch (Throwable $e) {
        error_log('bulk referral check failed: ' . $e->getMessage());
        return ['', null];   // never block a bulk registration because the referral tables are unavailable
    }
}

/** Text kept in bulk_registrations.faculty so the admin panel shows who paid. */
function sc_bulk_coordinator_label(array $c, string $referral = ''): string
{
    $label = $c['name'] . ' (' . $c['role'] . ') · ' . $c['mobile'] . ' · ' . $c['email']
        . ($c['city'] !== '' ? ' · ' . $c['city'] : '')
        . ($referral !== '' ? ' · referral ' . $referral : '');
    return mb_substr($label, 0, 120);
}
