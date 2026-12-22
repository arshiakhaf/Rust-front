import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const errors = [];
const page = await browser.newPage({ viewport:{width:412, height:915}, hasTouch:true, isMobile:true, deviceScaleFactor:1 });
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForTimeout(1500);
await page.screenshot({ path:'shot_m_menu.png' });
await page.tap('#mSkirmish'); await page.waitForTimeout(400);
await page.screenshot({ path:'shot_m_setup.png' });
// check overflow
const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, setupScroll: document.querySelector('#setup .scr-inner').scrollWidth }));
console.log('setup overflow:', JSON.stringify(ov));
// select faction israel and map city
await page.tap('.fac[data-fac="il"]'); await page.waitForTimeout(150);
await page.tap('.mapcard[data-map="city"]'); await page.waitForTimeout(150);
await page.tap('#setupStart'); await page.waitForTimeout(2500);
await page.screenshot({ path:'shot_m_game.png' });
const layout = await page.evaluate(() => {
  const ids = ['topbar','minimap','abilityBar','selInfo','bottomPanel','btnTransfer','btnPause','btnMenu'];
  const o = {}; for (const id of ids) { const el = document.getElementById(id); const r = el.getBoundingClientRect(); o[id] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(el).display !== 'none' }; }
  o.btns = [...document.querySelectorAll('#tabs .tab, .card, .abtn')].slice(0,6).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  return o;
});
console.log('layout portrait:', JSON.stringify(layout));
// tap build card "power"
const tapCard = async (key) => { const el = page.locator('.card[data-key="'+key+'"]'); await el.scrollIntoViewIfNeeded(); await el.tap(); await page.waitForTimeout(250); };
await tapCard('power');
const spot = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  for (let ring = 1; ring < 8; ring++) for (let a = 0; a < 12; a++) {
    const ang = a/12*Math.PI*2, x = cc.x + Math.cos(ang)*(80+ring*24), z = cc.z + Math.sin(ang)*(80+ring*24);
    if (R.canPlace(p, 'power', x, z).ok) { const sp = R.R3 && window.__RF; return { x, z, sx: 0, sy: 0 }; }
  }
  return null;
});
const scr = await page.evaluate((sp) => { const R = __RF; const v = R.R3.camera; const tmp = { x: sp.x, y: 3, z: sp.z };
  // project using three
  const vec = new THREE.Vector3(sp.x, 3, sp.z).project(R.R3.camera);
  return { x: (vec.x*0.5+0.5)*innerWidth, y: (-vec.y*0.5+0.5)*innerHeight };
}, spot);
console.log('power spot', JSON.stringify(spot), 'screen', JSON.stringify(scr));
await page.touchscreen.tap(scr.x, scr.y); await page.waitForTimeout(600);
const placed = await page.evaluate(() => { const S = __RF.S; const b = S.buildings.find(b => b.team === 0 && b.type === 'power'); return b ? { ok: true, x: Math.round(b.x), z: Math.round(b.z), built: b.built, prog: +b.progress.toFixed(2) } : { ok: false }; });
console.log('placed power:', JSON.stringify(placed));
// switch to inf tab, train first unit
await page.locator('.tab[data-tab="inf"]').tap(); await page.waitForTimeout(300);
await page.screenshot({ path:'shot_m_inf.png' });
await tapCard('il_rifle');
const q = await page.evaluate(() => { const S = __RF.S; return { queue: S.buildings.filter(b=>b.team===0).map(b=>b.queue.length), toast: document.getElementById('toast').textContent }; });
console.log('after train click:', JSON.stringify(q));
// select CC by tapping its screen position
const ccScr = await page.evaluate(() => { const R = __RF, S = R.S; const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc'); const vec = new THREE.Vector3(cc.x, 8, cc.z).project(R.R3.camera); return { x: (vec.x*0.5+0.5)*innerWidth, y: (-vec.y*0.5+0.5)*innerHeight }; });
await page.touchscreen.tap(ccScr.x, ccScr.y); await page.waitForTimeout(500);
console.log('selection after tap CC:', await page.evaluate(() => ({ sel: __RF.S.selection.slice(), selInfo: document.getElementById('selInfo').textContent.slice(0,60) })));
await page.screenshot({ path:'shot_m_sel.png' });
// ability: tap first ability, then tap ground
await page.locator('.abtn').nth(1).tap(); await page.waitForTimeout(250);
await page.touchscreen.tap(ccScr.x + 40, ccScr.y - 80); await page.waitForTimeout(700);
console.log('ability after tap:', await page.evaluate(() => ({ cd: Object.values(__RF.S.players[0].abilCd), recon: __RF.S.reconZones.length, abil: __RF.S.players[0].stats.abilities })));
// pause & resume
await page.tap('#btnPause'); await page.waitForTimeout(400);
console.log('pause visible:', await page.isVisible('#pause'));
await page.tap('#pauseResume'); await page.waitForTimeout(300);
// transfer modal
await page.tap('#btnTransfer'); await page.waitForTimeout(300);
console.log('transfer modal visible:', await page.isVisible('#transferModal'));
await page.tap('#xferClose'); await page.waitForTimeout(200);
// landscape
await page.setViewportSize({ width: 915, height: 412 }); await page.waitForTimeout(800);
await page.screenshot({ path:'shot_m_land.png' });
console.log('errors:', errors.length, errors.slice(0,5));
await browser.close();
