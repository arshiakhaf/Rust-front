import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport:{width:1280,height:800} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('CONSOLE ERR:', m.text()); } });
page.on('pageerror', e => { errors.push('PAGEERROR: '+e.message); console.log('PAGEERROR:', e.message, e.stack?.split('\n').slice(0,4).join(' | ')); });
await page.goto(FILE);
await page.waitForTimeout(2500);
console.log('menu visible:', await page.isVisible('#menu'), 'loading hidden:', await page.isHidden('#loading'));
await page.screenshot({ path:'shot_menu.png' });
// start skirmish via UI
await page.click('#mSkirmish');
await page.waitForTimeout(400);
await page.screenshot({ path:'shot_setup.png' });
await page.click('#setupStart');
await page.waitForTimeout(2500);
const info = await page.evaluate(() => {
  const {S,R3} = window.__RF;
  return { mode:S.mode, players:S.players.length, units:S.units.length, buildings:S.buildings.length, credits:S.players[0].credits,
    renderCalls: R3.renderer.info.render.calls, tris: R3.renderer.info.render.triangles, map:S.mapId, meshes:R3.entMeshes.size };
});
console.log('after start:', JSON.stringify(info));
await page.screenshot({ path:'shot_game.png' });
console.log('errors:', errors.length, errors.slice(0,10));
await browser.close();
