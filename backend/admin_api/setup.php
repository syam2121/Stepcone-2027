<?php
// One-time setup. Run on the server:  php setup.php <admin-email> <admin-password>
// Optional overrides: --db-host= --db-name= --db-user= --db-pass=
// By default DB details are read from ../login.php so nothing is typed twice.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$pos = [];
$opts = [];
foreach (array_slice($argv, 1) as $a) {
    if (preg_match('/^--([a-z-]+)=(.*)$/s', $a, $m)) $opts[$m[1]] = $m[2]; else $pos[] = $a;
}
if (count($pos) < 2) { fwrite(STDERR, "Usage: php setup.php <admin-email> <admin-password> [--db-host= --db-name= --db-user= --db-pass=]\n"); exit(1); }
[$email, $password] = $pos;
// The login name can be an email or a plain username such as "admin".
if (!preg_match('/^[A-Za-z0-9._@+-]{3,100}$/', $email)) { fwrite(STDERR, "Login name must be 3-100 characters: letters, digits and . _ @ + -\n"); exit(1); }
if (strlen($password) < 10) { fwrite(STDERR, "Admin password must be at least 10 characters.\n"); exit(1); }

$db = ['host' => $opts['db-host'] ?? null, 'name' => $opts['db-name'] ?? null, 'user' => $opts['db-user'] ?? null, 'pass' => $opts['db-pass'] ?? null];
if (in_array(null, $db, true)) {
    $src = @file_get_contents(__DIR__ . '/../login.php');
    if ($src && preg_match('/new PDO\(\s*"mysql:host=([^;"]+);dbname=([^"]+)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"/', $src, $m)) {
        $db = ['host' => $db['host'] ?? $m[1], 'name' => $db['name'] ?? $m[2], 'user' => $db['user'] ?? $m[3], 'pass' => $db['pass'] ?? $m[4]];
    } else {
        fwrite(STDERR, "Could not read DB details from ../login.php; pass --db-host/--db-name/--db-user/--db-pass.\n"); exit(1);
    }
}

$cfg = [
    'db_host' => $db['host'], 'db_name' => $db['name'], 'db_user' => $db['user'], 'db_pass' => $db['pass'],
    'admin_email' => $email,
    'admin_hash' => password_hash($password, PASSWORD_DEFAULT),
    'secret' => bin2hex(random_bytes(32)),
    'allowed_origins' => [],
];
file_put_contents(__DIR__ . '/config.php', "<?php\nreturn " . var_export($cfg, true) . ";\n");
@chmod(__DIR__ . '/config.php', 0600);
if (!is_dir(__DIR__ . '/state')) mkdir(__DIR__ . '/state', 0750, true);
echo "Admin API configured for $email\n";
