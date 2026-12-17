// Admin and treasurer sign-in (separate tokens & logins).
// Tokens come from the server (admin_api/index.php?action=login and ?action=treasurer_login),
// are signed with a server-only secret, and are attached cleanly based on the active portal route.
import axios from 'axios';
import { BASE, APP_BASE } from './paths.js';

const KEY = 'adminToken';
const TR_KEY = 'treasurerToken';
const LOGIN_URL = `${BASE}stepcone_backend/admin_api/index.php?action=login`;
const TR_LOGIN_URL = `${BASE}stepcone_backend/admin_api/index.php?action=treasurer_login`;
const ADMIN_API = /stepcone_backend\/(sc_[A-Za-z0-9_]+\.php|admin_api\/index\.php)/;

const isTreasurerRoute = () => typeof window !== 'undefined' && /\/treasurer(-dashboard)?(\/|$)/.test(window.location.pathname);

function readPayload(token) {
  try {
    const part = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part));
  } catch {
    return null;
  }
}

function validToken(storage, key, expectedSub = null) {
  let token = null;
  try { token = storage.getItem(key); } catch { return null; }
  if (!token) return null;
  const payload = readPayload(token);
  if (!payload || !payload.exp || payload.exp * 1000 < Date.now()) {
    try { storage.removeItem(key); } catch { /* ignore */ }
    return null;
  }
  if (expectedSub && payload.sub !== expectedSub) {
    try { storage.removeItem(key); } catch { /* ignore */ }
    return null;
  }
  return token;
}

/** The stored admin token, or null when missing/expired. */
export const getAdminToken = () => validToken(localStorage, KEY, 'admin');
export const isAdmin = () => getAdminToken() !== null;
export const isFullAdmin = () => isAdmin();

/** Separate treasurer session token (sessionStorage, never shared with Admin). */
export const getTreasurerToken = () => validToken(sessionStorage, TR_KEY, 'treasurer');
export const isTreasurerSignedIn = () => getTreasurerToken() !== null;

export async function adminLogin(username, password) {
  try {
    const res = await axios.post(LOGIN_URL, { email: username, password });
    if (res.data && res.data.ok && res.data.token) {
      localStorage.setItem(KEY, res.data.token);
      return { role: 'admin' };
    }
    throw new Error((res.data && res.data.error) || 'Sign-in failed');
  } catch (err) {
    const msg = err?.response?.data?.error || err?.message || 'Sign-in failed';
    throw new Error(msg);
  }
}

export async function treasurerLogin(username, password) {
  try {
    const res = await axios.post(TR_LOGIN_URL, { email: username, password });
    if (res.data && res.data.ok && res.data.token) {
      sessionStorage.setItem(TR_KEY, res.data.token);
      return { role: 'treasurer' };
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

export function treasurerLogout() {
  try { sessionStorage.removeItem(TR_KEY); } catch { /* ignore */ }
}

axios.interceptors.request.use((config) => {
  if (ADMIN_API.test(config.url || '')) {
    const token = isTreasurerRoute() ? getTreasurerToken() : getAdminToken();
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
    const status = err?.response?.status;
    if (ADMIN_API.test(url) && !url.includes('action=login') && !url.includes('action=treasurer_login')) {
      if (isTreasurerRoute()) {
        if (status === 401 || status === 403) {
          treasurerLogout();
          window.dispatchEvent(new CustomEvent('sc-treasurer-unauthorized', { detail: { status } }));
        }
      } else if (status === 401) {
        adminLogout();
        if (!window.location.pathname.endsWith('/admin')) window.location.href = APP_BASE + 'admin';
      }
    }
    return Promise.reject(err);
  }
);
