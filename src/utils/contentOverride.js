// Applies content saved from the admin editor (events, prices, about pages) on top of the data bundled in the build.
// If the server has no edits, is unreachable, or answers with anything unexpected, the bundled data is used unchanged.
//
// One request fetches everything (content_public.php?name=all) instead of one request per set. The server marks
// the answer as fresh for a minute, so reloading or moving around the site costs it nothing in between.
const ENDPOINT = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}stepcone_backend/content_public.php`;

const SOURCES = {
  events: { load: () => import('../../public/Assets/events.json'), valid: (v) => Array.isArray(v?.events) },
  aboutTeam: { load: () => import('../../public/Assets/aboutTeam.json'), valid: (v) => Array.isArray(v?.facultyConvenors) },
  aboutDev: { load: () => import('../../public/Assets/aboutDev.json'), valid: (v) => Array.isArray(v) },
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

async function fetchAndApply() {
  const res = await fetch(`${ENDPOINT}?name=all`);
  if (res.status !== 200) return; // 204 = nothing saved yet, 404 = old server without this feature
  const saved = await res.json();
  if (!saved || typeof saved !== 'object') return;
  await Promise.all(Object.keys(SOURCES).map(async (name) => {
    const { load, valid } = SOURCES[name];
    if (!valid(saved[name])) return;
    const mod = await load();
    replaceInPlace(mod.default, saved[name]);
  }));
}

export async function applyContentOverrides(timeoutMs = 2500) {
  await Promise.race([
    fetchAndApply().catch(() => {}),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ]);
}
