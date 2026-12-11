import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { World, SHOULDER } from './world.js';
import { createVehicle, createModelVehicle, loadCarModel, disposeVehicle, spinWheels, setBrake, setBlinkers, setNight } from './vehicles.js';
import { Traffic } from './traffic.js';
import { Sparks, SpeedLines, Smoke } from './effects.js';
import { GameAudio } from './audio.js';
import { Radio } from './radio.js';
import { UI, money } from './ui.js';
import { CARS, PAINTS, MAPS, carStats, upgradeCost, MAX_LEVEL, DRAG_POW } from './data.js';
import { loadProfile, saveProfile, mergeProfile, today } from './profile.js';
import { ensureMissions, checkMissions, replaceDone } from './missions.js';
import { online, initOnline, submitScore, topScores, saveCloud, loadCloud, signInGoogle, registerEmail, signInEmail, resetPassword, signOutUser, accountLabel, accountInfo } from './online.js';
import * as J from './jokes.js';

let profile = loadProfile();
ensureMissions(profile);
const input = { left: false, right: false, gas: false, brake: false, nitro: false };
const S = () => profile.settings;

/* ---------- Рендериране ---------- */
const canvas = document.getElementById('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.getElementById('loadingText').textContent = 'Браузърът не поддържа WebGL. Пробвай с Chrome, Edge или Firefox.';
  throw err;
}
renderer.toneMapping = THREE.AgXToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1500);
camera.position.set(6, 2.5, 6);

