// Каталози: коли на играча, тунинг, карти, режими, бои.

export const PAINTS = [
  { name: 'Бяло', hex: '#e9e9e6' },
  { name: 'Сребристо', hex: '#a9adb3' },
  { name: 'Графит', hex: '#4a4d52' },
  { name: 'Черно', hex: '#141518' },
  { name: 'Червено', hex: '#b3121b' },
  { name: 'Тъмносиньо', hex: '#1a2f5c' },
  { name: 'Небесносиньо', hex: '#2f78c4' },
  { name: 'Британско зелено', hex: '#1d3b2a' },
  { name: 'Жълто', hex: '#e8b416' },
  { name: 'Оранжево', hex: '#d9561b' },
  { name: 'Бордо', hex: '#5c1420' },
  { name: 'Пясъчно', hex: '#bba98a' },
  { name: 'Лилаво', hex: '#4b2a6b' },
  { name: 'Мента', hex: '#7fb8a4' },
];

// vmax е максималната скорост в м/с (×3,6 = км/ч), t100 е времето за 0–100 км/ч в секунди,
// grip е множител на страничната скорост, brake е спиране в м/с², nitro е капацитет в секунди.
// Марките са измислени, както в GTA: формата напомня позната кола, но името и емблемите не са истински.
export const CARS = [
  { id: 'hatch', name: 'Волтен Голфър 1.9 ТДИ', type: 'hatch', diesel: true, price: 0, vmax: 52, t100: 10.8, grip: 1.05, brake: 30, nitro: 3.0, paint: 6,
    note: 'Внос от Германия, 2003 г. Километрите са 180 000. Честно.' },
  { id: 'passat', name: 'Волтен Пасат 1.9 ТДИ Комби', type: 'wagon', diesel: true, price: 4500, vmax: 54, t100: 10.4, grip: 1.0, brake: 31, nitro: 3.4, paint: 2,
    note: 'Пасат Б5, 130 коня. Колата, с която цяла България е ходила до Гърция.' },
  { id: 'wagon', name: 'Шкодар Октав 2.0 ТДИ Комби', type: 'wagon', diesel: true, price: 6000, vmax: 57, t100: 8.9, grip: 1.02, brake: 32, nitro: 3.2, paint: 1,
    note: 'Таксита, фирмени коли и бащи. Побира цяла вила и половин зеленчукова борса.' },
  { id: 'sedan', name: 'Баумер 330д', type: 'sedan', diesel: true, price: 9000, vmax: 64, t100: 7.4, grip: 1.0, brake: 33, nitro: 3.2, paint: 3,
    note: 'Тъмни стъкла, задно предаване, дизел. Първата любов на всеки джигит.' },
  { id: 'suv', name: 'Тойода Ланд Рейнджър 3.0 Д-4Д', type: 'suv', diesel: true, price: 11000, vmax: 49, t100: 10.5, grip: 0.86, brake: 30, nitro: 4.5, paint: 3,
    note: 'Създаден за паркиране на тротоара. По планините също става, на теория.' },
  { id: 'pickup', name: 'Тойода Хаулер 4.0 V6', type: 'pickup', price: 12000, vmax: 50, t100: 8.6, grip: 0.88, brake: 30, nitro: 4.2, paint: 11,
    note: 'Кара дини от Кърджали до София. Неубиваем, но тежък в завоите.' },
  { id: 'exec', name: 'Мерзен Е 350 CDI', type: 'exec', diesel: true, price: 16000, vmax: 68, t100: 6.9, grip: 1.0, brake: 34, nitro: 3.4, paint: 3,
    note: 'Колата на бате Ивчо, който „работи в чужбина“. Не питай какво.' },
  { id: 'a6', name: 'Аудин А6 3.0 ТДИ Кватро', type: 'exec', diesel: true, price: 19000, vmax: 68, t100: 6.4, grip: 1.12, brake: 35, nitro: 3.5, paint: 2,
    note: '4x4, 500 Нм и мигач, който никога не е бил ползван.' },
  { id: 'e530d', name: 'Баумер 530д', type: 'exec', diesel: true, price: 22000, vmax: 69, t100: 6.0, grip: 1.04, brake: 35, nitro: 3.6, paint: 3,
    note: 'Шестица дизел, тонирани стъкла. Пуши черно на всяка предавка.' },
  { id: 'muscle', name: 'Мустар GT V8', type: 'muscle', price: 26000, vmax: 70, t100: 4.7, grip: 0.9, brake: 31, nitro: 3.5, paint: 9,
    note: 'Американска мечта от онлайн търг. Пие като бате Ивчо на сватба.' },
  { id: 'police', name: 'Баумер 330 Полиция', type: 'sedan', police: true, price: 30000, vmax: 67, t100: 6.0, grip: 1.05, brake: 36, nitro: 3.5, paint: 0,
    note: 'С буркани. Клаксонът е сирена и всички пред теб се отбиват. Мечтата.' },
  { id: 'ev', name: 'Теслар Модел Е', type: 'ev', electric: true, price: 36000, vmax: 69, t100: 3.6, grip: 1.08, brake: 36, nitro: 3.0, paint: 0,
    note: 'Зарежда се от контакта у баба. Най-рязкото ускорение, без звук.' },
  { id: 'coupe', name: 'Пфайл 9R Карера', type: 'sport', price: 45000, vmax: 81, t100: 3.9, grip: 1.12, brake: 38, nitro: 3.6, paint: 4,
    note: 'Двигателят е отзад, а лизингът е пред теб.' },
  { id: 'gt', name: 'Баумер М Купе', type: 'gt', price: 52000, vmax: 78, t100: 4.1, grip: 1.1, brake: 37, nitro: 3.8, paint: 13,
    note: 'Шестица в редица и нов комплект гуми всеки месец.' },
  { id: 'super', name: 'Ламбрусо Торо V12', type: 'super', price: 85000, vmax: 90, t100: 3.0, grip: 1.2, brake: 40, nitro: 4.0, paint: 8,
    note: 'Италиански клин с V12. Смяната на масло струва колкото апартамент.' },
  { id: 'hyper', name: 'Бугари W16 Широко', type: 'hyper', price: 150000, vmax: 100, t100: 2.5, grip: 1.22, brake: 44, nitro: 4.5, paint: 5,
    note: 'Над 360 км/ч. За данъчните е „служебен автомобил“.' },
];

