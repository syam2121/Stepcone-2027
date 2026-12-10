// Admin and treasurer sign-in.
// The token comes from the server (admin_api/index.php?action=login), is signed with a secret only the
// server knows and expires after 7 days. It is attached to every call to the admin/treasurer endpoints
// (stepcone_backend/sc_*.php), which refuse requests without it.
import axios from 'axios';
import { BASE, APP_BASE } from './paths.js';

const KEY = 'adminToken';
const LOGIN_URL = `${BASE}stepcone_backend/admin_api/index.php?action=login`;
const ADMIN_API = /stepcone_backend\/(sc_[A-Za-z0-9_]+\.php|admin_api\/index\.php)/;

function readPayload(token) {
  try {
    const part = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part));
  } catch {
    return null;
  }
}

/** The stored token, or null when there is none or it has expired. */
export function getAdminToken() {
  let token = null;
  try { token = localStorage.getItem(KEY); } catch { return null; }
  if (!token) return null;
  const payload = readPayload(token);
  if (!payload || !payload.exp || payload.exp * 1000 < Date.now()) {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    return null;
  }
  return token;
}

export const isAdmin = () => getAdminToken() !== null;

export async function adminLogin(username, password) {
  try {
    const res = await axios.post(LOGIN_URL, { email: username, password });
    if (res.data && res.data.ok && res.data.token) {
      localStorage.setItem(KEY, res.data.token);
      return;
    }
    throw new Error((res.data && res.data.error) || 'Sign-in failed');
  } catch (err) {
    const msg = err?.response?.data?.error || err?.message || 'Sign-in failed';
    throw new Error(msg);
  }
}

export function adminLogout() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

axios.interceptors.request.use((config) => {
  if (ADMIN_API.test(config.url || '')) {
    const token = getAdminToken();
    if (token) {
      if (config.headers && typeof config.headers.set === 'function') config.headers.set('X-Admin-Token', token);
      else config.headers = { ...(config.headers || {}), 'X-Admin-Token': token };
    }
  }
  return config;
});

axios.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err?.config?.url || '';
    if (err?.response?.status === 401 && ADMIN_API.test(url) && !url.includes('action=login')) {
      adminLogout();
      if (!window.location.pathname.endsWith('/admin')) window.location.href = APP_BASE + 'admin';
    }
    return Promise.reject(err);
  }
);
