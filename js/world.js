import * as THREE from 'three';

export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const ROAD_HALF = 7;

const ROAD_LEN = 680;
const NEAR = 45;
const ROAD_Z = NEAR - ROAD_LEN / 2;
const TILE = 28;
const LAMP_GAP = 38;
const BUILD_FAR = -620;

export function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function radialTexture(inner, outer, mid) {
  return canvasTexture(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, inner);
    if (mid) gr.addColorStop(mid[0], mid[1]);
    gr.addColorStop(1, outer);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
}

const hdr = (r, g, b) => new THREE.Color(r, g, b);

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.buildSky();
    this.buildRoad();
    this.buildGround();
    this.buildBarriers();
    this.buildLamps();
    this.buildBuildings();
  }

  /* ---------- Небе, слънце, силует на града ---------- */
  buildSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x020008) },
        mid: { value: new THREE.Color(0x12052a) },
        horizon: { value: new THREE.Color(0x5a1647) },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vDir;
        void main(){ float h = vDir.y;
          vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.16, h));
          c = mix(c, top, smoothstep(0.14, 0.55, h));
          c = mix(c, horizon * 0.6, smoothstep(0.0, -0.2, h));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // Звезди
    const n = 1400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const y = 0.08 + Math.random() * 0.92;
      const r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(th) * r * 900;
      pos[i * 3 + 1] = y * 900;
      pos[i * 3 + 2] = Math.sin(th) * r * 900;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);

    // Ретро слънце
    const sunMat = new THREE.ShaderMaterial({
      fog: false,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv;
        void main(){
          float y = vUv.y;
          if (y < 0.55) { float s = fract(y * 13.0); if (s < (0.55 - y) * 1.15) discard; }
          vec3 c = mix(vec3(1.0, 0.06, 0.45), vec3(1.0, 0.7, 0.18), smoothstep(0.05, 0.98, y));
          gl_FragColor = vec4(c * 0.95, 1.0);
        }`,
    });
    this.sun = new THREE.Mesh(new THREE.CircleGeometry(170, 64), sunMat);
    this.sun.position.set(0, 95, -900);
    this.sun.renderOrder = -8;
    this.scene.add(this.sun);

    const haloTex = radialTexture('rgba(255,60,140,0.55)', 'rgba(255,60,140,0)', [0.45, 'rgba(255,40,120,0.18)']);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.halo.position.set(0, 80, -905);
    this.halo.renderOrder = -9;
    this.scene.add(this.halo);

    this.skylines = [];
    const layers = [
      { z: -860, tint: '#1a0a33', win: 0.35, y: 25 },
      { z: -820, tint: '#0b0418', win: 0.55, y: 20 },
    ];
    layers.forEach((L, li) => {
      const tex = canvasTexture(2048, 512, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        let x = 0;
        while (x < w) {
          const bw = 30 + Math.random() * 90;
          const bh = (li === 0 ? 50 : 25) + Math.pow(Math.random(), 1.5) * (li === 0 ? 150 : 110);
          g.fillStyle = L.tint;
          g.fillRect(x, h - bh, bw, bh);
          if (Math.random() < 0.15) g.fillRect(x + bw / 2 - 2, h - bh - 30, 4, 30);
          for (let wy = h - bh + 8; wy < h - 6; wy += 9) {
            for (let wx = x + 5; wx < x + bw - 5; wx += 8) {
              if (Math.random() < 0.18) {
                const c = Math.random();
                g.fillStyle = c < 0.6 ? `rgba(255,200,140,${L.win})` : c < 0.8 ? `rgba(120,220,255,${L.win})` : `rgba(255,90,190,${L.win})`;
                g.fillRect(wx, wy, 3, 4);
              }
            }
          }
          x += bw + Math.random() * 6;
        }
      });
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(3400, 3400 / 4),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false })
      );
      m.position.set(0, 3400 / 8 - L.y, L.z);
      m.renderOrder = -7 + li;
      this.scene.add(m);
      this.skylines.push(m);
    });
  }

  /* ---------- Път ---------- */
  buildRoad() {
    const pxm = 512 / 14;
    const tex = canvasTexture(512, 1024, (g, w, h) => {
      g.fillStyle = '#1c1b24';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16000; i++) {
        const v = (18 + Math.random() * 34) | 0;
        g.fillStyle = `rgba(${v + 8},${v + 6},${v + 16},0.45)`;
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      for (const lane of LANES) {
        for (const off of [-0.75, 0.75]) {
          const x = (lane + off + 7) * pxm;
          const gr = g.createLinearGradient(x - 14, 0, x + 14, 0);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(0.5, 'rgba(0,0,0,0.22)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr;
          g.fillRect(x - 14, 0, 28, h);
        }
      }
      g.fillStyle = '#ece8f6';
      for (const e of [-6.55, 6.55]) g.fillRect((e + 7) * pxm - 0.08 * pxm, 0, 0.16 * pxm, h);
      g.fillStyle = '#e2deee';
      for (const d of [-3.5, 0, 3.5]) {
        for (let s = 0; s < TILE; s += 14) g.fillRect((d + 7) * pxm - 0.07 * pxm, s * pxm, 0.14 * pxm, 6 * pxm);
      }
    });
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, ROAD_LEN / TILE);
    tex.anisotropy = this.aniso;
    this.roadTex = tex;

    const geo = new THREE.PlaneGeometry(14, ROAD_LEN);
    geo.rotateX(-Math.PI / 2);
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.15 }));
    road.position.set(0, 0, ROAD_Z);
    this.scene.add(road);
  }

  buildGround() {
    const tex = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#0a0516';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,47,142,0.8)';
      g.fillRect(0, 0, w, 3);
      g.fillRect(0, 0, 3, h);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(70, ROAD_LEN / 10);
    tex.anisotropy = this.aniso;
    this.gridTex = tex;
    const geo = new THREE.PlaneGeometry(700, ROAD_LEN);
    geo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.9 }));
    ground.position.set(0, -0.04, ROAD_Z);
    this.scene.add(ground);
  }

  buildBarriers() {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3a3848, metalness: 0.8, roughness: 0.35 });
    const railGeo = new THREE.BoxGeometry(0.35, 0.8, ROAD_LEN);
    const stripGeo = new THREE.BoxGeometry(0.07, 0.07, ROAD_LEN);
    const colors = { '-1': hdr(0.4, 2.4, 3.2), '1': hdr(3.2, 0.35, 1.7) };
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(side * 7.25, 0.4, ROAD_Z);
      this.scene.add(rail);
      const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: colors[side] }));
      strip.position.set(side * 7.08, 0.82, ROAD_Z);
      this.scene.add(strip);
    }
  }

  /* ---------- Улично осветление ---------- */
  buildLamps() {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 7.6, 8);
    poleGeo.translate(0, 3.8, 0);
    const armGeo = new THREE.BoxGeometry(2.4, 0.12, 0.12);
    const headGeo = new THREE.BoxGeometry(1.0, 0.14, 0.42);
    const poolGeo = new THREE.PlaneGeometry(10, 12);
    poolGeo.rotateX(-Math.PI / 2);
    const coneGeo = new THREE.ConeGeometry(2.8, 7.3, 20, 1, true);
    coneGeo.translate(0, -3.65, 0);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x26242f, metalness: 0.7, roughness: 0.4 });
    const headMat = new THREE.MeshBasicMaterial({ color: hdr(4.2, 2.7, 1.5) });
    const poolMat = new THREE.MeshBasicMaterial({
      map: radialTexture('rgba(255,170,90,0.9)', 'rgba(255,120,60,0)', [0.5, 'rgba(255,140,70,0.3)']),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5,
    });
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xffa860, transparent: true, opacity: 0.03, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

    this.lamps = [];
    this.lampCount = Math.ceil((NEAR - BUILD_FAR) / LAMP_GAP);
    for (const side of [-1, 1]) {
      for (let i = 0; i < this.lampCount; i++) {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.x = side * 8.1;
        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(side * 6.95, 7.5, 0);
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.set(side * 5.9, 7.42, 0);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(side * 5.9, 7.35, 0);
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.position.set(side * 4.4, 0.02, 0);
        g.add(pole, arm, head, cone, pool);
        g.position.z = NEAR - i * LAMP_GAP - (side > 0 ? LAMP_GAP / 2 : 0);
        this.scene.add(g);
        this.lamps.push(g);
      }
    }
  }

  /* ---------- Сгради ---------- */
  buildBuildings() {
    const palettes = [
      ['#ffd9a0', '#ffe7c2', '#ffcf8a'],
      ['#9fd8ff', '#c9ecff', '#7fc4ff'],
      ['#ff9ad5', '#ffd0ec', '#c7b6ff'],
      ['#ffd9a0', '#9fd8ff', '#ff9ad5'],
    ];
    this.winTex = palettes.map((pal) =>
      canvasTexture(128, 256, (g, w, h) => {
        g.fillStyle = '#0c0917';
        g.fillRect(0, 0, w, h);
        const rate = 0.25 + Math.random() * 0.25;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 4; c++) {
            const lit = Math.random() < rate;
            g.fillStyle = lit ? pal[(Math.random() * pal.length) | 0] : '#17142a';
            g.globalAlpha = lit ? 0.75 + Math.random() * 0.25 : 1;
            g.fillRect(c * 32 + 6, r * 32 + 9, 20, 15);
          }
        }
        g.globalAlpha = 1;
      })
    );

    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.boxGeo.translate(0, 0.5, 0);
    this.signGeo = new THREE.BoxGeometry(0.25, 1, 1);
    this.signMats = [hdr(3.5, 0.4, 1.8), hdr(0.4, 2.6, 3.5), hdr(2.2, 0.8, 3.8), hdr(3.6, 2.0, 0.4)].map(
      (c) => new THREE.MeshBasicMaterial({ color: c })
    );

    this.buildings = [];
    this.sideFar = {};
    for (const side of [-1, 1]) {
      let z = NEAR + 10;
      while (z > BUILD_FAR) {
        const b = this.makeBuilding(side);
        this.sizeBuilding(b);
        b.group.position.z = z - b.d / 2;
        z -= b.d + 2 + Math.random() * 7;
        this.buildings.push(b);
      }
      this.sideFar[side] = z;
    }
  }

  makeBuilding(side) {
    const tex = this.winTex[(Math.random() * this.winTex.length) | 0].clone();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.0, color: 0x6a6680, roughness: 0.75, metalness: 0.2 });
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.boxGeo, mat);
    const sign = new THREE.Mesh(this.signGeo, this.signMats[0]);
    group.add(body, sign);
    this.scene.add(group);
    return { group, body, sign, tex, side, w: 10, h: 20, d: 10 };
  }

  sizeBuilding(b) {
    b.w = 10 + Math.random() * 16;
    b.d = 9 + Math.random() * 14;
    b.h = 12 + Math.pow(Math.random(), 1.6) * 70;
    const x = b.side * (17 + Math.random() * 14 + b.w / 2);
    b.group.position.x = x;
    b.body.scale.set(b.w, b.h, b.d);
    b.tex.repeat.set(Math.max(1, Math.round(Math.max(b.w, b.d) / 8)), Math.max(1, Math.round(b.h / 16)));
    const hasSign = Math.random() < 0.4;
    b.sign.visible = hasSign;
    if (hasSign) {
      const sh = 3 + Math.random() * 8;
      const sw = 1 + Math.random() * 1.5;
      b.sign.scale.set(1, sh, sw);
      b.sign.material = this.signMats[(Math.random() * this.signMats.length) | 0];
      b.sign.position.set(-b.side * (b.w / 2 + 0.15), Math.min(b.h - sh / 2 - 1, 6 + Math.random() * 12), (Math.random() - 0.5) * (b.d - sw - 1));
    }
  }

  /* ---------- Обновяване ---------- */
  update(dt, speed, camera) {
    const d = speed * dt;
    this.roadTex.offset.y += d / TILE;
    this.gridTex.offset.y += d / 10;
    if (this.roadTex.offset.y > 1000) this.roadTex.offset.y -= 1000;
    if (this.gridTex.offset.y > 1000) this.gridTex.offset.y -= 1000;

    const span = this.lampCount * LAMP_GAP;
    for (const l of this.lamps) {
      l.position.z += d;
      if (l.position.z > NEAR) l.position.z -= span;
    }

    this.sideFar[-1] += d;
    this.sideFar[1] += d;
    for (const b of this.buildings) {
      b.group.position.z += d;
      if (b.group.position.z - b.d / 2 > NEAR + 10) {
        this.sizeBuilding(b);
        const gap = 2 + Math.random() * 7;
        b.group.position.z = this.sideFar[b.side] - gap - b.d / 2;
        this.sideFar[b.side] = b.group.position.z - b.d / 2;
      }
    }

    if (camera) {
      this.sky.position.copy(camera.position);
      this.stars.position.copy(camera.position);
    }
  }
}
