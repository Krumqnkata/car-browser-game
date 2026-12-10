import * as THREE from 'three';
import { radialTexture } from './world.js';

export const PAINTS = [
  { name: 'Неоново червено', paint: '#ff1f5a', glow: '#ff2f6d' },
  { name: 'Циан', paint: '#16c4ee', glow: '#22e4ff' },
  { name: 'Кехлибар', paint: '#ffa915', glow: '#ffb800' },
  { name: 'Виолет', paint: '#7a4bff', glow: '#9b6bff' },
  { name: 'Перла', paint: '#eceef3', glow: '#22e4ff' },
  { name: 'Карбон', paint: '#17181d', glow: '#ff2f8e' },
  { name: 'Токсично зелено', paint: '#34dc74', glow: '#39ff88' },
];

const TAIL = new THREE.Color(2.4, 0.06, 0.18);
const BRAKE = new THREE.Color(6, 0.25, 0.4);
const BLINK = new THREE.Color(5, 2.2, 0.2);

const SPECS = {
  sport: {
    len: 4.5, width: 1.9, wheelR: 0.35, axles: [1.42, -1.42],
    body: [[-2.2, 0.32], [2.22, 0.32], [2.25, 0.58], [2.05, 0.76], [1.1, 0.92], [0.25, 1.2], [-0.9, 1.2], [-1.75, 0.98], [-2.25, 0.9], [-2.27, 0.5]],
    cabin: [[1.1, 0.92], [0.25, 1.2], [-0.9, 1.2], [-1.75, 0.98]],
    head: { x: 2.28, y: 0.5 }, tail: { x: -2.3, y: 0.74 }, wing: true,
  },
  sedan: {
    len: 4.65, width: 1.84, wheelR: 0.34, axles: [1.45, -1.45],
    body: [[-2.3, 0.33], [2.3, 0.33], [2.33, 0.66], [2.15, 0.82], [1.05, 0.94], [0.4, 1.42], [-0.95, 1.42], [-1.65, 1.0], [-2.32, 0.95], [-2.34, 0.55]],
    cabin: [[1.05, 0.94], [0.4, 1.42], [-0.95, 1.42], [-1.65, 1.0]],
    head: { x: 2.36, y: 0.55 }, tail: { x: -2.37, y: 0.82 },
  },
  suv: {
    len: 4.75, width: 1.98, wheelR: 0.4, axles: [1.5, -1.45],
    body: [[-2.35, 0.42], [2.35, 0.42], [2.38, 0.85], [2.2, 1.03], [1.25, 1.13], [0.7, 1.72], [-2.1, 1.76], [-2.36, 1.5], [-2.38, 0.7]],
    cabin: [[1.25, 1.13], [0.7, 1.72], [-2.1, 1.76], [-2.36, 1.5]],
    head: { x: 2.41, y: 0.75 }, tail: { x: -2.41, y: 1.1 },
  },
};

let S = null;
function shared() {
  if (S) return S;
  S = {
    tire: new THREE.MeshStandardMaterial({ color: 0x0e0e11, roughness: 0.9 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc4c8d2, metalness: 1, roughness: 0.22 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07080f, metalness: 0.3, roughness: 0.04, clearcoat: 1 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.55, metalness: 0.3 }),
    head: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.4, 3.8) }),
    shadow: new THREE.MeshBasicMaterial({
      map: radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)', [0.55, 'rgba(0,0,0,0.5)']),
      transparent: true, depthWrite: false,
    }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xd8d9e0, roughness: 0.6, metalness: 0.2 }),
  };
  return S;
}

function paintMaterial(color) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
}

function offsetLine(pts, d) {
  return pts.map((p, i) => {
    let nx = 0, ny = 0;
    const add = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      nx += dy / l;
      ny += -dx / l;
    };
    if (i > 0) add(pts[i - 1], p);
    if (i < pts.length - 1) add(p, pts[i + 1]);
    const l = Math.hypot(nx, ny) || 1;
    return [p[0] + (nx / l) * d, p[1] + (ny / l) * d];
  });
}

const toShape = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));

