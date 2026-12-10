import * as THREE from 'three';
import { buildVehicle, setBrake, setBlinkers, spinWheels } from './car.js';
import { LANES } from './world.js';

const COLORS = ['#c9ced6', '#2b2f3a', '#8a1c22', '#1f4e8c', '#e8e4da', '#3d6b4f', '#b88a2e', '#5a2e6e', '#101014', '#9aa3ad', '#6e1f3c', '#2a6f86'];
const LANE_SPEED = [25, 22, 19, 16];
const SPAWN_Z = -250;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const smooth = (t) => t * t * (3 - 2 * t);

export class Traffic {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.pool = {};
    this.spawnCd = 0;
    this.lcTimer = 3;
    this.time = 0;
  }

  reset() {
    for (const v of this.active) this.release(v);
    this.active.length = 0;
    this.spawnCd = 0.6;
    this.lcTimer = 3;
  }

  get(type) {
    const list = (this.pool[type] ||= []);
    const color = pick(COLORS);
    let v = list.pop();
    if (!v) v = buildVehicle(type, color);
    else v.paint.color.set(color);
    this.scene.add(v.group);
    return v;
  }

  release(v) {
    this.scene.remove(v.group);
    this.pool[v.type].push(v);
  }

  occupied(lane, z, range, ignore) {
    for (const v of this.active) {
      if (v === ignore) continue;
      if ((v.lane === lane || (v.lc && v.lc.to === lane)) && Math.abs(v.z - z) < range + v.halfL) return true;
    }
    return false;
  }

  trySpawn(diff) {
    const z = SPAWN_Z - Math.random() * 50;
    const near = new Set();
    for (const v of this.active) {
      if (Math.abs(v.z - z) < 16) {
        near.add(v.lane);
        if (v.lc) near.add(v.lc.to);
      }
    }
    if (near.size >= 3) return false;
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    for (const lane of order) {
      if (near.has(lane) || this.occupied(lane, z, 22)) continue;
      const r = Math.random();
      let type = r < 0.45 ? 'sedan' : r < 0.7 ? 'suv' : r < 0.84 ? 'sport' : 'truck';
      if (type === 'truck' && lane < 2) type = 'sedan';
      const v = this.get(type);
      v.lane = lane;
      v.x = LANES[lane];
      v.z = z;
      v.yaw = 0;
      v.lc = null;
      v.wrecked = false;
      v.spinV = 0;
      v.passed = false;
      v.minGap = Infinity;
      const slow = type === 'truck' ? 0.78 : type === 'sport' ? 1.15 : 1;
      v.baseSpeed = (LANE_SPEED[lane] + rand(-2, 2) + diff * 5) * slow;
      v.speed = v.baseSpeed;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.set(0, 0, 0);
      setBlinkers(v, false, false);
      setBrake(v, false);
      this.active.push(v);
      return true;
    }
    return false;
  }

  laneChanges(diff) {
    if (diff < 0.05) return;
    const cands = this.active.filter((v) => !v.lc && !v.wrecked && v.type !== 'truck' && v.z < -50 && v.z > -210);
    if (!cands.length) return;
    const v = pick(cands);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const to = v.lane + dir;
    if (to < 0 || to > 3 || this.occupied(to, v.z, 18, v)) return;
    v.lc = { from: v.x, to, dir, t: 0 };
  }

  update(dt, P, diff, allowSpawn) {
    this.time += dt;
    const ev = { crash: null, nearMiss: 0 };

    const target = Math.round(7 + diff * 13);
    this.spawnCd -= dt;
    if (allowSpawn && this.active.length < target && this.spawnCd <= 0) {
      this.spawnCd = this.trySpawn(diff) ? rand(0.2, 0.7) * (1 - diff * 0.6) : 0.1;
    }
    this.lcTimer -= dt;
    if (allowSpawn && this.lcTimer <= 0) {
      this.lcTimer = rand(1.2, 3.2) * (1.4 - diff);
      this.laneChanges(diff);
    }

    const blinkOn = Math.floor(this.time * 3.2) % 2 === 0;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const v = this.active[i];

      if (v.wrecked) {
        v.speed = Math.max(0, v.speed - 22 * dt);
        v.yaw += v.spinV * dt;
        v.spinV *= Math.exp(-1.5 * dt);
        setBrake(v, true);
      } else {
        let desired = v.baseSpeed;
        for (const o of this.active) {
          if (o === v) continue;
          const sameLane = o.lane === v.lane || (o.lc && o.lc.to === v.lane) || (v.lc && (o.lane === v.lc.to));
          if (sameLane && o.z < v.z && v.z - o.z < 12 + v.halfL + o.halfL) desired = Math.min(desired, o.speed * 0.95);
        }
        if (v.z > -1 && Math.abs(v.x - P.x) < v.halfW + P.halfW + 0.4) desired = Math.min(desired, P.speed - 1.5);
        desired = Math.max(0, desired);
        const braking = desired < v.speed - 0.6;
        v.speed += THREE.MathUtils.clamp(desired - v.speed, -14 * dt, 4 * dt);
        setBrake(v, braking);

        if (v.lc) {
          const lc = v.lc;
          lc.t += dt;
          const p = Math.max(0, (lc.t - 0.9) / 1.5);
          if (p >= 1) {
            v.lane = lc.to;
            v.x = LANES[lc.to];
            v.yaw = 0;
            v.lc = null;
            setBlinkers(v, false, false);
          } else {
            v.x = THREE.MathUtils.lerp(lc.from, LANES[lc.to], smooth(p));
            v.yaw = -Math.sin(p * Math.PI) * lc.dir * 0.07;
            setBlinkers(v, lc.dir < 0 && blinkOn, lc.dir > 0 && blinkOn);
          }
        }
      }

      v.z += (P.speed - v.speed) * dt;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
      spinWheels(v, v.speed * dt);

      // Сблъсък и разминаване на косъм
      if (!v.wrecked) {
        const dz = Math.abs(v.z);
        const zOverlap = v.halfL + P.halfL;
        if (dz < zOverlap) {
          const gap = Math.abs(v.x - P.x) - (v.halfW + P.halfW);
          if (gap < v.minGap) v.minGap = gap;
          if (gap < -0.1 && dz < zOverlap - 0.25 && !ev.crash) ev.crash = v;
        } else if (v.z > 0 && !v.passed && v.minGap !== Infinity) {
          v.passed = true;
          if (v.minGap < 0.85 && P.speed * 3.6 > 90) ev.nearMiss++;
        }
      }

      if (v.z > 30 || v.z < -440) {
        this.release(v);
        this.active.splice(i, 1);
      }
    }
    return ev;
  }
}

