// Applies content saved from the Admin/SPOC editors (events, aboutTeam, aboutDev, siteConfig)
// on top of the data bundled in the build and keeps components reactive via useContentVersion().
import { useSyncExternalStore } from 'react';
import defaultSiteConfig from '../../public/Assets/siteConfig.json';

const BASE_PREFIX = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const ENDPOINT = `${BASE_PREFIX}stepcone_backend/content_public.php`;
const AVAILABILITY_ENDPOINT = `${BASE_PREFIX}stepcone_backend/event_availability.php`;
const CACHE_KEY = 'sc-content-cache-v1';
const FETCH_TS_KEY = 'sc-content-ts-v1';
const MIN_REFRESH_MS = 60000;

const SOURCES = {
  events: { load: () => import('../../public/Assets/events.json'), valid: (v) => Array.isArray(v?.events) },
  aboutTeam: { load: () => import('../../public/Assets/aboutTeam.json'), valid: (v) => Array.isArray(v?.facultyConvenors) },
  aboutDev: { load: () => import('../../public/Assets/aboutDev.json'), valid: (v) => Array.isArray(v) },
  siteConfig: { load: async () => ({ default: defaultSiteConfig }), valid: (v) => Boolean(v && typeof v === 'object') },
};

let version = 0;
let lastFetchedAt = 0;
let inflight = null;
let availabilityMap = {};
const listeners = new Set();

function emitChange() {
  version += 1;
  listeners.forEach((fn) => fn());
}

function replaceInPlace(target, next) {
  if (Array.isArray(target) && Array.isArray(next)) {
    target.length = 0;
    target.push(...next);
  } else if (target && next && typeof target === 'object' && typeof next === 'object' && !Array.isArray(next)) {
    Object.keys(target).forEach((k) => delete target[k]);
    Object.assign(target, next);
  }
}

function applySiteThemeVars(cfg) {
  try {
    const theme = cfg?.theme;
    if (!theme || typeof theme !== 'object') return;
    const root = document.documentElement;
    if (theme.primary) root.style.setProperty('--primary', theme.primary);
    if (theme.secondary) root.style.setProperty('--secondary', theme.secondary);
    if (theme.accent) root.style.setProperty('--accent', theme.accent);
    if (theme.centralBg) root.style.setProperty('--sc-central-bg', theme.centralBg);
    if (theme.centralAccent) root.style.setProperty('--sc-central-accent', theme.centralAccent);
  } catch { /* ignore */ }
}

export function hydrateCachedOverrides() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.siteConfig && typeof parsed.siteConfig === 'object') {
        replaceInPlace(defaultSiteConfig, parsed.siteConfig);
      }
      if (parsed?.availability && typeof parsed.availability === 'object') {
        availabilityMap = parsed.availability;
      }
    }
    const ts = Number(sessionStorage.getItem(FETCH_TS_KEY) || 0);
    if (Number.isFinite(ts) && ts > 0) lastFetchedAt = ts;
  } catch { /* ignore */ }
  applySiteThemeVars(defaultSiteConfig);
}

async function fetchAndApply() {
  lastFetchedAt = Date.now();
  const [res, avRes] = await Promise.allSettled([
    fetch(`${ENDPOINT}?name=all`, { cache: 'default' }),
    fetch(AVAILABILITY_ENDPOINT, { cache: 'default' }),
  ]);

  let updatedAny = false;
  if (res.status === 'fulfilled') {
    const r = res.value;
    if (r.status === 204) {
      applySiteThemeVars(defaultSiteConfig);
    } else if (r.status === 200) {
      const saved = await r.json();
      if (saved && typeof saved === 'object') {
        await Promise.all(Object.keys(SOURCES).map(async (name) => {
          const { load, valid } = SOURCES[name];
          if (!valid(saved[name])) return;
          const mod = await load();
          replaceInPlace(mod.default, saved[name]);
          updatedAny = true;
        }));
        applySiteThemeVars(defaultSiteConfig);
      }
    }
  }
  if (avRes.status === 'fulfilled' && avRes.value.status === 200) {
    const avJson = await avRes.value.json().catch(() => null);
    if (avJson?.status === 'success' && avJson.availability && typeof avJson.availability === 'object') {
      availabilityMap = avJson.availability;
      updatedAny = true;
    }
  }
  if (updatedAny) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({
        siteConfig: defaultSiteConfig,
        availability: availabilityMap,
      }));
      sessionStorage.setItem(FETCH_TS_KEY, String(Date.now()));
    } catch { /* quota ignored */ }
    emitChange();
  }
}

export function refreshContentOverrides(force = false) {
  if (inflight) return inflight;
  if (!force && lastFetchedAt > 0 && Date.now() - lastFetchedAt < MIN_REFRESH_MS) return Promise.resolve();
  inflight = fetchAndApply()
    .catch(() => {})
    .finally(() => { inflight = null; });
  return inflight;
}

export async function applyContentOverrides() {
  hydrateCachedOverrides();
  refreshContentOverrides(false);
}

export function getSiteConfig() {
  return defaultSiteConfig;
}

export function isPageHidden(pageKey) {
  const hp = defaultSiteConfig?.hiddenPages;
  return Boolean(hp && typeof hp === 'object' && hp[pageKey] === true);
}

export function getAvailabilityMap() {
  return availabilityMap;
}

export function useContentVersion() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => version,
    () => 0,
  );
}

// Sync cleanly when user returns from Admin/SPOC tab
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshContentOverrides(false);
    }
  });
}
