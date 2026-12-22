'use strict';
/* =====================================================================
   جبهه زنگار ۳بعدی (Rust Front 3D) — بازی RTS تک‌فایلی آفلاین
   بخش ۱: ابزارها، ثابت‌ها، قدرت‌ها، نیروها، ساختمان‌ها، توانایی‌ها، نقشه‌ها
   =====================================================================
   ── LAN / ANDROID WRAPPER CONTRACT (machine-readable, see RF_CONFIG) ──
   RF_CONFIG = {
     lan: {
       defaultPort: 8765,
       urlScheme: "ws://<host>:<port>",
       relay: "plain WebSocket broadcast relay, one room per connection (or room field)",
       roles: "host-authoritative: host runs simulation at 10Hz snapshots; clients send commands",
       // Android WebView wrapper may inject any of:
       //   window.RF_NET = { relayUrl:"ws://127.0.0.1:8765", lanIp:"192.168.1.20", port:8765 }
       //   window.AndroidBridge = { startRelay(port), getLanIp(), stopRelay() }  (host device)
       // The game calls AndroidBridge.startRelay(port) automatically when hosting in Android.
       // Relay must simply forward every text frame received from one client to ALL clients
       // connected to the same relay (including or excluding sender; sender id is in JSON).
     }
   }
   ===================================================================== */

