import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1100, height:620} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grass', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S; S.units.length = 0; S.entMap.clear();
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  S.blockCount.fill(0);
  for (const b of S.buildings) if (b.type === 'cc') R.S.blockCount && null;
  S.buildings = S.buildings.filter(b => b.type === 'cc');
  S.blockCount.fill(0); for (const b of S.buildings) { /* re-mark */ }
  const types = ['power', 'refinery', 'bank', 'barracks', 'factory', 'airfield', 'turret', 'sam', 'radar'];
  types.forEach((t, i) => R.addBuilding(0, t, cc.x - 340 + i * 82, cc.z + 150, true, true));
  // enemy cc somewhere else to avoid defeat
  R.S.paused = true; R.recomputeFog();
  const R3 = R.R3; R3.cam.ttx = cc.x; R3.cam.ttz = cc.z + 80; R3.cam.tdist = 430; R3.cam.tel = 0.82; R3.cam.tyaw = 0; R3.cam.tx = cc.x; R3.cam.tz = cc.z + 80; R3.cam.dist = 430; R3.cam.el = 0.82; R3.cam.yaw = 0;
});
await page.waitForTimeout(1300);
await page.screenshot({ path:'s_v3_flags2.png' });
await browser.close();
