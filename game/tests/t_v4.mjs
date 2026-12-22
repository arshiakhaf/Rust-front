import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);

// ---------- A) bot spawn picker in setup ----------
await page.tap('#mSkirmish'); await page.waitForTimeout(350);
await page.tap('#botEnemyPlus'); await page.waitForTimeout(200);
await page.tap('#botEnemyPlus'); await page.waitForTimeout(200);
const setup0 = await page.evaluate(() => ({ rows: document.querySelectorAll('#botSlots .botrow').length, spawnSelects: document.querySelectorAll('#botSlots .bs-spawn').length, opts: [...document.querySelectorAll('#botSlots .botrow[data-i="0"] .bs-spawn option')].map(o=>o.textContent) }));
console.log('setup spawn selects:', JSON.stringify(setup0));
// set player spawn = 1, bot0 spawn = 3 (conflict? player 1, bot0 3 ok), bot1 stays auto -> takes 0, bot2 auto -> 2
await page.selectOption('#optSpawn', '1'); await page.waitForTimeout(150);
await page.selectOption('#botSlots .botrow[data-i="0"] .bs-spawn', '3'); await page.waitForTimeout(150);
const sp = await page.evaluate(() => ({ computed: __RF.computeSetupSpawns(), sel: [...document.querySelectorAll('#botSlots .bs-spawn')].map(e=>e.value), psel: document.getElementById('optSpawn').value }));
console.log('spawn assignment:', JSON.stringify(sp));
// conflict: choose player spawn = 3 -> bot0 should reset to auto
await page.selectOption('#optSpawn', '3'); await page.waitForTimeout(200);
const sp2 = await page.evaluate(() => ({ computed: __RF.computeSetupSpawns(), bot0: __RF.UI.setup.botSlots[0].spawn }));
console.log('after conflict:', JSON.stringify(sp2));
await page.tap('#setupStart'); await page.waitForTimeout(1500);
const spawned = await page.evaluate(() => ({ players: __RF.S.players.map(p => ({ sp: p.spawnIndex, x: Math.round(p.startX), z: Math.round(p.startZ), ai: p.isAI })), bases: __RF.S.M.bases.map(b => [b.x, b.z]) }));
console.log('match spawns:', JSON.stringify(spawned));
const uniq = new Set(spawned.players.map(p => p.sp)).size === spawned.players.length;
const matchOk = spawned.players.every(p => p.x === spawned.bases[p.sp][0] && p.z === spawned.bases[p.sp][1]);
console.log('spawn unique+applied:', uniq, matchOk);

// ---------- B) quick bar has only box-select; one-shot marquee ----------
const qb = await page.evaluate(() => ({ buttons: [...document.querySelectorAll('#quickBar .qbtn')].map(b => b.id), count: document.querySelectorAll('#quickBar .qbtn').length }));
console.log('quickBar:', JSON.stringify(qb));
await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  R.R3.renderer.render = () => {};
  window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__syncCam = () => { R.updateCamera(1, true); R.R3.camera.updateMatrixWorld(true); R.R3.camera.matrixWorldInverse.copy(R.R3.camera.matrixWorld).invert(); };
  for (let i = 0; i < 4; i++) R.addUnit(0, 'ir_tank', p.startX + 70 + i * 26, p.startZ - 80, { free: true });
  R.R3.cam.ttx = p.startX + 70; R.R3.cam.ttz = p.startZ - 70; R.R3.cam.tdist = 480; R.R3.cam.tel = 0.95; R.R3.cam.tyaw = 0; R.R3.cam.tx = p.startX + 70; R.R3.cam.tz = p.startZ - 70; R.R3.cam.dist = 480; R.R3.cam.el = 0.95; R.R3.cam.yaw = 0;
});
await page.waitForTimeout(250);
await page.tap('#btnBoxSelect'); await page.waitForTimeout(200);
const rect = await page.evaluate(() => {
  const R=__RF,S=R.S; window.__syncCam(); let minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
  for (const u of S.units.filter(u=>u.team===0 && u.def.range>0 && u.def.cat==='veh')) { const v = new THREE.Vector3(u.x, u.y+2, u.z).project(R.R3.camera); const x=(v.x*0.5+0.5)*innerWidth, y=(-v.y*0.5+0.5)*innerHeight; minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y); }
  return { x1: Math.max(5,minx-22), y1: Math.max(55,miny-22), x2: Math.min(innerWidth-5,maxx+22), y2: Math.min(innerHeight-150,maxy+22) };
});
const cdp = await ctx.newCDPSession(page);
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x:p[0], y:p[1], id:p[2] ?? 0, radiusX:2, radiusY:2, force:1 })) }); await page.evaluate(() => window.__settle()); };
await touch('touchStart', [[rect.x1, rect.y1, 80]]);
for (let i = 1; i <= 6; i++) await touch('touchMove', [[rect.x1 + (rect.x2-rect.x1)*i/6, rect.y1 + (rect.y2-rect.y1)*i/6, 80]]);
await touch('touchEnd', [[rect.x2, rect.y2, 80]]);
await page.waitForTimeout(200);
const afterMarquee = await page.evaluate(() => ({ sel: __RF.S.selection.length, boxMode: __RF.UI.boxMode, btnOn: document.getElementById('btnBoxSelect').classList.contains('on') }));
console.log('one-shot marquee:', JSON.stringify(afterMarquee));

