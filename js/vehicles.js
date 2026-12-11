import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

/* ---------- Профили на каросериите ----------
   x е по дължината (+ напред), y е височината. В света предницата гледа към -z.
   L дължина, W ширина, r радиус на гумата, xf/xr предна/задна ос,
   c долен праг, hn горен ръб на носа, hb задния край на капака (пояс),
   hr покрив, hd задния капак, xw основа на предното стъкло,
   xrf/xrr начало/край на покрива, xrw основа на задното стъкло, bp B-колона. */
export const SPECS = {
  hatch:  { L: 4.05, W: 1.76, r: 0.31, xf: 1.3, xr: -1.22, c: 0.3, hn: 0.78, hb: 0.94, hr: 1.47, hd: 1.0, xw: 0.85, xrf: 0.12, xrr: -1.6, xrw: -1.88, bp: -0.38, tumble: 0.16 },
  sedan:  { L: 4.7, W: 1.83, r: 0.33, xf: 1.45, xr: -1.38, c: 0.32, hn: 0.76, hb: 0.95, hr: 1.44, hd: 1.02, xw: 1.0, xrf: 0.26, xrr: -0.95, xrw: -1.62, bp: -0.3, tumble: 0.15 },
  wagon:  { L: 4.8, W: 1.84, r: 0.33, xf: 1.5, xr: -1.42, c: 0.32, hn: 0.76, hb: 0.96, hr: 1.48, hd: 1.0, xw: 1.05, xrf: 0.3, xrr: -2.05, xrw: -2.26, bp: -0.25, tumble: 0.14, rails: true },
  suv:    { L: 4.75, W: 1.95, r: 0.39, xf: 1.5, xr: -1.45, c: 0.45, hn: 1.0, hb: 1.15, hr: 1.8, hd: 1.2, xw: 1.12, xrf: 0.45, xrr: -1.98, xrw: -2.22, bp: -0.22, tumble: 0.12, rails: true },
  van:    { L: 5.1, W: 1.98, r: 0.36, xf: 1.78, xr: -1.6, c: 0.38, hn: 0.98, hb: 1.15, hr: 2.15, hd: 2.0, xw: 1.6, xrf: 1.0, xrr: -2.42, xrw: -2.5, bp: 0.45, tumble: 0.06, frontOnly: true },
  pickup: { L: 5.3, W: 1.95, r: 0.4, xf: 1.75, xr: -1.6, c: 0.45, hn: 1.05, hb: 1.2, hr: 1.86, hd: 1.24, xw: 1.25, xrf: 0.66, xrr: -0.48, xrw: -0.58, bp: 0.08, tumble: 0.1, bed: true },
  muscle: { L: 4.85, W: 1.92, r: 0.36, xf: 1.6, xr: -1.42, c: 0.3, hn: 0.82, hb: 0.92, hr: 1.32, hd: 0.98, xw: 0.45, xrf: -0.3, xrr: -0.95, xrw: -1.95, bp: null, tumble: 0.17, exhaust: true, round: true },
  sport:  { L: 4.5, W: 1.88, r: 0.35, xf: 1.38, xr: -1.3, c: 0.27, hn: 0.66, hb: 0.84, hr: 1.25, hd: 0.9, xw: 0.72, xrf: 0.0, xrr: -0.62, xrw: -1.98, bp: null, tumble: 0.22, exhaust: true, wing: true, round: true },
  lada:   { L: 4.15, W: 1.62, r: 0.3, xf: 1.3, xr: -1.15, c: 0.32, hn: 0.8, hb: 0.94, hr: 1.42, hd: 0.98, xw: 0.92, xrf: 0.38, xrr: -0.92, xrw: -1.42, bp: -0.22, tumble: 0.05, round: true, steel: true },
  exec:   { L: 4.95, W: 1.88, r: 0.35, xf: 1.58, xr: -1.5, c: 0.33, hn: 0.78, hb: 0.97, hr: 1.46, hd: 1.04, xw: 1.05, xrf: 0.3, xrr: -1.05, xrw: -1.78, bp: -0.32, tumble: 0.15, chromeTrim: true },
  ev:     { L: 4.95, W: 1.96, r: 0.36, xf: 1.5, xr: -1.45, c: 0.3, hn: 0.72, hb: 0.9, hr: 1.43, hd: 0.98, xw: 1.22, xrf: 0.25, xrr: -1.0, xrw: -2.18, bp: -0.3, tumble: 0.16, noGrille: true, slimLights: true },
  gt:     { L: 4.75, W: 1.92, r: 0.36, xf: 1.52, xr: -1.35, c: 0.3, hn: 0.74, hb: 0.9, hr: 1.36, hd: 1.0, xw: 0.85, xrf: 0.05, xrr: -0.95, xrw: -1.72, bp: null, tumble: 0.18, exhaust: true, quad: true },
  hyper:  { L: 4.6, W: 2.04, r: 0.37, xf: 1.45, xr: -1.42, c: 0.25, hn: 0.55, hb: 0.74, hr: 1.18, hd: 0.98, xw: 1.08, xrf: 0.1, xrr: -0.72, xrw: -1.98, bp: null, tumble: 0.24, exhaust: true, wing: true, slimLights: true },
  super:  { L: 4.55, W: 1.98, r: 0.36, xf: 1.45, xr: -1.35, c: 0.26, hn: 0.5, hb: 0.7, hr: 1.12, hd: 0.92, xw: 1.1, xrf: 0.22, xrr: -0.6, xrw: -1.92, bp: null, tumble: 0.22, exhaust: true },
};

// Размери за колизия и видове за трафика
const BOX_TYPES = {
  tractor: { L: 3.9, W: 2.1, r: 0.45 },
  truck: { L: 7.6, W: 2.45, r: 0.5 },
  semi: { L: 13.6, W: 2.5, r: 0.5 },
  bus: { L: 11.6, W: 2.5, r: 0.5 },
};

