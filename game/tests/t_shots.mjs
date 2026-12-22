import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
// 1) battle scene: buildings of all types + units + damage + wrecks + aircraft
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grass', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0], e = S.players[1];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const ec = S.buildings.find(b => b.team === 1 && b.type === 'cc');
  ec.x = cc.x + 380; ec.z = cc.z - 150;
  const types = ['power', 'refinery', 'bank', 'barracks', 'factory', 'airfield', 'turret', 'sam', 'radar'];
  types.forEach((t, i) => R.addBuilding(0, t, cc.x - 330 + i * 86, cc.z + 150, true, true));
  R.addBuilding(0, 'bank', cc.x + 260, cc.z + 60, true, true);
  const af = S.buildings.find(b => b.team === 0 && b.type === 'airfield');
  p.credits = 9000; p.fuel = 500;
  for (const t of ['ir_fighter', 'ir_bomber', 'ir_drone']) { p.fuel = 500; const u = R.addUnit(0, t, af.x, af.z, { free: true, homeId: af.id, launch: true }); if (u) R.orderMove([u], ec.x - 30, ec.z + 20, true); }
  for (let i = 0; i < 6; i++) { const u = R.addUnit(0, i % 2 ? 'ir_tank' : 'ir_apc', cc.x + 120 + (i % 3) * 34, cc.z - 20 + Math.floor(i / 3) * 36, { free: true }); if (u) R.orderMove([u], ec.x - 60, ec.z + 40, true); }
  for (let i = 0; i < 4; i++) { const u = R.addUnit(1, i % 2 ? 'us_tank' : 'us_apc', ec.x - 80 - (i % 2) * 34, ec.z + 30 + Math.floor(i / 2) * 36, { free: true }); if (u) R.orderMove([u], cc.x + 110, cc.z - 20, true); }
  R.addBuilding(1, 'turret', ec.x - 70, ec.z + 10, true, true);
  R.addBuilding(1, 'sam', ec.x - 40, ec.z - 60, true, true);
  R.R3.cam.ttx = cc.x + 190; R.R3.cam.ttz = cc.z - 40; R.R3.cam.tdist = 560; R.R3.cam.tel = 0.9; R.R3.cam.tyaw = 0; R.R3.cam.tx = cc.x + 190; R.R3.cam.tz = cc.z - 40; R.R3.cam.dist = 560; R.R3.cam.el = 0.9; R.R3.cam.yaw = 0;
  window.__sim = (sec) => { const n = Math.floor(sec * 30); for (let i = 0; i < n; i++) R.updateSim(1/30); };
});
await page.waitForTimeout(700);
await page.evaluate(() => window.__sim(9));
await page.waitForTimeout(900);
await page.screenshot({ path:'s_v3_battle.png' });
await page.evaluate(() => { window.__sim(3); });
await page.waitForTimeout(700);
await page.screenshot({ path:'s_v3_battle2.png' });
// 2) close-up of a base with flags
await page.evaluate(() => { const R = __RF; const S = R.S; const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc'); R.R3.cam.ttx = cc.x - 20; R.R3.cam.ttz = cc.z + 110; R.R3.cam.tdist = 330; R.R3.cam.tel = 0.86; R.R3.cam.tyaw = 0; });
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_v3_flags.png' });
// 3) map set pieces: gulf port & desert airbase
await page.evaluate(() => { const R = __RF; R.goToMenu(); });
await page.waitForTimeout(300);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'gulf', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'easy' } ] });
  const R3 = R.R3; R3.cam.ttx = 720; R3.cam.ttz = 640; R3.cam.tdist = 520; R3.cam.tel = 0.78; R3.cam.tyaw = 0; R3.cam.tx = 720; R3.cam.tz = 640; R3.cam.dist = 520; R3.cam.el = 0.78; R3.cam.yaw = 0;
  R.S.paused = true;
});
await page.waitForTimeout(900);
await page.screenshot({ path:'s_v3_gulf_port.png' });
await page.evaluate(() => { const R = __RF; R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'easy' } ] }); const R3 = R.R3; R3.cam.ttx = 1680; R3.cam.ttz = 1380; R3.cam.tdist = 480; R3.cam.tel = 0.8; R3.cam.tyaw = 0; R3.cam.tx = 1680; R3.cam.tz = 1380; R3.cam.dist = 480; R3.cam.el = 0.8; R3.cam.yaw = 0; R.S.paused = true; });
await page.waitForTimeout(900);
await page.screenshot({ path:'s_v3_airbase.png' });
console.log('errors', errors.length);
await browser.close();
