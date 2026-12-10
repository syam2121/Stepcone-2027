<?php
// Department SPOCs: one SPOC login per department (with CSE Allied having 4 SPOCs managing all allied events).
// Their token is signed with the same secret as the admin token and carries sub = "coord" plus dept/sub_dept,
// so it opens only coord_* endpoints for their own department (admin_guard.php and admin_api refuse it).
require_once dirname(__DIR__) . '/config/database.php';
require_once __DIR__ . '/passwords.php';

function sc_coord_departments(): array
{
    return ['CIVIL', 'MECH', 'ECE', 'EEE', 'CSE/IT/AI&ML/AI&DS', 'CENTRAL'];
}

function sc_coord_cse_roles(): array
{
    return ['CSE', 'IT', 'AI&ML', 'AI&DS'];
}

function sc_coord_norm_dept(string $dept): string
{
    $raw = strtoupper(trim($dept));
    if ($raw === '') return '';
    $compact = preg_replace('/[\s_()]+/', '', $raw);
    if (
        str_contains($compact, 'CSE') ||
        str_contains($compact, 'AIML') ||
        str_contains($compact, 'AI&ML') ||
        str_contains($compact, 'AIDS') ||
        str_contains($compact, 'AI&DS') ||
        $compact === 'IT' ||
        str_contains($compact, 'SOAC')
    ) {
        return 'CSE/IT/AI&ML/AI&DS';
    }
    if (str_contains($compact, 'MECH')) return 'MECH';
    if (str_contains($compact, 'CIVIL')) return 'CIVIL';
    if (str_contains($compact, 'ECE')) return 'ECE';
    if (str_contains($compact, 'EEE')) return 'EEE';
    if (str_contains($compact, 'CENTRAL')) return 'CENTRAL';
    return trim($dept);
}

function sc_coord_ensure_table(PDO $db): void
{
    static $done = false;
    if ($done) return;
    $db->exec("CREATE TABLE IF NOT EXISTS coordinators (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(60) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(160) NULL,
        mobile VARCHAR(20) NULL,
        event_name VARCHAR(200) NOT NULL DEFAULT '',
        dept VARCHAR(80) NOT NULL DEFAULT '',
        sub_dept VARCHAR(40) NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'approved',
        requested_at DATETIME NULL,
        reviewed_at DATETIME NULL,
        created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY (event_name),
        KEY (dept),
        KEY (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $cols = array_column($db->query("SHOW COLUMNS FROM coordinators")->fetchAll(PDO::FETCH_ASSOC), 'Field');
    if (!in_array('status', $cols, true)) {
        $db->exec("ALTER TABLE coordinators ADD COLUMN status VARCHAR(10) NOT NULL DEFAULT 'approved', ADD COLUMN requested_at DATETIME NULL, ADD COLUMN reviewed_at DATETIME NULL, ADD KEY (status)");
    }
    if (!in_array('dept', $cols, true)) {
        $db->exec("ALTER TABLE coordinators ADD COLUMN dept VARCHAR(80) NOT NULL DEFAULT '' AFTER event_name, ADD KEY (dept)");
    }
    if (!in_array('sub_dept', $cols, true)) {
        $db->exec("ALTER TABLE coordinators ADD COLUMN sub_dept VARCHAR(40) NULL AFTER dept");
    }
    $done = true;
}

/** Loads the active events.json dataset (admin override first, then bundled/public). Returns [path, data]. */
function sc_coord_load_events(): array
{
    $files = [
        dirname(__DIR__) . '/admin_api/content/events.json',
        dirname(__DIR__, 2) . '/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/out/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/public/Assets/events.json',
        dirname(__DIR__, 2) . '/public/Assets/events.json',
    ];
    foreach ($files as $f) {
        if (!is_file($f)) continue;
        $data = json_decode((string) file_get_contents($f), true);
        if (is_array($data) && isset($data['events']) && is_array($data['events'])) {
            return [$f, $data];
        }
    }
    return ['', ['events' => []]];
}

/** Saves an updated events.json copy to admin_api/content/events.json with automatic version backup. */
function sc_coord_save_events(array $data): void
{
    if (!isset($data['events']) || !is_array($data['events']) || !$data['events']) {
        throw new RuntimeException('Invalid events structure.');
    }
    $contentDir = dirname(__DIR__) . '/admin_api/content';
    if (!is_dir($contentDir)) @mkdir($contentDir, 0750, true);
    $target = $contentDir . '/events.json';
    if (is_file($target)) {
        $hist = $contentDir . '/history';
        if (!is_dir($hist)) @mkdir($hist, 0750, true);
        @copy($target, $hist . '/events-' . date('Ymd-His') . '.json');
    }
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false) throw new RuntimeException('Could not encode events JSON.');
    $tmp = $target . '.tmp' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) {
        throw new RuntimeException('Could not write events override file.');
    }
    if (!@rename($tmp, $target)) {
        @unlink($tmp);
        throw new RuntimeException('Could not save events override file.');
    }
}