/* ---------- Материали ---------- */
let M = null;
export function mats() {
  if (M) return M;
  M = {
    trim: new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.75, metalness: 0.1 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd6d9de, roughness: 0.18, metalness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0c1116, roughness: 0.04, metalness: 0.4, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.95 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.5, metalness: 0.6 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, map: lampTexture('head'), emissiveMap: lampTexture('head'), roughness: 0.12, metalness: 0.6, emissive: new THREE.Color(1, 0.97, 0.9), emissiveIntensity: 0 }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.55, metalness: 0.15 }),
    bed: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9 }),
    shadow: new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.85 }),
  };
  return M;
}

const LIGHT = { night: false, tail: 0.35 };
// Денем фаровете са изгасени, нощем светят.
export function setNight(night) {
  LIGHT.night = night;
  LIGHT.tail = night ? 1.3 : 0.25;
  mats().head.emissiveIntensity = night ? 3.2 : 0;
}

// LED шарка за фаровете и стоповете: светят само ивиците, рамката остава тъмна
const lampTex = {};
function lampTexture(kind) {
  if (lampTex[kind]) return lampTex[kind];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const g = c.getContext('2d');
  if (kind === 'tail') {
    g.fillStyle = '#2a0204';
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = '#ff1a2a';
    for (let i = 0; i < 3; i++) g.fillRect(6, 5 + i * 8, 116, 4);
    g.fillStyle = '#ff6a40';
    g.fillRect(100, 5, 22, 20);
  } else {
    g.fillStyle = '#3c4046';
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = '#fbfbff';
    g.fillRect(6, 24, 116, 4);
    for (const x of [30, 70]) {
      const gr = g.createRadialGradient(x, 13, 1, x, 13, 11);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(1, '#8c929b');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, 13, 10, 0, 7);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (lampTex[kind] = t);
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0.45)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ---------- Регистрационни табели ---------- */
const REG = ['CA', 'CB', 'C', 'PB', 'B', 'A', 'BT', 'E', 'X', 'H', 'K', 'M', 'P', 'T', 'Y', 'EB', 'CH', 'PA', 'CO', 'KH', 'OB', 'EH', 'PK', 'BP'];
const LET = 'ABEKMHOPCTYX';
const plates = [];
function plateTexture() {
  if (plates.length < 24) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 56;
    const g = c.getContext('2d');
    g.fillStyle = '#f4f4f0';
    g.fillRect(0, 0, 256, 56);
    g.fillStyle = '#1b3f99';
    g.fillRect(0, 0, 30, 56);
    g.fillStyle = '#f2d21b';
    g.font = 'bold 11px sans-serif';
    g.textAlign = 'center';
    g.fillText('BG', 15, 48);
    g.strokeStyle = '#222';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, 253, 53);
    const pick = (s) => s[(Math.random() * s.length) | 0];
    const txt = `${pick(REG)} ${String((Math.random() * 9000 + 1000) | 0)} ${pick(LET)}${pick(LET)}`;
    g.fillStyle = '#111';
    g.font = 'bold 38px "Arial Narrow", Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(txt, 143, 30, 214);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    plates.push(t);
    return t;
  }
  return plates[(Math.random() * plates.length) | 0];
}

/* ---------- Геометрия ---------- */
const V2 = (p) => new THREE.Vector2(p[0], p[1]);
const toShape = (pts) => new THREE.Shape(pts.map(V2));

function offsetLine(pts, d) {
  return pts.map((p, i) => {
    let nx = 0, ny = 0;
    const add = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      nx += dy / l;
      ny += -dx / l;
    };
    if (i > 0) add(pts[i - 1], p);
    if (i < pts.length - 1) add(p, pts[i + 1]);
    const l = Math.hypot(nx, ny) || 1;
    return [p[0] + (nx / l) * d, p[1] + (ny / l) * d];
  });
}

function clip(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function profile(s) {
  const sh = new THREE.Shape();
  const L2 = s.L / 2;
  const ra = s.r + 0.08;
  const arch = (x) => {
    const a0 = s.c > s.r ? Math.asin(Math.min(0.95, (s.c - s.r) / ra)) : 0;
    const sx = x - ra * Math.cos(a0);
    sh.lineTo(sx, s.c);
    if (s.c < s.r) sh.lineTo(sx, s.r);
    sh.absarc(x, s.r, ra, Math.PI - a0, a0, true);
    sh.lineTo(x + ra * Math.cos(a0), s.c);
  };
  const xrw = Math.max(s.xrw, -L2 + 0.16);
  sh.moveTo(-L2 + 0.22, s.c);
  arch(s.xr);
  arch(s.xf);
  sh.lineTo(L2 - 0.2, s.c);
  sh.quadraticCurveTo(L2 + 0.02, s.c, L2 + 0.02, s.c + 0.2);
  sh.lineTo(L2 + 0.03, s.hn - 0.12);
  sh.quadraticCurveTo(L2 + 0.03, s.hn, L2 - 0.16, s.hn + 0.02);
  sh.quadraticCurveTo((L2 + s.xw) / 2, (s.hn + s.hb) / 2 + 0.05, s.xw, s.hb);
  sh.lineTo(s.xrf, s.hr);
  sh.quadraticCurveTo((s.xrf + s.xrr) / 2, s.hr + 0.035, s.xrr, s.hr);
  sh.lineTo(xrw, s.hd);
  if (xrw > -L2 + 0.18) sh.lineTo(-L2 + 0.14, s.hd - 0.02);
  sh.quadraticCurveTo(-L2 - 0.02, s.hd - 0.03, -L2 - 0.02, s.hd - 0.16);
  sh.lineTo(-L2 - 0.03, s.c + 0.2);
  sh.quadraticCurveTo(-L2 - 0.02, s.c, -L2 + 0.22, s.c);
  return sh;
}

function warpFactor(s, y, z) {
  let f = 1;
  if (y > s.hb) f *= 1 - s.tumble * Math.min(1, (y - s.hb) / (s.hr - s.hb));
  const t = Math.abs(z) / (s.L / 2);
  if (t > 0.66) f *= 1 - 0.15 * Math.pow((t - 0.66) / 0.34, 2);
  return f;
}

function warp(geo, s) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * warpFactor(s, p.getY(i), p.getZ(i)));
  p.needsUpdate = true;
  geo.computeVertexNormals();
}

