<?php
// Student-council referral system.
//   council_members : the 14 council members, each with a 4-digit referral code, a different 4-digit PIN and a target (default 100)
//   referrals       : one row per sign-up that used a code (email is unique: a person counts once)
//   referral_settings : the overall target (default 1000 external students)
// The tables are created on first use (CREATE TABLE IF NOT EXISTS) and the members are seeded once from
// config/council_members.json, so a new or existing database needs no manual SQL.

/** Letters and digits only, upper-case: " 48-21 " -> "4821". */
function sc_ref_norm($code): string
{
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $code));
}

/** How a code is shown to people: the 4 digits as they are. */
function sc_ref_fmt(string $code): string
{
    return $code;
}

/** A random 4-digit code (1000-9999), unique, and never equal to any member's PIN so the two cannot be mixed up. */
function sc_ref_new_code(PDO $db): string
{
    for ($i = 0; $i < 200; $i++) {
        $c = (string) random_int(1000, 9999);
        if (preg_match('/^(\d)\1{3}$/', $c)) continue;
        $st = $db->prepare('SELECT 1 FROM council_members WHERE code = ? OR pin = ?');
        $st->execute([$c, $c]);
        if (!$st->fetchColumn()) return $c;
    }
    throw new RuntimeException('could not make a unique referral code');
}

/** A random 4-digit PIN that is not all the same digit and not a plain run (1234, 4321), unique among members. */
function sc_ref_new_pin(PDO $db, ?int $exceptId = null): string
{
    for ($i = 0; $i < 200; $i++) {
        $p = str_pad((string) random_int(0, 9999), 4, '0', STR_PAD_LEFT);
        if (preg_match('/^(\d)\1{3}$/', $p) || in_array($p, ['0123', '1234', '2345', '3456', '4567', '5678', '6789', '9876', '8765', '7654', '6543', '5432', '4321', '3210'], true)) continue;
        $st = $db->prepare('SELECT 1 FROM council_members WHERE (pin = ? AND id <> ?) OR code = ?');
        $st->execute([$p, (int) $exceptId, $p]);
        if (!$st->fetchColumn()) return $p;
    }
    throw new RuntimeException('could not make a unique PIN');
}

/** Creates the tables if missing and seeds the council once. Safe to call on every request. */
function sc_ref_schema(PDO $db): void
{
    static $done = false;
    if ($done) return;
    $db->exec("CREATE TABLE IF NOT EXISTS council_members (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        designation VARCHAR(80) NULL,
        photo VARCHAR(200) NULL,
        code VARCHAR(12) NOT NULL UNIQUE,
        pin CHAR(4) NOT NULL,
        target INT NOT NULL DEFAULT 100,
        active TINYINT(1) NOT NULL DEFAULT 1,
        fail_count INT NOT NULL DEFAULT 0,
        locked_until DATETIME NULL,
        last_seen DATETIME NULL,
        views INT NOT NULL DEFAULT 0,
        created TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
    ) DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS referrals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(12) NOT NULL,
        email VARCHAR(160) NOT NULL UNIQUE,
        name VARCHAR(120) NULL,
        college VARCHAR(200) NULL,
        affiliated VARCHAR(2) NOT NULL DEFAULT '0',
        created TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_referrals_code (code)
    ) DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS referral_settings (
        k VARCHAR(40) PRIMARY KEY,
        v VARCHAR(200) NOT NULL
    ) DEFAULT CHARSET=utf8mb4");
    $db->exec("INSERT IGNORE INTO referral_settings (k, v) VALUES ('overall_target', '1000')");

    if ((int) $db->query('SELECT COUNT(*) FROM council_members')->fetchColumn() === 0) {
        $got = (int) $db->query("SELECT GET_LOCK('stepcone_ref_seed', 5)")->fetchColumn();
        try {
            if ((int) $db->query('SELECT COUNT(*) FROM council_members')->fetchColumn() === 0) {
                $file = dirname(__DIR__) . '/config/council_members.json';
                $list = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
                $ins = $db->prepare('INSERT INTO council_members (name, designation, photo, code, pin, target) VALUES (?,?,?,?,?,100)');
                foreach ((array) $list as $m) {
                    if (empty($m['name'])) continue;
                    $ins->execute([$m['name'], $m['designation'] ?? null, $m['photo'] ?? null, sc_ref_new_code($db), sc_ref_new_pin($db)]);
                }
            }
        } finally {
            if ($got) $db->query("SELECT RELEASE_LOCK('stepcone_ref_seed')");
        }
    }
    $done = true;
}

/** The active member who owns this code, or null. */
function sc_ref_find(PDO $db, $code): ?array
{
    $c = sc_ref_norm($code);
    if ($c === '') return null;
    $st = $db->prepare('SELECT * FROM council_members WHERE code = ? AND active = 1');
    $st->execute([$c]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    return $row ?: null;
}

/** Records that this new account came through a code. Never throws: a sign-up must not fail because of this. */
function sc_ref_record(PDO $db, string $code, string $email, string $name, string $college, string $affiliated): void
{
    try {
        $db->prepare('INSERT IGNORE INTO referrals (code, email, name, college, affiliated) VALUES (?,?,?,?,?)')
           ->execute([sc_ref_norm($code), strtolower($email), $name, $college, $affiliated === '1' ? '1' : '0']);
    } catch (Throwable $e) {
        error_log('referral record failed: ' . $e->getMessage());
    }
}

/** Counts per code: external (other college) and GMRIT sign-ups. */
function sc_ref_counts(PDO $db): array
{
    $out = [];
    foreach ($db->query("SELECT code, SUM(affiliated = '0') AS ext, SUM(affiliated = '1') AS gm FROM referrals GROUP BY code") as $r) {
        $out[$r['code']] = ['external' => (int) $r['ext'], 'gmrit' => (int) $r['gm']];
    }
    return $out;
}

function sc_ref_overall_target(PDO $db): int
{
    $v = $db->query("SELECT v FROM referral_settings WHERE k = 'overall_target'")->fetchColumn();
    return $v !== false ? max(0, (int) $v) : 1000;
}
