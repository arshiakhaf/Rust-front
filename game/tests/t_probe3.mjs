import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.tap('#mSkirmish'); await page.waitForTimeout(300);
await page.tap('#setupStart'); await page.waitForTimeout(1600);
await page.evaluate(() => {
  const R = __RF, S = R.S; const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  S.units.length = 0; S.entMap.clear();
  R.R3.cam.ttx = cc.x + 180; R.R3.cam.ttz = cc.z - 50; R.R3.cam.tdist = 560; R.R3.cam.tel = 0.9; R.R3.cam.tyaw = 0; R.R3.cam.tx = cc.x + 180; R.R3.cam.tz = cc.z - 50; R.R3.cam.dist = 560; R.R3.cam.el = 0.9; R.R3.cam.yaw = 0;
  window.__scan = () => {
    const out = [];
    R.R3.mapGroup.traverse(o => { if (o.isMesh && o.visible) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); out.push([o.type, o.material && o.material.type, Math.round(b.min.x), Math.round(b.max.x), Math.round(b.min.z), Math.round(b.max.z)]); } });
    return out;
  };
});
await page.waitForTimeout(900);
await page.screenshot({ path:'s_probe_a.png' });
const objs = await page.evaluate(() => window.__scan());
console.log(JSON.stringify(objs.slice(0, 40)));
await browser.close();