// ---------- helpers ----------
const TAU = Math.PI * 2;
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function fa(n) { return String(n).replace(/\d/g, d => FA_DIGITS[d.charCodeAt(0) - 48]); }
function faNum(n, dec) {
  if (dec) return fa(Number(n).toFixed(dec));
  return fa(Math.round(n));
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(rand(a, b + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function dist2(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; }
function dist(ax, az, bx, bz) { return Math.sqrt(dist2(ax, az, bx, bz)); }
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return fa(m) + ':' + fa(s < 10 ? '0' + s : s);
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + (s | 0) * 144665) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function darken(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * (1 - f)), g = Math.round(((n >> 8) & 255) * (1 - f)), b = Math.round((n & 255) * (1 - f));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function s2l(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function lighten(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) + 255 * f)), g = Math.min(255, Math.round(((n >> 8) & 255) + 255 * f)), b = Math.min(255, Math.round((n & 255) + 255 * f));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// ---------- config (readable by wrapper worker) ----------
const RF_CONFIG = {
  version: '2.5.1',
  orientation: 'landscape',
  lan: { defaultPort: 8765, urlScheme: 'ws://<host>:<port>', snapshotHz: 10, maxPlayers: 10, room: 'rf' },
  world: { w: 2400, h: 1800, cell: 30 },
};

// ---------- constants ----------
const WORLD_W = 2400, WORLD_H = 1800;
const CELL = 30, GCOLS = WORLD_W / CELL, GROWS = WORLD_H / CELL, GN = GCOLS * GROWS;
const WATER_Y = 0.7, LAND_Y = 1.5;
const BUILD_RANGE = 430;
const HARVEST_CAP = 45, HARVEST_RATE = 11, UNLOAD_RATE = 110;
const MAX_UNITS_PER_TEAM = 70;
const FUEL_CAP = 340;
const FOGC = 80, FOGR = 60;
const BASE_CLEAR_R = 178;

const DIFFS = {
  easy:    { key: 'easy', label: 'آسان',     income: 0.8,  prod: 0.85, firstWave: 100, waveGap: 62, waveMul: 0.7,  ability: 0.4, bonus: 0,   trainQ: 2, reserve: 200, waveBase: 5,  kamiGap: 26 },
  normal:  { key: 'normal', label: 'معمولی', income: 1.0,  prod: 1.0,  firstWave: 78,  waveGap: 48, waveMul: 1.0,  ability: 0.7, bonus: 100, trainQ: 3, reserve: 110, waveBase: 7,  kamiGap: 17 },
  hard:    { key: 'hard', label: 'سخت',     income: 1.18, prod: 1.1,  firstWave: 58,  waveGap: 38, waveMul: 1.3,  ability: 0.9, bonus: 250, trainQ: 4, reserve: 45,  waveBase: 10, kamiGap: 11 },
  legend:  { key: 'legend', label: 'افسانه‌ای', income: 1.38, prod: 1.22, firstWave: 42, waveGap: 30, waveMul: 1.7, ability: 1.0, bonus: 450, trainQ: 5, reserve: 0,   waveBase: 13, kamiGap: 7 },
};

// player color palette (first 5 match faction defaults)
const PLAYER_COLORS = [
  '#37c871', '#a05cff', '#3d8bfd', '#ff4b3e', '#f2c230',
  '#2ec4c4', '#ff7ab8', '#ff9a3c', '#9bd34a', '#d8dde6',
];

const FACTIONS = {
  ir: {
    id: 'ir', name: 'ایران', color: '#37c871', dark: '#17603a', light: '#a9f5c8',
    desc: 'موشک بالستیک ارزان و پرشمار، پهپادهای انبوه شاهدگونه، پدافند و قایق تندرو؛ استاد جنگ نامتقارن.',
    bonus: 'پیاده‌نظام و پهپاد ارزان‌تر • موشک بالستیک ویرانگر • بازار سیاه پرسود',
    bankName: 'بازار سیاه', powerName: 'نیروگاه گازی', refineryName: 'پالایشگاه', ccName: 'مرکز فرماندهی',
    abilities: ['ballistic', 'recon', 'swarm'],
    inf: ['ir_militia', 'ir_rpg', 'ir_guard'],
    veh: ['ir_tank', 'ir_apc', 'ir_arty', 'ir_boat', 'ir_sam'],
    air: ['ir_drone', 'ir_arash', 'ir_fighter', 'ir_bomber'],
    prodBonus: 1.0, powerBonus: 1.0,
  },
  us: {
    id: 'us', name: 'آمریکا', color: '#a05cff', dark: '#4b2a8a', light: '#dcc6ff',
    desc: 'جنگنده و بمب‌افکن برتر، هلیکوپتر آپاچی، تانک سنگین گران اما قدرتمند و پشتیبانی هوایی دقیق.',
    bonus: 'تانک آبرامز بسیار قوی • جنگنده و بمب‌افکن برتر • آپاچی همه‌کاره',
    bankName: 'پایگاه تدارکات', powerName: 'نیروگاه هسته‌ای کوچک', refineryName: 'پالایشگاه', ccName: 'ستاد فرماندهی',
    abilities: ['airstrike', 'recon', 'barrage'],
    inf: ['us_rifle', 'us_at', 'us_spec'],
    veh: ['us_tank', 'us_apc', 'us_arty', 'us_aa'],
    air: ['us_fighter', 'us_bomber', 'us_heli', 'us_drone'],
    prodBonus: 1.0, powerBonus: 1.1,
  },
  il: {
    id: 'il', name: 'اسرائیل', color: '#3d8bfd', dark: '#1b4a99', light: '#b9d8ff',
    desc: 'گنبد آهنین و رهگیری موشک، پهپاد و اطلاعات، نیروی زرهی سریع و جنگ الکترونیک.',
    bonus: 'گنبد آهنین موشک‌ها را رهگیری می‌کند • تانک سریع مرکاوا • جنگ الکترونیک',
    bankName: 'صندوق فناوری', powerName: 'نیروگاه خورشیدی', refineryName: 'پالایشگاه', ccName: 'فرماندهی',
    abilities: ['iron_dome', 'recon', 'airstrike'],
    inf: ['il_rifle', 'il_at', 'il_spec'],
    veh: ['il_tank', 'il_apc', 'il_arty', 'il_ew'],
    air: ['il_fighter', 'il_drone', 'il_heli'],
    prodBonus: 1.0, powerBonus: 1.05,
  },
  cn: {
    id: 'cn', name: 'چین', color: '#ff4b3e', dark: '#8f1f16', light: '#ffb9b2',
    desc: 'تعداد زیاد پیاده و نفربر ارزان، توپخانه راکتی، تولید سریع و اقتصادی؛ سیل خروشان نیروها.',
    bonus: 'پیاده و نفربر بسیار ارزان • سرعت تولید ۲۰٪ بیشتر • بسیج عمومی رایگان',
    bankName: 'کارخانه صادراتی', powerName: 'نیروگاه زغال‌سنگ', refineryName: 'پالایشگاه', ccName: 'ستاد فرماندهی',
    abilities: ['barrage', 'recon', 'mobilize'],
    inf: ['cn_rifle', 'cn_at', 'cn_spec'],
    veh: ['cn_tank', 'cn_apc', 'cn_arty', 'cn_aa'],
    air: ['cn_fighter', 'cn_bomber', 'cn_drone'],
    prodBonus: 1.2, powerBonus: 1.0,
  },
  ru: {
    id: 'ru', name: 'روسیه', color: '#f2c230', dark: '#8a6a0a', light: '#ffe9a8',
    desc: 'تانک‌های سنگین و توپخانه قوی، سامانه پدافندی و حملات حجمی؛ ارتش فولادی شمال.',
    bonus: 'تانک T-90 و توپخانه اسمرچ قدرتمند • پدافند بوک قوی • حمله اشباعی',
    bankName: 'کارتل انرژی', powerName: 'نیروگاه اتمی', refineryName: 'پالایشگاه', ccName: 'ستاد کل',
    abilities: ['saturation', 'recon', 'barrage'],
    inf: ['ru_rifle', 'ru_at', 'ru_spec'],
    veh: ['ru_tank', 'ru_apc', 'ru_arty', 'ru_sam'],
    air: ['ru_fighter', 'ru_bomber', 'ru_heli'],
    prodBonus: 1.0, powerBonus: 1.15,
  },
};
const FACTION_IDS = ['ir', 'us', 'il', 'cn', 'ru'];

// ---------- unit definitions ----------
const UNITS = {};
function defUnit(key, name, arch, cat, o) {
  const d = Object.assign({
    key, name, arch, cat,
    cost: 100, time: 6, hp: 100, speed: 65, radius: cat === 'inf' ? 8 : (cat === 'air' ? 14 : 13),
    vision: 260, range: 0, minRange: 0, dmg: 0, cd: 1, pspeed: 520, splash: 0,
    air: false, canHitAir: false, airOnly: false, amph: false, bonus: {}, fuel: 0,
    from: cat === 'inf' ? 'barracks' : (cat === 'air' ? 'airfield' : 'factory'),
    requires: null, desc: '', income: 0,
  }, o);
  UNITS[key] = d;
  return d;
}
defUnit('harvester', 'کامیون برداشت', 'harvester', 'veh', {
  cost: 130, time: 10, hp: 300, speed: 84, radius: 14, vision: 220, from: 'cc', desc: 'از ذخایر طلایی استخراج و به مرکز فرماندهی یا پالایشگاه منتقل می‌کند.',
});
// واحد تعمیر: از ماشین‌سازی ساخته می‌شود؛ خودکار به سراغ آسیب‌دیده‌ترین ساختمان خودی می‌رود و آهسته تعمیرش می‌کند.
defUnit('repair', 'واحد تعمیر', 'repair', 'veh', {
  cost: 135, time: 8, hp: 340, speed: 80, radius: 13, vision: 240, from: 'factory',
  desc: 'تعمیرکار: به‌طور خودکار نزدیک‌ترین ساختمان آسیب‌دیدهٔ خودی را پیدا می‌کند و در کنارش آهسته تعمیر می‌کند (حدود ۳٪ جان ساختمان در ثانیه). با دستور حرکت جابه‌جا می‌شود و پس از توقف دوباره تعمیر را از سر می‌گیرد.',
});
defUnit('ir_militia', 'بسیجی', 'inf1', 'inf', { cost: 50, time: 4, hp: 85, speed: 64, range: 110, dmg: 8, cd: 0.55, desc: 'پیادهٔ ارزان و پرشمار برای موج‌های انسانی.' });
defUnit('ir_rpg', 'موشک‌زن RPG', 'inf2', 'inf', { cost: 85, time: 5, hp: 100, speed: 58, range: 142, dmg: 26, cd: 1.7, pspeed: 400, bonus: { veh: 1.7, bld: 1.4 }, desc: 'ضدزره ارزان با موشک RPG.' });
defUnit('ir_guard', 'گارد ویژه', 'inf3', 'inf', { cost: 130, time: 8, hp: 155, speed: 68, range: 150, dmg: 17, cd: 0.45, bonus: { inf: 1.2 }, desc: 'نیروی نخبهٔ سپاه.' });
defUnit('ir_tank', 'تانک ذوالفقار', 'tank', 'veh', { cost: 185, time: 10, hp: 400, speed: 62, range: 160, dmg: 28, cd: 1.25, bonus: { veh: 1.1, bld: 1.15 } });
defUnit('ir_apc', 'نفربر براق', 'apc', 'veh', { cost: 115, time: 6.5, hp: 250, speed: 98, range: 125, dmg: 13, cd: 0.5, bonus: { inf: 1.4 } });
defUnit('ir_arty', 'راکت‌انداز فجر', 'arty', 'veh', { cost: 225, time: 11, hp: 190, speed: 48, range: 340, minRange: 90, dmg: 42, cd: 2.8, splash: 78, pspeed: 290, bonus: { bld: 1.3 } });
defUnit('ir_boat', 'قایق تندرو', 'boat', 'veh', { cost: 155, time: 8, hp: 290, speed: 134, range: 175, dmg: 22, cd: 0.8, splash: 28, pspeed: 400, amph: true, bonus: { inf: 1.25 }, desc: 'قایق سریع موشک‌انداز؛ روی آب و خشکی حرکت می‌کند.' });
defUnit('ir_sam', 'پدافند متحرک', 'aa', 'veh', { cost: 210, time: 10, hp: 270, speed: 68, range: 300, dmg: 36, cd: 1.1, pspeed: 540, canHitAir: true, airOnly: true, tier: 2, requires: 'radar' });
defUnit('ir_drone', 'شاهد-۱۳۶ انتحاری', 'drone', 'air', { cost: 95, time: 5, hp: 90, speed: 132, range: 170, dmg: 150, cd: 1.2, pspeed: 440, air: true, vision: 340, kamikaze: true, bonus: { bld: 1.45, veh: 0.85, air: 0.7 }, desc: 'پهپاد انتحاری یک‌طرفه و ساختمان‌شکن: در فرودگاه می‌ماند تا دستور بگیرید، سپس روی هدف منفجر می‌شود. علیه ساختمان‌ها بسیار قوی، علیه خودروها و هواگردها ضعیف‌تر.' });
defUnit('ir_fighter', 'جنگنده صاعقه', 'fighter', 'air', { cost: 255, time: 11, hp: 200, speed: 182, range: 190, dmg: 26, cd: 1.0, pspeed: 640, air: true, canHitAir: true, bonus: { air: 1.2 } });
defUnit('ir_bomber', 'شاهد-۲۳۸ جت انتحاری', 'jetdrone', 'air', { cost: 360, time: 16, hp: 300, speed: 230, range: 170, dmg: 280, cd: 1.2, splash: 110, pspeed: 520, air: true, vision: 380, kamikaze: true, bonus: { bld: 1.7, veh: 0.9, air: 0.8 }, tier: 2, requires: 'radar', desc: 'پهپاد جت‌سوز انتحاری شاهد-۲۳۸: در فرودگاه می‌ماند تا دستور بگیرید؛ روی هدف می‌کوبد. ساختمان‌ها را ویران می‌کند ولی علیه خودرو و هواگرد ضعیف‌تر است. بمب حمل نمی‌کند.' });
defUnit('ir_arash', 'آرش انتحاری', 'loiter', 'air', { cost: 185, time: 9, hp: 150, speed: 265, range: 175, dmg: 105, cd: 1.2, pspeed: 560, air: true, canHitAir: true, vision: 360, kamikaze: true, bonus: { veh: 1.55, air: 1.9, bld: 0.55 }, desc: 'پهپاد انتحاری سریع ایرانی: در فرودگاه می‌ماند تا دستور بگیرید. بسیار سریع و کشنده علیه خودروها و هواگردهای دشمن، ولی علیه ساختمان‌ها ضعیف است.' });
// آمریکا
defUnit('us_rifle', 'تفنگدار دریایی', 'inf1', 'inf', { cost: 70, time: 5, hp: 110, speed: 62, range: 120, dmg: 11, cd: 0.55 });
defUnit('us_at', 'جاولین', 'inf2', 'inf', { cost: 105, time: 6.5, hp: 105, speed: 58, range: 150, dmg: 34, cd: 1.8, pspeed: 400, bonus: { veh: 1.8, bld: 1.3 }, desc: 'موشک ضدزرهٔ دقیق.' });
defUnit('us_spec', 'نیروی ویژه', 'inf3', 'inf', { cost: 155, time: 8.5, hp: 160, speed: 70, range: 155, dmg: 20, cd: 0.42, bonus: { inf: 1.25 } });
defUnit('us_tank', 'آبرامز M1A2', 'tank', 'veh', { cost: 275, time: 14, hp: 640, speed: 56, range: 175, dmg: 42, cd: 1.35, bonus: { veh: 1.25, bld: 1.2 }, desc: 'تانک سنگین گران ولی بسیار قوی.' });
defUnit('us_apc', 'استرایکر', 'apc', 'veh', { cost: 135, time: 7, hp: 280, speed: 100, range: 135, dmg: 14, cd: 0.5, bonus: { inf: 1.4 } });
defUnit('us_arty', 'هیمارس', 'arty', 'veh', { cost: 280, time: 13, hp: 210, speed: 52, range: 355, minRange: 100, dmg: 46, cd: 2.9, splash: 84, pspeed: 300, bonus: { bld: 1.3 } });
defUnit('us_aa', 'پدافند آوینجر', 'aa', 'veh', { cost: 230, time: 10, hp: 270, speed: 74, range: 320, dmg: 40, cd: 1.0, pspeed: 560, canHitAir: true, airOnly: true, tier: 2, requires: 'radar' });
defUnit('us_fighter', 'F-35 لایتنینگ', 'fighter', 'air', { cost: 320, time: 12, hp: 240, speed: 205, range: 205, dmg: 38, cd: 0.95, pspeed: 700, air: true, canHitAir: true, bonus: { air: 1.35, veh: 1.1 }, desc: 'برترین جنگندهٔ چندمنظوره.' });
defUnit('us_bomber', 'B-2 اسپیریت', 'bomber', 'air', { cost: 460, time: 18, hp: 380, speed: 135, range: 125, dmg: 105, cd: 3.2, splash: 120, pspeed: 300, air: true, bonus: { bld: 1.45 }, tier: 2, requires: 'radar' });
defUnit('us_heli', 'آپاچی AH-64', 'heli', 'air', { cost: 340, time: 13, hp: 320, speed: 125, range: 185, dmg: 32, cd: 0.75, splash: 22, pspeed: 520, air: true, canHitAir: true, bonus: { veh: 1.25 }, tier: 2 });
defUnit('us_drone', 'MQ-9 ریپر', 'drone', 'air', { cost: 155, time: 7, hp: 100, speed: 125, range: 170, dmg: 20, cd: 1.2, pspeed: 480, air: true, vision: 400, tier: 2, requires: 'radar' });
// اسرائیل
defUnit('il_rifle', 'گولانی', 'inf1', 'inf', { cost: 68, time: 5, hp: 108, speed: 63, range: 122, dmg: 11, cd: 0.55 });
defUnit('il_at', 'ضدزره', 'inf2', 'inf', { cost: 100, time: 6, hp: 105, speed: 59, range: 150, dmg: 32, cd: 1.7, pspeed: 400, bonus: { veh: 1.8 } });
defUnit('il_spec', 'سایرت', 'inf3', 'inf', { cost: 150, time: 8, hp: 158, speed: 72, range: 155, dmg: 19, cd: 0.42, bonus: { inf: 1.25 } });
defUnit('il_tank', 'مرکاوا Mk4', 'tank', 'veh', { cost: 235, time: 11.5, hp: 520, speed: 72, range: 168, dmg: 34, cd: 1.2, bonus: { veh: 1.2, bld: 1.15 }, desc: 'تانک سریع و زرهی.' });
defUnit('il_apc', 'نامر', 'apc', 'veh', { cost: 130, time: 7, hp: 285, speed: 104, range: 135, dmg: 14, cd: 0.5, bonus: { inf: 1.35 } });
defUnit('il_arty', 'توپ دورا', 'arty', 'veh', { cost: 260, time: 12.5, hp: 195, speed: 48, range: 345, minRange: 95, dmg: 44, cd: 2.7, splash: 80, pspeed: 300 , bonus: { bld: 1.3 }});
defUnit('il_ew', 'جنگ الکترونیک', 'ew', 'veh', { cost: 240, time: 11, hp: 250, speed: 82, vision: 430, range: 0, tier: 2, requires: 'radar', desc: 'جنگ الکترونیک: هر چند ثانیه پالس اخلال می‌فرستد؛ دشمنان نزدیک (تا ۲۸۰ واحد) ۳۰٪ کندتر حرکت می‌کنند، آتششان ۵۰٪ کندتر می‌شود و آسیبشان ۳۰٪ کمتر می‌شود.' });
defUnit('il_fighter', 'F-16I سوفا', 'fighter', 'air', { cost: 280, time: 11.5, hp: 225, speed: 195, range: 200, dmg: 30, cd: 0.9, pspeed: 680, air: true, canHitAir: true, bonus: { air: 1.45 } });
defUnit('il_drone', 'هرون TP', 'drone', 'air', { cost: 130, time: 6, hp: 95, speed: 130, range: 175, dmg: 18, cd: 1.1, pspeed: 500, air: true, vision: 450 });
defUnit('il_heli', 'بالگرد یاسور', 'heli', 'air', { cost: 315, time: 12.5, hp: 290, speed: 128, range: 180, dmg: 28, cd: 0.72, splash: 18, pspeed: 520, air: true, canHitAir: true, bonus: { veh: 1.2 }, tier: 2 });
// چین
defUnit('cn_rifle', 'سرباز ارتش', 'inf1', 'inf', { cost: 48, time: 3.5, hp: 88, speed: 62, range: 115, dmg: 9, cd: 0.55 });
defUnit('cn_at', 'ضدزره', 'inf2', 'inf', { cost: 78, time: 5, hp: 96, speed: 58, range: 140, dmg: 26, cd: 1.7, pspeed: 400, bonus: { veh: 1.7 } });
defUnit('cn_spec', 'نیروی ویژه', 'inf3', 'inf', { cost: 125, time: 7, hp: 145, speed: 68, range: 148, dmg: 17, cd: 0.45, bonus: { inf: 1.2 } });
defUnit('cn_tank', 'تانک تیپ ۹۹', 'tank', 'veh', { cost: 190, time: 10, hp: 430, speed: 62, range: 162, dmg: 30, cd: 1.25, bonus: { veh: 1.15, bld: 1.15 } });
defUnit('cn_apc', 'نفربر ZBL', 'apc', 'veh', { cost: 95, time: 5.5, hp: 225, speed: 96, range: 125, dmg: 12, cd: 0.5, bonus: { inf: 1.35 } });
defUnit('cn_arty', 'راکت‌انداز PHL', 'arty', 'veh', { cost: 240, time: 11.5, hp: 195, speed: 50, range: 350, minRange: 95, dmg: 46, cd: 2.7, splash: 86, pspeed: 290, bonus: { bld: 1.3 } });
defUnit('cn_aa', 'پدافند HQ-7', 'aa', 'veh', { cost: 210, time: 9.5, hp: 260, speed: 72, range: 305, dmg: 34, cd: 1.05, pspeed: 540, canHitAir: true, airOnly: true, tier: 2, requires: 'radar' });
defUnit('cn_fighter', 'جنگنده J-20', 'fighter', 'air', { cost: 290, time: 11.5, hp: 235, speed: 198, range: 198, dmg: 32, cd: 0.95, pspeed: 690, air: true, canHitAir: true, bonus: { air: 1.3 } });
defUnit('cn_bomber', 'بمب‌افکن H-6', 'bomber', 'air', { cost: 395, time: 17, hp: 330, speed: 130, range: 120, dmg: 88, cd: 3.0, splash: 110, pspeed: 300, air: true, bonus: { bld: 1.3 }, tier: 2, requires: 'radar' });
defUnit('cn_drone', 'پهپاد WL-2', 'drone', 'air', { cost: 120, time: 5.5, hp: 88, speed: 118, range: 165, dmg: 17, cd: 1.15, pspeed: 460, air: true, vision: 370 });
// روسیه
defUnit('ru_rifle', 'پیاده موتوری', 'inf1', 'inf', { cost: 65, time: 4.8, hp: 104, speed: 60, range: 118, dmg: 10, cd: 0.55 });
defUnit('ru_at', 'ضدزره کورنت', 'inf2', 'inf', { cost: 98, time: 6, hp: 104, speed: 57, range: 150, dmg: 33, cd: 1.75, pspeed: 400, bonus: { veh: 1.8 } });
defUnit('ru_spec', 'اسپتس‌ناز', 'inf3', 'inf', { cost: 148, time: 8, hp: 160, speed: 69, range: 152, dmg: 19, cd: 0.42, bonus: { inf: 1.25 } });
defUnit('ru_tank', 'تانک T-90', 'tank', 'veh', { cost: 230, time: 11.5, hp: 580, speed: 58, range: 165, dmg: 36, cd: 1.3, bonus: { veh: 1.2, bld: 1.15 }, desc: 'تانک سنگین با زرهٔ ضخیم.' });
defUnit('ru_apc', 'نفربر BMP-3', 'apc', 'veh', { cost: 130, time: 7, hp: 275, speed: 92, range: 140, dmg: 16, cd: 0.55, bonus: { inf: 1.4 } });
defUnit('ru_arty', 'توپخانه اسمرچ', 'arty', 'veh', { cost: 275, time: 13, hp: 210, speed: 46, range: 360, minRange: 100, dmg: 55, cd: 3.1, splash: 95, pspeed: 280, bonus: { bld: 1.3 }, desc: 'توپخانهٔ سنگین با قدرت تخریب بالا.' });
defUnit('ru_sam', 'پدافند بوک', 'aa', 'veh', { cost: 235, time: 10.5, hp: 290, speed: 66, range: 320, dmg: 42, cd: 1.05, pspeed: 560, canHitAir: true, airOnly: true, tier: 2, requires: 'radar' });
defUnit('ru_fighter', 'جنگنده Su-35', 'fighter', 'air', { cost: 295, time: 12, hp: 240, speed: 192, range: 200, dmg: 33, cd: 0.95, pspeed: 680, air: true, canHitAir: true, bonus: { air: 1.3 } });
defUnit('ru_bomber', 'بمب‌افکن Tu-95', 'bomber', 'air', { cost: 440, time: 18, hp: 360, speed: 125, range: 125, dmg: 98, cd: 3.2, splash: 125, pspeed: 290, air: true, bonus: { bld: 1.2 }, tier: 2, requires: 'radar' });
defUnit('ru_heli', 'بالگرد Mi-24', 'heli', 'air', { cost: 330, time: 13, hp: 310, speed: 120, range: 180, dmg: 30, cd: 0.78, splash: 20, pspeed: 500, air: true, canHitAir: true, bonus: { veh: 1.2 }, tier: 2 });

// ---------- per-faction attack styles (burst fire, reload cadence, turret tracking speed) ----------
(function () {
  const F = (keys, o) => { for (const k of keys) if (UNITS[k]) Object.assign(UNITS[k], o); };
  // Iran: rocket salvos (Fajr), slower turrets, cheap swarm
  F(['ir_arty'], { burst: 4, burstGap: 0.11, style: 'salvo', splash: 40, dmg: 34, turnRate: 6 });
  F(['ir_tank', 'ir_apc', 'ir_sam'], { turnRate: 7 });
  F(['ir_rpg'], { burst: 1 });
  // USA: precise single heavy hits, Apache rocket pods, fast tracking
  F(['us_arty'], { burst: 1, style: 'precision', dmg: 58, splash: 62, cd: 2.6, turnRate: 9 });
  F(['us_heli'], { burst: 4, burstGap: 0.12, style: 'rockets', turnRate: 10 });
  F(['us_tank', 'us_apc', 'us_aa'], { turnRate: 9 });
  F(['us_spec'], { burst: 3, burstGap: 0.06 });
  // Israel: fast bursts, quick turrets, EW pulses
  F(['il_tank'], { burst: 2, burstGap: 0.1, style: 'burst', turnRate: 11 });
  F(['il_apc', 'il_arty'], { burst: 3, burstGap: 0.09, style: 'burst', turnRate: 10 });
  F(['il_rifle', 'il_spec'], { burst: 3, burstGap: 0.06 });
  F(['il_ew'], { style: 'pulse' });
  // China: mass rocket artillery salvos, cheap burst APCs
  F(['cn_arty'], { burst: 6, burstGap: 0.085, style: 'salvo', splash: 36, dmg: 30, cd: 3.0, turnRate: 6 });
  F(['cn_apc'], { burst: 3, burstGap: 0.07, turnRate: 8 });
  F(['cn_tank', 'cn_aa'], { turnRate: 7 });
  // Russia: heavy single artillery (thermobaric), slow turrets, hard-hitting tanks
  F(['ru_arty'], { burst: 2, burstGap: 0.22, style: 'thermo', splash: 78, dmg: 62, cd: 3.3, turnRate: 5 });
  F(['ru_tank', 'ru_sam'], { turnRate: 6 });
  F(['ru_heli'], { burst: 3, burstGap: 0.14, style: 'rockets', turnRate: 8 });
})();

// ---------- building definitions ----------
const BUILDINGS = {
  cc:        { key: 'cc', name: 'مرکز فرماندهی', arch: 'cc', cost: 0, time: 1, hp: 12500, radius: 44, vision: 400, power: 40, prereq: [], desc: 'قلب پایگاه. با نابودی آن، فرماندهی از هم می‌پاشد.' },
  power:     { key: 'power', name: 'نیروگاه', arch: 'power', cost: 150, time: 28, hp: 4200, radius: 26, vision: 180, power: 70, prereq: [], desc: 'برق تولید می‌کند. بدون برق کافی، دفاع‌ها و تولید از کار می‌افتند.' },
  refinery:  { key: 'refinery', name: 'پالایشگاه', arch: 'refinery', cost: 340, time: 34, hp: 6500, radius: 34, vision: 230, power: -15, prereq: ['power'], fuelProd: 1.0, freeHarvester: true, desc: 'حتماً کنار چاه نفت (ذخیرهٔ سیاه براق) و در فاصلهٔ حداکثر ۱۵۰ بسازید تا سوخت تولید شود؛ دور از نفت فقط محل تخلیهٔ کامیون‌هاست. یک کامیون رایگان.' },
  bank:      { key: 'bank', name: 'ساختمان اقتصادی', arch: 'bank', cost: 380, time: 32, hp: 5000, radius: 30, vision: 210, power: -10, prereq: ['power'], income: 1.7, desc: 'به‌طور مستقل پول تولید می‌کند، ولی هر ساختمان اقتصادی اضافه درآمد کمتری از قبلی دارد (بازده نزولی) تا اسپم آن اقتصاد را خراب نکند.' },
  barracks:  { key: 'barracks', name: 'پادگان', arch: 'barracks', cost: 200, time: 30, hp: 4800, radius: 30, vision: 220, power: -10, prereq: [], desc: 'آموزش پیاده‌نظام.' },
  factory:   { key: 'factory', name: 'ماشین‌سازی', arch: 'factory', cost: 420, time: 40, hp: 7500, radius: 36, vision: 230, power: -25, prereq: [], desc: 'ساخت خودروها و کامیون برداشت.' },
  airfield:  { key: 'airfield', name: 'فرودگاه', arch: 'airfield', cost: 550, time: 46, hp: 6500, radius: 46, vision: 240, power: -30, prereq: ['factory'], desc: 'ساخت جنگنده، بمب‌افکن، پهپاد و بالگرد.' },
  turret:    { key: 'turret', name: 'برج دفاعی', arch: 'turret', cost: 200, time: 24, hp: 5200, radius: 18, vision: 290, power: -10, prereq: [], range: 225, dmg: 24, cd: 0.55, pspeed: 640, canHitAir: false, desc: 'دفاع زمینی خودکار علیه نیروهای زمینی.' },
  sam:       { key: 'sam', name: 'سامانه پدافند', arch: 'sam', cost: 310, time: 30, hp: 4500, radius: 20, vision: 310, power: -15, prereq: ['radar'], tier: 2, range: 315, dmg: 52, cd: 1.6, pspeed: 560, canHitAir: true, airOnly: true, desc: 'دفاع هوایی خودکار علیه هواپیماها و پهپادها.' },
  radar:     { key: 'radar', name: 'رادار', arch: 'radar', cost: 300, time: 34, hp: 4500, radius: 26, vision: 470, power: -20, prereq: [], tier: 2, desc: 'دید وسیع و قفل‌گشایی نیروها و تجهیزات پیشرفته (سطح ۲).' },
  super:     { key: 'super', name: 'سوپرواپن', arch: 'super', cost: 1700, time: 60, hp: 11000, radius: 38, vision: 280, power: -70, prereq: ['radar'], tier: 3, superBld: true, desc: 'ساختمان سلاح فوق‌سنگین (فقط یکی برای هر فرمانده). سطح ۳ را باز می‌کند و توانایی ویژهٔ قدرت شما را فعال می‌کند.' },
};
const SUPERWEAPONS = {
  ir: { name: 'موشک قاره‌پیما شهاب', icon: 'abBallistic', cd: 170, charge: 55, radius: 250, desc: 'یک موشک بالستیک عظیم با کلاهک سنگین روی منطقه فرود می‌آید.' },
  us: { name: 'بمب‌افکن B-2 سنگرشکن', icon: 'abAirstrike', cd: 165, charge: 55, radius: 120, desc: 'بمب‌افکن رادارگریز با بمب‌های سنگرشکن خطی از انفجارهای سنگین ایجاد می‌کند.' },
  il: { name: 'پرتوی لیزری', icon: 'abDome', cd: 160, charge: 50, radius: 90, desc: 'پرتوی انرژی از آسمان سه بار پیاپی منطقه را می‌سوزاند.' },
  cn: { name: 'طوفان هایپرسونیک', icon: 'abSaturation', cd: 165, charge: 55, radius: 150, desc: 'بارانی از موشک‌های هایپرسونیک و پهپادهای انتحاری روی منطقه.' },
  ru: { name: 'سارمات تاکتیکی', icon: 'abSaturation', cd: 180, charge: 60, radius: 290, desc: 'ضربهٔ هسته‌ای تاکتیکی با انفجار عظیم و موج انفجار.' },
};

// ---------- abilities ----------
const ABILITIES = {
  ballistic:  { key: 'ballistic', name: 'موشک بالستیک', icon: 'abBallistic', cd: 70, target: true, radius: 150, desc: '۵ کلاهک سنگین پس از ۲.۵ ثانیه روی منطقه فرود می‌آید. (نیازمند رادار)' },
  recon:      { key: 'recon', name: 'شناسایی پهپادی', icon: 'abRecon', cd: 38, target: true, radius: 340, desc: 'منطقهٔ هدف را ۱۵ ثانیه آشکار می‌کند.' },
  swarm:      { key: 'swarm', name: 'حملهٔ پهپادی', icon: 'abSwarm', cd: 85, target: true, radius: 100, desc: '۴ پهپاد شاهد از پایگاه به سوی هدف اعزام می‌شوند.' },
  airstrike:  { key: 'airstrike', name: 'پشتیبانی هوایی', icon: 'abAirstrike', cd: 70, target: true, radius: 110, desc: 'جنگنده‌ها بمب‌های دقیق روی هدف می‌ریزند.' },
  iron_dome:  { key: 'iron_dome', name: 'گنبد آهنین', icon: 'abDome', cd: 75, target: false, radius: 0, desc: '۱۲ ثانیه موشک‌های دشمن را رهگیری می‌کند.' },
  barrage:    { key: 'barrage', name: 'رگبار توپخانه', icon: 'abBarrage', cd: 62, target: true, radius: 115, desc: '۸ گلولهٔ توپخانه منطقه را می‌کوبد.' },
  mobilize:   { key: 'mobilize', name: 'بسیج عمومی', icon: 'abMobilize', cd: 80, target: false, radius: 0, desc: '۵ سرباز رایگان در پادگان‌ها و مرکز فرماندهی احضار می‌شوند.' },
  saturation: { key: 'saturation', name: 'حملهٔ اشباعی', icon: 'abSaturation', cd: 82, target: true, radius: 190, desc: '۱۰ موشک روی منطقهٔ وسیع فرود می‌آید.' },
  super:      { key: 'super', name: 'سوپرواپن', icon: 'abSuper', cd: 170, target: true, radius: 200, superOnly: true, desc: 'سلاح فوق‌سنگین ویژهٔ قدرت شما (نیازمند ساختمان سوپرواپن).' },
};

// ---------- fixed-wing aircraft sortie parameters ----------
const AIR = {
  fighter: { alt: 34, speed: 190, turn: 1.5, ammo: 6, rearm: 4.5, passLen: 300, gun: true, gunRange: 165, rockets: 2, dmg: 30, splash: 26, kind: 'rocket' },
  bomber:  { alt: 44, speed: 122, turn: 0.7, ammo: 8, rearm: 6.0, passLen: 360, gun: false, bombs: 8, dmg: 95, splash: 92, kind: 'bomb' },
  drone:   { alt: 26, speed: 112, turn: 1.0, ammo: 4, rearm: 4.0, passLen: 240, gun: false, loiter: 7.0, loiterR: 115, dmg: 30, splash: 34, kind: 'missile' },  jetdrone: { alt: 38, speed: 235, turn: 1.5 },  loiter: { alt: 30, speed: 265, turn: 1.9 },
};
const HELI = { ammo: 14, rearm: 4.0 };
function airParams(arch) { return AIR[arch] || null; }

// ---------- icons (inline SVG) ----------
const ICONS = {
  inf1: '<circle cx="12" cy="4.5" r="2"/><path d="M9 21v-6l-2-2 2-4h6l2 4-2 2v6"/><path d="M14 9l5-2M7 12H4"/>',
  inf2: '<circle cx="12" cy="4.5" r="2"/><path d="M9 21v-6l-2-2 2-4h6l2 4-2 2v6"/><path d="M9 9L3 6M14 10l6-3"/>',
  inf3: '<circle cx="12" cy="4.5" r="2"/><path d="M9 21v-6l-2-2 2-4h6l2 4-2 2v6"/><path d="M7 8l-2-3M17 8l2-3M14 10l5 0"/>',
  tank: '<rect x="4" y="11" width="15" height="7" rx="2"/><circle cx="11" cy="14" r="2.4"/><path d="M11 14l9-4"/><path d="M3 18h18"/>',
  apc: '<path d="M3 16l3-5h9l4 3h2v4H3v-2z"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M10 11V8h4"/>',
  arty: '<path d="M4 20h12l2-4H7l-3 4z"/><path d="M9 16V9h5l2 4"/><path d="M14 10l5-6M16 6l3 2"/>',
  aa: '<path d="M4 20h13l2-4H7l-3 4z"/><path d="M9 15l4-7 3 2-4 6"/><path d="M13 8l3-4M16 6l2 1"/><circle cx="18" cy="12" r="2"/>',
  boat: '<path d="M3 16l3-3h12l3 3-2 4H5l-2-4z"/><path d="M8 13V8h5l2 3"/><path d="M15 10l4-3"/>',
  ew: '<path d="M4 19h14l2-4H7l-3 4z"/><path d="M10 14V8M14 14V8"/><path d="M8 6a6 6 0 0 1 8 0M6 4a9 9 0 0 1 12 0"/><circle cx="12" cy="15" r="1.2"/>',
  fighter: '<path d="M12 2l2 7 8 4v2l-8-1-1 6 3 2v1l-4-1-4 1v-1l3-2-1-6-8 1v-2l8-4 2-7z"/>',
  bomber: '<path d="M12 3l1.5 6 8.5 5v2l-8.5-1-.5 5 2.5 2v1l-3.5-1-3.5 1v-1l2.5-2-.5-5L2 16v-2l8.5-5L12 3z"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/>',
  drone: '<path d="M12 6l2 6 8 1v2l-8-1 1 5 2 1v1l-5-1-5 1v-1l2-1 1-5-8 1v-2l8-1 2-6z"/><circle cx="12" cy="11" r="1.4"/>',
  jetdrone: '<path d="M12 3l3 9 6 3v2l-6-1-1 5H10l-1-5-6 1v-2l6-3 3-9z"/>',
  loiter: '<path d="M12 3l3 9 6 3v2l-6-1-1 5H10l-1-5-6 1v-2l6-3 3-9z"/><path d="M4 4l3 3M20 4l-3 3"/>',
  repair: '<path d="M14.5 6.5a4.5 4.5 0 0 1 5.6-5l-2.1 2.1 2 2 2.1-2.1a4.5 4.5 0 0 1-5.6 5L10 15l-3 3H4v-3l3-3 6.5-5.5z"/>',
  heli: '<ellipse cx="10" cy="14" rx="6" ry="3"/><path d="M16 14h5M18 11v3"/><path d="M4 11h14M11 11v-2"/><path d="M7 17l-2 3M13 17l2 3M3 20h6M11 20h6"/>',
  harvester: '<path d="M3 17h16v-5l-4-4H8L4 12v5z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 8V4h6v4"/>',
  cc: '<path d="M4 20h16M6 20V9l6-4 6 4v11"/><path d="M10 20v-5h4v5"/><path d="M12 5V2M9 2h6"/>',
  power: '<path d="M13 2 5 13h6l-1 9 8-11h-6l1-9z"/>',
  refinery: '<path d="M3 20h18M5 20V9h5v11M12 20V6h6v14"/><path d="M14 9h2M14 12h2M7 12h1M7 15h1"/><path d="M9 9l1-3h4"/>',
  bank: '<path d="M3 9l9-5 9 5H3z"/><path d="M5 9v8M9.5 9v8M14.5 9v8M19 9v8M3 20h18"/><path d="M12 11v4M10.5 12.5h3"/>',
  barracks: '<path d="M3 20V11l9-5 9 5v9"/><path d="M8 20v-6h8v6"/><path d="M12 6V2M9 2h6"/>',
  factory: '<path d="M3 20V10l5 3V10l5 3V10l5 3v7H3z"/><path d="M17 10V5h3v5"/><path d="M7 17h3M12 17h3"/>',
  airfield: '<path d="M2 20h20"/><path d="M6 17l8-10 3 2-5 8H6z"/><path d="M14 7l2-3 2 1-1 3"/><path d="M4 14h5"/>',
  turret: '<circle cx="12" cy="13" r="5"/><path d="M12 8V3M9 3h6M5 20h14"/>',
  sam: '<path d="M4 20h16"/><path d="M8 20l4-9 4 3-3 6H8z"/><path d="M12 11l4-7 3 2-4 7"/><path d="M15 5l3 1"/>',
  radar: '<path d="M4 20h16M12 20V11"/><path d="M5 9a8 8 0 0 1 14 0"/><path d="M8 10a4.5 4.5 0 0 1 8 0"/><circle cx="12" cy="10" r="1.4"/>',
  abBallistic: '<path d="M12 2c3 4 4 8 4 12l-4 8-4-8c0-4 1-8 4-12z"/><path d="M8 14h8M9 10h6"/><path d="M5 21l2-3M19 21l-2-3"/>',
  abRecon: '<circle cx="12" cy="12" r="3"/><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M12 2v3M12 19v3"/>',
  abSwarm: '<path d="M4 9l4 2 2-5 2 5 4-2-2 5 3 3-5 0-2 5-2-5-5 0 3-3-2-5z"/>',
  abAirstrike: '<path d="M3 12h18M14 6l7 6-7 6"/><path d="M7 16v4M11 16v4M15 16v4"/>',
  abDome: '<path d="M3 18a9 9 0 0 1 18 0"/><path d="M2 18h20M7 18V9M12 18V6M17 18V9"/><path d="M6 8l12 7M18 8L6 15"/>',
  abBarrage: '<path d="M4 20h16"/><path d="M7 20l3-8 4 1-2 7H7z"/><path d="M11 13l3-7 3 1-3 7"/><path d="M15 7l3-2"/>',
  abMobilize: '<circle cx="8" cy="6" r="2"/><circle cx="16" cy="6" r="2"/><circle cx="12" cy="14" r="2"/><path d="M5 21v-5l3-3M19 21v-5l-3-3M9 21v-3l3-2 3 2v3"/>',
  abSaturation: '<path d="M4 4l4 6M9 3l3 6M14 3l2 6M19 5l-1 5"/><path d="M5 13l-2 7M10 13l-1 7M15 13l1 7M20 13l2 7"/>',
  transfer: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  money: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.2h3.8a2 2 0 0 1 0 4h-2.6a2 2 0 0 0 0 4h3.8"/>',
  fuel: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.6"/>',
  tBuild: '<path d="M3 20V9l6 3.5V9l6 3.5V6h6v14H3z"/><path d="M7 17h2M12 17h2M17 17h1"/>',
  tInf: '<circle cx="12" cy="5" r="2.3"/><path d="M8 21v-6l-2-2 2-4h8l2 4-2 2v6"/><path d="M14 10l5-2"/>',
  tVeh: '<rect x="3" y="11" width="15" height="7" rx="2"/><circle cx="11" cy="14" r="2.2"/><path d="M11 14l9-4M3 18h18"/>',
  tAir: '<path d="M12 2l2 7 8 4v2l-8-1-1 6 3 2v1l-4-1-4 1v-1l3-2-1-6-8 1v-2l8-4 2-7z"/>',
  warn: '<path d="M12 3l9.5 17h-19L12 3z"/><path d="M12 9v5M12 17v.2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  plane: '<path d="M2 12l20-8-6 18-4-7-4 3v-5z"/>',
  abSuper: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M19.8 4.2l-2.1 2.1M6.3 17.7l-2.1 2.1"/>',
  level: '<path d="M12 2l2.7 6.4L21 9l-4.8 4.4L17.6 20 12 16.6 6.4 20l1.4-6.6L3 9l6.3-.6L12 2z"/>',
  sell: '<path d="M4 7h16v12H4z"/><path d="M9 7V4h6v3M9 12h6"/>',
};
function svgIcon(name, cls) {
  return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
}

// ---------- accurate national flags (vector SVG, viewBox 0 0 60 40) ----------
function _starsRow(n, x0, x1, y, r, fill) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1);
    out += '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + r + '" fill="' + fill + '"/>';
  }
  return out;
}
function emblemSVG(fid) {
  switch (fid) {
    case 'ir': {
      // Iran: green / white / red tricolour, red national emblem in the centre, takbir pattern along the band borders
      let tak = '';
      for (let i = 0; i < 22; i++) {
        const x = 1.6 + i * 2.62;
        tak += '<rect x="' + x.toFixed(1) + '" y="12.55" width="1.25" height="1.0" fill="#fff" opacity=".92"/>';
        tak += '<rect x="' + x.toFixed(1) + '" y="26.45" width="1.25" height="1.0" fill="#fff" opacity=".92"/>';
      }
      return '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
        '<rect width="60" height="13.34" fill="#239f40"/><rect y="13.34" width="60" height="13.33" fill="#f7f7f2"/><rect y="26.67" width="60" height="13.33" fill="#da0000"/>' +
        tak +
        '<g transform="translate(30 20)" fill="#da0000" stroke="#da0000">' +
        '<path d="M0-5.9l1.15 1.9-1.15 1.25-1.15-1.25z" stroke="none"/>' +
        '<path d="M0-2.9c-2.6.1-4.3 1.7-4.3 3.5 0 1.9 1.5 3.2 3.4 3.9l-.9-1.7c-.8-.5-1.2-1.2-1.2-2.1 0-1.2.9-2.2 3-2.6z" stroke="none"/>' +
        '<path d="M0-2.9c2.6.1 4.3 1.7 4.3 3.5 0 1.9-1.5 3.2-3.4 3.9l.9-1.7c.8-.5 1.2-1.2 1.2-2.1 0-1.2-.9-2.2-3-2.6z" stroke="none"/>' +
        '<rect x="-0.55" y="-4.6" width="1.1" height="9.6" stroke="none"/>' +
        '<path d="M-3.9-5.2c-.8-.9-1.2-1.9-1.0-3 .9.8 1.5 1.7 1.8 2.8M3.9-5.2c.8-.9 1.2-1.9 1.0-3-.9.8-1.5 1.7-1.8 2.8" stroke="none"/>' +
        '<path d="M-4.2 3.6c1.4 1.2 2.8 1.7 4.2 1.7s2.8-.5 4.2-1.7c-1.1 2.2-2.5 3.4-4.2 3.4s-3.1-1.2-4.2-3.4z" stroke="none"/>' +
        '</g></svg>';
    }
    case 'us': {
      // USA: 13 stripes, blue canton over 7 stripes, 50 stars (9 rows: 6/5 alternating)
      let stripes = '';
      for (let i = 0; i < 13; i++) {
        if (i % 2 === 0) stripes += '<rect y="' + (i * 40 / 13).toFixed(2) + '" width="60" height="' + (40 / 13 + 0.05).toFixed(2) + '" fill="#b22234"/>';
      }
      const cantonH = 40 * 7 / 13;
      let stars = '';
      for (let r = 0; r < 9; r++) {
        const n = r % 2 === 0 ? 6 : 5;
        const y = 1.7 + r * (cantonH - 3.4) / 8;
        for (let c = 0; c < n; c++) {
          const x = n === 6 ? 2.6 + c * 4.2 : 4.7 + c * 4.2;
          stars += '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="1.05" fill="#fff"/>';
        }
      }
      return '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
        '<rect width="60" height="40" fill="#fff"/>' + stripes +
        '<rect width="25.8" height="' + cantonH.toFixed(2) + '" fill="#3c3b6e"/>' + stars + '</svg>';
    }
    case 'il':
      // Israel: white field, two blue stripes, blue Star of David
      return '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
        '<rect width="60" height="40" fill="#ffffff"/>' +
        '<rect y="4.4" width="60" height="4.6" fill="#0038b8"/><rect y="31" width="60" height="4.6" fill="#0038b8"/>' +
        '<g fill="none" stroke="#0038b8" stroke-width="2.3" stroke-linejoin="miter">' +
        '<path d="M30 10.2L20.2 27.1h19.6z"/><path d="M30 27.9L39.8 11H20.2z"/></g></svg>';
    case 'cn': {
      // China: red field, one large yellow star + four small stars arcing to its right
      function star(cx, cy, R, rot) {
        let d = '';
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 === 0 ? R : R * 0.382;
          const a = -Math.PI / 2 + rot + i * Math.PI / 5;
          d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(2) + ' ' + (cy + Math.sin(a) * rr).toFixed(2);
        }
        return d + 'Z';
      }
      let small = '';
      const pts = [[22.5, 7.2, 0.55], [26.2, 11.6, 1.15], [26.2, 17.2, 1.7], [22.5, 21.6, 2.2]];
      for (const [x, y, rot] of pts) small += '<path d="' + star(x, y, 2.4, rot) + '" fill="#ffde00"/>';
      return '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
        '<rect width="60" height="40" fill="#de2910"/>' +
        '<path d="' + star(11.5, 11.5, 6.0, 0) + '" fill="#ffde00"/>' + small + '</svg>';
    }
    case 'ru':
      // Russia: white / blue / red horizontal tricolour
      return '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
        '<rect width="60" height="13.34" fill="#ffffff"/><rect y="13.34" width="60" height="13.33" fill="#0039a6"/><rect y="26.67" width="60" height="13.33" fill="#d52b1e"/></svg>';
  }
  return '';
}

