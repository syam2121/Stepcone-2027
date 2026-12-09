// Applies content saved from the admin editor (events, prices, about pages, siteConfig) on top of bundled data.
const ENDPOINT = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}stepcone_backend/content_public.php`;

const SOURCES = {
  events: { load: () => import('../public/Assets/events.json'), valid: (v) => Array.isArray(v?.events) },
  aboutTeam: { load: () => import('../public/Assets/aboutTeam.json'), valid: (v) => Array.isArray(v?.facultyConvenors) },
  aboutDev: { load: () => import('../public/Assets/aboutDev.json'), valid: (v) => Array.isArray(v) },
  siteConfig: { load: () => import('../public/Assets/siteConfig.json'), valid: (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v)) },
};

function replaceInPlace(target, next) {
  if (Array.isArray(target) && Array.isArray(next)) {
    target.length = 0;
    target.push(...next);
  } else if (target && next && typeof target === 'object' && typeof next === 'object' && !Array.isArray(next)) {
    Object.keys(target).forEach((k) => delete target[k]);
    Object.assign(target, next);
  }
}

function applyThemeTokens(theme) {
  if (!theme || typeof theme !== 'object' || typeof document === 'undefined') return;
  const root = document.documentElement.style;
  if (typeof theme.primary === 'string' && /^#[0-9a-f]{3,8}$/i.test(theme.primary.trim())) {
    root.setProperty('--primary', theme.primary.trim());
    root.setProperty('--m-accent', theme.primary.trim());
  }
  if (typeof theme.secondary === 'string' && /^#[0-9a-f]{3,8}$/i.test(theme.secondary.trim())) {
    root.setProperty('--secondary', theme.secondary.trim());
    root.setProperty('--m-green', theme.secondary.trim());
  }
  if (typeof theme.accent === 'string' && /^#[0-9a-f]{3,8}$/i.test(theme.accent.trim())) {
    root.setProperty('--accent', theme.accent.trim());
    root.setProperty('--m-gold', theme.accent.trim());
  }
}

async function fetchAndApply() {
  const res = await fetch(`${ENDPOINT}?name=all`);
  if (res.status !== 200) return;
  const saved = await res.json();
  if (!saved || typeof saved !== 'object') return;
  await Promise.all(Object.keys(SOURCES).map(async (name) => {
    const { load, valid } = SOURCES[name];
    if (!valid(saved[name])) return;
    const mod = await load();
    replaceInPlace(mod.default, saved[name]);
    if (name === 'siteConfig' && saved[name]?.theme) {
      applyThemeTokens(saved[name].theme);
    }
  }));
}

export async function applyContentOverrides(timeoutMs = 2500) {
  await Promise.race([
    fetchAndApply().catch(() => {}),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ]);
}
