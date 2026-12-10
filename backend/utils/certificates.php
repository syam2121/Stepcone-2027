<?php
// Shared Certificate schema, template defaults, unique SC27 ID generator, and certificate email delivery helpers.
require_once dirname(__DIR__) . '/config/database.php';
require_once __DIR__ . '/features.php';
require_once __DIR__ . '/passwords.php';

function sc_cert_default_fields(): array
{
    return [
        'recipient_name' => ['enabled' => true, 'x' => 50, 'y' => 48, 'fontSize' => 56, 'color' => '#0f172a', 'align' => 'center', 'bold' => true, 'uppercase' => false, 'maxWidth' => 76],
        'event_name' => ['enabled' => true, 'x' => 50, 'y' => 58, 'fontSize' => 34, 'color' => '#1d6fb8', 'align' => 'center', 'bold' => true, 'uppercase' => false, 'maxWidth' => 74],
        'role_label' => ['enabled' => true, 'x' => 50, 'y' => 37, 'fontSize' => 26, 'color' => '#1a7a34', 'align' => 'center', 'bold' => true, 'uppercase' => true, 'maxWidth' => 60],
        'branch' => ['enabled' => false, 'x' => 50, 'y' => 53, 'fontSize' => 24, 'color' => '#334155', 'align' => 'center', 'bold' => false, 'uppercase' => true, 'maxWidth' => 65],
        'college' => ['enabled' => true, 'x' => 50, 'y' => 64, 'fontSize' => 24, 'color' => '#334155', 'align' => 'center', 'bold' => false, 'uppercase' => false, 'maxWidth' => 74],
        'team_name' => ['enabled' => false, 'x' => 50, 'y' => 69, 'fontSize' => 22, 'color' => '#475569', 'align' => 'center', 'bold' => false, 'uppercase' => false, 'maxWidth' => 65],
        'body_text' => ['enabled' => false, 'x' => 50, 'y' => 61, 'fontSize' => 26, 'color' => '#1e293b', 'align' => 'center', 'bold' => false, 'uppercase' => false, 'maxWidth' => 76],
        'cert_id' => ['enabled' => true, 'x' => 20, 'y' => 89, 'fontSize' => 20, 'color' => '#0f172a', 'align' => 'left', 'bold' => true, 'uppercase' => true, 'maxWidth' => 38],
        'issued_date' => ['enabled' => true, 'x' => 80, 'y' => 89, 'fontSize' => 20, 'color' => '#334155', 'align' => 'right', 'bold' => false, 'uppercase' => false, 'maxWidth' => 35],
        'verify_url' => ['enabled' => true, 'x' => 50, 'y' => 94, 'fontSize' => 16, 'color' => '#475569', 'align' => 'center', 'bold' => false, 'uppercase' => false, 'maxWidth' => 84],
    ];
}

function sc_cert_default_layout(): array
{
    return [
        'mode' => 'builtin', // 'builtin' | 'custom'
        'nameY' => 47,
        'bodyY' => 60,
        'metaY' => 72,
        'footerY' => 84,
        'showBorder' => true,
        'showQrBadge' => true,
        'fields' => sc_cert_default_fields(),
    ];
}

function sc_cert_merge_layout(?array $raw): array
{
    $def = sc_cert_default_layout();
    $raw = is_array($raw) ? $raw : [];
    $out = array_merge($def, $raw);
    $rawFields = is_array($raw['fields'] ?? null) ? $raw['fields'] : [];
    $fields = [];
    foreach ($def['fields'] as $k => $fDef) {
        $fIn = is_array($rawFields[$k] ?? null) ? $rawFields[$k] : [];
        $fields[$k] = array_merge($fDef, $fIn);
    }
    $out['fields'] = $fields;
    return $out;
}

function sc_cert_default_template(string $eventName = 'DEFAULT'): array
{
    return [
        'event_name' => $eventName ?: 'DEFAULT',
        'title' => 'CERTIFICATE OF PARTICIPATION',
        'subtitle' => 'IS PROUDLY PRESENTED TO',
        'body_text' => 'for active participation in {event} at STEPCONE 2027, organized by GMR Institute of Technology, Rajam on 29 & 30 January 2027.',
        'accent_color' => '#1d6fb8',
        'secondary_color' => '#1a7a34',
        'bg_image' => '',
        'signatory_left' => 'Dr. B. V. Suresh, Convenor',
        'signatory_right' => 'Dr. C. L. V. R. S. V. Prasad, Principal',
        'layout' => sc_cert_default_layout(),
    ];
}

