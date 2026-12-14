<?php
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/pw_common.php';
session_start();
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require './phpmailer/src/Exception.php';
require './phpmailer/src/PHPMailer.php';
require './phpmailer/src/SMTP.php';

$mail = new PHPMailer(true);
$mail->isSMTP();
$mail->SMTPAuth = true;

$mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
$mail->Port = 587;

try {
    $db_conn = sc_pdo();
    $db_conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    die(json_encode(["status" => "error", "message" => "Could not connect to the database."]));
}

function sendErrorResponse($message)
{
    echo json_encode(["status" => 0, "message" => $message]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendErrorResponse("Invalid request method.");
}

$userpostdata = $_POST;

$username = trim((string) ($userpostdata['username'] ?? ''));
$affiliated = trim((string) ($userpostdata['affiliated'] ?? ''));
$jntu = strtoupper(trim((string) ($userpostdata['jntu'] ?? '')));
$useremail = strtolower(trim((string) ($userpostdata['email'] ?? '')));
$mobile = preg_replace('/\D+/', '', (string) ($userpostdata['mobile'] ?? ''));
if (strlen($mobile) === 12 && strpos($mobile, '91') === 0) $mobile = substr($mobile, 2);
if (strlen($mobile) === 11 && $mobile[0] === '0') $mobile = substr($mobile, 1);
$year = trim((string) ($userpostdata['year'] ?? ''));
$branch = $userpostdata['branch'] ?? null;
$gender = trim((string) ($userpostdata['gender'] ?? ''));
$password = (string) ($userpostdata['password'] ?? '');
$non_gmrit = trim((string) ($userpostdata['nongmrit_clg'] ?? ''));
$referral = preg_replace('/[^A-Za-z0-9]/', '', (string) ($userpostdata['referral'] ?? ''));   // optional: a student-council referral code



// if ($affiliated == "1") {
//     $mail->Host = 'smtp-mail.outlook.com';
//     $mail->setFrom('stepcone@gmrit.edu.in', 'StepCone Team');
// } else {
    sc_smtp($mail);
// }


// Validate verified email & required fields
if (!$useremail || $useremail !== ($_SESSION['otp_ok_email'] ?? '') || time() > ($_SESSION['otp_ok_until'] ?? 0)) {
    sendErrorResponse("Please verify your email with the code we send you.");
}
if ($username === '' || $useremail === '' || !preg_match('/^\d{10}$/', $mobile) || strlen($password) < 6) {
    sendErrorResponse("Missing or invalid required fields (check 10-digit mobile and 6+ character password).");
}

// Validate department against canonical dropdown values (accept common full-name aliases)
$branchAliases = [
    'MECHANICAL' => 'MECH',
    'CIVIL' => 'CIVIL',
    'AI&ML' => 'AIML',
    'AI&DS' => 'AIDS',
];
$allowedBranches = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'OTHERS'];
$branchNorm = strtoupper(trim((string) $branch));
if (isset($branchAliases[$branchNorm])) {
    $branchNorm = $branchAliases[$branchNorm];
}
if (!in_array($branchNorm, $allowedBranches, true)) {
    sendErrorResponse("Please select a valid department.");
}
$branch = $branchNorm;

$profilepic = null;




// if (isset($_FILES['profilepic']) && $_FILES['profilepic']['error'] === UPLOAD_ERR_OK) {
//     $max_file_size = 100000; // 100 KB in bytes
//     $target_dir = "D:\\INETPUB\\VHOSTS\\gmrit.edu.in\\httpdocs\\stepcone\\stepcone_backend\\upload\\";


//     if (is_dir($target_dir)) {
//         echo "Target directory exists.";
//         // exit();
//     } else {
//         echo "Target directory does not exist.";
//         exit();
//     }

//     if (!is_dir($target_dir)) {
//         mkdir($target_dir, 0755, true);
//     }

//     if (!is_dir($target_dir) && !mkdir($target_dir, 0755, true)) {
//         sendErrorResponse("Failed to create upload directory.");
//         exit();
//     }


//     if ($_FILES["profilepic"]["size"] > $max_file_size) {
//         echo json_encode(["status" => 0, "message" => "File size exceeds the 100 KB limit."]);
//         exit();
//     }
//     $file_name = basename($_FILES['profilepic']['name']);
//     $ext = strtolower(pathinfo($file_name, PATHINFO_EXTENSION));
//     $allowedTypes = ['jpg', 'jpeg', 'png'];
//     $tempname = $_FILES["profilepic"]["tmp_name"];
//     $targetPath = $target_dir . $file_name;

//     if (!in_array($ext, $allowedTypes)) {
//         sendErrorResponse("Invalid file type. Allowed types: jpg, jpeg, png.");
//     }

//     if (!move_uploaded_file($tempname, $targetPath)) {
//         sendErrorResponse("Failed to upload profile picture.");
//     }

//     $profilepic = $file_name;
// }




function checkUser($db_conn, $table, $email)
{
    $query = "SELECT * FROM $table WHERE email = :email";
    $stmt = $db_conn->prepare($query);
    $stmt->bindParam(':email', $email);
    $stmt->execute();
    return $stmt->fetch(PDO::FETCH_ASSOC);
}

