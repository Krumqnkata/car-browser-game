// Прогресът на играча се пази в localStorage на браузъра (и в облака, ако има Firebase).
const KEY = 'neon-highway-profile-v2';

const NICKS = ['Джигит', 'Батката', 'Шефа', 'Пилота', 'Майстора', 'Тариката', 'Ферарито', 'Баце'];

const DEFAULT = {
  name: '',
  cash: 1500,
  owned: ['hatch'],
  car: 'hatch',
  paints: {},
  upgrades: {},
  tuning: {},
  map: 'tracia',
  mode: 'endless',
  weather: 'clear',
  best: {},
  top: {},
  missions: [],
  daily: { last: '', streak: 0 },
  totals: { dist: 0, runs: 0, near: 0, escaped: 0, copCrash: 0, potholes: 0, radarBest: 0, topKmh: 0, time: 0, flashed: 0 },
  settings: { quality: 'auto', qualityV: 2, volume: 0.8, radio: 0.7, camera: 0, muted: false },
};

export function loadProfile() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {}
  return mergeProfile(saved);
}

export function mergeProfile(saved) {
  const p = structuredClone(DEFAULT);
  Object.assign(p, saved);
  p.settings = { ...DEFAULT.settings, ...(saved.settings || {}) };
  p.totals = { ...DEFAULT.totals, ...(saved.totals || {}) };
  p.daily = { ...DEFAULT.daily, ...(saved.daily || {}) };
  // старото „Високо“ по подразбиране лагваше на много устройства: всички минават на „Авто“ веднъж
  if (saved.settings?.qualityV !== 2) Object.assign(p.settings, { quality: 'auto', qualityV: 2 });
  if (!p.name) p.name = `${NICKS[(Math.random() * NICKS.length) | 0]}${(Math.random() * 900 + 100) | 0}`;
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

export const today = () => new Date().toISOString().slice(0, 10);
