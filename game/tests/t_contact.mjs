import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
// menu contact
const menuC = await page.evaluate(() => { const a = document.querySelector('#menu [data-contact]'); if (!a) return null; const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), target: a.getAttribute('target'), text: a.textContent.trim(), svg: !!a.querySelector('svg'), w: Math.round(r.width), h: Math.round(r.height), visible: r.top >= 0 && r.bottom <= innerHeight + 1, note: !!document.querySelector('#menu .contact-note') }; });
console.log('menu contact:', JSON.stringify(menuC));
const menuOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: innerWidth, menuScrollH: document.getElementById('menu').scrollHeight, menuClientH: document.getElementById('menu').clientHeight }));
console.log('menu overflow:', JSON.stringify(menuOverflow));
await page.screenshot({ path:'s_v5_menu.png' });
// help contact
await page.tap('#mHelp'); await page.waitForTimeout(250);
const helpC = await page.evaluate(() => ({ links: document.querySelectorAll('#help [data-contact]').length, href: (document.querySelector('#help [data-contact]') || {}).href || null, text: document.querySelector('#help .contact-note') ? document.querySelector('#help .contact-note').textContent : '' }));
console.log('help contact:', JSON.stringify(helpC));
await page.tap('#helpBack'); await page.waitForTimeout(200);
// click interception: bridge openUrl should be called with t.me/Arshia_La
const bridgeRes = await page.evaluate(() => { let called = null; window.AndroidBridge = { openUrl: (u) => { called = u; } }; document.querySelector('#menu [data-contact]').click(); const res = called; delete window.AndroidBridge; return res; });
console.log('bridge openUrl:', bridgeRes);
// pause contact
await page.tap('#mSkirmish'); await page.waitForTimeout(250); await page.tap('#setupStart'); await page.waitForTimeout(1400);
await page.tap('#btnPause'); await page.waitForTimeout(300);
const pauseC = await page.evaluate(() => { const a = document.querySelector('#pause [data-contact]'); if (!a) return null; const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), h: Math.round(r.height), visible: r.top >= 0 && r.bottom <= innerHeight + 1 }; });
console.log('pause contact:', JSON.stringify(pauseC));
await page.screenshot({ path:'s_v5_pause.png' });
console.log('errors', errors.length);
await browser.close();
