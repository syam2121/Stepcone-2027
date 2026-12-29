<?php
declare(strict_types=1);

// Website content editor: events, prices, about pages.
// Edits are saved as "override" files in admin_api/content/. The public site reads them through
// ../content_public.php and falls back to the data bundled in the build when no override exists.

const CONTENT_DIR = __DIR__ . '/content';
const CONTENT_NAMES = ['events', 'aboutTeam', 'aboutDev', 'siteConfig'];
const CONTENT_MAX_BYTES = 3 * 1024 * 1024;

function content_path(string $name): string
{
    if (!in_array($name, CONTENT_NAMES, true)) fail('Unknown content name', 404);
    return CONTENT_DIR . '/' . $name . '.json';
}

function content_rev(string $file): string
{
    return is_file($file) ? sha1_file($file) : 'none';
}

/** Throws via fail() when the shape would break the website. */
function content_validate(string $name, $data): void
{
    if (!is_array($data)) fail('Content must be a JSON object or list');
    if ($name === 'events') {
        if (!isset($data['events']) || !is_array($data['events']) || !$data['events']) fail('"events" list is missing');
        $count = 0;
        foreach ($data['events'] as $cat) {
            if (!is_array($cat) || !is_string($cat['eventType'] ?? null) || !is_array($cat['departments'] ?? null)) fail('Every category needs eventType and departments');
            foreach ($cat['departments'] as $dept) {
                if (!is_array($dept) || !is_array($dept['events'] ?? null)) fail('Every department needs an events list');
                foreach ($dept['events'] as $ev) {
                    $count++;
                    if (!is_array($ev) || !is_string($ev['name'] ?? null) || trim($ev['name']) === '') fail('Every event needs a name');
                    if (array_key_exists('registrationFee', $ev)) {
                        $fee = $ev['registrationFee'];
                        // A number such as 200, a short word such as "closed" (the site uses that to shut an event),
                        // or empty / null: the fee is not decided yet ("To be announced", registration stays blocked).
                        $okFee = $fee === null || (is_int($fee) || is_float($fee)) ? ($fee === null || $fee >= 0)
                            : (is_string($fee) && (trim($fee) === '' || preg_match('/^\d+(\.\d{1,2})?$/', $fee) || preg_match('/^[A-Za-z ]{1,20}$/', $fee)));
                        if (!$okFee) fail('Invalid fee for "' . $ev['name'] . '": use a number such as 200, the word closed, or leave it empty');
                    }
                    if (isset($ev['posterColor']) && $ev['posterColor'] !== '') {
                        if (!is_string($ev['posterColor']) || !preg_match('/^#[0-9A-Fa-f]{3,8}$/', trim($ev['posterColor']))) {
                            fail('Invalid posterColor for "' . $ev['name'] . '": use hex like #2563eb');
                        }
                    }
                    if (array_key_exists('registrationOpen', $ev) && !is_bool($ev['registrationOpen'])) {
                        fail('registrationOpen must be true or false for "' . $ev['name'] . '"');
                    }
                    if (array_key_exists('registrationClosed', $ev) && !is_bool($ev['registrationClosed'])) {
                        fail('registrationClosed must be true or false for "' . $ev['name'] . '"');
                    }
                }
            }
        }
        if ($count === 0) fail('There must be at least one event');
    } elseif ($name === 'aboutTeam') {
        if (!is_array($data['facultyConvenors'] ?? null)) fail('"facultyConvenors" list is missing');
        foreach (['studentCouncil', 'facultyRepresentatives', 'studentRepresentatives', 'centralSpocs', 'culturalCoordinators', 'navxTeam'] as $repKey) {
            if (array_key_exists($repKey, $data) && !is_array($data[$repKey])) {
                fail('"' . $repKey . '" must be a list');
            }
        }
    } elseif ($name === 'aboutDev') {
        if ($data !== [] && array_keys($data) !== range(0, count($data) - 1)) fail('Developers must be a list');
    } elseif ($name === 'siteConfig') {
        if (array_key_exists('theme', $data)) {
            if (!is_array($data['theme'])) fail('"theme" must be an object');
            foreach ($data['theme'] as $k => $v) {
                if (!is_string($v) || ($v !== '' && !preg_match('/^#[0-9A-Fa-f]{3,8}$/', trim($v)))) {
                    fail('Invalid color for theme.' . $k . ': use hex like #2563eb');
                }
            }
        }
        if (array_key_exists('registrations', $data)) {
            $reg = $data['registrations'];
            if (!is_array($reg)) fail('"registrations" must be an object');
            foreach (['generalOpen', 'centralOpen'] as $bk) {
                if (array_key_exists($bk, $reg) && !is_bool($reg[$bk])) {
                    fail('registrations.' . $bk . ' must be true or false');
                }
            }
            if (array_key_exists('departmentsOpen', $reg)) {
                if (!is_array($reg['departmentsOpen'])) fail('"registrations.departmentsOpen" must be an object');
                foreach ($reg['departmentsOpen'] as $dept => $open) {
                    if (!is_bool($open)) fail('registrations.departmentsOpen.' . $dept . ' must be true or false');
                }
            }
        }
        if (array_key_exists('bulkDiscounts', $data)) {
            if (!is_array($data['bulkDiscounts'])) fail('"bulkDiscounts" must be a list');
            foreach ($data['bulkDiscounts'] as $t) {
                if (!is_array($t) || (int) ($t['min'] ?? 0) < 2 || (float) ($t['percent'] ?? 0) <= 0 || (float) ($t['percent'] ?? 0) >= 100) fail('Each bulk discount needs "min" (2 or more students) and "percent" (1-99)');
            }
        }
        if (array_key_exists('studentBodies', $data)) {
            $sb = $data['studentBodies'];
            if (!is_array($sb) || ($sb !== [] && array_keys($sb) !== range(0, count($sb) - 1))) fail('"studentBodies" must be a list');
            if (count($sb) > 60) fail('At most 60 student body logos');
            foreach ($sb as $i => $b) {
                $n = $i + 1;
                if (!is_array($b)) fail("Student body $n is not valid");
                $logo = trim((string) ($b['logo'] ?? ''));
                $link = trim((string) ($b['link'] ?? ''));
                if (!preg_match('#^(Assets/|/stepcone/)[A-Za-z0-9_./ -]+\.webp$#', $logo) || strpos($logo, '..') !== false) fail("Student body $n: the logo must be a WebP picture uploaded from this panel");
                if ($link !== '' && !preg_match('#^https?://\S+$#i', $link)) fail("Student body $n: the link must start with https:// (or leave it empty)");
                if (mb_strlen((string) ($b['name'] ?? '')) > 80) fail("Student body $n: the name is too long");
            }
        }
        if (array_key_exists('crewButtons', $data)) {
            if (!is_array($data['crewButtons'])) fail('"crewButtons" must be an object');
            foreach ($data['crewButtons'] as $bk => $bv) {
                if (!in_array($bk, ['linkedin', 'instagram', 'website', 'mail'], true) || !is_bool($bv)) fail('crewButtons.' . $bk . ' must be true or false');
            }
        }
        if (array_key_exists('socialLinks', $data)) {
            $sl = $data['socialLinks'];
            if (!is_array($sl)) fail('"socialLinks" must be an object');
            $allowedSocial = ['instagram', 'x', 'linkedin', 'facebook'];
            foreach ($sl as $sk => $sv) {
                if (!in_array($sk, $allowedSocial, true)) fail('Unknown social link key: ' . $sk);
                if (!is_string($sv)) fail('socialLinks.' . $sk . ' must be a URL string');
                $u = trim($sv);
                if ($u !== '' && (!preg_match('#^https?://\S+$#i', $u) || strlen($u) > 400)) {
                    fail('socialLinks.' . $sk . ': link must start with https:// (or leave it empty to hide)');
                }
            }
        }
        if (array_key_exists('navxLink', $data)) {
            $nx = $data['navxLink'];
            if (!is_array($nx)) fail('"navxLink" must be an object');
            if (array_key_exists('enabled', $nx) && !is_bool($nx['enabled'])) fail('navxLink.enabled must be true or false');
            if (array_key_exists('label', $nx) && (!is_string($nx['label']) || mb_strlen(trim($nx['label'])) > 40)) {
                fail('navxLink.label must be at most 40 characters');
            }
            if (array_key_exists('url', $nx)) {
                if (!is_string($nx['url'])) fail('navxLink.url must be a URL string');
                $u = trim($nx['url']);
                if ($u !== '' && (!preg_match('#^https?://\S+$#i', $u) || strlen($u) > 400)) {
                    fail('navxLink.url: link must start with https:// (or leave it empty)');
                }
            }
        }
        if (array_key_exists('registrationPopup', $data)) {
            $pop = $data['registrationPopup'];
            if (!is_array($pop)) fail('"registrationPopup" must be an object');
            foreach (['enabled', 'showGeneral'] as $bk) {
                if (array_key_exists($bk, $pop) && !is_bool($pop[$bk])) {
                    fail('registrationPopup.' . $bk . ' must be true or false');
                }
            }
            if (array_key_exists('featuredEvents', $pop) && !is_array($pop['featuredEvents'])) {
                fail('"registrationPopup.featuredEvents" must be a list');
            }
        }
        if (array_key_exists('announcements', $data)) {
            $ann = $data['announcements'];
            if (!is_array($ann)) fail('"announcements" must be an object');
            if (array_key_exists('enabled', $ann) && !is_bool($ann['enabled'])) {
                fail('announcements.enabled must be true or false');
            }
            if (array_key_exists('style', $ann) && !in_array($ann['style'], ['ticker', 'perspective'], true)) {
                fail('announcements.style must be "ticker" or "perspective"');
            }
            if (array_key_exists('speed', $ann)) {
                $sp = $ann['speed'];
                if (!is_numeric($sp) || $sp < 10 || $sp > 80) {
                    fail('announcements.speed must be between 10 and 80 seconds');
                }
            }
            if (array_key_exists('items', $ann)) {
                if (!is_array($ann['items']) || count($ann['items']) > 20) {
                    fail('announcements.items must be a list of at most 20 items');
                }
                foreach ($ann['items'] as $idx => $it) {
                    if (!is_array($it)) fail('announcements.items[' . $idx . '] must be an object');
                    $txt = trim((string) ($it['text'] ?? ''));
                    if (mb_strlen($txt) > 260) fail('Announcement #' . ($idx + 1) . ' text must be at most 260 characters');
                    $badge = trim((string) ($it['badge'] ?? ''));
                    if (mb_strlen($badge) > 16) fail('Announcement #' . ($idx + 1) . ' badge must be at most 16 characters');
                    if (array_key_exists('active', $it) && !is_bool($it['active'])) {
                        fail('Announcement #' . ($idx + 1) . ' active flag must be true or false');
                    }
                    $u = trim((string) ($it['url'] ?? ''));
                    if ($u !== '') {
                        $okRel = str_starts_with($u, '/') && !str_starts_with($u, '//');
                        $okHttp = (bool) preg_match('#^https?://\S+$#i', $u);
                        if ((!$okRel && !$okHttp) || strlen($u) > 400) {
                            fail('Announcement #' . ($idx + 1) . ' link must start with / or https:// (or leave empty)');
                        }
                    }
                }
            }
        }
    }
}

