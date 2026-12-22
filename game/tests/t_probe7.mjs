import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const r = await page.evaluate(() => {
  const M = __RF.makeMap(__RF.MAPS[0]); const c = M._paint; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const out = [];
  for (let py=120; py<140; py++) { const row=[]; for (let px=296; px<316; px++) { const o=(py*c.width+px)*4; row.push(d[o]+','+d[o+1]+','+d[o+2]); } out.push(row.join(' ')); }
  const wx = 300/1024*2400, wz = 128/768*1800;
  const ci = Math.floor(wx/30), cj = Math.floor(wz/30), k = cj*80+ci;
  return { out, terr: M.terr[k], h: M.height[k], ci, cj, th: M.theme };
});
console.log(JSON.stringify(r, null, 1).slice(0, 2500));
await browser.close();
