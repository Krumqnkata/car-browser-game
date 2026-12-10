import { CARS, MAPS, MODES, PAINTS, UPGRADES, MAX_LEVEL, upgradeCost, carStats } from './data.js';

const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.floor(n).toLocaleString('bg-BG');
export const money = (n) => `${fmt(n)} €`;
const kmh = (ms) => Math.round(ms * 3.6);
const MAXV = Math.max(...CARS.map((c) => carStats(c, { engine: MAX_LEVEL }).vmax));

export class UI {
  constructor(app) {
    this.app = app;
    this.p = app.profile;
    this.last = {};
    this.garageIdx = Math.max(0, CARS.findIndex((c) => c.id === this.p.car));
    this.el = (id) => $(id);
    this.buildTach();
    this.buildModes();
    this.buildMaps();
    this.bind();
    this.refreshMenu();
  }

  /* ---------- Меню ---------- */
  buildModes() {
    const wrap = $('modes');
    for (const m of MODES) {
      const b = document.createElement('button');
      b.className = 'mode';
      b.setAttribute('role', 'radio');
      b.dataset.id = m.id;
      b.innerHTML = '<b></b><em></em><span></span>';
      b.querySelector('b').textContent = m.name;
      b.querySelector('span').textContent = m.note;
      b.addEventListener('click', () => {
        b.blur();
        this.app.selectMode(m.id);
      });
      wrap.appendChild(b);
    }
  }

