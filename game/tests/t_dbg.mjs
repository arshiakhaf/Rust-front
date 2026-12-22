import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1000, height:600} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const r = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'archipelago', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const u2 = R.addUnit(0, 'ir_militia', cc.x + 90, cc.z + 30, { free: true });
  const before = [u2.x, u2.z];
  const res = R.addBuilding(0, 'barracks', cc.x + 90, cc.z + 30, true, true);
  return { before, after: [u2.x, u2.z], hasB: !!res, blockAt: S.blockCount[Math.floor((cc.z+30)/30)*80 + Math.floor((cc.x+90)/30)], dist: Math.hypot(u2.x-before[0], u2.z-before[1]), funcs: typeof isBlockedAt };
});
console.log(JSON.stringify(r));
await browser.close();
