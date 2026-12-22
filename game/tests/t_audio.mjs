import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
// NOTE: no --autoplay-policy flag -> AudioContext starts suspended until a user gesture (like Android WebView)
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const r0 = await page.evaluate(() => ({ ctx: !!AudioSys.ctx, state: AudioSys.ctx && AudioSys.ctx.state, timer: !!AudioSys.musicTimer, bound: AudioSys._listenersBound }));
console.log('before gesture:', JSON.stringify(r0));
// first gesture: tap the menu (sound button is a real button; but any tap should unlock via document pointerdown/touchstart)
await page.touchscreen.tap(30, 190);
await page.waitForTimeout(1200);
const r1 = await page.evaluate(() => { const A = AudioSys; return { ctx: !!A.ctx, state: A.ctx && A.ctx.state, timer: !!A.musicTimer, tries: A.unlockTries, unlocked: A.unlocked, notes: A.noteCount, step: A.step,
  gains: A.layerNodes ? { calm: +A.layerNodes.calm.gain.value.toFixed(3), tension: +A.layerNodes.tension.gain.value.toFixed(3), battle: +A.layerNodes.battle.gain.value.toFixed(3) } : null,
  master: A.master ? +A.master.gain.value.toFixed(2) : null, musicBus: A.musicGain ? +A.musicGain.gain.value.toFixed(2) : null }; });
console.log('after gesture:', JSON.stringify(r1));
await page.waitForTimeout(1500);
const n2 = await page.evaluate(() => ({ notes: AudioSys.noteCount, step: AudioSys.step, state: AudioSys.ctx.state }));
console.log('notes increasing:', n2.notes > r1.notes, JSON.stringify(n2));
// mute toggle
await page.tap('#mSound'); await page.waitForTimeout(400);
const muted = await page.evaluate(() => ({ muted: AudioSys.muted, master: +AudioSys.master.gain.value.toFixed(3) }));
await page.tap('#mSound'); await page.waitForTimeout(400);
const unmuted = await page.evaluate(() => ({ muted: AudioSys.muted, master: +AudioSys.master.gain.value.toFixed(3) }));
console.log('mute:', JSON.stringify(muted), '->', JSON.stringify(unmuted));
// start a match: music must be running there too
await page.tap('#mSkirmish'); await page.waitForTimeout(300);
await page.tap('#setupStart'); await page.waitForTimeout(1800);
const inMatch = await page.evaluate(() => ({ mode: __RF.S.mode, state: AudioSys.ctx.state, timer: !!AudioSys.musicTimer, notes: AudioSys.noteCount }));
console.log('in match:', JSON.stringify(inMatch));
// simulate suspend/resume via visibility-like call
const resumed = await page.evaluate(async () => { try { await AudioSys.ctx.suspend(); } catch (e) {} const before = AudioSys.ctx.state; AudioSys.init(); await new Promise(r => setTimeout(r, 250)); return { before, after: AudioSys.ctx.state }; });
console.log('resume after suspend:', JSON.stringify(resumed));
console.log('errors', errors.length);
await browser.close();
