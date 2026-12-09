<?php
// Admin-only management of per-event WhatsApp invite links (kept private off public endpoints until registration succeeds).
require_once __DIR__ . '/utils/bootstrap.php';
require_once __DIR__ . '/utils/features.php';
require __DIR__ . '/admin_guard.php';
sc_json_headers('GET, POST', 'Content-Type, X-Admin-Token');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    Response::success('ok', ['links' => sc_wa_load_all()]);
}

Response::requireMethod('POST');
$in = Response::input();

try {
    if (isset($in['links']) && is_array($in['links'])) {
        sc_wa_save_map($in['links']);
        sc_pw_audit('WHATSAPP_LINKS_SAVED count=' . count(sc_wa_load_all()));
        Response::success('WhatsApp links saved.', ['links' => sc_wa_load_all()]);
    }

    $eventName = trim((string) ($in['event_name'] ?? ''));
    $url = trim((string) ($in['url'] ?? ''));
    if ($eventName === '') {
        Response::error('Event name is required.');
    }
    $map = sc_wa_load_all();
    if ($url === '') {
        unset($map[$eventName]);
    } else {
        $map[$eventName] = $url;
    }
    sc_wa_save_map($map);
    sc_pw_audit('WHATSAPP_LINK_SET event=' . $eventName);
    Response::success('WhatsApp link updated.', ['links' => sc_wa_load_all()]);
} catch (Throwable $e) {
    Response::error($e->getMessage() ?: 'Could not save WhatsApp link.');
}
