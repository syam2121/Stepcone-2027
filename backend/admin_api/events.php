<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/utils/pass_prices.php';

/**
 * Event-wise, team and bulk-registration actions. Included by index.php AFTER authentication.
 * Data model (from the existing site):
 *   events: one row per participant per event; a team = all rows sharing teamId.
 *   bulk_registrations: one row per college payment; students in students_json.
 * Returns true when the action was handled.
 */

/** Columns of a team that may be changed for all members at once. */
const TEAM_EDITABLE = ['Teamname', 'Eventname', 'TransStatus', 'TransId', 'amount'];
const BULK_EDITABLE = ['college', 'faculty', 'amount_paid', 'package', 'status'];

function ev_require_events(PDO $pdo): array
{
    $meta = table_meta($pdo, 'events');
    foreach (['Eventname', 'Teamname', 'Teamsize', 'email', 'name', 'teamId'] as $c) {
        if (!in_array($c, $meta['cols'], true)) fail("events table has no column $c");
    }
    if ($meta['pk'] === null) fail('events table needs a single primary key');
    return $meta;
}

function ev_recount_team(PDO $pdo, string $teamId): int
{
    $st = $pdo->prepare('SELECT COUNT(*) FROM `events` WHERE `teamId` = :t');
    $st->execute([':t' => $teamId]);
    $n = (int) $st->fetchColumn();
    $pdo->prepare('UPDATE `events` SET `Teamsize` = :n WHERE `teamId` = :t')->execute([':n' => $n, ':t' => $teamId]);
    return $n;
}

/** SELECT list + JOINs adding Gender / Branch / Term from the user tables (same as the site's admin panel). */
function ev_user_join(PDO $pdo): array
{
    $meta = table_meta($pdo, 'events');
    $cols = array_values(array_filter($meta['cols'], fn($c) => !is_secret_col($c)));
    $sel = implode(',', array_map(fn($c) => 'e.' . q($c), $cols));
    $join = '';
    $extra = [];
    try {
        $gm = array_column($pdo->query('SHOW COLUMNS FROM `gmrit`')->fetchAll(), 'Field');
        $ng = array_column($pdo->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(), 'Field');
        $hasGmMob = in_array('mobile', $gm, true);
        $hasNgMob = in_array('mobile', $ng, true);
        $hasEvMob = in_array('mobile', $cols, true);
        $selParts = array_map(function ($c) use ($hasGmMob, $hasNgMob) {
            if ($c === 'mobile' && ($hasGmMob || $hasNgMob)) {
                $gmExpr = $hasGmMob ? "NULLIF(TRIM(g.`mobile`), '')" : 'NULL';
                $ngExpr = $hasNgMob ? "NULLIF(TRIM(n.`mobile`), '')" : 'NULL';
                return "CASE WHEN e.`Affiliated` = '0' "
                    . "THEN COALESCE(NULLIF(TRIM(e.`mobile`), ''), $ngExpr, $gmExpr, '') "
                    . "ELSE COALESCE(NULLIF(TRIM(e.`mobile`), ''), $gmExpr, $ngExpr, '') "
                    . 'END AS `mobile`';
            }
            return 'e.' . q($c);
        }, $cols);
        $parts = [];
        if (!$hasEvMob && ($hasGmMob || $hasNgMob)) {
            $gmExpr = $hasGmMob ? "NULLIF(TRIM(g.`mobile`), '')" : 'NULL';
            $ngExpr = $hasNgMob ? "NULLIF(TRIM(n.`mobile`), '')" : 'NULL';
            $parts[] = "COALESCE($gmExpr, $ngExpr, '') AS `mobile`";
            $extra[] = 'mobile';
        }
        foreach (['gender' => 'Gender', 'branch' => 'Branch', 'term' => 'Term'] as $c => $alias) {
            if (in_array($c, $gm, true) && in_array($c, $ng, true)) {
                $parts[] = "CASE WHEN e.`Affiliated` = '0' "
                    . "THEN COALESCE(NULLIF(TRIM(n.`$c`), ''), NULLIF(TRIM(g.`$c`), '')) "
                    . "ELSE COALESCE(NULLIF(TRIM(g.`$c`), ''), NULLIF(TRIM(n.`$c`), '')) "
                    . "END AS `$alias`";
                $extra[] = $alias;
            }
        }
        if ($parts || ($hasEvMob && ($hasGmMob || $hasNgMob))) {
            $sel = implode(',', array_merge($selParts, $parts));
            $join = " LEFT JOIN `gmrit` g ON LOWER(TRIM(e.`email`)) = LOWER(TRIM(g.`email`))"
                  . " LEFT JOIN `non_gmrit` n ON LOWER(TRIM(e.`email`)) = LOWER(TRIM(n.`email`))";
        }
    } catch (PDOException $e) {
        $join = '';
        $extra = [];
        $sel = implode(',', array_map(fn($c) => 'e.' . q($c), $cols));
    }
    return [$sel, $join, $extra, $cols];
}

