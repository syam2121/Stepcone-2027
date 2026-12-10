<?php
require_once __DIR__ . '/db_conn.php';
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET");
header("Access-Control-Allow-Headers: Content-Type");
header('Content-Type: application/json');

// DB Config
try {
    $conn = sc_pdo();
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $stmt = $conn->prepare("SELECT id, txnid, college, faculty, amount_paid, package, student_count as count, students_json, reg_date as date, status
                            FROM bulk_registrations
                            ORDER BY id DESC");
    $stmt->execute();
    
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Process rows to match frontend structure (students_json -> students)
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $decoded = json_decode((string) ($row['students_json'] ?? ''), true);
        $row['students'] = is_array($decoded) ? $decoded : [];
        unset($row['students_json']);
    }

    echo json_encode($rows);

} catch (PDOException $e) {
    // If table doesn't exist or connection fails, return empty array to prevent frontend crash
    echo json_encode([]);
}
?>