function sc_cert_ensure_tables(PDO $db): void
{
    static $done = false;
    if ($done) return;

    sc_attendance_ensure_cols($db);

    $flag = dirname(__DIR__) . '/admin_api/state/schema_v27_certs2.flag';
    if (is_file($flag)) {
        $done = true;
        return;
    }

    $db->exec("CREATE TABLE IF NOT EXISTS `certificate_templates` (
        `id` INT AUTO_INCREMENT PRIMARY KEY,
        `event_name` VARCHAR(200) NOT NULL UNIQUE,
        `title` VARCHAR(160) NOT NULL DEFAULT 'CERTIFICATE OF PARTICIPATION',
        `subtitle` VARCHAR(160) NOT NULL DEFAULT 'IS PROUDLY PRESENTED TO',
        `body_text` TEXT NOT NULL,
        `accent_color` VARCHAR(20) NOT NULL DEFAULT '#1d6fb8',
        `secondary_color` VARCHAR(20) NOT NULL DEFAULT '#1a7a34',
        `bg_image` VARCHAR(320) NULL DEFAULT '',
        `signatory_left` VARCHAR(140) NOT NULL DEFAULT 'Dr. B. V. Suresh, Convenor',
        `signatory_right` VARCHAR(140) NOT NULL DEFAULT 'Dr. C. L. V. R. S. V. Prasad, Principal',
        `layout_json` TEXT NULL,
        `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $db->exec("CREATE TABLE IF NOT EXISTS `certificates` (
        `id` INT AUTO_INCREMENT PRIMARY KEY,
        `cert_id` VARCHAR(32) NOT NULL UNIQUE,
        `event_row_id` INT NOT NULL,
        `Eventname` VARCHAR(200) NOT NULL,
        `teamId` VARCHAR(40) NOT NULL DEFAULT '',
        `team_name` VARCHAR(140) NOT NULL DEFAULT '',
        `award_label` VARCHAR(80) NOT NULL DEFAULT 'PARTICIPATION',
        `recipient_name` VARCHAR(140) NOT NULL,
        `recipient_email` VARCHAR(160) NOT NULL,
        `branch` VARCHAR(60) NOT NULL DEFAULT '',
        `college` VARCHAR(200) NOT NULL DEFAULT 'GMRIT',
        `status` VARCHAR(16) NOT NULL DEFAULT 'issued',
        `image_path` VARCHAR(320) NULL DEFAULT '',
        `emailed_at` DATETIME NULL,
        `issued_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `issued_by` VARCHAR(60) NOT NULL DEFAULT 'admin',
        `revoked_at` DATETIME NULL,
        UNIQUE KEY `uq_cert_event_row` (`event_row_id`),
        KEY `idx_cert_event` (`Eventname`),
        KEY `idx_cert_email` (`recipient_email`),
        KEY `idx_cert_status` (`status`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Non-destructive column check for upgraded award/team fields
    try {
        $cols = array_column($db->query('SHOW COLUMNS FROM `certificates`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
        if (!in_array('award_label', $cols, true)) {
            $db->exec("ALTER TABLE `certificates` ADD COLUMN `award_label` VARCHAR(80) NOT NULL DEFAULT 'PARTICIPATION' AFTER `teamId`");
        }
        if (!in_array('team_name', $cols, true)) {
            $db->exec("ALTER TABLE `certificates` ADD COLUMN `team_name` VARCHAR(140) NOT NULL DEFAULT '' AFTER `teamId`");
        }
    } catch (Throwable $e) {
        error_log('sc_cert_ensure_tables col check: ' . $e->getMessage());
    }

    // Seed DEFAULT template if absent
    $def = sc_cert_default_template('DEFAULT');
    $chk = $db->prepare("SELECT COUNT(*) FROM `certificate_templates` WHERE `event_name` = 'DEFAULT'");
    $chk->execute();
    if ((int) $chk->fetchColumn() === 0) {
        $ins = $db->prepare("INSERT INTO `certificate_templates`
            (event_name, title, subtitle, body_text, accent_color, secondary_color, bg_image, signatory_left, signatory_right, layout_json)
            VALUES (:ev, :ti, :sub, :body, :ac, :sc, '', :sl, :sr, :lj)");
        $ins->execute([
            ':ev' => 'DEFAULT',
            ':ti' => $def['title'],
            ':sub' => $def['subtitle'],
            ':body' => $def['body_text'],
            ':ac' => $def['accent_color'],
            ':sc' => $def['secondary_color'],
            ':sl' => $def['signatory_left'],
            ':sr' => $def['signatory_right'],
            ':lj' => json_encode($def['layout']),
        ]);
    }
    @file_put_contents($flag, 'ok', LOCK_EX);
    $done = true;
}

function sc_cert_format_tpl(array $row): array
{
    $def = sc_cert_default_template((string) ($row['event_name'] ?? 'DEFAULT'));
    $layout = json_decode((string) ($row['layout_json'] ?? ''), true);
    return [
        'event_name' => (string) ($row['event_name'] ?? $def['event_name']),
        'title' => trim((string) ($row['title'] ?? '')) ?: $def['title'],
        'subtitle' => trim((string) ($row['subtitle'] ?? '')) ?: $def['subtitle'],
        'body_text' => trim((string) ($row['body_text'] ?? '')) ?: $def['body_text'],
        'accent_color' => preg_match('/^#[0-9A-Fa-f]{3,8}$/', (string) ($row['accent_color'] ?? '')) ? $row['accent_color'] : $def['accent_color'],
        'secondary_color' => preg_match('/^#[0-9A-Fa-f]{3,8}$/', (string) ($row['secondary_color'] ?? '')) ? $row['secondary_color'] : $def['secondary_color'],
        'bg_image' => (string) ($row['bg_image'] ?? ''),
        'signatory_left' => (string) ($row['signatory_left'] ?? $def['signatory_left']),
        'signatory_right' => (string) ($row['signatory_right'] ?? $def['signatory_right']),
        'layout' => sc_cert_merge_layout(is_array($layout) ? $layout : []),
        'updated_at' => (string) ($row['updated_at'] ?? ''),
    ];
}

function sc_cert_get_template(PDO $db, string $eventName): array
{
    sc_cert_ensure_tables($db);
    $st = $db->prepare('SELECT * FROM `certificate_templates` WHERE `event_name` = :ev LIMIT 1');
    $st->execute([':ev' => $eventName]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row && $eventName !== 'DEFAULT') {
        $st->execute([':ev' => 'DEFAULT']);
        $row = $st->fetch(PDO::FETCH_ASSOC);
    }
    return $row ? sc_cert_format_tpl($row) : sc_cert_default_template($eventName ?: 'DEFAULT');
}

function sc_cert_generate_id(PDO $db): string
{
    $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    for ($try = 0; $try < 15; $try++) {
        $part = static function (int $len) use ($alphabet): string {
            $s = '';
            $max = strlen($alphabet) - 1;
            for ($i = 0; $i < $len; $i++) {
                $s .= $alphabet[random_int(0, $max)];
            }
            return $s;
        };
        $code = 'SC27-' . $part(4) . '-' . $part(4);
        $chk = $db->prepare('SELECT 1 FROM `certificates` WHERE `cert_id` = :c LIMIT 1');
        $chk->execute([':c' => $code]);
        if (!$chk->fetchColumn()) return $code;
    }
    return 'SC27-' . strtoupper(bin2hex(random_bytes(4)));
}

function sc_cert_site_url(): string
{
    if (function_exists('sc_site_base_url')) {
        return sc_site_base_url();
    }
    $local = dirname(__DIR__) . '/local_test/config.local.php';
    $cfgFile = is_file($local) ? $local : dirname(__DIR__) . '/admin_api/config.php';
    $cfg = is_file($cfgFile) ? require $cfgFile : [];
    if (!empty($cfg['site_url'])) {
        return rtrim((string) $cfg['site_url'], '/');
    }
    $fwdHttps = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    $https = $fwdHttps || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
    $pos = stripos($script, '/stepcone_backend');
    $mount = $pos !== false ? substr($script, 0, $pos) : '/stepcone';
    return rtrim(($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $mount, '/');
}

function sc_cert_send_email(array $certRow, ?string $pngBinary = null): bool
{
    $to = strtolower(trim((string) ($certRow['recipient_email'] ?? '')));
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException('Invalid recipient email.');
    }

    $local = dirname(__DIR__) . '/local_test/config.local.php';
    $cfgFile = is_file($local) ? $local : dirname(__DIR__) . '/admin_api/config.php';
    $c = is_file($cfgFile) ? require $cfgFile : [];
    if (empty($c['smtp_user']) || empty($c['smtp_pass'])) {
        throw new RuntimeException('SMTP mail credentials are not configured in admin_api/config.php.');
    }

    sc_load_phpmailer();
    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    $mail->Host = $c['smtp_host'] ?? 'smtp.gmail.com';
    if (!empty($c['smtp_port'])) {
        $mail->Port = (int) $c['smtp_port'];
        $mail->SMTPAuth = false;
        $mail->SMTPSecure = '';
        $mail->SMTPAutoTLS = false;
    }
    $mail->Username = $c['smtp_user'] ?? '';
    $mail->Password = $c['smtp_pass'] ?? '';
    $mail->setFrom($c['smtp_from'] ?? ($c['smtp_user'] ?? ''), 'STEPCONE 2027 · GMRIT');
    $mail->CharSet = 'UTF-8';
    $mail->addAddress($to, (string) ($certRow['recipient_name'] ?? 'Participant'));
    $mail->isHTML(true);

    $certId = (string) $certRow['cert_id'];
    $evName = (string) $certRow['Eventname'];
    $recName = (string) $certRow['recipient_name'];
    $award = trim((string) ($certRow['award_label'] ?? 'PARTICIPATION')) ?: 'PARTICIPATION';
    $verifyUrl = sc_cert_site_url() . '/verify?id=' . rawurlencode($certId);
    $h = static fn($v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');

    $mail->Subject = 'STEPCONE 2027 Certificate: ' . $evName . ' (' . $certId . ')';
    $mail->Body = "
    <div style='font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a; max-width: 640px; margin: 0 auto;'>
      <h2 style='color: #1a7a34; text-align: center; margin-bottom: 6px;'>STEPCONE 2027 · Official Event Certificate</h2>
      <p>Dear <strong>" . $h($recName) . "</strong>,</p>
      <p>Congratulations! Your <strong>" . $h($award) . "</strong> certificate for attending <strong>" . $h($evName) . "</strong> at STEPCONE 2027, GMR Institute of Technology, Rajam is attached to this email.</p>
      <div style='margin: 20px 0; padding: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center;'>
        <div style='font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #475569;'>Unique Certificate Verification ID</div>
        <div style='font-size: 20px; font-weight: 800; color: #1d6fb8; margin: 6px 0 12px;'>" . $h($certId) . "</div>
        <a href='" . $h($verifyUrl) . "' style='display:inline-block;padding:10px 22px;background:#1a7a34;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;'>Verify &amp; Download Certificate</a>
      </div>
      <p style='font-size: 13px; color: #475569;'>Verify authenticity online anytime at: <a href='" . $h($verifyUrl) . "'>" . $h($verifyUrl) . "</a></p>
      <hr style='border: none; height: 1px; background: #e2e8f0; margin: 20px 0;'>
      <p style='text-align: center; font-size: 12px; color: #64748b;'>
        <strong>STEPCONE 2027 Team · GMRIT</strong><br>
        Email: stepcone@gmrit.edu.in · Help desk: +91 63000 74335 (Manohar) · +91 80744 74892 (Kyathi)
      </p>
    </div>";

    if ($pngBinary !== null && $pngBinary !== '') {
        $safeSlug = preg_replace('/[^A-Za-z0-9_-]+/', '_', $evName . '_' . $recName);
        $mail->addStringAttachment($pngBinary, 'STEPCONE2027_' . trim($safeSlug, '_') . '.png', 'base64', 'image/png');
    }

    try {
        return $mail->send();
    } catch (Throwable $e) {
        if (!empty($c['smtp2_host']) && !empty($c['smtp2_user']) && !empty($c['smtp2_pass'])) {
            $mail->Host = $c['smtp2_host'];
            $mail->Port = (int) ($c['smtp2_port'] ?? 587);
            $mail->SMTPAuth = true;
            $mail->SMTPSecure = ($c['smtp2_secure'] ?? 'tls') === 'ssl' ? 'ssl' : 'tls';
            $mail->Username = $c['smtp2_user'];
            $mail->Password = $c['smtp2_pass'];
            $mail->setFrom($c['smtp2_from'] ?? $c['smtp2_user'], 'STEPCONE 2027 · GMRIT');
            return $mail->send();
        }
        throw $e;
    }
}
