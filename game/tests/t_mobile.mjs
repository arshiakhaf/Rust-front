import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForTimeout(1900);
console.log('menu:', await page.isVisible('#menu'));
await page.screenshot({ path:'s_m_menu.png' });
// --- setup: bot steppers + slots + spawn picker ---
await page.tap('#mSkirmish'); await page.waitForTimeout(400);
await page.screenshot({ path:'s_m_setup.png' });
let st = await page.evaluate(() => ({ rows: document.querySelectorAll('#botSlots .botrow').length, enemy: document.getElementById('botEnemyVal').textContent, ally: document.getElementById('botAllyVal').textContent, spawnOpts: [...document.querySelectorAll('#optSpawn option')].map(o=>o.textContent), note: document.getElementById('setupNote').textContent.slice(0,40) }));
console.log('setup initial:', JSON.stringify(st));
await page.tap('#botEnemyPlus'); await page.waitForTimeout(150); await page.tap('#botAllyPlus'); await page.waitForTimeout(150);
st = await page.evaluate(() => ({ rows: document.querySelectorAll('#botSlots .botrow').length, enemy: document.getElementById('botEnemyVal').textContent, ally: document.getElementById('botAllyVal').textContent, sides: [...document.querySelectorAll('#botSlots .side')].map(e=>e.textContent), spawns: [...document.querySelectorAll('#botSlots .spawn')].map(e=>e.textContent) }));
console.log('after +enemy +ally:', JSON.stringify(st));
// change first bot faction & team via selects
await page.selectOption('#botSlots .botrow[data-i="0"] .bs-fac', 'cn'); await page.waitForTimeout(150);
await page.selectOption('#botSlots .botrow[data-i="1"] .bs-diff', 'hard'); await page.waitForTimeout(150);
// change player team to 2 -> ally slot should follow to team 2
await page.selectOption('#optTeam', '2'); await page.waitForTimeout(200);
st = await page.evaluate(() => ({ sides: [...document.querySelectorAll('#botSlots .side')].map(e=>e.textContent), teams: [...document.querySelectorAll('#botSlots .bs-team')].map(e=>e.value), facs: [...document.querySelectorAll('#botSlots .bs-fac')].map(e=>e.value), diffs: [...document.querySelectorAll('#botSlots .bs-diff')].map(e=>e.value) }));
console.log('after edits (team 2):', JSON.stringify(st));
// pick spawn #3 via select, then via clicking preview at marker
await page.selectOption('#optSpawn', '2'); await page.waitForTimeout(200);
st = await page.evaluate(() => ({ spawn: __RF.UI.setup.playerSpawn, computed: __RF.computeSetupSpawns() }));
console.log('spawn select 3:', JSON.stringify(st));
// click preview at base index 1
const pv = await page.evaluate(() => { const c = document.getElementById('mapPreview'); const r = c.getBoundingClientRect(); const M = __RF.makeMap(__RF.MAPS.find(m=>m.id===__RF.UI.setup.mapId)); return { x: r.left + r.width * (M.bases[1].x/2400), y: r.top + r.height * (M.bases[1].z/1800) }; });
await page.touchscreen.tap(pv.x, pv.y); await page.waitForTimeout(200);
console.log('after preview click spawn:', await page.evaluate(() => __RF.UI.setup.playerSpawn));
await page.screenshot({ path:'s_m_setup2.png' });
// start
await page.tap('#setupStart'); await page.waitForTimeout(1800);
const info = await page.evaluate(() => { const R=__RF,S=R.S; return { mode:S.mode, map:S.mapId, players:S.players.map(p=>({f:p.faction,t:p.team,ai:p.isAI,sp:p.spawnIndex, x:Math.round(p.startX), z:Math.round(p.startZ)})), bases:S.M.bases.map(b=>[b.x,b.z]) }; });
console.log('match players:', JSON.stringify(info));
await page.screenshot({ path:'s_m_game.png' });
// layout check: element boxes within viewport, touch target sizes
const layout = await page.evaluate(() => {
  const ids = ['topbar','minimap','quickBar','abilityBar','bottomPanel'];
  const o = {}; for (const id of ids) { const r = document.getElementById(id).getBoundingClientRect(); o[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }
  o.sw = document.documentElement.scrollWidth; o.cw = innerWidth; o.sh = document.documentElement.scrollHeight; o.ch = innerHeight;
  o.sizes = { hbtn: [...document.querySelectorAll('.hbtn')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height);}),
    qbtn: [...document.querySelectorAll('.qbtn')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height);}),
    abtn: [...document.querySelectorAll('.abtn')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height);}),
    tab: [...document.querySelectorAll('.tab')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.height);}),
    card: [...document.querySelectorAll('.card')].slice(0,2).map(b=>{const r=b.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height);}) };
  return o;
});
console.log('layout:', JSON.stringify(layout));
// overlap check between panels
console.log('overlaps:', await page.evaluate(() => {
  const rect = id => document.getElementById(id).getBoundingClientRect();
  const inter = (a,b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  const q = rect('quickBar'), a = rect('abilityBar'), s = rect('selInfo'), b = rect('bottomPanel'), t = rect('topbar'), m = rect('minimap');
  return { quick_bottom: inter(q,b), ability_bottom: inter(a,b), quick_ability: inter(q,a), top_mini: inter(t,m), top_quick: inter(t,q) };
}));
// give player some units to test selection
await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  for (let i = 0; i < 5; i++) R.addUnit(0, 'ir_tank', p.startX + 80 + i * 26, p.startZ - 90, { free: true });
  for (let i = 0; i < 4; i++) R.addUnit(0, 'ir_militia', p.startX + 70 + i * 16, p.startZ - 60, { free: true });
  R.R3.cam.ttx = p.startX + 70; R.R3.cam.ttz = p.startZ - 70; R.R3.cam.tdist = 480; R.R3.cam.tel = 0.95; R.R3.cam.tyaw = 0; R.R3.cam.tx = p.startX + 70; R.R3.cam.tz = p.startZ - 70; R.R3.cam.dist = 480; R.R3.cam.el = 0.95; R.R3.cam.yaw = 0;
  R.R3.renderer.render = () => {};
  window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__syncCam = () => { const R = __RF; R.updateCamera(1, true); R.R3.camera.updateMatrixWorld(true); R.R3.camera.matrixWorldInverse.copy(R.R3.camera.matrixWorld).invert(); };
});
await page.waitForTimeout(300);
// --- select all combat button ---
await page.evaluate(() => __RF.selectAllCombat()); await page.waitForTimeout(300);
console.log('select all:', await page.evaluate(() => ({ sel: __RF.S.selection.length, toast: document.getElementById('toast').textContent, selInfo: document.getElementById('selInfo').textContent.slice(0,30) })));
// --- box select mode button + drag (CDP touch) ---
await page.evaluate(() => { __RF.S.selection = []; __RF.UI.selSig=''; });
await page.tap('#btnBoxSelect'); await page.waitForTimeout(250);
const boxOn = await page.evaluate(() => ({ boxMode: __RF.UI.boxMode, on: document.getElementById('btnBoxSelect').classList.contains('on') }));
// find screen rect covering the units
const rect = await page.evaluate(() => {
  const R=__RF,S=R.S; window.__syncCam(); let minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
  for (const u of S.units.filter(u=>u.team===0 && u.def.range>0)) { const v = new THREE.Vector3(u.x, u.y+2, u.z).project(R.R3.camera); const x=(v.x*0.5+0.5)*innerWidth, y=(-v.y*0.5+0.5)*innerHeight; minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y); }
  return { x1: Math.max(5,minx-25), y1: Math.max(55,miny-25), x2: Math.min(innerWidth-5,maxx+25), y2: Math.min(innerHeight-150,maxy+25) };
});
const cdp = await ctx.newCDPSession(page);
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x:p[0], y:p[1], id:p[2] ?? 0, radiusX:2, radiusY:2, force:1 })) }); await page.evaluate(() => window.__settle()); };
const camBefore = await page.evaluate(() => ({ x: __RF.R3.cam.ttx, z: __RF.R3.cam.ttz }));
await touch('touchStart', [[rect.x1, rect.y1, 80]]);
for (let i = 1; i <= 6; i++) await touch('touchMove', [[rect.x1 + (rect.x2-rect.x1)*i/6, rect.y1 + (rect.y2-rect.y1)*i/6, 80]]);
await page.screenshot({ path:'s_m_marquee.png' });
await touch('touchEnd', [[rect.x2, rect.y2, 80]]);
await page.waitForTimeout(200);
console.log('box select:', JSON.stringify({ boxOn, rect, sel: await page.evaluate(() => __RF.S.selection.length), camMoved: await page.evaluate((c) => Math.abs(__RF.R3.cam.ttx-c.x)+Math.abs(__RF.R3.cam.ttz-c.z), camBefore) }));
await page.tap('#btnBoxSelect'); await page.waitForTimeout(150); // off
// --- double tap on a tank selects all same type ---
await page.evaluate(() => { __RF.S.selection = []; __RF.UI.selSig=''; __RF.UI.lastTap = null; });
const tankPos = await page.evaluate(() => { const R=__RF,S=R.S; window.__syncCam(); const u = S.units.find(u=>u.team===0 && u.type==='ir_tank'); const v = new THREE.Vector3(u.x, u.y+2, u.z).project(R.R3.camera); return { x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight, id:u.id }; });
await page.touchscreen.tap(tankPos.x, tankPos.y); await page.waitForTimeout(90);
const sel1 = await page.evaluate(() => __RF.S.selection.slice());
await page.touchscreen.tap(tankPos.x, tankPos.y); await page.waitForTimeout(250);
console.log('double tap:', JSON.stringify({ first: sel1.length, after: await page.evaluate(() => __RF.S.selection.length), toast: await page.textContent('#toast') }));
// single tap on infantry should select 1
await page.evaluate(() => { __RF.UI.lastTap = null; });
const infPos = await page.evaluate(() => { const R=__RF,S=R.S; window.__syncCam(); const u = S.units.find(u=>u.team===0 && u.type==='ir_militia'); const v = new THREE.Vector3(u.x, u.y+2, u.z).project(R.R3.camera); return { x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight }; });
await page.touchscreen.tap(infPos.x, infPos.y); await page.waitForTimeout(300);
console.log('single tap inf:', await page.evaluate(() => __RF.S.selection.length));
// --- minimap tap moves camera ---
const mm = await page.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.left + r.width*0.5, y: r.top + r.height*0.5 }; });
const cb = await page.evaluate(() => [__RF.R3.cam.ttx, __RF.R3.cam.ttz]);
await page.touchscreen.tap(mm.x, mm.y); await page.waitForTimeout(250);
console.log('minimap tap cam delta:', await page.evaluate((c) => [Math.round(__RF.R3.cam.ttx - c[0]), Math.round(__RF.R3.cam.ttz - c[1])], cb));
// --- place building via touch (build tab power) ---
await page.locator('.tab[data-tab="build"]').tap(); await page.waitForTimeout(250);
await page.locator('.card[data-key="power"]').tap(); await page.waitForTimeout(250);
const spot = await page.evaluate(() => {
  const R=__RF,S=R.S,p=S.players[0]; const cc = S.buildings.find(b=>b.team===0&&b.type==='cc');
  R.R3.cam.ttx = cc.x; R.R3.cam.ttz = cc.z; R.R3.cam.tdist = 520; R.R3.cam.tel = 0.95; R.R3.cam.tyaw = 0; window.__syncCam();
  for (let ring=1; ring<8; ring++) for (let a=0;a<12;a++) { const ang=a/12*Math.PI*2, x=cc.x+Math.cos(ang)*(80+ring*26), z=cc.z+Math.sin(ang)*(80+ring*26); if (R.canPlace(p,'power',x,z).ok) { const v=new THREE.Vector3(x,3,z).project(R.R3.camera); return { x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight }; } }
  return null;
});
await page.touchscreen.tap(spot.x, spot.y); await page.waitForTimeout(500);
console.log('placed power:', await page.evaluate(() => { const S=__RF.S; const b = S.buildings.find(b=>b.team===0&&b.type==='power'); return b ? { ok:true, prog:+b.progress.toFixed(2) } : { ok:false }; }));
await page.screenshot({ path:'s_m_game2.png' });
// rotate overlay in portrait
await page.setViewportSize({ width: 412, height: 915 }); await page.waitForTimeout(400);
console.log('portrait overlay visible:', await page.isVisible('#rotateOverlay'));
await page.screenshot({ path:'s_m_portrait.png' });
await page.setViewportSize({ width: 915, height: 412 }); await page.waitForTimeout(300);
console.log('landscape overlay hidden:', await page.isHidden('#rotateOverlay'));
console.log('errors:', errors.length, errors.slice(0,3));
await browser.close();
