import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280,height:800} });
page.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()); });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForTimeout(1200);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'desert', startCredits: 5000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S;
  // clear all
  S.units.length = 0; S.buildings.length = 0; S.entMap.clear(); S.blockCount.fill(0);
  const cx = 1200, cz = 900;
  const arches = ['inf1','inf2','inf3','tank','apc','arty','aa','boat','ew','harvester','fighter','bomber','drone','heli'];
  const keyOf = a => R.ALL_UNIT_KEYS.find(k => R.UNITS[k].arch === a && (a!=='inf1'&&a!=='inf2'&&a!=='inf3') || R.UNITS[k].arch === a);
  arches.forEach((a, i) => {
    const k = a.startsWith('inf') ? ({inf1:'ir_militia',inf2:'ir_rpg',inf3:'ir_guard'}[a]) : R.ALL_UNIT_KEYS.find(kk => R.UNITS[kk].arch === a);
    const u = R.addUnit(0, k, cx - 260 + i * 42, cz - 70, { free: true });
    if (u) { u.yaw = 0.6; u.turretYaw = 0.6; u.state = 'idle'; }
  });
  // second row: US colored units
  ['tank','heli','fighter','bomber','apc','arty'].forEach((a, i) => {
    const k = R.ALL_UNIT_KEYS.find(kk => R.UNITS[kk].arch === a && R.UNITS[kk].key.startsWith('us_'));
    const u = R.addUnit(1, k, cx - 160 + i * 62, cz + 20, { free: true });
    if (u) { u.yaw = 0.6; u.turretYaw = 0.6; }
  });
  // buildings row
  const bkeys = ['cc','power','refinery','bank','barracks','factory','airfield','turret','sam','radar'];
  bkeys.forEach((t, i) => {
    const b = R.addBuilding(0, t, cx - 420 + i * 92, cz + 190, true, true);
  });
  R.R3.cam.ttx = cx - 30; R.R3.cam.ttz = cz + 80; R.R3.cam.tdist = 560; R.R3.cam.tel = 0.86; R.R3.cam.tyaw = 0.0; R.R3.cam.tx = cx - 30; R.R3.cam.tz = cz + 80; R.R3.cam.dist = 560; R.R3.cam.el = 0.86; R.R3.cam.yaw = 0;
});
await page.waitForTimeout(1200);
await page.screenshot({ path:'shot_showcase.png' });
await page.evaluate(() => { const R=__RF; R.R3.cam.tdist = 330; R.R3.cam.ttx -= 140; R.R3.cam.ttz -= 40; });
await page.waitForTimeout(900);
await page.screenshot({ path:'shot_showcase_close.png' });
await page.evaluate(() => { const R=__RF; R.R3.cam.ttx += 160; R.R3.cam.ttz += 140; R.R3.cam.tdist = 420; R.R3.cam.tel = 0.75; });
await page.waitForTimeout(900);
await page.screenshot({ path:'shot_showcase_bld.png' });
await browser.close();
