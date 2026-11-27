<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
cors($CFG);

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$ip = $_SERVER['REMOTE_ADDR'] ?? '0';

// ---- Public: login ------------------------------------------------------
if ($action === 'login') {
    if ($method !== 'POST') fail('POST required', 405);
    if (throttle_blocked($ip)) fail('Too many attempts. Try again in 15 minutes.', 429);
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $pass = (string) ($b['password'] ?? '');
    $ok = hash_equals(strtolower($CFG['admin_email']), $email)
        && password_verify($pass, $CFG['admin_hash']);
    if (!$ok) {
        throttle_fail($ip);
        usleep(600000);
        audit('LOGIN_FAIL');
        fail('Invalid email or password', 401);
    }
    throttle_clear($ip);
    audit('LOGIN_OK');
    out(['ok' => true, 'token' => make_token($CFG['secret'], 7 * 86400)]);
}

// ---- Everything below needs a valid token ------------------------------
require_auth($CFG);

if ($action === 'status') {
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE)]);
}

if ($action === 'site') {
    if ($method !== 'POST') fail('POST required', 405);
    $on = (bool) (body()['on'] ?? false);
    if ($on) {
        @unlink(FLAG_FILE);
    } else {
        if (@file_put_contents(FLAG_FILE, date('c')) === false) fail('Could not write switch file (check folder permissions)', 500);
    }
    audit('SITE ' . ($on ? 'ON' : 'OFF'));
    out(['ok' => true, 'site_on' => !is_file(FLAG_FILE)]);
}

// Website content editor (events, prices, about pages). No database needed.
require __DIR__ . '/content.php';
if (handle_content_actions($action, $method)) exit;

$pdo = db($CFG);

if ($action === 'tables') {
    $res = [];
    foreach (all_tables($pdo) as $t) {
        $n = (int) $pdo->query('SELECT COUNT(*) FROM ' . q($t))->fetchColumn();
        $res[] = ['name' => $t, 'rows' => $n];
    }
    out(['ok' => true, 'tables' => $res]);
}