const geoCache = {};
function geos(type) {
  if (geoCache[type]) return geoCache[type];
  const s = SPECS[type];
  const depth = s.width - 0.1;
  const body = new THREE.ExtrudeGeometry(toShape(s.body), { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 1 });
  body.translate(0, 0, -depth / 2);
  body.rotateY(Math.PI / 2);

  const off = offsetLine(s.cabin, 0.065);
  const belt = Math.min(s.cabin[0][1], s.cabin[s.cabin.length - 1][1]) - 0.12;
  const gpts = [...off, [off[off.length - 1][0] + 0.03, belt], [off[0][0] - 0.03, belt]];
  const gw = s.width + 0.02;
  const glass = new THREE.ExtrudeGeometry(toShape(gpts), { depth: gw, bevelEnabled: false });
  glass.translate(0, 0, -gw / 2);
  glass.rotateY(Math.PI / 2);

  const r = s.wheelR;
  const wheel = new THREE.CylinderGeometry(r, r, 0.3, 20).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.32, 10).rotateZ(Math.PI / 2);
  const shadow = new THREE.PlaneGeometry(s.width + 0.9, s.len + 1.2).rotateX(-Math.PI / 2);
  const headL = new THREE.BoxGeometry(0.46, 0.1, 0.06);
  const tail = new THREE.BoxGeometry(s.width * 0.8, 0.08, 0.06);
  const blink = new THREE.BoxGeometry(0.16, 0.1, 0.07);
  const skirt = new THREE.BoxGeometry(s.width + 0.02, 0.12, s.len * 0.5);
  return (geoCache[type] = { body, glass, wheel, rim, shadow, headL, tail, blink, skirt });
}

function addWheel(v, geoW, geoR, x, y, z, front) {
  const m = shared();
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const spin = new THREE.Group();
  spin.add(new THREE.Mesh(geoW, m.tire), new THREE.Mesh(geoR, m.rim));
  pivot.add(spin);
  v.group.add(pivot);
  v.wheels.push({ pivot, spin, front });
}

function addLights(v, s, g) {
  const m = shared();
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(g.headL, m.head);
    h.position.set(sx * (s.width / 2 - 0.38), s.head.y, -s.head.x);
    v.body.add(h);
  }
  const tail = new THREE.Mesh(g.tail, v.tailMat);
  tail.position.set(0, s.tail.y, -s.tail.x);
  v.body.add(tail);
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(g.blink, sx < 0 ? v.blinkL : v.blinkR);
    b.position.set(sx * (s.width / 2 - 0.05), s.tail.y - 0.12, -s.tail.x);
    v.body.add(b);
  }
}

function baseVehicle(type, color) {
  const v = {
    type,
    group: new THREE.Group(),
    body: new THREE.Group(),
    wheels: [],
    paint: paintMaterial(color),
    tailMat: new THREE.MeshBasicMaterial({ color: TAIL.clone() }),
    blinkL: new THREE.MeshBasicMaterial({ color: BLINK, transparent: true, opacity: 0 }),
    blinkR: new THREE.MeshBasicMaterial({ color: BLINK, transparent: true, opacity: 0 }),
  };
  v.group.add(v.body);
  return v;
}

export function buildVehicle(type, color) {
  if (type === 'truck') return buildTruck(color);
  const s = SPECS[type];
  const g = geos(type);
  const m = shared();
  const v = baseVehicle(type, color);
  v.wheelR = s.wheelR;
  v.halfW = s.width / 2;
  v.halfL = s.len / 2;

  v.body.add(new THREE.Mesh(g.body, v.paint));
  v.body.add(new THREE.Mesh(g.glass, m.glass));
  const skirt = new THREE.Mesh(g.skirt, m.trim);
  skirt.position.set(0, s.body[0][1] + 0.08, 0);
  v.body.add(skirt);
  addLights(v, s, g);

  if (s.wing) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(s.width * 0.92, 0.05, 0.34), m.trim);
    wing.position.set(0, 1.12, 1.98);
    v.body.add(wing);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.1), m.trim);
      post.position.set(sx * 0.55, 1.02, 1.96);
      v.body.add(post);
    }
  }

  const sh = new THREE.Mesh(g.shadow, m.shadow);
  sh.position.y = 0.012;
  sh.renderOrder = 1;
  v.group.add(sh);

  const wx = s.width / 2 - 0.15;
  for (const sx of [-1, 1]) {
    addWheel(v, g.wheel, g.rim, sx * wx, s.wheelR, -s.axles[0], true);
    addWheel(v, g.wheel, g.rim, sx * wx, s.wheelR, -s.axles[1], false);
  }
  return v;
}