// Canvas painter for the same flags (used for 3D cloth flags, minimap markers, HUD)
function paintFlagCanvas(ctx, fid, w, h) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const R = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
  if (fid === 'ir') {
    R(0, 0, w, h / 3, '#239f40'); R(0, h / 3, w, h / 3, '#f7f7f2'); R(0, 2 * h / 3, w, h / 3, '#da0000');
    // takbir band
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    const n = 18, bw = w / n * 0.45;
    for (let i = 0; i < n; i++) { ctx.fillRect(i * w / n + bw * 0.4, h / 3 - h * 0.035, bw, h * 0.035); ctx.fillRect(i * w / n + bw * 0.4, 2 * h / 3, bw, h * 0.035); }
    // emblem
    ctx.fillStyle = '#da0000';
    const cx = w / 2, cy = h / 2, u = h / 40;
    ctx.beginPath(); ctx.moveTo(cx, cy - 5.9 * u); ctx.lineTo(cx + 1.3 * u, cy - 3.8 * u); ctx.lineTo(cx, cy - 2.4 * u); ctx.lineTo(cx - 1.3 * u, cy - 3.8 * u); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 0.55 * u, cy - 4.6 * u, 1.1 * u, 9.6 * u);
    ctx.beginPath(); ctx.ellipse(cx, cy + 1.0 * u, 4.2 * u, 3.8 * u, 0, 0, Math.PI * 2); ctx.strokeStyle = '#da0000'; ctx.lineWidth = 0.95 * u; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 4.2 * u, cy + 4.4 * u); ctx.quadraticCurveTo(cx, cy + 7.6 * u, cx + 4.2 * u, cy + 4.4 * u); ctx.lineWidth = 1.0 * u; ctx.stroke();
  } else if (fid === 'us') {
    R(0, 0, w, h, '#ffffff');
    ctx.fillStyle = '#b22234';
    for (let i = 0; i < 13; i += 2) ctx.fillRect(0, i * h / 13, w, h / 13 + 0.5);
    const cw = w * 0.43, ch = h * 7 / 13;
    R(0, 0, cw, ch, '#3c3b6e');
    ctx.fillStyle = '#fff';
    for (let r = 0; r < 9; r++) {
      const n = r % 2 === 0 ? 6 : 5;
      for (let c = 0; c < n; c++) {
        const x = (n === 6 ? 0.10 + c * 0.16 : 0.18 + c * 0.16) * cw, y = (0.085 + r * 0.105) * ch;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, h * 0.026), 0, TAU); ctx.fill();
      }
    }
  } else if (fid === 'il') {
    R(0, 0, w, h, '#ffffff');
    R(0, h * 0.11, w, h * 0.115, '#0038b8'); R(0, h * 0.775, w, h * 0.115, '#0038b8');
    const cx = w / 2, cy = h / 2, r = h * 0.27;
    ctx.strokeStyle = '#0038b8'; ctx.lineWidth = Math.max(1, h * 0.06); ctx.lineJoin = 'miter';
    for (const off of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + off + i * TAU / 3; const x = cx + Math.cos(a) * r * 1.155, y = cy + Math.sin(a) * r * 1.155; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath(); ctx.stroke();
    }
  } else if (fid === 'cn') {
    R(0, 0, w, h, '#de2910');
    function star(cx, cy, rr, rot) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const q = i % 2 === 0 ? rr : rr * 0.382; const a = -Math.PI / 2 + rot + i * Math.PI / 5; const x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath(); ctx.fillStyle = '#ffde00'; ctx.fill();
    }
    const u = w / 60;
    star(11.5 * u, 11.5 * h / 40, 6.0 * h / 40, 0);
    const pts = [[22.5, 7.2, 0.55], [26.2, 11.6, 1.15], [26.2, 17.2, 1.7], [22.5, 21.6, 2.2]];
    for (const [x, y, rot] of pts) star(x * u, y * h / 40, 2.4 * h / 40, rot);
  } else {
    R(0, 0, w, h / 3, '#ffffff'); R(0, h / 3, w, h / 3, '#0039a6'); R(0, 2 * h / 3, w, h / 3, '#d52b1e');
  }
  ctx.restore();
}

