import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForTimeout(1700);
await page.tap('#mSkirmish'); await page.waitForTimeout(300);
await page.tap('#setupStart'); await page.waitForTimeout(1500);
await page.evaluate(() => {
  __RF.S.paused = true; __RF.R3.renderer.render = () => {};
  window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.LOG = [];
  const cv = document.getElementById('gl');
  for (const t of ['pointerdown','pointerup','pointercancel','lostpointercapture','gotpointercapture']) cv.addEventListener(t, e => LOG.push(t + '#' + e.pointerId + ' ' + __RF.Input.pointers.size + ':' + __RF.Input.mode));
});
const cdp = await ctx.newCDPSession(page);
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x:p[0], y:p[1], id:p[2] ?? 0, radiusX:2, radiusY:2, force:1 })) }); await page.evaluate(() => window.__settle()); };
await touch('touchStart', [[380, 150, 31], [520, 150, 32]]);
for (let i = 1; i <= 4; i++) { await touch('touchMove', [[380, 150 + i*30, 31], [520, 150 + i*30, 32]]); }
console.log('tel:', await page.evaluate(() => __RF.R3.cam.tel), 'ptrs:', await page.evaluate(() => [...__RF.Input.pointers.values()].map(p => [p.x|0, p.y|0])), 'mode:', await page.evaluate(() => __RF.Input.mode));
console.log('LOG:', JSON.stringify(await page.evaluate(() => LOG)));
await touch('touchEnd', [[380, 270, 31], [520, 270, 32]]);
// tap CC debug
const cc = await page.evaluate(() => { const R=__RF,S=R.S; const cc=S.buildings.find(b=>b.team===0&&b.type==='cc'); const v=new THREE.Vector3(cc.x,8,cc.z).project(R.R3.camera); const w = { x: cc.x, z: cc.z, hp: cc.hp }; return { x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight, w, cam: [R.R3.cam.tx|0, R.R3.cam.tz|0, R.R3.cam.dist|0, R.R3.cam.el.toFixed(2)], ccScreen: R.pickEntity((v.x*0.5+0.5)*innerWidth, (-v.y*0.5+0.5)*innerHeight) ? 'hit' : 'miss' }; });
console.log('cc:', JSON.stringify(cc));
await page.evaluate(() => { LOG = []; });
await touch('touchStart', [[cc.x, cc.y, 61]]); await touch('touchEnd', [[cc.x, cc.y, 61]]);
console.log('sel:', await page.evaluate(() => __RF.S.selection), 'LOG:', JSON.stringify(await page.evaluate(() => LOG)));
await browser.close();