export const UPGRADES = [
  { id: 'engine', name: 'Чип тунинг', hint: 'Повече коне. Гаранцията отпада, но коя гаранция.' },
  { id: 'grip', name: 'Спортно окачване', hint: 'По-бърза смяна на лентите. Гърбът ти ще го усети.' },
  { id: 'brake', name: 'Спирачки', hint: 'Иначе спираш с телефона на ухото.' },
  { id: 'nitro', name: 'Нитро', hint: 'По-голяма бутилка. Монтирано по клип в YouTube.' },
];
export const MAX_LEVEL = 5;

export const upgradeCost = (car, level) => Math.round(((car.price * 0.07 + 500) * (level + 1) * (1 + level * 0.25)) / 50) * 50;

// Ускорението се изчислява от времето за 0–100 км/ч: a(v) = a0 · (1 − (v / vmax)³),
// т.е. колкото по-бързо караш, толкова по-трудно ускорява (въздушно съпротивление).
// a0 се намира числено така, че 0–100 км/ч да отнеме точно t100 секунди.
export const DRAG_POW = 3;
function launchAccel(vmax, t100) {
  const N = 40, h = 27.78 / N;
  let sum = 0;
  for (let i = 0; i <= N; i++) {
    const u = Math.min(0.97, (i * h) / vmax);
    const w = i === 0 || i === N ? 1 : i % 2 ? 4 : 2;
    sum += w / (1 - u ** DRAG_POW);
  }
  return (sum * h) / 3 / t100;
}

export function carStats(car, up = {}) {
  const e = up.engine || 0, g = up.grip || 0, b = up.brake || 0, n = up.nitro || 0;
  const vmax = car.vmax * (1 + e * 0.025);
  const t100 = (car.t100 || 85 / (car.accel || 10)) * (1 - e * 0.04);
  return {
    vmax,
    t100,
    accel: launchAccel(vmax, t100),
    grip: car.grip * (1 + g * 0.06),
    brake: car.brake * (1 + b * 0.1),
    nitro: car.nitro * (1 + n * 0.15),
  };
}
// Визуален тунинг: безплатен, само за купени коли
export const TUNING = {
  rim: { name: 'Джанти', options: [['five', '5 спици'], ['multi', 'Много спици'], ['mesh', 'Мрежа'], ['turbine', 'Турбина'], ['steel', 'Тасове']] },
  rimColor: { name: 'Цвят на джантите', options: [['silver', 'Сребро', '#d6d9de'], ['black', 'Черно', '#1b1c1f'], ['gold', 'Злато', '#c9a24a'], ['bronze', 'Бронз', '#8a5a2b'], ['white', 'Бяло', '#eeeeea']] },
  tint: { name: 'Стъкла', options: [['light', 'Фабрични'], ['dark', 'Тъмни'], ['limo', 'Като на бате']] },
  spoiler: { name: 'Спойлер', options: [['auto', 'Фабричен'], ['none', 'Без'], ['lip', 'Нисък'], ['wing', 'Крило']] },
  stripes: { name: 'Ивици', options: [['none', 'Без'], ['racing', 'Двойни'], ['single', 'Една']] },
};
export const DEFAULT_TUNING = { rim: 'five', rimColor: 'silver', tint: 'dark', spoiler: 'auto', stripes: 'none' };

export const MAPS = [
  { id: 'tracia', name: 'Тракия', route: 'А1', time: 'Утро', mult: 1.0, note: 'Магистралата, която се ремонтира от 1973 г.' },
  { id: 'coast', name: 'Черно море', route: 'А5', time: 'Обед', mult: 1.1, note: 'Към морето в петък след работа. Целият град е тук.' },
  { id: 'rila', name: 'Рила', route: '82', time: 'Сняг', mult: 1.4, note: 'Боровец с летни гуми. Какво толкова.', fixedWeather: true },
  { id: 'desert', name: 'Пустинята', route: '95', time: 'Залез', mult: 1.15, note: 'Пътят за Гърция, ако Гърция беше Аризона.' },
  { id: 'city', name: 'София', route: 'О', time: 'Събота вечер', mult: 1.3, note: 'Излизане с батковците. Всички карат като теб.' },
];

export const MODES = [
  { id: 'endless', name: 'Карай нормално', note: 'Нормално каране по български: бързо и с една ръка. Удариш ли се, край.' },
  { id: 'twoway', name: 'Изпреварване в завой', note: 'Двупосочен път. В насрещното точките са двойни, защото „аз имам предимство“.' },
  { id: 'police', name: 'КАТ те гони', note: 'Патрулката е зад теб. Не я оставяй да те застигне и я вкарай в трафика.' },
  { id: 'bomb', name: 'Закъснявам за работа', note: 'Под минималната скорост шефът те уволнява. А минимумът расте.' },
  { id: 'time', name: 'Мачът почва', note: 'Стигни до кръчмата за първия съдийски сигнал. Всяка контролна точка дава време.' },
  { id: 'free', name: 'Неделна разходка', note: 'Рядък трафик, без край. Ударите само те забавят. Баба е отзад.' },
];
