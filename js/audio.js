// Целият звук се синтезира с Web Audio, без външни файлове.
export class GameAudio {
  constructor() {
    this.ctx = null;
    try {
      this.muted = localStorage.getItem('nh_muted') === '1';
    } catch {
      this.muted = false;
    }
    this.vol = 0.55;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // Двигател
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 600;
    this.engFilter.Q.value = 4;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.g2 = g2;
    this.osc1.connect(this.engFilter);
    this.osc2.connect(g2).connect(this.engFilter);
    this.engFilter.connect(this.engGain).connect(this.master);
    this.osc1.start();
    this.osc2.start();

    // Шум
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.wind = this.loopNoise('bandpass', 700, 0.7);
    this.scrape = this.loopNoise('highpass', 2600, 1.2);
    this.hiss = this.loopNoise('highpass', 3500, 0.7);
  }

  loopNoise(type, freq, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return { src, f, g };
  }

  engine({ rpm = 0, load = 0, speed01 = 0, nitro = false, scrape = 0, on = false, electric = false, diesel = false }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // електрическата кола само свири
    const type = electric ? 'sine' : 'sawtooth';
    if (this.osc1.type !== type) {
      this.osc1.type = type;
      this.osc2.type = electric ? 'sine' : 'square';
    }
    if (electric) {
      this.osc1.frequency.setTargetAtTime(180 + speed01 * 900, t, 0.05);
      this.osc2.frequency.setTargetAtTime(90 + speed01 * 450, t, 0.05);
      this.engFilter.frequency.setTargetAtTime(3000, t, 0.1);
      this.engGain.gain.setTargetAtTime(on ? 0.025 + load * 0.02 : 0, t, 0.1);
      this.wind.g.gain.setTargetAtTime(on ? speed01 * speed01 * 0.25 : 0, t, 0.2);
      this.hiss.g.gain.setTargetAtTime(on && nitro ? 0.13 : 0, t, 0.08);
      this.scrape.g.gain.setTargetAtTime(on ? scrape * 0.3 : 0, t, 0.04);
      return;
    }
    // дизелът е по-нисък и по-грапав (повече квадратна вълна), бензинът пищи по-високо
    const f = diesel ? 24 + rpm * 78 : 32 + rpm * 125;
    this.g2.gain.setTargetAtTime(diesel ? 0.85 : 0.35, t, 0.1);
    this.osc1.frequency.setTargetAtTime(f, t, 0.04);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
    this.engFilter.frequency.setTargetAtTime(diesel ? 260 + rpm * 900 + load * 500 : 350 + rpm * 1500 + load * 700, t, 0.06);
    this.engGain.gain.setTargetAtTime(on ? 0.09 + load * 0.07 : 0, t, 0.1);
    this.wind.g.gain.setTargetAtTime(on ? speed01 * speed01 * 0.22 : 0, t, 0.2);
    this.wind.f.frequency.setTargetAtTime(400 + speed01 * 1400, t, 0.2);
    this.hiss.g.gain.setTargetAtTime(on && nitro ? 0.13 : 0, t, 0.08);
    this.scrape.g.gain.setTargetAtTime(on ? scrape * 0.3 : 0, t, 0.04);
  }

  burst({ type = 'lowpass', freq = 1000, to = null, q = 1, dur = 0.5, vol = 0.5 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  tone(freq, dur, vol, type = 'sine', delay = 0, to = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.setValueAtTime(0.16, t + 0.38);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    f.connect(g).connect(this.master);
    for (const fr of [415, 523]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = fr;
      o.connect(f);
      o.start(t);
      o.stop(t + 0.5);
    }
  }
  // сирена: вой, който се повтаря, докато е включена
  siren(level) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.sirenOsc) {
      this.sirenOsc = ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1200;
      f.Q.value = 0.8;
      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(f).connect(this.sirenGain).connect(this.master);
      this.sirenOsc.start();
    }
    const t = ctx.currentTime;
    this.sirenOsc.frequency.setTargetAtTime(650 + 350 * (0.5 + 0.5 * Math.sin(t * 5)), t, 0.03);
    this.sirenGain.gain.setTargetAtTime(level * 0.09, t, 0.1);
  }
  thump() {
    this.tone(55, 0.25, 0.6, 'sine', 0, 35);
    this.burst({ type: 'lowpass', freq: 400, dur: 0.2, vol: 0.6 });
  }
  shutter() {
    this.burst({ type: 'highpass', freq: 3000, dur: 0.06, vol: 0.4 });
    this.burst({ type: 'highpass', freq: 2500, dur: 0.05, vol: 0.3 });
  }
  // тъжен тромбон: „уа-уа-уаааа“
  sadTrombone() {
    [[392, 0], [370, 0.35], [349, 0.7], [330, 1.05]].forEach(([f, d], i) => this.tone(f, i === 3 ? 1.1 : 0.35, 0.12, 'sawtooth', d, i === 3 ? 300 : null));
  }
  checkpoint() {
    this.tone(784, 0.12, 0.15, 'triangle');
    this.tone(1175, 0.25, 0.15, 'triangle', 0.1);
  }
  purchase() {
    this.tone(660, 0.08, 0.1, 'triangle');
    this.tone(990, 0.18, 0.1, 'triangle', 0.08);
  }
  setVolume(v) {
    this.vol = v * 0.8;
    if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05);
  }
  nearMiss() {
    this.burst({ type: 'bandpass', freq: 300, to: 2600, q: 1.5, dur: 0.38, vol: 0.7 });
  }
  nitroStart() {
    this.burst({ type: 'highpass', freq: 800, to: 5000, q: 0.8, dur: 0.5, vol: 0.4 });
  }
  crash() {
    this.burst({ type: 'lowpass', freq: 1800, to: 120, q: 0.7, dur: 1.3, vol: 1 });
    this.tone(70, 0.6, 0.5, 'sine', 0, 30);
    this.burst({ type: 'highpass', freq: 3000, q: 0.5, dur: 0.6, vol: 0.35 });
  }
  beep(go) {
    this.tone(go ? 880 : 520, go ? 0.4 : 0.18, 0.18, 'triangle');
  }
  click() {
    this.tone(700, 0.05, 0.06, 'triangle');
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('nh_muted', this.muted ? '1' : '0');
    } catch {}
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol, this.ctx.currentTime, 0.05);
    return !this.muted;
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
}
