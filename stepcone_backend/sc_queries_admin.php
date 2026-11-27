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


        if (strpos($email, '@gmrit.edu.in') !== false) {
            $affiliated = "1";
        } else {
            $affiliated = "0";
        }

        $mail = new PHPMailer(true);
        $mail->isSMTP();
        $mail->SMTPSecure = 'tls';
        $mail->SMTPAuth = true;
        $mail->Port = 587;

        if ($affiliated == "1") {
            $mail->Username = sc_conf()['smtp_outlook_user'] ?? '';
            $mail->Password = sc_conf()['smtp_outlook_pass'] ?? '';
            $mail->Host = 'smtp-mail.outlook.com';
            $mail->setFrom('stepcone@gmrit.edu.in', 'StepCone Team');
        } else {
            sc_smtp($mail);
        }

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
        
        <p style='font-size: 13px; color: #555; text-align: justify;'>If you have further questions or need additional assistance, feel free to reply to this email.</p>
        
        <br>
        <p style='font-size: 14px; text-align: justify;'>Best regards,</p>
        <p style='font-size: 14px;'><strong>StepCone Team</strong></p>
    </div>
</div>
";


        // Find the user in the database using their email
        $query = "SELECT status FROM queries WHERE email = :email";
        $stmt = $db_conn->prepare($query);
        $stmt->bindParam(':email', $email);
        $stmt->execute();
        $userStatus = $stmt->fetchColumn();

        $updateQuery = "UPDATE queries SET status = '1' WHERE email = :email AND raisedQuery = :raisedQuery";



        $sent = false;
        try { $sent = $mail->send(); } catch (Exception $e) { error_log('queries mail: ' . $e->getMessage()); }
        if ($sent) {
            // Update the status value to 1

            $updateQuery = "UPDATE queries SET status = '1' WHERE email = :email and query = :raisedQuery";

            $stmt = $db_conn->prepare($updateQuery);
            $stmt->bindParam(':raisedQuery', $raisedQuery);
            $stmt->bindParam(':email', $email);
            $stmt->execute();
        }
        // echo json_encode(["status" => "error", "message" => "Invalid data received."]);
        // exit();
    }

    // Function to check the event in the database
    function getQueries($db_conn)
    {
        $query = "SELECT * FROM queries";
        $stmt = $db_conn->prepare($query);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    $allQueriesData = getQueries($db_conn);
    $deleteResolvedQuery = "DELETE FROM queries WHERE status = '1' ";
    $stmt = $db_conn->prepare($deleteResolvedQuery);
    $stmt->execute();


    if ($allQueriesData) {
        // If data is found, return success with event data
        echo json_encode(["status" => "success", "allQueriesData" => $allQueriesData]);
    } else {
        // If no data is found, return an error message
        echo json_encode(["status" => "error", "message" => "No Active Queries Found"]);
    }
}
