// Каталози: коли на играча, карти, режими, бои.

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
];

// vmax в м/с, accel в м/с², grip е множител на страничната скорост, nitro е капацитет в секунди.
export const CARS = [
  { id: 'hatch', name: 'Компакт 1.6', type: 'hatch', price: 0, vmax: 54, accel: 8.5, grip: 1.05, brake: 30, nitro: 3.0, paint: 6,
    note: 'Лек хечбек. Спокоен, но завива добре.' },
  { id: 'sedan', name: 'Седан 2.0T', type: 'sedan', price: 2500, vmax: 60, accel: 10, grip: 1.0, brake: 32, nitro: 3.2, paint: 2,
    note: 'Турбо седан за дълги разстояния.' },
  { id: 'pickup', name: 'Пикап V6', type: 'pickup', price: 4000, vmax: 57, accel: 10.5, grip: 0.88, brake: 30, nitro: 4.2, paint: 11,
    note: 'Тежък и бавен в завоите, но с голям резервоар за нитро.' },
  { id: 'muscle', name: 'Мъсъл V8', type: 'muscle', price: 7000, vmax: 67, accel: 12.5, grip: 0.9, brake: 31, nitro: 3.5, paint: 9,
    note: 'Много мощност, малко сцепление.' },
  { id: 'coupe', name: 'Купе RS', type: 'sport', price: 11000, vmax: 72, accel: 14, grip: 1.12, brake: 36, nitro: 3.6, paint: 4,
    note: 'Ниско и стегнато спортно купе.' },
  { id: 'super', name: 'Супер V12', type: 'super', price: 20000, vmax: 84, accel: 17, grip: 1.2, brake: 40, nitro: 4.0, paint: 8,
    note: 'Най-бързата кола в гаража.' },
];

export const UPGRADES = [
  { id: 'engine', name: 'Двигател', hint: 'Максимална скорост и ускорение' },
  { id: 'grip', name: 'Окачване', hint: 'По-бърза смяна на лентите' },
  { id: 'brake', name: 'Спирачки', hint: 'По-силно спиране' },
  { id: 'nitro', name: 'Нитро', hint: 'По-голям резервоар' },
];
export const MAX_LEVEL = 5;

export const upgradeCost = (car, level) => Math.round(((car.price * 0.05 + 250) * (level + 1)) / 10) * 10;

export function carStats(car, up = {}) {
  const e = up.engine || 0, g = up.grip || 0, b = up.brake || 0, n = up.nitro || 0;
  return {
    vmax: car.vmax * (1 + e * 0.035),
    accel: car.accel * (1 + e * 0.06),
    grip: car.grip * (1 + g * 0.06),
    brake: car.brake * (1 + b * 0.1),
    nitro: car.nitro * (1 + n * 0.15),
  };
}

export const MAPS = [
  { id: 'tracia', name: 'Тракия', route: 'А1', time: 'Утро', note: 'Поля, села и тополи покрай магистралата.' },
  { id: 'coast', name: 'Черно море', route: 'А5', time: 'Обед', note: 'Крайбрежен път между морето и хълмовете.' },
  { id: 'rila', name: 'Рила', route: '82', time: 'Сняг', note: 'Планински проход, ниска видимост и сняг.' },
  { id: 'desert', name: 'Пустинята', route: '95', time: 'Залез', note: 'Права отсечка през червени скали и кактуси.' },
  { id: 'city', name: 'Нощен град', route: 'О', time: 'Нощ, дъжд', note: 'Мокър асфалт, улични лампи и плътен трафик.' },
];

export const MODES = [
  { id: 'endless', name: 'Безкраен', note: 'Еднопосочна магистрала. Караш, докато не се удариш.' },
  { id: 'twoway', name: 'Насрещно', note: 'Двупосочен път. В насрещното платно точките са двойни.' },
  { id: 'time', name: 'Срещу времето', note: 'Стигни до контролната точка, преди времето да свърши.' },
  { id: 'free', name: 'Свободно', note: 'Рядък трафик и без край. Ударите само те забавят.' },
];
