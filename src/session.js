// Small helpers that save the server from pointless calls.
//
// Signing in stores a "stepconeUser" note in this browser (Login.jsx). A visitor without that note has not
// signed in here, so there is no need to ask the server (PHP session + database) whether they are signed in
// on every single page. If the browser blocks storage we cannot tell, so we fall back to asking the server.
const USER_KEY = 'stepconeUser';
const VISIT_KEY = 'stepconeVisits';

export function mayBeSignedIn() {
  try {
    return localStorage.getItem(USER_KEY) !== null;
  } catch {
    return true;
  }
}

/** Forget the sign-in note (on sign-out, or when the server says the session has ended). */
export function clearSignedInNote() {
  try { localStorage.removeItem(USER_KEY); } catch { /* ignore */ }
}

/** The visit count already fetched in this browser session, or null. */
export function getSessionVisits() {
  try {
    const v = sessionStorage.getItem(VISIT_KEY);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}

export function setSessionVisits(count) {
  try { sessionStorage.setItem(VISIT_KEY, String(count)); } catch { /* ignore */ }
}
