import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport:{width:1280, height:800} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForTimeout(1600);
await page.screenshot({ path:'shot_menu2.png' });
// audio after click
await page.click('#mSound'); await page.click('#mSound');
await page.waitForTimeout(1200);
const audio = await page.evaluate(() => { const A = AudioSys; return { ctx: !!A.ctx, state: A.ctx && A.ctx.state, music: !!A.musicTimer, step: A.step, speech: typeof window.speechSynthesis !== 'undefined' }; });
console.log('audio:', JSON.stringify(audio));
// skirmish with ally: team 1, 3 bots on 4p map
await page.click('#mSkirmish'); await page.waitForTimeout(200);
await page.click('.mapcard[data-map="redplains"]'); await page.waitForTimeout(100);
await page.selectOption('#optBots', '3'); await page.selectOption('#optTeam', '1');
await page.click('#setupStart'); await page.waitForTimeout(1600);
console.log('teams:', await page.evaluate(() => __RF.S.players.map(p => p.team + ':' + (p.isAI?'AI':'H')).join(' ')));
await page.click('#btnTransfer'); await page.waitForTimeout(300);
const modal = await page.evaluate(() => ({ vis: !document.getElementById('transferModal').classList.contains('hidden'), opts: [...document.querySelectorAll('#xferTo option')].map(o => o.textContent), sendVis: document.getElementById('xferSend').style.display !== 'none' }));
console.log('transfer modal:', JSON.stringify(modal));
// send 200 credits to ally
const before = await page.evaluate(() => __RF.S.players.map(p => Math.round(p.credits)));
await page.fill('#xferAmt', '200'); await page.click('#xferSend'); await page.waitForTimeout(400);
const after = await page.evaluate(() => __RF.S.players.map(p => Math.round(p.credits)));
console.log('credits before:', JSON.stringify(before), 'after:', JSON.stringify(after), 'toast:', await page.textContent('#toast'));
// pause screen -> help -> back to pause
await page.click('#btnPause'); await page.waitForTimeout(300);
await page.click('#pauseHelp'); await page.waitForTimeout(300);
console.log('help from pause visible:', await page.isVisible('#help'));
await page.click('#helpBack'); await page.waitForTimeout(300);
console.log('pause visible again:', await page.isVisible('#pause'));
await page.click('#pauseQuit'); await page.waitForTimeout(400);
console.log('menu visible:', await page.isVisible('#menu'));
console.log('errors:', errors.length);
await browser.close();
