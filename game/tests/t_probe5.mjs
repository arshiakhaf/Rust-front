import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:844, height:390}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.tap('#mSkirmish'); await page.waitForTimeout(300); await page.tap('#setupStart'); await page.waitForTimeout(1600);
await page.evaluate(() => { __RF.S.paused = true; __RF.R3.fogMesh.visible = false; });
await page.waitForTimeout(400);
await page.screenshot({ path:'s_probe_nofog.png' });
// now hide decals & skirt & water & sky to see
await page.evaluate(() => { __RF.R3.decalGroup.visible = false; });
await page.waitForTimeout(300);
await page.screenshot({ path:'s_probe_nodecal.png' });
await browser.close();
