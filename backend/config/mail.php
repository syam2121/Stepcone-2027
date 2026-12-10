<?php
// The STEPCONE sender account for PHPMailer (moved here from db_conn.php).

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

/** Load the bundled PHPMailer classes (once). */
function sc_load_phpmailer(): void
{
    $dir = dirname(__DIR__) . '/phpmailer/src/';
    require_once $dir . 'Exception.php';
    require_once $dir . 'PHPMailer.php';
    require_once $dir . 'SMTP.php';
}

/**
 * Optional second mail account. When the first one refuses to send (daily limit reached, password problem, outage)
 * the mail is tried once more through this one. Set these keys in admin_api/config.php to switch it on:
 *   'smtp2_host', 'smtp2_port' (587), 'smtp2_secure' ('tls' or 'ssl'), 'smtp2_user', 'smtp2_pass', 'smtp2_from'
 * Returns false when no second account is configured.
 */
function sc_smtp_backup($mail): bool
{
    $c = sc_conf();
    if (empty($c['smtp2_host']) || empty($c['smtp2_user']) || empty($c['smtp2_pass'])) {
        return false;
    }
    $mail->Host = $c['smtp2_host'];
    $mail->Port = (int) ($c['smtp2_port'] ?? 587);
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = ($c['smtp2_secure'] ?? 'tls') === 'ssl' ? 'ssl' : 'tls';
    $mail->Username = $c['smtp2_user'];
    $mail->Password = $c['smtp2_pass'];
    $mail->setFrom($c['smtp2_from'] ?? $c['smtp2_user'], 'StepCone Team');
    if (!empty($c['smtp2_plain'])) {          // only for the local test mail catcher: no login, no encryption
        $mail->SMTPAuth = false; $mail->SMTPSecure = ''; $mail->SMTPAutoTLS = false;
    }
    return true;
}
