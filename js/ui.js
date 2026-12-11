import { CARS, MAPS, MODES, PAINTS, UPGRADES, MAX_LEVEL, TUNING, DEFAULT_TUNING, upgradeCost, carStats } from './data.js';
import { STATIONS } from './radio.js';
import { pick, LOADING } from './jokes.js';

const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.floor(n).toLocaleString('bg-BG');
export const money = (n) => `${fmt(n)} €`;
const kmh = (ms) => Math.round(ms * 3.6);
const MAXV = Math.max(...CARS.map((c) => carStats(c, { engine: MAX_LEVEL }).vmax));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class UI {
  constructor(app) {
    this.app = app;
    this.p = app.profile;
    this.last = {};
    this.lbSource = 'local';
    this.garageIdx = Math.max(0, CARS.findIndex((c) => c.id === this.p.car));
    this.buildTach();
    this.buildModes();
    this.buildMaps();
    this.buildStations();
    this.buildRadioWidget();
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
      b.querySelector('small').textContent = `${m.time} · точки ×${String(m.mult).replace('.', ',')}`;
      b.title = m.note;
      b.addEventListener('click', () => {
        b.blur();
        this.app.selectMap(m.id);
      });
      wrap.appendChild(b);
    });
  }

  buildStations() {
    const wrap = $('stations');
    const off = document.createElement('button');
    off.className = 'station';
    off.dataset.i = '-1';
    off.innerHTML = '<b>Изключено</b><small>Само двигателят</small>';
    wrap.appendChild(off);
    STATIONS.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'station';
      b.dataset.i = String(i);
      b.innerHTML = `<b>${esc(s.name)}</b><small>${esc(s.genre)}</small>`;
      wrap.appendChild(b);
    });
    for (const b of wrap.children) b.addEventListener('click', () => this.app.tuneRadio(Number(b.dataset.i)));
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
    const fixed = MAPS.find((m) => m.id === p.map)?.fixedWeather;
    for (const b of $('setWeather').children) {
      b.setAttribute('aria-pressed', String(!fixed && b.dataset.v === p.weather));
      b.disabled = !!fixed;
    }
    $('modeBest').textContent = fmt(p.best[p.mode] || 0);
    // избраното: кола, режим, маршрут и време (долу до бутона и голямо до колата)
    const car = CARS.find((c) => c.id === p.car) || CARS[0];
    const mode = MODES.find((m) => m.id === p.mode) || MODES[0];
    const map = MAPS.find((m) => m.id === p.map) || MAPS[0];
    const weather = map.fixedWeather ? map.time.toLowerCase() : p.weather === 'rain' ? 'дъжд' : 'ясно';
    $('startCarName').textContent = car.name;
    $('startSummary').textContent = `${mode.name} · ${map.name} · ${weather}`;
    $('scMode').textContent = `${mode.name} · ${map.route} ${map.name}`;
    $('scCar').textContent = car.name;
    $('scMeta').textContent = `Рекорд ${fmt(p.best[p.mode] || 0)} · точки ×${String(map.mult + (!map.fixedWeather && p.weather === 'rain' ? 0.2 : 0)).replace('.', ',')}`;
    this.refreshAccountChip();
    $('tasksDot').hidden = !(p.missions || []).some((m) => m.done) && p.daily.last === p.daily.shown;
    this.refreshGarage();
    this.refreshSettings();
    if (this.currentTab === 'tasks') this.refreshTasks();
  }

  tab(name) {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const t of ['play', 'garage', 'tasks', 'settings']) $(`tab-${t}`).classList.toggle('show', t === name);
    this.currentTab = name;
    document.body.dataset.tab = name;
    if (name === 'tasks') this.refreshTasks();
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
    $('carIndex').textContent = `${this.garageIdx + 1} / ${CARS.length} · ${car.diesel ? 'дизел' : car.electric ? 'ток' : car.model ? '3D модел' : 'бензин'}`;
    $('carName').textContent = car.name;
    $('carNote').textContent = car.note;
    $('carCredit').textContent = car.credit ? `Модел: ${car.credit}` : '';
    $('paintBlock').style.display = car.model && car.paintable === false ? 'none' : '';

    const rows = [
      ['Макс. скорост', `${kmh(st.vmax)} км/ч`, base.vmax / MAXV, st.vmax / MAXV],
      ['0–100 км/ч', `${st.t100.toFixed(1).replace('.', ',')} с`, 2.4 / base.t100, 2.4 / st.t100],
      ['Сцепление', `${Math.round(st.grip * 100)}`, base.grip / 1.6, st.grip / 1.6],
      ['100–0 км/ч', `${Math.round(1080 / st.brake)} м`, base.brake / 60, st.brake / 60],
      [car.electric ? 'Буст' : 'Нитро', `${st.nitro.toFixed(1)} с`, base.nitro / 7, st.nitro / 7],
    ];
    const dl = $('carStats');
    dl.innerHTML = '';
    for (const [label, val, a, b] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const meter = document.createElement('div');
      meter.className = 'meter';
      meter.innerHTML = `<i style="width:${Math.min(100, b * 100).toFixed(1)}%;display:flex"><b style="width:${Math.min(100, ((b - a) / b) * 100).toFixed(1)}%;margin-left:auto"></b></i>`;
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

    // тунинг: само за купени коли, направени в код
    const tunable = owned && !car.model;
    $('tuningBlock').style.display = tunable ? '' : 'none';
    if (tunable) {
      const t = { ...DEFAULT_TUNING, ...(p.tuning[car.id] || {}) };
      const tw = $('tuning');
      tw.innerHTML = '';
      for (const [key, def] of Object.entries(TUNING)) {
        const row = document.createElement('div');
        row.className = 'tune-row';
        row.innerHTML = `<span>${esc(def.name)}</span><div class="seg"></div>`;
        const seg = row.querySelector('.seg');
        for (const [val, label, color] of def.options) {
          const b = document.createElement('button');
          b.innerHTML = (color ? `<i class="rim-dot" style="background:${color}"></i>` : '') + esc(label);
          b.setAttribute('aria-pressed', String(t[key] === val));
          b.addEventListener('click', () => this.app.setTuning(car, key, val));
          seg.appendChild(b);
        }
        tw.appendChild(row);
      }
    }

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
      act.textContent = p.cash >= car.price ? `Купи за ${money(car.price)}` : `Не стигат ${money(car.price - p.cash)}. Карай още малко.`;
      act.disabled = p.cash < car.price;
      act.onclick = () => this.app.buyCar(car);
    } else if (p.car === car.id) {
      act.textContent = 'Тази е под блока';
      act.disabled = true;
    } else {
      act.textContent = 'Карай тази кола';
      act.onclick = () => this.app.selectCar(car);
    }
  }

  /* ---------- Задачи, класиране, статистика ---------- */
  refreshTasks() {
    const p = this.p;
    const d = p.daily;
    $('dailyInfo').innerHTML = d.lastReward
      ? `Дневен бонус: <b>+${money(d.lastReward)}</b> (ден ${d.streak} подред). Заплатата от гурбета пристигна. Влизай всеки ден за повече.`
      : 'Влизай всеки ден за дневен бонус.';
    d.shown = d.last;
    $('tasksDot').hidden = true;
    const mw = $('missions');
    mw.innerHTML = '';
    for (const m of p.missions) {
      const row = document.createElement('div');
      row.className = 'mission';
      const prog = Math.min(m.target, m.progress || 0);
      const show = (v) => (m.type === 'dist' || m.type === 'oncoming' ? v.toFixed(1) : fmt(v));
      row.innerHTML = `<p></p><em>${money(m.reward)}</em><div class="mbar"><i style="width:${((prog / m.target) * 100).toFixed(0)}%"></i></div><small>${m.done ? 'Изпълнена' : `${show(prog)} / ${show(m.target)} (най-добро за едно каране)`}</small>`;
      row.querySelector('p').textContent = m.text;
      mw.appendChild(row);
    }
    const mode = MODES.find((m) => m.id === p.mode);
    $('lbMode').textContent = mode ? `· ${mode.name}` : '';
    for (const b of $('lbSource').children) {
      b.setAttribute('aria-pressed', String(b.dataset.v === this.lbSource));
      if (b.dataset.v === 'online') b.disabled = !this.app.onlineEnabled;
    }
    this.renderLeaderboard();
    this.refreshAccountChip();
    const t = p.totals;
    const rows = [
      ['Изминати километри', `${fmt(t.dist / 1000)} км`],
      ['Карания', fmt(t.runs)],
      ['Минавания на косъм', fmt(t.near)],
      ['Най-висока скорост', `${fmt(t.topKmh)} км/ч`],
      ['Най-бърз радар', `${fmt(t.radarBest)} км/ч`],
      ['Избягал от КАТ', fmt(t.escaped)],
      ['Патрулки в канавката', fmt(t.copCrash)],
      ['Хванати дупки', fmt(t.potholes)],
      ['Колко пъти мигна с дългите', fmt(t.flashed)],
    ];
    $('statsList').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  }

  async renderLeaderboard() {
    const ol = $('leaderboard');
    const p = this.p;
    let list;
    if (this.lbSource === 'online') {
      ol.innerHTML = '<li class="empty">Зареждане…</li>';
      list = await this.app.onlineTop(p.mode);
      if (!list) {
        ol.innerHTML = '<li class="empty">Онлайн класирането не е достъпно.</li>';
        return;
      }
    } else list = (p.top[p.mode] || []).map((e) => ({ ...e, me: true }));
    if (!list.length) {
      ol.innerHTML = '<li class="empty">Още няма резултати. Карай!</li>';
      return;
    }
    ol.innerHTML = list
      .map((e) => `<li class="${e.me && this.lbSource === 'online' ? 'me' : ''}"><span>${esc(e.name || p.name)}<small>${esc(e.car || '')} · ${fmt((e.dist || 0) / 1000)} км</small></span><b>${fmt(e.score)}</b></li>`)
      .join('');
  }

  /* ---------- Акаунт ---------- */
  refreshAccountChip() {
    const st = this.app.onlineStatus();
    const info = this.app.accountInfo();
    const name = this.p.name || 'Джигит';
    $('accAvatar').textContent = name.trim()[0]?.toUpperCase() || 'Д';
    $('accAvatar').classList.toggle('online', !!info);
    $('accName').textContent = name;
    $('accState').textContent = info ? 'В облака' : st.enabled && st.ready ? 'Гост · влез' : st.enabled ? 'Свързване…' : 'Само тук';
    $('tasksAccountText').textContent = info ? `Акаунт: ${info.email || info.name}` : 'Влез, за да пазиш прогреса в облака';
  }

  openAccount(view) {
    this.renderAccount(view || 'login');
    const d = $('accountDialog');
    if (!d.open) d.showModal();
    setTimeout(() => d.querySelector('input')?.focus(), 30);
  }

  renderAccount(view = this.accView || 'login') {
    this.accView = view;
    const st = this.app.onlineStatus();
    const info = this.app.accountInfo();
    const p = this.p;
    const body = $('accBody');
    const initial = esc((p.name || 'Д').trim()[0]?.toUpperCase() || 'Д');
    const nickField = (id) => `<label class="field">Прякор<input id="${id}" type="text" maxlength="20" autocomplete="nickname" spellcheck="false" value="${esc(p.name)}"></label>`;

    if (info) {
      const t = p.totals;
      const best = Math.max(0, ...Object.values(p.best || {}));
      const when = info.lastSave ? new Date(info.lastSave).toLocaleString('bg-BG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
      body.innerHTML = `
        <div class="acc-head">
          <span class="avatar big online">${info.photo ? `<img src="${esc(info.photo)}" alt="" referrerpolicy="no-referrer">` : initial}</span>
          <div><h2 id="accTitle">${esc(p.name)}</h2><p class="muted">${esc(info.email)} · вход с ${esc(info.provider)}</p></div>
        </div>
        <p class="acc-sync"><i></i>${when ? `Прогресът е в облака. Последно запазване: ${esc(when)}` : 'Прогресът ще се запише в облака след първото каране.'}</p>
        ${nickField('accNick')}
        <dl class="acc-stats">
          <div><dt>Карания</dt><dd>${fmt(t.runs)}</dd></div>
          <div><dt>Километри</dt><dd>${fmt(t.dist / 1000)}</dd></div>
          <div><dt>Най-добър резултат</dt><dd>${fmt(best)}</dd></div>
          <div><dt>Кинти</dt><dd>${money(p.cash)}</dd></div>
        </dl>
        <div class="btn-row">
          <button class="btn" id="accSave">Запази сега</button>
          <button class="btn danger" id="accOut">Изход</button>
        </div>`;
      $('accSave').addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'Записване…';
        await this.app.saveNow();
        this.renderAccount();
      });
      $('accOut').addEventListener('click', () => this.app.signOut());
    } else if (!st.enabled || !st.ready) {
      body.innerHTML = `
        <h2 id="accTitle">Профил</h2>
        <p class="muted">${st.enabled ? 'Свързване с онлайн услугата…' : 'Онлайн входът не е настроен. Прогресът се пази само в този браузър.'}</p>
        ${nickField('accNick')}`;
    } else {
      const reg = view === 'register';
      body.innerHTML = `
        <h2 id="accTitle">${reg ? 'Нов акаунт' : 'Влез в гаража си'}</h2>
        <p class="muted">Колите, кинтите и рекордите ти на всяко устройство, плюс място в онлайн класирането.</p>
        <div class="seg acc-tabs" role="tablist">
          <button type="button" data-v="login" aria-pressed="${!reg}">Вход</button>
          <button type="button" data-v="register" aria-pressed="${reg}">Регистрация</button>
        </div>
        <form id="authForm" class="auth-form" novalidate>
          ${reg ? nickField('authNick') : ''}
          <label class="field">Имейл<input id="authEmail" type="email" autocomplete="email" inputmode="email" required></label>
          <label class="field">Парола
            <span class="pass-wrap">
              <input id="authPass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required>
              <button type="button" class="pass-toggle" id="passToggle" aria-label="Покажи паролата" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
            </span>
          </label>
          ${reg ? '<p class="hint-line">Поне 6 знака. „123456“ не е добра идея, дори за джигит.</p>' : ''}
          <p id="authMsg" class="auth-msg" role="alert"></p>
          <button class="btn primary wide" id="authSubmit">${reg ? 'Създай акаунт' : 'Влез'}</button>
          ${reg ? '' : '<button type="button" class="link-btn" id="forgotBtn">Забравена парола?</button>'}
        </form>
        <div class="or"><span>или</span></div>
        <button class="btn google-btn" id="googleBtn"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4.1 6.8-10.1 6.8-17.1z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg><span>Продължи с Google</span></button>`;
      for (const b of body.querySelectorAll('.acc-tabs button')) b.addEventListener('click', () => this.openAccount(b.dataset.v));
      $('passToggle').addEventListener('click', (e) => {
        const show = $('authPass').type === 'password';
        $('authPass').type = show ? 'text' : 'password';
        e.currentTarget.setAttribute('aria-pressed', String(show));
        e.currentTarget.setAttribute('aria-label', show ? 'Скрий паролата' : 'Покажи паролата');
      });
      const msg = (t, ok) => {
        $('authMsg').textContent = t;
        $('authMsg').classList.toggle('ok', !!ok);
      };
      $('authForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = $('authEmail').value.trim();
        const pass = $('authPass').value;
        const nick = reg ? $('authNick').value.trim() : '';
        if (reg && !nick) return msg('Напиши прякор. Без прякор не си джигит.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg('Този имейл не изглежда истински.');
        if (pass.length < 6) return msg('Паролата трябва да е поне 6 знака.');
        const btn = $('authSubmit');
        btn.disabled = true;
        btn.textContent = 'Момент…';
        msg('');
        const err = await this.app.emailAuth(reg ? 'register' : 'login', email, pass, nick);
        if (err) {
          msg(err);
          btn.disabled = false;
          btn.textContent = reg ? 'Създай акаунт' : 'Влез';
        }
      });
      $('forgotBtn')?.addEventListener('click', async () => {
        const email = $('authEmail').value.trim();
        if (!email) return msg('Напиши имейла си горе и натисни пак.');
        const err = await this.app.resetPassword(email);
        msg(err || 'Изпратихме ти имейл с линк за нова парола. Провери и в спама.', !err);
      });
      $('googleBtn').addEventListener('click', () => this.app.googleSignIn());
    }
    const nick = $('accNick');
    nick?.addEventListener('change', (e) => this.app.setName(e.target.value));
    body.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  }

  closeAccount() {
    const d = $('accountDialog');
    if (d.open) d.close();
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
    $('setRadioVol').value = s.radio;
    this.refreshStations();
  }

  refreshStations() {
    const cur = this.app.radioIndex?.() ?? -1;
    for (const b of $('stations').children) b.setAttribute('aria-pressed', String(Number(b.dataset.i) === cur));
  }

  toast(html, ms = 5000) {
    const t = $('toast');
    t.innerHTML = html;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  /* ---------- Радио джаджа ---------- */
  logoHtml(s) {
    const mono = `<span class="rw-mono">${esc(s ? s.mono : '×')}</span>`;
    if (!s?.logo) return mono;
    return `${mono}<img src="${esc(s.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0">`;
  }

  buildRadioWidget() {
    const picker = $('rwPicker');
    const item = (i, s) => `<button class="rw-item${s ? '' : ' off'}" role="option" data-i="${i}"><span class="rw-logo" style="background:${s ? s.color : '#2a2b30'}">${this.logoHtml(s)}</span><span><b>${s ? esc(s.name) : 'Изключи радиото'}</b><small>${s ? esc(s.genre) : ''}</small></span></button>`;
    picker.innerHTML = STATIONS.map((s, i) => item(i, s)).join('') + item(-1, null);
    for (const b of picker.children) {
      b.addEventListener('click', () => {
        this.app.tuneRadio(Number(b.dataset.i));
        this.togglePicker(false);
      });
    }
    $('rwLogo').addEventListener('click', () => this.togglePicker());
    $('rwPrev').addEventListener('click', () => this.app.prevRadio());
    $('rwNext').addEventListener('click', () => this.app.nextRadio());
    $('rwPower').addEventListener('click', () => this.app.toggleRadio());
    document.addEventListener('pointerdown', (e) => {
      if (!$('radioWidget').contains(e.target)) this.togglePicker(false);
    });
    this.radioLabel(null, 'off');
  }

  togglePicker(open) {
    const p = $('rwPicker');
    const next = open ?? p.hidden;
    p.hidden = !next;
    $('rwLogo').setAttribute('aria-expanded', String(next));
  }

  radioLabel(station, status) {
    const img = $('rwImg');
    $('rwLogo').style.background = station ? station.color : '#2a2b30';
    $('rwMono').textContent = station ? station.mono : 'FM';
    if (station?.logo) {
      img.hidden = false;
      img.onerror = () => (img.hidden = true);
      if (img.getAttribute('src') !== station.logo) img.src = station.logo;
    } else img.hidden = true;
    $('rwName').textContent = station ? station.name : 'Радио';
    const st = $('rwStatus');
    st.textContent = !station ? 'Изключено · N за следващо' : status === 'loading' ? 'Търси сигнал…' : status === 'error' ? 'Няма сигнал. Пробвай друго.' : `На живо · ${station.genre}`;
    st.classList.toggle('live', !!station && status === 'playing');
    $('rwPower').classList.toggle('on', !!station);
    for (const b of $('rwPicker').children) b.setAttribute('aria-selected', String(Number(b.dataset.i) === (this.app.radioIndex?.() ?? -1)));
    this.refreshStations();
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
    on('btnFlash', () => a.flashBeams());
    for (const b of $('setQuality').children) b.addEventListener('click', () => a.setSetting('quality', b.dataset.v));
    for (const b of $('setCamera').children) b.addEventListener('click', () => a.setSetting('camera', Number(b.dataset.v)));
    for (const b of $('setWeather').children) b.addEventListener('click', () => a.selectWeather(b.dataset.v));
    for (const b of $('lbSource').children) b.addEventListener('click', () => {
      this.lbSource = b.dataset.v;
      this.refreshTasks();
    });
    $('setVolume').addEventListener('input', (e) => a.setSetting('volume', Number(e.target.value)));
    $('setRadioVol').addEventListener('input', (e) => a.setSetting('radio', Number(e.target.value)));
    on('accountBtn', () => this.openAccount());
    on('redetectBtn', () => a.redetectQuality());
    on('tasksAccount', () => this.openAccount());
    on('startCar', () => this.tab('garage'));
    $('accClose').addEventListener('click', () => this.closeAccount());
    // клик извън прозореца го затваря
    $('accountDialog').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeAccount();
    });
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
    document.body.classList.toggle('menu-open', name === 'menu');
    if (name !== 'hud' && name !== 'menu') this.togglePicker(false);
  }

  loading() {
    $('loadingText').textContent = pick(LOADING);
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

  hudMode(mode, electric) {
    $('timer').style.display = mode === 'time' ? '' : 'none';
    $('laneBonus').classList.remove('show');
    $('copBox').classList.toggle('show', mode === 'police');
    $('bombBox').classList.toggle('show', mode === 'bomb');
    $('nitroLabel').textContent = electric ? 'Буст' : 'N₂O';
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
    if (s.cop) {
      const txt = s.cop.dist == null ? `КАТ: следваща патрулка след ${Math.ceil(s.cop.next)} с` : `КАТ: на ${Math.round(s.cop.dist)} м зад теб`;
      this.setText('cop', 'copText', txt);
      $('copFill').style.width = `${(s.cop.busted * 100).toFixed(0)}%`;
      $('copBox').classList.toggle('danger', s.cop.busted > 0.3);
    }
    if (s.bomb) {
      this.setText('bomb', 'bombText', s.bomb.grace > 0 ? `Шефът чака. Мин. ${s.bomb.min} км/ч след ${Math.ceil(s.bomb.grace)} с` : `Мин. ${s.bomb.min} км/ч, иначе си уволнен`);
      $('bombFill').style.width = `${((1 - s.bomb.fuse) * 100).toFixed(0)}%`;
      $('bombBox').classList.toggle('danger', s.bomb.fuse < 1);
    }
    this.setText('speed', 'speedNum', String(Math.round(s.kmh)));
    this.setText('gear', 'gearNum', String(s.gear));
    const lit = Math.round(s.rpm * 16);
    if (this.last.rpm !== lit) {
      this.last.rpm = lit;
      this.tachSegs.forEach((e, i) => e.classList.toggle('on', i < lit));
    }
    const nw = `${Math.round(s.nitro * 100)}%`;
    if (this.last.nitro !== nw) {
      this.last.nitro = nw;
      $('nitroFill').style.width = nw;
    }
    if (this.last.nitroOn !== s.nitroOn) {
      this.last.nitroOn = s.nitroOn;
      $('nitroFill').parentElement.parentElement.classList.toggle('on', s.nitroOn);
    }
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
    setTimeout(() => d.remove(), 1300);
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
    $('overTag').textContent = r.tag;
    $('statDist').textContent = `${(r.dist / 1000).toFixed(2)} км`;
    $('statSpeed').textContent = `${Math.round(r.topKmh)} км/ч`;
    $('statNear').textContent = String(r.near);
    $('overBest').textContent = fmt(r.best);
    $('fineLabel').textContent = r.fineLabel;
    $('statFine').textContent = r.fine ? `− ${money(r.fine)}` : '0 €';
    $('statCash').textContent = `${r.cash >= 0 ? '+' : '−'} ${money(Math.abs(r.cash))}`;
    $('overMissions').innerHTML = r.missions.map((m) => `<p>Задача: ${esc(m.text)} <b>+${money(m.reward)}</b></p>`).join('');
    this.screen('over');
  }
}
