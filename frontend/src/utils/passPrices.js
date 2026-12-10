// General pass prices for the whole frontend. They come from siteConfig.json -> "passPrices"
// (editable in Admin > Events, Fees & Gates; saved changes reach the site through contentOverride.js).
import siteConfig from '../../public/Assets/siteConfig.json';

export const PASS_DEFAULTS = { passOnly: 600, withStay: 800, bulkPassOnly: 375, bulkWithStay: 525 };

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
