<?php
// Event coordinators: one login per event. A coordinator sees only the registrations of their own event.
// Their token is signed with the same secret as the admin token but carries sub = "coord" and the event name,
// so it opens only coord_* endpoints (admin_guard.php and admin_api refuse it).
require_once dirname(__DIR__) . '/config/database.php';
require_once __DIR__ . '/passwords.php';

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
        event_name VARCHAR(200) NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'approved',
        requested_at DATETIME NULL,
        reviewed_at DATETIME NULL,
        created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY (event_name),
        KEY (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // a table made before approvals existed: add the columns; every earlier account counts as approved
    if (!$db->query("SHOW COLUMNS FROM coordinators LIKE 'status'")->fetch()) {
        $db->exec("ALTER TABLE coordinators ADD COLUMN status VARCHAR(10) NOT NULL DEFAULT 'approved', ADD COLUMN requested_at DATETIME NULL, ADD COLUMN reviewed_at DATETIME NULL, ADD KEY (status)");
    }
    $done = true;
}

/** Names of all events on the website (the editor's saved copy first), so a request can only name a real event. */
function sc_coord_event_names(): array
{
    $files = [dirname(__DIR__) . '/admin_api/content/events.json', dirname(__DIR__, 2) . '/Assets/events.json', dirname(__DIR__, 2) . '/public/Assets/events.json'];
    foreach ($files as $f) {
        if (!is_file($f)) continue;
        $data = json_decode((string) file_get_contents($f), true);
        if (!is_array($data)) continue;
        $names = [];
        $walk = function ($n) use (&$walk, &$names) {
            if (!is_array($n)) return;
            if (isset($n['name'], $n['registrationFee']) && is_string($n['name'])) $names[trim($n['name'])] = true;
            foreach ($n as $c) $walk($c);
        };
        $walk($data);
        if ($names) return array_keys($names);
    }
    return [];
}

function sc_coord_b64u(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function sc_coord_make_token(string $username, string $event, int $ttl = 86400): string
{
    $secret = (string) (sc_conf()['secret'] ?? '');
    $p = sc_coord_b64u(json_encode(['sub' => 'coord', 'user' => $username, 'event' => $event, 'exp' => time() + $ttl]));
    return $p . '.' . sc_coord_b64u(hash_hmac('sha256', $p, $secret, true));
}

/** Stops the request unless it carries a valid coordinator token (header X-Coord-Token). Returns the token payload. */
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
        $deny('Coordinator login is not configured on the server.', 503);
    }
    $parts = explode('.', (string) ($_SERVER['HTTP_X_COORD_TOKEN'] ?? ''));
    if (count($parts) !== 2 || !hash_equals(sc_coord_b64u(hash_hmac('sha256', $parts[0], $secret, true)), $parts[1])) {
        $deny('Not authorised');
    }
    $p = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/')), true);
    if (!is_array($p) || ($p['sub'] ?? '') !== 'coord' || ($p['exp'] ?? 0) < time() || empty($p['event'])) {
        $deny('Session expired. Please sign in again.');
    }
    return $p;
}
