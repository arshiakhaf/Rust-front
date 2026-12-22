import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.tap('#mSkirmish'); await page.waitForTimeout(300);
await page.tap('#setupStart'); await page.waitForTimeout(1600);
// layout at 844x390
const lay = await page.evaluate(() => {
  const r = id => { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
  const inter = (a,b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  const R = id => document.getElementById(id).getBoundingClientRect();
  return { sw: document.documentElement.scrollWidth, cw: innerWidth, sh: document.documentElement.scrollHeight, ch: innerHeight,
    topbar: r('topbar'), minimap: r('minimap'), quickBar: r('quickBar'), abilityBar: r('abilityBar'), bottomPanel: r('bottomPanel'),
    overlapQuickBottom: inter(R('quickBar'), R('bottomPanel')), overlapAbilBottom: inter(R('abilityBar'), R('bottomPanel')) };
});
console.log('844x390 layout:', JSON.stringify(lay));
// setup a battle: enemy base close, units, airfield with fighters/bomber, explosions
await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0], e = S.players[1];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const ec = S.buildings.find(b => b.team === 1 && b.type === 'cc');
  ec.x = cc.x + 360; ec.z = cc.z - 140; // move enemy base closer for the shot
  // rebuild block counts roughly: not needed for visuals
  R.addBuilding(0, 'airfield', cc.x + 60, cc.z + 120, true, true);
  R.addBuilding(0, 'radar', cc.x + 150, cc.z + 70, true, true);
  R.addBuilding(0, 'power', cc.x - 110, cc.z + 30, true, true);
  R.addBuilding(0, 'turret', cc.x + 190, cc.z - 60, true, true);
  p.credits = 9000; p.fuel = 500;
  const af = S.buildings.find(b => b.team === 0 && b.type === 'airfield');
  for (const t of ['ir_fighter', 'ir_fighter', 'ir_bomber', 'ir_drone']) { p.fuel = 500; const u = R.addUnit(0, t, af.x, af.z, { free: true, homeId: af.id, launch: true }); if (u) R.orderMove([u], ec.x - 40, ec.z + 20, true); }
  for (let i = 0; i < 8; i++) { const u = R.addUnit(0, i % 2 ? 'ir_tank' : 'ir_apc', cc.x + 120 + (i % 4) * 30, cc.z - 40 + Math.floor(i / 4) * 34, { free: true }); if (u) R.orderMove([u], ec.x - 60, ec.z + 40, true); }
  for (let i = 0; i < 6; i++) { const u = R.addUnit(1, i % 2 ? 'us_tank' : 'us_apc', ec.x - 70 - (i % 3) * 30, ec.z + 30 + Math.floor(i / 3) * 34, { free: true }); if (u) R.orderMove([u], cc.x + 100, cc.z - 30, true); }
  R.addBuilding(1, 'turret', ec.x - 70, ec.z + 10, true, true);
  R.addBuilding(1, 'sam', ec.x - 40, ec.z - 60, true, true);
  R.R3.cam.ttx = cc.x + 180; R.R3.cam.ttz = cc.z - 50; R.R3.cam.tdist = 560; R.R3.cam.tel = 0.9; R.R3.cam.tyaw = 0; R.R3.cam.tx = cc.x + 180; R.R3.cam.tz = cc.z - 50; R.R3.cam.dist = 560; R.R3.cam.el = 0.9; R.R3.cam.yaw = 0;
  window.__sim = (sec) => { const n = Math.floor(sec * 30); for (let i = 0; i < n; i++) R.updateSim(1/30); };
});
await page.waitForTimeout(900);
await page.evaluate(() => window.__sim(7.5));
await page.waitForTimeout(700);
await page.screenshot({ path:'s_battle1.png' });
await page.evaluate(() => { window.__sim(2.5); const R = __RF; R.useAbility(R.S.players[0], 'ballistic', R.S.players[1].startX + 60, R.S.players[1].startZ - 60); window.__sim(3.2); });
await page.waitForTimeout(500);
await page.screenshot({ path:'s_battle2.png' });
const st = await page.evaluate(() => { const S = __RF.S; return { units: S.units.length, proj: S.projectiles.length, air: S.units.filter(u => u.air).map(u => u.af + '@' + Math.round(u.alt)), calls: __RF.R3.renderer.info.render.calls, tris: __RF.R3.renderer.info.render.triangles, q: __RF.R3.quality, decals: __RF.R3.decals.filter(d => d.active).length }; });
console.log('battle state:', JSON.stringify(st));
console.log('errors:', errors.length);
await browser.close();
