import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* Процедурни обекти покрай пътя. Всеки връща една геометрия с цветове по върховете,
   за да се рисува с един InstancedMesh. */

const tmpC = new THREE.Color();

function hash(x, y, z) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function bumpy(geo, amt) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const k = (hash(Math.round(v.x * 10), Math.round(v.y * 10), Math.round(v.z * 10)) - 0.5) * 2 * amt;
    v.addScaledVector(n, k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Оцветява геометрията; jitter дава лека разлика по стени
function paint(geo, color, jitter = 0.08, grad = null) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const base = new THREE.Color(color);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let i = 0; i < n; i += 3) {
    const j = 1 + (Math.random() - 0.5) * 2 * jitter;
    for (let k = 0; k < 3; k++) {
      tmpC.copy(base).multiplyScalar(j);
      if (grad) {
        const y = g.attributes.position.getY(i + k);
        const t = (y - min.y) / (max.y - min.y || 1);
        tmpC.lerp(grad.color, Math.max(0, Math.min(1, (t - grad.from) / (1 - grad.from))) * grad.amount);
      }
      col.set([tmpC.r, tmpC.g, tmpC.b], (i + k) * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

const merge = (list) => mergeGeometries(list, false);
const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const blob = (r, d = 1, amt = 0.2) => bumpy(new THREE.IcosahedronGeometry(r, d), amt * r);

export const PROPS = {
  tree() {
    return merge([
      paint(cyl(0.12, 0.2, 2.6).translate(0, 1.3, 0), '#5a4330'),
      paint(blob(1.7, 1, 0.22).translate(0, 3.9, 0), '#4d6a2b', 0.12, { color: new THREE.Color('#7e9a3e'), from: 0.4, amount: 0.4 }),
      paint(blob(1.2, 1, 0.22).translate(0.9, 3.2, 0.4), '#46622a', 0.12),
      paint(blob(1.25, 1, 0.22).translate(-0.8, 3.4, -0.4), '#4a6629', 0.12),
    ]);
  },
  poplar() {
    return merge([
      paint(cyl(0.1, 0.16, 2).translate(0, 1, 0), '#55432f'),
      paint(blob(1, 2, 0.15).scale(1.15, 4.4, 1.15).translate(0, 5.6, 0), '#4b6a2a', 0.1, { color: new THREE.Color('#86a043'), from: 0.5, amount: 0.35 }),
    ]);
  },
  cypress() {
    return merge([
      paint(cyl(0.1, 0.14, 1).translate(0, 0.5, 0), '#4a3a2a'),
      paint(blob(1, 2, 0.12).scale(0.8, 3.6, 0.8).translate(0, 3.6, 0), '#2d4528', 0.1),
    ]);
  },
  bush() {
    return paint(blob(0.9, 1, 0.25).scale(1.4, 0.8, 1.2).translate(0, 0.5, 0), '#4b622d', 0.15);
  },
  pine(snow = false) {
    const parts = [paint(cyl(0.12, 0.2, 1.6).translate(0, 0.8, 0), '#4a3626')];
    for (let i = 0; i < 4; i++) {
      const r = 1.9 - i * 0.42;
      const g = new THREE.ConeGeometry(r, 2.4, 9).translate(0, 1.6 + i * 1.3, 0);
      parts.push(paint(g, '#24402a', 0.1, snow ? { color: new THREE.Color('#eef2f6'), from: 0.15, amount: 0.85 } : null));
    }
    return merge(parts);
  },
  palm() {
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 2.5, 0), new THREE.Vector3(0.7, 5, 0), new THREE.Vector3(1.4, 7, 0)];
    const curve = new THREE.CatmullRomCurve3(pts);
    const trunk = new THREE.TubeGeometry(curve, 10, 0.2, 7, false);
    const top = curve.getPoint(1);
    const fr = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      const pos = [];
      const N = 7;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        const P = (t) => {
          const l = t * 3.4;
          return [top.x + Math.cos(a) * l, top.y + Math.sin(t * Math.PI * 0.7) * 0.7 - t * t * 1.9, top.z + Math.sin(a) * l];
        };
        const W = (t) => 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05));
        const px = -Math.sin(a), pz = Math.cos(a);
        const p0 = P(t0), p1 = P(t1), w0 = W(t0), w1 = W(t1);
        const A = [p0[0] - px * w0, p0[1], p0[2] - pz * w0], B = [p0[0] + px * w0, p0[1], p0[2] + pz * w0];
        const C = [p1[0] - px * w1, p1[1], p1[2] - pz * w1], D = [p1[0] + px * w1, p1[1], p1[2] + pz * w1];
        pos.push(...A, ...C, ...B, ...B, ...C, ...D);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      fr.push(paint(g, '#3f6a2a', 0.15));
    }
    return merge([paint(trunk, '#7a654a', 0.1), ...fr]);
  },
  cactus() {
    const c = '#3f6b3a';
    const parts = [paint(new THREE.CapsuleGeometry(0.32, 4.2, 4, 10).translate(0, 2.4, 0), c, 0.06)];
    for (const [sx, y, h] of [[1, 2.2, 1.4], [-1, 2.8, 1.1]]) {
      parts.push(paint(new THREE.CapsuleGeometry(0.22, 0.6, 4, 8).rotateZ(Math.PI / 2).translate(sx * 0.6, y, 0), c, 0.06));
      parts.push(paint(new THREE.CapsuleGeometry(0.22, h, 4, 8).translate(sx * 0.95, y + h / 2, 0), c, 0.06));
    }
    return merge(parts);
  },
  rock(color = '#7b7570') {
    return paint(bumpy(new THREE.DodecahedronGeometry(1.2, 1), 0.35).scale(1.4, 0.8, 1.1).translate(0, 0.35, 0), color, 0.12);
  },
  redrock() {
    return paint(bumpy(new THREE.DodecahedronGeometry(1.6, 1), 0.5).scale(1.3, 1.1, 1.2).translate(0, 0.6, 0), '#9a5634', 0.12);
  },
  snowbank() {
    return paint(blob(1.2, 1, 0.15).scale(2.2, 0.5, 1.4), '#e9eef3', 0.04);
  },
  house() {
    const walls = paint(new THREE.BoxGeometry(6, 3.2, 8).translate(0, 1.6, 0), '#e6dfcf', 0.03);
    const s = new THREE.Shape([new THREE.Vector2(-3.5, 0), new THREE.Vector2(3.5, 0), new THREE.Vector2(0, 2)]);
    const roof = new THREE.ExtrudeGeometry(s, { depth: 8.8, bevelEnabled: false }).translate(0, 3.2, -4.4);
    const parts = [walls, paint(roof, '#a04a2e', 0.06)];
    for (const sx of [-1, 1]) {
      for (const z of [-2.2, 0.6, 2.8]) parts.push(paint(new THREE.BoxGeometry(0.06, 1.1, 1.0).translate(sx * 3.01, 1.8, z), '#2c3238', 0.02));
    }
    parts.push(paint(new THREE.BoxGeometry(0.6, 1.4, 0.6).translate(1.4, 5.0, 1.5), '#8a7f72', 0.03));
    return merge(parts);
  },
  pole() {
    return merge([
      paint(cyl(0.12, 0.15, 10, 7).translate(0, 5, 0), '#5d4a37', 0.05),
      paint(new THREE.BoxGeometry(2.2, 0.14, 0.14).translate(0, 9.4, 0), '#5d4a37', 0.05),
    ]);
  },
  delineator() {
    return merge([
      paint(new THREE.BoxGeometry(0.12, 1.0, 0.12).translate(0, 0.5, 0), '#f1f1ec', 0.02),
      paint(new THREE.BoxGeometry(0.13, 0.25, 0.13).translate(0, 0.82, 0), '#1a1a1a', 0.02),
    ]);
  },
  railpost() {
    return paint(new THREE.BoxGeometry(0.1, 0.75, 0.14).translate(0, 0.37, 0), '#8c9096', 0.05);
  },
  lamp() {
    return merge([
      paint(cyl(0.08, 0.13, 9, 8).translate(0, 4.5, 0), '#5b5f66', 0.03),
      paint(new THREE.BoxGeometry(1.9, 0.1, 0.12).translate(-0.95, 8.9, 0), '#5b5f66', 0.03),
    ]);
  },
};