function ev_clean_students($students): array
{
    if (!is_array($students) || count($students) > 2000) fail('Invalid students list');
    $out = [];
    foreach ($students as $s) {
        if (!is_array($s)) fail('Invalid student entry');
        $row = [];
        foreach ($s as $k => $v) {
            if (!is_string($k) || $k === '' || strlen($k) > 60) fail('Invalid student field');
            if (is_array($v)) fail('Invalid value for student field ' . $k);
            $row[$k] = $v;
        }
        $out[] = $row;
    }
    return $out;
}

/** Normalizes branch spelling variants while keeping AI&ML and AI&DS strictly separate. */
function ev_norm_branch(?string $raw): string
{
    $s = strtoupper(trim((string) $raw));
    if ($s === '' || $s === '-' || $s === 'NULL' || $s === 'N/A') return 'UNKNOWN';
    $compact = (string) preg_replace('/[^A-Z]/', '', $s);
    if ($compact === '') return 'UNKNOWN';
    if (str_contains($compact, 'AIML') || str_contains($compact, 'MACHINELEARNING')) return 'AI&ML';
    if (str_contains($compact, 'BSCDS') || $compact === 'BSDS' || $compact === 'DATASCIENCE' || (str_contains($compact, 'BSC') && str_contains($compact, 'DATA'))) return 'B.Sc DS';
    if (str_contains($compact, 'AIDS')) return 'AI&DS';
    if (str_contains($compact, 'CYBER')) return 'CYBER';
    if ($compact === 'IT' || str_contains($compact, 'INFORMATIONTECH')) return 'IT';
    if (str_contains($compact, 'CSE') || str_contains($compact, 'COMPUTER')) return 'CSE';
    if (str_contains($compact, 'ECE') || str_contains($compact, 'ELECTRONICS')) return 'ECE';
    if (str_contains($compact, 'EEE') || str_contains($compact, 'ELECTRICAL')) return 'EEE';
    if (str_contains($compact, 'MECH')) return 'MECH';
    if (str_contains($compact, 'CIVIL') || $compact === 'CE') return 'CIVIL';
    return $s;
}

function ev_branch_filter(string $branch, array &$conds, array &$params): void
{
    $branch = trim($branch);
    if ($branch === '' || strtoupper($branch) === 'ALL') return;
    $tokens = preg_split('/[\s\/,|]+/', strtoupper($branch)) ?: [];
    $normed = [];
    foreach ($tokens as $tok) {
        $nb = ev_norm_branch($tok);
        if ($nb !== 'UNKNOWN') $normed[] = $nb;
    }
    $normed = array_values(array_unique($normed));
    if (!$normed) return;
    $expr = "UPPER(TRIM(CASE WHEN e.`Affiliated` = '0' "
        . "THEN COALESCE(NULLIF(TRIM(n.`branch`), ''), NULLIF(TRIM(g.`branch`), ''), '') "
        . "ELSE COALESCE(NULLIF(TRIM(g.`branch`), ''), NULLIF(TRIM(n.`branch`), ''), '') END))";
    $compactExpr = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE($expr, '&', ''), '-', ''), ' ', ''), '(', ''), ')', '')";
    $orParts = [];
    $idx = 0;
    foreach ($normed as $nb) {
        if ($nb === 'AI&ML') {
            $orParts[] = "($compactExpr LIKE '%AIML%' OR $compactExpr LIKE '%MACHINELEARNING%')";
        } elseif ($nb === 'B.Sc DS') {
            $orParts[] = "($compactExpr LIKE '%BSCDS%' OR $compactExpr = 'BSDS' OR $compactExpr = 'DATASCIENCE' OR ($compactExpr LIKE '%BSC%' AND $compactExpr LIKE '%DATA%'))";
        } elseif ($nb === 'AI&DS') {
            $orParts[] = "($compactExpr LIKE '%AIDS%' AND $compactExpr NOT LIKE '%BSC%')";
        } elseif ($nb === 'IT & CYBER') {
            $orParts[] = "($compactExpr = 'IT' OR $compactExpr LIKE '%INFORMATIONTECH%' OR $compactExpr LIKE '%CYBER%')";
        } elseif ($nb === 'CYBER') {
            $orParts[] = "$compactExpr LIKE '%CYBER%'";
        } elseif ($nb === 'IT') {
            $orParts[] = "(($compactExpr = 'IT' OR $compactExpr LIKE '%INFORMATIONTECH%') AND $compactExpr NOT LIKE '%CYBER%')";
        } elseif ($nb === 'CSE') {
            $orParts[] = "(($compactExpr LIKE '%CSE%' OR $compactExpr LIKE '%COMPUTER%') AND $compactExpr NOT LIKE '%AIML%' AND $compactExpr NOT LIKE '%AIDS%' AND $compactExpr NOT LIKE '%MACHINELEARNING%' AND $compactExpr NOT LIKE '%DATASCIENCE%')";
        } elseif ($nb === 'ECE') {
            $orParts[] = "($compactExpr LIKE '%ECE%' OR $compactExpr LIKE '%ELECTRONICS%')";
        } elseif ($nb === 'EEE') {
            $orParts[] = "($compactExpr LIKE '%EEE%' OR $compactExpr LIKE '%ELECTRICAL%')";
        } elseif ($nb === 'MECH') {
            $orParts[] = "$compactExpr LIKE '%MECH%'";
        } elseif ($nb === 'CIVIL') {
            $orParts[] = "($compactExpr LIKE '%CIVIL%' OR $compactExpr = 'CE')";
        } else {
            $key = ':br' . $idx++;
            $orParts[] = "$expr = $key";
            $params[$key] = $nb;
        }
    }
    if ($orParts) $conds[] = '(' . implode(' OR ', $orParts) . ')';
}

