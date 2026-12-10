import * as THREE from 'three';
let dot = null;
function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}

export class Sparks {
  constructor(scene, max = 700) {
    this.max = max;
    this.next = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.13, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.alive = 0;
  }

  emit(o, n, { color = [4, 1.8, 0.5], speed = 7, up = 3, dir = [0, 0, 0], life = 0.6, jitter = 0.2 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (i + 1) % this.max;
      const j = i * 3;
      this.pos[j] = o.x + (Math.random() - 0.5) * jitter;
      this.pos[j + 1] = o.y + (Math.random() - 0.5) * jitter;
      this.pos[j + 2] = o.z + (Math.random() - 0.5) * jitter;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.3 + Math.random() * 0.7);
      this.vel[j] = Math.sin(ph) * Math.cos(th) * s + dir[0];
      this.vel[j + 1] = Math.abs(Math.cos(ph)) * s * 0.5 + up * Math.random() + dir[1];
      this.vel[j + 2] = Math.sin(ph) * Math.sin(th) * s + dir[2];
      const b = 0.7 + Math.random() * 0.5;
      this.base[j] = color[0] * b;
      this.base[j + 1] = color[1] * b;
      this.base[j + 2] = color[2] * b;
      this.life[i] = this.maxLife[i] = life * (0.5 + Math.random() * 0.7);
    }
    this.alive = this.max;
  }

  update(dt, dz) {
    if (!this.alive) return;
    let count = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -999;
        continue;
      }
      count++;
      this.vel[j + 1] -= 16 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt + dz;
      if (this.pos[j + 1] < 0.03) {
        this.pos[j + 1] = 0.03;
        this.vel[j + 1] *= -0.35;
        this.vel[j] *= 0.7;
        this.vel[j + 2] *= 0.7;
      }
      const f = this.life[i] / this.maxLife[i];
      this.col[j] = this.base[j] * f;
      this.col[j + 1] = this.base[j + 1] * f;
      this.col[j + 2] = this.base[j + 2] * f;
    }
    this.alive = count;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.max; i++) this.pos[i * 3 + 1] = -999;
    this.posAttr.needsUpdate = true;
    this.alive = 0;
  }
}

export class SpeedLines {
  constructor(scene, n = 90) {
    this.n = n;
    this.data = [];
    this.pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) this.data.push(this.reset({}, -10 - Math.random() * 120));
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.attr);
    this.mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  reset(d, z) {
    d.x = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 9);
    d.y = 0.3 + Math.random() * 6.5;
    d.z = z;
    d.len = 3 + Math.random() * 6;
    return d;
  }

  update(dt, speed, intensity, camX) {
    this.mat.opacity += (intensity * 0.18 - this.mat.opacity) * Math.min(1, dt * 6);
    this.lines.visible = this.mat.opacity > 0.01;
    if (!this.lines.visible) return;
    const k = speed / 50;
    for (let i = 0; i < this.n; i++) {
      const d = this.data[i];
      d.z += speed * 1.5 * dt;
      if (d.z > 14) this.reset(d, -110 - Math.random() * 30);
      const j = i * 6;
      this.pos[j] = this.pos[j + 3] = d.x + camX;
      this.pos[j + 1] = this.pos[j + 4] = d.y;
      this.pos[j + 2] = d.z;
      this.pos[j + 5] = d.z - d.len * k;
    }
    this.attr.needsUpdate = true;
  }
}