const halfWidth = (s, y, z) => (s.W / 2) * warpFactor(s, y, z);

function extrudeSide(poly, s, depth) {
  const g = new THREE.ExtrudeGeometry(toShape(poly), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2);
  warp(g, s);
  return g;
}

function slopeGlass(s, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const nx = uy, ny = -ux;
  const a2 = [a[0] + ux * 0.07 + nx * 0.012, a[1] + uy * 0.07 + ny * 0.012];
  const b2 = [b[0] - ux * 0.06 + nx * 0.012, b[1] - uy * 0.06 + ny * 0.012];
  const L = len - 0.13;
  const wb = 2 * (halfWidth(s, a2[1], -a2[0]) - 0.1);
  const wt = 2 * (halfWidth(s, b2[1], -b2[0]) - 0.1);
  const g = new THREE.PlaneGeometry(1, L);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) < 0 ? wb : wt));
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, uy, -ux), new THREE.Vector3(0, ny, -nx));
  m.setPosition(0, (a2[1] + b2[1]) / 2, -(a2[0] + b2[0]) / 2);
  g.applyMatrix4(m);
  return g;
}

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function clean(g) {
  let out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

// Сглобява части по материали в една геометрия с групи
function assemble(parts) {
  const slots = [];
  const geos = [];
  for (const [slot, list] of Object.entries(parts)) {
    if (!list.length) continue;
    slots.push(slot);
    geos.push(mergeGeometries(list.map(clean), false));
  }
  return { geo: mergeGeometries(geos, true), slots };
}

const emptyParts = () => ({ paint: [], paint2: [], trim: [], glass: [], chrome: [], head: [], tail: [], plate: [], blinkL: [], blinkR: [], cargo: [], bed: [] });

function profileCar(type) {
  const s = SPECS[type];
  const P = emptyParts();
  const L2 = s.L / 2, hw = s.W / 2;
  const bt = 0.06;

  let body = new THREE.ExtrudeGeometry(profile(s), { depth: s.W - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 });
  body.translate(0, 0, -(s.W - 2 * bt) / 2);
  body.rotateY(Math.PI / 2);
  warp(body, s);
  body = toCreasedNormals(body, 0.6);
  P.paint.push(body);

  // Странични прозорци с колони
  const xrw = Math.max(s.xrw, -L2 + 0.16);
  const top = [[s.xw, s.hb], [s.xrf, s.hr], [s.xrr, s.hr], [xrw, s.hd]];
  const inner = offsetLine(top, -0.085);
  const belt = Math.max(s.hb, s.hd) + 0.05;
  let poly = [...inner, [inner[3][0], belt - 3], [inner[0][0], belt - 3]];
  poly = clip(poly, (p) => p[1] - belt);
  let wins = [poly];
  if (s.bp != null) {
    const front = clip(poly, (p) => p[0] - (s.bp + 0.05));
    const rear = clip(poly, (p) => s.bp - 0.05 - p[0]);
    wins = s.frontOnly ? [front] : [front, rear];
  }
  for (const w of wins) if (w.length >= 3) P.glass.push(extrudeSide(w, s, s.W + 0.03));

  P.glass.push(slopeGlass(s, [s.xw, s.hb], [s.xrf, s.hr]));
  if (xrw > s.xrr + 0.1 || s.hr - s.hd > 0.25) P.glass.push(slopeGlass(s, [s.xrr, s.hr], [xrw, s.hd]));

  // Фарове, решетка, броня
  // Фаската добавя 5 см към контура, затова светлините са на L/2 + 8 см.
  const fz = -(L2 + 0.085);
  const hy = s.hn - 0.1;
  for (const sx of [-1, 1]) {
    if (s.round) {
      // кръгли фарове с хромиран пръстен
      P.head.push(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 20).rotateX(Math.PI / 2).translate(sx * hw * 0.64, hy + 0.01, fz - 0.005));
      P.chrome.push(new THREE.TorusGeometry(0.11, 0.014, 6, 24).translate(sx * hw * 0.64, hy + 0.01, fz - 0.03));
    } else if (s.slimLights) {
      P.head.push(box(hw * 0.5, 0.045, 0.06, sx * hw * 0.58, hy + 0.02, fz));
    } else {
      P.head.push(box(hw * 0.46, 0.1, 0.06, sx * hw * 0.56, hy, fz));
      P.trim.push(box(hw * 0.5, 0.025, 0.065, sx * hw * 0.56, hy - 0.065, fz));
    }
  }
  if (!s.noGrille) P.trim.push(box(hw * (s.round ? 0.5 : 0.6), 0.13, 0.06, 0, hy - 0.08, fz + 0.005));
  if (s.chromeTrim) P.chrome.push(box(hw * 0.62, 0.02, 0.07, 0, hy - 0.01, fz + 0.002));
  // калници: тъмна вътрешност зад гумите (иначе през арката се вижда цвета на колата)
  for (const ax of [s.xf, s.xr]) P.trim.push(new THREE.CylinderGeometry(s.r + 0.075, s.r + 0.075, s.W - 0.5, 22).rotateZ(Math.PI / 2).translate(0, s.r, -ax));
  // фуги на вратите и дръжки
  const beltY = Math.max(s.hb, s.hd) - 0.02;
  const seamH = beltY - (s.c + 0.12);
  const seams = s.bp != null && !s.frontOnly ? [s.xw - 0.05, s.bp, s.xr + s.r + 0.16] : [s.xw - 0.05, s.bp != null ? s.bp - 0.1 : s.xrf - 0.6];
  for (const sx of [-1, 1]) {
    for (const xs of seams) {
      const z = -xs;
      P.trim.push(box(0.012, seamH, 0.014, sx * (halfWidth(s, s.c + 0.4, z) + 0.002), s.c + 0.12 + seamH / 2, z));
    }
    for (let k = 0; k < seams.length - 1; k++) {
      const z = -(seams[k + 1] + 0.18);
      P.chrome.push(box(0.025, 0.035, 0.2, sx * (halfWidth(s, beltY - 0.1, z) + 0.012), beltY - 0.1, z - 0.1));
    }
  }
  P.trim.push(box(s.W * 0.8, 0.1, 0.06, 0, s.c + 0.12, fz + 0.01));
  P.plate.push(box(0.5, 0.11, 0.02, 0, s.c + 0.24, fz - 0.015));

  // Стопове, мигачи, задна броня
  const rz = L2 + 0.085;
  const ty = s.hd - 0.15;
  for (const sx of [-1, 1]) P.tail.push(box(hw * 0.4, 0.12, 0.08, sx * hw * 0.55, ty, rz));
  P.blinkL.push(box(0.1, 0.1, 0.08, -hw * 0.8, ty, rz - 0.01));
  P.blinkR.push(box(0.1, 0.1, 0.08, hw * 0.8, ty, rz - 0.01));
  P.trim.push(box(s.W * 0.78, 0.14, 0.06, 0, s.c + 0.1, rz - 0.005));
  P.plate.push(box(0.5, 0.11, 0.02, 0, Math.min(ty - 0.2, s.c + 0.34), rz + 0.015));

  // Огледала
  for (const sx of [-1, 1]) {
    const mx = halfWidth(s, s.hb + 0.08, -(s.xw - 0.15)) + 0.07;
    P.paint.push(box(0.1, 0.09, 0.18, sx * mx, s.hb + 0.09, -(s.xw - 0.15)));
  }
  if (s.rails) for (const sx of [-1, 1]) P.chrome.push(box(0.04, 0.04, s.xrf - s.xrr - 0.3, sx * (halfWidth(s, s.hr, 0) - 0.12), s.hr + 0.04, -(s.xrf + s.xrr) / 2));
  if (s.bed) P.bed.push(box(s.W * 0.8, 0.02, L2 + xrw - 0.3, 0, s.hd + 0.01, (L2 - xrw) / 2 + 0.05));
  if (s.exhaust) {
    for (const sx of [-1, 1]) {
      for (const dx of s.quad ? [-0.07, 0.07] : [0]) {
        const g = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10).rotateX(Math.PI / 2).translate(sx * hw * 0.45 + dx, s.c + 0.12, rz + 0.02);
        P.chrome.push(g);
      }
    }
  }

  const out = assemble(P);
  out.spec = s;
  out.L = s.L;
  out.W = s.W;
  out.r = s.r;
  out.wheels = [];
  const wx = hw - 0.16;
  for (const sx of [-1, 1]) {
    out.wheels.push({ x: sx * wx, z: -s.xf, front: true });
    out.wheels.push({ x: sx * wx, z: -s.xr, front: false });
  }
  out.exhaust = s.exhaust ? [[-hw * 0.45, s.c + 0.12, L2 + 0.1], [hw * 0.45, s.c + 0.12, L2 + 0.1]] : [[-hw * 0.5, s.c + 0.1, L2]];
  out.roofY = s.hr;
  return out;
}

