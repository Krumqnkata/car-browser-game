import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World, ROAD_HALF } from './world.js';
import { createPlayerCar, spinWheels, setBrake, PAINTS } from './car.js';
import { Traffic, Pickups } from './traffic.js';
import { Sparks, SpeedLines } from './effects.js';
import { GameAudio } from './audio.js';
import { UI } from './ui.js';

/* ---------- Настройки ---------- */
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? d : v;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

let glowOn = store.get('nh_glow', '1') === '1';
let paintIdx = Math.min(PAINTS.length - 1, Math.max(0, parseInt(store.get('nh_paint', '0'), 10) || 0));
let best = parseInt(store.get('nh_best', '0'), 10) || 0;

const input = { left: false, right: false, gas: false, brake: false, nitro: false };

/* ---------- Рендериране ---------- */
const canvas = document.getElementById('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.getElementById('loadingText').textContent = 'Браузърът ти не поддържа WebGL :(';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07030f);
scene.fog = new THREE.FogExp2(0x1d0b30, 0.0062);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1400);
camera.position.set(6, 2.5, 6);

// Карта на отраженията: неонови светлини за лъскавата боя
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x140a28);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (color, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    env.add(m);
  };
  add(new THREE.Color(3, 0.4, 1.6), -6, 3, 0, 0.5, 2, 12);
  add(new THREE.Color(0.4, 2.4, 3), 6, 3, 0, 0.5, 2, 12);
  add(new THREE.Color(2.5, 1.8, 1.2), 0, 8, 0, 6, 0.3, 1);
  add(new THREE.Color(0.6, 0.3, 1.2), 0, 6, -8, 14, 4, 0.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
  scene.environmentIntensity = 0.8;
}

scene.add(new THREE.HemisphereLight(0x8a78ff, 0x1a0b24, 0.7));
const moon = new THREE.DirectionalLight(0xb0bcff, 0.7);
moon.position.set(-20, 40, 10);
scene.add(moon);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.8, 0.5, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- Свят и обекти ---------- */
const world = new World(scene, renderer);
const player = createPlayerCar(paintIdx);
scene.add(player.group);
const traffic = new Traffic(scene);
const pickups = new Pickups(scene);
const sparks = new Sparks(scene);
const speedLines = new SpeedLines(scene);
const audio = new GameAudio();

const P = { x: 1.75, vx: 0, speed: 26, nitro: 0.5, nitroOn: false, nitroFX: 0, spin: 0, spinV: 0, pitch: 0, roll: 0, halfW: 0.9, halfL: 2.2, scrape: 0, braking: false };
const st = { score: 0, dist: 0, near: 0, coins: 0, topKmh: 0, combo: 0, comboT: 0, mult: 1 };

let state = 'menu';
let time = 0;
let stateT = 0;
let shake = 0;
let countN = 0;
const camPos = camera.position.clone();
const camLook = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpL = new THREE.Vector3();

/* ---------- Интерфейс ---------- */
const ui = new UI(input, {
  paint: paintIdx,
  onPaint(i) {
    paintIdx = i;
    store.set('nh_paint', String(i));
    player.setPaint(i);
    audio.init();
    audio.click();
  },
  onPlay: () => startGame(),
  onRestart: () => startGame(),
  onResume: () => resume(),
  onMenu: () => toMenu(),
  onPause: () => (state === 'paused' ? resume() : pause()),
  onSound: () => {
    audio.init();
    ui.setSound(audio.toggleMute());
  },
  onGlow: () => toggleGlow(),
});
ui.setBest(best);
ui.setSound(!audio.muted);
ui.setGlow(glowOn);

function toggleGlow() {
  glowOn = !glowOn;
  store.set('nh_glow', glowOn ? '1' : '0');
  ui.setGlow(glowOn);
}

/* ---------- Състояния ---------- */
function resetRun() {
  traffic.reset();
  pickups.reset();
  sparks.clear();
  Object.assign(P, { vx: 0, nitro: 0.5, nitroOn: false, spin: 0, spinV: 0, scrape: 0 });
  Object.assign(st, { score: 0, dist: 0, near: 0, coins: 0, topKmh: 0, combo: 0, comboT: 0, mult: 1 });
}

function startGame() {
  audio.init();
  audio.resume();
  resetRun();
  if (state === 'over' || state === 'paused' || state === 'crashing') {
    P.x = 1.75;
    P.speed = 26;
  }
  state = 'countdown';
  stateT = 0;
  countN = 3;
  ui.countdown('3');
  audio.beep(false);
  ui.screen('hud');
}

