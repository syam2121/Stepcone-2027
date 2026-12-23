<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/utils/referrals.php';

/**
 * Student-council referral actions. Included by index.php AFTER authentication.
 * Returns true when the action was handled.
 */
function handle_referral_actions(string $action, string $method, PDO $pdo): bool
{
    if (strpos($action, 'referral') !== 0) return false;
    sc_ref_schema($pdo);

    if ($action === 'referrals_overview') {
        $counts = sc_ref_counts($pdo);
        $paid = [];
        try {   // externals who paid for a General Pass OR at least one event
            foreach ($pdo->query("SELECT r.code, COUNT(*) AS n FROM referrals r LEFT JOIN non_gmrit n ON LOWER(TRIM(n.email)) = LOWER(TRIM(r.email)) WHERE r.affiliated = '0' AND (LOWER(TRIM(COALESCE(n.TransStatus, ''))) IN ('success', '1') OR EXISTS (SELECT 1 FROM events e WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(r.email)) AND LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1'))) GROUP BY r.code") as $r) $paid[$r['code']] = (int) $r['n'];
        } catch (Throwable $e) { /* events table missing or different: leave at 0 */ }
        $members = [];
        $ext = $gm = 0;
        foreach ($pdo->query('SELECT * FROM council_members ORDER BY id') as $m) {
            $c = $counts[$m['code']] ?? ['external' => 0, 'gmrit' => 0];
            $ext += $c['external']; $gm += $c['gmrit'];
            $members[] = [
                'id' => (int) $m['id'], 'name' => $m['name'], 'designation' => $m['designation'], 'photo' => $m['photo'],
                'code' => $m['code'], 'code_display' => sc_ref_fmt($m['code']), 'pin' => $m['pin'],
                'target' => (int) $m['target'], 'active' => (int) $m['active'],
                'external' => $c['external'], 'gmrit' => $c['gmrit'], 'paid' => $paid[$m['code']] ?? 0,
                'last_seen' => $m['last_seen'], 'views' => (int) $m['views'],
                'locked' => $m['locked_until'] && strtotime((string) $m['locked_until']) > time() ? 1 : 0,
            ];
        }
        $allExternal = 0;
        try { $allExternal = (int) $pdo->query('SELECT COUNT(*) FROM non_gmrit')->fetchColumn(); } catch (Throwable $e) { /* ignore */ }
        out(['ok' => true, 'members' => $members, 'totals' => [
            'overall_target' => sc_ref_overall_target($pdo), 'external' => $ext, 'gmrit' => $gm,
            'all_external_signups' => $allExternal, 'member_target_sum' => array_sum(array_column($members, 'target')),
        ]]);
    }

    if ($action === 'referrals_list') {
        $where = []; $args = [];
        $code = sc_ref_norm($_GET['code'] ?? '');
        if ($code !== '') { $where[] = 'r.code = ?'; $args[] = $code; }
        $type = $_GET['type'] ?? '';
        if ($type === 'external') $where[] = "r.affiliated = '0'";
        if ($type === 'gmrit') $where[] = "r.affiliated = '1'";
        $qs = trim((string) ($_GET['q'] ?? ''));
        if ($qs !== '') {
            $where[] = '(r.name LIKE ? OR r.email LIKE ? OR r.college LIKE ? OR COALESCE(NULLIF(TRIM(n.mobile), \'\'), NULLIF(TRIM(g.mobile), \'\'), \'\') LIKE ?)';
            $like = '%' . $qs . '%';
            array_push($args, $like, $like, $like, $like);
        }
        $sql = referral_rows_sql($where);
        $st = $pdo->prepare($sql . ' LIMIT 2000');
        $st->execute($args);
        out(['ok' => true, 'rows' => $st->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($action === 'referral_export') {
        $st = $pdo->query(referral_rows_sql([]));
        csv_download('stepcone_referrals', ['Council member', 'Code', 'Name', 'Email', 'Mobile', 'College', 'Type', 'Paid an event', 'Signed up'], (function () use ($st) {
            foreach ($st as $r) {
                yield ['Council member' => $r['member'], 'Code' => sc_ref_fmt((string) $r['code']), 'Name' => $r['name'], 'Email' => $r['email'],
                       'Mobile' => $r['mobile'], 'College' => $r['college'], 'Type' => $r['affiliated'] === '1' ? 'GMRIT' : 'External',
                       'Paid an event' => $r['paid'] ? 'yes' : 'no', 'Signed up' => $r['created']];
            }
        })());
    }

    if ($method !== 'POST') fail('Use POST for this action', 405);
    $b = body();

    if ($action === 'referral_member_save') {
        $id = (int) ($b['id'] ?? 0);
        $st = $pdo->prepare('SELECT * FROM council_members WHERE id = ?');
        $st->execute([$id]);
        $m = $st->fetch(PDO::FETCH_ASSOC);
        if (!$m) fail('Council member not found', 404);
        $set = []; $args = [];
        if (array_key_exists('target', $b)) {
            $t = (int) $b['target'];
            if ($t < 0 || $t > 100000) fail('Target must be between 0 and 100000');
            $set[] = 'target = ?'; $args[] = $t;
        }
        if (array_key_exists('active', $b)) { $set[] = 'active = ?'; $args[] = $b['active'] ? 1 : 0; }
        if (array_key_exists('unlock', $b) && $b['unlock']) { $set[] = 'fail_count = 0'; $set[] = 'locked_until = NULL'; }
        if (!$set) fail('Nothing to change');
        $args[] = $id;
        $pdo->prepare('UPDATE council_members SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($args);
        audit('referral member ' . $m['name'] . ': ' . json_encode(array_intersect_key($b, array_flip(['target', 'active', 'unlock']))));
        out(['ok' => true]);
    }

    if ($action === 'referral_pin_reset') {
        $id = (int) ($b['id'] ?? 0);
        $st = $pdo->prepare('SELECT name FROM council_members WHERE id = ?');
        $st->execute([$id]);
        $name = $st->fetchColumn();
        if ($name === false) fail('Council member not found', 404);
        $pin = sc_ref_new_pin($pdo, $id);
        $pdo->prepare('UPDATE council_members SET pin = ?, fail_count = 0, locked_until = NULL WHERE id = ?')->execute([$pin, $id]);
        audit('referral PIN reset for ' . $name);
        out(['ok' => true, 'pin' => $pin]);
    }

    if ($action === 'referral_settings_save') {
        $t = (int) ($b['overall_target'] ?? -1);
        if ($t < 0 || $t > 1000000) fail('Overall target must be between 0 and 1000000');
        $pdo->prepare("INSERT INTO referral_settings (k, v) VALUES ('overall_target', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)")->execute([(string) $t]);
        audit('referral overall target set to ' . $t);
        out(['ok' => true]);
    }

    if ($action === 'referral_delete') {
        $ids = [];
        if (isset($b['ids']) && is_array($b['ids'])) {
            foreach ($b['ids'] as $v) {
                $n = (int) $v;
                if ($n > 0) $ids[$n] = $n;
            }
        }
        if (isset($b['id'])) {
            $n = (int) $b['id'];
            if ($n > 0) $ids[$n] = $n;
        }
        $ids = array_values($ids);
        if (!$ids) fail('No valid referral IDs provided');
        if (count($ids) > 500) fail('At most 500 referrals can be deleted at once');
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $st = $pdo->prepare("DELETE FROM referrals WHERE id IN ($ph)");
        $st->execute($ids);
        $deleted = $st->rowCount();
        audit('referral delete count=' . $deleted . ' ids=' . implode(',', array_slice($ids, 0, 20)));
        out(['ok' => true, 'deleted' => $deleted]);
    }

    return false;
}

/** Referral rows with the member's name, the person's mobile and whether they paid for an event. */
function referral_rows_sql(array $where): string
{
    $sql = "SELECT r.id, r.code, m.name AS member, r.name, r.email, r.college, r.affiliated, r.created,
                   COALESCE(NULLIF(TRIM(n.mobile), ''), NULLIF(TRIM(g.mobile), ''), '') AS mobile,
                   (LOWER(TRIM(COALESCE(n.TransStatus, ''))) IN ('success', '1') OR EXISTS (SELECT 1 FROM events e WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(r.email)) AND LOWER(TRIM(COALESCE(e.TransStatus, ''))) IN ('success', '1'))) AS paid
            FROM referrals r
            LEFT JOIN council_members m ON m.code = r.code
            LEFT JOIN non_gmrit n ON LOWER(TRIM(n.email)) = LOWER(TRIM(r.email))
            LEFT JOIN gmrit g ON LOWER(TRIM(g.email)) = LOWER(TRIM(r.email))";
    if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
    return $sql . ' ORDER BY r.id DESC';
}