// ---------- C) level system + superweapon ----------
const lvl = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const out = {};
  out.start = { level: p.level, xp: Math.round(p.xp), hudNum: document.getElementById('hudLevelNum').textContent };
  // level 1: super building locked
  out.l1 = { superPrereq: R.prereqOk(p, 'super'), radarPrereq: R.prereqOk(p, 'radar'), samUnit: R.S.units ? null : null };
  // grant xp to reach level 2
  R.addXp(p, 120); R.updateHud(0.3);
  out.l2 = { level: p.level, radarPrereq: R.prereqOk(p, 'radar'), samPrereq: R.prereqOk(p, 'sam'), superPrereq: R.prereqOk(p, 'super'), hudNum: document.getElementById('hudLevelNum').textContent };
  // level 3
  R.addXp(p, 250); R.updateHud(0.3);
  out.l3 = { level: p.level, superPrereq: R.prereqOk(p, 'super'), hudNum: document.getElementById('hudLevelNum').textContent };
  // build radar + super (free) and check one-per-player limit
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.addBuilding(0, 'power', cc.x - 110, cc.z + 40, true, true);
  R.addBuilding(0, 'power', cc.x - 110, cc.z - 30, true, true);
  R.addBuilding(0, 'radar', cc.x + 60, cc.z + 90, true, true);
  const sup = R.addBuilding(0, 'super', cc.x + 150, cc.z + 60, true, true);
  out.superBuilt = !!sup;
  out.superCount = S.buildings.filter(b => b.team === 0 && b.type === 'super').length;
  out.secondPrereq = R.prereqOk(p, 'super'); // should be false now (only one)
  out.superCdStart = Math.ceil(p.abilCd.super);
  p.abilCd.super = 0;
  out.abilityReady = p.abilCd.super <= 0;
  return out;
});
console.log('levels:', JSON.stringify(lvl));
// use each faction superweapon and verify damage
const supers = await page.evaluate(() => {
  const R = __RF, out = {};
  for (const fid of ['ir', 'us', 'il', 'cn', 'ru']) {
    R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction: fid, color: R.FACTIONS[fid].color, team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
    const S = R.S, p = S.players[0];
    p.level = 3; p.xp = 400;
    const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
    R.addBuilding(0, 'radar', cc.x + 50, cc.z + 60, true, true);
    const sup = R.addBuilding(0, 'super', cc.x + 130, cc.z + 70, true, true);
    p.abilCd.super = 0;
    // enemy target cluster ~ 500 away
    const tx = cc.x + 420, tz = cc.z - 40;
    const b1 = R.addBuilding(1, 'factory', tx, tz, true, true);
    const b2 = R.addBuilding(1, 'power', tx + 70, tz + 50, true, true);
    const u1 = R.addUnit(1, 'us_tank', tx - 40, tz + 10, { free: true });
    const hp0 = b1.hp + b2.hp;
    const res = R.useAbility(p, 'super', tx, tz);
    for (let i = 0; i < 30 * 7; i++) R.updateSim(1/30);
    out[fid] = { ok: res.ok, name: R.SUPERWEAPONS[fid].name, cdAfter: Math.ceil(p.abilCd.super), bldDmg: Math.round(hp0 - ((b1.dead ? 0 : b1.hp) + (b2.dead ? 0 : b2.hp))), b1Dead: !!b1.dead, tankDead: !u1 || u1.dead || u1.hp <= 0 };
  }
  return out;
});
console.log('superweapons:', JSON.stringify(supers));

