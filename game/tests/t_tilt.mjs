import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForTimeout(1700);
await page.tap('#mSkirmish'); await page.waitForTimeout(300); await page.tap('#setupStart'); await page.waitForTimeout(1500);
await page.evaluate(() => { __RF.S.paused = true; __RF.R3.renderer.render = () => {}; window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); __RF.R3.cam.tel = 0.96; __RF.R3.cam.tyaw = 0; });
const cdp = await ctx.newCDPSession(page);
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x:p[0], y:p[1], id:p[2] ?? 0, radiusX:2, radiusY:2, force:1 })) }); await page.evaluate(() => window.__settle()); };
await touch('touchStart', [[380, 260, 41], [520, 260, 42]]);
for (let i = 1; i <= 14; i++) { await touch('touchMove', [[380, 260 - i*16, 41], [520, 260 - i*16, 42]]); }
console.log('tel after drag up:', await page.evaluate(() => __RF.R3.cam.tel));
await touch('touchEnd', [[380, 36, 41], [520, 36, 42]]);
// drag down from 0.6
await page.evaluate(() => { __RF.R3.cam.tel = 0.6; });
await touch('touchStart', [[380, 80, 43], [520, 80, 44]]);
for (let i = 1; i <= 12; i++) { await touch('touchMove', [[380, 80 + i*16, 43], [520, 80 + i*16, 44]]); }
console.log('tel after drag down:', await page.evaluate(() => __RF.R3.cam.tel));
await touch('touchEnd', [[380, 272, 43], [520, 272, 44]]);
// rotate clamp: twist a lot
await page.evaluate(() => { __RF.R3.cam.tel = 0.96; __RF.R3.cam.tyaw = 0; });
await touch('touchStart', [[400, 200, 45], [500, 200, 46]]);
for (let i = 1; i <= 25; i++) { const a = i * 0.12; const dx = Math.cos(a)*50, dy = Math.sin(a)*50; await touch('touchMove', [[450 - dx, 200 - dy, 45], [450 + dx, 200 + dy, 46]]); }
console.log('yaw after big twist:', await page.evaluate(() => __RF.R3.cam.tyaw));
await touch('touchEnd', [[450 - Math.cos(3)*50, 200 - Math.sin(3)*50, 45], [450 + Math.cos(3)*50, 200 + Math.sin(3)*50, 46]]);
await browser.close();
