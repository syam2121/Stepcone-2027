<?php
// Department SPOC: GMRIT students of the SPOC's own department who have not registered (paid) for any event yet,
// so the SPOC can follow up with them. The department comes from the SPOC's login token, never from the request.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('GET', 'Content-Type, X-Coord-Token');

$who = sc_coord_require();
$dept = sc_coord_norm_dept((string) ($who['dept'] ?? ''));

// student branch -> department
function sc_unreg_branch(string $b): string
{
    $c = preg_replace('/[^A-Z]/', '', strtoupper($b));
    if ($c === '') return '';
    if (str_contains($c, 'AIML') || str_contains($c, 'MACHINELEARNING')) return 'AI&ML';
    if (str_contains($c, 'BSCDS') || $c === 'BSDS' || $c === 'DATASCIENCE' || (str_contains($c, 'BSC') && str_contains($c, 'DATA'))) return 'B.Sc DS';
    if (str_contains($c, 'AIDS')) return 'AI&DS';
    if (str_contains($c, 'CYBER')) return 'CYBER';
    if ($c === 'IT' || str_contains($c, 'INFORMATIONTECH')) return 'IT';
    if (str_contains($c, 'CSE') || str_contains($c, 'COMPUTER')) return 'CSE';
    if (str_contains($c, 'ECE') || str_contains($c, 'ELECTRONICS')) return 'ECE';
    if (str_contains($c, 'EEE') || str_contains($c, 'ELECTRICAL')) return 'EEE';
    if (str_contains($c, 'MECH')) return 'MECH';
    if (str_contains($c, 'CIVIL') || $c === 'CE') return 'CIVIL';
    return $c;
}
// '3rd Year', '3', 'III', 'third' -> '3'
function sc_unreg_year(string $term): string
{
    $d = preg_replace('/\D/', '', $term);
    if ($d !== '') return substr($d, 0, 1);
    $w = strtoupper(trim(preg_replace('/\b(YEAR|YR|B\.?TECH)\b/i', '', $term)));
    $map = ['IV' => '4', 'III' => '3', 'II' => '2', 'I' => '1', 'FOURTH' => '4', 'THIRD' => '3', 'SECOND' => '2', 'FIRST' => '1'];
    foreach ($map as $k => $v) {
        if (preg_match('/\b' . $k . '\b/', $w)) return $v;
    }
    return '';
}
$deptBranches = [
    'CSE/IT/AI&ML/AI&DS' => ['CSE', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS'],
    'CENTRAL' => ['CSE', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS', 'CIVIL', 'MECH', 'ECE', 'EEE'],
    'MECH' => ['MECH'], 'CIVIL' => ['CIVIL'], 'ECE' => ['ECE'], 'EEE' => ['EEE'],
][$dept] ?? [];

if (!$deptBranches) {
    Response::success('ok', ['dept' => $dept, 'branches' => [], 'students' => [], 'total_in_dept' => 0]);
}

try {
    $db = sc_db();
    $paid = [];
    foreach ($db->query("SELECT DISTINCT LOWER(TRIM(email)) FROM events WHERE TransStatus = 'success' AND email IS NOT NULL AND email <> ''")->fetchAll(PDO::FETCH_COLUMN) as $e) {
        $paid[$e] = true;
    }
    $students = [];
    $total = 0;
    foreach ($db->query('SELECT * FROM gmrit')->fetchAll(PDO::FETCH_ASSOC) as $s) {
        $branch = sc_unreg_branch((string) ($s['branch'] ?? ''));
        if (!in_array($branch, $deptBranches, true)) continue;
        $total++;
        if (isset($paid[strtolower(trim((string) ($s['email'] ?? '')))])) continue;
        $year = sc_unreg_year((string) ($s['term'] ?? ''));
        $students[] = [
            'name' => (string) ($s['username'] ?? ''),
            'jntu' => (string) (($s['jntu'] ?? '') !== '' && $s['jntu'] !== null ? $s['jntu'] : ($s['jntuno'] ?? '')),
            'section' => (string) ($s['section'] ?? ''),
            'email' => (string) ($s['email'] ?? ''),
            'mobile' => (string) ($s['mobile'] ?? ''),
            'branch' => $branch,
            'year' => $year,
            'gender' => (string) ($s['gender'] ?? ''),
        ];
    }
    usort($students, fn($a, $b) => [$a['year'], $a['branch'], $a['name']] <=> [$b['year'], $b['branch'], $b['name']]);
    Response::success('ok', [
        'dept' => $dept,
        'branches' => $deptBranches,
        'students' => $students,
        'total_in_dept' => $total,
        'registered_count' => max(0, $total - count($students)),
    ]);
} catch (Throwable $e) {
    error_log('[coord unregistered] ' . $e->getMessage());
    Response::error('Could not load the students list.');
}
