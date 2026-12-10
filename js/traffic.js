import * as THREE from 'three';
import { createVehicle, setBrake, setBlinkers, spinWheels } from './vehicles.js';
import { LANES } from './world.js';

const COLORS = [
  ['#e9e9e6', 18], ['#a9adb3', 16], ['#55585e', 14], ['#141518', 14], ['#1a2f5c', 8], ['#8c1218', 7],
  ['#2f5f8a', 5], ['#5c1420', 4], ['#1d3b2a', 4], ['#bba98a', 4], ['#d8d2c0', 3], ['#6f7340', 2],
];
const TYPES = [
  ['sedan', 22], ['hatch', 20], ['wagon', 10], ['suv', 14], ['van', 7], ['pickup', 6], ['sport', 3], ['muscle', 2],
  ['truck', 6], ['semi', 4], ['bus', 2], ['police', 1.2],
];
const BIG = new Set(['truck', 'semi', 'bus']);
const SPAWN_Z = -270;

const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (t) => t * t * (3 - 2 * t);
function weighted(list) {
  const total = list.reduce((s, x) => s + x[1], 0);
  let r = Math.random() * total;
  for (const [v, w] of list) if ((r -= w) <= 0) return v;
  return list[0][0];
}

export class Traffic {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.pool = {};
    this.time = 0;
    this.configure({});
  }

  configure({ twoWay = false, density = 1, city = false }) {
    this.twoWay = twoWay;
    this.density = density;
    this.city = city;
    this.dirs = twoWay ? [-1, -1, 1, 1] : [1, 1, 1, 1];
    this.laneSpeed = twoWay ? [21, 24, 23, 19] : [27, 24, 21, 18];
    this.types = city ? [...TYPES, ['taxi', 6]] : TYPES;
  }

  reset() {
    for (const v of this.active) this.release(v);
    this.active.length = 0;
    this.spawnCd = 0.5;
    this.lcTimer = 3;
  }

  get(key) {
    const list = (this.pool[key] ||= []);
    let v = list.pop();
    const color = key === 'police' ? '#f2f2f0' : key === 'taxi' ? '#e8b416' : weighted(COLORS);
    if (!v) {
      const type = key === 'police' || key === 'taxi' ? 'sedan' : key;
      v = createVehicle(type, color, { police: key === 'police', taxi: key === 'taxi', stripe: key === 'police' ? 0x1a3c8c : null });
      v.key = key;
    } else v.paint.color.set(color);
    this.scene.add(v.group);
    return v;
  }

  release(v) {
    this.scene.remove(v.group);
    this.pool[v.key].push(v);
  }

  laneOf(v) {
    return v.lc ? v.lc.to : v.lane;
  }

  occupied(lane, z, range, ignore) {
    for (const v of this.active) {
      if (v === ignore) continue;
      if ((v.lane === lane || this.laneOf(v) === lane) && Math.abs(v.z - z) < range + v.halfL) return true;
    }
    return false;
  }

  trySpawn(diff) {
    const z = SPAWN_Z - Math.random() * 60;
    const near = new Set();
    for (const v of this.active) {
      if (Math.abs(v.z - z) < 18 + v.halfL) {
        near.add(v.lane);
        if (v.lc) near.add(v.lc.to);
      }
    }
    if (near.size >= 3) return false;
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    for (const lane of order) {
      const dir = this.dirs[lane];
      if (near.has(lane) || this.occupied(lane, z, dir < 0 ? 40 : 24)) continue;
      // насрещните коли са по-редки
      if (dir < 0 && Math.random() < 0.35) continue;
      let key = weighted(this.types);
      const outer = this.twoWay ? lane === 0 || lane === 3 : lane >= 2;
      if (BIG.has(key) && !outer) key = 'sedan';
      const v = this.get(key);
      v.lane = lane;
      v.dir = dir;
      v.x = LANES[lane];
      v.z = z;
      v.yaw = 0;
      v.lc = null;
      v.wrecked = false;
      v.spinV = 0;
      v.passed = false;
      v.minGap = Infinity;
      const k = BIG.has(key) ? 0.75 : key === 'sport' || key === 'muscle' ? 1.12 : 1;
      v.base = (this.laneSpeed[lane] + rand(-2, 2) + diff * 4) * k;
      v.speed = v.base;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.set(0, dir < 0 ? Math.PI : 0, 0);
      setBlinkers(v, false, false);
      setBrake(v, false);
      this.active.push(v);
      return true;
    }
    return false;
  }

  startLaneChange(v, to, delay = 0.9) {
    if (to < 0 || to > 3 || this.dirs[to] !== v.dir || this.occupied(to, v.z, 16, v)) return false;
    v.lc = { from: v.x, to, dir: Math.sign(to - v.lane), t: 0.9 - delay };
    return true;
  }

  laneChanges(diff) {
    const c = this.active.filter((v) => !v.lc && !v.wrecked && v.dir > 0 && !BIG.has(v.key) && v.z < -50 && v.z > -220);
    if (!c.length) return;
    const v = c[(Math.random() * c.length) | 0];
    this.startLaneChange(v, v.lane + (Math.random() < 0.5 ? -1 : 1));
  }

  // Клаксон: колата пред играча се отбива, ако има място
  honk(P) {
    let best = null;
    for (const v of this.active) {
      if (v.wrecked || v.lc || v.dir < 0) continue;
      if (Math.abs(v.x - P.x) < 1.8 && v.z < -5 && v.z > -80 && (!best || v.z > best.z)) best = v;
    }
    if (!best) return false;
    const dirs = Math.random() < 0.5 ? [1, -1] : [-1, 1];
    for (const d of dirs) if (this.startLaneChange(best, best.lane + d, 0.3)) return true;
    return false;
  }

  update(dt, P, diff, allowSpawn) {
    this.time += dt;
    const ev = { crash: null, nearMiss: 0, oncoming: 0 };
    const target = Math.round((6 + diff * 12) * this.density);
    this.spawnCd -= dt;
    if (allowSpawn && this.active.length < target && this.spawnCd <= 0) {
      this.spawnCd = this.trySpawn(diff) ? rand(0.25, 0.8) * (1 - diff * 0.5) : 0.12;
    }
    this.lcTimer -= dt;
    if (allowSpawn && this.lcTimer <= 0) {
      this.lcTimer = rand(1.5, 3.5) * (1.3 - diff * 0.6);
      if (diff > 0.04) this.laneChanges(diff);
    }
    const blink = Math.floor(this.time * 3) % 2 === 0;
    const flash = Math.floor(this.time * 6) % 2 === 0;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const v = this.active[i];
      if (v.wrecked) {
        v.speed = Math.max(0, v.speed - 20 * dt);
        v.yaw += v.spinV * dt;
        v.spinV *= Math.exp(-1.5 * dt);
        setBrake(v, true);
      } else {
        let desired = v.base;
        const lane = this.laneOf(v);
        for (const o of this.active) {
          if (o === v || o.dir !== v.dir) continue;
          if (this.laneOf(o) !== lane && o.lane !== lane) continue;
          const ahead = (v.z - o.z) * v.dir > 0;
          const gap = Math.abs(v.z - o.z) - v.halfL - o.halfL;
          if (ahead && gap < 16) desired = Math.min(desired, o.speed * (gap < 6 ? 0.8 : 0.97));
        }
        if (v.dir > 0 && v.z > -1 && Math.abs(v.x - P.x) < v.halfW + P.halfW + 0.3) desired = Math.min(desired, P.speed - 1.5);
        desired = Math.max(0, desired);
        const braking = desired < v.speed - 0.6;
        v.speed += THREE.MathUtils.clamp(desired - v.speed, -14 * dt, 3.5 * dt);
        setBrake(v, braking);

        if (v.lc) {
          const lc = v.lc;
          lc.t += dt;
          const p = Math.max(0, (lc.t - 0.9) / 1.6);
          if (p >= 1) {
            v.lane = lc.to;
            v.x = LANES[lc.to];
            v.yaw = 0;
            v.lc = null;
            setBlinkers(v, false, false);
          } else {
            v.x = THREE.MathUtils.lerp(lc.from, LANES[lc.to], smooth(p));
            v.yaw = -Math.sin(p * Math.PI) * lc.dir * 0.06;
            setBlinkers(v, lc.dir < 0 && blink, lc.dir > 0 && blink);
          }
        }
      }
      if (v.lightA) {
        v.lightA.emissiveIntensity = flash ? 5 : 0.2;
        v.lightB.emissiveIntensity = flash ? 0.2 : 5;
      }

      v.z += (P.speed - v.dir * v.speed) * dt;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = (v.dir < 0 ? Math.PI : 0) + v.yaw;
      spinWheels(v, v.speed * dt);

      if (!v.wrecked) {
        const dz = Math.abs(v.z);
        const zOverlap = v.halfL + P.halfL;
        if (dz < zOverlap) {
          const gap = Math.abs(v.x - P.x) - (v.halfW + P.halfW);
          if (gap < v.minGap) v.minGap = gap;
          if (gap < -0.1 && dz < zOverlap - 0.25 && !ev.crash) ev.crash = v;
        } else if (v.z > 0 && !v.passed && v.minGap !== Infinity) {
          v.passed = true;
          if (v.minGap < 0.85 && P.speed * 3.6 > 90) {
            ev.nearMiss++;
            if (v.dir < 0) ev.oncoming++;
          }
        }
      }

      if (v.z > 45 || v.z < -480) {
        this.release(v);
        this.active.splice(i, 1);
      }
    }
    return ev;
  }
}