// Пост-обработка: MSAA, блясък около силните светлини, тониране и лека корекция като на камера
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.15, 0.4, 4);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 }, sat: { value: 1.12 }, contrast: { value: 1.07 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float sat; uniform float contrast; uniform float time;
    varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      vec3 c = col.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);
      c = (c - 0.5) * contrast + 0.5;
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * vignette * 1.6;
      c += (rnd(vUv * 1000.0 + time) - 0.5) * 0.012;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), col.a);
    }`,
});
composer.addPass(grade);

// Пресети за качество. „Авто“ държи средните настройки и сам мени резолюцията според FPS.
const QUALITY = {
  low: { pr: 1, shadow: false, soft: false, msaa: 0, post: false, grade: false, world: 'low' },
  medium: { pr: 1.25, shadow: true, soft: false, msaa: 2, post: true, grade: false, world: 'medium' },
  high: { pr: 1.75, shadow: true, soft: true, msaa: 4, post: true, grade: true, world: 'high' },
  auto: { pr: 1.5, shadow: true, soft: false, msaa: 2, post: true, grade: true, world: 'medium', dynamic: true },
};
const preset = () => QUALITY[S().quality] || QUALITY.auto;
let pixelRatio = 1;

function setPixelRatio(pr) {
  pixelRatio = pr;
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pr);
  composer.setSize(innerWidth, innerHeight);
}

function applyQuality() {
  const q = preset();
  renderer.shadowMap.enabled = q.shadow;
  renderer.shadowMap.type = q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    if (rt.samples !== q.msaa) {
      rt.samples = q.msaa;
      rt.dispose();
    }
  }
  grade.enabled = q.grade;
  // при „Авто“ започваме по-ниско и качваме, ако устройството се справя
  setPixelRatio(Math.min(devicePixelRatio, q.dynamic ? 1 : q.pr));
}
applyQuality();

// Смяна на качеството на живо: без зареждане на картата наново
function liveQuality() {
  applyQuality();
  world?.setQuality(preset().world);
  // сенките се включват/изключват в шейдърите, затова материалите се прекомпилират
  scene.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach((m) => (m.needsUpdate = true));
  });
}

const QUALITY_NAMES = { auto: 'Авто', low: 'Ниско', medium: 'Средно', high: 'Високо' };

// При първото пускане: кратък тест на видеокартата и избор на качество
function detectQuality() {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  const mobile = matchMedia('(pointer: coarse)').matches;
  let pick;
  let ms = null;
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) pick = 'low';
  else {
    // 12 кадъра на „Високо“: мерим колко време чака видеокартата
    S().quality = 'high';
    liveQuality();
    for (let i = 0; i < 3; i++) render();
    gl.finish();
    const t0 = performance.now();
    for (let i = 0; i < 12; i++) render();
    gl.finish();
    ms = (performance.now() - t0) / 12;
    pick = ms < (mobile ? 6 : 9) ? 'high' : ms < 22 ? 'auto' : 'low';
  }
  Object.assign(S(), { quality: pick, detected: true, gpu: gpu.slice(0, 80), benchMs: ms && Math.round(ms * 10) / 10 });
  liveQuality();
  save();
  return pick;
}

// Динамична резолюция: следи FPS всяка секунда и сваля/вдига резолюцията на рисуването.
const perf = { frames: 0, t: 0, good: 0 };
function dynamicResolution(dt) {
  const q = preset();
  if (!q.dynamic || document.hidden || state === 'paused' || state === 'loading') return;
  perf.frames++;
  perf.t += dt;
  if (perf.t < 1) return;
  const fps = perf.frames / perf.t;
  perf.frames = 0;
  perf.t = 0;
  const max = Math.min(devicePixelRatio, q.pr);
  // под 8 кадъра браузърът почти сигурно спира фонов прозорец: това не е слабо устройство
  if (fps < 8) return;
  if (fps < 48 && pixelRatio > 0.55) {
    perf.good = 0;
    setPixelRatio(Math.max(0.55, pixelRatio - (fps < 35 ? 0.2 : 0.1)));
  } else if (fps > 57) {
    if (++perf.good >= 3 && pixelRatio < max) {
      perf.good = 0;
      setPixelRatio(Math.min(max, pixelRatio + 0.1));
    }
  } else perf.good = 0;
}

/* ---------- Обекти ---------- */
const traffic = new Traffic(scene);
const sparks = new Sparks(scene);
const speedLines = new SpeedLines(scene);
const smoke = new Smoke(scene);
const audio = new GameAudio();
audio.muted = !!S().muted;
audio.vol = S().volume * 0.8;
const radio = new Radio();
radio.setVolume(S().radio);

let world = null;
let player = null;
let car = CARS.find((c) => c.id === profile.car) || CARS[0];
let stats = carStats(car, profile.upgrades[car.id]);
let headlight = null;

const P = { x: 1.75, vx: 0, speed: 18, nitro: 1, nitroOn: false, nitroFX: 0, spin: 0, spinV: 0, pitch: 0, roll: 0, halfW: 0.9, halfL: 2.2, scrape: 0, braking: false, bump: 0 };
const st = {};
let state = 'loading';
let pausedFrom = 'playing';
let stateT = 0;
let time = 0;
let shake = 0;
let countN = 0;
let camMode = S().camera;
let hornCd = 0;
let flashT = 0;
let hazardT = 0;
let lastNearT = -10;
let menuTab = 'play';
let previewing = null;
const camPos = new THREE.Vector3(6, 2.5, 6);
const camLook = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

let cloudTimer = 0;
const save = () => {
  saveProfile(profile);
  // в облака записваме най-много веднъж на 5 секунди
  if (online.ready) {
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => saveCloud(profile), 5000);
  }
};
const paintOf = (c) => PAINTS[profile.paints[c.id] ?? c.paint].hex;
// по-трудните карти (и дъждът) дават повече точки
const mapMultiplier = () => {
  const m = MAPS.find((x) => x.id === profile.map);
  return Math.round(((m?.mult || 1) + (!m?.fixedWeather && profile.weather === 'rain' ? 0.2 : 0)) * 100) / 100;
};
const isRural = () => profile.map === 'tracia' || profile.map === 'desert';
const trafficCfg = () => ({
  twoWay: profile.mode === 'twoway',
  density: (profile.mode === 'free' ? 0.45 : profile.mode === 'police' ? 0.9 : 1) * (profile.map === 'city' ? 1.2 : 1),
  city: profile.map === 'city',
  rural: isRural(),
});

/* ---------- Свят и кола ---------- */
async function buildWorld() {
  const prev = state;
  state = 'loading';
  ui?.loading();
  world?.dispose();
  const fixed = MAPS.find((m) => m.id === profile.map)?.fixedWeather;
  world = new World(scene, renderer, profile.map, { quality: preset().world, twoWay: profile.mode === 'twoway', rain: !fixed && profile.weather === 'rain' });
  setNight(world.night);
  // блясъкът се вижда само нощем; денем само хаби видеокартата
  bloom.enabled = world.night;
  bloom.strength = 0.5;
  bloom.threshold = 1.2;
  traffic.reset();
  traffic.configure(trafficCfg());
  updateHeadlight();
  try {
    await world.ready;
  } catch (err) {
    console.error('Небето не се зареди', err);
  }
  state = prev === 'loading' ? 'menu' : prev;
}

let playerToken = 0;
async function buildPlayer(c, color) {
  const token = ++playerToken;
  let v;
  if (c.model) {
    // истински 3D модел от assets/cars
    let prep;
    try {
      prep = await loadCarModel(c.model);
    } catch (err) {
      console.error('Моделът не се зареди:', c.model.file, err);
      prep = null;
    }
    if (token !== playerToken) return;
    if (prep) {
      c.paintable = prep.paintable;
      v = createModelVehicle(prep, c.model, prep.paintable ? color : null);
    } else v = createVehicle('sport', color);
    ui.refreshGarage();
  } else v = createVehicle(c.type, color, { tuning: profile.tuning[c.id], police: c.police });
  if (player) {
    scene.remove(player.group);
    disposeVehicle(player);
  }
  player = v;
  P.halfW = player.halfW * 0.94;
  P.halfL = player.halfL * 0.95;
  const spec = player.def.spec || { hn: 1 };
  headlight = new THREE.SpotLight(0xfff4e0, 0, 90, 0.5, 0.55, 1.4);
  headlight.position.set(0, spec.hn, -player.halfL + 0.3);
  const t = new THREE.Object3D();
  t.position.set(0, 0, -32);
  headlight.target = t;
  player.group.add(headlight, t);
  // пламъци от нитрото (електрическата кола няма)
  player.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.4, 3.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fg = new THREE.ConeGeometry(0.07, 0.7, 10).rotateX(Math.PI / 2).translate(0, 0, 0.35);
  player.flames = c.electric ? [] : (player.def.exhaust.length ? player.def.exhaust : [[0, 0.3, player.halfL]]).map(([x, y, z]) => {
    const f = new THREE.Mesh(fg, player.flameMat);
    f.position.set(x, y, z);
    player.body.add(f);
    return f;
  });
  scene.add(player.group);
  updateHeadlight();
}

function updateHeadlight() {
  if (headlight && world) headlight.intensity = (world.night || world.theme.lights || world.theme.rainy ? 70 : 0) + (flashT > 0 ? 160 : 0);
}

/* ---------- Действия от интерфейса ---------- */
const app = {
  get profile() {
    return profile;
  },
  input,
  get onlineEnabled() {
    return online.ready;
  },
  onlineStatus: () => ({ enabled: online.enabled, ready: online.ready, account: accountLabel(), anon: !!online.user?.isAnonymous }),
  accountInfo: () => accountInfo(),
  redetectQuality() {
    const q = detectQuality();
    ui.refreshSettings();
    ui.toast(`Тестът избра <b>${QUALITY_NAMES[q]}</b>${S().benchMs ? ` (${String(S().benchMs).replace('.', ',')} мс на кадър)` : ''}.`);
  },
  async saveNow() {
    await saveCloud(profile);
  },
  async emailAuth(action, email, pass, nick) {
    const r = action === 'register' ? await registerEmail(email, pass, nick) : await signInEmail(email, pass);
    if (r.error) return r.error;
    if (action === 'register' && nick) profile.name = nick.slice(0, 20);
    await syncCloud();
    afterLogin(action === 'register' ? 'Готово, имаш акаунт. Прогресът ти вече е в облака.' : 'Влезе. Прогресът е синхронизиран.');
    return null;
  },
  async resetPassword(email) {
    const r = await resetPassword(email);
    return r.error || null;
  },
  async signOut() {
    await signOutUser();
    ui.closeAccount();
    ui.toast('Излезе от акаунта. Прогресът остава в този браузър.');
    ui.refreshAccountChip();
    if (ui.currentTab === 'tasks') ui.refreshTasks();
  },
  onlineTop: (mode) => topScores(mode),
  async googleSignIn() {
    const u = await signInGoogle();
    if (!u) return ui.toast('Входът с Google не стана. Ако прозорецът беше блокиран, разреши изскачащите прозорци.');
    // името от Google, ако още си със случайния прякор
    if (u.displayName && /^(Джигит|Батката|Шефа|Пилота|Майстора|Тариката|Ферарито|Баце)\d+$/.test(profile.name)) profile.name = u.displayName.split(' ')[0].slice(0, 20);
    await syncCloud();
    afterLogin('Влезе с Google. Прогресът се пази в облака.');
  },
  selectMode(id) {
    if (state !== 'menu') return;
    const was = profile.mode;
    profile.mode = id;
    save();
    if ((was === 'twoway') !== (id === 'twoway')) world.setTwoWay(id === 'twoway');
    traffic.configure(trafficCfg());
    ui.refreshMenu();
  },
  selectMap(id) {
    if (state !== 'menu' || id === profile.map) return;
    profile.map = id;
    save();
    ui.refreshMenu();
    buildWorld().then(() => ui.screen('menu'));
  },
  selectWeather(w) {
    if (state !== 'menu' || w === profile.weather) return;
    profile.weather = w;
    save();
    ui.refreshMenu();
    buildWorld().then(() => ui.screen('menu'));
  },
  onTab(name) {
    menuTab = name;
    if (name !== 'garage' && previewing && previewing.id !== car.id) {
      previewing = null;
      buildPlayer(car, paintOf(car));
    }
    if (name === 'garage') app.previewCar(ui.viewedCar);
  },
  previewCar(c) {
    previewing = c;
    buildPlayer(c, paintOf(c));
  },
  setPaint(c, i) {
    profile.paints[c.id] = i;
    save();
    if (c.model || !c.police) player.paint.color.set(PAINTS[i].hex);
    if (!c.model) buildPlayer(c, PAINTS[i].hex);
    audio.init();
    audio.click();
    ui.refreshGarage();
  },
  setTuning(c, key, val) {
    profile.tuning[c.id] = { ...(profile.tuning[c.id] || {}), [key]: val };
    save();
    buildPlayer(c, paintOf(c));
    audio.init();
    audio.click();
    ui.refreshGarage();
  },
  buyCar(c) {
    if (profile.cash < c.price || profile.owned.includes(c.id)) return;
    profile.cash -= c.price;
    profile.owned.push(c.id);
    audio.init();
    audio.purchase();
    ui.toast(`Купи <b>${c.name}</b>. Майка ти ще каже, че е за малко пари.`);
    app.selectCar(c);
  },
  selectCar(c) {
    if (!profile.owned.includes(c.id)) return;
    profile.car = c.id;
    car = c;
    stats = carStats(car, profile.upgrades[car.id]);
    save();
    ui.refreshMenu();
  },
  buyUpgrade(c, id) {
    const up = (profile.upgrades[c.id] ||= {});
    const lvl = up[id] || 0;
    const cost = upgradeCost(c, lvl);
    if (lvl >= MAX_LEVEL || profile.cash < cost) return;
    profile.cash -= cost;
    up[id] = lvl + 1;
    if (c.id === car.id) stats = carStats(car, up);
    save();
    audio.init();
    audio.purchase();
    ui.refreshMenu();
  },
  setSetting(key, val) {
    S()[key] = val;
    save();
    if (key === 'quality') liveQuality();
    if (key === 'camera') camMode = val;
    if (key === 'volume') audio.setVolume(val);
    if (key === 'radio') radio.setVolume(val);
    ui.refreshSettings();
  },
  setName(name) {
    profile.name = name.trim().slice(0, 20) || profile.name;
    save();
    ui.refreshTasks();
  },
  resetProgress() {
    localStorage.removeItem('neon-highway-profile-v2');
    localStorage.removeItem('nh_best');
    location.reload();
  },
  start: () => startRun(),
  resume: () => resume(),
  toMenu: (tab) => toMenu(tab),
  togglePause: () => (state === 'paused' ? resume() : pause()),
  cycleCamera() {
    camMode = (camMode + 1) % 3;
  },
  horn() {
    if (hornCd > 0 || (state !== 'playing' && state !== 'countdown')) return;
    hornCd = 0.6;
    if (car.police) {
      // сирена: цялата лента се отбива
      audio.siren(1);
      setTimeout(() => audio.siren(0), 1200);
      const n = traffic.honk(P, 150, true);
      if (n) ui.popup(J.pick(J.SIREN), `${n} коли се отбиха`, 'info');
    } else {
      audio.horn();
      traffic.honk(P);
    }
  },
  flashBeams() {
    if (flashT > 0 || state !== 'playing') return;
    flashT = 0.35;
    updateHeadlight();
    if (traffic.honk(P, 90)) {
      st.flashed++;
      ui.popup(J.pick(J.FLASH), '', 'info');
    }
  },
  hazards() {
    if (state !== 'playing') return;
    hazardT = 1.6;
    if (time - lastNearT < 3 && !st.thanked) {
      st.thanked = true;
      st.score += 50;
      ui.popup(J.pick(J.THANKS), '+50', 'info');
    }
  },
  tuneRadio(i) {
    if (i < 0) radio.stop();
    else radio.play(i);
  },
  nextRadio: () => radio.next(),
  prevRadio: () => radio.prev(),
  toggleRadio: () => radio.toggle(),
  radioIndex: () => radio.idx,
};

const ui = new UI(app);
radio.onChange = (s, status) => ui.radioLabel(s, status);

/* ---------- Състояния ---------- */
function resetRun() {
  traffic.reset();
  sparks.clear();
  smoke.clear();
  world.clearCheckpoints();
  Object.assign(P, { vx: 0, nitro: 1, nitroOn: false, spin: 0, spinV: 0, scrape: 0, bump: 0 });
  Object.assign(st, {
    score: 0, dist: 0, near: 0, topKmh: 0, combo: 0, comboT: 0, mult: 1, bestCombo: 0,
    timeLeft: profile.mode === 'time' ? 45 : null, nextCp: 1500, cpCount: 0, cpSpawned: false,
    nextRadar: 900 + Math.random() * 600, radarSpawned: false, radarBest: 0,
    potholes: 0, fine: 0, flashed: 0, escaped: 0, copCrash: 0, oncomingDist: 0, thanked: false,
    copCd: 15, busted: 0, copDist: null, smokeShown: false, offShown: false, agroShown: false,
    fuse: 3, grace: 5, minKmh: 90, missionCheck: 0,
    mapMult: mapMultiplier(),
  });
  for (const m of profile.missions) m.liveShown = m.done;
}

function startRun() {
  audio.init();
  audio.resume();
  if (previewing && previewing.id !== car.id) buildPlayer(car, paintOf(car));
  previewing = null;
  stats = carStats(car, profile.upgrades[car.id]);
  traffic.configure(trafficCfg());
  resetRun();
  traffic.prefill(0, Math.round(9 * trafficCfg().density));
  P.x = 1.75;
  P.speed = Math.min(P.speed, 22);
  state = 'countdown';
  stateT = 0;
  countN = 3;
  ui.hudMode(profile.mode, car.electric);
  ui.countdown('3');
  audio.beep(false);
  ui.screen('hud');
}

function pause() {
  if (state !== 'playing' && state !== 'countdown') return;
  pausedFrom = state;
  state = 'paused';
  for (const k in input) input[k] = false;
  audio.siren(0);
  audio.suspend();
  ui.screen('pause');
}

function resume() {
  if (state !== 'paused') return;
  state = pausedFrom;
  audio.resume();
  ui.screen('hud');
}

function toMenu(tab = 'play') {
  if (profile.mode === 'free' && state === 'paused' && st.dist > 200) {
    audio.resume();
    return finishRun(J.pick(J.FREE_END));
  }
  audio.resume();
  audio.siren(0);
  resetRun();
  state = 'menu';
  P.spin = 0;
  ui.refreshMenu();
  ui.tab(tab);
  ui.screen('menu');
}

function crash(v, reason) {
  state = 'crashing';
  stateT = 0;
  st.reason = reason || (v.chaser ? J.pick(J.COP_CRASH_ME) : J.pick(J.CRASH));
  audio.crash();
  audio.siren(0);
  ui.flash();
  shake = 1.2;
  const s = Math.sign(P.x - v.x) || 1;
  P.spinV = s * (3 + Math.random() * 3);
  P.vx = s * 6;
  P.nitroOn = false;
  v.wrecked = true;
  v.spinV = -s * (1.5 + Math.random() * 2);
  v1.set((P.x + v.x) / 2, 0.7, v.z * 0.5);
  sparks.emit(v1, 140, { color: [3.5, 1.8, 0.6], speed: 9, up: 4, life: 0.9 });
  sparks.emit(v1, 50, { color: [0.6, 0.6, 0.6], speed: 4, up: 2, life: 1.2 });
}

// край без удар: хванат, уволнен, изпуснат мач
function stopRun(reason, sad = true) {
  state = 'timeout';
  stateT = 0;
  st.reason = reason;
  audio.siren(0);
  if (sad) audio.sadTrombone();
}

function bump(v) {
  const s = Math.sign(P.x - v.x) || 1;
  // дървото не мърда: колата се изплъзва встрани от него
  if (v.obstacle || Math.abs(P.x - v.x) > (v.halfW + P.halfW) * 0.55) {
    P.x = v.x + s * (v.halfW + P.halfW + 0.08);
    P.vx = s * 4;
  } else {
    v.z = -(v.halfL + P.halfL + 0.3);
    P.speed = Math.max(14, Math.min(P.speed, v.speed) * 0.8);
  }
  P.speed *= 0.75;
  shake = 0.6;
  audio.burst({ type: 'lowpass', freq: 900, to: 150, dur: 0.4, vol: 0.7 });
  sparks.emit(v1.set(P.x - s * P.halfW, 0.6, -0.5), 40, { color: [3.5, 1.8, 0.6], speed: 6, up: 3, life: 0.6 });
  st.combo = 0;
  st.mult = 1;
  ui.popup('Леко тенекеджийство', '', 'info');
}

function runStats() {
  return { near: st.near, dist: st.dist, topKmh: st.topKmh, score: st.score, radarBest: st.radarBest, escaped: st.escaped, copCrash: st.copCrash, potholes: st.potholes, oncomingDist: st.oncomingDist, bestCombo: st.bestCombo, flashed: st.flashed };
}

function finishRun(reason) {
  state = 'over';
  stateT = 0;
  st.score = Math.floor(st.score);
  const mode = profile.mode;
  const record = st.score > (profile.best[mode] || 0);
  if (record) profile.best[mode] = st.score;
  // задачи
  checkMissions(profile, runStats());
  const done = profile.missions.filter((m) => m.done);
  const missionCash = done.reduce((s, m) => s + m.reward, 0);
  // глоби: за джанти от дупките, а ако те хване КАТ - акт
  const busted = mode === 'police' && reason && J.BUSTED.includes(reason);
  const fine = st.fine + (busted ? 500 : 0);
  const cash = Math.round(st.score / (mode === 'free' ? 30 : 15)) + missionCash - fine;
  profile.cash = Math.max(0, profile.cash + cash);
  const t = profile.totals;
  t.dist += st.dist;
  t.runs++;
  t.near += st.near;
  t.escaped += st.escaped;
  t.copCrash += st.copCrash;
  t.potholes += st.potholes;
  t.flashed += st.flashed;
  t.radarBest = Math.max(t.radarBest, st.radarBest);
  t.topKmh = Math.max(t.topKmh, Math.round(st.topKmh));
  // класиране в браузъра (топ 5) и онлайн
  const entry = { name: profile.name, score: st.score, dist: st.dist, car: car.name, map: profile.map, at: Date.now() };
  const top = (profile.top[mode] ||= []);
  top.push(entry);
  top.sort((a, b) => b.score - a.score);
  top.length = Math.min(top.length, 5);
  if (st.score > 0) submitScore(mode, entry);
  replaceDone(profile);
  save();
  ui.results({
    reason, score: st.score, record, dist: st.dist, topKmh: st.topKmh, near: st.near, best: profile.best[mode] || 0,
    cash, fine, fineLabel: busted ? 'Акт от КАТ и ремонт на джанти' : 'Ремонт на джанти от дупките', tag: J.pick(J.RESULT_TAG), missions: done,
  });
}

/* ---------- Управление ---------- */
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'nitro', ShiftLeft: 'nitro', ShiftRight: 'nitro',
};
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.target?.tagName === 'INPUT') return;
  const k = KEYS[e.code];
  if (k && state !== 'menu') {
    input[k] = true;
    e.preventDefault();
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'Enter':
      if (state === 'menu' && document.activeElement?.tagName !== 'BUTTON') startRun();
      else if (state === 'over') startRun();
      else if (state === 'paused') resume();
      break;
    case 'KeyP':
      app.togglePause();
      break;
    case 'Escape':
      if (state === 'paused') toMenu();
      else if (state === 'over') toMenu();
      else pause();
      break;
    case 'KeyR':
      if (state === 'paused' || state === 'over') startRun();
      break;
    case 'KeyM':
      audio.init();
      S().muted = !audio.toggleMute();
      save();
      break;
    case 'KeyC':
      app.cycleCamera();
      break;
    case 'KeyH':
      app.horn();
      break;
    case 'KeyF':
      app.flashBeams();
      break;
    case 'KeyQ':
      app.hazards();
      break;
    case 'KeyN':
      app.nextRadio();
      break;
    case 'KeyB':
      app.prevRadio();
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      if (state === 'menu' && menuTab === 'garage') ui.shiftCar(e.code === 'ArrowLeft' ? -1 : 1);
      break;
  }
});
addEventListener('keyup', (e) => {
  const k = KEYS[e.code];
  if (k) input[k] = false;
});
addEventListener('blur', () => {
  for (const k in input) input[k] = false;
  pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

/* ---------- Физика ---------- */
// Границите на предавките са част от максималната скорост на колата
const GEARS = [0, 0.2, 0.36, 0.53, 0.7, 0.86, 1.4];
function gearInfo(kmh) {
  if (car.electric) return { gear: 1, rpm: Math.min(1, kmh / (stats.vmax * 3.6 * 1.2)) };
  const vk = stats.vmax * 3.6;
  let g = 1;
  while (g < GEARS.length - 1 && kmh >= GEARS[g] * vk) g++;
  const lo = GEARS[g - 1] * vk, hi = GEARS[g] * vk;
  return { gear: g, rpm: Math.min(1, 0.2 + 0.8 * Math.max(0, (kmh - lo) / Math.max(1, hi - lo))) };
}

/* ---------- Мантинела и каране извън пътя ---------- */
const RAIL_X = 8.8;
const OFF_LIMIT = 46;

// Мантинелата: при плъзгане по нея драска, при рязък удар се чупи и излизаш от пътя.
// Бетонната стена в града не се чупи.
function updateBarrier(dt, prevX) {
  P.scrape = 0;
  const T = world.theme;
  const s = Math.sign(P.x) || 1;
  const inner = RAIL_X - P.halfW - 0.05;
  const outer = RAIL_X + P.halfW + 0.05;
  const ax = Math.abs(P.x), pax = Math.abs(prevX);
  const crossing = (pax <= inner && ax > inner) || (pax >= outer && ax < outer);
  if (T.barrier && crossing) {
    const fromRoad = pax <= inner;
    const rail = T.barrier === 'guardrail' ? world.railAt(s, 0) : 'wall';
    const hard = rail !== 'wall' && Math.abs(P.vx) > 5.5 && P.speed > 14;
    if (rail && !hard) {
      // остава от своята страна и драска
      P.x = s * (fromRoad ? inner : outer);
      if (P.vx * s * (fromRoad ? 1 : -1) > 0) P.vx *= -0.2;
      P.speed *= 1 - 0.9 * dt;
      P.scrape = Math.min(1, P.speed / 40);
      shake = Math.max(shake, 0.15);
      sparks.emit(v1.set(s * RAIL_X, 0.45, -0.8 + Math.random() * 2), 3, { color: [3.5, 1.8, 0.6], speed: 4, up: 2.5, dir: [-s * 2, 0, P.speed * 0.15], life: 0.4 });
    } else if (rail && hard) {
      world.breakRail(rail);
      P.speed *= 0.72;
      shake = 0.8;
      st.fine += 150;
      audio.crash();
      sparks.emit(v1.set(s * RAIL_X, 0.6, 0), 60, { color: [3.5, 1.8, 0.6], speed: 7, up: 3, life: 0.7 });
      ui.popup(J.pick(J.RAIL), '−150 € за мантинелата', 'info');
    }
  } else if (!T.barrier && Math.abs(P.x) > SHOULDER - P.halfW && Math.abs(prevX) <= SHOULDER - P.halfW && !st.offShown) {
    st.offShown = true;
  }
  if (Math.abs(P.x) > OFF_LIMIT) {
    P.x = s * OFF_LIMIT;
    P.vx = 0;
  }
}

// Нива, пясък или сняг: по-ниска максимална скорост, тръскане и прах
function updateOffroad(dt) {
  if (Math.abs(P.x) <= SHOULDER + 0.2) {
    P.offT = 0;
    return;
  }
  P.offT = (P.offT || 0) + dt;
  const offMax = stats.vmax * 0.5;
  if (P.speed > offMax) P.speed -= (P.speed - offMax) * 1.3 * dt;
  shake = Math.max(shake, 0.05 + Math.min(0.15, P.speed / 400));
  const d = world.offroadDust;
  if (Math.random() < 0.7) sparks.emit(v1.set(P.x + (Math.random() - 0.5) * P.halfW * 2, 0.15, P.halfL), 2, { color: d, speed: 1.5, up: 1.5, dir: [0, 0, -P.speed * 0.3], life: 0.9, jitter: 0.5 });
  if (P.offT > 4 && !st.agroShown) {
    st.agroShown = true;
    const b = Math.round(250 * st.mapMult);
    st.score += b;
    ui.popup(J.pick(J.OFFROAD), `+${b}`, 'info');
  }
  // удар в дърво, скала, къща или стълб
  const ob = world.obstacleAt(P.x, P.halfW * 0.8, P.halfL * 0.8);
  if (ob) {
    if (profile.mode === 'free') bump(ob);
    else crash(ob, J.pick(J.TREE));
  }
}

function updatePlayer(dt) {
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const sf = Math.min(1, P.speed / 55);
  const latMax = (5.5 + 6 * sf) * stats.grip;
  const offroad = Math.abs(P.x) > SHOULDER + 0.2;
  // извън пътя гумите държат по-малко
  const grip = stats.grip * (offroad ? 0.7 : 1);
  P.vx += (steer * latMax * (offroad ? 0.8 : 1) - P.vx) * Math.min(1, dt * (steer ? 6.5 : 8.5) * grip);
  const prevX = P.x;
  P.x += P.vx * dt;
  updateBarrier(dt, prevX);
  updateOffroad(dt);

  const wantN = input.nitro && P.nitro > 0.02;
  if (wantN && !P.nitroOn) audio.nitroStart();
  P.nitroOn = wantN;
  if (P.nitroOn) P.nitro = Math.max(0, P.nitro - dt / stats.nitro);
  else P.nitro = Math.min(1, P.nitro + dt * 0.01);

  // Ускорението зависи от мощността (времето за 0–100) и пада с квадрата на скоростта.
  // Без газ колата държи около 60% от максималната скорост, като круиз контрол.
  const vmax = stats.vmax;
  // в нивата колата вдига най-много половината от максималната си скорост
  const top = (P.nitroOn ? vmax * 1.18 : vmax) * (Math.abs(P.x) > SHOULDER + 0.2 ? 0.5 : 1);
  const cruise = vmax * 0.6;
  let thr = input.gas ? 1 : P.speed < cruise ? 0.45 : 0;
  if (P.nitroOn) thr = 1.7;
  P.braking = input.brake;
  if (input.brake) P.speed -= stats.brake * dt;
  else if (thr > 0 && P.speed < top) {
    const acc = stats.accel * thr * Math.max(0, 1 - (P.speed / top) ** DRAG_POW);
    P.speed += acc * dt;
    if (!input.gas && !P.nitroOn) P.speed = Math.min(P.speed, cruise);
  } else {
    // по инерция: съпротивление на въздуха и търкаляне
    P.speed -= (0.6 + P.speed * P.speed * 0.0009) * dt + (P.speed > top ? 3 * dt : 0);
  }
  P.speed = Math.max(12, P.speed);
}

function updateScore(dt, ev) {
  const kmh = P.speed * 3.6;
  st.dist += P.speed * dt;
  st.topKmh = Math.max(st.topKmh, kmh);
  const onc = profile.mode === 'twoway' && P.x < -0.3 && kmh > 80;
  if (onc) st.oncomingDist += P.speed * dt;
  if (kmh > 80) st.score += P.speed * dt * (kmh / 100) * st.mult * 0.5 * (onc ? 2 : 1) * st.mapMult;

  for (let i = 0; i < ev.nearMiss; i++) {
    st.combo++;
    st.near++;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    st.comboT = 1;
    st.mult = 1 + Math.min(st.combo, 8) * 0.5;
    const isOnc = i < ev.oncoming;
    const bonus = Math.round(100 * st.mult * (isOnc ? 2 : 1) * st.mapMult);
    st.score += bonus;
    P.nitro = Math.min(1, P.nitro + 0.15);
    lastNearT = time;
    st.thanked = false;
    ui.popup(J.pick(isOnc ? J.NEAR_ONCOMING : J.NEAR), `+${bonus}`);
    audio.nearMiss();
  }
  if (st.combo > 0) {
    st.comboT -= dt / 4;
    if (st.comboT <= 0) {
      st.combo = 0;
      st.comboT = 0;
      st.mult = 1;
    }
  }
  return onc;
}

// Дупки: гумата минава през дупката, колата подскача и джантата си отива
function updatePotholes() {
  const gz = world.scenery.group.position.z;
  for (const h of world.potholes || []) {
    if (h.hit) continue;
    const z = h.z + gz;
    if (Math.abs(z) < P.halfL * 0.8 && Math.abs(h.x - P.x) < P.halfW * 0.9 + 0.35) {
      h.hit = true;
      st.potholes++;
      st.fine += 20;
      P.speed *= 0.9;
      P.bump = 1;
      shake = Math.max(shake, 0.55);
      audio.thump();
      ui.popup(J.pick(J.POTHOLE), '−20 € за джанта', 'info');
    }
  }
}

// Радар: снимка при минаване и бонус за скорост
function updateRadar() {
  if (profile.mode === 'time') return;
  const to = st.nextRadar - st.dist;
  if (to < 320 && !st.radarSpawned) {
    world.addRadar(-to);
    st.radarSpawned = true;
  }
  if (st.dist >= st.nextRadar) {
    const kmh = Math.round(P.speed * 3.6);
    st.nextRadar += 1300 + Math.random() * 900;
    st.radarSpawned = false;
    st.radarBest = Math.max(st.radarBest, kmh);
    audio.shutter();
    ui.flash();
    if (kmh > 140) {
      const bonus = Math.round((kmh - 120) * 9 * st.mapMult);
      st.score += bonus;
      ui.popup(`Радар: ${kmh} км/ч`, `+${bonus} · ${J.pick(J.RADAR)}`, 'info');
      if (profile.mode === 'police') st.copCd = Math.min(st.copCd, 2);
    } else ui.popup(`Радар: ${kmh} км/ч`, 'Като баба. Никакъв бонус.', 'info');
  }
}

function updateTimeMode(dt) {
  if (profile.mode !== 'time') return;
  st.timeLeft = Math.max(0, st.timeLeft - dt);
  const toCp = st.nextCp - st.dist;
  if (toCp < 330 && !st.cpSpawned) {
    world.addCheckpoint(-toCp);
    st.cpSpawned = true;
  }
  if (st.dist >= st.nextCp) {
    st.cpCount++;
    const add = Math.max(14, 28 - st.cpCount * 2);
    st.timeLeft += add;
    st.nextCp += 1500;
    st.cpSpawned = false;
    st.score += 500 * st.cpCount * st.mapMult;
    ui.popup(`+${add} с`, `Контролна точка ${st.cpCount}`, 'info');
    audio.checkpoint();
  }
  if (st.timeLeft <= 0) stopRun(J.pick(J.TIMEOUT));
}

// КАТ те гони
function updatePolice(dt, ev, diff) {
  if (profile.mode !== 'police') return null;
  const chasers = traffic.chasers.length;
  st.copCd -= dt;
  if (st.copCd <= 0 && chasers < 1 + Math.floor(diff * 2.5)) {
    traffic.spawnChaser(P);
    st.copCd = 18 + Math.random() * 10 - diff * 6;
  }
  for (let i = 0; i < ev.escaped; i++) {
    st.escaped++;
    const b = Math.round(800 * st.mapMult);
    st.score += b;
    ui.popup(J.pick(J.ESCAPE), `+${b}`, 'info');
  }
  for (let i = 0; i < ev.copCrash; i++) {
    st.copCrash++;
    const b = Math.round(600 * st.mapMult);
    st.score += b;
    shake = Math.max(shake, 0.3);
    ui.popup(J.pick(J.COP_DOWN), `+${b}`, 'info');
  }
  traffic.copMax = 46 + diff * 14;
  st.busted = ev.copClose ? st.busted + dt / 3 : Math.max(0, st.busted - dt / 3);
  if (st.busted >= 1) stopRun(J.pick(J.BUSTED));
  audio.siren(traffic.chasers.length ? Math.max(0.15, 1 - (ev.copDist ?? 150) / 150) : 0);
  return { dist: ev.copDist, next: Math.max(0, st.copCd), busted: Math.min(1, st.busted) };
}

// Закъснявам за работа: под минимума шефът те уволнява
function updateBomb(dt) {
  if (profile.mode !== 'bomb') return null;
  st.minKmh = Math.min(170, 90 + Math.floor(st.dist / 1000) * 10);
  st.grace = Math.max(0, st.grace - dt);
  const kmh = P.speed * 3.6;
  if (st.grace <= 0 && kmh < st.minKmh) st.fuse -= dt;
  else st.fuse = Math.min(3, st.fuse + dt * 0.5);
  if (st.fuse <= 0) stopRun(J.pick(J.FIRED));
  return { min: st.minKmh, grace: st.grace, fuse: Math.max(0, st.fuse / 3) };
}

// Задачите се проверяват и по време на каране, за да има съобщение веднага
function liveMissions(dt) {
  st.missionCheck -= dt;
  if (st.missionCheck > 0) return;
  st.missionCheck = 1;
  checkMissions(profile, runStats());
  for (const m of profile.missions) {
    if (m.done && !m.liveShown) {
      m.liveShown = true;
      ui.popup('Задача изпълнена', `+${money(m.reward)}`, 'info');
      audio.checkpoint();
    }
  }
}

// Дизелите пушат черно: облак при всяка смяна на предавка и дим при пълна газ.
// Колкото повече чип тунинг, толкова по-черно.
let lastGear = 1;
let smokeT = 0;
function updateSmoke(dt, g) {
  if (!car.diesel || !player || (state !== 'playing' && state !== 'countdown')) {
    lastGear = g.gear;
    return;
  }
  const ex = player.def.exhaust?.[0] || [0.4, 0.3, player.halfL];
  const heavy = 1 + (profile.upgrades[car.id]?.engine || 0) * 0.35;
  const x = P.x + ex[0], y = ex[1] + 0.15, z = ex[2] + 0.25;
  if (g.gear > lastGear && input.gas) {
    // пушекът първо се влачи след колата, после изостава назад по пътя
    for (let i = 0; i < Math.round(7 * heavy); i++) smoke.puff(x, y, z + i * 0.35, { dark: 0.03, size: 0.9 + Math.random() * 0.6, life: 2.2, vz: -P.speed * (0.8 + Math.random() * 0.15) });
    if (!st.smokeShown && Math.random() < 0.6) {
      st.smokeShown = true;
      ui.popup(J.pick(J.SMOKE), '', 'info');
    }
  }
  lastGear = g.gear;
  if ((input.gas || P.nitroOn) && P.speed < stats.vmax * 0.75) {
    smokeT -= dt;
    if (smokeT <= 0) {
      smokeT = 0.1 / heavy;
      smoke.puff(x, y, z, { dark: 0.08, size: 0.55, life: 1.4, vz: -P.speed * 0.85 });
    }
  }
}

/* ---------- Камера ---------- */
function updateCamera(dt) {
  const sf = Math.min(1.4, P.speed / 55);
  const portrait = camera.aspect < 1;
  const extra = player.halfL - 2.25;
  let fov = 60;
  if (state === 'menu' || state === 'over') {
    const garage = state === 'menu' && menuTab === 'garage';
    const r = garage ? 6.8 : 8.5;
    const a = time * (garage ? 0.22 : 0.14) + 0.7;
    v1.set(P.x + Math.sin(a) * (r + extra), (garage ? 1.6 : 2.2) + Math.sin(time * 0.3) * 0.25, Math.cos(a) * (r + extra));
    const shift = portrait ? 0 : innerWidth > 760 ? -2.6 : 0;
    v2.set(P.x + shift * Math.cos(a), portrait ? -0.9 : 0.6, -shift * Math.sin(a));
    const k = 1 - Math.exp(-dt * 2.5);
    camPos.lerp(v1, k);
    camLook.lerp(v2, k);
    fov = portrait ? 66 : 50;
  } else if (camMode === 2) {
    const spec = player.def.spec || { hb: 1.6, xw: player.halfL - 0.8 };
    v1.set(P.x, spec.hb + 0.3, -(spec.xw + 0.2));
    v2.set(P.x + P.vx * 0.6, spec.hb + 0.1, -40);
    camPos.copy(v1);
    camLook.lerp(v2, 1 - Math.exp(-dt * 10));
    fov = 68 + sf * 6 + P.nitroFX * 6;
  } else {
    const far = camMode === 1;
    // на пътя камерата следва колата меко; извън пътя я догонва изцяло
    const cx = P.x - Math.sign(P.x) * Math.min(Math.abs(P.x), 8) * (far ? 0.5 : 0.4);
    v1.set(cx, (far ? 3.8 : 2.55 + sf * 0.2) + (portrait ? 1.5 : 0), (far ? 10.5 : 6.2 + sf * 1.1) + extra + (portrait ? 4 : 0));
    v2.set(P.x - Math.sign(P.x) * Math.min(Math.abs(P.x), 8) * 0.2, 1.0, -14);
    const k = 1 - Math.exp(-dt * 6);
    camPos.lerp(v1, k);
    camLook.lerp(v2, k);
    fov = 58 + sf * 9 + P.nitroFX * 8;
  }
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  shake = Math.max(0, shake - dt * 2.2);
  const s = shake * shake * 0.5;
  camera.position.set(camPos.x + (Math.random() - 0.5) * s, camPos.y + (Math.random() - 0.5) * s, camPos.z + (Math.random() - 0.5) * s * 0.5);
  camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}

function updateCarVisual(dt) {
  P.nitroFX += ((P.nitroOn ? 1 : 0) - P.nitroFX) * Math.min(1, dt * 5);
  P.bump = Math.max(0, P.bump - dt * 4);
  player.group.position.set(P.x, 0, 0);
  player.group.rotation.y = -P.vx * 0.022 + P.spin;
  P.roll += (P.vx * 0.009 - P.roll) * Math.min(1, dt * 7);
  const pitchT = P.braking ? -0.02 : P.nitroOn ? 0.015 : input.gas ? 0.006 : 0;
  P.pitch += (pitchT - P.pitch) * Math.min(1, dt * 6);
  player.body.rotation.set(P.pitch + Math.sin(P.bump * 18) * 0.03 * P.bump, 0, P.roll);
  player.body.position.y = Math.sin(time * 27) * 0.003 * Math.min(1, P.speed / 40) + Math.abs(Math.sin(P.bump * 14)) * 0.06 * P.bump;
  spinWheels(player, P.speed * dt, -P.vx * 0.03);
  setBrake(player, P.braking && state !== 'menu');
  const blink = hazardT > 0 && Math.floor(hazardT * 4) % 2 === 0;
  setBlinkers(player, blink, blink);
  player.flameMat.opacity = P.nitroFX * 0.85;
  for (const f of player.flames) f.scale.set(1, 1, 0.4 + P.nitroFX * (0.8 + Math.random() * 0.5));
  if (player.lightA) {
    const on = Math.floor(time * 6) % 2 === 0;
    player.lightA.emissiveIntensity = on ? 5 : 0.2;
    player.lightB.emissiveIntensity = on ? 0.2 : 5;
  }
}

/* ---------- Цикъл ---------- */
function tick(dt) {
  if (state === 'paused' || state === 'loading') return;
  time += dt;
  stateT += dt;
  hornCd -= dt;
  hazardT = Math.max(0, hazardT - dt);
  if (flashT > 0) {
    flashT -= dt;
    if (flashT <= 0) updateHeadlight();
  }
  let simDt = dt;
  const diff = Math.min(1, st.dist / 8000);
  let oncBonus = false;
  let cop = null;
  let bomb = null;

  switch (state) {
    case 'menu':
      P.speed += (18 - P.speed) * Math.min(1, dt);
      P.x += (1.75 - P.x) * Math.min(1, dt * 2);
      P.vx = 0;
      P.nitroOn = false;
      P.braking = false;
      break;
    case 'countdown': {
      const n = 3 - Math.floor(stateT);
      if (n !== countN) {
        countN = n;
        if (n > 0) {
          ui.countdown(String(n));
          audio.beep(false);
        } else {
          ui.countdown('Давай!');
          audio.beep(true);
          state = 'playing';
          stateT = 0;
        }
      }
      P.speed += (24 - P.speed) * Math.min(1, dt);
      P.x += (1.75 - P.x) * Math.min(1, dt * 2);
      traffic.update(dt, P, 0, false);
      break;
    }
    case 'playing': {
      updatePlayer(dt);
      const ev = traffic.update(dt, P, diff, true);
      oncBonus = updateScore(dt, ev);
      updatePotholes();
      updateRadar();
      updateTimeMode(dt);
      cop = updatePolice(dt, ev, diff);
      bomb = updateBomb(dt);
      liveMissions(dt);
      if (ev.crash && state === 'playing') profile.mode === 'free' && !ev.crash.chaser ? bump(ev.crash) : crash(ev.crash);
      break;
    }
    case 'crashing': {
      simDt = stateT < 0.7 ? dt * 0.35 : dt;
      P.speed *= Math.exp(-1.8 * simDt);
      P.x = THREE.MathUtils.clamp(P.x + P.vx * simDt, -OFF_LIMIT, OFF_LIMIT);
      P.vx *= Math.exp(-2.5 * simDt);
      P.spin += P.spinV * simDt;
      P.spinV *= Math.exp(-1.6 * simDt);
      P.nitroOn = false;
      P.braking = true;
      traffic.update(simDt, P, diff, false);
      if (stateT > 1.9) finishRun(st.reason);
      break;
    }
    case 'timeout':
      P.speed *= Math.exp(-1.4 * dt);
      P.braking = true;
      P.nitroOn = false;
      traffic.update(dt, P, diff, false);
      if (stateT > 1.8) finishRun(st.reason);
      break;
    case 'over':
      P.speed *= Math.exp(-1.0 * dt);
      traffic.update(dt, P, diff, false);
      break;
  }

  updateCarVisual(simDt);
  world.update(simDt, P.speed, camera, P.x);
  sparks.update(simDt, P.speed * simDt);
  smoke.update(simDt, P.speed * simDt);
  speedLines.update(simDt, P.speed, state === 'playing' ? P.nitroFX : 0, camera.position.x);
  updateCamera(dt);

  const kmh = P.speed * 3.6;
  const g = gearInfo(kmh);
  updateSmoke(dt, g);
  const driving = state === 'playing' || state === 'countdown' || state === 'crashing' || state === 'timeout';
  audio.engine({ rpm: g.rpm, load: P.braking ? 0 : input.gas || P.nitroOn ? 1 : 0.45, speed01: Math.min(1, P.speed / 80), nitro: P.nitroOn, scrape: P.scrape, on: driving, electric: !!car.electric, diesel: !!car.diesel });
  if (driving) {
    ui.update({ score: st.score, mult: st.mult, combo: st.combo, comboT: st.comboT, dist: st.dist, kmh, gear: g.gear, rpm: g.rpm, nitro: P.nitro, nitroOn: P.nitroOn, timeLeft: st.timeLeft, oncomingBonus: oncBonus, cop, bomb });
  }
}

function render() {
  grade.uniforms.time.value = time % 100;
  if (preset().post) composer.render();
  else renderer.render(scene, camera);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  tick(dt);
  render();
  dynamicResolution(Math.min(raw, 0.25));
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  setPixelRatio(pixelRatio);
});

/* ---------- Дневен бонус и облак ---------- */
function afterLogin(text) {
  save();
  ui.toast(text);
  ui.renderAccount();
  ui.refreshAccountChip();
  ui.refreshMenu();
  if (ui.currentTab === 'tasks') ui.refreshTasks();
}

function dailyBonus() {
  const d = profile.daily;
  const now = today();
  if (d.last === now) return;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  d.streak = d.last === y ? d.streak + 1 : 1;
  d.last = now;
  d.lastReward = 200 * Math.min(d.streak, 7);
  profile.cash += d.lastReward;
  save();
  ui.refreshMenu();
  setTimeout(() => ui.toast(`Дневен бонус: <b>+${money(d.lastReward)}</b> (ден ${d.streak} подред). Заплатата от гурбета пристигна.`, 7000), 900);
}

// При вход взимаме прогреса с повече карания (облака или браузъра)
async function syncCloud() {
  const cloud = await loadCloud();
  if (cloud && (cloud.totals?.runs || 0) > (profile.totals.runs || 0)) {
    profile = mergeProfile(cloud);
    ensureMissions(profile);
    ui.p = profile;
    saveProfile(profile);
    car = CARS.find((c) => c.id === profile.car) || CARS[0];
    stats = carStats(car, profile.upgrades[car.id]);
    ui.syncGarage();
    ui.refreshMenu();
    buildPlayer(car, paintOf(car));
  } else saveCloud(profile);
}

/* ---------- Старт ---------- */
document.fonts?.ready.then(boot, boot);
let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  // коли от assets/cars/cars.json (по желание)
  try {
    const res = await fetch('assets/cars/cars.json', { cache: 'no-cache' });
    const list = res.ok ? (await res.json()).cars || [] : [];
    for (const e of list) {
      if (!e.file || !e.name) continue;
      CARS.push({
        id: `glb:${e.id || e.file}`, name: e.name, type: 'model', model: e, price: e.price ?? 5000,
        vmax: e.vmax ?? 66, accel: e.accel ?? 12, grip: e.grip ?? 1, brake: e.brake ?? 34, nitro: e.nitro ?? 3.5,
        paint: 0, note: e.note || '', credit: e.credit || '',
      });
      if (e.credit) ui.addCredits([`Кола „${e.name}“: ${e.credit}`]);
    }
  } catch (err) {
    console.warn('assets/cars/cars.json не се прочете', err);
  }
  car = CARS.find((c) => c.id === profile.car) || CARS[0];
  stats = carStats(car, profile.upgrades[car.id]);
  ui.syncGarage();
  ui.refreshMenu();
  await buildPlayer(car, paintOf(car));
  await buildWorld();
  state = 'menu';
  for (let i = 0; i < 3; i++) tick(1 / 60);
  camera.position.copy(camPos);
  renderer.compile(scene, camera);
  render();
  // при първо пускане качеството се избира според видеокартата
  let detected = null;
  if (!S().detected) detected = detectQuality();
  ui.refreshSettings();
  ui.screen('menu');
  if (detected) setTimeout(() => ui.toast(`Графиката е настроена на <b>${QUALITY_NAMES[detected]}</b> според видеокартата ти. Можеш да я смениш в Настройки, без да чакаш.`, 7000), 2500);
  last = performance.now();
  requestAnimationFrame(frame);
  dailyBonus();
  if (online.enabled) initOnline().then(async (ok) => {
    if (ok) await syncCloud();
    ui.refreshAccountChip();
  });
}

// За ръчни тестове от конзолата: __game.step(120) прекарва 2 секунди игра.
window.__game = {
  P, st, traffic, input, app, radio, renderer, scene, camera, composer,
  get profile() { return profile; },
  get state() { return state; },
  get world() { return world; },
  step(n = 60, dt = 1 / 60) {
    for (let i = 0; i < n; i++) tick(dt);
    render();
    return state;
  },
};
