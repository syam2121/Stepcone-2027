<?php
// Shared backend helpers for private per-event WhatsApp invite links and event attendance tracking.
require_once dirname(__DIR__) . '/config/database.php';
require_once __DIR__ . '/passwords.php';
require_once __DIR__ . '/coordinators.php';

// ---- Private Event WhatsApp Invite Links --------------------------------

function sc_wa_file(): string
{
    return dirname(__DIR__) . '/admin_api/content/whatsapp_links.json';
}

/** WhatsApp group links shipped with the site (config/whatsapp_links.json, not reachable from a browser). */
function sc_wa_defaults(): array
{
    $f = dirname(__DIR__) . '/config/whatsapp_links.json';
    if (!is_file($f)) return [];
    $data = json_decode((string) file_get_contents($f), true);
    return is_array($data) ? $data : [];
}

/** Every event's WhatsApp link: the shipped list, with anything set in the admin panel taking priority. */
function sc_wa_load_all(): array
{
    $saved = [];
    $f = sc_wa_file();
    if (is_file($f)) {
        $data = json_decode((string) file_get_contents($f), true);
        if (is_array($data)) $saved = $data;
    }
    $all = sc_wa_defaults();
    foreach ($saved as $k => $v) {
        if (trim((string) $v) !== '') $all[$k] = $v;
    }
    return $all;
}

function sc_wa_get(string $eventName): string
{
    $key = trim($eventName);
    if ($key === '') return '';
    $all = sc_wa_load_all();
    $url = trim((string) ($all[$key] ?? ''));
    if ($url !== '' && preg_match('#^https://#i', $url)) {
        return $url;
    }
    // Optional fallback: whatsappLink inside events JSON override
    foreach ([
        dirname(__DIR__) . '/admin_api/content/events.json',
        dirname(__DIR__, 2) . '/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/out/Assets/events.json',
        dirname(__DIR__, 2) . '/frontend/public/Assets/events.json',
    ] as $evFile) {
        if (!is_file($evFile)) continue;
        $doc = json_decode((string) file_get_contents($evFile), true);
        if (!is_array($doc)) continue;
        foreach (($doc['events'] ?? []) as $cat) {
            foreach (($cat['departments'] ?? []) as $dp) {
                foreach (($dp['events'] ?? []) as $ev) {
                    if (trim((string) ($ev['name'] ?? '')) === $key) {
                        $fb = trim((string) ($ev['whatsappLink'] ?? ''));
                        if ($fb !== '' && preg_match('#^https://#i', $fb)) return $fb;
                    }
                }
            }
        }
        break;
    }
    return '';
}

function sc_wa_valid_url(string $url): bool
{
    if ($url === '') return true;
    if (strlen($url) > 320 || !preg_match('#^https://#i', $url)) return false;
    return filter_var($url, FILTER_VALIDATE_URL) !== false;
}

function sc_wa_save_map(array $map): void
{
    $clean = [];
    foreach ($map as $k => $v) {
        $ev = trim((string) $k);
        $url = trim((string) $v);
        if ($ev === '') continue;
        if (!sc_wa_valid_url($url)) {
            throw new RuntimeException('Invalid WhatsApp URL for "' . $ev . '". Must start with https://');
        }
        if ($url !== '') {
            $clean[$ev] = $url;
        }
    }
    $f = sc_wa_file();
    $dir = dirname($f);
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $tmp = $f . '.tmp' . bin2hex(random_bytes(4));
    $json = $clean ? json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) : '{}';
    if ($json === false || @file_put_contents($tmp, $json, LOCK_EX) === false) {
        throw new RuntimeException('Could not write WhatsApp links.');
    }
    if (!@rename($tmp, $f)) {
        @unlink($tmp);
        throw new RuntimeException('Could not save WhatsApp links.');
    }
}

// ---- Event Attendance (paid registrations only) -------------------------

function sc_attendance_ensure_cols(PDO $db): void
{
    static $done = false;
    if ($done) return;
    $flag = dirname(__DIR__) . '/admin_api/state/schema_v27_att.flag';
    if (is_file($flag)) {
        $done = true;
        return;
    }
    $cols = array_column($db->query('SHOW COLUMNS FROM `events`')->fetchAll(PDO::FETCH_ASSOC), 'Field');
    if (!in_array('attended', $cols, true)) {
        $db->exec("ALTER TABLE `events` ADD COLUMN `attended` TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN `attended_at` DATETIME NULL, ADD COLUMN `attended_by` VARCHAR(60) NULL, ADD KEY `idx_sc_attended` (`attended`)");
    } else {
        if (!in_array('attended_at', $cols, true)) {
            $db->exec("ALTER TABLE `events` ADD COLUMN `attended_at` DATETIME NULL");
        }
        if (!in_array('attended_by', $cols, true)) {
            $db->exec("ALTER TABLE `events` ADD COLUMN `attended_by` VARCHAR(60) NULL");
        }
    }
    @file_put_contents($flag, 'ok', LOCK_EX);
    $done = true;
}

/**
 * Updates attendance for given events.id rows.
 * Enforces TransStatus = 'success' and, when $allowedEvents !== null, refuses rows outside $allowedEvents.
 */
function sc_attendance_set(PDO $db, array $rowIds, bool $present, string $actor, ?array $allowedEvents = null): int
{
    sc_attendance_ensure_cols($db);
    $ids = array_values(array_unique(array_filter(array_map('intval', $rowIds), fn($n) => $n > 0)));
    if (!$ids) return 0;

    $phs = implode(',', array_fill(0, count($ids), '?'));
    $st = $db->prepare("SELECT id, Eventname, TransStatus FROM `events` WHERE id IN ($phs)");
    $st->execute($ids);
    $found = $st->fetchAll(PDO::FETCH_ASSOC);
    if (!$found) return 0;

    $eligibleIds = [];
    foreach ($found as $row) {
        if (strtolower((string) ($row['TransStatus'] ?? '')) !== 'success') {
            throw new RuntimeException('Attendance can only be marked for confirmed (paid) registrations.');
        }
        if ($allowedEvents !== null && !in_array(trim((string) $row['Eventname']), $allowedEvents, true)) {
            throw new RuntimeException('FORBIDDEN_EVENT');
        }
        $eligibleIds[] = (int) $row['id'];
    }

    if (!$eligibleIds) return 0;
    $ephs = implode(',', array_fill(0, count($eligibleIds), '?'));
    if ($present) {
        $upd = $db->prepare("UPDATE `events` SET attended = 1, attended_at = NOW(), attended_by = ? WHERE id IN ($ephs) AND TransStatus = 'success'");
        $upd->execute(array_merge([$actor], $eligibleIds));
    } else {
        $upd = $db->prepare("UPDATE `events` SET attended = 0, attended_at = NULL, attended_by = ? WHERE id IN ($ephs) AND TransStatus = 'success'");
        $upd->execute(array_merge([$actor], $eligibleIds));
    }
    sc_pw_audit('ATTENDANCE_' . ($present ? 'PRESENT' : 'ABSENT') . ' by=' . $actor . ' count=' . $upd->rowCount());
    return $upd->rowCount();
}
