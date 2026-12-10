<?php
// Adds the database indexes the website's queries rely on. Safe to run more than once; it only creates what is missing.
//   php ops/db_tune.php            -> shows what it WOULD do (nothing is changed)
//   php ops/db_tune.php --apply    -> creates the missing indexes
// Take a backup first (php ops/backup.php). On tables with tens of thousands of rows an index takes a moment to build.
require __DIR__ . '/_common.php';

$apply = in_array('--apply', $argv, true);
$db = sc_pdo();
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

// [table, index name, columns, why]
$wanted = [
    ['events', 'idx_sc_events_event_status', 'Eventname(120), TransStatus', 'admin and coordinator lists: one event, paid rows'],
    ['events', 'idx_sc_events_email', 'email(120)', 'profile page and duplicate-registration checks'],
    ['events', 'idx_sc_events_team', 'teamId', 'team lookups and edits'],
    ['events', 'idx_sc_events_status', 'TransStatus', 'treasurer pending and success lists'],
    ['gmrit', 'idx_sc_gmrit_email', 'email(120)', 'sign-in, OTP check and password reset'],
    ['non_gmrit', 'idx_sc_nongmrit_email', 'email(120)', 'sign-in, OTP check and password reset'],
];

$have = function (string $table, string $name) use ($db): bool {
    $st = $db->prepare('SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND INDEX_NAME = :i LIMIT 1');
    $st->execute([':t' => $table, ':i' => $name]);
    return (bool) $st->fetchColumn();
};
$tableExists = function (string $table) use ($db): bool {
    $st = $db->prepare('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t');
    $st->execute([':t' => $table]);
    return (bool) $st->fetchColumn();
};
// a column list may already be covered by an index with another name (for example a UNIQUE key on email)
$covered = function (string $table, string $firstCol) use ($db): bool {
    $st = $db->prepare('SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c AND SEQ_IN_INDEX = 1 LIMIT 1');
    $st->execute([':t' => $table, ':c' => $firstCol]);
    return (bool) $st->fetchColumn();
};

$done = 0;
foreach ($wanted as [$table, $name, $cols, $why]) {
    if (!$tableExists($table)) { ops_out("skip   $table: table not found"); continue; }
    $first = trim(explode(',', preg_replace('/\(\d+\)/', '', $cols))[0]);
    if ($have($table, $name)) { ops_out("ok     $table.$name already there"); continue; }
    if (strpos($cols, ',') === false && $covered($table, $first)) { ops_out("ok     $table.$first is already indexed (another index covers it)"); continue; }
    if (!$apply) { ops_out("WOULD  create $name on $table ($cols)   [$why]"); continue; }
    try {
        $db->exec("CREATE INDEX `$name` ON `$table` ($cols)");
        ops_out("DONE   created $name on $table ($cols)");
        $done++;
    } catch (Throwable $e) {
        ops_out("FAILED $name on $table: " . $e->getMessage());
    }
}
if ($apply) sc_pw_audit("DB_TUNE created $done index(es)");
ops_out($apply ? "Finished: $done index(es) created." : 'Nothing changed. Add --apply to create the indexes marked WOULD.');
exit(0);
