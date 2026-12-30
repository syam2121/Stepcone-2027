<?php
// One free workshop for every external student with a confirmed General Pass (₹600 pass or ₹800 pass with stay).
// GET  -> is the signed-in student eligible, have they already claimed it, and which workshops they can pick.
// POST {"eventName": "..."} -> registers the student for that workshop at no cost (confirmed straight away).
// The free registration is an ordinary `events` row with amount 0 and a TransId starting with "FREEWS-",
// so it counts for slots, attendance and certificates, and the Excel sheets mark it "External - Free Promotion".
// The email always comes from the login session, never from the request.
require __DIR__ . '/pay_common.php';
session_start();
header('Content-Type: application/json');
header('Cache-Control: no-store');

set_exception_handler(function (Throwable $e) {
    error_log('free_workshop: ' . $e->getMessage());
    if (!headers_sent()) http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Something went wrong. Please try again in a few minutes.']);
});

function fw_out(array $data): void { echo json_encode($data); exit; }
function fw_fail(string $msg): void { fw_out(['ok' => false, 'error' => $msg]); }

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'GET' && $method !== 'POST') fw_fail('Invalid request.');

$email = trim((string) ($_SESSION['myemail'] ?? ''));
if ($email === '') fw_fail('Please sign in first.');

// only external students buy the General Pass
$student = sc_row(
    'SELECT username, email, mobile, affiliated, paid_amount, TransStatus FROM non_gmrit WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) LIMIT 1',
    [$email]
);
$hasPass = $student
    && (float) ($student['paid_amount'] ?? 0) > 0
    && in_array(strtolower(trim((string) ($student['TransStatus'] ?? ''))), ['1', 'success'], true);
if (!$hasPass) {
    fw_out(['ok' => true, 'eligible' => false, 'claimed' => null, 'workshops' => []]);
}
$email = (string) $student['email'];

function fw_claimed(string $email): ?array
{
    return sc_row(
        "SELECT Eventname, teamId, TransId FROM events
         WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) AND TransId LIKE 'FREEWS-%'
           AND LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success'
         ORDER BY id LIMIT 1",
        [$email]
    );
}

/** Teams already confirmed for an event, and its cap (0 = no cap). */
function fw_slots(array $event): array
{
    $cap = (int) ($event['teamTarget'] ?? 0);
    if ($cap <= 0) $cap = (int) ($event['internalTeamsTarget'] ?? 0) + (int) ($event['externalTeamsTarget'] ?? 0);
    $row = sc_row(
        "SELECT COUNT(DISTINCT CASE WHEN teamId IS NOT NULL AND TRIM(teamId) != '' AND TRIM(teamId) != '0' THEN TRIM(teamId) ELSE CONCAT('row-', id) END) AS teams
         FROM events WHERE TRIM(Eventname) = ? AND LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success'",
        [trim((string) $event['name'])]
    );
    return [(int) ($row['teams'] ?? 0), $cap];
}

function fw_workshops(): array
{
    $out = [];
    foreach (sc_events() as $name => $ev) {
        if (strtolower(trim((string) ($ev['_category'] ?? ''))) !== 'workshops') continue;
        $out[$name] = $ev;
    }
    return $out;
}

function fw_already(string $email, string $eventName): bool
{
    return (bool) sc_row(
        "SELECT id FROM events WHERE TRIM(Eventname) = ? AND LOWER(TRIM(email)) = LOWER(TRIM(?))
           AND LOWER(TRIM(COALESCE(TransStatus, ''))) = 'success' LIMIT 1",
        [$eventName, $email]
    );
}

if ($method === 'GET') {
    $claimed = fw_claimed($email);
    $list = [];
    if (!$claimed) {
        foreach (fw_workshops() as $name => $ev) {
            [$filled, $cap] = fw_slots($ev);
            $list[] = [
                'name' => $name,
                'dept' => (string) ($ev['dept'] ?? ($ev['_dept'] ?? '')),
                'date' => (string) ($ev['date'] ?? ''),
                'venue' => (string) ($ev['venue'] ?? ''),
                'open' => sc_is_registration_open($ev),
                'full' => false, // Externals may register for workshops even when slot limits are completed
                'registered' => fw_already($email, $name),
            ];
        }
    }
    fw_out([
        'ok' => true,
        'eligible' => true,
        'claimed' => $claimed ? ['eventName' => $claimed['Eventname'], 'teamId' => $claimed['teamId'], 'transId' => $claimed['TransId']] : null,
        'workshops' => $list,
    ]);
}

// ---- POST: claim ----
$in = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($in)) $in = $_POST;
$eventName = trim((string) ($in['eventName'] ?? ''));
$workshops = fw_workshops();
if ($eventName === '' || !isset($workshops[$eventName])) fw_fail('Please choose one of the listed workshops.');
$event = $workshops[$eventName];
$stealthErr = sc_dept_stealth_block_message($event);
if ($stealthErr !== '') fw_fail($stealthErr);
if (!sc_is_registration_open($event)) fw_fail('Registrations for this workshop are closed. Please choose another workshop.');

$txnid = 'FREEWS-' . strtoupper(substr(uniqid(), -8)) . random_int(100, 999);
sc_row("SELECT GET_LOCK('stepcone_team_id', 10) AS got");
try {
    // checked again under the lock, so a double click cannot claim two workshops or overfill one
    if ($c = fw_claimed($email)) fw_fail('You have already used your free workshop for "' . $c['Eventname'] . '".');
    if (fw_already($email, $eventName)) fw_fail('You are already registered for "' . $eventName . '". Please choose a different workshop.');
    // External General Pass holders may still claim a workshop even if slot limits are reached
    // (only manually closed workshops / stealth gates block claiming).

    $row = sc_row('SELECT MAX(CAST(teamId AS UNSIGNED)) AS maxTeamId FROM events');
    $teamId = ($row && $row['maxTeamId']) ? ((int) $row['maxTeamId'] + 1) : 1729;
    sc_exec(
        "INSERT INTO events (Affiliated, Eventname, Teamname, Teamsize, email, name, mobile, teamId, amount, TransStatus, TransId)
         VALUES ('0', ?, ?, '1', ?, ?, ?, ?, '0', 'success', ?)",
        [$eventName, (string) $student['username'], $email, (string) $student['username'], (string) $student['mobile'], (string) $teamId, $txnid]
    );
} finally {
    sc_row("SELECT RELEASE_LOCK('stepcone_team_id') AS released");
}

// same confirmation mail as a paid registration (with the WhatsApp group link when there is one)
try {
    $rows = sc_rows('SELECT * FROM events WHERE TransId = ?', [$txnid]);
    if ($rows) sc_send_event_confirmation_mails($rows);
} catch (Throwable $e) {
    error_log('free_workshop: mail failed: ' . $e->getMessage());
}

fw_out(['ok' => true, 'claimed' => ['eventName' => $eventName, 'teamId' => (string) $teamId, 'transId' => $txnid]]);
