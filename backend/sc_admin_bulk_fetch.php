<?php
require_once __DIR__ . '/db_conn.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header('Content-Type: application/json');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
// Admin/treasurer only: stops here without a valid admin login token.
require __DIR__ . '/admin_guard.php';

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
        // Extract coordinator phone embedded in faculty label (e.g. "Name (Faculty) · email · 9876543210")
        $fac = (string) ($row['faculty'] ?? '');
        $row['mobile'] = preg_match('/(?:\+?91[\s-]?)?([6-9]\d{9})\b/', $fac, $pm) ? $pm[1] : '';
        unset($row['students_json']);
    }
    unset($row);

    echo json_encode($rows);

} catch (PDOException $e) {
    // If table doesn't exist or connection fails, return empty array to prevent frontend crash
    echo json_encode([]);
}
?>