/* ---------- Монети и нитро ---------- */
export class Pickups {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.pool = { coin: [], nitro: [] };
    this.coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.1, 28).rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 0.9, roughness: 0.25, emissive: new THREE.Color(1, 0.55, 0.05), emissiveIntensity: 1.4 });
    this.nitroGeo = new THREE.CapsuleGeometry(0.28, 0.55, 6, 14);
    this.nitroMat = new THREE.MeshStandardMaterial({ color: 0x1a8cff, metalness: 0.6, roughness: 0.3, emissive: new THREE.Color(0.2, 1.4, 3.2), emissiveIntensity: 1 });
    this.ringGeo = new THREE.TorusGeometry(0.7, 0.04, 8, 40);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 4) });
    this.reset();
  }

  reset() {
    for (const p of this.active) this.release(p);
    this.active.length = 0;
    this.coinDist = 260;
    this.nitroDist = 900;
  }

  get(kind) {
    let p = this.pool[kind].pop();
    if (!p) {
      const mesh = new THREE.Group();
      if (kind === 'coin') mesh.add(new THREE.Mesh(this.coinGeo, this.coinMat));
      else mesh.add(new THREE.Mesh(this.nitroGeo, this.nitroMat), new THREE.Mesh(this.ringGeo, this.ringMat));
      p = { kind, mesh };
    }
    this.scene.add(p.mesh);
    this.active.push(p);
    return p;
  }

  release(p) {
    this.scene.remove(p.mesh);
    this.pool[p.kind].push(p);
  }

  spawn(kind, lane, z) {
    const p = this.get(kind);
    p.x = LANES[lane];
    p.z = z;
    p.phase = Math.random() * 6;
    p.mesh.position.set(p.x, 1, z);
  }

  update(dt, P, allowSpawn) {
    const events = [];
    const d = P.speed * dt;
    if (allowSpawn) {
      this.coinDist -= d;
      this.nitroDist -= d;
      if (this.coinDist <= 0) {
        const lane = (Math.random() * 4) | 0;
        const n = 5 + ((Math.random() * 4) | 0);
        for (let i = 0; i < n; i++) this.spawn('coin', lane, SPAWN_Z - i * 6);
        this.coinDist = rand(220, 420);
      }
      if (this.nitroDist <= 0) {
        this.spawn('nitro', (Math.random() * 4) | 0, SPAWN_Z - 20);
        this.nitroDist = rand(800, 1300);
      }
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.z += d;
      p.phase += dt;
      p.mesh.position.set(p.x, 1 + Math.sin(p.phase * 3) * 0.15, p.z);
      p.mesh.rotation.y += dt * 3;
      let gone = p.z > 20;
      if (!gone && Math.abs(p.z) < 2.6 && Math.abs(p.x - P.x) < 1.4) {
        events.push({ kind: p.kind, pos: p.mesh.position.clone() });
        gone = true;
      }
      if (gone) {
        this.release(p);
        this.active.splice(i, 1);
      }
    }
    return events;
  }
}
