<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: *");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require './phpmailer/src/Exception.php';
require './phpmailer/src/PHPMailer.php';
require './phpmailer/src/SMTP.php';

// Database connection using PDO
try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not connect to the database."]);
    exit();
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
    $userQueryData = json_decode(file_get_contents('php://input'), true);
    // Validate the incoming data
    // Opening the page only lists the queries; an email is sent only when a reply is really submitted.
    $replyRequested = is_array($userQueryData)
        && !empty($userQueryData['email']) && isset($userQueryData['reply']) && trim((string)$userQueryData['reply']) !== '';
    if ($replyRequested) {
        $username = htmlspecialchars((string)($userQueryData['username'] ?? ''), ENT_QUOTES, 'UTF-8');
        $email = trim((string)$userQueryData['email']);
        $reply = nl2br(htmlspecialchars((string)$userQueryData['reply'], ENT_QUOTES, 'UTF-8'));
        $raisedQuery = (string)($userQueryData['raisedQuery'] ?? '');
        $raisedQueryHtml = htmlspecialchars($raisedQuery, ENT_QUOTES, 'UTF-8');


        if (strpos($email, '@gmrit.edu.in') !== false || strpos($email, '@gmritdu.edu.in') !== false) {
            $affiliated = "1";
        } else {
            $affiliated = "0";
        }

        $mail = new PHPMailer(true);
        $mail->CharSet = 'UTF-8';
        $mail->addReplyTo('stepcone@gmritdu.edu.in', 'STEPCONE 2027 Enquiries');
        $mail->addAddress($email);
        $mail->isHTML(true);
        $mail->Subject = 'Response from STEPCONE Team';


        // Email body
        $mail->Body = "
<div style='font-family: Arial, sans-serif; color: #333; line-height: 1.6; background-color: #f4f7f6; padding: 20px;'>
    <div style='max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); padding: 20px;'>
        <h2 style='text-align: center; color: #4CAF50; font-size: 24px;'>StepCone Query Resolution</h2>
        
        <p style='font-size: 14px; text-align: justify; color: #555;'>Dear <strong>$username</strong>,</p>
        <p style='font-size: 14px; text-align: justify; color: #555;'>Thank you for reaching out to us. Below is the response to the query you raised:</p>
        
        <div style='margin: 20px 0; padding: 15px; background-color: #f9f9f9; border-left: 5px solid #4CAF50;'>
            <p style='font-size: 13px; margin: 0;'><strong>Your Query:</strong> $raisedQueryHtml</p>
        </div>
        
        <p style='font-size: 14px; text-align: justify; color: #555;'>Our Reply:</p>
        <div style='margin: 20px 0; padding: 15px; background-color: #e9f7ef; border-left: 5px solid #4CAF50;'>
            <p style='font-size: 13px; margin: 0;'>$reply</p>
        </div>
        
        <p style='font-size: 13px; color: #555; text-align: justify;'>If you have further questions or need additional assistance, write to us at <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a>.</p>
        
        <br>
        <p style='font-size: 14px; text-align: justify;'>Best regards,</p>
        <p style='font-size: 14px;'><strong>StepCone Team</strong><br>Enquiry Email: <a href='mailto:stepcone@gmritdu.edu.in'>stepcone@gmritdu.edu.in</a></p>
    </div>
</div>
";


        $queryId = (int) ($userQueryData['id'] ?? 0);
        $replyText = trim((string) $userQueryData['reply']);
        $sent = false;
        $mailError = '';
        $outlookUser = trim((string) (sc_conf()['smtp_outlook_user'] ?? ''));
        $outlookPass = (string) (sc_conf()['smtp_outlook_pass'] ?? '');

        if ($affiliated === "1" && $outlookUser !== '' && $outlookPass !== '') {
            try {
                $mail->isSMTP();
                $mail->SMTPSecure = 'tls';
                $mail->SMTPAuth = true;
                $mail->Port = 587;
                $mail->Host = 'smtp-mail.outlook.com';
                $mail->Username = $outlookUser;
                $mail->Password = $outlookPass;
                $mail->setFrom($outlookUser, 'StepCone Team');
                $sent = $mail->send();
            } catch (\Throwable $oe) {
                $mailError = 'Outlook: ' . $oe->getMessage();
                error_log('queries mail outlook failed, falling back to pool: ' . $oe->getMessage());
            }
        }

        if (!$sent) {
            try {
                $sent = sc_smtp_send($mail, 'StepCone Team');
                if (!$sent) {
                    $poolErr = trim((string) ($mail->ErrorInfo ?? ''));
                    $mailError = $poolErr !== '' ? $poolErr : ($mailError ?: 'No working SMTP sender configured in Admin -> System -> SMTP Pool.');
                } else {
                    $mailError = '';
                }
            } catch (\Throwable $e) {
                $mailError = $e->getMessage();
                error_log('queries mail pool: ' . $e->getMessage());
            }
        }

        if ($sent) {
            // Persist reply in whichever column exists (`reply` from publish schema or `reply_text`)
            $cols = [];
            try {
                $cols = $db_conn->query("SHOW COLUMNS FROM queries")->fetchAll(PDO::FETCH_COLUMN);
            } catch (PDOException $e) {
                $cols = [];
            }

            $setParts = ["status = '1'"];
            $params = [];
            if (in_array('reply', $cols, true)) {
                $setParts[] = "reply = :reply";
                $params[':reply'] = $replyText;
            } elseif (in_array('reply_text', $cols, true)) {
                $setParts[] = "reply_text = :reply";
                $params[':reply'] = $replyText;
            }
            if (in_array('replied_at', $cols, true)) {
                $setParts[] = "replied_at = NOW()";
            }

            if ($queryId > 0) {
                $stmt = $db_conn->prepare("UPDATE queries SET " . implode(', ', $setParts) . " WHERE id = :id LIMIT 1");
                $params[':id'] = $queryId;
            } else {
                $stmt = $db_conn->prepare("UPDATE queries SET " . implode(', ', $setParts) . " WHERE email = :email AND query = :raisedQuery LIMIT 1");
                $params[':email'] = $email;
                $params[':raisedQuery'] = $raisedQuery;
            }
            $stmt->execute($params);
        }
    }

    // Answered questions are kept (status = '1'); support optional status filtering.
    $filter = is_array($userQueryData) ? strtolower(trim((string) ($userQueryData['filter'] ?? 'all'))) : 'all';
    $where = '';
    if ($filter === 'open' || $filter === 'pending') {
        $where = " WHERE status = '0'";
    } elseif ($filter === 'resolved' || $filter === 'done') {
        $where = " WHERE status = '1'";
    }

    $stmt = $db_conn->prepare("SELECT * FROM queries" . $where . " ORDER BY status ASC, id DESC");
    $stmt->execute();
    $allQueriesData = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if ($allQueriesData) {
        $out = ["status" => "success", "allQueriesData" => $allQueriesData];
        if ($replyRequested) {
            $out['replySent'] = (bool) $sent;
            if (!$sent && $mailError !== '') $out['mailError'] = $mailError;
        }
        echo json_encode($out);
    } else {
        $out = ["status" => "success", "allQueriesData" => [], "message" => "No Active Queries Found"];
        if ($replyRequested) {
            $out['replySent'] = (bool) $sent;
            if (!$sent && $mailError !== '') $out['mailError'] = $mailError;
        }
        echo json_encode($out);
    }
}
