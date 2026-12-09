<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");

session_start();

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die(json_encode(["status" => "error", "message" => "Connection failed."]));
}

if ($_SERVER['REQUEST_METHOD'] === "POST") {
    $data = json_decode(file_get_contents("php://input"));
    $transId = $data->TransId;

    if (!$transId) {
        echo json_encode(["status" => "error", "message" => "TransId required."]);
        exit();
    }

    try {
        $updated = false;

        // Try 'events'
        $eventsUpdated = false;
        $stmt = $db_conn->prepare("UPDATE events SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt->execute([':tid' => $transId]);
        if ($stmt->rowCount() > 0) {
            $updated = true;
            $eventsUpdated = true;
        }

        // Try 'non_gmrit'
        $stmt2 = $db_conn->prepare("UPDATE non_gmrit SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt2->execute([':tid' => $transId]);
        if ($stmt2->rowCount() > 0) $updated = true;
        
        // Try 'gmrit'
        $stmt3 = $db_conn->prepare("UPDATE gmrit SET TransStatus = 'success' WHERE TransId = :tid AND (TransStatus IS NULL OR TransStatus NOT IN ('success', '1'))");
        $stmt3->execute([':tid' => $transId]);
        if ($stmt3->rowCount() > 0) $updated = true;

        $mailSummary = null;
        if ($eventsUpdated) {
            try {
                require_once __DIR__ . '/utils/features.php';
                require_once __DIR__ . '/utils/event_mail.php';
                $evRowsStmt = $db_conn->prepare("SELECT teamId, Eventname, Teamname, name, email, mobile, amount, TransStatus FROM events WHERE TransId = :tid");
                $evRowsStmt->execute([':tid' => $transId]);
                $evRows = $evRowsStmt->fetchAll(PDO::FETCH_ASSOC);
                if ($evRows) {
                    $evName = trim((string) ($evRows[0]['Eventname'] ?? ''));
                    $waLink = $evName !== '' ? sc_wa_get($evName) : '';
                    $siteUrl = rtrim((string) (sc_conf()['site_url'] ?? 'https://gmrit.edu.in/stepcone'), '/');
                    sc_load_phpmailer();
                    $makeMailer = function () {
                        $m = new \PHPMailer\PHPMailer\PHPMailer(true);
                        $m->isSMTP();
                        $m->SMTPAuth = true;
                        $m->SMTPSecure = 'tls';
                        $m->Port = 587;
                        $m->CharSet = 'UTF-8';
                        sc_smtp($m);
                        return $m;
                    };
                    $sendMail = function ($m) {
                        try {
                            return $m->send();
                        } catch (Throwable $e) {
                            if (sc_smtp_backup($m)) return $m->send();
                            throw $e;
                        }
                    };
                    $mailSummary = sc_render_and_send_confirm_mails($evRows, $waLink, $siteUrl . '/profile', $makeMailer, $sendMail);
                }
            } catch (Throwable $me) {
                error_log('sc_treasurer_update_status mail failed: ' . $me->getMessage());
            }
        }

        if ($updated) {
            // record every manual approval in the admin audit log
            @file_put_contents(__DIR__ . '/admin_api/state/audit.log',
                date('c') . ' ' . ($_SERVER['REMOTE_ADDR'] ?? '-') . ' TREASURER_APPROVE ' . preg_replace('/[^A-Za-z0-9_.-]/', '', (string) $transId) . "
",
                FILE_APPEND | LOCK_EX);
            $out = ["status" => "success", "message" => "Transaction updated to success."];
            if ($mailSummary !== null) $out["mailSummary"] = $mailSummary;
            echo json_encode($out);
        } else {
            echo json_encode(["status" => "error", "message" => "Transaction ID not found."]);
        }

    } catch (Exception $e) {
        error_log('sc_treasurer_update_status: ' . $e->getMessage());
        echo json_encode(["status" => "error", "message" => "Could not update the transaction."]);
    }
}
?>
