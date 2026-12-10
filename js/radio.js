// Радио в колата: истински български радиа през публичните им интернет потоци.
// Адресите се взимат от Radio Browser (каталог на интернет радиата), а ако той не отговори,
// се ползва записаният адрес. Потоците са собственост на радиата; играта само ги пуска.
export const STATIONS = [
  { name: 'Радио Вероника', genre: 'Попфолк', uuid: '6b681eda-9c8f-4a3d-82db-6d6c8ac7cb08', url: 'https://play.global.audio/veronika64' },
  { name: 'Радио Веселина', genre: 'Попфолк', uuid: 'e6bc7ab4-f8da-405f-9b61-c8dbddfe9961', url: 'https://bss1.neterra.tv/veselina/veselina.m3u8' },
  { name: 'Веселина Ретро', genre: 'Стара чалга', uuid: '06b00648-7a02-4a6c-855f-423c008f3185', url: 'https://nova-radio.neterra.tv/veselinaretro' },
  { name: 'Веселина Фолк', genre: 'Фолк', uuid: '0dde101e-5225-4abb-860f-7a94902fdc6a', url: 'https://nova-radio.neterra.tv/veselinafolk' },
  { name: 'Радио Югомания', genre: 'Балкан', uuid: '345d48b7-bfe4-4e33-afeb-b5ab1d07aa96', url: 'https://s8.yesstreaming.net:17051/autodj' },
  { name: 'Folk Mix', genre: 'Фолк', uuid: 'e1ad62d7-44ef-4cb6-aa9f-fded04e06477', url: 'https://listen.radiofolkmix.com/folkmixios' },
  { name: 'Hit FM', genre: 'Поп, за изтънчените', uuid: 'a19682bb-87dc-45ce-b0e5-c0827f2084d4', url: 'https://play.hitfmbg.com/hitfm-high' },
  { name: 'City Radio', genre: 'Поп', uuid: '027dee86-fee1-4e0e-8a8d-bddbb9e396a8', url: 'https://play.global.audio/cityhi.aac' },
];

const HLS_URL = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.mjs';

export class Radio {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.idx = -1;
    this.volume = 0.7;
    this.hls = null;
    this.onChange = null;
    this.audio.addEventListener('error', () => this.idx >= 0 && this.onChange?.(STATIONS[this.idx], 'error'));
    this.audio.addEventListener('playing', () => this.idx >= 0 && this.onChange?.(STATIONS[this.idx], 'playing'));
  }

  get station() {
    return this.idx >= 0 ? STATIONS[this.idx] : null;
  }

  async play(i) {
    this.idx = i;
    const s = STATIONS[i];
    this.onChange?.(s, 'loading');
    let url = s.url;
    try {
      // „клик“ в Radio Browser: връща текущия адрес и брои слушането
      const r = await fetch(`https://de1.api.radio-browser.info/json/url/${s.uuid}`);
      if (r.ok) {
        const j = await r.json();
        if (j.url && j.url.startsWith('https://')) url = j.url;
      }
    } catch {}
    if (this.idx !== i) return;
    this.detach();
    if (url.includes('.m3u8') && !this.audio.canPlayType('application/vnd.apple.mpegurl')) {
      try {
        const { default: Hls } = await import(HLS_URL);
        if (this.idx !== i) return;
        this.hls = new Hls();
        this.hls.loadSource(url);
        this.hls.attachMedia(this.audio);
      } catch {
        this.onChange?.(s, 'error');
        return;
      }
    } else {
      this.audio.src = url;
    }
    this.audio.volume = this.volume;
    try {
      await this.audio.play();
    } catch {
      if (this.idx === i) this.onChange?.(s, 'error');
    }
  }

  detach() {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
  }

  stop() {
    this.idx = -1;
    this.detach();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.onChange?.(null, 'off');
  }

  // следваща станция; след последната радиото се изключва
  next() {
    const i = this.idx + 1;
    if (i >= STATIONS.length) this.stop();
    else this.play(i);
  }

  setVolume(v) {
    this.volume = v;
    this.audio.volume = v;
  }

  pause() {
    if (this.idx >= 0) this.audio.pause();
  }

  resume() {
    if (this.idx >= 0 && this.audio.paused) this.audio.play().catch(() => {});
  }
}