function boxVehicle(type) {
  const P = emptyParts();
  const b = BOX_TYPES[type];
  const W = b.W, hw = W / 2;
  const out = { L: b.L, W, r: b.r, wheels: [], roofY: 3 };
  const wheelsAt = (zs) => zs.forEach((z, i) => [-1, 1].forEach((sx) => out.wheels.push({ x: sx * (hw - 0.22), z, front: i === 0 })));

  if (type === 'tractor') {
    // трактор: големи задни гуми, кабина и калници
    P.paint.push(box(1.0, 0.85, 1.6, 0, 1.05, -0.95));
    P.paint.push(box(1.7, 0.18, 1.2, 0, 1.45, 0.75));
    P.trim.push(box(1.2, 0.08, 1.25, 0, 2.6, 0.75));
    for (const sx of [-1, 1]) {
      P.trim.push(box(0.05, 1.15, 0.05, sx * 0.58, 2.0, 0.17));
      P.trim.push(box(0.05, 1.15, 0.05, sx * 0.58, 2.0, 1.33));
      P.paint.push(box(0.5, 0.06, 1.7, sx * 0.85, 1.62, 0.9));
    }
    P.glass.push(box(1.12, 1.0, 1.18, 0, 2.05, 0.75));
    P.trim.push(box(0.12, 0.7, 0.12, 0.3, 2.0, -1.5));
    P.trim.push(box(0.9, 0.4, 0.4, 0, 0.55, 1.75));
    for (const sx of [-1, 1]) {
      P.head.push(box(0.16, 0.12, 0.05, sx * 0.35, 1.1, -1.78));
      P.tail.push(box(0.12, 0.12, 0.05, sx * 0.8, 1.5, 1.52));
    }
    P.blinkL.push(box(0.1, 0.1, 0.05, -0.95, 1.5, 1.52));
    P.blinkR.push(box(0.1, 0.1, 0.05, 0.95, 1.5, 1.52));
    P.plate.push(box(0.4, 0.09, 0.02, 0, 0.85, 1.97));
    out.L = 3.9;
    out.roofY = 2.65;
    for (const sx of [-1, 1]) {
      out.wheels.push({ x: sx * 0.72, z: -1.15, front: true, r: 0.45, style: 'steel', rimColor: 'white' });
      out.wheels.push({ x: sx * 0.95, z: 0.9, front: false, r: 0.78, style: 'steel', rimColor: 'white' });
    }
  } else if (type === 'bus') {
    const L2 = b.L / 2;
    P.paint.push(box(W, 2.55, b.L, 0, 1.75, 0));
    P.paint2.push(box(W + 0.01, 0.35, b.L * 0.98, 0, 0.75, 0));
    P.glass.push(box(W + 0.03, 1.0, b.L - 1.6, 0, 2.15, 0.35));
    P.glass.push(box(W - 0.2, 1.35, 0.05, 0, 2.0, -L2 - 0.01));
    P.trim.push(box(W * 0.95, 0.2, 0.06, 0, 0.62, -L2 - 0.02));
    for (const sx of [-1, 1]) {
      P.head.push(box(0.35, 0.14, 0.05, sx * 0.85, 0.85, -L2 - 0.02));
      P.tail.push(box(0.2, 0.5, 0.05, sx * 1.05, 1.15, L2 + 0.02));
    }
    P.blinkL.push(box(0.2, 0.14, 0.05, -1.05, 0.75, L2 + 0.03));
    P.blinkR.push(box(0.2, 0.14, 0.05, 1.05, 0.75, L2 + 0.03));
    P.glass.push(box(W - 0.4, 0.8, 0.05, 0, 2.25, L2 + 0.01));
    P.plate.push(box(0.52, 0.11, 0.02, 0, 0.7, L2 + 0.03));
    wheelsAt([-(L2 - 2.4), L2 - 3.0]);
  } else if (type === 'truck') {
    P.paint.push(box(2.3, 1.85, 1.9, 0, 1.75, -2.85));
    P.glass.push(box(2.1, 0.75, 0.06, 0, 2.2, -3.81));
    P.glass.push(box(2.33, 0.6, 1.2, 0, 2.15, -3.0));
    P.cargo.push(box(2.45, 2.7, 5.4, 0, 2.15, 0.85));
    P.paint2.push(box(2.47, 0.22, 5.42, 0, 1.2, 0.85));
    P.trim.push(box(2.0, 0.4, 7.5, 0, 0.6, 0));
    P.trim.push(box(2.3, 0.25, 0.1, 0, 0.75, -3.82));
    for (const sx of [-1, 1]) {
      P.head.push(box(0.36, 0.14, 0.05, sx * 0.85, 1.0, -3.85));
      P.tail.push(box(0.35, 0.16, 0.06, sx * 0.85, 0.85, 3.58));
    }
    P.blinkL.push(box(0.18, 0.16, 0.06, -1.13, 0.85, 3.58));
    P.blinkR.push(box(0.18, 0.16, 0.06, 1.13, 0.85, 3.58));
    P.plate.push(box(0.52, 0.11, 0.02, 0, 0.62, 3.6));
    out.L = 7.7;
    wheelsAt([-2.85, 1.25, 2.55]);
  } else {
    // Влекач с ремарке
    P.paint.push(box(2.45, 2.2, 2.2, 0, 2.05, -5.55));
    P.paint.push(box(2.45, 0.6, 2.0, 0, 3.4, -5.65));
    P.glass.push(box(2.2, 0.85, 0.06, 0, 2.55, -6.66));
    P.glass.push(box(2.48, 0.6, 1.0, 0, 2.55, -6.0));
    P.trim.push(box(2.45, 0.35, 0.1, 0, 1.05, -6.68));
    P.trim.push(box(1.1, 0.35, 12.8, 0, 0.75, 0.2));
    P.cargo.push(box(2.5, 2.9, 9.8, 0, 2.45, 1.85));
    P.paint2.push(box(2.52, 0.3, 9.82, 0, 1.25, 1.85));
    for (const sx of [-1, 1]) {
      P.head.push(box(0.36, 0.14, 0.05, sx * 0.9, 1.25, -6.7));
      P.tail.push(box(0.35, 0.16, 0.06, sx * 0.9, 0.95, 6.77));
      P.trim.push(box(0.05, 0.5, 9.5, sx * 1.27, 0.85, 1.85));
    }
    P.blinkL.push(box(0.18, 0.16, 0.06, -1.15, 0.95, 6.77));
    P.blinkR.push(box(0.18, 0.16, 0.06, 1.15, 0.95, 6.77));
    P.plate.push(box(0.52, 0.11, 0.02, 0, 0.7, 6.79));
    out.L = 13.6;
    wheelsAt([-5.6, -3.4, -2.2, 4.0, 5.2, 6.1]);
  }
  Object.assign(out, assemble(P));
  out.exhaust = [];
  return out;
}

