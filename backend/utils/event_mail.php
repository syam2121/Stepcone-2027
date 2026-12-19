<?php
// Shared confirmation email template & sender for event registrations (used by both Easebuzz callback and Admin approval).

function sc_mail_h($v): string
{
    return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
}

function sc_render_and_send_confirm_mails(array $rows, string $waLink, string $profileUrl, callable $makeMailer, callable $sendMail): array
{
    $lead = $rows[0] ?? null;
    if (!$lead) return ['sent' => 0, 'failed' => 0, 'wa_attached' => false];

    $eventName = trim((string) ($lead['Eventname'] ?? ''));
    $teamId = (string) ($lead['teamId'] ?? '');
    $teamName = (string) ($lead['Teamname'] ?? '');

    $table = '';
    $recipients = [];
    foreach ($rows as $m) {
        $table .= '<tr><td style="border:1px solid #ddd;padding:8px;">' . sc_mail_h($m['name'] ?? '') . '</td>'
            . '<td style="border:1px solid #ddd;padding:8px;">' . sc_mail_h($m['email'] ?? '') . '</td>'
            . '<td style="border:1px solid #ddd;padding:8px;">' . sc_mail_h($m['mobile'] ?? '') . '</td></tr>';
        $em = strtolower(trim((string) ($m['email'] ?? '')));
        if ($em !== '' && filter_var($em, FILTER_VALIDATE_EMAIL)) {
            $recipients[$em] = $m['name'] ?: ($lead['name'] ?? 'Participant');
        }
    }

    $waSection = '';
    if ($waLink !== '') {
        $waEsc = sc_mail_h($waLink);
        $waSection = "
            <div style='margin: 22px 0; padding: 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; text-align: center;'>
                <p style='margin: 0 0 10px; font-weight: bold; color: #166534;'>Join the Official Event WhatsApp Group for updates &amp; schedules</p>
                <a href='$waEsc' style='display:inline-block;padding:10px 22px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;'>Join WhatsApp Group</a>
                <p style='margin: 8px 0 0; font-size: 12px; color: #475569; word-break: break-all;'>$waEsc</p>
            </div>";
    }
    $profileEsc = sc_mail_h($profileUrl);

    $sent = 0;
    $failed = 0;
    foreach ($recipients as $toEmail => $toName) {
        try {
            $mail = $makeMailer();
            $mail->addAddress($toEmail, (string) $toName);
            $mail->isHTML(true);
            $mail->Subject = 'STEPCONE 2027 Registration Confirmed: ' . $eventName;
            $mail->Body = "
        <div style='font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 640px; margin: 0 auto;'>
            <h2 style='color: #4f5625; text-align: center; margin-bottom: 6px;'>STEPCONE 2027 · Event Registration Confirmed</h2>
            <p>Dear <strong>" . sc_mail_h($toName) . "</strong>,</p>
            <p>Your registration for <strong>" . sc_mail_h($eventName) . "</strong> is confirmed (Team: <b style='color: #2563eb;'>" . sc_mail_h($teamName) . "</b>).</p>
            <p style='font-size: 1.05em;'><strong>Team ID:</strong> <span style='color: #2563eb;'>" . sc_mail_h($teamId) . "</span></p>
            $waSection
            <p>Team members registered:</p>
            <table style='border-collapse: collapse; width: 100%; margin: 14px 0;'>
                <thead>
                    <tr style='background-color: #f1f5f9;'>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Name</th>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Email</th>
                        <th style='border: 1px solid #ddd; padding: 8px; text-align: left;'>Mobile</th>
                    </tr>
                </thead>
                <tbody>$table</tbody>
            </table>
            <p>You can also view your registration status and WhatsApp group link anytime in your <a href='$profileEsc' style='color: #2563eb; font-weight: bold;'>Student Profile</a>.</p>
            <hr style='border: none; height: 1px; background: #e2e8f0; margin: 20px 0;'>
            <p style='text-align: center; font-size: 0.9em; color: #64748b;'>
                <strong>STEPCONE 2027 Team · GMRIT</strong><br>
                Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in' style='color: #2563eb;'>stepcone@gmritdu.edu.in</a> · Help desk: +91 80744 74892 (P. Khyathi Hasini, Vice-President) · +91 94942 75867 (V. V. Pavan Naidu, Joint Secretary 4)
            </p>
        </div>";
            $sendMail($mail);
            $sent++;
        } catch (Throwable $e) {
            $failed++;
            error_log('sc_render_and_send_confirm_mails failed for ' . $toEmail . ': ' . $e->getMessage());
        }
    }
    return ['sent' => $sent, 'failed' => $failed, 'wa_attached' => ($waLink !== '')];
}