function ev_load_events_json(): array
{
    $candidates = [
        __DIR__ . '/content/events.json',
        dirname(__DIR__, 2) . '/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/out/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/public/Assets/events.json',
        dirname(__DIR__, 2) . '/public/Assets/events.json',
    ];
    foreach ($candidates as $f) {
        if (!is_file($f)) continue;
        $d = json_decode((string) file_get_contents($f), true);
        if (is_array($d) && isset($d['events']) && is_array($d['events'])) return $d['events'];
    }
    return [];
}

function handle_events_actions(string $action, string $method, PDO $pdo): bool
{
    switch ($action) {
        // ---- list of events with counts -----------------------------------
        case 'events_summary':
            ev_require_events($pdo);
            // "paid" columns match the website admin panel, which only lists TransStatus = 'success'
            $rows = $pdo->query(
                "SELECT `Eventname` AS name, COUNT(*) AS participants,
                        COUNT(DISTINCT NULLIF(`teamId`, '')) AS teams,
                        SUM(`TransStatus` = 'success') AS paid,
                        COUNT(DISTINCT CASE WHEN `TransStatus` = 'success' THEN NULLIF(`teamId`, '') END) AS paid_teams,
                        SUM(`TransStatus` = 'success' AND `Affiliated` = '1') AS paid_internal,
                        SUM(`TransStatus` = 'success' AND `Affiliated` = '0') AS paid_external
                 FROM `events` GROUP BY `Eventname` ORDER BY `Eventname`"
            )->fetchAll();
            out(['ok' => true, 'events' => $rows]);

        // ---- participants of one event (or all), with optional branch/cluster filter ----
        case 'event_participants':
            ev_require_events($pdo);
            $event = (string) ($_GET['event'] ?? 'allevents');
            $paidOnly = ($_GET['status'] ?? 'paid') !== 'all';
            $branch = (string) ($_GET['branch'] ?? '');
            $search = trim((string) ($_GET['q'] ?? ''));
            $limit = max(1, min(100, (int) ($_GET['limit'] ?? 25)));
            $page = max(1, (int) ($_GET['page'] ?? 1));
            [$sel, $join, $extra] = ev_user_join($pdo);
            $conds = [];
            $params = [];
            if ($event !== 'allevents') { $conds[] = 'e.`Eventname` = :ev'; $params[':ev'] = $event; }
            if ($paidOnly) $conds[] = "e.`TransStatus` = 'success'";
            if ($branch !== '') ev_branch_filter($branch, $conds, $params);
            if ($search !== '') {
                $mobSearch = $join !== '' ? ", g.`mobile`, n.`mobile`" : '';
                $conds[] = "CONCAT_WS(' ', e.`Teamname`, e.`name`, e.`email`, e.`mobile`$mobSearch, e.`teamId`, e.`Eventname`) LIKE :q";
                $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
            }
            $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
            $countJoin = (($branch !== '' || $search !== '') && $join !== '') ? $join : '';
            $st = $pdo->prepare("SELECT COUNT(*), COUNT(DISTINCT NULLIF(e.`teamId`, '')) FROM `events` e$countJoin$where");
            $st->execute($params);
            [$total, $teams] = array_map('intval', $st->fetch(PDO::FETCH_NUM));
            $st = $pdo->prepare("SELECT $sel FROM `events` e$join$where ORDER BY e.`id` DESC LIMIT $limit OFFSET " . (($page - 1) * $limit));
            $st->execute($params);
            out(['ok' => true, 'rows' => $st->fetchAll(), 'total' => $total, 'teams' => $teams, 'page' => $page, 'limit' => $limit]);

        // ---- department-wise summary (by normalized student branch & event) ----------
        case 'department_summary':
            ev_require_events($pdo);
            [, $join] = ev_user_join($pdo);
            if ($join === '') {
                out(['ok' => true, 'departments' => [], 'by_event' => []]);
            }
            $rawRows = $pdo->query(
                "SELECT CASE WHEN e.`Affiliated` = '0'
                            THEN COALESCE(NULLIF(TRIM(n.`branch`), ''), NULLIF(TRIM(g.`branch`), ''), 'UNKNOWN')
                            ELSE COALESCE(NULLIF(TRIM(g.`branch`), ''), NULLIF(TRIM(n.`branch`), ''), 'UNKNOWN')
                        END AS raw_branch,
                        e.`Eventname` AS event,
                        e.`teamId` AS team_id,
                        e.`Affiliated` AS affiliated
                 FROM `events` e$join
                 WHERE e.`TransStatus` = 'success'"
            )->fetchAll();
            $deptMap = [];
            $evMap = [];
            foreach ($rawRows as $rr) {
                $br = ev_norm_branch((string) ($rr['raw_branch'] ?? ''));
                $evName = (string) ($rr['event'] ?? '');
                $tid = trim((string) ($rr['team_id'] ?? ''));
                $isInt = ((string) ($rr['affiliated'] ?? '1') === '1');
                if (!isset($deptMap[$br])) {
                    $deptMap[$br] = ['branch' => $br, 'participants' => 0, 'teams' => [], 'internal' => 0, 'external' => 0];
                }
                $deptMap[$br]['participants']++;
                if ($tid !== '') $deptMap[$br]['teams'][$tid] = true;
                if ($isInt) $deptMap[$br]['internal']++;
                else $deptMap[$br]['external']++;

                $evKey = $br . '|' . $evName;
                if (!isset($evMap[$evKey])) {
                    $evMap[$evKey] = ['branch' => $br, 'event' => $evName, 'participants' => 0, 'teams' => []];
                }
                $evMap[$evKey]['participants']++;
                if ($tid !== '') $evMap[$evKey]['teams'][$tid] = true;
            }
            $depts = [];
            foreach ($deptMap as $d) {
                $depts[] = [
                    'branch' => $d['branch'],
                    'participants' => $d['participants'],
                    'teams' => count($d['teams']),
                    'internal' => $d['internal'],
                    'external' => $d['external'],
                ];
            }
            usort($depts, fn($a, $b) => $b['participants'] <=> $a['participants'] ?: strcmp($a['branch'], $b['branch']));
            $byEvent = [];
            foreach ($evMap as $e) {
                $byEvent[] = [
                    'branch' => $e['branch'],
                    'event' => $e['event'],
                    'participants' => $e['participants'],
                    'teams' => count($e['teams']),
                ];
            }
            usort($byEvent, fn($a, $b) => strcmp($a['branch'], $b['branch']) ?: ($b['participants'] <=> $a['participants']));
            out(['ok' => true, 'departments' => $depts, 'by_event' => $byEvent]);

        // ---- central-wise summary (central events + general registration packages) ----
        case 'central_summary':
            ev_require_events($pdo);
            $centralNames = [];
            foreach (ev_load_events_json() as $cat) {
                if (strtolower((string) ($cat['eventType'] ?? '')) !== 'central') continue;
                foreach ((array) ($cat['departments'] ?? []) as $dept) {
                    foreach ((array) ($dept['events'] ?? []) as $ev) {
                        if (!empty($ev['name'])) $centralNames[] = trim((string) $ev['name']);
                    }
                }
            }
            $centralEvents = [];
            if ($centralNames) {
                $phs = implode(',', array_fill(0, count($centralNames), '?'));
                $st = $pdo->prepare(
                    "SELECT `Eventname` AS name, COUNT(*) AS participants,
                            COUNT(DISTINCT NULLIF(`teamId`, '')) AS teams
                     FROM `events` WHERE `TransStatus` = 'success' AND `Eventname` IN ($phs)
                     GROUP BY `Eventname` ORDER BY `Eventname`"
                );
                $st->execute($centralNames);
                $centralEvents = $st->fetchAll();
            }
            $general = ['total_paid' => 0, 'package_700' => 0, 'package_500' => 0, 'package_bulk' => 0];
            try {
                $gr = $pdo->query(
                    // counted by package TYPE (stay flag + bulk transaction), not by price
                    "SELECT COUNT(*) AS total_paid,
                            SUM(accomodation = '1' AND NOT " . sc_pass_bulk_sql() . ") AS package_700,
                            SUM(COALESCE(accomodation, '0') <> '1' AND NOT " . sc_pass_bulk_sql() . ") AS package_500,
                            SUM(" . sc_pass_bulk_sql() . ") AS package_bulk
                     FROM `non_gmrit`
                     WHERE " . sc_pass_paid_sql()
                )->fetch();
                if ($gr) {
                    $general = array_map('intval', $gr);
                }
            } catch (PDOException $e) {
                // ignore if table differs
            }
            out(['ok' => true, 'central_events' => $centralEvents, 'general_registration' => $general]);

        // ---- cheap change fingerprint so every screen can stay in sync ----
        case 'version':
            $parts = [is_file(FLAG_FILE) ? 'off' : 'on', (string) @filemtime(STATE_DIR . '/audit.log')];
            foreach (['events', 'gmrit', 'non_gmrit', 'bulk_registrations'] as $t) {
                try {
                    $r = $pdo->query('SELECT COUNT(*), COALESCE(MAX(`id`), 0) FROM ' . q($t))->fetch(PDO::FETCH_NUM);
                    $parts[] = $r[0] . ':' . $r[1];
                } catch (PDOException $e) { $parts[] = '-'; }
            }
            out(['ok' => true, 'version' => md5(implode('|', $parts))]);

        // ---- teams of one event -------------------------------------------
        case 'teams':
            ev_require_events($pdo);
            $event = (string) ($_GET['event'] ?? '');
            $search = trim((string) ($_GET['q'] ?? ''));
            $limit = max(1, min(50, (int) ($_GET['limit'] ?? 20)));
            $page = max(1, (int) ($_GET['page'] ?? 1));
            $where = "`Eventname` = :e AND `teamId` IS NOT NULL AND `teamId` <> ''";
            $params = [':e' => $event];
            if ($search !== '') {
                $where .= " AND `teamId` IN (SELECT `teamId` FROM `events` WHERE `Eventname` = :e2 AND CONCAT_WS(' ', `Teamname`, `name`, `email`, `teamId`) LIKE :q)";
                $params[':e2'] = $event;
                $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
            }
            $st = $pdo->prepare("SELECT COUNT(DISTINCT `teamId`) FROM `events` WHERE $where");
            $st->execute($params);
            $total = (int) $st->fetchColumn();
            $st = $pdo->prepare("SELECT `teamId`, MAX(`Teamname`) AS Teamname, MAX(`TransStatus`) AS TransStatus FROM `events` WHERE $where GROUP BY `teamId` ORDER BY CAST(`teamId` AS UNSIGNED) DESC LIMIT $limit OFFSET " . (($page - 1) * $limit));
            $st->execute($params);
            $teams = $st->fetchAll();
            $mst = $pdo->prepare(
                "SELECT e.`id`, e.`name`, e.`email`,
                        COALESCE(NULLIF(TRIM(e.`mobile`), ''), NULLIF(TRIM(g.`mobile`), ''), NULLIF(TRIM(n.`mobile`), ''), '') AS `mobile`,
                        e.`TransStatus`, e.`amount`, e.`TransId`, e.`Teamsize`
                 FROM `events` e
                 LEFT JOIN `gmrit` g ON LOWER(TRIM(e.`email`)) = LOWER(TRIM(g.`email`))
                 LEFT JOIN `non_gmrit` n ON LOWER(TRIM(e.`email`)) = LOWER(TRIM(n.`email`))
                 WHERE e.`teamId` = :t AND e.`Eventname` = :e ORDER BY e.`id`"
            );
            foreach ($teams as &$t) {
                $mst->execute([':t' => $t['teamId'], ':e' => $event]);
                $t['members'] = $mst->fetchAll();
            }
            unset($t);
            out(['ok' => true, 'teams' => $teams, 'total' => $total, 'page' => $page, 'limit' => $limit]);

        case 'team_update':
            if ($method !== 'POST') fail('POST required', 405);
            $meta = ev_require_events($pdo);
            $b = body();
            $teamId = (string) ($b['teamId'] ?? '');
            if ($teamId === '') fail('teamId required');
            $fields = $b['fields'] ?? null;
            if (!is_array($fields) || !$fields) fail('No fields to update');
            $sets = [];
            $params = [':t' => $teamId];
            $i = 0;
            foreach ($fields as $col => $val) {
                if (!in_array($col, TEAM_EDITABLE, true) || !in_array($col, $meta['cols'], true)) fail('Field not editable: ' . $col);
                if (is_array($val)) fail('Invalid value for ' . $col);
                $sets[] = q($col) . ' = :v' . $i;
                $params[':v' . $i++] = $val;
            }
            try {
                $st = $pdo->prepare('UPDATE `events` SET ' . implode(',', $sets) . ' WHERE `teamId` = :t');
                $st->execute($params);
            } catch (PDOException $e) {
                error_log('admin_api team_update failed: ' . $e->getMessage());
                fail('Update rejected by the database (check the values)');
            }
            audit("TEAM_UPDATE teamId=$teamId fields=" . implode(',', array_keys($fields)));
            out(['ok' => true, 'members_changed' => $st->rowCount()]);

        case 'team_add_member':
            if ($method !== 'POST') fail('POST required', 405);
            ev_require_events($pdo);
            $b = body();
            $teamId = (string) ($b['teamId'] ?? '');
            $email = trim((string) ($b['email'] ?? ''));
            if ($teamId === '' || $email === '') fail('teamId and email required');
            $st = $pdo->prepare('SELECT * FROM `events` WHERE `teamId` = :t ORDER BY `id` LIMIT 1');
            $st->execute([':t' => $teamId]);
            $tpl = $st->fetch();
            if (!$tpl) fail('Team not found', 404);
            $dup = $pdo->prepare('SELECT COUNT(*) FROM `events` WHERE `teamId` = :t AND `email` = :m');
            $dup->execute([':t' => $teamId, ':m' => $email]);
            if ((int) $dup->fetchColumn() > 0) fail('That person is already in this team');
            // find the registered user (internal or external)
            $user = null;
            foreach ([['gmrit', '1'], ['non_gmrit', '0']] as [$ut, $aff]) {
                try {
                    $us = $pdo->prepare('SELECT `username`, `email`, `mobile` FROM ' . q($ut) . ' WHERE `email` = :m LIMIT 1');
                    $us->execute([':m' => $email]);
                    if ($u = $us->fetch()) { $user = $u + ['aff' => $aff]; break; }
                } catch (PDOException $e) { /* table shape differs; try next */ }
            }
            if (!$user) fail('No registered user with that email');
            $new = $tpl;
            unset($new['id']);
            $new['email'] = $user['email'];
            $new['name'] = $user['username'];
            if (array_key_exists('mobile', $new)) $new['mobile'] = $user['mobile'];
            if (array_key_exists('Affiliated', $new)) $new['Affiliated'] = $user['aff'];
            $cols = array_keys($new);
            $bind = [];
            foreach ($cols as $i => $c) $bind[':' . $i] = $new[$c];
            $ins = $pdo->prepare('INSERT INTO `events` (' . implode(',', array_map('q', $cols)) . ') VALUES (' . implode(',', array_map(fn($i) => ':' . $i, array_keys($cols))) . ')');
            $ins->execute($bind);
            $size = ev_recount_team($pdo, $teamId);
            audit("TEAM_ADD_MEMBER teamId=$teamId email=$email");
            out(['ok' => true, 'teamsize' => $size]);

        case 'team_remove_member':
            if ($method !== 'POST') fail('POST required', 405);
            ev_require_events($pdo);
            $id = body()['id'] ?? null;
            $st = $pdo->prepare('SELECT `teamId` FROM `events` WHERE `id` = :id');
            $st->execute([':id' => $id]);
            $teamId = $st->fetchColumn();
            if ($teamId === false) fail('Member not found', 404);
            $pdo->prepare('DELETE FROM `events` WHERE `id` = :id LIMIT 1')->execute([':id' => $id]);
            $size = $teamId !== null && $teamId !== '' ? ev_recount_team($pdo, (string) $teamId) : 0;
            audit("TEAM_REMOVE_MEMBER id=" . json_encode($id) . " teamId=$teamId");
            out(['ok' => true, 'teamsize' => $size]);

        case 'team_delete':
            if ($method !== 'POST') fail('POST required', 405);
            ev_require_events($pdo);
            $teamId = (string) (body()['teamId'] ?? '');
            if ($teamId === '') fail('teamId required');
            $st = $pdo->prepare('DELETE FROM `events` WHERE `teamId` = :t');
            $st->execute([':t' => $teamId]);
            audit("TEAM_DELETE teamId=$teamId rows=" . $st->rowCount());
            out(['ok' => true, 'deleted' => $st->rowCount()]);

        // ---- admin manual / on-spot team registration --------------------
        case 'team_create':
            if ($method !== 'POST') fail('POST required', 405);
            ev_require_events($pdo);
            $b = body();
            $eventName = trim((string) ($b['event'] ?? ''));
            $teamName = trim((string) ($b['teamName'] ?? ''));
            $emails = array_values(array_filter(array_map(fn($e) => trim((string) $e), (array) ($b['emails'] ?? []))));
            $amount = (string) ($b['amount'] ?? '0');
            $status = trim((string) ($b['status'] ?? 'success')) ?: 'success';
            if ($eventName === '' || $teamName === '' || !$emails) {
                fail('event, teamName, and at least one member email are required');
            }
            $members = [];
            foreach ($emails as $em) {
                $found = null;
                foreach ([['gmrit', '1'], ['non_gmrit', '0']] as [$ut, $aff]) {
                    try {
                        $us = $pdo->prepare('SELECT `username`, `email`, `mobile` FROM ' . q($ut) . ' WHERE `email` = :m LIMIT 1');
                        $us->execute([':m' => $em]);
                        if ($u = $us->fetch()) { $found = $u + ['aff' => $aff]; break; }
                    } catch (PDOException $e) {}
                }
                if (!$found) fail("No registered user with email $em");
                $members[] = $found;
            }
            $txnid = 'ADM' . strtoupper(bin2hex(random_bytes(5)));
            $row = $pdo->query('SELECT MAX(CAST(`teamId` AS UNSIGNED)) FROM `events`')->fetchColumn();
            $nextTeamId = $row ? ((int) $row + 1) : 1729;
            $ins = $pdo->prepare(
                'INSERT INTO `events` (`Affiliated`, `Eventname`, `Teamname`, `Teamsize`, `email`, `name`, `mobile`, `teamId`, `amount`, `TransStatus`, `TransId`)
                 VALUES (:aff, :ev, :tn, :ts, :em, :nm, :mb, :tid, :amt, :st, :tx)'
            );
            $ts = (string) count($members);
            foreach ($members as $m) {
                $ins->execute([
                    ':aff' => $m['aff'], ':ev' => $eventName, ':tn' => $teamName, ':ts' => $ts,
                    ':em' => $m['email'], ':nm' => $m['username'], ':mb' => (string) ($m['mobile'] ?? ''),
                    ':tid' => (string) $nextTeamId, ':amt' => $amount, ':st' => $status, ':tx' => $txnid,
                ]);
            }
            audit("TEAM_CREATE teamId=$nextTeamId event=$eventName size=$ts");
            out(['ok' => true, 'teamId' => (string) $nextTeamId, 'txnid' => $txnid, 'teamsize' => count($members)]);

        // ---- event-wise download with registrant details -----------------
        case 'event_export':
            ev_require_events($pdo);
            $event = (string) ($_GET['event'] ?? 'allevents');
            $paidOnly = ($_GET['status'] ?? 'all') === 'paid';
            $branch = (string) ($_GET['branch'] ?? '');
            [$sel, $join, $extra, $cols] = ev_user_join($pdo);
            $conds = [];
            $params = [];
            if ($event !== 'allevents') { $conds[] = 'e.`Eventname` = :ev'; $params[':ev'] = $event; }
            if ($paidOnly) $conds[] = "e.`TransStatus` = 'success'";
            if ($branch !== '') ev_branch_filter($branch, $conds, $params);
            $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
            $st = $pdo->prepare("SELECT $sel FROM `events` e$join$where ORDER BY e.`Eventname`, e.`teamId`, e.`id`");
            $st->execute($params);
            audit("EVENT_EXPORT $event" . ($branch !== '' ? " branch=$branch" : '') . ($paidOnly ? ' paid' : ''));
            csv_download('event_' . $event . ($branch !== '' ? '_' . preg_replace('/[^A-Za-z0-9_-]+/', '-', $branch) : ''), array_merge($cols, $extra), $st);

        // ---- bulk registrations -------------------------------------------
        case 'bulk_list':
            $meta = table_meta($pdo, 'bulk_registrations');
            $limit = max(1, min(50, (int) ($_GET['limit'] ?? 20)));
            $page = max(1, (int) ($_GET['page'] ?? 1));
            $search = trim((string) ($_GET['q'] ?? ''));
            $want = ['id', 'txnid', 'college', 'faculty', 'package', 'amount_paid', 'student_count', 'status', 'reg_date'];
            $cols = array_values(array_intersect($want, $meta['cols']));
            $where = '';
            $params = [];
            if ($search !== '') {
                $where = " WHERE CONCAT_WS(' ', `txnid`, `college`, `faculty`, `package`, `students_json`) LIKE :q";
                $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
            }
            $st = $pdo->prepare('SELECT COUNT(*) FROM `bulk_registrations`' . $where);
            $st->execute($params);
            $total = (int) $st->fetchColumn();
            $st = $pdo->prepare('SELECT ' . implode(',', array_map('q', $cols)) . ' FROM `bulk_registrations`' . $where . ' ORDER BY `id` DESC LIMIT ' . $limit . ' OFFSET ' . (($page - 1) * $limit));
            $st->execute($params);
            out(['ok' => true, 'rows' => $st->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit]);

        case 'bulk_get':
            $st = $pdo->prepare('SELECT * FROM `bulk_registrations` WHERE `id` = :id');
            $st->execute([':id' => $_GET['id'] ?? null]);
            $r = $st->fetch();
            if (!$r) fail('Not found', 404);
            $students = json_decode((string) ($r['students_json'] ?? ''), true);
            unset($r['students_json']);
            out(['ok' => true, 'bulk' => $r, 'students' => is_array($students) ? $students : [], 'students_valid' => is_array($students)]);

        case 'bulk_save':
            if ($method !== 'POST') fail('POST required', 405);
            $meta = table_meta($pdo, 'bulk_registrations');
            $b = body();
            $id = $b['id'] ?? null;
            $sets = [];
            $params = [':id' => $id];
            $i = 0;
            foreach (($b['fields'] ?? []) as $col => $val) {
                if (!in_array($col, BULK_EDITABLE, true) || !in_array($col, $meta['cols'], true)) fail('Field not editable: ' . $col);
                if (is_array($val)) fail('Invalid value for ' . $col);
                $sets[] = q($col) . ' = :v' . $i;
                $params[':v' . $i++] = $val;
            }
            if (array_key_exists('students', $b)) {
                $students = ev_clean_students($b['students']);
                $sets[] = '`students_json` = :sj';
                $params[':sj'] = json_encode($students, JSON_UNESCAPED_UNICODE);
                $sets[] = '`student_count` = :sc';
                $params[':sc'] = count($students);
            }
            if (!$sets) fail('Nothing to update');
            try {
                $st = $pdo->prepare('UPDATE `bulk_registrations` SET ' . implode(',', $sets) . ' WHERE `id` = :id LIMIT 1');
                $st->execute($params);
            } catch (PDOException $e) {
                error_log('admin_api bulk_save failed: ' . $e->getMessage());
                fail('Update rejected by the database (check the values)');
            }
            audit('BULK_SAVE id=' . json_encode($id) . ' fields=' . implode(',', array_keys($b['fields'] ?? [])) . (array_key_exists('students', $b) ? ' students' : ''));
            out(['ok' => true, 'changed' => $st->rowCount()]);

        case 'bulk_delete':
            if ($method !== 'POST') fail('POST required', 405);
            $b = body();
            $ids = [];
            if (isset($b['ids']) && is_array($b['ids'])) {
                $ids = array_values(array_unique(array_filter(array_map('intval', $b['ids']), fn($n) => $n > 0)));
            } elseif (isset($b['id']) && (int) $b['id'] > 0) {
                $ids = [(int) $b['id']];
            }
            if (!$ids) fail('id or ids required');
            $phs = implode(',', array_fill(0, count($ids), '?'));
            $st = $pdo->prepare("DELETE FROM `bulk_registrations` WHERE `id` IN ($phs)");
            $st->execute($ids);
            audit('BULK_DELETE ids=' . implode(',', $ids));
            out(['ok' => true, 'deleted' => $st->rowCount()]);

        case 'bulk_export':
            $meta = table_meta($pdo, 'bulk_registrations');
            $head = array_values(array_intersect(['txnid', 'college', 'faculty', 'package', 'amount_paid', 'status', 'reg_date'], $meta['cols']));
            $id = $_GET['id'] ?? '';
            $st = $pdo->prepare('SELECT * FROM `bulk_registrations`' . ($id !== '' ? ' WHERE `id` = :id' : '') . ' ORDER BY `id`');
            $st->execute($id !== '' ? [':id' => $id] : []);
            $flat = [];
            $keys = [];
            foreach ($st->fetchAll() as $r) {
                $students = json_decode((string) ($r['students_json'] ?? ''), true);
                $base = array_intersect_key($r, array_flip($head));
                if (!is_array($students) || !$students) { $flat[] = $base; continue; }
                foreach ($students as $s) {
                    if (!is_array($s)) continue;
                    foreach ($s as $k => $_) $keys[$k] = true;
                    $flat[] = $base + $s;
                }
            }
            audit('BULK_EXPORT' . ($id !== '' ? " id=$id" : ''));
            csv_download('bulk_registrations' . ($id !== '' ? "_$id" : ''), array_merge($head, array_keys($keys)), $flat);

        default:
            return false;
    }
}
