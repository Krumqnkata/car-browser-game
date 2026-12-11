import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROPS, TREES, Scenery, paint as paintGeo } from './props.js';

export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const EDGE = 7; // край на лентите
export const SHOULDER = 8.3; // край на банкета, до тук може да се кара

const NEAR = 45;
const FAR = -520;
const ROAD_LEN = 1500;
const ROAD_Z = 60 - ROAD_LEN / 2;
const TILE = 36;

const rand = (a, b) => a + Math.random() * (b - a);
// радиус (м) за удар при каране извън пътя
const OBSTACLE = { tree: 0.55, poplar: 0.45, cypress: 0.45, palm: 0.4, house: 3.6, rock: 1.2, rockSand: 1.2, redrock: 1.9, pole: 0.3, cactus: 0.5, pineSnow: 0.5 };
const side = () => (Math.random() < 0.5 ? -1 : 1);

/* ---------- Описание на картите ---------- */
const THEMES = {
  tracia: {
    hdri: { id: 'autumn_field_puresky', sun: [-0.8, 0.45], sunI: 3.4, bg: 1 },
    exposure: 0.95, fog: [0xc4cfd8, 0.0032], hemi: [0xcfe0ff, 0x58623a, 0.25], sun: true,
    ground: ['grass', 'grass'], road: { base: [52, 53, 56], wet: false }, barrier: 'guardrail',
    backdrop: { kind: 'hills', color: '#6d7f86', snow: false, height: [25, 70] },
    props: [
      ['poplar', 90, 12, 60, 'both'],
      ['tree', 70, 14, 110, 'both'],
      ['bush', 90, 10.5, 40, 'both'],
      ['house', 26, 32, 120, 'both'],
      ['pole', 14, 15, 15, 'R', true],
    ],
    signs: ['Пловдив', 'Стара Загора', 'Бургас', 'София', 'Пазарджик', 'Ямбол'],
  },
  coast: {
    hdri: { id: 'aristea_wreck_puresky', sun: [0.85, 0.35], sunI: 3.4, bg: 1 },
    exposure: 0.9, fog: [0xc9dbea, 0.0024], hemi: [0xd6e8ff, 0x7a6f55, 0.25], sun: true,
    ground: ['sand', 'rocky'], road: { base: [55, 56, 60], wet: false }, barrier: 'guardrail', water: true,
    backdrop: { kind: 'hills', color: '#617a72', snow: false, height: [40, 120], half: 1 },
    props: [
      ['palm', 34, 10.5, 15, 'L'],
      ['rock', 30, 14, 36, 'L'],
      ['cypress', 50, 12, 50, 'R'],
      ['tree', 50, 16, 90, 'R'],
      ['bush', 70, 10.5, 40, 'R'],
      ['house', 22, 28, 90, 'R'],
    ],
    signs: ['Варна', 'Бургас', 'Созопол', 'Обзор', 'Несебър', 'Балчик'],
  },
  rila: {
    hdri: { id: 'cannon', sun: [0.4, -0.7], sunI: 1.0, bg: 1 },
    exposure: 1.0, fog: [0xc7cdd4, 0.0075], hemi: [0xdfe6ee, 0x9aa3ad, 0.5], sun: true,
    ground: ['snow', 'snow'], road: { base: [60, 62, 66], wet: true, snowEdge: true }, barrier: 'guardrail', weather: 'snow',
    backdrop: { kind: 'mountains', color: '#59646f', snow: true, height: [90, 260] },
    props: [
      ['pineSnow', 170, 10.5, 90, 'both'],
      ['snowbank', 60, 9.2, 12, 'both'],
      ['rock', 30, 12, 60, 'both'],
    ],
    signs: ['Боровец', 'Самоков', 'Говедарци', 'Мальовица', 'Рилски манастир'],
    lights: true,
  },
  desert: {
    hdri: { id: 'belfast_sunset_puresky', sun: [0.3, -1], sunI: 3.2, bg: 1 },
    exposure: 0.95, fog: [0xd9a27a, 0.0017], fogMax: 0.75, sandTint: 0xe9a26c, hemi: [0xffd2a8, 0x8a5a3a, 0.2], sun: true,
    ground: ['sand', 'sand'], road: { base: [58, 54, 52], wet: false }, barrier: null,
    backdrop: { kind: 'mesas', color: '#8a4a30', snow: false, height: [40, 140] },
    props: [
      ['cactus', 60, 11, 70, 'both'],
      ['redrock', 40, 13, 90, 'both'],
      ['rockSand', 50, 10.5, 50, 'both'],
      ['pole', 14, 14, 14, 'L', true],
    ],
    signs: ['Оазис', 'Каньона', 'Солено езеро', 'Ранчо', 'Мината'],
  },
  city: {
    night: true, hdri: { id: 'blue_lagoon_night', sun: null, bg: 0.35 },
    exposure: 1.0, fog: [0x17161c, 0.011], hemi: [0x40485c, 0x1a1612, 0.35], sun: null,
    ground: ['concrete', 'concrete'], road: { base: [40, 41, 45], wet: true }, barrier: 'concrete', weather: 'rain',
    backdrop: { kind: 'skyline' },
    props: [],
    city: true,
    signs: ['Център', 'Летище', 'Околовръстен път', 'Гара', 'Студентски град'],
    lights: true,
  },
};

/* ---------- Текстури ---------- */
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- Снимкови ресурси от Poly Haven (CC0) ---------- */
const texLoader = new THREE.TextureLoader();
const hdrLoader = new RGBELoader().setDataType(THREE.FloatType);

function loadHDR(id) {
  return hdrLoader.loadAsync(`assets/hdri/${id}_2k.hdr`);
}