// ---------- maps (10) ----------
// coordinates in world units (2400x1800). bases: up to 10 start positions.
const MAPS = [
  {
    id: 'gulf', name: 'خلیج فارس', theme: 'coast', seed: 101, maxPlayers: 4,
    desc: 'سواحل شمالی خلیج فارس با جزایر نفت‌خیز. چهار پایگاه در جنوب، آب‌های وسیع در شمال و چاه‌های نفت روی جزایر؛ قایق‌های تندرو و پدافند ساحلی حرف اول را می‌زنند.',
    bases: [[340, 1500], [2060, 1500], [340, 900], [2060, 900]],
    water: [{ x: 1200, y: 40, rx: 1500, rz: 500 }, { x: 100, y: 700, rx: 260, rz: 420 }],
    land: [{ x: 620, y: 330, rx: 190, rz: 130 }, { x: 1700, y: 300, rx: 220, rz: 140 }],
    rocks: [{ x: 1200, y: 1200, r: 70, n: 5 }, { x: 860, y: 760, r: 50, n: 3 }, { x: 1560, y: 780, r: 50, n: 3 }],
    roads: [[340, 1500, 1200, 1080], [2060, 1500, 1200, 1080], [340, 900, 900, 760], [2060, 900, 1500, 760]],
    ore: [[1200, 1120, 70], [960, 1320, 60], [1440, 1320, 60], [1200, 680, 55]],
    oil: [[620, 330], [1700, 300], [1200, 560], [400, 640], [2000, 640]],
    trees: 0.25, hills: 2.2,
    forests: [[520, 1260, 120, 24], [1880, 1260, 120, 24], [1200, 1300, 100, 18]],
    pieces: [['dock', 700, 610, 0], ['crane', 770, 625, 0], ['container', 620, 645, 0], ['container', 642, 656, 0.2], ['silo', 850, 640, 0], ['container', 892, 652, 0], ['house', 560, 668, 0]],
  },
  {
    id: 'oilwar', name: 'جنگ بر سر نفت', theme: 'oil', seed: 202, maxPlayers: 4,
    desc: 'دشت‌های نفت‌خیز با میدان مرکزی پر از چاه نفت. چهار پایگاه در چهار گوشه و رقابت شدید بر سر سوخت؛ ذخایر طلایی اندک اما چاه‌های نفت بی‌پایان.',
    bases: [[350, 350], [2050, 350], [350, 1450], [2050, 1450]],
    water: [{ x: 1200, y: 900, rx: 130, rz: 90 }],
    rocks: [{ x: 1200, y: 420, r: 70, n: 5 }, { x: 1200, y: 1380, r: 70, n: 5 }, { x: 700, y: 900, r: 55, n: 4 }, { x: 1700, y: 900, r: 55, n: 4 }],
    roads: [[350, 350, 2050, 1450], [2050, 350, 350, 1450]],
    ore: [[1200, 760, 60], [1200, 1040, 60], [820, 520, 55], [1580, 1280, 55], [1580, 520, 55], [820, 1280, 55]],
    oil: [[1040, 850], [1360, 850], [1040, 950], [1360, 950], [1200, 900], [640, 260], [1760, 260], [640, 1540], [1760, 1540], [1200, 180], [1200, 1620]],
    trees: 0.05, hills: 1.6,
    forests: [[520, 900, 110, 22], [1880, 900, 110, 22], [780, 250, 90, 16], [1620, 1550, 90, 16]],
    pieces: [['tankbig', 1060, 760, 0], ['tankbig', 1340, 1040, 0], ['silo', 1340, 760, 0], ['silo', 1060, 1040, 0], ['tower', 1200, 640, 0], ['container', 1200, 1160, 0], ['house', 1000, 620, 0], ['house', 1400, 1180, 0], ['crane', 1440, 700, 0], ['container', 980, 1180, 0]],
  },
  {
    id: 'desert', name: 'کویر سوزان', theme: 'desert', seed: 303, maxPlayers: 2,
    desc: 'دو پایگاه در دو سوی کویری بی‌کران. تپه‌های شنی حرکت را کند می‌کنند و ذخایر غنی مرکز، میدان اصلی نبرد است. نبردی کلاسیک و بی‌رحم.',
    bases: [[350, 1450], [2050, 350]],
    water: [],
    rocks: [{ x: 1200, y: 900, r: 110, n: 9 }, { x: 700, y: 700, r: 60, n: 4 }, { x: 1700, y: 1100, r: 60, n: 4 }],
    roads: [[350, 1450, 1200, 900], [2050, 350, 1200, 900]],
    ore: [[1000, 1050, 80], [1400, 750, 80], [1200, 900, 90], [520, 900, 55], [1880, 900, 55], [1200, 1450, 60], [1200, 350, 60]],
    oil: [[680, 1500], [1720, 300], [1200, 1180], [1200, 620]],
    trees: 0.02, hills: 4.5,
    forests: [[450, 600, 90, 12]],
    pieces: [['hangar', 1640, 1360, 0], ['hangar', 1710, 1360, 0], ['tower', 1585, 1405, 0], ['container', 1745, 1410, 0], ['crate', 1765, 1420, 0], ['wall', 1620, 1305, 0], ['tankbig', 1700, 1460, 0]],
  },
  {
    id: 'zagros', name: 'ارتفاعات زاگرس', theme: 'mountain', seed: 404, maxPlayers: 4,
    desc: 'کوه‌های سربه‌فلک زاگرس و گردنه‌های باریک. چهار پایگاه در دامنه‌ها و دو گذرگاه اصلی که هر حمله‌ای را به نبردی خونین تبدیل می‌کند.',
    bases: [[330, 350], [2070, 350], [330, 1450], [2070, 1450]],
    water: [],
    rocks: [
      { x: 1200, y: 300, r: 150, n: 12 }, { x: 1200, y: 1500, r: 150, n: 12 },
      { x: 900, y: 900, r: 110, n: 9 }, { x: 1500, y: 900, r: 110, n: 9 },
      { x: 1200, y: 60, r: 120, n: 8 }, { x: 1200, y: 1740, r: 120, n: 8 },
    ],
    roads: [[330, 350, 1200, 700], [2070, 350, 1200, 700], [330, 1450, 1200, 1100], [2070, 1450, 1200, 1100], [1200, 700, 1200, 1100]],
    ore: [[1200, 760, 70], [1200, 1040, 70], [760, 560, 60], [1640, 560, 60], [760, 1240, 60], [1640, 1240, 60]],
    oil: [[600, 180], [1800, 180], [600, 1620], [1800, 1620], [1200, 900]],
    trees: 0.12, hills: 3.2,
    forests: [[560, 620, 120, 26], [1840, 620, 120, 26], [560, 1180, 120, 26], [1840, 1180, 120, 26]],
    pieces: [['bunker', 1150, 610, 0], ['bunker', 1250, 1190, 0], ['bunker', 990, 900, 0], ['bunker', 1410, 900, 0], ['tower', 1200, 900, 0]],
  },
  {
    id: 'city', name: 'شهر ویران', theme: 'urban', seed: 505, maxPlayers: 4,
    desc: 'شهری متروکه با خیابان‌ها، ساختمان‌های فروریخته و میدان‌های مرکزی. چهار پایگاه در حومه و نبرد خیابانی در مرکز؛ پیاده‌نظام در کوچه‌ها شکار می‌کند.',
    bases: [[340, 340], [2060, 340], [340, 1460], [2060, 1460]],
    water: [{ x: 1200, y: 1700, rx: 420, rz: 130 }],
    urban: [{ x: 780, y: 520, w: 840, h: 760 }],
    roads: [[340, 340, 780, 520], [2060, 340, 1620, 520], [340, 1460, 780, 1280], [2060, 1460, 1620, 1280], [780, 900, 1620, 900], [1200, 520, 1200, 1280]],
    rocks: [{ x: 560, y: 900, r: 45, n: 3 }, { x: 1840, y: 900, r: 45, n: 3 }],
    ore: [[1200, 900, 80], [720, 720, 60], [1680, 720, 60], [720, 1100, 60], [1680, 1100, 60], [1200, 420, 55]],
    oil: [[600, 200], [1800, 200], [600, 1600], [1800, 1600], [1200, 1600]],
    trees: 0.06, hills: 1.2,
    forests: [[430, 180, 80, 14], [1970, 1620, 80, 14], [1970, 180, 80, 14], [430, 1620, 80, 14]],
    pieces: [['ruin', 690, 470, 0], ['ruin', 1730, 1340, 0], ['house', 630, 520, 0], ['house', 1770, 1280, 0], ['ruin', 1200, 470, 0], ['ruin', 1200, 1340, 0], ['container', 670, 900, 0], ['crate', 1730, 900, 0], ['ruin', 760, 1280, 0], ['house', 1650, 540, 0]],
  },
  {
    id: 'siberia', name: 'یخبندان سیبری', theme: 'snow', seed: 606, maxPlayers: 4,
    desc: 'دشت‌های برفی و دریاچه‌های یخ‌زده. چهار پایگاه در حاشیه و ذخایر مرکزی؛ سرما هیچ‌کس را متوقف نمی‌کند، فقط سوخت را کمیاب‌تر می‌کند.',
    bases: [[330, 330], [2070, 330], [330, 1470], [2070, 1470]],
    water: [{ x: 1200, y: 900, rx: 190, rz: 140 }, { x: 600, y: 900, rx: 120, rz: 90 }, { x: 1800, y: 900, rx: 120, rz: 90 }],
    rocks: [{ x: 1200, y: 420, r: 80, n: 6 }, { x: 1200, y: 1380, r: 80, n: 6 }],
    roads: [[330, 330, 1050, 800], [2070, 330, 1350, 800], [330, 1470, 1050, 1000], [2070, 1470, 1350, 1000]],
    ore: [[1050, 900, 70], [1350, 900, 70], [1200, 700, 60], [1200, 1100, 60], [760, 560, 55], [1640, 1240, 55]],
    oil: [[520, 170], [1880, 170], [520, 1630], [1880, 1630], [1200, 220], [1200, 1580]],
    trees: 0.18, hills: 2.0,
    forests: [[560, 500, 140, 34], [1840, 500, 140, 34], [560, 1300, 140, 34], [1840, 1300, 140, 34], [1200, 160, 100, 18], [1200, 1640, 100, 18]],
    pieces: [['bunker', 1000, 900, 0], ['bunker', 1400, 900, 0], ['house', 990, 750, 0], ['tower', 1410, 1050, 0]],
  },
  {
    id: 'archipelago', name: 'مجمع‌الجزایر', theme: 'island', seed: 707, maxPlayers: 4,
    desc: 'چهار جزیرهٔ سرسبز که با پل‌های خاکی به هم وصل شده‌اند. آب‌های کم‌عمق اطراف را گرفته و جزایر کوچک نفت‌خیز در میان آن‌ها پراکنده‌اند.',
    bases: [[360, 360], [2040, 360], [360, 1440], [2040, 1440]],
    water: [{ x: 1200, y: 900, rx: 1700, rz: 1200 }],
    land: [
      { x: 360, y: 360, rx: 360, rz: 300 }, { x: 2040, y: 360, rx: 360, rz: 300 },
      { x: 360, y: 1440, rx: 360, rz: 300 }, { x: 2040, y: 1440, rx: 360, rz: 300 },
      { x: 1200, y: 900, rx: 270, rz: 220 }, { x: 1200, y: 300, rx: 140, rz: 110 }, { x: 1200, y: 1500, rx: 140, rz: 110 },
    ],
    bridges: [[720, 540, 1000, 760, 95], [1680, 540, 1400, 760, 95], [720, 1260, 1000, 1040, 95], [1680, 1260, 1400, 1040, 95], [1200, 420, 1200, 680, 95], [1200, 1120, 1200, 1380, 95]],
    rocks: [{ x: 1200, y: 900, r: 45, n: 3 }],
    roads: [[360, 360, 1200, 900], [2040, 360, 1200, 900], [360, 1440, 1200, 900], [2040, 1440, 1200, 900]],
    ore: [[1200, 900, 80], [1200, 300, 55], [1200, 1500, 55], [760, 760, 50], [1640, 1040, 50]],
    oil: [[1200, 300], [1200, 1500], [360, 360], [2040, 360], [360, 1440], [2040, 1440]],
    trees: 0.3, hills: 1.8,
    forests: [[360, 360, 140, 26], [2040, 360, 140, 26], [360, 1440, 140, 26], [2040, 1440, 140, 26], [1200, 900, 150, 24], [1200, 300, 80, 12], [1200, 1500, 80, 12]],
    pieces: [['house', 1110, 850, 0], ['house', 1300, 950, 0], ['container', 1200, 800, 0], ['crate', 1250, 1000, 0]],
  },
  {
    id: 'hormuz', name: 'تنگه هرمز', theme: 'strait', seed: 808, maxPlayers: 6,
    desc: 'آبراهی باریک که دو خشکی بزرگ را از هم جدا می‌کند. شش پایگاه در دو ساحل و سه گذرگاه حیاتی؛ کنترل تنگه یعنی کنترل نفت و پیروزی.',
    bases: [[300, 320], [1200, 250], [2100, 320], [300, 1480], [1200, 1550], [2100, 1480]],
    water: [{ x: 1200, y: 900, rx: 1700, rz: 330 }],
    land: [{ x: 600, y: 900, rx: 130, rz: 360 }, { x: 1800, y: 900, rx: 130, rz: 360 }],
    rocks: [{ x: 1200, y: 520, r: 55, n: 4 }, { x: 1200, y: 1280, r: 55, n: 4 }],
    roads: [[300, 320, 1200, 250], [1200, 250, 2100, 320], [300, 1480, 1200, 1550], [1200, 1550, 2100, 1480], [600, 320, 600, 1480], [1800, 320, 1800, 1480]],
    ore: [[600, 900, 70], [1800, 900, 70], [1200, 430, 60], [1200, 1370, 60], [900, 600, 50], [1500, 1200, 50]],
    oil: [[600, 900], [1800, 900], [1200, 900], [420, 220], [1980, 1580], [1980, 220]],
    trees: 0.1, hills: 2.2,
    forests: [[700, 200, 100, 16], [1700, 1600, 100, 16], [600, 900, 70, 12], [1800, 900, 70, 12]],
    pieces: [['dock', 600, 1010, 0], ['crane', 665, 900, 0], ['container', 535, 850, 0], ['container', 558, 840, 0], ['silo', 625, 770, 0], ['dock', 1800, 790, 0], ['crane', 1735, 900, 0], ['silo', 1775, 1015, 0], ['container', 1865, 935, 0]],
  },
  {
    id: 'redplains', name: 'دشت‌های سرخ', theme: 'red', seed: 909, maxPlayers: 4,
    desc: 'دشتی متقارن با صخره‌های سرخ. چهار پایگاه در چهار گوشه و منابع کاملاً متعادل؛ هرچه در یک سو هست، در سوی دیگر هم هست. نبرد مهارت‌ها.',
    bases: [[350, 350], [2050, 350], [350, 1450], [2050, 1450]],
    water: [],
    rocks: [{ x: 1200, y: 900, r: 120, n: 10 }, { x: 1200, y: 240, r: 60, n: 4 }, { x: 1200, y: 1560, r: 60, n: 4 }, { x: 420, y: 900, r: 60, n: 4 }, { x: 1980, y: 900, r: 60, n: 4 }],
    roads: [[350, 350, 1200, 900], [2050, 350, 1200, 900], [350, 1450, 1200, 900], [2050, 1450, 1200, 900]],
    ore: [[800, 620, 65], [1600, 620, 65], [800, 1180, 65], [1600, 1180, 65], [1200, 560, 55], [1200, 1240, 55]],
    oil: [[250, 900], [2150, 900], [1200, 160], [1200, 1640], [560, 560], [1840, 1240]],
    trees: 0.08, hills: 2.6,
    forests: [[520, 520, 100, 20], [1880, 1280, 100, 20], [1880, 520, 100, 20], [520, 1280, 100, 20]],
    pieces: [['ruin', 640, 760, 0], ['ruin', 1760, 1040, 0], ['wall', 600, 700, 0], ['wall', 1800, 1100, 0], ['bunker', 1000, 760, 0], ['bunker', 1400, 1040, 0]],
  },
  {
    id: 'grandarena', name: 'میدان بزرگ', theme: 'grass', seed: 1010, maxPlayers: 10,
    desc: 'میدان وسیع نبرد برای تا ۱۰ فرمانده. ده پایگاه گرداگرد نقشه، ذخایر و چاه‌های نفت مرکزی و دریاچه‌های کوچک. هر تیمی که هماهنگ‌تر باشد، می‌برد.',
    bases: [[1200, 210], [1750, 300], [2100, 620], [2100, 1180], [1750, 1500], [1200, 1590], [650, 1500], [300, 1180], [300, 620], [650, 300]],
    water: [{ x: 1200, y: 900, rx: 150, rz: 110 }, { x: 760, y: 640, rx: 80, rz: 60 }, { x: 1640, y: 1160, rx: 80, rz: 60 }],
    rocks: [{ x: 1200, y: 520, r: 60, n: 4 }, { x: 1200, y: 1280, r: 60, n: 4 }, { x: 780, y: 1160, r: 55, n: 4 }, { x: 1620, y: 640, r: 55, n: 4 }],
    roads: [[1200, 210, 1200, 1590], [650, 300, 1750, 1500], [1750, 300, 650, 1500]],
    ore: [[1000, 900, 70], [1400, 900, 70], [1200, 760, 55], [1200, 1040, 55], [900, 1160, 55], [1500, 640, 55], [900, 640, 55], [1500, 1160, 55]],
    oil: [[1200, 900], [860, 860], [1540, 940], [600, 900], [1800, 900], [1200, 420], [1200, 1380], [420, 900], [1980, 900]],
    trees: 0.22, hills: 2.0,
    forests: [[900, 300, 90, 16], [1500, 1500, 90, 16], [420, 420, 90, 16], [1980, 1380, 90, 16], [1980, 420, 90, 16], [420, 1380, 90, 16]],
    pieces: [['tower', 1070, 790, 0], ['silo', 1330, 1010, 0], ['container', 1090, 1010, 0], ['container', 1310, 790, 0], ['house', 1200, 1030, 0], ['crate', 1060, 970, 0]],
  },
];

