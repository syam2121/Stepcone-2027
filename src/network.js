// Behaviour on poor internet: calls give up after a while instead of hanging for ever, and READ calls (GET) are tried
// again twice when the network blinks or the server answers 5xx. Anything that changes data (POST) is never repeated,
// so nobody is charged, registered or emailed twice.
import axios from 'axios';

const ADMIN_URL = /stepcone_backend\/(sc_|admin_api)/;

axios.defaults.timeout = 25000;

axios.interceptors.request.use((config) => {
  if (ADMIN_URL.test(config.url || '')) config.timeout = 90000;   // big admin lists on a slow database
  return config;
});

axios.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err && err.config;
    const method = String((cfg && cfg.method) || '').toLowerCase();
    const status = err && err.response && err.response.status;
    const retryable = !status || status >= 500;                  // no answer at all, or a server error
    if (!cfg || method !== 'get' || !retryable) return Promise.reject(err);
    cfg.__tries = (cfg.__tries || 0) + 1;
    if (cfg.__tries > 2) return Promise.reject(err);
    await new Promise((r) => setTimeout(r, cfg.__tries * 1200));
    return axios(cfg);
  }
);

/** True on a slow or data-saving connection (2G/3G or "Data Saver" switched on). */
export function isSlowConnection() {
  try {
    const c = navigator.connection;
    return !!c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || ''));
  } catch { return false; }
}
