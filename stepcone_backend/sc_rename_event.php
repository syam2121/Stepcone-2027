<?php
// Admin-only event rename helper: migrates existing registrations, SPOC assignments, and WhatsApp links
// whenever an event title is updated in the Admin Portal so historical links never break.
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/features.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('POST', 'Content-Type, X-Admin-Token');

Response::requireMethod('POST');
$in = Response::input();
$oldName = trim((string) ($in['old_name'] ?? ''));
$newName = trim((string) ($in['new_name'] ?? ''));

if ($oldName === '' || $newName === '') {
    Response::error('Both old_name and new_name are required.');
}
if ($oldName === $newName) {
    Response::success('No rename required.', ['old_name' => $oldName, 'new_name' => $newName]);
}

$migrated = ['events_rows' => 0, 'coord_rows' => 0, 'whatsapp_moved' => false];

try {
    $pdo = sc_pdo();
    $st1 = $pdo->prepare('UPDATE `events` SET `Eventname` = :new WHERE `Eventname` = :old');
    $st1->execute([':new' => $newName, ':old' => $oldName]);
    $migrated['events_rows'] = $st1->rowCount();

    try {
        $st2 = $pdo->prepare('UPDATE `coordinators` SET `event_name` = :new WHERE `event_name` = :old');
        $st2->execute([':new' => $newName, ':old' => $oldName]);
        $migrated['coord_rows'] = $st2->rowCount();
    } catch (Throwable $ignore) {
        // coordinators table may not exist yet on fresh DB
    }

    $wa = sc_wa_load_all();
    if (array_key_exists($oldName, $wa)) {
        $wa[$newName] = $wa[$oldName];
        unset($wa[$oldName]);
        sc_wa_save_map($wa);
        $migrated['whatsapp_moved'] = true;
    }

    if (function_exists('sc_pw_audit')) {
        sc_pw_audit('ADMIN_EVENT_RENAME old=' . $oldName . ' new=' . $newName);
    }
    Response::success('Event references migrated.', ['migrated' => $migrated]);
} catch (Throwable $e) {
    error_log('[admin event rename] ' . $e->getMessage());
    Response::error('Could not migrate event references.');
}