/* ---------- Тунинг: джанти, стъкла, спойлер, ивици ---------- */
const RIM_COLORS = { silver: 0xd6d9de, black: 0x1b1c1f, gold: 0xc9a24a, bronze: 0x8a5a2b, white: 0xeeeeea };
const rimMats = {};
function rimMaterial(key = 'silver') {
  return (rimMats[key] ||= new THREE.MeshStandardMaterial({ color: RIM_COLORS[key] ?? RIM_COLORS.silver, metalness: key === 'black' || key === 'white' ? 0.5 : 1, roughness: key === 'black' ? 0.4 : 0.22 }));
}
const glassMats = {};
function glassMaterial(tint = 'dark') {
  if (tint === 'dark') return mats().glass;
  return (glassMats[tint] ||= new THREE.MeshPhysicalMaterial(
    tint === 'light'
      ? { color: 0x31424c, roughness: 0.03, metalness: 0.25, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 1.5 }
      : { color: 0x020203, roughness: 0.02, metalness: 0.7, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 1.2 }
  ));
}

function wheelGeometry(d, style, r = d.r) {
  const key = `${style}:${r}`;
  if (d.wheelGeos[key]) return d.wheelGeos[key];
  const tp = [[r * 0.64, -0.125], [r * 0.9, -0.13], [r * 0.985, -0.1], [r, -0.06], [r, 0.06], [r * 0.985, 0.1], [r * 0.9, 0.13], [r * 0.64, 0.125]];
  const tire = clean(new THREE.LatheGeometry(tp.map((p) => new THREE.Vector2(p[0], p[1])), 30).rotateZ(Math.PI / 2));
  const disc = new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.27, 20).rotateZ(Math.PI / 2);
  const parts = [];
  for (const sx of [-1, 1]) {
    const fx = sx * 0.137;
    const face = (g) => parts.push(g.rotateZ(sx * Math.PI / 2 * 0).translate(fx, 0, 0));
    if (style === 'steel') {
      face(new THREE.CylinderGeometry(r * 0.6, r * 0.62, 0.02, 28).rotateZ(Math.PI / 2));
      face(new THREE.TorusGeometry(r * 0.45, 0.012, 6, 28).rotateY(Math.PI / 2));
      continue;
    }
    face(new THREE.TorusGeometry(r * 0.63, 0.022, 6, 28).rotateY(Math.PI / 2));
    const cfg = { five: [5, 0.075, 0], multi: [10, 0.035, 0], mesh: [16, 0.026, 0.45], turbine: [12, 0.06, 0.7] }[style] || [5, 0.075, 0];
    const [n, w, twist] = cfg;
    for (let i = 0; i < n; i++) {
      const g = new THREE.BoxGeometry(0.02, r * 0.52, w).rotateY(twist).translate(0, r * 0.36, 0);
      if (style === 'mesh') g.rotateX((i % 2 ? 0.3 : -0.3));
      face(g.rotateX((i / n) * Math.PI * 2));
    }
    face(new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.025, 12).rotateZ(Math.PI / 2));
  }
  return (d.wheelGeos[key] = mergeGeometries([tire, clean(disc), mergeGeometries(parts.map(clean))], true));
}

