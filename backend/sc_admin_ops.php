<?php
// Admin-only Registration, Spot Entry, Email Broadcast & Student Account Operations API.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/features.php';
require_once __DIR__ . '/utils/passwords.php';
require_once __DIR__ . '/utils/event_mail.php';
require_once __DIR__ . '/utils/pass_prices.php';
sc_json_headers('GET, POST, OPTIONS', 'Content-Type, X-Admin-Token');
require __DIR__ . '/admin_guard.php';

Response::requireMethod('POST');
$in = Response::input();
$action = trim((string) ($_GET['action'] ?? ($in['action'] ?? '')));
$db = sc_db();
sc_attendance_ensure_cols($db);

function sc_ops_site_url(): string
{
    return sc_site_base_url();
}

require_once __DIR__ . '/config/mail.php';

function sc_ops_mailer()
{
    sc_load_phpmailer();
    if (!sc_smtp_accounts(true)) {
        throw new RuntimeException('SMTP mail credentials are not configured in admin_api/config.php or SMTP pool.');
    }
    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->SMTPAuth = true;
    $mail->SMTPSecure = 'tls';
    $mail->Port = 587;
    sc_smtp($mail, 'STEPCONE 2027 · GMRIT');
    $mail->CharSet = 'UTF-8';
    return $mail;
}

function sc_ops_send_with_fallback($mail): bool
{
    return sc_smtp_send($mail, 'STEPCONE 2027 · GMRIT');
}

