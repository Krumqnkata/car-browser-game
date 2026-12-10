// Задачи: винаги има три активни. Изпълнената дава пари и се сменя с нова.
const fmt = (n) => Math.floor(n).toLocaleString('bg-BG');

const POOL = [
  { type: 'near', targets: [5, 10, 20, 35], text: (n) => `Мини на косъм покрай ${n} коли. Майка ти да не гледа.`, reward: (n) => n * 45 },
  { type: 'dist', targets: [3, 6, 12, 25], text: (n) => `Изкарай ${n} км, без да те изтеглят с паяк`, reward: (n) => n * 90 },
  { type: 'speed', targets: [200, 240, 280, 320], text: (n) => `Вдигни ${n} км/ч. Щото може.`, reward: (n) => (n - 150) * 7 },
  { type: 'score', targets: [3000, 8000, 20000, 50000], text: (n) => `Събери ${fmt(n)} точки`, reward: (n) => Math.round(n / 11) },
  { type: 'radar', targets: [180, 220, 260], text: (n) => `Мини през радар с над ${n} км/ч. Снимка за профилната.`, reward: (n) => (n - 100) * 8 },
  { type: 'escape', targets: [1, 2, 4], text: (n) => `Избягай от КАТ ${n === 1 ? 'веднъж' : `${n} пъти`}`, reward: (n) => n * 650 },
  { type: 'copcrash', targets: [1, 3], text: (n) => `Вкарай ${n === 1 ? 'една патрулка' : `${n} патрулки`} в трафика`, reward: (n) => n * 550 },
  { type: 'potholes', targets: [3, 8], text: (n) => `Хвани ${n} дупки. Както и да е, ще стане.`, reward: (n) => n * 70 },
  { type: 'oncoming', targets: [1, 3], text: (n) => `Изкарай ${n} км в насрещното. „Аз имам предимство.“`, reward: (n) => n * 550 },
  { type: 'combo', targets: [4, 6, 8], text: (n) => `Направи ${n} минавания на косъм подред`, reward: (n) => n * 130 },
  { type: 'flash', targets: [5, 15], text: (n) => `Разкарай ${n} коли от лентата с дългите`, reward: (n) => n * 55 },
];

export function newMission(exclude = []) {
  const options = POOL.filter((p) => !exclude.includes(p.type));
  const p = options[(Math.random() * options.length) | 0];
  // по-лесните цели се падат по-често
  const i = Math.min(p.targets.length - 1, Math.floor(Math.pow(Math.random(), 1.6) * p.targets.length));
  const target = p.targets[i];
  return { type: p.type, target, reward: Math.round((p.reward(target) * 0.8) / 10) * 10, text: p.text(target), progress: 0 };
}

export function ensureMissions(profile) {
  profile.missions ||= [];
  while (profile.missions.length < 3) profile.missions.push(newMission(profile.missions.map((m) => m.type)));
}

// run: статистика на текущото каране. Връща изпълнените задачи.
export function checkMissions(profile, run) {
  const value = {
    near: run.near, dist: run.dist / 1000, speed: run.topKmh, score: run.score, radar: run.radarBest,
    escape: run.escaped, copcrash: run.copCrash, potholes: run.potholes, oncoming: run.oncomingDist / 1000,
    combo: run.bestCombo, flash: run.flashed,
  };
  const done = [];
  for (const m of profile.missions) {
    if (m.done) continue;
    m.progress = Math.max(m.progress || 0, value[m.type] || 0);
    if (m.progress >= m.target) {
      m.done = true;
      done.push(m);
    }
  }
  return done;
}

export function replaceDone(profile) {
  profile.missions = profile.missions.filter((m) => !m.done);
  ensureMissions(profile);
}