// theme palettes for terrain / 3D
const THEMES = {
  coast:    { ground: [0.78, 0.70, 0.50], ground2: [0.62, 0.60, 0.36], road: [0.42, 0.40, 0.36], rock: [0.55, 0.50, 0.44], urban: [0.50, 0.48, 0.45], water: 0x1f6fa8, sky: 0x8fc3e8, fog: 0x9cc6e0, tree: 0x4c8a3a, tree2: 0xb08a3a },
  oil:      { ground: [0.55, 0.45, 0.32], ground2: [0.42, 0.34, 0.24], road: [0.30, 0.28, 0.26], rock: [0.42, 0.36, 0.30], urban: [0.40, 0.38, 0.35], water: 0x2a4a55, sky: 0xa88a66, fog: 0xb99b76, tree: 0x5a6a3a, tree2: 0x7a6a3a },
  desert:   { ground: [0.84, 0.70, 0.44], ground2: [0.72, 0.55, 0.32], road: [0.55, 0.47, 0.36], rock: [0.62, 0.48, 0.34], urban: [0.60, 0.52, 0.42], water: 0x2a7a9a, sky: 0xe8c890, fog: 0xe0c08a, tree: 0x7a8a4a, tree2: 0x9a8a4a },
  mountain: { ground: [0.46, 0.54, 0.34], ground2: [0.38, 0.44, 0.30], road: [0.44, 0.42, 0.38], rock: [0.50, 0.48, 0.46], urban: [0.48, 0.46, 0.42], water: 0x2a6a8a, sky: 0x9ab8d0, fog: 0xa8c0d4, tree: 0x2f6a3a, tree2: 0x4a7a3a },
  urban:    { ground: [0.44, 0.45, 0.42], ground2: [0.36, 0.37, 0.36], road: [0.24, 0.25, 0.27], rock: [0.46, 0.45, 0.44], urban: [0.52, 0.51, 0.49], water: 0x2a5878, sky: 0x8a9ab0, fog: 0x98a6b8, tree: 0x3f6a3a, tree2: 0x5a6a3a },
  snow:     { ground: [0.86, 0.90, 0.94], ground2: [0.72, 0.79, 0.86], road: [0.52, 0.56, 0.62], rock: [0.50, 0.54, 0.60], urban: [0.64, 0.68, 0.74], water: 0x4a86b0, sky: 0xc8dcec, fog: 0xd0e0ee, tree: 0x2f5a4a, tree2: 0x3a6a5a },
  island:   { ground: [0.42, 0.60, 0.34], ground2: [0.56, 0.62, 0.34], road: [0.50, 0.46, 0.38], rock: [0.50, 0.50, 0.44], urban: [0.48, 0.48, 0.44], water: 0x1a78a8, sky: 0x88c8e8, fog: 0x98cce4, tree: 0x2f7a3a, tree2: 0x5a9a3a },
  strait:   { ground: [0.66, 0.60, 0.42], ground2: [0.50, 0.48, 0.34], road: [0.42, 0.40, 0.36], rock: [0.54, 0.48, 0.40], urban: [0.48, 0.46, 0.42], water: 0x1c6a98, sky: 0x90bcd8, fog: 0x9cc0d8, tree: 0x4a7a3a, tree2: 0x8a7a3a },
  red:      { ground: [0.62, 0.36, 0.26], ground2: [0.50, 0.28, 0.20], road: [0.40, 0.28, 0.24], rock: [0.52, 0.30, 0.22], urban: [0.48, 0.34, 0.28], water: 0x2a6a8a, sky: 0xd09a78, fog: 0xd8a888, tree: 0x6a5a2a, tree2: 0x8a6a2a },
  grass:    { ground: [0.42, 0.58, 0.32], ground2: [0.34, 0.48, 0.28], road: [0.44, 0.42, 0.36], rock: [0.50, 0.48, 0.42], urban: [0.46, 0.46, 0.42], water: 0x1e6ea0, sky: 0x8cc0e0, fog: 0x9cc6e0, tree: 0x2f6a32, tree2: 0x4a7a32 },
};
