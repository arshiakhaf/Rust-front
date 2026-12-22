import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:600, height:400}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
await page.setContent('<canvas id="c" style="position:fixed;inset:0;width:100%;height:100%;touch-action:none"></canvas>');
await page.evaluate(() => {
  window.LOG = [];
  const c = document.getElementById('c');
  for (const t of ['pointerdown','pointermove','pointerup','pointercancel']) c.addEventListener(t, e => LOG.push(t + '#' + e.pointerId + '@' + Math.round(e.clientX) + ',' + Math.round(e.clientY)));
});
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p,i)=>({ x:p[0], y:p[1], id:p[2] !== undefined ? p[2] : i, radiusX:2, radiusY:2, force:1 })) });
await touch('touchStart', [[100, 100, 0], [200, 100, 1]]);
await touch('touchMove', [[90, 100, 0], [210, 100, 1]]);
await touch('touchEnd', [[90, 100, 0]]);
await touch('touchMove', [[80, 110, 0]]);
await touch('touchEnd', []);
console.log(JSON.stringify(await page.evaluate(() => LOG)));
// alt: touchEnd with released point id 1?
await page.evaluate(() => { LOG = []; });
await touch('touchStart', [[100, 100, 0], [200, 100, 1]]);
await touch('touchMove', [[90, 100, 0], [210, 100, 1]]);
await touch('touchEnd', [[210, 100, 1]]);
await touch('touchMove', [[80, 110, 0]]);
await touch('touchEnd', []);
console.log(JSON.stringify(await page.evaluate(() => LOG)));
await browser.close();