// Намира слънцето (най-яркия пиксел) и средния цвят на хоризонта
function analyzeHDR(tex) {
  const { data, width: W, height: H } = tex.image;
  let best = -1, bi = 0;
  for (let y = 0; y < H / 2; y++) {
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4;
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (l > best) {
        best = l;
        bi = y * W + x;
      }
    }
  }
  const hz = [0, 0, 0];
  let n = 0;
  for (let y = Math.floor(H * 0.45); y < Math.floor(H * 0.49); y++) {
    for (let x = 0; x < W; x += 3) {
      const i = (y * W + x) * 4;
      hz[0] += data[i];
      hz[1] += data[i + 1];
      hz[2] += data[i + 2];
      n++;
    }
  }
  const sx = bi % W, sy = Math.floor(bi / W);
  const u = (sx + 0.5) / W, v = 1 - (sy + 0.5) / H;
  const el = (v - 0.5) * Math.PI, az = (u - 0.5) * Math.PI * 2;
  const sun = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  const i = bi * 4;
  const m = Math.max(data[i], data[i + 1], data[i + 2]) || 1;
  return { sun, sunColor: [data[i] / m, data[i + 1] / m, data[i + 2] / m], horizon: hz.map((x) => x / n) };
}

function pbr(id, aniso, rx, ry) {
  const load = (map, srgb) => {
    const t = texLoader.load(`assets/tex/${id}/${id}_${map}_1k.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const p = { map: load('diff', true), normalMap: load('nor_gl', false), roughnessMap: load('rough', false) };
  p.list = [p.map, p.normalMap, p.roughnessMap];
  return p;
}

function speckle(g, w, h, n, colorFn, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colorFn();
    const s = size * (0.5 + Math.random());
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

function groundTexture(kind) {
  return canvasTex(512, 512, (g, w, h) => {
    if (kind === 'grass') {
      g.fillStyle = '#5c6e34';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 9000, () => `hsl(${70 + Math.random() * 25},${30 + Math.random() * 20}%,${22 + Math.random() * 18}%)`, 3);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(120,110,60,${Math.random() * 0.15})`;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 10 + Math.random() * 30, Math.random() * 3, 0, 7);
        g.fill();
      }
    } else if (kind === 'sand') {
      g.fillStyle = '#c99a6b';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 12000, () => `hsl(${24 + Math.random() * 10},${35 + Math.random() * 15}%,${48 + Math.random() * 18}%)`, 2);
      g.strokeStyle = 'rgba(120,80,50,0.12)';
      for (let i = 0; i < 30; i++) {
        g.beginPath();
        const y = Math.random() * h;
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 40 + i) * 6);
        g.lineWidth = 2 + Math.random() * 3;
        g.stroke();
      }
    } else if (kind === 'snow') {
      g.fillStyle = '#e8edf2';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 6000, () => `hsl(210,${10 + Math.random() * 15}%,${82 + Math.random() * 16}%)`, 4);
    } else {
      g.fillStyle = '#4a4a4e';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 10000, () => `hsl(220,4%,${22 + Math.random() * 20}%)`, 2);
      g.strokeStyle = 'rgba(20,20,22,0.7)';
      g.lineWidth = 3;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(0, (i * h) / 4);
        g.lineTo(w, (i * h) / 4);
        g.moveTo((i * w) / 4, 0);
        g.lineTo((i * w) / 4, h);
        g.stroke();
      }
    }
  });
}