  buildMaps() {
    const wrap = $('maps');
    MAPS.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'map' + (i === MAPS.length - 1 && MAPS.length % 2 ? ' wide' : '');
      b.setAttribute('role', 'radio');
      b.dataset.id = m.id;
      b.innerHTML = '<span class="route"></span><b></b><small></small>';
      b.querySelector('.route').textContent = m.route;
      b.querySelector('b').textContent = m.name;
      b.querySelector('small').textContent = m.time;
      b.title = m.note;
      b.addEventListener('click', () => {
        b.blur();
        this.app.selectMap(m.id);
      });
      wrap.appendChild(b);
    });
  }

  refreshMenu() {
    const p = this.p;
    $('cash').textContent = money(p.cash);
    for (const b of $('modes').children) {
      b.setAttribute('aria-checked', String(b.dataset.id === p.mode));
      const best = p.best[b.dataset.id];
      b.querySelector('em').textContent = best ? fmt(best) : '';
    }
    for (const b of $('maps').children) b.setAttribute('aria-checked', String(b.dataset.id === p.map));
    $('modeBest').textContent = fmt(p.best[p.mode] || 0);
    this.refreshGarage();
    this.refreshSettings();
  }

  tab(name) {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const t of ['play', 'garage', 'settings']) $(`tab-${t}`).classList.toggle('show', t === name);
    this.currentTab = name;
    this.app.onTab(name);
  }

  get viewedCar() {
    return CARS[this.garageIdx];
  }

  shiftCar(d) {
    this.garageIdx = (this.garageIdx + d + CARS.length) % CARS.length;
    this.refreshGarage();
    this.app.previewCar(this.viewedCar);
  }

  refreshGarage() {
    const p = this.p;
    const car = this.viewedCar;
    const owned = p.owned.includes(car.id);
    const up = p.upgrades[car.id] || {};
    const st = carStats(car, up);
    const base = carStats(car, {});
    $('carIndex').textContent = `${this.garageIdx + 1} / ${CARS.length}`;
    $('carName').textContent = car.name;
    $('carNote').textContent = car.note;
    $('carCredit').textContent = car.credit ? `Модел: ${car.credit}` : '';
    $('paintBlock').style.display = car.model && car.paintable === false ? 'none' : '';

    const rows = [
      ['Макс. скорост', `${kmh(st.vmax)} км/ч`, base.vmax / MAXV, st.vmax / MAXV],
      ['0–100 км/ч', `${(85 / st.accel).toFixed(1)} с`, base.accel / 20, st.accel / 20],
      ['Сцепление', `${Math.round(st.grip * 100)}`, base.grip / 1.6, st.grip / 1.6],
      ['100–0 км/ч', `${Math.round(1080 / st.brake)} м`, base.brake / 60, st.brake / 60],
      ['Нитро', `${st.nitro.toFixed(1)} с`, base.nitro / 7, st.nitro / 7],
    ];
    const dl = $('carStats');
    dl.innerHTML = '';
    for (const [label, val, a, b] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const meter = document.createElement('div');
      meter.className = 'meter';
      meter.innerHTML = `<i style="width:${Math.min(100, b * 100).toFixed(1)}%"><b style="width:${Math.min(100, ((b - a) / b) * 100).toFixed(1)}%;margin-left:auto"></b></i>`;
      meter.firstChild.style.display = 'flex';
      const dd = document.createElement('dd');
      dd.textContent = val;
      dl.append(dt, meter, dd);
    }

    const paintIdx = p.paints[car.id] ?? car.paint;
    const pw = $('paints');
    if (!pw.children.length) {
      PAINTS.forEach((c, i) => {
        const b = document.createElement('button');
        b.className = 'paint';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-label', c.name);
        b.title = c.name;
        b.style.setProperty('--c', c.hex);
        b.addEventListener('click', () => this.app.setPaint(this.viewedCar, i));
        pw.appendChild(b);
      });
    }
    [...pw.children].forEach((b, i) => b.setAttribute('aria-checked', String(i === paintIdx)));
    $('paintName').textContent = PAINTS[paintIdx].name;

    $('upgradeBlock').style.display = owned ? '' : 'none';
    const uw = $('upgrades');
    uw.innerHTML = '';
    if (owned) {
      for (const u of UPGRADES) {
        const lvl = up[u.id] || 0;
        const row = document.createElement('div');
        row.className = 'upgrade';
        const cost = upgradeCost(car, lvl);
        row.innerHTML = `<b></b><div class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div><small></small><button class="btn"></button>`;
        row.querySelector('b').textContent = u.name;
        row.querySelector('small').textContent = u.hint;
        const btn = row.querySelector('button');
        if (lvl >= MAX_LEVEL) {
          btn.textContent = 'Макс.';
          btn.disabled = true;
        } else {
          btn.textContent = money(cost);
          btn.disabled = p.cash < cost;
          btn.setAttribute('aria-label', `${u.name}: ниво ${lvl + 1} за ${money(cost)}`);
          btn.addEventListener('click', () => this.app.buyUpgrade(car, u.id));
        }
        uw.appendChild(row);
      }
    }

    const act = $('carAction');
    act.disabled = false;
    if (!owned) {
      act.textContent = p.cash >= car.price ? `Купи за ${money(car.price)}` : `Цена ${money(car.price)} · не стигат ${money(car.price - p.cash)}`;
      act.disabled = p.cash < car.price;
      act.onclick = () => this.app.buyCar(car);
    } else if (p.car === car.id) {
      act.textContent = 'Тази кола е избрана';
      act.disabled = true;
    } else {
      act.textContent = 'Карай тази кола';
      act.onclick = () => this.app.selectCar(car);
    }
  }

  addCredits(list) {
    const ul = $('credits');
    for (const text of list) {
      const li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    }
  }

  syncGarage() {
    this.garageIdx = Math.max(0, CARS.findIndex((c) => c.id === this.p.car));
  }

  refreshSettings() {
    const s = this.p.settings;
    for (const b of $('setQuality').children) b.setAttribute('aria-pressed', String(b.dataset.v === s.quality));
    for (const b of $('setCamera').children) b.setAttribute('aria-pressed', String(Number(b.dataset.v) === s.camera));
    $('setVolume').value = s.volume;
  }

  bind() {
    const a = this.app;
    const on = (id, fn) => $(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      fn();
    });
    for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => this.tab(b.dataset.tab));
    on('playBtn', () => a.start());
    on('prevCar', () => this.shiftCar(-1));
    on('nextCar', () => this.shiftCar(1));
    on('resumeBtn', () => a.resume());
    on('restartBtn', () => a.start());
    on('pauseMenuBtn', () => a.toMenu());
    on('againBtn', () => a.start());
    on('overMenuBtn', () => a.toMenu());
    on('overGarageBtn', () => a.toMenu('garage'));
    on('btnPause', () => a.togglePause());
    on('btnCam', () => a.cycleCamera());
    on('btnHorn', () => a.horn());
    for (const b of $('setQuality').children) b.addEventListener('click', () => a.setSetting('quality', b.dataset.v));
    for (const b of $('setCamera').children) b.addEventListener('click', () => a.setSetting('camera', Number(b.dataset.v)));
    $('setVolume').addEventListener('input', (e) => a.setSetting('volume', Number(e.target.value)));
    on('resetBtn', () => $('confirmReset').showModal());
    $('confirmReset').addEventListener('close', () => {
      if ($('confirmReset').returnValue === 'ok') a.resetProgress();
    });

    const touch = 'ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches;
    if (touch) document.body.classList.add('is-touch');
    document.querySelectorAll('.tbtn').forEach((b) => {
      const key = b.dataset.key;
      const set = (v) => (e) => {
        e.preventDefault();
        a.input[key] = v;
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
    for (const s of ['loading', 'menu', 'pause', 'over']) $(s).classList.toggle('show', s === name);
    $('hud').classList.toggle('show', name === 'hud' || name === 'pause');
    document.body.classList.toggle('playing', name === 'hud');
  }

  loading(text) {
    $('loadingText').textContent = text;
    this.screen('loading');
  }

  /* ---------- HUD ---------- */
  buildTach() {
    const t = $('tach');
    for (let i = 0; i < 16; i++) {
      const s = document.createElement('i');
      if (i >= 13) s.className = 'red';
      t.appendChild(s);
    }
    this.tachSegs = [...t.children];
  }

  setText(key, id, value) {
    if (this.last[key] !== value) {
      this.last[key] = value;
      $(id).textContent = value;
    }
  }

  hudMode(mode) {
    $('timer').style.display = mode === 'time' ? '' : 'none';
    $('laneBonus').classList.remove('show');
    $('combo').innerHTML = '';
    this.last = {};
  }

  update(s) {
    this.setText('score', 'score', fmt(s.score));
    const comboKey = s.combo > 0 ? `${s.combo}:${s.mult}` : '';
    if (this.last.combo !== comboKey) {
      this.last.combo = comboKey;
      $('combo').innerHTML = s.combo > 0 ? `×${s.mult.toFixed(1)} · ${s.combo} на косъм<i></i>` : '';
    }
    const bar = $('combo').querySelector('i');
    if (bar) bar.style.transform = `scaleX(${Math.max(0, s.comboT).toFixed(3)})`;
    this.setText('dist', 'dist', `${(s.dist / 1000).toFixed(2)} км`);
    if (s.timeLeft != null) {
      this.setText('timer', 'timer', s.timeLeft.toFixed(1));
      $('timer').classList.toggle('low', s.timeLeft < 10);
    }
    $('laneBonus').classList.toggle('show', !!s.oncomingBonus);
    this.setText('speed', 'speedNum', String(Math.round(s.kmh)));
    this.setText('gear', 'gearNum', String(s.gear));
    const lit = Math.round(s.rpm * 16);
    if (this.last.rpm !== lit) {
      this.last.rpm = lit;
      this.tachSegs.forEach((e, i) => e.classList.toggle('on', i < lit));
    }
    $('nitroFill').style.width = `${(s.nitro * 100).toFixed(1)}%`;
    $('nitroFill').parentElement.parentElement.classList.toggle('on', s.nitroOn);
  }

  popup(main, sub = '', cls = '') {
    const d = document.createElement('div');
    d.className = `popup ${cls}`;
    const b = document.createElement('b');
    b.textContent = main;
    d.appendChild(b);
    if (sub) {
      const s = document.createElement('span');
      s.textContent = sub;
      d.appendChild(s);
    }
    const wrap = $('popups');
    if (wrap.children.length > 2) wrap.children[0].remove();
    for (const k of wrap.children) k.style.marginTop = `${(parseFloat(k.style.marginTop) || 0) - 56}px`;
    wrap.appendChild(d);
    setTimeout(() => d.remove(), 1150);
  }

  countdown(text) {
    const c = $('countdown');
    c.textContent = text;
    c.classList.remove('tick');
    void c.offsetWidth;
    c.classList.add('tick');
    clearTimeout(this.cdTimer);
    this.cdTimer = setTimeout(() => (c.textContent = ''), 950);
  }

  flash() {
    const f = $('flash');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  results(r) {
    $('overReason').textContent = r.reason;
    $('overScore').textContent = fmt(r.score);
    $('overRecord').classList.toggle('show', r.record);
    $('statDist').textContent = `${(r.dist / 1000).toFixed(2)} км`;
    $('statSpeed').textContent = `${Math.round(r.topKmh)} км/ч`;
    $('statNear').textContent = String(r.near);
    $('overBest').textContent = fmt(r.best);
    $('statCash').textContent = `+ ${money(r.cash)}`;
    this.screen('over');
  }
}