let pausedFrom = 'playing';
function pause() {
  if (state !== 'playing' && state !== 'countdown') return;
  pausedFrom = state;
  state = 'paused';
  for (const k in input) input[k] = false;
  audio.suspend();
  ui.screen('pause');
}

function resume() {
  if (state !== 'paused') return;
  state = pausedFrom;
  audio.resume();
  ui.screen('hud');
}

function toMenu() {
  resetRun();
  audio.resume();
  state = 'menu';
  ui.screen('menu');
}

function crash(v) {
  state = 'crashing';
  stateT = 0;
  audio.crash();
  ui.flash();
  shake = 1.3;
  const side = Math.sign(P.x - v.x) || 1;
  P.spinV = side * (3.5 + Math.random() * 3);
  P.vx = side * 7;
  P.nitroOn = false;
  v.wrecked = true;
  v.spinV = -side * (1.5 + Math.random() * 2);
  sparks.emit(tmpV.set((P.x + v.x) / 2, 0.7, v.z * 0.5), 160, { color: [4, 1.8, 0.5], speed: 11, up: 5, life: 1 });
  sparks.emit(tmpV, 40, { color: [1, 2.5, 4], speed: 6, up: 3, life: 0.7 });
}

function gameOver() {
  state = 'over';
  stateT = 0;
  st.score = Math.floor(st.score);
  const record = st.score > best;
  if (record) {
    best = st.score;
    store.set('nh_best', String(best));
    ui.setBest(best);
  }
  ui.gameOver(st, best, record);
}

