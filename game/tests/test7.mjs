import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const errors = [];
const page = await browser.newPage({ viewport:{width:1280, height:800} });
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForTimeout(1300);
// help screen
await page.click('#mHelp'); await page.waitForTimeout(200); console.log('help visible:', await page.isVisible('#help')); await page.click('#helpBack'); await page.waitForTimeout(200);
// sound toggle
await page.click('#mSound'); await page.waitForTimeout(100); console.log('sound btn:', await page.textContent('#mSound')); await page.click('#mSound');
// setup each faction via UI quickly & start (only verify state, then back to menu via API)
const facs = ['ir','us','il','cn','ru'];
for (const f of facs) {
  await page.click('#mSkirmish'); await page.waitForTimeout(200);
  await page.click('.fac[data-fac="'+f+'"]'); await page.waitForTimeout(100);
  await page.selectOption('#optBots', '1'); await page.waitForTimeout(100);
  await page.click('#setupStart'); await page.waitForTimeout(1200);
  const st = await page.evaluate(() => { const S = __RF.S; return { mode: S.mode, fac: S.players[0].faction, color: S.players[0].color, players: S.players.length, map: S.mapId, hud: !document.getElementById('hud').classList.contains('hidden') }; });
  console.log('UI start', f, JSON.stringify(st));
  await page.evaluate(() => __RF.goToMenu()); await page.waitForTimeout(300);
}
// win screen: start match with US via UI
await page.click('#mSkirmish'); await page.waitForTimeout(200);
await page.click('.fac[data-fac="us"]'); await page.click('.mapcard[data-map="desert"]'); await page.selectOption('#optBots', '1'); await page.selectOption('#optDiff', 'easy');
await page.click('#setupStart'); await page.waitForTimeout(1500);
// force power deficit warning & fuel warning
const warn = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  // add consumers to cause deficit
  for (let i = 0; i < 3; i++) { const b = R.addBuilding(0, 'factory', p.startX + 120 + i * 90, p.startZ + 60, true, true); }
  p.fuel = 0; p.fuelLow = true;
  for (let i = 0; i < 20; i++) R.updateSim(1/30);
  R.updateHud(0.3);
  return { powerOk: p.powerOk, fuelLow: p.fuelLow, warnText: document.getElementById('warnBar').textContent };
});
console.log('warnings:', JSON.stringify(warn));
// kill all enemies
await page.evaluate(() => {
  const R = __RF, S = R.S;
  for (const b of S.buildings.filter(b => b.team !== 0)) { b.hp = 0; }
  for (const u of S.units.filter(u => u.team !== 0)) { u.hp = 0; }
  R.updateSim(1/30); R.checkWin();
});
await page.waitForTimeout(1400);
console.log('over visible:', await page.isVisible('#over'), 'title:', await page.textContent('#overTitle'), 'again visible:', await page.isVisible('#overAgain'));
await page.screenshot({ path:'shot_win.png' });
await page.click('#overAgain'); await page.waitForTimeout(1500);
console.log('after restart:', await page.evaluate(() => ({ mode: __RF.S.mode, time: +__RF.S.time.toFixed(1), over: __RF.S.over, units: __RF.S.units.length })));
// now lose: kill own team
await page.evaluate(() => {
  const R = __RF, S = R.S;
  for (const b of S.buildings) b.hp = 0; for (const u of S.units) u.hp = 0;
  R.updateSim(1/30); R.checkWin();
});
await page.waitForTimeout(1400);
console.log('lose title:', await page.textContent('#overTitle'), 'visible:', await page.isVisible('#over'));
await page.click('#overMenu'); await page.waitForTimeout(400);
console.log('back to menu:', await page.isVisible('#menu'));
// WebGL fail path
const page2 = await browser.newPage({ viewport:{width:800, height:600} });
await page2.addInitScript(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type, ...a) { if (/webgl/i.test(type)) return null; return orig.call(this, type, ...a); }; });
const errs2 = []; page2.on('pageerror', e => errs2.push(e.message));
await page2.goto(FILE); await page2.waitForTimeout(1000);
console.log('webgl fail screen visible:', await page2.isVisible('#webglFail'), 'errors:', errs2.length);
console.log('errors total:', errors.length);
await browser.close();
