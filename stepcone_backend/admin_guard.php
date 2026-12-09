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
    if (($payload['sub'] ?? '') !== 'admin') {
        $deny('Not authorised');
    }
})();
