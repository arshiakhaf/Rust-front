import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.tap('#mSkirmish'); await page.waitForTimeout(300); await page.tap('#setupStart'); await page.waitForTimeout(1600);
const r = await page.evaluate(() => {
  const M = __RF.S.M; const c = M._paint; const ctx2 = c.getContext('2d'); const d = ctx2.getImageData(0,0,c.width,c.height).data;
  let black=0, zeros=0; const samples=[];
  for (let i=0;i<d.length;i+=4){ if(d[i]+d[i+1]+d[i+2]===0){black++; if(samples.length<5) samples.push([(i/4)%c.width, Math.floor((i/4)/c.width)]);} }
  // check terrain geometry heights for NaN
  const terrain = __RF.R3.mapGroup.children.find(o => o.isMesh && o.geometry.attributes.position.count > 5000);
  const pos = terrain.geometry.attributes.position; let nan=0; for (let i=0;i<pos.count;i++){ if (!isFinite(pos.getY(i))) nan++; }
  // also check skirt, water
  return { black, zeros, samples, paintSize:[c.width,c.height], nan, terrainMap: !!terrain.material.map, matType: terrain.material.type, childCount: __RF.R3.mapGroup.children.length };
});
console.log(JSON.stringify(r));
// screenshot with terrain material map removed
await page.evaluate(() => { const R = __RF; const terrain = R.R3.mapGroup.children.find(o => o.isMesh && o.geometry.attributes.position.count > 5000); terrain.material.map = null; terrain.material.needsUpdate = true; });
await page.waitForTimeout(400);
await page.screenshot({ path:'s_probe_nomap.png' });
await browser.close();