const hatchback = (s) => Math.max(s.xrw, -s.L / 2 + 0.16) <= -s.L / 2 + 0.3;
const extraCache = {};
function spoilerGeometry(type, kind) {
  const key = `${type}:spoiler:${kind}`;
  if (extraCache[key]) return extraCache[key];
  const s = SPECS[type];
  const L2 = s.L / 2;
  const parts = [];
  if (hatchback(s)) {
    // спойлер на покрива при хечбек, комби и джип
    const z = -s.xrr + 0.08, y = s.hr + 0.02;
    if (kind === 'lip') parts.push(box(s.W * 0.78, 0.03, 0.2, 0, y, z));
    else {
      parts.push(box(s.W * 0.84, 0.04, 0.32, 0, y + 0.12, z));
      for (const sx of [-1, 1]) parts.push(box(0.05, 0.12, 0.08, sx * 0.45, y + 0.06, z));
    }
  } else if (kind === 'lip') {
    parts.push(box(s.W * 0.76, 0.035, 0.14, 0, s.hd + 0.06, L2 - 0.1));
  } else {
    const big = type === 'hyper' ? 1.15 : 1;
    parts.push(box(s.W * 0.88 * big, 0.045, 0.32 * big, 0, s.hd + 0.2 * big, L2 - 0.24));
    for (const sx of [-1, 1]) {
      parts.push(box(0.05, 0.2 * big, 0.08, sx * 0.5, s.hd + 0.1 * big, L2 - 0.24));
      parts.push(box(0.03, 0.12, 0.34 * big, sx * s.W * 0.44 * big, s.hd + 0.22 * big, L2 - 0.24));
    }
  }
  return (extraCache[key] = mergeGeometries(parts.map(clean)));
}

// Ивиците следват горния контур: капак, покрив и заден капак (без стъклата)
function stripesGeometry(type, kind) {
  const key = `${type}:stripes:${kind}`;
  if (extraCache[key]) return extraCache[key];
  const s = SPECS[type];
  const L2 = s.L / 2;
  const quad = (a, c, b, n) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  });
  const paths = [
    quad([L2 - 0.16, s.hn + 0.02], [(L2 + s.xw) / 2, (s.hn + s.hb) / 2 + 0.05], [s.xw, s.hb], 6),
    quad([s.xrf, s.hr], [(s.xrf + s.xrr) / 2, s.hr + 0.035], [s.xrr, s.hr], 5),
  ];
  const xrw = Math.max(s.xrw, -L2 + 0.16);
  if (xrw > -L2 + 0.3) paths.push([[xrw, s.hd], [-L2 + 0.14, s.hd - 0.02]]);
  const lanes = kind === 'single' ? [[0, 0.34]] : [[-0.17, 0.2], [0.17, 0.2]];
  const parts = [];
  for (const path of paths) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, y0] = path[i], [x1, y1] = path[i + 1];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      const nx = dy / len, ny = -dx / len;
      const off = 0.058;
      const cx = (x0 + x1) / 2 + nx * off, cy = (y0 + y1) / 2 + ny * off;
      for (const [lx, w] of lanes) parts.push(new THREE.BoxGeometry(w, 0.006, len + 0.01).rotateX(Math.atan2(-dy, -dx)).translate(lx, cy, -cx));
    }
  }
  return (extraCache[key] = mergeGeometries(parts.map(clean)));
}