// ---------- D) kamikaze drone + heli never RTB + airfield capacity & pads ----------
const air = await page.evaluate(() => {
  const R = __RF, out = {};
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0]; p.level = 2; p.xp = 200;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 50, true, true); R.addBuilding(0, 'power', cc.x - 100, cc.z - 20, true, true);
  R.addBuilding(0, 'radar', cc.x + 40, cc.z + 90, true, true);
  const af = R.addBuilding(0, 'airfield', cc.x + 60, cc.z - 60, true, true);
  const eb = R.addBuilding(1, 'factory', cc.x + 460, cc.z - 120, true, true);
  p.credits = 9000; p.fuel = 500;
  const h0 = eb.hp;
  // kamikaze drone
  const d = R.addUnit(0, 'ir_drone', af.x, af.z, { free: true, homeId: af.id, launch: true });
  d.x = af.x; d.z = af.z; d.af = 'outbound';
  R.orderAttack([d], eb);
  const hist = [];
  for (let i = 0; i < 30 * 14; i++) { R.updateSim(1/30); if (!hist.length || hist[hist.length-1] !== d.af) hist.push(d.af); if (d.dead) break; }
  out.kamikaze = { hist, dead: !!d.dead, bldDmg: Math.round(h0 - (eb.dead ? 0 : eb.hp)), exploded: eb.dead || eb.hp < h0 };
  // heli: never RTB
  const heli = R.addUnit(0, 'us_heli', af.x, af.z, { free: true, homeId: af.id, launch: true });
  const hh = [];
  R.orderMove([heli], cc.x + 200, cc.z - 60, true);
  for (let i = 0; i < 30 * 10; i++) { R.updateSim(1/30); if (!hh.length || hh[hh.length-1] !== heli.af) hh.push(heli.af); }
  out.heli = { hist: hh, ammo: heli.ammo, max: heli.ammoMax, af: heli.af };
  // airfield capacity: 4 fixed wing max, heli doesn't count
  const added = [];
  for (let i = 0; i < 5; i++) { p.fuel = 500; const u = R.addUnit(0, 'ir_fighter', af.x, af.z, { free: true, homeId: af.id }); added.push(u ? 1 : 0); }
  const q = R.queueUnit(p, af, 'ir_fighter');
  out.capacity = { directAdded: added.reduce((a,b)=>a+b,0), queueRes: q.ok, reason: q.reason || '' };
  // pads: park 4 fighters -> distinct spots
  const spots = S.units.filter(u => u.team === 0 && u.homeId === af.id && u.def.arch === 'fighter').map(u => R.airParkSpot(u, af)).map(s => Math.round(s.x - af.x) + ',' + Math.round(s.z - af.z));
  out.pads = [...new Set(spots)];
  return out;
});
console.log('air:', JSON.stringify(air));

// ---------- E) badges + portraits + city blocks + terrain ----------
const vis = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const out = {};
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.render3D(0.016);
  const rec = R.R3.entMeshes.get(cc.id);
  out.badge = { hasBadge: !!(rec && rec.badge), visible: !!(rec && rec.badge && rec.badge.visible), scale: rec && rec.badge ? +rec.badge.scale.x.toFixed(1) : null };
  const urls = {};
  for (const [k, f] of [['u_tank', ['tank','ir','#37c871',false]], ['u_f16', ['fighter','us','#a05cff',false]], ['b_cc', ['cc','il','#3d8bfd',true]], ['b_air', ['airfield','cn','#ff4b3e',true]]]) {
    const u = R.getPortrait(f[0], f[1], f[2], f[3]);
    urls[k] = u ? u.length : 0;
  }
  out.portraits = urls;
  // card images present?
  R.rebuildCards(true);
  out.cardImgs = document.querySelectorAll('#cards .card img').length;
  out.cardCount = document.querySelectorAll('#cards .card').length;
  // city map: blocks have solid obstacles + detailed prototypes
  R.startMatch({ mapId: 'city', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'easy' } ] });
  const M = R.S.M;
  out.city = { blocks: M.decor.blocks.length, pieces: M.decor.pieces.length, cityProtos: !!R.R3.cityProtos, blockedSample: M.blocked.filter(v => v === 1).length };
  // set pieces solid: check a piece cell is blocked
  let pieceBlocked = 0; for (const pc of M.decor.pieces) { const k = Math.floor(pc.z / 30) * 80 + Math.floor(pc.x / 30); if (M.blocked[k]) pieceBlocked++; }
  out.city.pieceCellsBlocked = pieceBlocked + '/' + M.decor.pieces.length;
  // terrain: unit y follows mesh on hills (zagros)
  R.startMatch({ mapId: 'zagros', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'easy' } ] });
  const S2 = R.S; const cc2 = S2.buildings.find(b => b.team === 0 && b.type === 'cc');
  const u = R.addUnit(0, 'ir_tank', cc2.x + 120, cc2.z - 90, { free: true });
  // find a hill point nearby
  let hx = cc2.x + 200, hz = cc2.z - 120, best = -1;
  for (let dx = -300; dx <= 300; dx += 30) for (let dz = -300; dz <= 300; dz += 30) { const x = cc2.x + dx, z = cc2.z + dz; if (S2.M.terrAt(x, z) !== 0) continue; const h = R.terrainY(x, z); if (h > best) { best = h; hx = x; hz = z; } }
  u.x = hx; u.z = hz; R.updateSim(1/30);
  out.terrain = { hillHeight: +best.toFixed(2), unitY: +u.y.toFixed(2), diff: +Math.abs(u.y - R.terrainY(hx, hz)).toFixed(3), ccY: +R.terrainY(cc2.x, cc2.z).toFixed(2) };
  return out;
});
console.log('visual:', JSON.stringify(vis));
console.log('errors', errors.length);
await browser.close();