// Прозрачен слой: маркировка, следи от гуми и банкет. Асфалтът под него е снимка.
function roadTexture(theme, twoWay) {
  const W = 17;
  const px = 1024 / W;
  const t = canvasTex(1024, 2048, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // следи от гуми
    for (const lane of LANES) {
      for (const off of [-0.8, 0.8]) {
        const x = (lane + off + W / 2) * px;
        const gr = g.createLinearGradient(x - 24, 0, x + 24, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(0.5, theme.road.wet ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.18)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - 24, 0, 48, h);
      }
    }
    // петна от масло в средата на лентите
    for (const lane of LANES) {
      for (let i = 0; i < 5; i++) {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
        gr.addColorStop(0, 'rgba(0,0,0,0.12)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.save();
        g.translate((lane + W / 2) * px + (Math.random() - 0.5) * 30, Math.random() * h);
        g.scale(1, 2.5);
        g.fillStyle = gr;
        g.fillRect(-30, -30, 60, 60);
        g.restore();
      }
    }
    // банкет
    for (const s of [-1, 1]) {
      const x0 = (W / 2 + EDGE + 0.15) * px;
      const x1 = (W / 2 - EDGE - 0.15) * px;
      const gr = s < 0 ? g.createLinearGradient(0, 0, x1, 0) : g.createLinearGradient(w, 0, x0, 0);
      if (theme.road.snowEdge) {
        gr.addColorStop(0, 'rgba(238,242,246,0.95)');
        gr.addColorStop(0.55, 'rgba(238,242,246,0.6)');
        gr.addColorStop(1, 'rgba(238,242,246,0)');
      } else {
        gr.addColorStop(0, 'rgba(110,98,80,0.75)');
        gr.addColorStop(0.25, 'rgba(70,65,58,0.25)');
        gr.addColorStop(1, 'rgba(60,58,55,0.1)');
      }
      g.fillStyle = gr;
      if (s < 0) g.fillRect(0, 0, x1, h);
      else g.fillRect(x0, 0, w - x0, h);
    }
    const line = (x, wd, dashed) => {
      for (let y = 0; y < h; y += dashed ? (18 / TILE) * h : h) {
        const len = dashed ? (6 / TILE) * h : h;
        g.fillStyle = 'rgba(236,234,226,0.9)';
        g.fillRect((x + W / 2) * px - (wd * px) / 2, y, wd * px, len);
        // износване: изтрити точици
        g.save();
        g.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < len / 3; k++) {
          g.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.6})`;
          g.fillRect((x + W / 2) * px - (wd * px) / 2 + Math.random() * wd * px, y + Math.random() * len, 2 + Math.random() * 3, 2 + Math.random() * 3);
        }
        g.restore();
      }
    };
    for (const e of [-EDGE - 0.05, EDGE + 0.05]) line(e, 0.15, false);
    line(-3.5, 0.13, true);
    line(3.5, 0.13, true);
    if (twoWay) {
      line(-0.13, 0.12, false);
      line(0.13, 0.12, false);
    } else line(0, 0.13, true);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.repeat.set(1, ROAD_LEN / TILE);
  return t;
}
// Фасада на панелен блок: 4 секции × 8 етажа. Всеки апартамент е затворил балкона си по свой начин.
function panelTextures(variant) {
  const walls = ['#b3ada2', '#d6c6a0', '#bfcdbf', '#dcb59c'];
  const W = 512, H = 512, sw = W / 4, fh = H / 8;
  const plan = [];
  for (let f = 0; f < 8; f++) {
    for (let s = 0; s < 4; s++) {
      plan.push({ f, s, balcony: ['alu', 'alu', 'wood', 'open', 'brick', 'alu'][(Math.random() * 6) | 0], ac: Math.random() < 0.35, dish: Math.random() < 0.12, lit: Math.random() < 0.32, litB: Math.random() < 0.2 });
    }
  }
  const map = canvasTex(W, H, (g) => {
    g.fillStyle = walls[variant % 4];
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 5000, () => `rgba(0,0,0,${Math.random() * 0.06})`, 3);
    for (const u of plan) {
      const x = u.s * sw, y = u.f * fh;
      // фуги между панелите
      g.fillStyle = 'rgba(40,38,35,0.45)';
      g.fillRect(x, y, sw, 2);
      g.fillRect(x, y, 2, fh);
      // прозорец
      g.fillStyle = '#f0efe9';
      g.fillRect(x + 10, y + 16, 40, 30);
      g.fillStyle = '#2a333b';
      g.fillRect(x + 13, y + 19, 16, 24);
      g.fillRect(x + 31, y + 19, 16, 24);
      // балкон
      const bx = x + 60, bw = sw - 66;
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(bx, y + 8, bw, fh - 8);
      if (u.balcony === 'open') {
        g.fillStyle = '#1d1d20';
        g.fillRect(bx + 2, y + 10, bw - 4, fh - 26);
        for (let k = 0; k < 6; k++) {
          g.fillStyle = ['#c0392b', '#2980b9', '#f1c40f', '#ecf0f1', '#8e44ad'][(Math.random() * 5) | 0];
          g.fillRect(bx + 6 + k * 8, y + 22, 5, 8);
        }
        g.fillStyle = '#7d7f82';
        for (let k = 0; k < bw; k += 6) g.fillRect(bx + k, y + fh - 20, 2, 14);
      } else if (u.balcony === 'brick') {
        g.fillStyle = '#a5643f';
        g.fillRect(bx + 2, y + 10, bw - 4, fh - 12);
        g.fillStyle = '#2a333b';
        g.fillRect(bx + 14, y + 16, bw - 28, 18);
      } else {
        const frame = u.balcony === 'wood' ? '#6b4426' : '#e9e9e4';
        g.fillStyle = frame;
        g.fillRect(bx + 2, y + 10, bw - 4, fh - 12);
        g.fillStyle = '#34414b';
        for (let k = 0; k < 3; k++) g.fillRect(bx + 5 + k * ((bw - 10) / 3), y + 13, (bw - 10) / 3 - 3, 28);
        g.fillStyle = frame;
        g.fillRect(bx + 2, y + 42, bw - 4, 2);
      }
      // плоча на балкона
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(bx - 2, y + fh - 4, bw + 4, 4);
      if (u.ac) {
        g.fillStyle = '#ecece8';
        g.fillRect(x + 18, y + 49, 16, 11);
        g.fillStyle = '#9c9c98';
        g.beginPath();
        g.arc(x + 26, y + 54.5, 4, 0, 7);
        g.fill();
      }
      if (u.dish) {
        g.fillStyle = '#d8d8d4';
        g.beginPath();
        g.ellipse(bx + bw - 10, y + 20, 7, 9, 0.4, 0, 7);
        g.fill();
      }
    }
  });
  const lit = canvasTex(W, H, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    for (const u of plan) {
      const x = u.s * sw, y = u.f * fh;
      if (u.lit) {
        g.fillStyle = Math.random() < 0.75 ? `rgba(255,205,140,${0.6 + Math.random() * 0.4})` : `rgba(190,215,255,${0.5 + Math.random() * 0.4})`;
        g.fillRect(x + 13, y + 19, 34, 24);
      }
      if (u.litB && u.balcony !== 'open' && u.balcony !== 'brick') {
        g.fillStyle = `rgba(255,190,120,${0.4 + Math.random() * 0.4})`;
        g.fillRect(x + 65, y + 13, sw - 76, 28);
      }
    }
  });
  map.anisotropy = lit.anisotropy = 4;
  return { map, lit };
}

function signTexture(route, dests) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#0d6a3b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2f2ee';
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f2f2ee';
    g.font = '600 44px "Fira Sans Condensed", Arial, sans-serif';
    g.textBaseline = 'middle';
    dests.forEach((d, i) => {
      const y = 82 + i * 92;
      g.textAlign = 'left';
      g.fillText(d.name, 40, y, 330);
      g.textAlign = 'right';
      g.fillText(String(d.km), w - 40, y);
    });
    g.fillStyle = '#f2f2ee';
    g.fillRect(380, h / 2 - 2, 0, 4);
  }, false);
}

/* ---------- Свят ---------- */
export class World {
  constructor(scene, renderer, mapId, opts = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.id = mapId;
    // копие на темата, за да може дъждът да я промени
    const base = THEMES[mapId];
    const T = (this.theme = { ...base, road: { ...base.road }, hdri: { ...base.hdri }, fog: [...base.fog] });
    if (opts.rain && T.weather !== 'snow') {
      T.weather = 'rain';
      T.rainy = true;
      T.road.wet = true;
      T.exposure *= 0.85;
      T.fog[1] *= T.night ? 1.2 : 1.8;
      T.hdri.bg *= 0.65;
      if (T.hdri.sunI) T.hdri.sunI *= 0.3;
    } else if (!opts.rain && T.weather === 'rain') {
      T.weather = null;
    }
    this.quality = opts.quality || 'high';
    this.twoWay = !!opts.twoWay;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.scrollers = [];
    this.time = 0;

    this.buildSky();
    this.buildLights();
    this.buildRoad();
    this.buildGround();
    this.scenery = new Scenery(this.root, NEAR, FAR);
    this.buildBarriers();
    this.buildProps();
    this.buildBackdrop();
    if (this.theme.weather) this.buildWeather(this.theme.weather);
    this.checkpoints = [];
  }

  get night() {
    return !!this.theme.night;
  }

  /* Небе и осветление от HDRI снимка */
  buildSky() {
    const T = this.theme;
    this.scene.fog = new THREE.FogExp2(T.fog[0], T.fog[1]);
    this.renderer.toneMappingExposure = T.exposure;
    this.scene.background = new THREE.Color(T.fog[0]);
    this.ready = loadHDR(T.hdri.id).then((tex) => {
      if (this.disposed) return;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      this.hdr = tex;
      const info = analyzeHDR(tex);
      // Завъртаме небето така, че слънцето да е там, където искаме спрямо пътя.
      let rot = 0;
      if (T.hdri.sun) {
        const want = Math.atan2(T.hdri.sun[1], T.hdri.sun[0]);
        const have = Math.atan2(info.sun.z, info.sun.x);
        rot = have - want;
      }
      const e = new THREE.Euler(0, rot, 0);
      this.scene.background = tex;
      this.scene.backgroundIntensity = T.hdri.bg;
      this.scene.backgroundRotation.copy(e);
      this.scene.environmentRotation.copy(e);
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.env = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
      this.scene.environment = this.env;
      this.scene.environmentIntensity = T.night ? 0.9 : 1;
      // Мъглата е с цвета на хоризонта, за да се слива с небето.
      if (!T.night) {
        const f = this.scene.fog.color.setRGB(info.horizon[0], info.horizon[1], info.horizon[2]).multiplyScalar(T.hdri.bg);
        if (T.rainy) f.lerp(new THREE.Color(0.42, 0.44, 0.47), 0.6);
        // много ярък хоризонт (залез) избелва всичко; ограничаваме яркостта на мъглата
        const lum = 0.2126 * f.r + 0.7152 * f.g + 0.0722 * f.b;
        if (lum > (T.fogMax || 1.1)) f.multiplyScalar((T.fogMax || 1.1) / lum);
      }
      if (this.backdropFog) this.tintBackdrop(this.scene.fog.color);
      if (this.sun) {
        this.sunDir = info.sun.clone().applyEuler(e);
        if (this.sunDir.y < 0.12) this.sunDir.y = 0.12;
        this.sunDir.normalize();
        this.sun.color.setRGB(info.sunColor[0], info.sunColor[1], info.sunColor[2]);
        this.sun.intensity = T.hdri.sunI;
      }
    });
  }

  buildLights() {
    const T = this.theme;
    this.hemi = new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]);
    this.root.add(this.hemi);
    if (T.sun) {
      const sun = new THREE.DirectionalLight(0xffffff, 0);
      const sz = this.quality === 'high' ? 4096 : 2048;
      sun.castShadow = this.quality !== 'low';
      sun.shadow.mapSize.set(sz, sz);
      const c = sun.shadow.camera;
      c.left = -30;
      c.right = 30;
      c.top = 30;
      c.bottom = -30;
      c.near = 1;
      c.far = 260;
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.035;
      sun.shadow.radius = 3;
      this.sun = sun;
      this.sunDir = new THREE.Vector3(-0.5, 0.6, 0.3).normalize();
      this.root.add(sun, sun.target);
    }
  }

  buildRoad() {
    // Асфалтът е снимка (PBR), а маркировката е отделен прозрачен слой отгоре.
    const T = this.theme;
    const wet = T.road.wet;
    const a = pbr('asphalt_02', this.aniso, 17 / 5.5, ROAD_LEN / 5.5);
    this.scrollers.push({ tex: a.list, tile: 5.5 });
    this.roadMat = new THREE.MeshStandardMaterial({
      map: a.map, normalMap: a.normalMap, roughnessMap: a.roughnessMap,
      color: new THREE.Color(T.road.tint || 0x8c8c8c), roughness: wet ? 0.45 : 1, metalness: wet ? 0.15 : 0,
      normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: wet ? 1.4 : 0.7,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(17, ROAD_LEN).rotateX(-Math.PI / 2), this.roadMat);
    road.position.set(0, 0, ROAD_Z);
    road.receiveShadow = true;
    this.root.add(road);

    this.lineTex = roadTexture(T, this.twoWay);
    this.lineTex.anisotropy = this.aniso;
    this.lineMat = new THREE.MeshStandardMaterial({ map: this.lineTex, transparent: true, roughness: wet ? 0.35 : 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const lines = new THREE.Mesh(new THREE.PlaneGeometry(17, ROAD_LEN).rotateX(-Math.PI / 2), this.lineMat);
    lines.position.set(0, 0.004, ROAD_Z);
    lines.receiveShadow = true;
    lines.renderOrder = 1;
    this.root.add(lines);
  }

  setTwoWay(on) {
    if (this.twoWay === on) return;
    this.twoWay = on;
    const off = this.lineTex.offset.y;
    this.lineTex.dispose();
    this.lineTex = roadTexture(this.theme, on);
    this.lineTex.anisotropy = this.aniso;
    this.lineTex.offset.y = off;
    this.lineMat.map = this.lineTex;
    this.lineMat.needsUpdate = true;
  }

  buildGround() {
    const T = this.theme;
    [-1, 1].forEach((s, i) => {
      const kind = T.ground[i];
      const w = T.water && s < 0 ? 40 : 900;
      let mat, tile;
      if (kind === 'sand' || kind === 'rocky' || kind === 'concrete') {
        tile = kind === 'concrete' ? 4 : kind === 'rocky' ? 14 : 6;
        const id = kind === 'sand' ? 'aerial_beach_01' : kind === 'rocky' ? 'aerial_rocks_02' : 'concrete_pavement';
        const p = pbr(id, this.aniso, w / tile, ROAD_LEN / tile);
        this.scrollers.push({ tex: p.list, tile });
        const tint = kind === 'sand' ? (T.sandTint || 0xffe2c4) : 0xffffff;
        mat = new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, color: tint, roughness: T.road.wet && kind === 'concrete' ? 0.55 : 1 });
      } else {
        tile = 8;
        const tex = groundTexture(kind);
        tex.repeat.set(w / tile, ROAD_LEN / tile);
        tex.anisotropy = this.aniso;
        this.scrollers.push({ tex: [tex], tile });
        mat = new THREE.MeshStandardMaterial({ map: tex, roughness: kind === 'snow' ? 0.7 : 0.95, color: kind === 'snow' ? 0xffffff : 0xdddddd });
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ROAD_LEN).rotateX(-Math.PI / 2), mat);
      m.position.set(s * (8.5 + w / 2), -0.02, ROAD_Z);
      m.receiveShadow = true;
      this.root.add(m);
    });
    if (T.water) {
      const n = canvasTex(256, 256, (g, w, h) => {
        const img = g.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = Math.sin((x / w) * Math.PI * 8 + Math.sin((y / h) * Math.PI * 4) * 1.5) + 0.5 * Math.sin((x / w) * Math.PI * 22 + (y / h) * Math.PI * 6);
            const b = Math.sin((y / h) * Math.PI * 10 + Math.sin((x / w) * Math.PI * 6) * 1.2) + 0.5 * Math.sin((y / h) * Math.PI * 26 - (x / w) * Math.PI * 4);
            const i = (y * w + x) * 4;
            img.data[i] = 128 + a * 35;
            img.data[i + 1] = 128 + b * 35;
            img.data[i + 2] = 255;
            img.data[i + 3] = 255;
          }
        }
        g.putImageData(img, 0, 0);
      });
      n.colorSpace = THREE.NoColorSpace;
      n.repeat.set(80, 80);
      this.waterTex = n;
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 1600).rotateX(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: 0x0e3a52, roughness: 0.06, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.08 })
      );
      water.position.set(-48.5 - 700, -0.6, -200);
      this.root.add(water);
      const bp = pbr('aerial_beach_01', this.aniso, 30 / 6, 1600 / 6);
      this.scrollers.push({ tex: bp.list, tile: 6 });
      const beach = new THREE.Mesh(new THREE.PlaneGeometry(30, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: bp.map, normalMap: bp.normalMap, roughnessMap: bp.roughnessMap, color: 0xfff0dc }));
      beach.position.set(-48.5 - 10, -0.35, -200);
      beach.receiveShadow = true;
      this.root.add(beach);
    }
  }

  buildBarriers() {
    const T = this.theme;
    const X = 8.8;
    if (T.barrier === 'guardrail') {
      // Мантинела от 4-метрови парчета (греда + стълбче). Счупено парче изчезва, докато не се рециклира.
      const beam = new THREE.BoxGeometry(0.06, 0.32, 4.02).translate(0, 0.62, 0);
      const geo = mergeGeometries([PROPS.railpost().translate(0.1, 0, 0), paintGeo(beam, '#a9adb3')]);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.38 });
      const n = Math.floor((NEAR - FAR) / 4);
      this.scenery.add(geo, mat, n * 2, (it, i) => {
        it.side = i % 2 ? 1 : -1;
        it.x = it.side * X;
        it.ry = it.side > 0 ? 0 : Math.PI;
        it.s = 1;
        it.i = i;
        it.broken = false;
      }, { regular: true, cast: this.quality !== 'low' });
      this.railKind = this.scenery.kinds[this.scenery.kinds.length - 1];
    } else if (T.barrier === 'concrete') {
      const sh = new THREE.Shape([[-0.3, 0], [0.3, 0], [0.12, 0.25], [0.09, 0.85], [-0.09, 0.85], [-0.12, 0.25]].map((p) => new THREE.Vector2(p[0], p[1])));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: ROAD_LEN, bevelEnabled: false });
      const mat = new THREE.MeshStandardMaterial({ color: 0x8d8b86, roughness: 0.9 });
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(s * X, 0, ROAD_Z + ROAD_LEN / 2);
        m.rotation.y = Math.PI;
        m.receiveShadow = true;
        this.root.add(m);
      }
    }
    // Крайпътни стълбчета
    const dg = PROPS.delineator();
    const dm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const off = T.barrier ? 9.4 : 8.9;
    this.scenery.add(dg, dm, Math.floor((NEAR - FAR) / 50) * 2, (it, i) => {
      it.x = (i % 2 ? 1 : -1) * off;
    }, { regular: true, cast: false });
  }

  buildProps() {
    const T = this.theme;
    const mul = this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    const geos = {
      tree: () => TREES.tree(), poplar: () => TREES.poplar(), cypress: () => TREES.cypress(), bush: () => TREES.bush(),
      pineSnow: () => TREES.pine(true), palm: () => PROPS.palm(), cactus: () => PROPS.cactus(),
      rock: () => PROPS.rock(), rockSand: () => PROPS.rock('#a77a55'), redrock: () => PROPS.redrock(),
      snowbank: () => PROPS.snowbank(), house: () => PROPS.house(), pole: () => PROPS.pole(),
    };
    for (const [kind, count, xMin, xMax, where, regular] of T.props) {
      const n = Math.max(2, Math.round(count * (regular ? 1 : mul)));
      const big = kind === 'house' || kind === 'redrock';
      this.scenery.add(geos[kind](), mat, n, (it) => {
        const s = where === 'L' ? -1 : where === 'R' ? 1 : side();
        it.x = s * rand(xMin, xMax);
        it.ry = kind === 'house' ? (Math.random() < 0.5 ? 0 : Math.PI / 2) + rand(-0.15, 0.15) : Math.random() * 6.28;
        it.s = kind === 'pole' ? 1 : big ? rand(0.8, 1.4) : rand(0.75, 1.3);
        it.sv = kind === 'redrock' ? rand(0.6, 2.2) : null;
        it.y = kind === 'snowbank' ? -0.1 : 0;
        if (kind === 'pole') it.ry = 0;
      }, {
        regular: !!regular,
        cast: this.quality === 'high' && kind !== 'snowbank' && kind !== 'bush',
        tint: (it, c) => c.setHSL(0, 0, 0.82 + Math.random() * 0.2),
      });
      // радиус за удар при каране извън пътя (храстите и снегът само забавят)
      Object.assign(this.scenery.kinds[this.scenery.kinds.length - 1], { name: kind, radius: OBSTACLE[kind] || 0 });
    }
    if (T.city) this.buildCity();
    this.buildSigns();
    this.buildPotholes();
  }

  /* Нощен град: сгради, лампи и светлини върху мокрия асфалт */
  buildCity() {
    const winTex = [0, 1, 2].map(() =>
      canvasTex(128, 256, (g, w, h) => {
        g.fillStyle = '#16161a';
        g.fillRect(0, 0, w, h);
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 4; c++) {
            const lit = Math.random() < 0.3;
            g.fillStyle = lit ? (Math.random() < 0.7 ? '#f3d29a' : '#dfe7ef') : '#25252b';
            g.globalAlpha = lit ? 0.6 + Math.random() * 0.4 : 1;
            g.fillRect(c * 32 + 5, r * 32 + 8, 22, 17);
          }
        }
        g.globalAlpha = 1;
      })
    );
    const panels = [0, 1, 2, 3].map((v) => panelTextures(v));
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const shopMats = [0xffe2b0, 0xbfe0ff, 0xffc0a0, 0xe0ffd0].map((c) => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 1.3 }));
    const shopGeo = new THREE.BoxGeometry(0.2, 2.4, 1).translate(0, 1.6, 0);
    for (let i = 0; i < (this.quality === 'low' ? 40 : 70); i++) {
      // две трети са панелки, останалите са офис сгради
      const panel = i % 3 !== 0;
      const src = panel ? panels[i % 4] : { map: winTex[i % 3], lit: winTex[i % 3] };
      const map = src.map.clone();
      const lit = src.lit === src.map ? map : src.lit.clone();
      map.needsUpdate = lit.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: panel ? 1.2 : 0.9, color: panel ? 0xffffff : 0x8a8a90, roughness: 0.85, metalness: panel ? 0 : 0.3 });
      const g = new THREE.Group();
      const body = new THREE.Mesh(box, mat);
      const shop = new THREE.Mesh(shopGeo, shopMats[i % shopMats.length]);
      g.add(body, shop);
      this.scenery.addObject(g, (it) => {
        const s = side();
        let w, d, h;
        if (panel) {
          // панелен блок: дълъг по пътя, 8–16 етажа по 2,8 м
          w = rand(11, 13);
          d = rand(28, 56);
          h = Math.round(rand(8, 16)) * 2.8;
          map.repeat.set(Math.max(1, Math.round(d / 15)), h / 22.4);
        } else {
          w = rand(10, 22);
          d = rand(10, 20);
          h = rand(14, 70) * (Math.random() < 0.15 ? 1.6 : 1);
          map.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 8)), Math.max(1, Math.round(h / 16)));
        }
        lit.repeat.copy(map.repeat);
        g.position.x = s * (14 + w / 2 + rand(0, 4));
        body.scale.set(w, h, d);
        shop.visible = !panel && Math.random() < 0.7;
        shop.position.x = -s * (w / 2 + 0.11);
        shop.scale.z = d * 0.7;
      });
    }
    // Улични лампи
    const lampGeo = PROPS.lamp();
    const lampMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 });
    const n = Math.floor((NEAR - FAR) / 32);
    this.scenery.add(lampGeo, lampMat, n * 2, (it, i) => {
      const s = i % 2 ? 1 : -1;
      it.x = s * 9.6;
      it.ry = s > 0 ? 0 : Math.PI;
    }, { regular: true });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: new THREE.Color(1, 0.6, 0.25), emissiveIntensity: 6 });
    const headGeo = new THREE.BoxGeometry(0.9, 0.12, 0.35).translate(-1.8, 8.82, 0);
    this.scenery.add(headGeo, headMat, n * 2, (it, i) => {
      const s = i % 2 ? 1 : -1;
      it.x = s * 9.6;
      it.ry = s > 0 ? 0 : Math.PI;
    }, { regular: true, cast: false });
    // Отражения на лампите в мокрия асфалт
    const pool = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,170,90,0.9)');
      gr.addColorStop(1, 'rgba(255,140,60,0)');
      g.save();
      g.scale(1, h / w);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
      g.restore();
    }, false);
    const poolMat = new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
    const poolGeo = new THREE.PlaneGeometry(2.6, 16).rotateX(-Math.PI / 2).translate(0, 0.02, 6);
    this.scenery.add(poolGeo, poolMat, n * 2, (it, i) => {
      const s = i % 2 ? 1 : -1;
      it.x = s * 7.6;
    }, { regular: true, cast: false });
  }

  buildSigns() {
    const T = this.theme;
    const post = new THREE.MeshStandardMaterial({ color: 0x8e9298, metalness: 0.7, roughness: 0.4 });
    const back = new THREE.MeshStandardMaterial({ color: 0x6c7076, metalness: 0.5, roughness: 0.5 });
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      for (const sx of [-1.4, 1.4]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.6, 8), post);
        p.position.set(sx, 2.3, 0);
        p.castShadow = true;
        g.add(p);
      }
      const boardMat = new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: 0xffffff, emissiveIntensity: T.night ? 0.25 : 0 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 0.08), [back, back, back, back, boardMat, back]);
      board.position.y = 3.7;
      board.castShadow = true;
      g.add(board);
      const it = this.scenery.addObject(g, (it) => {
        g.position.x = 11.5;
        const pick = [...T.signs].sort(() => Math.random() - 0.5).slice(0, 2);
        const km = [3 + ((Math.random() * 20) | 0), 25 + ((Math.random() * 90) | 0)];
        boardMat.map?.dispose();
        boardMat.map = signTexture('', pick.map((n, j) => ({ name: n, km: km[j] })));
        boardMat.emissiveMap = T.night ? boardMat.map : null;
        boardMat.needsUpdate = true;
      }, FAR + (i + 0.5) * ((NEAR - FAR) / 2));
      it.extra = 10;
    }
  }

  /* Фон: хълмове, планини, скали или силует на града */
  buildBackdrop() {
    const B = this.theme.backdrop;
    if (B.kind === 'skyline') {
      const tex = canvasTex(2048, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        let x = 0;
        while (x < w) {
          const bw = 20 + Math.random() * 70;
          const bh = 40 + Math.pow(Math.random(), 1.6) * 200;
          g.fillStyle = '#0d0d11';
          g.fillRect(x, h - bh, bw, bh);
          for (let y = h - bh + 6; y < h - 4; y += 7) for (let xx = x + 4; xx < x + bw - 4; xx += 6) if (Math.random() < 0.12) {
            g.fillStyle = Math.random() < 0.7 ? 'rgba(240,200,140,0.7)' : 'rgba(200,220,240,0.6)';
            g.fillRect(xx, y, 2, 3);
          }
          if (Math.random() < 0.08) {
            g.fillStyle = 'rgba(255,40,40,0.9)';
            g.fillRect(x + bw / 2, h - bh - 4, 3, 3);
          }
          x += bw + Math.random() * 4;
        }
      });
      tex.repeat.set(3, 1);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(800, 800, 220, 64, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
      m.position.y = 85;
      this.backdrop = m;
      this.root.add(m);
      return;
    }
    const seg = 360, R = 760;
    const pos = [], cBase = [], cK = [], idx = [];
    const base = new THREE.Color(B.color);
    const fog = new THREE.Color(this.theme.fog[0]);
    const snow = new THREE.Color('#f1f4f8');
    const ph = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
    const heightAt = (a) => {
      let n = Math.sin(a * 3 + ph[0]) * 0.5 + Math.sin(a * 7 + ph[1]) * 0.3 + Math.sin(a * 17 + ph[2]) * 0.2 + Math.sin(a * 41) * 0.08;
      n = (n + 1) / 2;
      let h = B.height[0] + n * (B.height[1] - B.height[0]);
      if (B.kind === 'mesas') h = Math.round(h / 45) * 45 + 10;
      return h;
    };
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      let h = heightAt(a);
      if (B.half && x < 0) h = 0;
      // три реда върхове: основа, снежна линия, връх
      const hs = B.snow ? Math.max(0, h - Math.max(20, (h - B.height[0] * 0.8) * 0.45)) : h * 0.6;
      pos.push(x, -20, z, x * 0.99, hs, z * 0.99, x * 0.98, h, z * 0.98);
      const fogK = B.kind === 'mountains' ? 0.4 : 0.55;
      const snowK = B.snow ? THREE.MathUtils.smoothstep(h, B.height[0], B.height[0] + (B.height[1] - B.height[0]) * 0.6) : 0;
      const c2 = base.clone().multiplyScalar(1.05).lerp(snow, snowK);
      cBase.push(base.r * 0.85, base.g * 0.85, base.b * 0.85, base.r, base.g, base.b, c2.r, c2.g, c2.b);
      cK.push(fogK + 0.1, fogK, fogK);
      if (i < seg) {
        const k = i * 3;
        idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(cBase.length), 3));
    geo.setIndex(idx);
    this.backdropData = { cBase, cK, attr: geo.attributes.color };
    this.backdropFog = true;
    this.tintBackdrop(fog);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    this.backdrop = m;
    this.root.add(m);
  }

  // Далечните планини поемат цвета на мъглата, за да изглеждат в атмосферата.
  tintBackdrop(fog) {
    const { cBase, cK, attr } = this.backdropData;
    for (let i = 0; i < cK.length; i++) {
      const k = cK[i];
      attr.setXYZ(i, cBase[i * 3] + (fog.r - cBase[i * 3]) * k, cBase[i * 3 + 1] + (fog.g - cBase[i * 3 + 1]) * k, cBase[i * 3 + 2] + (fog.b - cBase[i * 3 + 2]) * k);
    }
    attr.needsUpdate = true;
  }

  buildWeather(kind) {
    const n = this.quality === 'low' ? 700 : 1600;
    this.weather = { kind, n, data: new Float32Array(n * 3) };
    const d = this.weather.data;
    for (let i = 0; i < n; i++) {
      d[i * 3] = rand(-25, 25);
      d[i * 3 + 1] = rand(0, 18);
      d[i * 3 + 2] = rand(-60, 12);
    }
    const geo = new THREE.BufferGeometry();
    if (kind === 'rain') {
      this.weather.pos = new Float32Array(n * 6);
      geo.setAttribute('position', new THREE.BufferAttribute(this.weather.pos, 3).setUsage(THREE.DynamicDrawUsage));
      this.weather.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8a93a0, transparent: true, opacity: 0.22, depthWrite: false }));
    } else {
      this.weather.pos = new Float32Array(n * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(this.weather.pos, 3).setUsage(THREE.DynamicDrawUsage));
      this.weather.mesh = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false }));
    }
    this.weather.mesh.frustumCulled = false;
    this.root.add(this.weather.mesh);
  }

  updateWeather(dt, speed, cam) {
    const W = this.weather;
    if (!W) return;
    const d = W.data;
    const rain = W.kind === 'rain';
    const fall = rain ? 22 : 2.2;
    for (let i = 0; i < W.n; i++) {
      const j = i * 3;
      d[j + 1] -= fall * dt;
      d[j + 2] += speed * dt;
      if (!rain) d[j] += Math.sin(this.time * 0.8 + i) * 0.6 * dt;
      if (d[j + 1] < 0 || d[j + 2] > 12) {
        d[j] = rand(-25, 25);
        d[j + 1] = rand(8, 18);
        d[j + 2] = rand(-60, 0);
      }
      const x = cam.x + d[j], y = d[j + 1], z = d[j + 2];
      if (rain) {
        const k = i * 6;
        W.pos[k] = x;
        W.pos[k + 1] = y;
        W.pos[k + 2] = z;
        W.pos[k + 3] = x;
        W.pos[k + 4] = y + 0.32;
        W.pos[k + 5] = z - speed * 0.006;
      } else {
        W.pos[j] = x;
        W.pos[j + 1] = y;
        W.pos[j + 2] = z;
      }
    }
    W.mesh.geometry.attributes.position.needsUpdate = true;
  }

  /* Контролна точка за режима срещу времето */
  addCheckpoint(z) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.35 });
    for (const sx of [-9.4, 9.4]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7, 0.35), mat);
      p.position.set(sx, 3.5, 0);
      p.castShadow = true;
      g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.5, 0.5), mat);
    beam.position.y = 6.8;
    g.add(beam);
    const tex = canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#0d6a3b';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#f2f2ee';
      c.lineWidth = 6;
      c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#f2f2ee';
      c.font = '700 64px "Fira Sans Condensed", Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('КОНТРОЛНА ТОЧКА', w / 2, h / 2 + 2);
    }, false);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(12, 1.5, 0.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: this.night ? 0.4 : 0 }));
    sign.position.set(0, 6.0, 0.3);
    g.add(sign);
    g.position.z = z - this.scenery.group.position.z;
    this.scenery.group.add(g);
    this.checkpoints.push(g);
    return g;
  }

  /* Дупки: българската класика. main.js проверява дали гумите минават през тях. */
  buildPotholes() {
    const n = { tracia: 14, rila: 12, coast: 9, desert: 6, city: 7 }[this.id] || 8;
    const tex = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.translate(w / 2, h / 2);
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2, r = 44 + Math.random() * 16;
        i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8);
      }
      g.closePath();
      g.fillStyle = 'rgba(60,56,52,0.9)';
      g.fill();
      g.scale(0.75, 0.75);
      g.fillStyle = 'rgba(14,13,12,0.95)';
      g.fill();
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(${90 + Math.random() * 60},${85 + Math.random() * 50},${80 + Math.random() * 40},0.9)`;
        g.fillRect((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 100, 3 + Math.random() * 4, 3 + Math.random() * 4);
      }
    }, false);
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: this.theme.road.wet ? 0.15 : 0.9, polygonOffset: true, polygonOffsetFactor: -3 });
    const geo = new THREE.PlaneGeometry(1.5, 1.2).rotateX(-Math.PI / 2).translate(0, 0.008, 0);
    const mesh = this.scenery.add(geo, mat, n, (it) => {
      it.x = LANES[(Math.random() * 4) | 0] + (Math.random() < 0.5 ? -0.85 : 0.85) + rand(-0.15, 0.15);
      it.ry = Math.random() * Math.PI;
      it.s = rand(0.8, 1.25);
      it.hit = false;
    }, { cast: false });
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    this.potholes = this.scenery.kinds[this.scenery.kinds.length - 1].items;
  }

  // Радар за скорост вдясно от пътя
  addRadar(z) {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.2, 10), metal);
    pole.position.set(10.2, 2.6, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), metal);
    arm.position.set(9.2, 5.1, 0);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.75), new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.5 }));
    cam.position.set(8.25, 4.85, 0);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.5 }));
    lens.position.set(8.25, 4.85, -0.4);
    const tex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#f2f2ee';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1b4fa0';
      c.fillRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#f2f2ee';
      c.fillRect(60, 95, 120, 75);
      c.beginPath();
      c.arc(120, 132, 26, 0, 7);
      c.fillStyle = '#1b4fa0';
      c.fill();
      c.fillStyle = '#f2f2ee';
      c.font = '700 40px "Fira Sans Condensed", Arial';
      c.textAlign = 'center';
      c.fillText('РАДАР', w / 2, 225);
    }, false);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.05), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    sign.position.set(10.2, 3.6, -0.12);
    for (const m of [pole, arm, cam, sign]) m.castShadow = true;
    g.add(pole, arm, cam, lens, sign);
    g.position.z = z - this.scenery.group.position.z;
    this.scenery.group.add(g);
    this.checkpoints.push(g);
    return g;
  }

  // Смяна на качеството на живо, без да се строи картата наново
  setQuality(q) {
    this.quality = q;
    if (this.sun) {
      const sz = q === 'high' ? 4096 : 2048;
      this.sun.castShadow = q !== 'low';
      if (this.sun.shadow.mapSize.x !== sz) {
        this.sun.shadow.mapSize.set(sz, sz);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
    }
    for (const k of this.scenery.kinds) {
      if (!k.name) continue;
      const cast = q === 'high' && k.name !== 'snowbank' && k.name !== 'bush';
      for (const m of k.meshes) m.castShadow = cast;
    }
    if (this.railKind) for (const m of this.railKind.meshes) m.castShadow = q !== 'low';
  }

  /* ---------- Извън пътя ---------- */
  // Парчето мантинела от дадената страна при z (координата спрямо играча), ако не е счупено
  railAt(side, z) {
    if (!this.railKind) return null;
    const gz = this.scenery.group.position.z;
    for (const it of this.railKind.items) if (it.side === side && !it.broken && Math.abs(it.z + gz - z) < 2.2) return it;
    return null;
  }

  breakRail(it) {
    it.broken = true;
    it.s = 0.0001;
    this.scenery.write(this.railKind, it.i);
    for (const m of this.railKind.meshes) m.instanceMatrix.needsUpdate = true;
  }

  // Дърво, скала, къща или стълб, в които се удряш
  obstacleAt(x, halfW, halfL) {
    const gz = this.scenery.group.position.z;
    for (const k of this.scenery.kinds) {
      if (!k.radius) continue;
      for (const it of k.items) {
        const r = k.radius * it.s;
        const z = it.z + gz;
        // връща нещо като кола, за да може crash/bump да работят с него
        if (Math.abs(z) < r + halfL && Math.abs(it.x - x) < r + halfW) return { x: it.x, z, kind: k.name, wrecked: false, spinV: 0, speed: 0, halfW: r, halfL: r, obstacle: true };
      }
    }
    return null;
  }

  get offroadDust() {
    const g = this.theme.ground[1];
    return g === 'snow' ? [0.9, 0.92, 0.95] : g === 'sand' ? [0.78, 0.58, 0.4] : g === 'concrete' ? [0.5, 0.5, 0.5] : [0.42, 0.38, 0.26];
  }

  checkpointZ(g) {
    return g.position.z + this.scenery.group.position.z;
  }

  removeCheckpoint(g) {
    this.scenery.group.remove(g);
    this.checkpoints = this.checkpoints.filter((c) => c !== g);
  }

  clearCheckpoints() {
    for (const g of [...this.checkpoints]) this.removeCheckpoint(g);
  }

  update(dt, speed, camera, playerX) {
    this.time += dt;
    const d = speed * dt;
    this.lineTex.offset.y = (this.lineTex.offset.y + d / TILE) % 1000;
    for (const s of this.scrollers) for (const t of s.tex) t.offset.y = (t.offset.y + d / s.tile) % 1000;
    if (this.waterTex) {
      this.waterTex.offset.x += dt * 0.01;
      this.waterTex.offset.y = (this.waterTex.offset.y + d / 23.3 + dt * 0.02) % 1000;
    }
    this.scenery.update(d);
    for (const g of [...this.checkpoints]) if (this.checkpointZ(g) > 60) this.removeCheckpoint(g);
    if (camera) {
      if (this.backdrop) this.backdrop.position.x = camera.position.x;
      this.updateWeather(dt, speed, camera.position);
    }
    if (this.sun) {
      this.sun.position.set(playerX + this.sunDir.x * 120, this.sunDir.y * 120, -12 + this.sunDir.z * 120);
      this.sun.target.position.set(playerX, 0, -12);
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) m[k]?.dispose?.();
        m.dispose();
      }
    });
    this.disposed = true;
    this.env?.dispose();
    this.hdr?.dispose();
    this.scene.environment = null;
    this.scene.background = null;
  }
}
