<?php
// One place for the database and mail login used by the older endpoints (login, sign-up, profile, admin lists ...).
// The values live in admin_api/config.php, which the web server refuses to serve. Change them there only.
function sc_conf(): array
{
    static $c = null;
    if ($c === null) {
        // test copy on a developer's computer: local_test/config.local.php (that folder is never uploaded)
        $local = dirname(__DIR__) . '/local_test/config.local.php';
        $f = is_file($local) ? $local : __DIR__ . '/admin_api/config.php';
        $c = is_file($f) ? require $f : [];
    }
    return $c;
}

function sc_pdo(): PDO
{
    $c = sc_conf();
    // persistent: the connection to the (remote) database is reused between requests instead of opened again each time
    return new PDO("mysql:host={$c['db_host']};" . (!empty($c['db_port']) ? "port={$c['db_port']};" : '') . "dbname={$c['db_name']};charset=utf8mb4", $c['db_user'], $c['db_pass'], [PDO::ATTR_PERSISTENT => true]);
}

/** @return mysqli|false */
function sc_mysqli()
{
    $c = sc_conf();
    return @mysqli_connect('p:' . $c['db_host'], $c['db_user'], $c['db_pass'], $c['db_name'], (int) ($c['db_port'] ?? 3306));
}

/** Fill in the STEPCONE sender account on a PHPMailer object. */
function sc_smtp($mail): void
{
    $c = sc_conf();
    $mail->Host = $c['smtp_host'] ?? 'smtp.gmail.com';
    if (!empty($c['smtp_port'])) {          // local mail catcher: plain SMTP, no login, no encryption
        $mail->Port = (int) $c['smtp_port']; $mail->SMTPAuth = false; $mail->SMTPSecure = ''; $mail->SMTPAutoTLS = false;
    }
    $mail->Username = $c['smtp_user'] ?? '';
    $mail->Password = $c['smtp_pass'] ?? '';
    $mail->setFrom($c['smtp_from'] ?? ($c['smtp_user'] ?? ''), 'StepCone Team');
}
