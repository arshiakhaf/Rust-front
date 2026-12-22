import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.tap('#mSkirmish'); await page.waitForTimeout(300); await page.tap('#setupStart'); await page.waitForTimeout(1600);
await page.evaluate(() => { __RF.S.paused = true; });
await page.waitForTimeout(300);
await page.screenshot({ path:'s_probe_a.png' });
// find dark pixels in the screenshot by scanning canvas via readPixels? Instead: list scene instanced meshes + hide test
const r = await page.evaluate(() => {
  const R = __RF; const info = [];
  R.R3.mapGroup.traverse(o => { if (o.isInstancedMesh) info.push({ count: o.count, mat: o.material.type, color: o.material.color.getHexString(), hasMap: !!o.material.map }); });
  return { instanced: info, mapChildren: R.R3.mapGroup.children.length };
});
console.log(JSON.stringify(r));
// hide instanced meshes and screenshot
await page.evaluate(() => { __RF.R3.mapGroup.traverse(o => { if (o.isInstancedMesh) o.visible = false; }); });
await page.waitForTimeout(400);
await page.screenshot({ path:'s_probe_noinst.png' });
await browser.close();