const defCache = {};
function vehicleDef(type) {
  if (defCache[type]) return defCache[type];
  const d = BOX_TYPES[type] ? boxVehicle(type) : profileCar(type);
  d.wheelGeos = {};
  // старите коли са с тасове
  if (SPECS[type]?.steel) for (const w of d.wheels) w.style = 'steel';
  d.shadowGeo = new THREE.PlaneGeometry(d.W + 0.8, d.L + 1.0).rotateX(-Math.PI / 2);
  return (defCache[type] = d);
}

/* ---------- Създаване на превозно средство ---------- */
export function paintMaterial(hex) {
  return new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 });
}

export function createVehicle(type, color, opts = {}) {
  const m = mats();
  const d = vehicleDef(type);
  const v = {
    type,
    group: new THREE.Group(),
    body: new THREE.Group(),
    wheels: [],
    paint: paintMaterial(color),
    paint2: new THREE.MeshStandardMaterial({ color: opts.stripe || 0x2a2d33, roughness: 0.5, metalness: 0.2 }),
    tailMat: new THREE.MeshStandardMaterial({ color: 0xffffff, map: lampTexture('tail'), emissiveMap: lampTexture('tail'), roughness: 0.25, metalness: 0.3, emissive: new THREE.Color(1, 0.35, 0.35), emissiveIntensity: LIGHT.tail }),
    blinkL: new THREE.MeshStandardMaterial({ color: 0x5a3a10, roughness: 0.3, emissive: new THREE.Color(1, 0.45, 0.05), emissiveIntensity: 0 }),
    blinkR: new THREE.MeshStandardMaterial({ color: 0x5a3a10, roughness: 0.3, emissive: new THREE.Color(1, 0.45, 0.05), emissiveIntensity: 0 }),
    plateMat: new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 }),
    halfW: d.W / 2,
    halfL: d.L / 2,
    wheelR: d.r,
    def: d,
  };
  const t = opts.tuning || {};
  const table = { paint: v.paint, paint2: v.paint2, trim: m.trim, glass: glassMaterial(t.tint), chrome: m.chrome, head: m.head, tail: v.tailMat, plate: v.plateMat, blinkL: v.blinkL, blinkR: v.blinkR, cargo: m.cargo, bed: m.bed };
  const body = new THREE.Mesh(d.geo, d.slots.map((s) => table[s]));
  body.castShadow = true;
  v.body.add(body);
  v.group.add(v.body);

  if (SPECS[type]) {
    const spoiler = !t.spoiler || t.spoiler === 'auto' ? (SPECS[type].wing ? 'wing' : 'none') : t.spoiler;
    if (spoiler !== 'none') {
      const sp = new THREE.Mesh(spoilerGeometry(type, spoiler), m.trim);
      sp.castShadow = true;
      v.body.add(sp);
    }
    const stripes = t.stripes && t.stripes !== 'none' ? t.stripes : opts.police ? 'single' : null;
    if (stripes) {
      const lum = new THREE.Color(color).getHSL({}).l;
      v.stripeMat = new THREE.MeshPhysicalMaterial({ color: opts.police ? 0x1a3c8c : lum > 0.6 ? 0x16171a : 0xf1f1ed, roughness: 0.35, clearcoat: 1 });
      v.body.add(new THREE.Mesh(stripesGeometry(type, stripes), v.stripeMat));
    }
  }

  for (const w of d.wheels) {
    const pivot = new THREE.Group();
    pivot.position.set(w.x, w.r || d.r, w.z);
    const spin = new THREE.Mesh(wheelGeometry(d, w.style || t.rim || 'five', w.r || d.r), [m.rubber, m.rimDark, rimMaterial(w.rimColor || t.rimColor)]);
    spin.castShadow = true;
    pivot.add(spin);
    v.group.add(pivot);
    v.wheels.push({ pivot, spin, front: w.front });
  }

  const sh = new THREE.Mesh(d.shadowGeo, m.shadow);
  sh.position.y = 0.015;
  sh.renderOrder = 1;
  v.group.add(sh);

  if (opts.police || opts.taxi) {
    const y = d.roofY + 0.05;
    if (opts.police) {
      v.lightA = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: new THREE.Color(1, 0.05, 0.05), emissiveIntensity: 0 });
      v.lightB = new THREE.MeshStandardMaterial({ color: 0x000a40, emissive: new THREE.Color(0.1, 0.25, 1), emissiveIntensity: 0 });
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.25), v.lightA);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.25), v.lightB);
      a.position.set(-0.27, y, -0.3);
      b.position.set(0.27, y, -0.3);
      v.body.add(a, b);
    } else {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.22), new THREE.MeshStandardMaterial({ color: 0xf2d21b, emissive: new THREE.Color(1, 0.8, 0.2), emissiveIntensity: LIGHT.night ? 1.5 : 0.1 }));
      sign.position.set(0, y + 0.04, -0.2);
      v.body.add(sign);
    }
  }
  return v;
}

export function setBrake(v, on) {
  v.tailMat.emissiveIntensity = on ? 2.4 : LIGHT.tail;
}

export function setBlinkers(v, l, r) {
  v.blinkL.emissiveIntensity = l ? 4 : 0;
  v.blinkR.emissiveIntensity = r ? 4 : 0;
}

export function spinWheels(v, dist, steer = 0) {
  const a = dist / v.wheelR;
  for (const w of v.wheels) {
    w.spin.rotation.x -= a;
    if (w.front && !w.model) w.pivot.rotation.y = steer;
  }
}

export function disposeVehicle(v) {
  v.paint.dispose();
  v.paint2.dispose();
  v.tailMat.dispose();
  v.blinkL.dispose();
  v.blinkR.dispose();
  v.plateMat.dispose();
}


