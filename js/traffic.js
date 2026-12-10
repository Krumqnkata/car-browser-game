import * as THREE from 'three';
import { createVehicle, setBrake, setBlinkers, spinWheels } from './vehicles.js';
import { LANES } from './world.js';

const COLORS = [
  ['#e9e9e6', 18], ['#a9adb3', 16], ['#55585e', 14], ['#141518', 14], ['#1a2f5c', 8], ['#8c1218', 7],
  ['#2f5f8a', 5], ['#5c1420', 4], ['#1d3b2a', 4], ['#bba98a', 4], ['#d8d2c0', 3], ['#6f7340', 2],
];
const TYPES = [
  ['sedan', 18], ['hatch', 18], ['wagon', 12], ['suv', 12], ['exec', 6], ['ev', 3], ['van', 7], ['pickup', 5], ['sport', 2], ['gt', 2], ['muscle', 2],
  ['lada', 6], ['truck', 6], ['semi', 4], ['bus', 2], ['police', 1.2],
];
const BIG = new Set(['truck', 'semi', 'bus', 'tractor']);
// бавните: жигулата и тракторът, в най-дясната лента
const SLOW = { lada: 0.72, tractor: 0.42 };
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
    this.copMax = 52;
    this.configure({});
  }

  configure({ twoWay = false, density = 1, city = false, rural = false }) {
    this.twoWay = twoWay;
    this.density = density;
    this.city = city;
    this.dirs = twoWay ? [-1, -1, 1, 1] : [1, 1, 1, 1];
    this.laneSpeed = twoWay ? [21, 24, 23, 19] : [27, 24, 21, 18];
    this.types = city ? [...TYPES, ['taxi', 6]] : rural ? [...TYPES, ['tractor', 2.5]] : TYPES;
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

  trySpawn(diff, zAt = null) {
    const z = zAt ?? SPAWN_Z - Math.random() * 60;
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
      if (key === 'tractor' && lane !== (this.twoWay ? 3 : 3)) key = 'lada';
      const v = this.get(key);
      v.chaser = false;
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
      const k = SLOW[key] || (BIG.has(key) ? 0.75 : key === 'sport' || key === 'muscle' || key === 'gt' ? 1.12 : 1);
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

  // пълен път още от старта: колите се разпръскват напред по пътя
  prefill(diff, n = 9) {
    for (let i = 0; i < n * 3 && this.active.length < n; i++) this.trySpawn(diff, -80 - Math.random() * 200);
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
  // Клаксон или мигане с дългите: колата пред играча се отбива. Сирената гони всички в лентата.
  honk(P, range = 80, all = false) {
    const list = this.active
      .filter((v) => !v.wrecked && !v.lc && !v.chaser && v.dir > 0 && Math.abs(v.x - P.x) < 1.8 && v.z < -5 && v.z > -range)
      .sort((a, b) => b.z - a.z);
    let moved = 0;
    for (const v of all ? list : list.slice(0, 1)) {
      const dirs = Math.random() < 0.5 ? [1, -1] : [-1, 1];
      for (const d of dirs) if (this.startLaneChange(v, v.lane + d, 0.3)) { moved++; break; }
    }
    return moved;
  }

  // КАТ: полицейска кола, която гони играча отзад
  spawnChaser(P) {
    const v = this.get('police');
    let lane = 0;
    LANES.forEach((x, i) => { if (Math.abs(x - P.x) < Math.abs(LANES[lane] - P.x)) lane = i; });
    Object.assign(v, { chaser: true, lane, dir: 1, x: LANES[lane], z: 95, yaw: 0, lc: null, wrecked: false, spinV: 0, passed: true, minGap: Infinity, base: 0, speed: Math.min(P.speed + 4, this.copMax) });
    v.group.position.set(v.x, 0, v.z);
    v.group.rotation.set(0, 0, 0);
    setBlinkers(v, false, false);
    this.active.push(v);
    return v;
  }

  get chasers() {
    return this.active.filter((v) => v.chaser && !v.wrecked);
  }

  updateChaser(v, dt, P, ev) {
    // патрулката има таван на скоростта и ускорява като истинска кола: ако караш бързо, ѝ бягаш
    // зад играча държи около 2 м дистанция (не те блъска, а те притиска)
    const gap = v.z - v.halfL - P.halfL;
    const behindMe = Math.abs(v.x - P.x) < v.halfW + P.halfW + 0.4;
    const desired = Math.min(behindMe && gap < 2.5 ? P.speed - (2.5 - gap) * 2 : P.speed + (gap > 25 ? 12 : gap > 8 ? 5 : 1.5), this.copMax);
    v.speed += THREE.MathUtils.clamp(desired - v.speed, -14 * dt, 4.2 * dt * Math.max(0.25, 1 - (v.speed / (this.copMax + 4)) ** 2));
    // заобикаля колите пред себе си, иначе се лепи за играча
    let tx = P.x;
    const blocked = (x) => this.active.some((o) => o !== v && !o.chaser && Math.abs(o.x - x) < 2 && o.z < v.z && v.z - o.z < 20 + o.halfL);
    if (blocked(v.x)) {
      let best = null;
      for (const lx of LANES) if (!blocked(lx) && (best === null || Math.abs(lx - v.x) < Math.abs(best - v.x))) best = lx;
      if (best !== null) tx = best;
    }
    const dx = tx - v.x;
    v.x += THREE.MathUtils.clamp(dx, -5.5 * dt, 5.5 * dt);
    v.yaw = THREE.MathUtils.clamp(-dx * 0.05, -0.12, 0.12);
    setBrake(v, desired < v.speed - 1);
    // удар с друга кола: полицаят излиза от играта
    for (const o of this.active) {
      if (o === v || o.chaser || o.wrecked) continue;
      if (Math.abs(o.z - v.z) < o.halfL + v.halfL - 0.2 && Math.abs(o.x - v.x) < o.halfW + v.halfW - 0.1) {
        v.wrecked = o.wrecked = true;
        v.spinV = (Math.random() - 0.5) * 6;
        o.spinV = (Math.random() - 0.5) * 3;
        ev.copCrash++;
        break;
      }
    }
    const behind = v.z;
    if (behind > -3 && behind < v.halfL + P.halfL + 6 && Math.abs(v.x - P.x) < 3) ev.copClose = true;
    ev.copDist = Math.min(ev.copDist ?? Infinity, Math.max(0, behind - v.halfL - P.halfL));
  }

  update(dt, P, diff, allowSpawn) {
    this.time += dt;
    const ev = { crash: null, nearMiss: 0, oncoming: 0, escaped: 0, copCrash: 0, copClose: false, copDist: null };
    const target = Math.round((11 + diff * 11) * this.density);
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
      if (v.chaser && !v.wrecked) {
        this.updateChaser(v, dt, P, ev);
      } else if (v.wrecked) {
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

      if (v.chaser && v.z > 150 && !v.wrecked) ev.escaped++;
      if ((v.chaser ? v.z > 150 : v.z > 45) || v.z < -480) {
        v.chaser = false;
        this.release(v);
        this.active.splice(i, 1);
      }
    }
    return ev;
  }
}
