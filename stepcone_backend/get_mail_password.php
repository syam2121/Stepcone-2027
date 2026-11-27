<?php
require_once __DIR__ . '/db_conn.php';
session_start();

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: *");
header("Access-Control-Allow-Headers: Content-Type");

ini_set('display_errors', '0');
error_reporting(E_ALL);

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require './phpmailer/src/Exception.php';
require './phpmailer/src/PHPMailer.php';
require './phpmailer/src/SMTP.php';

$db_conn = sc_mysqli();
if (!$db_conn) {
  die(json_encode(["status" => "error", "message" => "Database connection failed: " . mysqli_connect_error()]));
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === "POST") {
  $userpostdata = json_decode(file_get_contents("php://input"));

  if (!$userpostdata || !isset($userpostdata->email)) {
    echo json_encode(["status" => "error", "message" => "Invalid input data."]);
    exit();
  }

  $email = $userpostdata->email;
  // Prepare the first query for the gmrit table
  $query1 = "SELECT * FROM gmrit WHERE email = ?";
  $stmt1 = mysqli_prepare($db_conn, $query1);
  if (!$stmt1) {
    die(json_encode(["status" => "error", "message" => "Statement preparation failed for gmrit"]));
  }
  mysqli_stmt_bind_param($stmt1, "s", $email);
  mysqli_stmt_execute($stmt1);
  $result1 = mysqli_stmt_get_result($stmt1);

  // Check if user exists in gmrit
  if ($userdata1 = mysqli_fetch_assoc($result1)) {
    $affiliated = $userdata1['affiliated'];
    $password = $userdata1['pass'];
    $username = $userdata1['username'];
  } else {
    // Prepare the second query for the non_gmrit table
    $query2 = "SELECT * FROM non_gmrit WHERE email = ?";
    $stmt2 = mysqli_prepare($db_conn, $query2);
    if (!$stmt2) {
      die(json_encode(["status" => "error", "message" => "Statement preparation failed for non_gmrit"]));
    }
    mysqli_stmt_bind_param($stmt2, "s", $email);
    mysqli_stmt_execute($stmt2);
    $result2 = mysqli_stmt_get_result($stmt2);

    // Check if user exists in non_gmrit
    if ($userdata2 = mysqli_fetch_assoc($result2)) {
      $affiliated = $userdata2['affiliated'];
      $password = $userdata2['pass'];
      $username = $userdata2['username'];
    } else {
      echo json_encode(["status" => "error", "message" => "Email not exist, Enter registered email"]);
      exit();
    }
  }




  $mail = new PHPMailer(true);
  $mail->isSMTP();
  $mail->SMTPAuth = true;
  $mail->SMTPSecure = 'tls';
  $mail->Port = 587;
  //
  // if ($affiliated == "1") {
  //   $mail->Host = 'smtp-mail.outlook.com';
  //   $mail->setFrom('stepcone@gmrit.edu.in', 'StepCone Team');
  // } else {
    sc_smtp($mail);
  // }
  //
  $mail->addAddress($email);
  $mail->isHTML(true);
  $mail->Subject = 'StepCone Response: Your Password Recovery';
}



// Email body
$mail->Body = "
<div style='font-family: Arial, sans-serif; color: #333; line-height: 1.6; background-color: #f4f7f6; padding: 20px;'>
    <div style='max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); padding: 20px;'>
        <h2 style='text-align: center; color: #4CAF50; font-size: 24px;'>StepCone Account Recovery</h2>
        
        <p style='font-size: 14px; text-align: justify; color: #555;'>Dear <strong>$username</strong>,</p>
        <p style='font-size: 14px; text-align: justify; color: #555;'>You have requested to recover your account. Below is your current password:</p>
        
        <div style='text-align: center; margin: 20px 0;'>
<span style='display: inline-block; padding: 8px 17px; font-size: 1em; color: #fff; background-color: rgba(10, 100, 196, 0.72); border-radius: 6px; letter-spacing: 2px;'>$password</span>
        </div>
        
        <p style='font-size: 13px; color: #555; text-align: justify;'>For security reasons, we recommend to save this mail for future purpose.</p>
        
        <br>
        <p style='font-size: 14px; text-align: justify;'>Best regards,</p>
        <p style='font-size: 14px;'><strong>StepCone Team</strong></p>
<p style='font-size: 14px;'><a href='mailto:stepcone@gmrit.edu.in' style='text-decoration: none; color: #337ab7;'><strong>stepcone@gmrit.edu.in</strong></a></p>
    </div>
</div>
";


try {
  if ($mail->send()) {
    echo json_encode(["status" => "success", "message" => "password sent successfully."]);
  } else {
    throw new Exception($mail->ErrorInfo);
  }
} catch (Exception $e) {
  echo json_encode(["status" => "error", "message" => "Failed to send mail password "]);
}