/* ---------- Истински 3D модели (.glb) ----------
   Описани са в assets/cars/cars.json. Моделът се завърта, мащабира до зададената дължина и
   се слага на земята. Гумите, стоповете и боята се намират по имената на частите и материалите. */
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'));
const modelCache = {};

const RX = {
  wheel: /wheel|tire|tyre|rim|felge|reifen|rueda|roue|колело|гума/i,
  paint: /paint|body|carpaint|car_paint|exterior|lack|karosserie|chassis|shell/i,
  tail: /tail|brake|rear.?light|stop|bremse|r[uü]ck|taillight|backlight/i,
  head: /head.?light|front.?light|scheinwerfer|headlamp/i,
  glass: /glass|window|windshield|windscreen|scheibe/i,
};

export function loadCarModel(entry) {
  if (!modelCache[entry.file]) {
    modelCache[entry.file] = gltfLoader.loadAsync(entry.file).then((g) => prepareModel(g.scene, entry));
  }
  return modelCache[entry.file];
}

function prepareModel(model, entry) {
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  model.updateMatrixWorld(true);
  box.setFromObject(model);
  box.getSize(size);
  const holder = new THREE.Group();
  holder.add(model);
  // glTF гледа към +z, а в играта предницата е към -z
  let rot = Math.PI + THREE.MathUtils.degToRad(entry.rotateY || 0);
  if (size.x > size.z * 1.15) rot += Math.PI / 2;
  holder.rotation.y = rot;
  const wrap = new THREE.Group();
  wrap.add(holder);
  wrap.updateMatrixWorld(true);
  box.setFromObject(holder);
  box.getSize(size);
  const s = (entry.length || 4.5) / size.z;
  holder.scale.setScalar(s);
  wrap.updateMatrixWorld(true);
  box.setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -box.min.y, -c.z);
  wrap.updateMatrixWorld(true);
  box.setFromObject(holder);
  box.getSize(size);

  let paintable = false;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (entry.paint ? entry.paint.includes(m.name) : RX.paint.test(m.name) && !RX.glass.test(m.name)) {
        m.userData.paint = true;
        paintable = true;
      }
      if (RX.tail.test(m.name) || RX.tail.test(o.name)) m.userData.tail = true;
      if (RX.head.test(m.name) || RX.head.test(o.name)) m.userData.head = true;
    }
  });
  return { template: wrap, W: size.x, L: size.z, H: size.y, paintable };
}

export function createModelVehicle(prep, entry, color) {
  const m = mats();
  const root = prep.template.clone(true);
  const v = {
    type: 'model',
    group: new THREE.Group(),
    body: root,
    wheels: [],
    paint: new THREE.MeshPhysicalMaterial(),
    paint2: new THREE.MeshStandardMaterial(),
    tailMat: new THREE.MeshStandardMaterial(),
    blinkL: new THREE.MeshStandardMaterial(),
    blinkR: new THREE.MeshStandardMaterial(),
    plateMat: new THREE.MeshStandardMaterial(),
    halfW: prep.W / 2,
    halfL: prep.L / 2,
    wheelR: 0.33,
    paintable: prep.paintable,
  };
  // всеки екземпляр получава свои копия на боята и стоповете
  const cloned = new Map();
  const tails = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (mat) => {
      if (!mat.userData.paint && !mat.userData.tail) return mat;
      if (!cloned.has(mat)) {
        const cm = mat.clone();
        if (mat.userData.paint && color) {
          cm.color.set(color);
          if ('clearcoat' in cm) cm.clearcoat = Math.max(cm.clearcoat, 0.8);
        }
        if (mat.userData.tail) tails.push(cm);
        cloned.set(mat, cm);
      }
      return cloned.get(mat);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  const paints = [...cloned.values()].filter((x) => x.userData.paint);
  // боята се сменя на всички части наведнъж
  v.paint = {
    color: { set: (hex) => paints.forEach((p) => p.color.set(hex)) },
    dispose: () => paints.forEach((p) => p.dispose()),
  };
  v.tailMat = {
    set emissiveIntensity(x) {
      for (const t of tails) {
        t.emissive?.setRGB(1, 0.05, 0.05);
        t.emissiveIntensity = x;
      }
    },
    dispose: () => tails.forEach((t) => t.dispose()),
  };

  // гумите: най-горните възли с име на гума/джанта, които са по-малки от 1.2 м
  const wb = new THREE.Box3();
  const found = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (found.some((f) => isAncestor(f, o))) return;
    if (!RX.wheel.test(o.name)) return;
    wb.setFromObject(o);
    const sz = wb.getSize(new THREE.Vector3());
    if (sz.y < 0.2 || sz.y > 1.2 || sz.z > 1.3) return;
    found.push(o);
  });
  for (const o of found) {
    wb.setFromObject(o);
    const ctr = wb.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.position.copy(ctr);
    root.add(pivot);
    root.updateMatrixWorld(true);
    pivot.updateMatrixWorld(true);
    pivot.attach(o);
    v.wheels.push({ pivot, spin: pivot, front: ctr.z < 0, model: true });
    v.wheelR = Math.max(0.2, wb.getSize(new THREE.Vector3()).y / 2);
  }

  v.group.add(root);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(prep.W + 0.8, prep.L + 1).rotateX(-Math.PI / 2), m.shadow);
  sh.position.y = 0.015;
  sh.renderOrder = 1;
  v.group.add(sh);
  v.def = {
    L: prep.L, W: prep.W, r: v.wheelR, roofY: prep.H,
    spec: { hn: prep.H * 0.42, hb: prep.H * 0.62, xw: prep.L * 0.12 },
    exhaust: [[-prep.W * 0.22, 0.3, prep.L / 2], [prep.W * 0.22, 0.3, prep.L / 2]],
  };
  return v;
}

function isAncestor(a, o) {
  for (let p = o.parent; p; p = p.parent) if (p === a) return true;
  return false;
}