/** Names of all events on the website (the editor's saved copy first). */
function sc_coord_event_names(): array
{
    [, $data] = sc_coord_load_events();
    $names = [];
    foreach ($data['events'] as $cat) {
        foreach (($cat['departments'] ?? []) as $dp) {
            foreach (($dp['events'] ?? []) as $ev) {
                if (!empty($ev['name']) && is_string($ev['name'])) {
                    $names[trim($ev['name'])] = true;
                }
            }
        }
    }
    return array_keys($names);
}

/** All events (with _category attached) belonging to a department. */
function sc_coord_dept_events(string $dept): array
{
    $norm = sc_coord_norm_dept($dept);
    if ($norm === '') return [];
    [, $data] = sc_coord_load_events();
    $out = [];
    foreach ($data['events'] as $cat) {
        $catType = (string) ($cat['eventType'] ?? '');
        foreach (($cat['departments'] ?? []) as $dp) {
            $dpNorm = sc_coord_norm_dept((string) ($dp['dept'] ?? ''));
            foreach (($dp['events'] ?? []) as $ev) {
                if (empty($ev['name']) || !is_string($ev['name'])) continue;
                $evNorm = sc_coord_norm_dept((string) ($ev['dept'] ?? $dpNorm));
                if ($evNorm === $norm || ($norm === 'CENTRAL' && strtolower($catType) === 'central')) {
                    $ev['_category'] = $catType;
                    $ev['_dept'] = $norm;
                    $out[] = $ev;
                }
            }
        }
    }
    return $out;
}

/** Event names accessible for the signed-in SPOC token. */
function sc_coord_allowed_event_names(array $who): array
{
    $dept = sc_coord_norm_dept((string) ($who['dept'] ?? ''));
    if ($dept !== '') {
        return array_values(array_map(fn($e) => trim((string) $e['name']), sc_coord_dept_events($dept)));
    }
    $single = trim((string) ($who['event'] ?? ''));
    return $single !== '' ? [$single] : [];
}

function sc_coord_b64u(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function sc_coord_make_token(string $username, string $dept, string $subDept = '', string $event = '', int $ttl = 86400): string
{
    $secret = (string) (sc_conf()['secret'] ?? '');
    $p = sc_coord_b64u(json_encode([
        'sub' => 'coord',
        'user' => $username,
        'dept' => sc_coord_norm_dept($dept),
        'sub_dept' => $subDept,
        'event' => $event,
        'exp' => time() + $ttl,
    ]));
    return $p . '.' . sc_coord_b64u(hash_hmac('sha256', $p, $secret, true));
}

/** Stops the request unless it carries a valid SPOC token (header X-Coord-Token). Returns the token payload. */
function sc_coord_require(): array
{
    $deny = function (string $m, int $code = 401) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['status' => 'error', 'message' => $m]);
        exit;
    };
    $secret = (string) (sc_conf()['secret'] ?? '');
    if ($secret === '') {
        $deny('SPOC login is not configured on the server.', 503);
    }
    $parts = explode('.', (string) ($_SERVER['HTTP_X_COORD_TOKEN'] ?? ''));
    if (count($parts) !== 2 || !hash_equals(sc_coord_b64u(hash_hmac('sha256', $parts[0], $secret, true)), $parts[1])) {
        $deny('Not authorised');
    }
    $p = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/')), true);
    if (!is_array($p) || ($p['sub'] ?? '') !== 'coord' || ($p['exp'] ?? 0) < time() || (empty($p['dept']) && empty($p['event']))) {
        $deny('Session expired. Please sign in again.');
    }
    return $p;
}

