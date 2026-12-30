<?php
// Read-only list of external (non_gmrit) students and General Pass details for Treasurer & Admin dashboards.
// Never exposes password, OTP, or token columns.
require_once __DIR__ . '/db_conn.php';
require_once __DIR__ . '/utils/pass_prices.php';
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Admin-Token");
header("Content-Type: application/json; charset=utf-8");
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}
require __DIR__ . '/admin_guard.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    echo json_encode(["status" => "error", "message" => "Invalid request method."]);
    exit();
}

try {
    $db = sc_pdo();
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // Fetch confirmed bulk transaction IDs so bulk-pass students are tagged reliably
    $bulkTxns = [];
    try {
        foreach ($db->query("SELECT txnid FROM bulk_registrations WHERE txnid IS NOT NULL AND TRIM(txnid) <> ''")->fetchAll(PDO::FETCH_COLUMN) as $tx) {
            $bulkTxns[trim((string) $tx)] = true;
        }
    } catch (Throwable $e) {
        // bulk_registrations table may not exist on older snapshots
    }

    // Fetch confirmed event counts per external email
    $eventCounts = [];
    try {
        $evQ = $db->query(
            "SELECT LOWER(TRIM(email)) AS e,
                    COUNT(*) AS c,
                    GROUP_CONCAT(DISTINCT Eventname ORDER BY Eventname SEPARATOR ', ') AS names
             FROM events
             WHERE LOWER(TRIM(COALESCE(TransStatus, ''))) IN ('success', '1')
               AND email IS NOT NULL AND TRIM(email) <> ''
             GROUP BY LOWER(TRIM(email))"
        );
        foreach ($evQ->fetchAll(PDO::FETCH_ASSOC) as $ec) {
            $eventCounts[(string) $ec['e']] = $ec;
        }
    } catch (Throwable $e) {
        error_log('sc_treasurer_external_list event counts: ' . $e->getMessage());
    }

    $rows = $db->query("SELECT * FROM non_gmrit ORDER BY id DESC")->fetchAll(PDO::FETCH_ASSOC);

    $out = [];
    foreach ($rows as $r) {
        $email = strtolower(trim((string) ($r['email'] ?? '')));
        $tx = trim((string) ($r['TransId'] ?? ''));
        $statusRaw = trim((string) ($r['TransStatus'] ?? ''));
        $statusLow = strtolower($statusRaw);
        $paidAmt = (float) ($r['paid_amount'] ?? 0);
        $isPaid = ($paidAmt > 0 && in_array($statusLow, ['1', 'success'], true));
        $withStay = ((string) ($r['accomodation'] ?? '0') === '1');
        $isBulk = ($tx !== '' && isset($bulkTxns[$tx]));

        if (!$isPaid) {
            $pkgType = 'unpaid';
            $pkgLabel = 'Unpaid / No Pass';
        } elseif ($isBulk && $withStay) {
            $pkgType = 'bulk_stay';
            $pkgLabel = 'Bulk with stay';
        } elseif ($isBulk) {
            $pkgType = 'bulk_pass';
            $pkgLabel = 'Bulk pass only';
        } elseif ($withStay) {
            $pkgType = 'stay';
            $pkgLabel = 'Pass with stay';
        } else {
            $pkgType = 'pass';
            $pkgLabel = 'Pass only';
        }

        $hit = $eventCounts[$email] ?? null;
        $college = '';
        foreach (['clg_name', 'college', 'college_name'] as $ck) {
            if (!empty($r[$ck])) {
                $college = trim((string) $r[$ck]);
                break;
            }
        }
        $ts = '';
        foreach (['live_timestamp', 'created_at', 'created'] as $tk) {
            if (!empty($r[$tk])) {
                $ts = (string) $r[$tk];
                break;
            }
        }

        $brRaw = strtoupper(trim((string) ($r['branch'] ?? '')));
        $brC = (string) preg_replace('/[^A-Z]/', '', $brRaw);
        $brNorm = $brRaw;
        if (str_contains($brC, 'AIML') || str_contains($brC, 'MACHINELEARNING')) $brNorm = 'AI&ML';
        elseif (str_contains($brC, 'BSCDS') || $brC === 'BSDS' || $brC === 'DATASCIENCE' || (str_contains($brC, 'BSC') && str_contains($brC, 'DATA'))) $brNorm = 'B.Sc DS';
        elseif (str_contains($brC, 'AIDS')) $brNorm = 'AI&DS';
        elseif (str_contains($brC, 'CYBER')) $brNorm = 'CYBER';
        elseif ($brC === 'IT' || str_contains($brC, 'INFORMATIONTECH')) $brNorm = 'IT';
        elseif (str_contains($brC, 'CSE') || str_contains($brC, 'COMPUTER')) $brNorm = 'CSE';
        elseif (str_contains($brC, 'ECE') || str_contains($brC, 'ELECTRONICS')) $brNorm = 'ECE';
        elseif (str_contains($brC, 'EEE') || str_contains($brC, 'ELECTRICAL')) $brNorm = 'EEE';
        elseif (str_contains($brC, 'MECH')) $brNorm = 'MECH';
        elseif (str_contains($brC, 'CIVIL') || $brC === 'CE') $brNorm = 'CIVIL';

        $out[] = [
            'id' => (int) ($r['id'] ?? 0),
            'username' => (string) ($r['username'] ?? ''),
            'email' => (string) ($r['email'] ?? ''),
            'mobile' => (string) ($r['mobile'] ?? ''),
            'college' => $college,
            'branch' => $brNorm,
            'term' => (string) ($r['term'] ?? ''),
            'gender' => (string) ($r['gender'] ?? ''),
            'stepcone_id' => (string) ($r['stepcone_id'] ?? ''),
            'paid_amount' => $paidAmt,
            'TransStatus' => $statusRaw !== '' ? $statusRaw : 'unpaid',
            'TransId' => $tx,
            'with_stay' => $withStay,
            'is_bulk' => $isBulk,
            'is_paid' => $isPaid,
            'package_type' => $pkgType,
            'package_label' => $pkgLabel,
            'event_count' => $hit ? (int) $hit['c'] : 0,
            'event_names' => $hit ? (string) $hit['names'] : '',
            'live_timestamp' => $ts,
        ];
    }

    echo json_encode(["status" => "success", "data" => $out]);
} catch (Throwable $e) {
    error_log('sc_treasurer_external_list: ' . $e->getMessage());
    echo json_encode(["status" => "error", "message" => "Could not load external registration details."]);
}
