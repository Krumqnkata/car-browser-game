// Прогресът на играча се пази в localStorage на браузъра.
const KEY = 'neon-highway-profile-v2';

const DEFAULT = {
  cash: 1500,
  owned: ['hatch'],
  car: 'hatch',
  paints: {},
  upgrades: {},
  map: 'tracia',
  mode: 'endless',
  best: {},
  totals: { dist: 0, runs: 0, near: 0 },
  settings: { quality: 'high', volume: 0.8, camera: 0, muted: false },
};

export function loadProfile() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {}
  const p = structuredClone(DEFAULT);
  Object.assign(p, saved);
  p.settings = { ...DEFAULT.settings, ...(saved.settings || {}) };
  p.totals = { ...DEFAULT.totals, ...(saved.totals || {}) };
  // рекорд от първата версия на играта
  try {
    const old = parseInt(localStorage.getItem('nh_best') || '0', 10);
    if (old && !p.best.endless) p.best.endless = old;
  } catch {}
  return p;
}

export function saveProfile(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}
