<?php
// Included at the top of every admin/treasurer endpoint (sc_*.php). Stops the request unless it
// carries a valid admin token in the X-Admin-Token header. Tokens come from the admin login
// (admin_api/index.php?action=login), are signed with the secret in admin_api/config.php and
// expire after 7 days. The admin and treasurer dashboards send the header automatically.

(function () {
    $deny = function (string $message, int $code = 401) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['status' => 'error', 'message' => $message]);
        exit;
    };

    $local = dirname(__DIR__) . '/local_test/config.local.php';
    $cfgFile = is_file($local) ? $local : __DIR__ . '/admin_api/config.php';
    $cfg = is_file($cfgFile) ? require $cfgFile : [];
    if (empty($cfg['secret'])) {
        $deny('Admin login is not configured on the server.', 503);
    }

    $token = (string) ($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '');
    $parts = explode('.', $token);
    if (count($parts) !== 2) {
        $deny('Not authorised');
    }
    $b64u = function (string $s): string {
        return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    };
    $expected = $b64u(hash_hmac('sha256', $parts[0], $cfg['secret'], true));
    if (!hash_equals($expected, $parts[1])) {
        $deny('Not authorised');
    }
    $payload = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/')), true);
    if (!is_array($payload) || ($payload['exp'] ?? 0) < time()) {
        $deny('Session expired. Please sign in again.');
    }
    // event coordinators have their own token type; it must never open admin or treasurer endpoints
    $sub = (string) ($payload['sub'] ?? '');
    if ($sub === 'admin') {
        return;
    }
    if ($sub === 'treasurer') {
        $stateDir = __DIR__ . '/admin_api/state';
        if (is_file($stateDir . '/treasurer_off.flag')) {
            $deny('Treasurer dashboard is turned off.', 403);
        }
        $trFile = $stateDir . '/treasurer_auth.json';
        $tr = is_file($trFile) ? json_decode((string) @file_get_contents($trFile), true) : null;
        if (!is_array($tr) || empty($tr['enabled']) || empty($tr['password_hash']) || (int) ($payload['rev'] ?? 0) !== max(1, (int) ($tr['rev'] ?? 1))) {
            $deny('Session expired. Please sign in again.', 401);
        }
        $script = basename((string) ($_SERVER['SCRIPT_NAME'] ?? ''));
        $allowedForTreasurer = [
            'sc_treasurer_package_stats.php',
            'sc_treasurer_external_list.php',
            'sc_treasurer_fetch_pending.php',
            'sc_treasurer_non_registered_stats.php',
            'sc_treasurer_non_registered_list.php',
            'sc_treasurer_update_status.php',
            'sc_treasurer_sync_easebuzz.php',
            'sc_treasurer_delete_pending.php',
            'sc_treasurer_referrals.php',
            'sc_admin.php',
        ];
        if (!in_array($script, $allowedForTreasurer, true)) {
            $deny('Not authorised', 403);
        }
        return;
    }
    $deny('Not authorised');
})();
