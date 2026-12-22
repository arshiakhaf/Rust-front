import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport:{width:1280, height:800} });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR:', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
const boot = async () => { await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 15000 }); await page.waitForTimeout(250); };
await boot();
console.log('menu visible:', await page.isVisible('#menu'));
// help
await page.click('#mHelp'); await page.waitForTimeout(200);
console.log('help visible:', await page.isVisible('#help'), 'help overflow-x:', await page.evaluate(() => document.getElementById('help').scrollWidth > innerWidth + 1));
await page.click('#helpBack'); await page.waitForTimeout(200);
// sound & quality
await page.click('#mSound'); await page.waitForTimeout(100);
const s1 = await page.textContent('#mSoundLbl');
await page.click('#mSound'); await page.waitForTimeout(100);
const s2 = await page.textContent('#mSoundLbl');
const q0 = await page.textContent('#mQualityLbl');
await page.click('#mQuality'); await page.waitForTimeout(200);
const q1 = await page.textContent('#mQualityLbl');
await page.click('#mQuality'); await page.waitForTimeout(200);
const q2 = await page.textContent('#mQualityLbl');
await page.click('#mQuality'); await page.waitForTimeout(200);
console.log('sound:', s1, '->', s2, '| quality:', q0, '->', q1, '->', q2, '| now:', await page.textContent('#mQualityLbl'));
// audio after gesture
await page.waitForTimeout(600);
console.log('audio:', await page.evaluate(() => ({ ctx: !!AudioSys.ctx, state: AudioSys.ctx && AudioSys.ctx.state, music: !!AudioSys.musicTimer, step: AudioSys.step })));
// emoji scan of visible UI text
const emoji = await page.evaluate(() => { const re = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u; const bad = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t && re.test(t)) bad.push(t.slice(0, 30)); } return bad; });
console.log('emoji texts in DOM:', JSON.stringify(emoji));
// all 5 factions via UI
for (const f of ['ir','us','il','cn','ru']) {
  await page.click('#mSkirmish'); await page.waitForTimeout(250);
  await page.click('.fac[data-fac="' + f + '"]'); await page.waitForTimeout(120);
  await page.click('#setupStart'); await page.waitForTimeout(1300);
  const st = await page.evaluate(() => { const S = __RF.S; return { mode: S.mode, fac: S.players[0].faction, color: S.players[0].color, n: S.players.length, hud: !document.getElementById('hud').classList.contains('hidden') }; });
  console.log('UI start', f, JSON.stringify(st));
  await page.evaluate(() => __RF.goToMenu()); await page.waitForTimeout(350);
}
// ally + enemy bots via steppers, then transfer
await page.click('#mSkirmish'); await page.waitForTimeout(250);
await page.click('.mapcard[data-map="redplains"]'); await page.waitForTimeout(150);
await page.click('#botAllyPlus'); await page.waitForTimeout(150);
await page.click('#botEnemyPlus'); await page.waitForTimeout(150);
const setupInfo = await page.evaluate(() => ({ rows: document.querySelectorAll('#botSlots .botrow').length, enemy: document.getElementById('botEnemyVal').textContent, ally: document.getElementById('botAllyVal').textContent, spawns: [...document.querySelectorAll('#botSlots .spawn')].map(e=>e.textContent), markers: document.getElementById('setupNote').textContent }));
console.log('setup:', JSON.stringify(setupInfo));
await page.click('#setupStart'); await page.waitForTimeout(1400);
console.log('teams:', await page.evaluate(() => __RF.S.players.map(p => p.team + ':' + (p.isAI ? 'AI' : 'H')).join(' ')), 'spawns:', await page.evaluate(() => __RF.S.players.map(p => p.spawnIndex).join(',')));
await page.click('#btnTransfer'); await page.waitForTimeout(300);
const modal = await page.evaluate(() => ({ vis: !document.getElementById('transferModal').classList.contains('hidden'), opts: [...document.querySelectorAll('#xferTo option')].map(o => o.textContent) }));
console.log('transfer modal:', JSON.stringify(modal));
const before = await page.evaluate(() => __RF.S.players.map(p => Math.round(p.credits)));
await page.fill('#xferAmt', '200'); await page.click('#xferSend'); await page.waitForTimeout(400);
const after = await page.evaluate(() => __RF.S.players.map(p => Math.round(p.credits)));
console.log('credits:', JSON.stringify(before), '->', JSON.stringify(after), 'toast:', await page.textContent('#toast'));
// warnings
const warn = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  for (let i = 0; i < 3; i++) R.addBuilding(0, 'factory', p.startX + 130 + i * 92, p.startZ + 80, true, true);
  p.fuel = 0; p.fuelLow = true;
  for (let i = 0; i < 20; i++) R.updateSim(1/30);
  R.updateHud(0.3);
  return { powerOk: p.powerOk, fuelLow: p.fuelLow, warnText: document.getElementById('warnBar').textContent, warnSvgs: document.querySelectorAll('#warnBar svg').length };
});
console.log('warnings:', JSON.stringify(warn));
// pause -> help -> pause -> quality -> resume
await page.click('#btnPause'); await page.waitForTimeout(300);
console.log('pause visible:', await page.isVisible('#pause'));
await page.click('#pauseHelp'); await page.waitForTimeout(250); console.log('help from pause:', await page.isVisible('#help'));
await page.click('#helpBack'); await page.waitForTimeout(250); console.log('pause again:', await page.isVisible('#pause'));
await page.click('#pauseQuality'); await page.waitForTimeout(200); console.log('pause quality label:', await page.textContent('#pauseQuality'));
await page.click('#pauseResume'); await page.waitForTimeout(250); console.log('hud after resume:', await page.isVisible('#hud'));
// win
await page.evaluate(() => { const R = __RF, S = R.S; for (const b of S.buildings.filter(b => b.team !== 0)) b.hp = 0; for (const u of S.units.filter(u => u.team !== 0)) u.hp = 0; R.updateSim(1/30); R.checkWin(); });
await page.waitForTimeout(1400);
console.log('over visible:', await page.isVisible('#over'), 'title:', await page.textContent('#overTitle'));
await page.click('#overAgain'); await page.waitForTimeout(1500);
console.log('after restart:', await page.evaluate(() => ({ mode: __RF.S.mode, over: __RF.S.over, units: __RF.S.units.length })));
await page.evaluate(() => { const R = __RF, S = R.S; for (const b of S.buildings) b.hp = 0; for (const u of S.units) u.hp = 0; R.updateSim(1/30); R.checkWin(); });
await page.waitForTimeout(1400);
console.log('lose title:', await page.textContent('#overTitle'));
await page.click('#overMenu'); await page.waitForTimeout(400);
console.log('back to menu:', await page.isVisible('#menu'));
// webgl fail path
const page2 = await ctx.newPage();
await page2.addInitScript(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(type, ...a) { if (/webgl/i.test(type)) return null; return orig.call(this, type, ...a); }; });
const errs2 = []; page2.on('pageerror', e => errs2.push(e.message));
await page2.goto(FILE); await page2.waitForTimeout(900);
console.log('webgl fail visible:', await page2.isVisible('#webglFail'), 'errors:', errs2.length);
console.log('errors total:', errors.length);
await browser.close();
