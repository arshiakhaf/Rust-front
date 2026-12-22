import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:915, height:412} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grass', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0]; p.level = 3;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.addBuilding(1, 'cc', 150, 150, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 120, true, true);
  const af = R.addBuilding(0, 'airfield', cc.x + 120, cc.z + 60, true, true);
  p.fuel = 500;
  const f1 = R.addUnit(0, 'us_fighter', af.x, af.z, { free: true, homeId: af.id });
  const f2 = R.addUnit(0, 'us_fighter', af.x, af.z, { free: true, homeId: af.id });
  const b1 = R.addUnit(0, 'us_bomber', af.x, af.z, { free: true, homeId: af.id });
  const d1 = R.addUnit(0, 'us_drone', af.x, af.z, { free: true, homeId: af.id });
  const h1 = R.addUnit(0, 'us_heli', af.x, af.z, { free: true, homeId: af.id, launch: true });
  for (const u of [f1, f2, b1, d1]) { u.af = 'landed'; }
  R.recomputeFog(); S.paused = true;
  const R3 = R.R3; R3.cam.ttx = af.x; R3.cam.ttz = af.z + 10; R3.cam.tdist = 300; R3.cam.tel = 0.85; R3.cam.tyaw = 0; R3.cam.tx = af.x; R3.cam.tz = af.z + 10; R3.cam.dist = 300; R3.cam.el = 0.85; R3.cam.yaw = 0;
});
await page.waitForTimeout(1300);
await page.screenshot({ path:'s_v4_af.png' });
await browser.close();
