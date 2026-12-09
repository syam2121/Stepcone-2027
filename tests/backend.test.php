<?php
declare(strict_types=1);

require __DIR__ . '/../stepcone_backend/pay_common.php';
require __DIR__ . '/../stepcone_backend/admin_api/content.php';

function assert_true(bool $cond, string $msg): void
{
    if (!$cond) {
        fwrite(STDERR, "ASSERTION FAILED: $msg\n");
        exit(1);
    }
}

$cfg = sc_site_config();
assert_true(is_array($cfg) && isset($cfg['theme']['primary']), 'sc_site_config() loads siteConfig.json');
assert_true(($cfg['registrationControls']['generalRegistrationOpen'] ?? null) === true, 'generalRegistrationOpen defaults true');

$events = sc_events();
assert_true(count($events) >= 20, 'sc_events() loads events.json');

$closedEvent = sc_find_event('Drone Aero Rush');
assert_true($closedEvent !== null, 'Drone Aero Rush exists');
assert_true(sc_is_event_registration_open($closedEvent) === false, 'Closed event fails sc_is_event_registration_open');
assert_true(sc_event_fee($closedEvent) === null, 'Closed event fee returns null');

$openEvent = sc_find_event('infraX – The Smart Civil Innovation Challenge');
assert_true($openEvent !== null, 'infraX exists');
assert_true(sc_is_event_registration_open($openEvent) === true, 'Open event passes sc_is_event_registration_open');
assert_true(sc_event_fee($openEvent) === 2000.0, 'Open event fee returns 2000.0');

assert_true(in_array('siteConfig', CONTENT_NAMES, true), 'CONTENT_NAMES includes siteConfig');
content_validate('siteConfig', $cfg);

$queriesAdminSrc = file_get_contents(__DIR__ . '/../stepcone_backend/sc_queries_admin.php');
assert_true($queriesAdminSrc !== false && strpos($queriesAdminSrc, 'DELETE FROM queries') === false, 'sc_queries_admin preserves resolved queries');

echo "All PHP backend assertions passed.\n";
