import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280, height:800} });
page.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()); });
page.on('pageerror', e => console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')));
await page.goto(FILE); await page.waitForTimeout(1800);
await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'desert', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S;
  S.units.length = 0; S.buildings.length = 0; S.entMap.clear(); S.blockCount.fill(0);
  const cx = 1200, cz = 900;
  const list = ['inf1','inf2','inf3','tank','apc','arty','aa','boat','ew','harvester'];
  list.forEach((a, i) => {
    const k = a.startsWith('inf') ? ({inf1:'ir_militia',inf2:'ir_rpg',inf3:'ir_guard'}[a]) : R.ALL_UNIT_KEYS.find(kk => R.UNITS[kk].arch === a && R.UNITS[kk].key.startsWith('ir_') || (a!=='boat' && R.UNITS[kk].arch === a && R.UNITS[kk].key.startsWith('ir_')));
    const key = a === 'tank' ? 'ir_tank' : a === 'apc' ? 'ir_apc' : a === 'arty' ? 'ir_arty' : a === 'aa' ? 'ir_sam' : a === 'boat' ? 'ir_boat' : a === 'ew' ? 'il_ew' : a === 'harvester' ? 'harvester' : k;
    const u = R.addUnit(0, key, cx - 250 + i * 46, cz - 60, { free: true });
    if (u) { u.yaw = 0.55; u.turretYaw = 0.55; }
  });
  ['fighter','bomber','drone','heli'].forEach((a, i) => {
    const k = R.ALL_UNIT_KEYS.find(kk => R.UNITS[kk].arch === a && R.UNITS[kk].key.startsWith('us_'));
    const u = R.addUnit(1, k, cx - 120 + i * 78, cz + 40, { free: true });
    if (u) { u.yaw = 0.55; u.alt = a === 'fighter' ? 30 : a === 'bomber' ? 38 : a === 'heli' ? 15 : 22; u.speedNow = 100; }
  });
  ['tank'].forEach((a, i) => { const u = R.addUnit(1, 'us_tank', cx - 150, cz + 110, { free: true }); if (u) { u.yaw = 0.55; u.turretYaw = 0.55; } });
  ['tank'].forEach((a, i) => { const u = R.addUnit(0, 'ru_tank', cx + 40, cz + 110, { free: true }); if (u) { u.yaw = 0.55; u.turretYaw = 0.55; } });
  ['tank'].forEach((a, i) => { const u = R.addUnit(0, 'il_tank', cx + 110, cz + 110, { free: true }); if (u) { u.yaw = 0.55; u.turretYaw = 0.55; } });
  ['tank'].forEach((a, i) => { const u = R.addUnit(0, 'cn_tank', cx + 180, cz + 110, { free: true }); if (u) { u.yaw = 0.55; u.turretYaw = 0.55; } });
  const bkeys = ['cc','power','refinery','bank','barracks','factory','airfield','turret','sam','radar'];
  bkeys.forEach((t, i) => { R.addBuilding(0, t, cx - 430 + i * 96, cz + 250, true, true); });
  R.addBuilding(1, 'bank', cx - 430, cz + 430, true, true);
  R.R3.cam.ttx = cx - 30; R.R3.cam.ttz = cz + 130; R.R3.cam.tdist = 520; R.R3.cam.tel = 0.88; R.R3.cam.tyaw = 0; R.R3.cam.tx = cx - 30; R.R3.cam.tz = cz + 130; R.R3.cam.dist = 520; R.R3.cam.el = 0.88; R.R3.cam.yaw = 0;
});
await page.waitForTimeout(1500);
await page.screenshot({ path:'s_show1.png' });
await page.evaluate(() => { const R=__RF; R.R3.cam.ttx -= 150; R.R3.cam.ttz -= 150; R.R3.cam.tdist = 300; R.R3.cam.tel = 0.8; });
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_show2.png' });
await page.evaluate(() => { const R=__RF; R.R3.cam.ttx += 420; R.R3.cam.ttz += 60; R.R3.cam.tdist = 380; R.R3.cam.tel = 0.86; });
await page.waitForTimeout(1200);
await page.screenshot({ path:'s_show3.png' });
await browser.close();
