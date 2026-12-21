// General pass prices for the whole frontend. They come from siteConfig.json -> "passPrices"
// (editable in Admin > Events, Fees & Gates; saved changes reach the site through contentOverride.js).
import siteConfig from '../../public/Assets/siteConfig.json';

export const PASS_DEFAULTS = { passOnly: 600, withStay: 800, bulkPassOnly: 450, bulkWithStay: 600 };

export function passPrices() {
  const p = (siteConfig && siteConfig.passPrices) || {};
  const out = { ...PASS_DEFAULTS };
  Object.keys(PASS_DEFAULTS).forEach((k) => {
    const v = Number(p[k]);
    if (Number.isFinite(v) && v > 0) out[k] = v;
  });
  return out;
}

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// College bulk registration: group discount on the two passes (siteConfig.json -> bulkDiscounts).
// Mirrors backend/utils/bulk_reg.php, which works out the real price; this is only for showing it on the page.
export const BULK_DEFAULT_TIERS = [{ min: 20, percent: 25 }, { min: 10, percent: 15 }];
export const BULK_MAX = 300;

export function bulkTiers() {
  const raw = siteConfig && siteConfig.bulkDiscounts;
  const tiers = (Array.isArray(raw) ? raw : [])
    .map((t) => ({ min: Number(t.min), percent: Number(t.percent) }))
    .filter((t) => t.min >= 2 && t.percent > 0 && t.percent < 100);
  return (tiers.length ? tiers : BULK_DEFAULT_TIERS).sort((a, b) => b.min - a.min);
}

export function bulkQuote(count, stay) {
  const p = passPrices();
  const base = stay ? p.withStay : p.passOnly;
  const tiers = bulkTiers();
  const minimum = Math.min(...tiers.map((t) => t.min));
  const tier = tiers.find((t) => count >= t.min);
  const percent = tier ? tier.percent : 0;
  const perHead = Math.round((base * (100 - percent)) / 100);
  return { base, percent, perHead, total: perHead * count, minimum, ok: count >= minimum && count <= BULK_MAX, saved: (base - perHead) * count };
}