/* ---------- Пейзаж, който се движи и рециклира ---------- */
const dummy = new THREE.Object3D();

export class Scenery {
  constructor(parent, near, far) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.near = near;
    this.far = far;
    this.span = near - far;
    this.kinds = [];
    this.objects = [];
  }

  add(geo, mat, count, place, { regular = false, cast = true, tint = null } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = cast;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const kind = { mesh, place, tint, items: [] };
    for (let i = 0; i < count; i++) {
      const it = { z: regular ? this.near - (i / count) * this.span : this.near - Math.random() * this.span, x: 0, y: 0, ry: 0, s: 1 };
      place(it, i);
      kind.items.push(it);
      this.write(kind, i);
    }
    this.group.add(mesh);
    this.kinds.push(kind);
    return mesh;
  }

  write(kind, i) {
    const it = kind.items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry, 0);
    if (it.sv) dummy.scale.set(it.s, it.sv, it.s);
    else dummy.scale.setScalar(it.s);
    dummy.updateMatrix();
    kind.mesh.setMatrixAt(i, dummy.matrix);
    if (kind.tint) {
      kind.tint(it, tmpC);
      kind.mesh.setColorAt(i, tmpC);
    }
  }

  addObject(obj, place, z) {
    const it = { obj, place, z: z ?? this.near - Math.random() * this.span };
    place(it);
    obj.position.z = it.z;
    this.group.add(obj);
    this.objects.push(it);
    return it;
  }

  update(d) {
    this.group.position.z += d;
    const gz = this.group.position.z;
    for (const k of this.kinds) {
      let dirty = false;
      for (let i = 0; i < k.items.length; i++) {
        const it = k.items[i];
        if (it.z + gz > this.near) {
          it.z -= this.span;
          k.place(it, i);
          this.write(k, i);
          dirty = true;
        }
      }
      if (dirty) {
        k.mesh.instanceMatrix.needsUpdate = true;
        if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
      }
    }
    for (const it of this.objects) {
      if (it.z + gz > this.near + (it.extra || 0)) {
        it.z -= this.span;
        it.place(it);
        it.obj.position.z = it.z;
      }
    }
  }
}
