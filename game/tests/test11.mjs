import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280, height:800} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForTimeout(1400);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'gulf', startCredits: 6000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0];
  // give player a built base quickly
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const place = (t, dx, dz) => { const b = R.addBuilding(0, t, cc.x + dx, cc.z + dz, true, true); return b; };
  place('power', 110, -40); place('refinery', -120, -40); place('barracks', 100, 90); place('factory', -30, 120); place('airfield', -150, 110); place('bank', 140, 30); place('radar', 20, 20); place('turret', 180, 100); place('sam', 170, -110);
  const oil = S.M.oils.slice().sort((a,b)=>Math.hypot(a.x-cc.x,a.z-cc.z)-Math.hypot(b.x-cc.x,b.z-cc.z))[0];
  R.addBuilding(0, 'refinery', oil.x + 46, oil.z + 30, true, true);
  for (let i = 0; i < 8; i++) { const k = ['ir_tank','ir_apc','ir_arty','ir_militia','ir_rpg','ir_guard','ir_drone','ir_sam'][i]; R.addUnit(0, k, cc.x + 60 + (i%4)*38, cc.z - 110 - Math.floor(i/4)*45, { free: true }); }
  for (let i = 0; i < 5; i++) R.addUnit(1, ['us_tank','us_apc','us_rifle','us_heli','us_arty'][i], cc.x + 320 + (i%3)*42, cc.z - 170 + Math.floor(i/3)*45, { free: true });
  R.R3.cam.ttx = cc.x + 60; R.R3.cam.ttz = cc.z - 30; R.R3.cam.tdist = 520; R.R3.cam.tel = 0.82;
  R.R3.cam.tx = cc.x + 60; R.R3.cam.tz = cc.z - 30; R.R3.cam.dist = 520; R.R3.cam.el = 0.82;
});
await page.waitForTimeout(5000);
await page.screenshot({ path:'shot_final_battle.png' });
// move camera to sea
await page.evaluate(() => { const R = __RF; R.R3.cam.ttx = 900; R.R3.cam.ttz = 420; R.R3.cam.tdist = 760; R.R3.cam.tel = 0.7; });
await page.waitForTimeout(1200);
await page.screenshot({ path:'shot_final_sea.png' });
await browser.close();