/** Validates, stores, and links an uploaded SOP PDF to an event in admin_api/content/events.json. Returns public URL. */
function sc_coord_store_sop_pdf(string $eventName, array $file, string $auditPrefix): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        Response::error('Please choose a PDF file to upload.');
    }
    if (($file['size'] ?? 0) <= 0 || ($file['size'] ?? 0) > 10 * 1024 * 1024) {
        Response::error('SOP PDF must be under 10 MB.');
    }
    $ext = strtolower(pathinfo((string) ($file['name'] ?? ''), PATHINFO_EXTENSION));
    if ($ext !== 'pdf') {
        Response::error('Only PDF (.pdf) rulebook files are allowed.');
    }
    $tmpPath = (string) ($file['tmp_name'] ?? '');
    $fh = $tmpPath !== '' ? @fopen($tmpPath, 'rb') : false;
    $head = $fh ? fread($fh, 5) : '';
    if ($fh) fclose($fh);
    if ($head !== '%PDF-') {
        Response::error('The uploaded file is not a valid PDF.');
    }

    [, $data] = sc_coord_load_events();
    $deptSlug = '';
    foreach ($data['events'] as $cat) {
        foreach (($cat['departments'] ?? []) as $dp) {
            foreach (($dp['events'] ?? []) as $ev) {
                if (trim((string) ($ev['name'] ?? '')) === $eventName) {
                    $deptSlug = preg_replace('/[^A-Za-z0-9_-]+/', '_', sc_coord_norm_dept((string) ($ev['dept'] ?? ($dp['dept'] ?? 'GENERAL'))));
                    break 3;
                }
            }
        }
    }
    if ($deptSlug === '') {
        Response::error('Event not found.');
    }

    $evSlug = trim(preg_replace('/[^A-Za-z0-9]+/', '_', $eventName), '_');
    $evSlug = substr($evSlug !== '' ? $evSlug : 'event', 0, 50);
    $filename = $evSlug . '_SOP_' . date('Ymd-His') . '.pdf';

    // Store in the standard Assets/events_info/EVENT_SOP/UPDATED folder so existing EventDetails/EventRegisterForm open it seamlessly
    $rootDir = dirname(__DIR__, 2);
    $targets = [];
    if (is_dir($rootDir . '/Assets')) $targets[] = $rootDir . '/Assets/events_info/EVENT_SOP/UPDATED';
    if (is_dir($rootDir . '/frontend/public/Assets')) $targets[] = $rootDir . '/frontend/public/Assets/events_info/EVENT_SOP/UPDATED';
    if (is_dir($rootDir . '/frontend/out/Assets')) $targets[] = $rootDir . '/frontend/out/Assets/events_info/EVENT_SOP/UPDATED';
    if (is_dir($rootDir . '/public/Assets')) $targets[] = $rootDir . '/public/Assets/events_info/EVENT_SOP/UPDATED';
    if (is_dir($rootDir . '/out/Assets')) $targets[] = $rootDir . '/out/Assets/events_info/EVENT_SOP/UPDATED';
    if (!$targets) {
        $targets[] = dirname(__DIR__) . '/upload/sops/' . $deptSlug;
    }

    $savedAtLeastOne = false;
    foreach ($targets as $idx => $dir) {
        if (!is_dir($dir) && !@mkdir($dir, 0755, true)) continue;
        $destPath = $dir . '/' . $filename;
        if ($idx === 0) {
            if (@move_uploaded_file($tmpPath, $destPath)) $savedAtLeastOne = true;
        } elseif ($savedAtLeastOne) {
            @copy($targets[0] . '/' . $filename, $destPath);
        } else {
            if (@move_uploaded_file($tmpPath, $destPath)) $savedAtLeastOne = true;
        }
    }
    if (!$savedAtLeastOne) {
        Response::error('Could not store uploaded PDF.', [], 500);
    }

    $publicUrl = is_dir($rootDir . '/Assets')
        || is_dir($rootDir . '/frontend/public/Assets')
        || is_dir($rootDir . '/frontend/out/Assets')
        || is_dir($rootDir . '/public/Assets')
        || is_dir($rootDir . '/out/Assets')
        ? "/EVENT_SOP/UPDATED/$filename"
        : "/stepcone/stepcone_backend/upload/sops/$deptSlug/$filename";
    foreach ($data['events'] as &$cat) {
        if (!isset($cat['departments']) || !is_array($cat['departments'])) continue;
        foreach ($cat['departments'] as &$dp) {
            if (!isset($dp['events']) || !is_array($dp['events'])) continue;
            foreach ($dp['events'] as &$ev) {
                if (trim((string) ($ev['name'] ?? '')) === $eventName) {
                    $ev['ruleBook'] = $publicUrl;
                    break 3;
                }
            }
        }
    }
    unset($cat, $dp, $ev);

    sc_coord_save_events($data);
    sc_pw_audit($auditPrefix . ' event=' . $eventName . ' file=' . $filename);
    return $publicUrl;
}
