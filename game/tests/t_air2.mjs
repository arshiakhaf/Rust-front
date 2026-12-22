import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1000, height:700} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForTimeout(1700);
const res = await page.evaluate(() => {
  const R = __RF, out = {};
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0]; p.level = 2; p.xp = 150;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const af = R.addBuilding(0, 'airfield', cc.x + 110, cc.z - 30, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z - 60, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 10, true, true);
  R.addBuilding(0, 'radar', cc.x + 40, cc.z - 80, true, true);
  const eb = R.addBuilding(1, 'cc', cc.x + 620, cc.z - 220, true, true);
  // remove enemy units
  S.units = S.units.filter(u => u.team === 0);
  const startHp = eb.hp;
  p.credits = 9000; p.fuel = 500;
  const b = R.addUnit(0, 'us_bomber', af.x, af.z, { free: true, homeId: af.id, launch: true });
  const d = R.addUnit(0, 'us_drone', af.x, af.z, { free: true, homeId: af.id, launch: true });
  R.orderMove([b], eb.x - 40, eb.z + 20, true);
  R.orderMove([d], eb.x - 20, eb.z - 10, true);
  const hb = [], hd = [];
  for (let i = 0; i < 30 * 45; i++) {
    R.updateSim(1/30);
    if (!hb.length || hb[hb.length-1] !== b.af) hb.push(b.af);
    if (!hd.length || hd[hd.length-1] !== d.af) hd.push(d.af);
  }
  out.bomberHist = hb; out.droneHist = hd; out.bomberAmmo = b.ammo; out.droneAmmo = d.ammo;
  out.enemyHpDrop = Math.round(startHp - eb.hp); out.ebDead = eb.dead || eb.hp <= 0;
  out.bomberState = { af: b.af, x: Math.round(b.x), z: Math.round(b.z), alt: +b.alt.toFixed(1) };
  out.droneState = { af: d.af, x: Math.round(d.x), z: Math.round(d.z), alt: +d.alt.toFixed(1) };
  // ---- anti-air rules ----
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S2 = R.S, p2 = S2.players[0];
  const cc2 = S2.buildings.find(b => b.team === 0 && b.type === 'cc');
  S2.units = S2.units.filter(u => u.team === 0);
  const plane = R.addUnit(0, 'us_fighter', cc2.x + 150, cc2.z - 60, { free: true });
  plane.alt = 30;
  const tank = R.addUnit(1, 'ru_tank', cc2.x + 175, cc2.z - 60, { free: true });
  const inf = R.addUnit(1, 'ru_rpg', cc2.x + 160, cc2.z - 50, { free: true });
  const tur = R.addBuilding(1, 'turret', cc2.x + 190, cc2.z - 40, true, true);
  for (let i = 0; i < 90; i++) R.updateSim(1/30);
  out.planeHpVsGround = plane.hp;
  const sam = R.addBuilding(1, 'sam', cc2.x + 220, cc2.z - 20, true, true);
  const aa = R.addUnit(1, 'ru_sam', cc2.x + 140, cc2.z - 90, { free: true });
  for (let i = 0; i < 150; i++) R.updateSim(1/30);
  out.planeHpVsAA = Math.round(plane.hp);
  out.canHit = { tankVsAir: R.canHit ? null : null };
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('errors', errors.length);
await browser.close();