let truckGeo = null;
function buildTruck(color) {
  const m = shared();
  if (!truckGeo) {
    truckGeo = {
      cab: new THREE.BoxGeometry(2.3, 2.2, 1.9),
      win: new THREE.BoxGeometry(2.1, 0.85, 0.06),
      cargo: new THREE.BoxGeometry(2.45, 3.0, 5.4),
      stripe: new THREE.BoxGeometry(2.47, 0.22, 5.42),
      chassis: new THREE.BoxGeometry(2.0, 0.35, 7.5),
      wheel: new THREE.CylinderGeometry(0.5, 0.5, 0.36, 20).rotateZ(Math.PI / 2),
      rim: new THREE.CylinderGeometry(0.3, 0.3, 0.38, 10).rotateZ(Math.PI / 2),
      shadow: new THREE.PlaneGeometry(3.2, 8.8).rotateX(-Math.PI / 2),
      light: new THREE.BoxGeometry(0.42, 0.16, 0.06),
      blink: new THREE.BoxGeometry(0.2, 0.16, 0.07),
      head: new THREE.BoxGeometry(0.4, 0.14, 0.06),
    };
  }
  const g = truckGeo;
  const v = baseVehicle('truck', color);
  v.wheelR = 0.5;
  v.halfW = 1.23;
  v.halfL = 3.72;

  const cab = new THREE.Mesh(g.cab, v.paint);
  cab.position.set(0, 1.6, -2.85);
  const win = new THREE.Mesh(g.win, m.glass);
  win.position.set(0, 2.15, -3.81);
  const cargo = new THREE.Mesh(g.cargo, m.cargo);
  cargo.position.set(0, 2.05, 0.85);
  const stripe = new THREE.Mesh(g.stripe, v.paint);
  stripe.position.set(0, 1.25, 0.85);
  const chassis = new THREE.Mesh(g.chassis, m.trim);
  chassis.position.set(0, 0.55, 0);
  v.body.add(cab, win, cargo, stripe, chassis);

  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(g.light, v.tailMat);
    t.position.set(sx * 0.85, 0.85, 3.57);
    const b = new THREE.Mesh(g.blink, sx < 0 ? v.blinkL : v.blinkR);
    b.position.set(sx * 1.12, 0.85, 3.57);
    const h = new THREE.Mesh(g.head, m.head);
    h.position.set(sx * 0.8, 0.8, -3.81);
    v.body.add(t, b, h);
  }
  const sh = new THREE.Mesh(g.shadow, m.shadow);
  sh.position.y = 0.012;
  sh.renderOrder = 1;
  v.group.add(sh);
  for (const sx of [-1, 1]) {
    for (const z of [-2.85, 1.2, 2.5]) addWheel(v, g.wheel, g.rim, sx * 1.05, 0.5, z, z < 0);
  }
  return v;
}

export function setBrake(v, on) {
  v.tailMat.color.copy(on ? BRAKE : TAIL);
}

export function setBlinkers(v, left, right) {
  v.blinkL.opacity = left ? 1 : 0;
  v.blinkR.opacity = right ? 1 : 0;
}

export function spinWheels(v, dist, steer = 0) {
  const a = dist / v.wheelR;
  for (const w of v.wheels) {
    w.spin.rotation.x -= a;
    if (w.front) w.pivot.rotation.y = steer;
  }
}

/* ---------- Колата на играча ---------- */
export function createPlayerCar(paintIdx) {
  const p = PAINTS[paintIdx] || PAINTS[0];
  const v = buildVehicle('sport', p.paint);

  // Неоново подсветяване отдолу
  v.glowMat = new THREE.MeshBasicMaterial({
    map: radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', [0.45, 'rgba(255,255,255,0.35)']),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.2).rotateX(-Math.PI / 2), v.glowMat);
  glow.position.y = 0.03;
  glow.renderOrder = 2;
  v.group.add(glow);

  // Фарове
  const spot = new THREE.SpotLight(0xe4ecff, 90, 110, 0.42, 0.6, 1.3);
  spot.position.set(0, 0.8, -2.0);
  const target = new THREE.Object3D();
  target.position.set(0, 0, -30);
  spot.target = target;
  v.group.add(spot, target);

  const beamMat = new THREE.MeshBasicMaterial({
    map: radialTexture('rgba(200,220,255,0.9)', 'rgba(200,220,255,0)', [0.4, 'rgba(200,220,255,0.35)']),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(6, 26).rotateX(-Math.PI / 2), beamMat);
  beam.position.set(0, 0.025, -15);
  beam.renderOrder = 2;
  v.group.add(beam);

  // Пламъци от нитрото
  v.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 1.8, 5), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameGeo = new THREE.ConeGeometry(0.1, 0.9, 12).rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.45);
  v.flames = [-0.42, 0.42].map((x) => {
    const f = new THREE.Mesh(flameGeo, v.flameMat);
    f.position.set(x, 0.38, 2.28);
    f.visible = false;
    v.body.add(f);
    return f;
  });

  v.setPaint = (i) => {
    const pp = PAINTS[i] || PAINTS[0];
    v.paint.color.set(pp.paint);
    v.glowMat.color.set(pp.glow).multiplyScalar(2.2);
  };
  v.setPaint(paintIdx);
  return v;
}