/* ---------- Управление ---------- */
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  Space: 'nitro', ShiftLeft: 'nitro', ShiftRight: 'nitro',
};
window.addEventListener('keydown', (e) => {
  const k = KEYS[e.code];
  if (k) {
    input[k] = true;
    e.preventDefault();
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'Enter':
      if (state === 'menu' || state === 'over') startGame();
      else if (state === 'paused') resume();
      break;
    case 'KeyP':
    case 'Escape':
      if (state === 'paused') resume();
      else pause();
      break;
    case 'KeyR':
      if (state === 'paused' || state === 'over') startGame();
      break;
    case 'KeyM':
      audio.init();
      ui.setSound(audio.toggleMute());
      break;
    case 'KeyG':
      toggleGlow();
      break;
  }
});
window.addEventListener('keyup', (e) => {
  const k = KEYS[e.code];
  if (k) input[k] = false;
});
window.addEventListener('blur', () => {
  for (const k in input) input[k] = false;
  pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

/* ---------- Физика на играча ---------- */
const GEARS = [0, 60, 100, 145, 190, 240, 360];
function gearInfo(kmh) {
  let g = 1;
  while (g < GEARS.length - 1 && kmh >= GEARS[g]) g++;
  const lo = GEARS[g - 1];
  const hi = GEARS[g];
  return { gear: g, rpm: 0.22 + 0.78 * Math.min(1, (kmh - lo) / (hi - lo)) };
}

const maxSpeed = () => 58 + Math.min(16, st.dist / 600);

function updatePlayer(dt) {
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const sf = Math.min(1, P.speed / 60);
  const latMax = 7 + 6.5 * sf;
  P.vx += (steer * latMax - P.vx) * Math.min(1, dt * (steer ? 7 : 9));
  P.x += P.vx * dt;

  const lim = ROAD_HALF - 0.22 - P.halfW;
  P.scrape = 0;
  if (Math.abs(P.x) > lim) {
    const s = Math.sign(P.x);
    P.x = s * lim;
    if (P.vx * s > 0) P.vx *= -0.2;
    P.scrape = Math.min(1, P.speed / 40);
    P.speed *= 1 - 0.9 * dt;
    shake = Math.max(shake, 0.18);
    if (Math.random() < 0.9) {
      sparks.emit(tmpV.set(s * (lim + P.halfW + 0.05), 0.35, -0.8 + Math.random() * 2.2), 3, { color: [4, 2, 0.6], speed: 4, up: 2.5, dir: [-s * 2, 0, P.speed * 0.15], life: 0.45 });
    }
  }

  const wantN = input.nitro && P.nitro > 0.02;
  if (wantN && !P.nitroOn) audio.nitroStart();
  P.nitroOn = wantN;
  if (P.nitroOn) P.nitro = Math.max(0, P.nitro - dt * 0.3);
  else P.nitro = Math.min(1, P.nitro + dt * 0.012);

  const vmax = maxSpeed();
  let target = input.gas ? vmax : vmax * 0.72;
  if (P.nitroOn) target = vmax + 26;
  P.braking = input.brake;
  if (input.brake) P.speed -= 34 * dt;
  else if (P.speed < target) {
    const acc = P.nitroOn ? 20 : 4 + 12 * Math.pow(1 - P.speed / target, 0.7);
    P.speed = Math.min(target, P.speed + acc * dt);
  } else P.speed = Math.max(target, P.speed - 7 * dt);
  P.speed = Math.max(14, P.speed);
}

function updateScore(dt, ev, pev) {
  const kmh = P.speed * 3.6;
  st.dist += P.speed * dt;
  st.topKmh = Math.max(st.topKmh, kmh);
  st.score += P.speed * dt * (P.speed / 40) * st.mult * 0.5;

  for (let i = 0; i < ev.nearMiss; i++) {
    st.combo++;
    st.near++;
    st.comboT = 1;
    st.mult = 1 + Math.min(st.combo, 8) * 0.5;
    const bonus = Math.round(100 * st.mult);
    st.score += bonus;
    P.nitro = Math.min(1, P.nitro + 0.18);
    ui.popup(st.combo > 1 ? `НА КОСЪМ x${st.combo}` : 'НА КОСЪМ!', `+${bonus}`, 'near');
    audio.nearMiss();
    sparks.emit(tmpV.set(P.x, 0.9, 1.5), 30, { color: [0.6, 2.4, 4], speed: 5, up: 1.5, dir: [0, 0, 6], life: 0.5 });
  }

  for (const p of pev) {
    if (p.kind === 'coin') {
      st.coins++;
      st.score += 50 * st.mult;
      audio.coin();
      sparks.emit(p.pos, 18, { color: [4, 2.6, 0.4], speed: 4, up: 2, life: 0.45 });
    } else {
      P.nitro = Math.min(1, P.nitro + 0.4);
      audio.pickupNitro();
      ui.popup('НИТРО +40%', '', 'nitro');
      sparks.emit(p.pos, 40, { color: [0.6, 2, 4.5], speed: 6, up: 2, life: 0.6 });
    }
  }

  if (st.combo > 0) {
    st.comboT -= dt / 3.5;
    if (st.comboT <= 0) {
      if (st.combo >= 3) ui.popup('Комбото изгасна', '', 'lost');
      st.combo = 0;
      st.comboT = 0;
      st.mult = 1;
    }
  }
}

/* ---------- Камера ---------- */
function chaseCamera(dt) {
  const sf = Math.min(1.4, P.speed / 60);
  const portrait = camera.aspect < 1;
  tmpV.set(P.x * 0.6, 2.85 + sf * 0.25 + (portrait ? 1.6 : 0), 6.4 + sf * 1.3 + (portrait ? 4 : 0));
  tmpL.set(P.x * 0.8, 1.0, -12);
  const k = 1 - Math.exp(-dt * 5);
  camPos.lerp(tmpV, k);
  camLook.lerp(tmpL, k);
  const fov = 60 + sf * 10 + P.nitroFX * 9;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
}

function orbitCamera(dt, radius, speed, height) {
  const a = time * speed + 0.6;
  tmpV.set(P.x + Math.sin(a) * radius, height + Math.sin(time * 0.3) * 0.4, Math.cos(a) * radius);
  tmpL.set(P.x, 0.7, 0);
  const k = 1 - Math.exp(-dt * 2);
  camPos.lerp(tmpV, k);
  camLook.lerp(tmpL, k);
  camera.fov += (55 - camera.fov) * Math.min(1, dt * 2);
}

function applyCamera(dt) {
  shake = Math.max(0, shake - dt * 2.2);
  const s = shake * shake * 0.6;
  camera.position.set(camPos.x + (Math.random() - 0.5) * s, camPos.y + (Math.random() - 0.5) * s, camPos.z + (Math.random() - 0.5) * s * 0.5);
  if (P.speed > 50 && state === 'playing') camera.position.y += (Math.random() - 0.5) * 0.012 * (P.speed - 50) / 20;
  camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}

/* ---------- Визуално обновяване на колата ---------- */
function updateCarVisual(dt) {
  P.nitroFX += ((P.nitroOn ? 1 : 0) - P.nitroFX) * Math.min(1, dt * 5);
  player.group.position.set(P.x, 0, 0);
  player.group.rotation.y = -P.vx * 0.026 + P.spin;
  const rollT = P.vx * 0.011;
  P.roll += (rollT - P.roll) * Math.min(1, dt * 8);
  const pitchT = P.braking ? -0.022 : P.nitroOn ? 0.02 : input.gas ? 0.008 : 0;
  P.pitch += (pitchT - P.pitch) * Math.min(1, dt * 6);
  player.body.rotation.set(P.pitch, 0, P.roll);
  player.body.position.y = Math.sin(time * 30) * 0.004 * Math.min(1, P.speed / 40);
  spinWheels(player, P.speed * dt, -P.vx * 0.03);
  setBrake(player, P.braking && state === 'playing');
  player.glowMat.opacity = 0.75 + Math.sin(time * 4) * 0.1 + P.nitroFX * 0.3;
  for (const f of player.flames) {
    f.visible = P.nitroFX > 0.05;
    f.scale.set(1, 1, 0.6 + P.nitroFX * (0.8 + Math.random() * 0.6));
  }
  player.flameMat.opacity = 0.5 + P.nitroFX * 0.5;
}

/* ---------- Основен цикъл ---------- */
function tick(dt) {
  if (state === 'paused') return;
  time += dt;
  stateT += dt;
  let simDt = dt;
  const diff = Math.min(1, st.dist / 7000);

  switch (state) {
    case 'menu': {
      P.speed += (24 - P.speed) * Math.min(1, dt);
      P.x += (1.75 - P.x) * Math.min(1, dt * 2);
      P.vx = 0;
      P.nitroOn = false;
      P.braking = false;
      orbitCamera(dt, 8, 0.16, 2.0);
      break;
    }
    case 'countdown': {
      const n = 3 - Math.floor(stateT);
      if (n !== countN) {
        countN = n;
        if (n > 0) {
          ui.countdown(String(n));
          audio.beep(false);
        } else {
          ui.countdown('ДАВАЙ!');
          audio.beep(true);
          state = 'playing';
          stateT = 0;
        }
      }
      P.speed += (30 - P.speed) * Math.min(1, dt);
      P.x += (1.75 - P.x) * Math.min(1, dt * 2);
      P.braking = false;
      chaseCamera(dt);
      break;
    }
    case 'playing': {
      updatePlayer(dt);
      const ev = traffic.update(dt, P, diff, true);
      const pev = pickups.update(dt, P, true);
      updateScore(dt, ev, pev);
      if (ev.crash) crash(ev.crash);
      chaseCamera(dt);
      break;
    }
    case 'crashing': {
      simDt = stateT < 0.8 ? dt * 0.35 : dt;
      P.speed *= Math.exp(-1.8 * simDt);
      P.x += P.vx * simDt;
      P.vx *= Math.exp(-2.5 * simDt);
      const lim = ROAD_HALF - 0.3 - P.halfW;
      if (Math.abs(P.x) > lim) {
        P.x = Math.sign(P.x) * lim;
        P.vx *= -0.3;
      }
      P.spin += P.spinV * simDt;
      P.spinV *= Math.exp(-1.6 * simDt);
      P.nitroOn = false;
      P.braking = true;
      traffic.update(simDt, P, diff, false);
      pickups.update(simDt, P, false);
      chaseCamera(dt);
      if (stateT > 1.9) gameOver();
      break;
    }
    case 'over': {
      P.speed *= Math.exp(-1.2 * dt);
      traffic.update(dt, P, diff, false);
      orbitCamera(dt, 9, 0.12, 2.6);
      break;
    }
  }

  updateCarVisual(simDt);
  world.update(simDt, P.speed, camera);
  sparks.update(simDt, P.speed * simDt);
  speedLines.update(simDt, P.speed, state === 'playing' ? Math.max(P.nitroFX, Math.max(0, P.speed - 55) / 40) : 0, camera.position.x);
  applyCamera(dt);

  const kmh = P.speed * 3.6;
  const g = gearInfo(kmh);
  const driving = state === 'playing' || state === 'countdown' || state === 'crashing';
  audio.engine({
    rpm: g.rpm,
    load: P.braking ? 0 : input.gas || P.nitroOn ? 1 : 0.45,
    speed01: Math.min(1, P.speed / 80),
    nitro: P.nitroOn,
    scrape: P.scrape,
    on: driving,
  });

  if (driving) ui.update({ score: st.score, mult: st.mult, comboT: st.comboT, dist: st.dist, coins: st.coins, kmh, gear: g.gear, nitro: P.nitro, nitroOn: P.nitroOn });
}

function render() {
  if (glowOn) composer.render();
  else renderer.render(scene, camera);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  render();
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
window.addEventListener('resize', onResize);

/* ---------- Старт ---------- */
// Първо прекарваме няколко кадъра, за да се компилират шейдърите, после показваме менюто.
for (let i = 0; i < 3; i++) tick(1 / 60);
camera.position.copy(camPos);
renderer.compile(scene, camera);
render();
requestAnimationFrame((t) => {
  last = t;
  ui.screen('menu');
  frame(t);
});
window.__game = { P, st, traffic, get state() { return state; } };
