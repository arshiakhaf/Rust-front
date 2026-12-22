import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280, height:800} });
page.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()); });
page.on('pageerror', e => console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.evaluate(() => { __RF.setQuality('high'); });
// 1) buildings for 5 factions: bank + cc + power + refinery + airfield + factory
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grass', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S; S.units.length = 0; S.buildings.length = 0; S.entMap.clear(); S.blockCount.fill(0);
  const cx = 1200, cz = 900;
  R.addBuilding(1, 'cc', 120, 1700, true, true);
  const facs = ['ir','us','il','cn','ru'];
  const cols = ['#37c871','#a05cff','#3d8bfd','#ff4b3e','#f2c230'];
  // row 1: banks of each faction
  facs.forEach((f, i) => { const b = R.addBuilding(0, 'bank', cx - 400 + i * 200, cz - 140, true, true); });
  // row 2: cc, power, refinery, airfield, factory
  ['cc','power','refinery','airfield','factory'].forEach((t, i) => R.addBuilding(0, t, cx - 400 + i * 200, cz + 120, true, true));
  R.R3.cam.ttx = cx; R.R3.cam.ttz = cz - 10; R.R3.cam.tdist = 760; R.R3.cam.tel = 0.86; R.R3.cam.tyaw = 0; R.R3.cam.tx = cx; R.R3.cam.tz = cz - 10; R.R3.cam.dist = 760; R.R3.cam.el = 0.86; R.R3.cam.yaw = 0;
});
await page.waitForTimeout(1800);
await page.screenshot({ path:'s_show_buildings.png' });
// 2) units closeup: all unit archetypes by faction
await page.evaluate(() => {
  const R = __RF, S = R.S;
  S.units.length = 0; S.buildings.length = 0; S.entMap.clear(); S.blockCount.fill(0);
  const cx = 1200, cz = 900;
  R.addBuilding(1, 'cc', 120, 1700, true, true);
  const rows = [
    ['ir_militia','ir_rpg','ir_guard','ir_tank','ir_apc','ir_arty','ir_boat','ir_sam'],
    ['us_rifle','us_at','us_spec','us_tank','us_apc','us_arty','us_aa','us_drone'],
    ['il_rifle','il_at','il_spec','il_tank','il_apc','il_arty','il_ew','il_heli'],
    ['cn_rifle','cn_at','cn_spec','cn_tank','cn_apc','cn_arty','cn_aa','cn_harvester'],
  ];
  rows.forEach((row, r) => row.forEach((k, i) => {
    if (!R.UNITS[k]) k = 'harvester';
    const u = R.addUnit(0, k, cx - 300 + i * 82, cz - 180 + r * 100, { free: true });
    if (u) { u.yaw = 0.5; u.turretYaw = 0.5; if (u.air) { u.alt = 14; u.speedNow = 60; } }
  }));
  const f = R.addUnit(0, 'ru_fighter', cx - 260, cz + 230, { free: true }); if (f) { f.alt = 16; f.yaw = 0.6; f.speedNow = 60; }
  const b = R.addUnit(0, 'us_bomber', cx - 40, cz + 240, { free: true }); if (b) { b.alt = 20; b.yaw = 0.6; b.speedNow = 60; }
  const d = R.addUnit(0, 'cn_drone', cx + 200, cz + 230, { free: true }); if (d) { d.alt = 13; d.yaw = 0.6; d.speedNow = 50; }
  R.R3.cam.ttx = cx; R.R3.cam.ttz = cz + 20; R.R3.cam.tdist = 600; R.R3.cam.tel = 0.78; R.R3.cam.tyaw = 0; R.R3.cam.tx = cx; R.R3.cam.tz = cz + 20; R.R3.cam.dist = 600; R.R3.cam.el = 0.78; R.R3.cam.yaw = 0;
  R.R3.renderer.render = ((orig) => function(s, c) { return orig.call(R.R3.renderer, s, c); })(R.R3.renderer.render);
});
await page.waitForTimeout(1800);
await page.screenshot({ path:'s_show_units.png' });
// 3) closeup of tanks
await page.evaluate(() => { const R=__RF; R.R3.cam.ttx -= 80; R.R3.cam.ttz -= 110; R.R3.cam.tdist = 300; R.R3.cam.tel = 0.8; });
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_show_units_close.png' });
await browser.close();
