import { PAINTS } from './car.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString('bg-BG');
const ARC = 377; // 270° от окръжност с r = 80
export const MAX_KMH = 320;

export class UI {
  constructor(input, h) {
    this.h = h;
    this.input = input;
    this.el = {};
    for (const id of ['loading', 'menu', 'hud', 'pause', 'over', 'menuBest', 'paintName', 'swatches', 'score', 'mult', 'comboFill', 'dist', 'coins', 'best', 'popups', 'countdown', 'nitroBox', 'nitroFill', 'speedFill', 'needle', 'speedNum', 'gearNum', 'overScore', 'overRecord', 'statDist', 'statSpeed', 'statNear', 'statCoins', 'overBest', 'flash', 'btnSound', 'btnGlow', 'loadingText']) {
      this.el[id] = $(id);
    }
    this.last = {};
    this.buildTicks();
    this.buildSwatches(h.paint);
    this.bind();
  }

  buildTicks() {
    const ns = 'http://www.w3.org/2000/svg';
    const g = $('ticks');
    for (let i = 0; i <= 32; i++) {
      const major = i % 4 === 0;
      const a = ((135 + (270 * i) / 32) * Math.PI) / 180;
      const r1 = major ? 66 : 69;
      const r2 = 73;
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', 100 + Math.cos(a) * r1);
      l.setAttribute('y1', 100 + Math.sin(a) * r1);
      l.setAttribute('x2', 100 + Math.cos(a) * r2);
      l.setAttribute('y2', 100 + Math.sin(a) * r2);
      if (major) l.setAttribute('class', 'major');
      g.appendChild(l);
      if (major) {
        const t = document.createElementNS(ns, 'text');
        t.setAttribute('x', 100 + Math.cos(a) * 56);
        t.setAttribute('y', 100 + Math.sin(a) * 56);
        t.textContent = (MAX_KMH * i) / 32;
        g.appendChild(t);
      }
    }
  }

  buildSwatches(current) {
    const wrap = this.el.swatches;
    PAINTS.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', p.name);
      b.title = p.name;
      b.style.setProperty('--c', p.paint);
      b.style.setProperty('--g', p.glow);
      b.addEventListener('click', () => {
        this.selectSwatch(i);
        this.h.onPaint(i);
      });
      wrap.appendChild(b);
    });
    this.selectSwatch(current);
  }

  selectSwatch(i) {
    [...this.el.swatches.children].forEach((b, j) => b.setAttribute('aria-checked', String(i === j)));
    this.el.paintName.textContent = PAINTS[i].name;
  }

  bind() {
    const h = this.h;
    const on = (id, fn) => $(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      fn();
    });
    on('playBtn', h.onPlay);
    on('resumeBtn', h.onResume);
    on('restartBtn', h.onRestart);
    on('pauseMenuBtn', h.onMenu);
    on('againBtn', h.onRestart);
    on('overMenuBtn', h.onMenu);
    on('btnPause', h.onPause);
    on('btnSound', h.onSound);
    on('btnGlow', h.onGlow);

    const touch = 'ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches;
    if (touch) document.body.classList.add('is-touch');
    document.querySelectorAll('.tbtn').forEach((b) => {
      const key = b.dataset.key;
      const set = (v) => (e) => {
        e.preventDefault();
        this.input[key] = v;
        b.classList.toggle('pressed', v);
      };
      b.addEventListener('pointerdown', (e) => {
        b.setPointerCapture?.(e.pointerId);
        set(true)(e);
      });
      b.addEventListener('pointerup', set(false));
      b.addEventListener('pointercancel', set(false));
      b.addEventListener('lostpointercapture', set(false));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  screen(name) {
    for (const s of ['loading', 'menu', 'pause', 'over']) this.el[s].classList.toggle('show', s === name);
    const hud = name === 'hud' || name === 'pause';
    this.el.hud.classList.toggle('show', hud);
    document.body.classList.toggle('playing', name === 'hud');
  }

  setSound(on) {
    this.el.btnSound.classList.toggle('off', !on);
  }
  setGlow(on) {
    this.el.btnGlow.classList.toggle('off', !on);
  }
  setBest(n) {
    this.el.menuBest.textContent = fmt(n);
    this.el.best.textContent = fmt(n);
  }

  set(key, el, value) {
    if (this.last[key] !== value) {
      this.last[key] = value;
      el.textContent = value;
    }
  }

  update(s) {
    const e = this.el;
    this.set('score', e.score, fmt(s.score));
    const m = 'x' + s.mult.toFixed(1);
    if (this.last.mult !== m) {
      e.mult.classList.toggle('idle', s.mult <= 1);
      if (s.mult > (this.last.multN || 1)) {
        e.mult.classList.add('bump');
        setTimeout(() => e.mult.classList.remove('bump'), 140);
      }
      this.last.multN = s.mult;
    }
    this.set('mult', e.mult, m);
    e.comboFill.style.width = `${Math.max(0, Math.min(1, s.comboT)) * 100}%`;
    this.set('dist', e.dist, (s.dist / 1000).toFixed(2) + ' km');
    this.set('coins', e.coins, String(s.coins));

    const kmh = Math.round(s.kmh);
    this.set('speed', e.speedNum, String(kmh));
    this.set('gear', e.gearNum, String(s.gear));
    const f = Math.min(1, kmh / MAX_KMH);
    if (this.last.f !== f) {
      this.last.f = f;
      e.speedFill.setAttribute('stroke-dasharray', `${(f * ARC).toFixed(1)} 503`);
      e.needle.setAttribute('transform', `rotate(${(135 + 270 * f).toFixed(2)} 100 100)`);
    }
    e.nitroFill.style.width = `${s.nitro * 100}%`;
    e.nitroBox.classList.toggle('active', s.nitroOn);
  }

  popup(main, sub = '', cls = 'near') {
    const d = document.createElement('div');
    d.className = `popup ${cls}`;
    d.innerHTML = `<span class="main"></span>${sub ? '<span class="sub"></span>' : ''}`;
    d.querySelector('.main').textContent = main;
    if (sub) d.querySelector('.sub').textContent = sub;
    const kids = this.el.popups.children;
    if (kids.length > 3) kids[0].remove();
    for (const k of kids) k.style.marginTop = `${(parseFloat(k.style.marginTop) || 0) - 46}px`;
    this.el.popups.appendChild(d);
    setTimeout(() => d.remove(), 1250);
  }

  countdown(text) {
    const c = this.el.countdown;
    c.textContent = text;
    c.classList.remove('tick');
    void c.offsetWidth;
    c.classList.add('tick');
  }

  flash() {
    const f = this.el.flash;
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  gameOver(st, best, record) {
    const e = this.el;
    e.overScore.textContent = fmt(st.score);
    e.overRecord.classList.toggle('show', record);
    e.statDist.textContent = (st.dist / 1000).toFixed(2) + ' km';
    e.statSpeed.textContent = Math.round(st.topKmh) + ' км/ч';
    e.statNear.textContent = String(st.near);
    e.statCoins.textContent = String(st.coins);
    e.overBest.textContent = fmt(best);
    this.screen('over');
  }
}
