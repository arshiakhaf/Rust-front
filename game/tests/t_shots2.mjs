import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
// 1) base showcase: all buildings + airfield pads + super + units
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grass', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0];
  p.level = 3; p.xp = 400;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.addBuilding(1, 'cc', 150, 150, true, true);
  const types = ['power', 'refinery', 'bank', 'barracks', 'factory', 'airfield', 'turret', 'sam', 'radar'];
  types.forEach((t, i) => R.addBuilding(0, t, cc.x - 360 + i * 88, cc.z + 170, true, true));
  R.addBuilding(0, 'super', cc.x + 420, cc.z + 150, true, true);
  const af = S.buildings.find(b => b.team === 0 && b.type === 'airfield');
  p.fuel = 500;
  for (let i = 0; i < 4; i++) { const u = R.addUnit(0, i % 2 ? 'ir_fighter' : 'ir_bomber', af.x, af.z, { free: true, homeId: af.id }); }
  R.addUnit(0, 'us_heli', af.x + 70, af.z + 40, { free: true, homeId: af.id, launch: true });
  for (let i = 0; i < 4; i++) { const u = R.addUnit(0, ['ir_tank','ir_apc','ir_arty','ir_sam'][i], cc.x - 60 + i * 44, cc.z + 80, { free: true }); if (u) { u.yaw = 0.5; u.turretYaw = 0.5; } }
  R.R3.cam.ttx = cc.x + 20; R.R3.cam.ttz = cc.z + 110; R.R3.cam.tdist = 620; R.R3.cam.tel = 0.9; R.R3.cam.tyaw = 0; R.R3.cam.tx = cc.x + 20; R.R3.cam.tz = cc.z + 110; R.R3.cam.dist = 620; R.R3.cam.el = 0.9; R.R3.cam.yaw = 0;
  R.recomputeFog();
  S.paused = true;
});
await page.waitForTimeout(1600);
await page.screenshot({ path:'s_v4_base.png' });
// 2) closeup airfield pads + badges
await page.evaluate(() => { const R = __RF, S = R.S; const af = S.buildings.find(b => b.team === 0 && b.type === 'airfield'); R.R3.cam.ttx = af.x; R.R3.cam.ttz = af.z + 30; R.R3.cam.tdist = 300; R.R3.cam.tel = 0.8; });
await page.waitForTimeout(1000);
await page.screenshot({ path:'s_v4_airfield.png' });
// 3) city map
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'city', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'il', color:'#3d8bfd', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:true, diff:'easy' } ] });
  const R3 = R.R3; R3.cam.ttx = 1200; R3.cam.ttz = 900; R3.cam.tdist = 520; R3.cam.tel = 0.82; R3.cam.tyaw = 0; R3.cam.tx = 1200; R3.cam.tz = 900; R3.cam.dist = 520; R3.cam.el = 0.82; R3.cam.yaw = 0;
  R.S.paused = true;
});
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_v4_city.png' });
// 4) gulf port set pieces
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'gulf', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'easy' } ] });
  const R3 = R.R3; R3.cam.ttx = 720; R3.cam.ttz = 640; R3.cam.tdist = 420; R3.cam.tel = 0.8; R3.cam.tyaw = 0; R3.cam.tx = 720; R3.cam.tz = 640; R3.cam.dist = 420; R3.cam.el = 0.8; R3.cam.yaw = 0;
  R.S.paused = true;
});
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_v4_port.png' });
// 5) superweapon blast & destruction (redplains)
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ru', color:'#f2c230', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0]; p.level = 3; p.xp = 400;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const ec = S.buildings.find(b => b.team === 1 && b.type === 'cc');
  ec.x = cc.x + 330; ec.z = cc.z - 60;
  R.addBuilding(1, 'factory', ec.x + 40, ec.z + 70, true, true);
  R.addBuilding(1, 'power', ec.x - 60, ec.z + 50, true, true);
  R.addBuilding(0, 'radar', cc.x + 30, cc.z + 80, true, true);
  R.addBuilding(0, 'super', cc.x + 110, cc.z + 90, true, true);
  for (let i = 0; i < 6; i++) { const u = R.addUnit(0, 'ru_tank', cc.x + 110 + i * 26, cc.z - 30, { free: true }); if (u) R.orderMove([u], ec.x - 50, ec.z + 20, true); }
  for (let i = 0; i < 4; i++) { const u = R.addUnit(1, 'us_tank', ec.x - 70 - i * 24, ec.z + 20, { free: true }); if (u) R.orderMove([u], cc.x + 100, cc.z - 20, true); }
  p.abilCd.super = 0;
  R.useAbility(p, 'super', ec.x - 20, ec.z + 20);
  R.R3.cam.ttx = cc.x + 200; R.R3.cam.ttz = cc.z - 10; R.R3.cam.tdist = 560; R.R3.cam.tel = 0.9; R.R3.cam.tyaw = 0; R.R3.cam.tx = cc.x + 200; R.R3.cam.tz = cc.z - 10; R.R3.cam.dist = 560; R.R3.cam.el = 0.9; R.R3.cam.yaw = 0;
  window.__sim = (sec) => { const n = Math.floor(sec * 30); for (let i = 0; i < n; i++) R.updateSim(1/30); };
});
await page.waitForTimeout(700);
await page.evaluate(() => window.__sim(3.1));
await page.waitForTimeout(500);
await page.screenshot({ path:'s_v4_super.png' });
await page.evaluate(() => window.__sim(4));
await page.waitForTimeout(700);
await page.screenshot({ path:'s_v4_after.png' });
const st = await page.evaluate(() => { const R = __RF; return { calls: R.R3.renderer.info.render.calls, tris: R.R3.renderer.info.render.triangles, units: R.S.units.length }; });
console.log('state:', JSON.stringify(st), 'errors', errors.length);
await browser.close();