if ($action === 'manual_register') {
    $eventName = trim((string) ($in['eventName'] ?? ''));
    $teamName = trim((string) ($in['teamName'] ?? ''));
    $gameCategory = trim((string) ($in['gameCategory'] ?? ($in['category'] ?? '')));
    $membersIn = is_array($in['members'] ?? null) ? $in['members'] : [];
    $amount = trim((string) ($in['amount'] ?? '0'));
    $transStatus = strtolower(trim((string) ($in['transStatus'] ?? 'success'))) === 'pending' ? 'pending' : 'success';
    $attended = !empty($in['attended']) ? 1 : 0;
    $sendMail = !empty($in['sendMail']) && $transStatus === 'success';
    $allowMissing = !empty($in['allowMissing']);

    if ($eventName === '' || !$membersIn) {
        Response::error('Event name and at least one member are required.');
    }

    // Load live event definition to confirm fee if amount is blank
    [, $evDoc] = sc_coord_load_events();
    $foundEv = null;
    foreach (($evDoc['events'] ?? []) as $cat) {
        foreach (($cat['departments'] ?? []) as $dp) {
            foreach (($dp['events'] ?? []) as $ev) {
                if (trim((string) ($ev['name'] ?? '')) === $eventName) {
                    $foundEv = $ev;
                    break 3;
                }
            }
        }
    }
    if ($amount === '' || !is_numeric($amount)) {
        $amount = is_numeric($foundEv['registrationFee'] ?? null) ? (string) $foundEv['registrationFee'] : '0';
    }
    $amountStr = number_format((float) $amount, 2, '.', '');

    // Detect optional columns on gmrit, non_gmrit, events once
    $gCols = [];
    $nCols = [];
    $eCols = [];
    try { $gCols = array_column($db->query('SHOW COLUMNS FROM `gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field'); } catch (Throwable $ce) {}
    try { $nCols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field'); } catch (Throwable $ce) {}
    try { $eCols = array_column($db->query('SHOW COLUMNS FROM `events`')->fetchAll(PDO::FETCH_ASSOC), 'Field'); } catch (Throwable $ce) {}
    $gJntuCol = in_array('jntuno', $gCols, true) ? 'jntuno' : (in_array('jntu', $gCols, true) ? 'jntu' : '');
    $nClgCol = in_array('clg_name', $nCols, true) ? 'clg_name' : (in_array('college', $nCols, true) ? 'college' : 'clg_name');
    $hasEvCategory = in_array('category', $eCols, true);

    $resolved = [];
    $seenEmails = [];
    foreach ($membersIn as $idx => $m) {
        $email = strtolower(trim((string) ($m['email'] ?? '')));
        $mobile = preg_replace('/\D+/', '', (string) ($m['mobile'] ?? ''));
        if (strlen($mobile) === 12 && strpos($mobile, '91') === 0) $mobile = substr($mobile, 2);
        if (strlen($mobile) === 11 && $mobile[0] === '0') $mobile = substr($mobile, 1);
        $typedName = trim((string) ($m['name'] ?? ''));
        $typedBranch = trim((string) ($m['branch'] ?? ''));
        $typedTerm = trim((string) ($m['term'] ?? ''));
        $typedGender = trim((string) ($m['gender'] ?? ''));
        $typedCollege = trim((string) ($m['college'] ?? ($m['clg_name'] ?? '')));
        $typedJntu = strtoupper(trim((string) ($m['jntu'] ?? '')));
        $typedAff = trim((string) ($m['affiliated'] ?? ''));

        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid email address on member #' . ($idx + 1) . '.');
        }
        if (isset($seenEmails[$email])) {
            Response::error('Duplicate member email: ' . $email);
        }
        $seenEmails[$email] = true;

        $stG = $db->prepare('SELECT id, username, email, mobile, branch, term, gender, affiliated FROM `gmrit` WHERE LOWER(TRIM(email)) = ? LIMIT 1');
        $stG->execute([$email]);
        $acct = $stG->fetch(PDO::FETCH_ASSOC);
        $acctTable = $acct ? 'gmrit' : '';
        if (!$acct) {
            $stN = $db->prepare("SELECT id, username, email, mobile, branch, term, gender, `$nClgCol` AS clg_name, affiliated FROM `non_gmrit` WHERE LOWER(TRIM(email)) = ? LIMIT 1");
            $stN->execute([$email]);
            $acct = $stN->fetch(PDO::FETCH_ASSOC);
            if ($acct) $acctTable = 'non_gmrit';
        }

        if ($acct) {
            // Backfill missing/updated profile fields on existing student account when provided in Spot modal
            $updSets = [];
            $updVals = [];
            if ($mobile !== '' && trim((string) ($acct['mobile'] ?? '')) === '') { $updSets[] = 'mobile = ?'; $updVals[] = $mobile; }
            if ($typedBranch !== '' && (trim((string) ($acct['branch'] ?? '')) === '' || $typedBranch !== trim((string) ($acct['branch'] ?? '')))) { $updSets[] = 'branch = ?'; $updVals[] = $typedBranch; }
            if ($typedTerm !== '' && (trim((string) ($acct['term'] ?? '')) === '' || $typedTerm !== trim((string) ($acct['term'] ?? '')))) { $updSets[] = 'term = ?'; $updVals[] = $typedTerm; }
            if ($typedGender !== '' && trim((string) ($acct['gender'] ?? '')) === '') { $updSets[] = 'gender = ?'; $updVals[] = $typedGender; }
            if ($acctTable === 'non_gmrit' && $typedCollege !== '' && trim((string) ($acct['clg_name'] ?? '')) === '') {
                $updSets[] = "`$nClgCol` = ?"; $updVals[] = $typedCollege;
            }
            if ($acctTable === 'gmrit' && $typedJntu !== '' && $gJntuCol !== '') {
                $updSets[] = "`$gJntuCol` = COALESCE(NULLIF(TRIM(`$gJntuCol`), ''), ?)"; $updVals[] = $typedJntu;
            }
            if ($updSets) {
                try {
                    $updVals[] = (int) $acct['id'];
                    $db->prepare("UPDATE `$acctTable` SET " . implode(', ', $updSets) . ' WHERE id = ? LIMIT 1')->execute($updVals);
                } catch (Throwable $ue) { /* non-fatal profile sync */ }
            }
        } else {
            if (!$allowMissing) {
                Response::error("Account $email does not exist in STEPCONE. Create student account first or tick 'Allow Walk-in / Unregistered Emails'.");
            }
            $isInternal = ($typedAff === '1')
                ? true
                : (($typedAff === '0') ? false : (str_ends_with($email, '@gmrit.edu.in') || str_ends_with($email, '@gmritdu.edu.in')));
            $affVal = $isInternal ? '1' : '0';
            $walkName = $typedName ?: ucwords(str_replace(['.', '_'], ' ', explode('@', $email)[0]));
            $walkBranch = $typedBranch !== '' ? $typedBranch : '';
            $walkTerm = $typedTerm !== '' ? $typedTerm : '';
            $walkGender = $typedGender !== '' ? $typedGender : '';

            // Auto-create walk-in student profile in gmrit / non_gmrit so Branch, Year, College, Gender show in all dashboards!
            try {
                $randHash = password_hash(bin2hex(random_bytes(8)), PASSWORD_BCRYPT);
                if ($isInternal) {
                    $jntuVal = $typedJntu !== '' ? $typedJntu : strtoupper(explode('@', $email)[0]);
                    if ($gJntuCol !== '') {
                        $db->prepare("INSERT INTO `gmrit` (username, `$gJntuCol`, email, mobile, term, branch, gender, pass, affiliated)
                                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '1')")
                            ->execute([$walkName, $jntuVal, $email, $mobile, $walkTerm, $walkBranch, $walkGender, $randHash]);
                    } else {
                        $db->prepare("INSERT INTO `gmrit` (username, email, mobile, term, branch, gender, pass, affiliated)
                                      VALUES (?, ?, ?, ?, ?, ?, ?, '1')")
                            ->execute([$walkName, $email, $mobile, $walkTerm, $walkBranch, $walkGender, $randHash]);
                    }
                } else {
                    $stepconeId = 'SC27E' . random_int(10000, 99999);
                    $db->prepare("INSERT INTO `non_gmrit` (username, `$nClgCol`, email, mobile, term, branch, gender, pass, affiliated, accomodation, paid_amount, stepcone_id, TransStatus, TransId)
                                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, '0', '0', '0', ?, '', '')")
                        ->execute([$walkName, $typedCollege ?: 'External College', $email, $mobile, $walkTerm, $walkBranch, $walkGender, $randHash, $stepconeId]);
                }
            } catch (Throwable $ce) {
                error_log('[spot walk-in profile create] ' . $ce->getMessage());
            }

            $acct = [
                'username' => $walkName,
                'email' => $email,
                'mobile' => $mobile,
                'affiliated' => $affVal,
            ];
        }

        $resolved[] = [
            'affiliated' => (string) ($acct['affiliated'] ?? '1'),
            'email' => (string) $acct['email'],
            'name' => $typedName ?: (string) ($acct['username'] ?? $email),
            'mobile' => $mobile ?: (string) ($acct['mobile'] ?? ''),
        ];
    }

    if ($teamName === '') {
        $teamName = count($resolved) === 1 ? ($resolved[0]['name'] ?: 'Individual') : ($resolved[0]['name'] . ' Team');
    }

    $teamSize = count($resolved);
    $txnid = 'ADMIN_SPOT_' . strtoupper(bin2hex(random_bytes(5)));
    $insertedRows = [];

    $db->query("SELECT GET_LOCK('stepcone_team_id', 10)");
    try {
        $row = $db->query('SELECT MAX(CAST(teamId AS UNSIGNED)) AS maxTeamId FROM `events`')->fetch(PDO::FETCH_ASSOC);
        $nextTeamId = ($row && $row['maxTeamId']) ? ((int) $row['maxTeamId'] + 1) : 1729;

        if ($hasEvCategory && $gameCategory !== '') {
            $ins = $db->prepare("INSERT INTO `events`
                (Affiliated, Eventname, category, Teamname, Teamsize, email, name, mobile, teamId, amount, TransStatus, TransId, attended, attended_at, attended_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, " . ($attended ? 'NOW()' : 'NULL') . ", " . ($attended ? "'admin'" : 'NULL') . ")");
        } else {
            $ins = $db->prepare("INSERT INTO `events`
                (Affiliated, Eventname, Teamname, Teamsize, email, name, mobile, teamId, amount, TransStatus, TransId, attended, attended_at, attended_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, " . ($attended ? 'NOW()' : 'NULL') . ", " . ($attended ? "'admin'" : 'NULL') . ")");
        }

        foreach ($resolved as $mem) {
            $params = ($hasEvCategory && $gameCategory !== '')
                ? [
                    $mem['affiliated'], $eventName, $gameCategory, $teamName, (string) $teamSize,
                    $mem['email'], $mem['name'], $mem['mobile'], (string) $nextTeamId, $amountStr, $transStatus, $txnid, $attended,
                ]
                : [
                    $mem['affiliated'], $eventName, $teamName, (string) $teamSize,
                    $mem['email'], $mem['name'], $mem['mobile'], (string) $nextTeamId, $amountStr, $transStatus, $txnid, $attended,
                ];
            $ins->execute($params);
            $insertedRows[] = [
                'id' => (int) $db->lastInsertId(),
                'teamId' => (string) $nextTeamId,
                'Eventname' => $eventName,
                'Teamname' => $teamName,
                'name' => $mem['name'],
                'email' => $mem['email'],
                'mobile' => $mem['mobile'],
                'amount' => $amountStr,
                'TransStatus' => $transStatus,
                'TransId' => $txnid,
            ];
        }
    } finally {
        $db->query("SELECT RELEASE_LOCK('stepcone_team_id')");
    }

    $mailInfo = ['sent' => 0, 'failed' => 0];
    if ($sendMail && $insertedRows) {
        try {
            $waLink = sc_wa_get($eventName);
            $mailInfo = sc_render_and_send_confirm_mails(
                $insertedRows,
                $waLink,
                sc_ops_site_url() . '/profile',
                fn() => sc_ops_mailer(),
                fn($m) => sc_ops_send_with_fallback($m)
            );
        } catch (Throwable $me) {
            $mailInfo['error'] = $me->getMessage();
        }
    }

    sc_pw_audit("ADMIN_SPOT_REG event=$eventName team=$teamName count=$teamSize status=$transStatus");
    Response::success('Spot registration saved.', [
        'teamId' => $nextTeamId,
        'txnid' => $txnid,
        'rows' => $insertedRows,
        'mail' => $mailInfo,
    ]);
}

if ($action === 'update_registration') {
    $id = (int) ($in['id'] ?? 0);
    if ($id <= 0) Response::error('Valid registration ID is required.');

    $name = trim((string) ($in['name'] ?? ''));
    $email = strtolower(trim((string) ($in['email'] ?? '')));
    $mobile = trim((string) ($in['mobile'] ?? ''));
    $teamName = trim((string) ($in['Teamname'] ?? ''));
    $teamId = trim((string) ($in['teamId'] ?? ''));
    $teamSize = trim((string) ($in['Teamsize'] ?? ''));
    $eventName = trim((string) ($in['Eventname'] ?? ''));
    $amount = trim((string) ($in['amount'] ?? ''));
    $transStatus = strtolower(trim((string) ($in['TransStatus'] ?? 'success')));
    $transId = trim((string) ($in['TransId'] ?? ''));
    $affiliated = trim((string) ($in['Affiliated'] ?? ''));
    $gameCategory = trim((string) ($in['category'] ?? ''));
    $attendedIn = $in['attended'] ?? null;

    // Optional student profile fields (synced to gmrit / non_gmrit when provided)
    $branch = trim((string) ($in['branch'] ?? ($in['Branch'] ?? '')));
    $term = trim((string) ($in['term'] ?? ($in['Term'] ?? '')));
    $gender = trim((string) ($in['gender'] ?? ($in['Gender'] ?? '')));
    $jntu = strtoupper(trim((string) ($in['jntu'] ?? ($in['Jntu'] ?? ''))));
    $college = trim((string) ($in['college'] ?? ($in['College'] ?? '')));

    if (!in_array($transStatus, ['success', 'pending', 'failed'], true)) {
        Response::error('Invalid transaction status.');
    }
    if ($name === '' || $email === '' || $eventName === '') {
        Response::error('Name, email, and event name are required.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        Response::error('Please enter a valid email address.');
    }

    $eCols = [];
    try { $eCols = array_column($db->query('SHOW COLUMNS FROM `events`')->fetchAll(PDO::FETCH_ASSOC), 'Field'); } catch (Throwable $ce) {}
    $hasEvCategory = in_array('category', $eCols, true);

    $setParts = [
        'name = :n',
        'email = :em',
        'mobile = :mob',
        'Teamname = :tn',
        'Eventname = :ev',
        'amount = :amt',
        'TransStatus = :ts',
    ];
    $params = [
        ':n' => $name,
        ':em' => $email,
        ':mob' => $mobile,
        ':tn' => $teamName,
        ':ev' => $eventName,
        ':amt' => $amount,
        ':ts' => $transStatus,
        ':id' => $id,
    ];
    if ($affiliated === '0' || $affiliated === '1') {
        $setParts[] = 'Affiliated = :aff';
        $params[':aff'] = $affiliated;
    }
    if (array_key_exists('teamId', $in) && $teamId !== '') {
        $setParts[] = 'teamId = :tid';
        $params[':tid'] = $teamId;
    }
    if (array_key_exists('Teamsize', $in) && $teamSize !== '') {
        $setParts[] = 'Teamsize = :tsz';
        $params[':tsz'] = $teamSize;
    }
    if (array_key_exists('TransId', $in) && $transId !== '') {
        $setParts[] = 'TransId = :txid';
        $params[':txid'] = $transId;
    }
    if ($hasEvCategory && array_key_exists('category', $in)) {
        $setParts[] = 'category = :cat';
        $params[':cat'] = $gameCategory;
    }
    if ($attendedIn !== null && $attendedIn !== '') {
        $attVal = ((string) $attendedIn === '1' || $attendedIn === true || $attendedIn === 1) ? 1 : 0;
        $setParts[] = 'attended = :att';
        $params[':att'] = $attVal;
        if ($attVal === 1) {
            $setParts[] = "attended_at = COALESCE(attended_at, NOW())";
            $setParts[] = "attended_by = COALESCE(NULLIF(attended_by, ''), 'admin')";
        } else {
            $setParts[] = 'attended_at = NULL';
            $setParts[] = 'attended_by = NULL';
        }
    }

    $st = $db->prepare('UPDATE `events` SET ' . implode(', ', $setParts) . ' WHERE id = :id LIMIT 1');
    $st->execute($params);

    // Sync Branch, Year, Gender, JNTU / College to student profile (gmrit / non_gmrit) when provided
    $hasProfileEdits = ($branch !== '' || $term !== '' || $gender !== '' || $jntu !== '' || $college !== '');
    if ($hasProfileEdits) {
        try {
            $gCols = array_column($db->query('SHOW COLUMNS FROM `gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
            $nCols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
            $gJntuCol = in_array('jntuno', $gCols, true) ? 'jntuno' : (in_array('jntu', $gCols, true) ? 'jntu' : '');
            $nClgCol = in_array('clg_name', $nCols, true) ? 'clg_name' : (in_array('college', $nCols, true) ? 'college' : 'clg_name');

            $isInternal = ($affiliated === '1')
                ? true
                : (($affiliated === '0') ? false : (str_ends_with($email, '@gmrit.edu.in') || str_ends_with($email, '@gmritdu.edu.in')));

            $searchOrder = $isInternal ? ['gmrit', 'non_gmrit'] : ['non_gmrit', 'gmrit'];
            $acct = null;
            $acctTable = '';
            foreach ($searchOrder as $tbl) {
                $q = $db->prepare("SELECT id, username, mobile FROM `$tbl` WHERE LOWER(TRIM(email)) = ? LIMIT 1");
                $q->execute([$email]);
                $found = $q->fetch(PDO::FETCH_ASSOC);
                if ($found) {
                    $acct = $found;
                    $acctTable = $tbl;
                    break;
                }
            }

            if ($acct && $acctTable !== '') {
                $uSets = [];
                $uVals = [];
                if ($branch !== '') { $uSets[] = 'branch = ?'; $uVals[] = $branch; }
                if ($term !== '') { $uSets[] = 'term = ?'; $uVals[] = $term; }
                if ($gender !== '') { $uSets[] = 'gender = ?'; $uVals[] = $gender; }
                if ($acctTable === 'gmrit' && $jntu !== '' && $gJntuCol !== '') { $uSets[] = "`$gJntuCol` = ?"; $uVals[] = $jntu; }
                if ($acctTable === 'non_gmrit' && $college !== '') { $uSets[] = "`$nClgCol` = ?"; $uVals[] = $college; }
                if ($name !== '' && trim((string) ($acct['username'] ?? '')) === '') { $uSets[] = 'username = ?'; $uVals[] = $name; }
                if ($mobile !== '' && trim((string) ($acct['mobile'] ?? '')) === '') { $uSets[] = 'mobile = ?'; $uVals[] = $mobile; }
                if ($uSets) {
                    $uVals[] = (int) $acct['id'];
                    $db->prepare("UPDATE `$acctTable` SET " . implode(', ', $uSets) . ' WHERE id = ? LIMIT 1')->execute($uVals);
                }
            } else {
                $randHash = password_hash(bin2hex(random_bytes(8)), PASSWORD_BCRYPT);
                if ($isInternal) {
                    $jntuVal = $jntu !== '' ? $jntu : strtoupper(explode('@', $email)[0]);
                    if ($gJntuCol !== '') {
                        $db->prepare("INSERT INTO `gmrit` (username, `$gJntuCol`, email, mobile, term, branch, gender, pass, affiliated)
                                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '1')")
                            ->execute([$name, $jntuVal, $email, $mobile, $term, $branch, $gender, $randHash]);
                    } else {
                        $db->prepare("INSERT INTO `gmrit` (username, email, mobile, term, branch, gender, pass, affiliated)
                                      VALUES (?, ?, ?, ?, ?, ?, ?, '1')")
                            ->execute([$name, $email, $mobile, $term, $branch, $gender, $randHash]);
                    }
                } else {
                    $stepconeId = 'SC27E' . random_int(10000, 99999);
                    $db->prepare("INSERT INTO `non_gmrit` (username, `$nClgCol`, email, mobile, term, branch, gender, pass, affiliated, accomodation, paid_amount, stepcone_id, TransStatus, TransId)
                                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, '0', '0', '0', ?, '', '')")
                        ->execute([$name, $college ?: 'External College', $email, $mobile, $term, $branch, $gender, $randHash, $stepconeId]);
                }
            }
        } catch (Throwable $pe) {
            error_log('[update_registration profile sync] ' . $pe->getMessage());
        }
    }

    sc_pw_audit("ADMIN_UPDATE_REG id=$id event=$eventName status=$transStatus");
    Response::success('Registration record updated.', ['id' => $id]);
}

if ($action === 'delete_registrations') {
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    if (!$ids) Response::error('Select at least one registration row.');

    $phs = implode(',', array_fill(0, count($ids), '?'));
    try {
        $chkCert = $db->query("SHOW TABLES LIKE 'certificates'")->fetchColumn();
        if ($chkCert) {
            $db->prepare("DELETE FROM `certificates` WHERE event_row_id IN ($phs)")->execute($ids);
        }
    } catch (Throwable $e) {
        /* ignore if absent */
    }
    $st = $db->prepare("DELETE FROM `events` WHERE id IN ($phs)");
    $st->execute($ids);
    $deleted = $st->rowCount();
    sc_pw_audit("ADMIN_DELETE_REG count=$deleted");
    Response::success("Deleted $deleted registration record(s).", ['deleted' => $deleted]);
}

if ($action === 'resend_confirmation') {
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    if (!$ids) Response::error('Select at least one registration row.');
    $phs = implode(',', array_fill(0, count($ids), '?'));
    $st = $db->prepare("SELECT id, Eventname, Teamname, teamId, name, email, mobile, amount, TransId, TransStatus
                        FROM `events` WHERE id IN ($phs) AND LOWER(TRIM(COALESCE(TransStatus,''))) = 'success'");
    $st->execute($ids);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    if (!$rows) {
        Response::error('No confirmed (paid) registration rows matched your selection.');
    }

    // Group rows cleanly by Eventname + teamId so each email lists proper team context and its event WhatsApp link
    $groups = [];
    foreach ($rows as $r) {
        $k = trim((string) $r['Eventname']) . '||' . trim((string) ($r['teamId'] ?: $r['id']));
        $groups[$k][] = $r;
    }

    $sent = 0;
    $failed = 0;
    $firstErr = '';
    $profileUrl = sc_ops_site_url() . '/profile';

    foreach ($groups as $grpRows) {
        $evName = trim((string) $grpRows[0]['Eventname']);
        $waLink = sc_wa_get($evName);
        try {
            $res = sc_render_and_send_confirm_mails(
                $grpRows,
                $waLink,
                $profileUrl,
                fn() => sc_ops_mailer(),
                fn($m) => sc_ops_send_with_fallback($m)
            );
            $sent += (int) ($res['sent'] ?? 0);
            $failed += (int) ($res['failed'] ?? 0);
        } catch (Throwable $e) {
            $failed += count($grpRows);
            if ($firstErr === '') $firstErr = $e->getMessage();
        }
    }

    sc_pw_audit("ADMIN_RESEND_CONFIRM sent=$sent failed=$failed");
    Response::success("Confirmation emails sent: $sent" . ($failed ? " ($failed failed)" : '.'), [
        'sent' => $sent,
        'failed' => $failed,
        'error' => $firstErr,
    ]);
}

if ($action === 'broadcast_email') {
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    $subject = trim((string) ($in['subject'] ?? ''));
    $message = trim((string) ($in['message'] ?? ''));
    $includeWa = !empty($in['includeWhatsapp']);
    if (!$ids) Response::error('Select recipients first.');
    if ($subject === '' || $message === '') Response::error('Email subject and message body are required.');

    $phs = implode(',', array_fill(0, count($ids), '?'));
    $st = $db->prepare("SELECT id, name, email, Eventname, Teamname, teamId FROM `events` WHERE id IN ($phs) AND LOWER(TRIM(COALESCE(TransStatus,''))) = 'success'");
    $st->execute($ids);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    if (!$rows) Response::error('No confirmed paid participants in selection.');

    // Deduplicate recipient by (email + Eventname) so each participant gets clean event notice
    $seen = [];
    $targets = [];
    foreach ($rows as $r) {
        $em = strtolower(trim((string) ($r['email'] ?? '')));
        if (!filter_var($em, FILTER_VALIDATE_EMAIL)) continue;
        $key = $em . '|' . trim((string) $r['Eventname']);
        if (isset($seen[$key])) continue;
        $seen[$key] = true;
        $targets[] = $r;
    }
    if (!$targets) Response::error('No valid recipient email addresses found.');

    $sent = 0;
    $failed = 0;
    $lastErr = '';
    $h = static fn($v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');

    foreach ($targets as $t) {
        $evName = trim((string) ($t['Eventname'] ?? 'STEPCONE 2027'));
        $waUrl = $includeWa ? sc_wa_get($evName) : '';
        $recName = trim((string) ($t['name'] ?: $t['email']));
        $msgHtml = nl2br($h($message));

        try {
            $mail = sc_ops_mailer();
            $mail->addAddress(strtolower(trim((string) $t['email'])), $recName);
            $mail->isHTML(true);
            $mail->Subject = '[STEPCONE 2027] ' . $subject;
            $waBlock = $waUrl !== ''
                ? "<div style='margin:16px 0;padding:12px 16px;background:#ecfdf5;border:1px solid #86efac;border-radius:8px;'><strong>Event WhatsApp Group:</strong> <a href='" . $h($waUrl) . "'>Join WhatsApp Group</a></div>"
                : '';
            $mail->Body = "
            <div style='font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:620px;margin:0 auto;'>
              <h2 style='color:#1a7a34;margin-bottom:6px;'>STEPCONE 2027 · " . $h($evName) . "</h2>
              <p>Dear <strong>" . $h($recName) . "</strong>,</p>
              <div style='padding:14px 16px;background:#f8fafc;border-left:4px solid #1d6fb8;border-radius:6px;'>$msgHtml</div>
              $waBlock
              <p style='margin-top:18px;font-size:12px;color:#64748b;'>Regards,<br><strong>STEPCONE 2027 Team · GMRIT, Rajam</strong><br>Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p>
            </div>";
            sc_ops_send_with_fallback($mail);
            $sent++;
        } catch (Throwable $e) {
            $failed++;
            $lastErr = $e->getMessage();
        }
    }

    sc_pw_audit("ADMIN_BROADCAST sent=$sent failed=$failed subject=" . substr($subject, 0, 40));
    Response::success("Broadcast complete: $sent sent" . ($failed ? ", $failed failed" : '.'), [
        'sent' => $sent,
        'failed' => $failed,
        'error' => $lastErr,
    ]);
}

if ($action === 'create_student') {
    $affiliated = (string) ($in['affiliated'] ?? '1') === '0' ? '0' : '1';
    $username = trim((string) ($in['username'] ?? ''));
    $email = strtolower(trim((string) ($in['email'] ?? '')));
    $mobile = preg_replace('/\D+/', '', (string) ($in['mobile'] ?? ''));
    $branch = strtoupper(trim((string) ($in['branch'] ?? 'CSE')));
    $term = trim((string) ($in['term'] ?? '3'));
    $gender = strtoupper(trim((string) ($in['gender'] ?? 'M')));
    $password = (string) ($in['password'] ?? '');
    $jntu = strtoupper(trim((string) ($in['jntu'] ?? '')));
    $clgName = trim((string) ($in['clg_name'] ?? ''));
    $passAmount = (int) ($in['paid_amount'] ?? 0);

    if ($username === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        Response::error('Valid full name, email, and password (min 6 characters) are required.');
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);
    if ($affiliated === '1') {
        $chk = $db->prepare('SELECT id FROM `gmrit` WHERE LOWER(TRIM(email)) = ? LIMIT 1');
        $chk->execute([$email]);
        if ($chk->fetchColumn()) Response::error('GMRIT account already exists with this email.');
        if ($jntu === '') $jntu = strtoupper(explode('@', $email)[0]);

        $st = $db->prepare("INSERT INTO `gmrit` (username, jntuno, email, mobile, term, branch, gender, pass, affiliated)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, '1')");
        $st->execute([$username, $jntu, $email, $mobile, $term, $branch, $gender, $hash]);
    } else {
        $chk = $db->prepare('SELECT id FROM `non_gmrit` WHERE LOWER(TRIM(email)) = ? LIMIT 1');
        $chk->execute([$email]);
        if ($chk->fetchColumn()) Response::error('External student account already exists with this email.');

        $stepconeId = 'SC27E' . random_int(10000, 99999);
        $paid = in_array($passAmount, sc_pass_admin_amounts(), true) ? $passAmount : 0;
        $accom = ($paid > 0 && sc_pass_is_stay($paid)) ? '1' : '0';
        $tStatus = $paid > 0 ? 'success' : '';
        $tId = $paid > 0 ? ('ADMIN_PASS_' . strtoupper(bin2hex(random_bytes(4)))) : '';
        $cols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
        $clgCol = in_array('clg_name', $cols, true) ? 'clg_name' : (in_array('college', $cols, true) ? 'college' : 'clg_name');

        $st = $db->prepare("INSERT INTO `non_gmrit` (username, `$clgCol`, email, mobile, term, branch, gender, pass, affiliated, accomodation, paid_amount, stepcone_id, TransStatus, TransId)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?)");
        $st->execute([$username, $clgName ?: 'External College', $email, $mobile, $term, $branch, $gender, $hash, $accom, (string) $paid, $stepconeId, $tStatus, $tId]);
    }

    sc_pw_audit("ADMIN_CREATE_STUDENT aff=$affiliated email=$email");
    Response::success('Student account created.', ['email' => $email, 'affiliated' => $affiliated]);
}

if ($action === 'verify_external_pass') {
    $email = strtolower(trim((string) ($in['email'] ?? '')));
    $prices = sc_pass_prices();
    $amount = (int) ($in['paid_amount'] ?? $prices['passOnly']);
    if (!in_array($amount, sc_pass_admin_amounts(), true)) Response::error('External pass amount must be one of today\'s prices: ₹' . implode(', ₹', sc_pass_admin_amounts()) . '.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) Response::error('Valid student email is required.');

    $accom = sc_pass_is_stay($amount) ? '1' : '0';
    $txn = 'ADMIN_PASS_' . strtoupper(bin2hex(random_bytes(4)));
    $st = $db->prepare("UPDATE `non_gmrit` SET paid_amount = :amt, accomodation = :ac, TransStatus = 'success', TransId = :tx WHERE LOWER(TRIM(email)) = :em LIMIT 1");
    $st->execute([':amt' => (string) $amount, ':ac' => $accom, ':tx' => $txn, ':em' => $email]);
    if ($st->rowCount() === 0) Response::error('External student not found with email: ' . $email);

    sc_pw_audit("ADMIN_EXT_PASS email=$email amount=$amount");
    Response::success("Verified ₹$amount General Pass for $email.", ['txnid' => $txn]);
}

function sc_ops_clean_bulk_students(array $raw): array
{
    $out = [];
    foreach ($raw as $s) {
        if (!is_array($s)) continue;
        $name = trim((string) ($s['username'] ?? $s['name'] ?? ''));
        $email = strtolower(trim((string) ($s['email'] ?? '')));
        $mobile = preg_replace('/\D+/', '', (string) ($s['mobile'] ?? ''));
        $branch = strtoupper(trim((string) ($s['branch'] ?? 'CSE')));
        $term = trim((string) ($s['term'] ?? '3'));
        $gender = trim((string) ($s['gender'] ?? 'Male'));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) continue;
        if ($name === '') $name = ucwords(str_replace(['.', '_'], ' ', explode('@', $email)[0]));
        $out[] = [
            'username' => $name,
            'name' => $name,
            'email' => $email,
            'mobile' => $mobile,
            'branch' => $branch ?: 'CSE',
            'term' => $term ?: '3',
            'gender' => $gender ?: 'Male',
        ];
    }
    return $out;
}

function sc_ops_sync_bulk_students(PDO $db, string $college, string $txnid, int $pkgAmt, string $status, array $students, bool $sendMail): array
{
    $isPaid = strtolower(trim($status)) === 'success';
    $cols = array_column($db->query('SHOW COLUMNS FROM `non_gmrit`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
    $clgCol = in_array('clg_name', $cols, true) ? 'clg_name' : (in_array('college', $cols, true) ? 'college' : 'clg_name');
    $accom = sc_pass_is_stay($pkgAmt) ? '1' : '0';
    $paidVal = $isPaid ? (string) $pkgAmt : '0';
    $tStatus = $isPaid ? 'success' : 'pending';
    $h = static fn($v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
    $siteUrl = sc_ops_site_url();

    $synced = 0;
    $mailed = 0;
    foreach ($students as $s) {
        $email = $s['email'];
        $name = $s['username'];
        $chk = $db->prepare('SELECT id, stepcone_id FROM `non_gmrit` WHERE LOWER(TRIM(email)) = ? LIMIT 1');
        $chk->execute([$email]);
        $existing = $chk->fetch(PDO::FETCH_ASSOC);

        $plainPwd = '';
        if ($existing) {
            $sid = trim((string) ($existing['stepcone_id'] ?? '')) ?: ('SC27B' . random_int(10000, 99999));
            $up = $db->prepare("UPDATE `non_gmrit` SET `$clgCol` = ?, mobile = COALESCE(NULLIF(TRIM(?), ''), mobile), paid_amount = ?, accomodation = ?, stepcone_id = ?, TransStatus = ?, TransId = ? WHERE id = ?");
            $up->execute([$college, $s['mobile'], $paidVal, $accom, $sid, $tStatus, $txnid, (int) $existing['id']]);
        } else {
            $plainPwd = 'SC27@' . random_int(1000, 9999);
            $hash = password_hash($plainPwd, PASSWORD_BCRYPT);
            $sid = 'SC27B' . random_int(10000, 99999);
            $ins = $db->prepare("INSERT INTO `non_gmrit` (username, `$clgCol`, email, mobile, term, branch, gender, pass, affiliated, accomodation, paid_amount, stepcone_id, TransStatus, TransId)
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?)");
            $ins->execute([$name, $college, $email, $s['mobile'], $s['term'], $s['branch'], $s['gender'], $hash, $accom, $paidVal, $sid, $tStatus, $txnid]);
        }
        $synced++;

        if ($sendMail && $isPaid) {
            try {
                $mail = sc_ops_mailer();
                $mail->addAddress($email, $name);
                $mail->isHTML(true);
                $mail->Subject = '[STEPCONE 2027] Bulk College Pass Confirmed (' . $sid . ')';
                // new account: a "set your password" link (7 days) instead of a password in the mail
                $setLink = $plainPwd !== '' ? (sc_pw_issue_links([$email], $siteUrl)[$email] ?? '') : '';
                $credBlock = $setLink !== ''
                    ? sc_pw_set_link_html($email, $setLink)
                    : "<p>Sign in with your registered email (<code>" . $h($email) . "</code>) and existing password to view your pass (forgot it? use <em>Forgot password</em> on the sign-in page).</p>";
                $mail->Body = "
                <div style='font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:620px;margin:0 auto;'>
                  <h2 style='color:#1a7a34;'>STEPCONE 2027 · College Bulk Registration Confirmed</h2>
                  <p>Dear <strong>" . $h($name) . "</strong>,</p>
                  <p>Your General Registration under <strong>" . $h($college) . "</strong> is confirmed.</p>
                  <div style='padding:12px 16px;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;margin:14px 0;'>
                    <div><strong>STEPCONE ID:</strong> " . $h($sid) . "</div>
                    <div><strong>Package:</strong> ₹" . $pkgAmt . " " . ($accom === '1' ? '(Stay + Attend)' : '(Attend Only)') . "</div>
                    <div><strong>Transaction Ref:</strong> " . $h($txnid) . "</div>
                  </div>
                  $credBlock
                  <p><a href='" . $h($siteUrl) . "/login'>Sign In to STEPCONE 2027</a> · Register for individual competitions inside your dashboard.</p>
                  <p style='font-size:12px;color:#64748b;margin-top:14px;'>For enquiries: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p>
                </div>";
                sc_ops_send_with_fallback($mail);
                $mailed++;
            } catch (Throwable $e) {
                /* continue remaining emails cleanly */
            }
        }
    }
    return ['synced' => $synced, 'mailed' => $mailed];
}

if ($action === 'bulk_create') {
    $college = trim((string) ($in['college'] ?? ''));
    $faculty = trim((string) ($in['faculty'] ?? ''));
    $pkgInt = (int) ($in['package'] ?? sc_pass_prices()['bulkPassOnly']);
    if (!in_array($pkgInt, sc_pass_admin_amounts(), true)) $pkgInt = sc_pass_prices()['bulkPassOnly'];
    $status = strtolower(trim((string) ($in['status'] ?? 'Success'))) === 'pending' ? 'Pending' : 'Success';
    $txnid = trim((string) ($in['txnid'] ?? '')) ?: ('SCBULK_' . strtoupper(bin2hex(random_bytes(5))));
    $students = sc_ops_clean_bulk_students((array) ($in['students'] ?? []));
    $amountPaid = trim((string) ($in['amount_paid'] ?? ''));
    if ($amountPaid === '' || (float) $amountPaid <= 0) {
        $amountPaid = (string) (max(1, count($students)) * $pkgInt);
    }
    if ($college === '' || !$students) {
        Response::error('College name and at least one student with a valid email are required.');
    }

    $st = $db->prepare("INSERT INTO `bulk_registrations` (txnid, college, faculty, amount_paid, package, student_count, students_json, reg_date, status)
                        VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?)");
    $st->execute([$txnid, $college, $faculty, $amountPaid, (string) $pkgInt, (string) count($students), json_encode($students, JSON_UNESCAPED_UNICODE), $status]);
    $newId = (int) $db->lastInsertId();

    $syncInfo = !empty($in['syncStudents'])
        ? sc_ops_sync_bulk_students($db, $college, $txnid, $pkgInt, $status, $students, !empty($in['sendMail']))
        : ['synced' => 0, 'mailed' => 0];

    sc_pw_audit("ADMIN_BULK_CREATE id=$newId college=" . substr($college, 0, 40) . " count=" . count($students) . " status=$status");
    Response::success("Bulk registration created for $college (" . count($students) . " students).", [
        'id' => $newId,
        'txnid' => $txnid,
        'synced' => $syncInfo['synced'],
        'mailed' => $syncInfo['mailed'],
    ]);
}

if ($action === 'bulk_save_roster') {
    $id = (int) ($in['id'] ?? 0);
    if ($id <= 0) Response::error('Valid bulk registration ID is required.');
    $cur = $db->prepare('SELECT * FROM `bulk_registrations` WHERE id = ? LIMIT 1');
    $cur->execute([$id]);
    $existing = $cur->fetch(PDO::FETCH_ASSOC);
    if (!$existing) Response::error('Bulk registration record not found.');

    $college = trim((string) ($in['college'] ?? $existing['college']));
    $faculty = trim((string) ($in['faculty'] ?? $existing['faculty']));
    $pkgInt = (int) ($in['package'] ?? $existing['package']);
    if (!in_array($pkgInt, sc_pass_admin_amounts(), true)) $pkgInt = sc_pass_prices()['bulkPassOnly'];
    $status = strtolower(trim((string) ($in['status'] ?? $existing['status'] ?? 'Success')));
    $statusNorm = $status === 'pending' ? 'Pending' : ($status === 'failed' ? 'Failed' : 'Success');
    $students = array_key_exists('students', $in)
        ? sc_ops_clean_bulk_students((array) $in['students'])
        : (json_decode((string) ($existing['students_json'] ?? ''), true) ?: []);
    $amountPaid = trim((string) ($in['amount_paid'] ?? $existing['amount_paid']));
    if ($amountPaid === '') $amountPaid = (string) (count($students) * $pkgInt);

    $up = $db->prepare("UPDATE `bulk_registrations`
                        SET college = ?, faculty = ?, package = ?, amount_paid = ?, status = ?, student_count = ?, students_json = ?
                        WHERE id = ? LIMIT 1");
    $up->execute([$college, $faculty, (string) $pkgInt, $amountPaid, $statusNorm, (string) count($students), json_encode($students, JSON_UNESCAPED_UNICODE), $id]);

    $syncInfo = !empty($in['syncStudents']) && $students
        ? sc_ops_sync_bulk_students($db, $college, (string) $existing['txnid'], $pkgInt, $statusNorm, $students, !empty($in['sendMail']))
        : ['synced' => 0, 'mailed' => 0];

    sc_pw_audit("ADMIN_BULK_SAVE id=$id count=" . count($students) . " status=$statusNorm");
    Response::success("Updated bulk registration #$id.", [
        'id' => $id,
        'synced' => $syncInfo['synced'],
        'mailed' => $syncInfo['mailed'],
    ]);
}

if ($action === 'bulk_delete') {
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    if (!$ids) Response::error('Select at least one bulk registration row.');
    $deleteStudents = !empty($in['deleteStudents']);
    $phs = implode(',', array_fill(0, count($ids), '?'));

    $deletedStudents = 0;
    $skippedStudents = 0;
    if ($deleteStudents) {
        $txStmt = $db->prepare("SELECT DISTINCT TRIM(txnid) AS txnid FROM `bulk_registrations` WHERE id IN ($phs) AND txnid IS NOT NULL AND TRIM(txnid) <> ''");
        $txStmt->execute($ids);
        $txnids = array_values(array_filter($txStmt->fetchAll(PDO::FETCH_COLUMN), fn($t) => $t !== ''));
        if ($txnids) {
            $txPhs = implode(',', array_fill(0, count($txnids), '?'));
            $cntAll = $db->prepare("SELECT COUNT(*) FROM `non_gmrit` WHERE TransId IN ($txPhs)");
            $cntAll->execute($txnids);
            $totalLinked = (int) $cntAll->fetchColumn();

            $delStud = $db->prepare("
                DELETE n FROM `non_gmrit` n
                WHERE n.TransId IN ($txPhs)
                  AND NOT EXISTS (
                      SELECT 1 FROM `events` e
                      WHERE LOWER(TRIM(e.email)) = LOWER(TRIM(n.email))
                        AND LOWER(TRIM(COALESCE(e.TransStatus, ''))) = 'success'
                  )
            ");
            $delStud->execute($txnids);
            $deletedStudents = $delStud->rowCount();
            $skippedStudents = max(0, $totalLinked - $deletedStudents);
        }
    }

    $st = $db->prepare("DELETE FROM `bulk_registrations` WHERE id IN ($phs)");
    $st->execute($ids);
    $deleted = $st->rowCount();
    sc_pw_audit("ADMIN_BULK_DELETE count=$deleted students=$deletedStudents skipped=$skippedStudents");
    $msg = "Deleted $deleted bulk referral record(s).";
    if ($deleteStudents) {
        $msg .= " Removed $deletedStudents linked student account(s)";
        if ($skippedStudents > 0) $msg .= " ($skippedStudents kept due to paid event registrations)";
        $msg .= '.';
    }
    Response::success($msg, [
        'deleted' => $deleted,
        'deletedStudents' => $deletedStudents,
        'skippedStudents' => $skippedStudents,
    ]);
}

if ($action === 'delete_students') {
    $table = trim((string) ($in['table'] ?? ''));
    if (!in_array($table, ['gmrit', 'non_gmrit'], true)) {
        Response::error('Invalid student table specified.');
    }
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($in['ids'] ?? [])), fn($n) => $n > 0)));
    if (!$ids) Response::error('Select at least one student row.');
    $deleteEvents = !empty($in['deleteEvents']);
    $phs = implode(',', array_fill(0, count($ids), '?'));

    $deletedEvents = 0;
    if ($deleteEvents) {
        $emStmt = $db->prepare("SELECT DISTINCT LOWER(TRIM(email)) FROM `$table` WHERE id IN ($phs) AND email IS NOT NULL AND TRIM(email) <> ''");
        $emStmt->execute($ids);
        $emails = array_values(array_filter($emStmt->fetchAll(PDO::FETCH_COLUMN), fn($e) => $e !== ''));
        if ($emails) {
            $emPhs = implode(',', array_fill(0, count($emails), '?'));
            try {
                $chkCert = $db->query("SHOW TABLES LIKE 'certificates'")->fetchColumn();
                if ($chkCert) {
                    $db->prepare("DELETE FROM `certificates` WHERE event_row_id IN (SELECT id FROM `events` WHERE LOWER(TRIM(email)) IN ($emPhs))")->execute($emails);
                }
            } catch (Throwable $e) {
                /* ignore if absent */
            }
            $evDel = $db->prepare("DELETE FROM `events` WHERE LOWER(TRIM(email)) IN ($emPhs)");
            $evDel->execute($emails);
            $deletedEvents = $evDel->rowCount();
        }
    }

    $st = $db->prepare("DELETE FROM `$table` WHERE id IN ($phs)");
    $st->execute($ids);
    $deleted = $st->rowCount();
    sc_pw_audit("ADMIN_DELETE_STUDENTS table=$table count=$deleted events=$deletedEvents");
    $msg = "Deleted $deleted student account(s) from $table.";
    if ($deleteEvents && $deletedEvents > 0) {
        $msg .= " Also removed $deletedEvents linked event registration row(s).";
    }
    Response::success($msg, ['deleted' => $deleted, 'deletedEvents' => $deletedEvents]);
}

Response::error('Unknown admin operation action.');
