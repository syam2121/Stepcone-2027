<?php
// Change ONLY the admin password (every other value in config.php stays as it is).
// Run in a terminal inside this folder:   php change_admin_password.php NEWPASSWORD   (at least 10 characters)
// Then upload config.php to the server. Signed-in admins are signed out if you also add --new-secret
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$pw = $argv[1] ?? '';
if (strlen($pw) < 10) { fwrite(STDERR, "Usage: php change_admin_password.php NEWPASSWORD [--new-secret]   (password: 10+ characters)\n"); exit(1); }
$file = __DIR__ . '/config.php';
$cfg = require $file;
$cfg['admin_hash'] = password_hash($pw, PASSWORD_DEFAULT);
if (in_array('--new-secret', $argv, true)) $cfg['secret'] = bin2hex(random_bytes(32));
file_put_contents($file, "<?php\nreturn " . var_export($cfg, true) . ";\n", LOCK_EX);
echo "Admin password changed. Upload admin_api/config.php to the server.\n";