function content_backup(string $name): void
{
    $f = content_path($name);
    if (!is_file($f)) return;
    $dir = CONTENT_DIR . '/history';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    @copy($f, $dir . '/' . $name . '-' . date('Ymd-His') . '.json');
    $old = glob($dir . '/' . $name . '-*.json') ?: [];
    rsort($old);
    foreach (array_slice($old, 40) as $x) @unlink($x);
}

function content_write(string $name, string $json): void
{
    if (!is_dir(CONTENT_DIR)) @mkdir(CONTENT_DIR, 0750, true);
    $f = content_path($name);
    $tmp = $f . '.tmp' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) fail('Could not write content (check folder permissions)', 500);
    if (!@rename($tmp, $f)) {
        @unlink($tmp);
        fail('Could not save content', 500);
    }
}

function handle_content_actions(string $action, string $method): bool
{
    switch ($action) {
        case 'content_get': {
            $f = content_path((string) ($_GET['name'] ?? ''));
            $data = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
            out(['ok' => true, 'data' => $data, 'rev' => content_rev($f), 'custom' => $data !== null]);
        }
        case 'content_save': {
            if ($method !== 'POST') fail('POST required', 405);
            $b = body();
            $name = (string) ($b['name'] ?? '');
            $f = content_path($name);
            $data = $b['data'] ?? null;
            content_validate($name, $data);
            if (isset($b['rev']) && $b['rev'] !== content_rev($f)) {
                fail('Someone else saved changes to this content. Reload to see the latest, then apply your edit again.', 409);
            }
            $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_PARTIAL_OUTPUT_ON_ERROR);
            if ($json === false || strlen($json) > CONTENT_MAX_BYTES) fail('Content is too large or invalid');
            content_backup($name);
            content_write($name, $json);
            audit('CONTENT_SAVE ' . $name . ' bytes=' . strlen($json));
            out(['ok' => true, 'rev' => content_rev($f)]);
        }
        case 'content_reset': { // go back to the data bundled in the website build
            if ($method !== 'POST') fail('POST required', 405);
            $name = (string) (body()['name'] ?? '');
            $f = content_path($name);
            content_backup($name);
            @unlink($f);
            audit('CONTENT_RESET ' . $name);
            out(['ok' => true, 'rev' => 'none']);
        }
        case 'content_history': {
            $name = (string) ($_GET['name'] ?? '');
            content_path($name);
            $files = glob(CONTENT_DIR . '/history/' . $name . '-*.json') ?: [];
            rsort($files);
            out(['ok' => true, 'versions' => array_map('basename', array_slice($files, 0, 40))]);
        }
        case 'content_restore': {
            if ($method !== 'POST') fail('POST required', 405);
            $b = body();
            $name = (string) ($b['name'] ?? '');
            $file = basename((string) ($b['file'] ?? ''));
            content_path($name);
            if (!preg_match('/^' . preg_quote($name, '/') . '-\d{8}-\d{6}\.json$/', $file)) fail('Bad version');
            $src = CONTENT_DIR . '/history/' . $file;
            if (!is_file($src)) fail('Version not found', 404);
            $data = json_decode((string) file_get_contents($src), true);
            content_validate($name, $data);
            content_backup($name);
            content_write($name, (string) file_get_contents($src));
            audit('CONTENT_RESTORE ' . $file);
            out(['ok' => true, 'rev' => content_rev(content_path($name))]);
        }
    }
    return false;
}