if ($action === 'rows') {
    $t = valid_table($pdo, (string) ($_GET['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    $vis = array_values(array_filter($meta['cols'], fn($c) => !is_secret_col($c)));
    if (!$vis) fail('No visible columns');
    $limit = max(1, min(100, (int) ($_GET['limit'] ?? 25)));
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $search = trim((string) ($_GET['q'] ?? ''));

    $conds = [];
    $params = [];
    if ($search !== '') {
        $conds[] = "CONCAT_WS(' ', " . implode(',', array_map('q', $vis)) . ') LIKE :q';
        $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
    }
    // optional equality filter, e.g. table=events&fcol=Eventname&fval=Robo Race
    $fcol = (string) ($_GET['fcol'] ?? '');
    if ($fcol !== '') {
        if (!in_array($fcol, $vis, true)) fail('Unknown filter column');
        $conds[] = q($fcol) . ' = :f';
        $params[':f'] = (string) ($_GET['fval'] ?? '');
    }
    $where = $conds ? ' WHERE ' . implode(' AND ', $conds) : '';
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM ' . q($t) . $where);
    $stmt->execute($params);
    $total = (int) $stmt->fetchColumn();

    $order = $meta['pk'] ? ' ORDER BY ' . q($meta['pk']) . ' DESC' : '';
    $sql = 'SELECT ' . implode(',', array_map('q', $vis)) . ' FROM ' . q($t) . $where . $order
        . ' LIMIT ' . $limit . ' OFFSET ' . (($page - 1) * $limit);
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    out([
        'ok' => true, 'columns' => $vis, 'pk' => $meta['pk'],
        'editable' => $meta['pk'] !== null,
        'rows' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit,
    ]);
}

if ($action === 'update') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $t = valid_table($pdo, (string) ($b['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    if ($meta['pk'] === null) fail('This table has no single primary key; editing is disabled');
    $fields = $b['fields'] ?? null;
    if (!is_array($fields) || !$fields) fail('No fields to update');
    $sets = [];
    $params = [];
    $i = 0;
    foreach ($fields as $col => $val) {
        if (!in_array($col, $meta['cols'], true) || $col === $meta['pk'] || is_secret_col($col)) {
            fail('Field not editable: ' . $col);
        }
        if (is_array($val)) fail('Invalid value for ' . $col);
        $sets[] = q($col) . ' = :v' . $i;
        $params[':v' . $i++] = $val;
    }
    $params[':id'] = $b['id'] ?? null;
    // Sync guard: the app sends the values it last saw; refuse if someone changed them since.
    if (isset($b['expected']) && is_array($b['expected'])) {
        $cur = $pdo->prepare('SELECT * FROM ' . q($t) . ' WHERE ' . q($meta['pk']) . ' = :id');
        $cur->execute([':id' => $b['id'] ?? null]);
        $now = $cur->fetch();
        if (!$now) fail('This record no longer exists. Refresh and try again.', 409);
        foreach ($fields as $col => $_) {
            if (array_key_exists($col, $b['expected']) && (string) ($now[$col] ?? '') !== (string) $b['expected'][$col]) {
                fail('This record was changed by someone else (' . $col . '). Refresh to see the latest values.', 409);
            }
        }
    }
    try {
        $stmt = $pdo->prepare('UPDATE ' . q($t) . ' SET ' . implode(',', $sets) . ' WHERE ' . q($meta['pk']) . ' = :id LIMIT 1');
        $stmt->execute($params);
    } catch (PDOException $e) {
        error_log('admin_api update failed: ' . $e->getMessage());
        fail('Update rejected by the database (check the value types)');
    }
    audit("UPDATE $t id=" . json_encode($b['id'] ?? null) . ' fields=' . implode(',', array_keys($fields)));
    out(['ok' => true, 'changed' => $stmt->rowCount()]);
}

if ($action === 'delete') {
    if ($method !== 'POST') fail('POST required', 405);
    $b = body();
    $t = valid_table($pdo, (string) ($b['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    if ($meta['pk'] === null) fail('This table has no single primary key; deleting is disabled');
    $stmt = $pdo->prepare('DELETE FROM ' . q($t) . ' WHERE ' . q($meta['pk']) . ' = :id LIMIT 1');
    $stmt->execute([':id' => $b['id'] ?? null]);
    audit("DELETE $t id=" . json_encode($b['id'] ?? null));
    out(['ok' => true, 'deleted' => $stmt->rowCount()]);
}

if ($action === 'export') {
    $t = valid_table($pdo, (string) ($_GET['table'] ?? ''));
    $meta = table_meta($pdo, $t);
    $vis = array_values(array_filter($meta['cols'], fn($c) => !is_secret_col($c)));
    $ewhere = '';
    $eparams = [];
    $fcol = (string) ($_GET['fcol'] ?? '');
    if ($fcol !== '') {
        if (!in_array($fcol, $vis, true)) fail('Unknown filter column');
        $ewhere = ' WHERE ' . q($fcol) . ' = :f';
        $eparams[':f'] = (string) ($_GET['fval'] ?? '');
    }
    $stmt = $pdo->prepare('SELECT ' . implode(',', array_map('q', $vis)) . ' FROM ' . q($t) . $ewhere);
    $stmt->execute($eparams);
    audit("EXPORT $t" . ($fcol !== '' ? " $fcol=" . ($_GET['fval'] ?? '') : ''));
    csv_download($t . ($fcol !== '' ? '_' . ($_GET['fval'] ?? '') : ''), $vis, $stmt);
}

// Event-wise, team and bulk-registration actions
require __DIR__ . '/events.php';
if (handle_events_actions($action, $method, $pdo)) exit;

fail('Unknown action', 404);