// Optional referral code: blank is fine; a code that does not exist is refused so a typo is not silently lost.
if ($referral !== '') {
    require_once __DIR__ . '/utils/referrals.php';
    try {
        sc_ref_schema($db_conn);
        if (!sc_ref_find($db_conn, $referral)) {
            sendErrorResponse("That referral code is not valid. Check it, or leave it blank.");
        }
    } catch (PDOException $e) {
        error_log('signUp referral check failed: ' . $e->getMessage());
        $referral = '';   // never block a sign-up because the referral tables are unavailable
    }
}

$checkInternal = checkUser($db_conn, 'gmrit', $useremail);
$checkExternal = checkUser($db_conn, 'non_gmrit', $useremail);

if ($checkInternal || $checkExternal) {
    sendErrorResponse("The email already exists!");
}

$query = "";
if ($affiliated === "1") {
    $query = "INSERT INTO gmrit (username, affiliated, jntu, email, mobile, term, branch, gender, pass) 
              VALUES (:username, :affiliated, :jntu, :email, :mobile, :term, :branch, :gender, :pass)";
} elseif ($affiliated === "0") {
    $query = "INSERT INTO non_gmrit (username, affiliated, clg_name, email, mobile, term, branch, gender, pass) 
              VALUES (:username, :affiliated, :clg_name, :email, :mobile, :term, :branch, :gender, :pass)";
} else {
    sendErrorResponse("Invalid affiliated value.");
}

$stmt = $db_conn->prepare($query);
$stmt->bindParam(':username', $username);
$stmt->bindParam(':affiliated', $affiliated);

if ($affiliated === "1") {
    $stmt->bindParam(':jntu', $jntu);
}
if ($affiliated === "0") {
    $stmt->bindParam(':clg_name', $non_gmrit);
}
$stmt->bindParam(':email', $useremail);
$stmt->bindParam(':mobile', $mobile);
$stmt->bindParam(':term', $year);
$stmt->bindParam(':branch', $branch);
$stmt->bindParam(':gender', $gender);
$storedPass = sc_pw_for_storage($db_conn, $affiliated === "1" ? 'gmrit' : 'non_gmrit', (string) $password);   // bcrypt hash
$stmt->bindParam(':pass', $storedPass);

if ($stmt->execute()) {
    unset($_SESSION['otp_ok_email'], $_SESSION['otp_ok_until']);
    if ($referral !== '') sc_ref_record($db_conn, $referral, $useremail, $username, $affiliated === '1' ? '' : $non_gmrit, $affiliated);
    $safeName = htmlspecialchars($username, ENT_QUOTES, 'UTF-8');
    $safeEmail = htmlspecialchars($useremail, ENT_QUOTES, 'UTF-8');
    $loginUrl = htmlspecialchars(sc_site_base_url() . '/login', ENT_QUOTES, 'UTF-8');
    try {
        $mail->Timeout = 12;
        $mail->addAddress($useremail);
        $mail->isHTML(true);
        $mail->Subject = 'STEPCONE! Sign Up Successful';
        $mail->Body = "
        <div style='font-family: Arial, sans-serif; color: #333; background-color: #f4f7f6; padding: 20px;'>
            <div style='max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); padding: 15px;'>
                <h2 style='text-align: center; color: #4CAF50; font-size: 22px;'>Welcome to StepCone!</h2>
                <p style='font-size: 14px; line-height: 1.6; text-align: justify;'>Dear <strong>$safeName</strong>,</p>
                <p style='font-size: 14px; line-height: 1.6; text-align: justify; color: #555;'>Thank you for registering on the StepCone website. We are thrilled to have you join us!</p>
                <p style='font-size: 14px; line-height: 1.6; text-align: justify; color: #555;'>Your registration was successful. You can now explore all the features we offer. If you have any questions or need assistance, feel free to reach out to us anytime.</p>
                <p style='font-size: 14px; line-height: 1.6;'>Here are your account details:</p>
                <table style='width: 100%; margin-top: 15px; font-size: 14px; line-height: 1.4; border-collapse: collapse;'>
                    <tr>
                        <td style='padding: 8px; font-weight: bold; color: #4CAF50; width: 30%;'>Username:</td>
                        <td style='padding: 8px;'>$safeName</td>
                    </tr>
                    <tr>
                        <td style='padding: 8px; font-weight: bold; color: #4CAF50;'>Email:</td>
                        <td style='padding: 8px; word-break: break-word;'>$safeEmail</td>
                    </tr>
                </table>
                <p style='font-size: 14px; line-height: 1.6; margin-top: 20px;'>You can now <a href='$loginUrl' style='color: #4CAF50; text-decoration: none;'>log in</a> and start exploring the website.</p>
                <p style='font-size: 14px; line-height: 1.6;'>Best regards,<br>The Stepcone Team</p>
                <div style='text-align: center; margin-top: 25px; padding-top: 15px; border-top: 1px solid #eaeaea;'>
                    <p style='font-size: 12px; color: #888; line-height: 1.4;'>This email was sent to <strong>$safeEmail</strong>. If you did not register on our website, please disregard this message.</p>
                </div>
            </div>
        </div>
        ";
        try {
            $mail->send();
        } catch (Throwable $mailErr) {
            error_log('signUp.php primary mail failed: ' . $mailErr->getMessage());
            if (sc_smtp_backup($mail)) {
                $mail->send();
            }
        }
    } catch (Throwable $e) {
        error_log('signUp.php welcome mail skipped: ' . $e->getMessage());
    }

    echo json_encode(["status" => 1, "message" => "Signup Successful"]);
} else {
    sendErrorResponse("Database query failed.");
}
