<?php
// General pass prices: one place for the whole backend.
// The prices live in siteConfig.json -> "passPrices" (editable in Admin > Events, Fees & Gates), so they can change
// without touching code. What a student BOUGHT is never worked out from today's prices:
//   - has a pass   = TransStatus is '1' / 'success' and paid_amount > 0  (any amount, any package)
//   - with stay    = the accomodation column is '1'
//   - bulk package = TransId is the transaction of a row in bulk_registrations
if (defined('SC_PASS_PRICES_LOADED')) return;
define('SC_PASS_PRICES_LOADED', true);

const SC_PASS_DEFAULTS = ['passOnly' => 600, 'withStay' => 800, 'bulkPassOnly' => 450, 'bulkWithStay' => 600];
// earlier prices that may already be in the database: amount => with stay?
const SC_PASS_EARLIER = [500 => false, 700 => true, 375 => false, 525 => true, 600 => false, 800 => true, 450 => false, 510 => false, 680 => true];

function sc_pass_prices(): array
{
    static $p = null;
    if ($p !== null) return $p;
    $p = SC_PASS_DEFAULTS;
    foreach ([
        __DIR__ . '/../admin_api/content/siteConfig.json',
        __DIR__ . '/../../Assets/siteConfig.json',
        __DIR__ . '/../../frontend/out/Assets/siteConfig.json',
        __DIR__ . '/../../frontend/public/Assets/siteConfig.json',
    ] as $f) {
        if (!is_file($f)) continue;
        $cfg = json_decode((string) file_get_contents($f), true);
        if (!is_array($cfg)) continue;
        foreach (SC_PASS_DEFAULTS as $k => $_) {
            $v = (int) ($cfg['passPrices'][$k] ?? 0);
            if ($v > 0) $p[$k] = $v;
        }
        break;
    }
    return $p;
}

/** The amounts a student can choose on the General Registration page (standard packages only). */
function sc_pass_standard_amounts(): array
{
    $p = sc_pass_prices();
    return [$p['passOnly'], $p['withStay']];
}

/** Every amount an admin may record by hand: today's standard and bulk prices. */
function sc_pass_admin_amounts(): array
{
    $p = sc_pass_prices();
    return array_values(array_unique([$p['passOnly'], $p['withStay'], $p['bulkPassOnly'], $p['bulkWithStay']]));
}

/** Does this amount include the stay? Today's prices first, then earlier prices. */
function sc_pass_is_stay(int $amount): bool
{
    $p = sc_pass_prices();
    if (in_array($amount, [$p['withStay'], $p['bulkWithStay']], true)) return true;
    if (in_array($amount, [$p['passOnly'], $p['bulkPassOnly']], true)) return false;
    return SC_PASS_EARLIER[$amount] ?? false;
}

/** SQL piece: the student (table alias optional) has a confirmed general pass, whatever its price. */
function sc_pass_paid_sql(string $t = ''): string
{
    $a = $t !== '' ? "$t." : '';
    return "({$a}TransStatus IN ('1', 'success') AND CAST({$a}paid_amount AS DECIMAL(10,2)) > 0)";
}

/** SQL piece: the student came in through a bulk (college) registration. */
function sc_pass_bulk_sql(string $t = ''): string
{
    $a = $t !== '' ? "$t." : '';
    // COALESCE: an empty TransId must count as "not bulk" (NULL IN (...) is unknown, and NOT unknown drops the row)
    return "(COALESCE({$a}TransId, '') IN (SELECT txnid FROM bulk_registrations WHERE txnid IS NOT NULL AND txnid <> ''))";
}
