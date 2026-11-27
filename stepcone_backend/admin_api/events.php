<?php
declare(strict_types=1);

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
        $parts = [];
        foreach (['gender' => 'Gender', 'branch' => 'Branch', 'term' => 'Term'] as $c => $alias) {
            if (in_array($c, $gm, true) && in_array($c, $ng, true)) {
                $parts[] = "COALESCE(g.`$c`, n.`$c`) AS `$alias`";
                $extra[] = $alias;
            }
        }
        if ($parts) {
            $sel .= ', ' . implode(', ', $parts);
            $join = " LEFT JOIN `gmrit` g ON e.`email` = g.`email` AND e.`Affiliated` = '1'"
                  . " LEFT JOIN `non_gmrit` n ON e.`email` = n.`email` AND e.`Affiliated` = '0'";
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

        // ---- participants of one event (or all), shaped like the website admin panel ----
        case 'event_participants':
            ev_require_events($pdo);
            $event = (string) ($_GET['event'] ?? 'allevents');
            $paidOnly = ($_GET['status'] ?? 'paid') !== 'all';
            $search = trim((string) ($_GET['q'] ?? ''));
            $limit = max(1, min(100, (int) ($_GET['limit'] ?? 25)));
            $page = max(1, (int) ($_GET['page'] ?? 1));
            [$sel, $join, $extra] = ev_user_join($pdo);
            $conds = [];
            $params = [];
            if ($event !== 'allevents') { $conds[] = 'e.`Eventname` = :ev'; $params[':ev'] = $event; }
            if ($paidOnly) $conds[] = "e.`TransStatus` = 'success'";
            if ($search !== '') {
                $conds[] = "CONCAT_WS(' ', e.`Teamname`, e.`name`, e.`email`, e.`mobile`, e.`teamId`, e.`Eventname`) LIKE :q";
                $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
            }
            $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
            $st = $pdo->prepare("SELECT COUNT(*), COUNT(DISTINCT NULLIF(e.`teamId`, '')) FROM `events` e$where");
            $st->execute($params);
            [$total, $teams] = array_map('intval', $st->fetch(PDO::FETCH_NUM));
            $st = $pdo->prepare("SELECT $sel FROM `events` e$join$where ORDER BY e.`id` DESC LIMIT $limit OFFSET " . (($page - 1) * $limit));
            $st->execute($params);
            out(['ok' => true, 'rows' => $st->fetchAll(), 'total' => $total, 'teams' => $teams, 'page' => $page, 'limit' => $limit]);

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
            $mst = $pdo->prepare('SELECT `id`, `name`, `email`, `mobile`, `TransStatus`, `amount`, `TransId`, `Teamsize` FROM `events` WHERE `teamId` = :t AND `Eventname` = :e ORDER BY `id`');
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

        // ---- event-wise download with registrant details -----------------
        case 'event_export':
            ev_require_events($pdo);
            $event = (string) ($_GET['event'] ?? 'allevents');
            $paidOnly = ($_GET['status'] ?? 'all') === 'paid';
            [$sel, $join, $extra, $cols] = ev_user_join($pdo);
            $conds = [];
            $params = [];
            if ($event !== 'allevents') { $conds[] = 'e.`Eventname` = :ev'; $params[':ev'] = $event; }
            if ($paidOnly) $conds[] = "e.`TransStatus` = 'success'";
            $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
            $st = $pdo->prepare("SELECT $sel FROM `events` e$join$where ORDER BY e.`Eventname`, e.`teamId`, e.`id`");
            $st->execute($params);
            audit("EVENT_EXPORT $event" . ($paidOnly ? ' paid' : ''));
            csv_download('event_' . $event, array_merge($cols, $extra), $st);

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
                $where = " WHERE CONCAT_WS(' ', `txnid`, `college`, `faculty`, `package`) LIKE :q";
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
            $id = body()['id'] ?? null;
            $st = $pdo->prepare('DELETE FROM `bulk_registrations` WHERE `id` = :id LIMIT 1');
            $st->execute([':id' => $id]);
            audit('BULK_DELETE id=' . json_encode($id));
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
