import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:900, height:560} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const r = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:true, diff:'normal' }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'normal' } ] });
  const S = R.S; const log = [];
  for (let sec = 0; sec < 400; sec += 1) {
    for (let i = 0; i < 30; i++) R.updateSim(1/30);
    if (sec % 50 === 49) log.push(S.players.map(p => ({ f: p.faction, lvl: p.level, cr: Math.round(p.credits), fuel: Math.round(p.fuel), pw: p.powerProd + '/' + p.powerUse, bld: S.buildings.filter(b => b.team === p.id).map(b => b.type).join(','), units: S.units.filter(u => u.team === p.id).length, radar: R.hasBuilding(p, 'radar', true), super: R.hasBuilding(p, 'super', true), pre: R.prereqOk(p, 'super') })));
  }
  return log;
});
for (const l of r) console.log(JSON.stringify(l));
await browser.close();
