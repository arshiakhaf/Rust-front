import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport:{width:1100, height:640} });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
await page.evaluate(() => { __RF.R3.renderer.render = () => {}; window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
await page.mouse.click(600, 400); // gesture -> audio init
await page.waitForTimeout(200);

// ---------- 1) death animations & damage states ----------
const deathRes = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0];
  S.units = S.units.filter(u => u.team === 0);
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const mk = (t, dx, dz) => R.addUnit(1, t, cc.x + dx, cc.z + dz, { free: true });
  const tank = mk('us_tank', 200, -100), apc = mk('us_apc', 240, -100), inf = mk('us_rifle', 170, -100), heli = mk('us_heli', 260, -140), jet = mk('us_fighter', 300, -160);
  const eb = R.addBuilding(1, 'power', cc.x + 330, cc.z - 60, true, true);
  const cw = R.addUnit(1, 'ru_boat', cc.x + 280, cc.z - 180, { free: true });
  const eb2 = R.addBuilding(1, 'barracks', cc.x + 330, cc.z + 10, true, true);
  R.R3.cam.tx = cc.x + 230; R.R3.cam.tz = cc.z - 100; R.R3.cam.dist = 600; R.R3.cam.el = 0.9;
  // kill each through the normal killEntity path (same as combat deaths)
  for (const e of [tank, apc, inf, heli, jet, cw, eb, eb2]) { if (e) R.killEntity(e, 0); }
  const fxTypes = {};
  for (const f of S.fx) fxTypes[f.type] = (fxTypes[f.type] || 0) + 1;
  R.render3D(0.05);
  const wrecks = (R.R3.wrecks || []).filter(w => w.active).length;
  const crashes = R.R3.temps.filter(t => t.kind === 'crash').length;
  const debris = R.R3.temps.filter(t => t.kind === 'debris').length;
  // advance: crash should explode and clean itself up; wrecks burn for a while then fade
  for (let i = 0; i < 40; i++) { R.updateSim(1/30); R.render3D(0.05); }
  const crashesAfter = R.R3.temps.filter(t => t.kind === 'crash').length;
  const wrecksAfter = (R.R3.wrecks || []).filter(w => w.active).length;
  return { fxTypes, wrecks, crashes, debris, decals: R.R3.decals.filter(d => d.active).length, crashesAfter, wrecksAfter };
});
console.log('death:', JSON.stringify(deathRes));

// damage states: low HP unit emits smoke over time, building fire
const dmg = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const u = R.addUnit(0, 'ir_tank', cc.x + 80, cc.z - 70, { free: true });
  u.hp = u.maxHp * 0.2;
  cc.hp = cc.maxHp * 0.2;
  R.R3.smokeParts.length = 0; R.R3.particles.length = 0;
  R.R3.cam.tx = cc.x; R.R3.cam.tz = cc.z; R.R3.cam.dist = 600;
  for (let i = 0; i < 40; i++) { R.render3D(0.05); }
  return { smoke: R.R3.smokeParts.length, fire: R.R3.particles.length };
});
console.log('damage state particles:', JSON.stringify(dmg));

// ---------- 2) movement feel: wheels/treads/wake/bob & engine ----------
const motion = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const tank = R.addUnit(0, 'ir_tank', cc.x + 60, cc.z - 90, { free: true });
  const inf = R.addUnit(0, 'ir_militia', cc.x + 40, cc.z - 70, { free: true });
  const boat = R.addUnit(0, 'ir_boat', cc.x + 20, cc.z - 50, { free: true });
  R.orderMove([tank, inf, boat], cc.x + 320, cc.z - 60, false);
  R.R3.cam.tx = cc.x + 100; R.R3.cam.tz = cc.z - 60;
  R.render3D(0.016);
  const trec = R.R3.entMeshes.get(tank.id), irec = R.R3.entMeshes.get(inf.id);
  const y0 = irec.group.position.y;
  for (let i = 0; i < 15; i++) { R.updateSim(1/30); R.render3D(1/30); }
  Engine.update(0.2);
  return { treads: trec.treads.length, treadOffset: trec.treads[0] ? +trec.treads[0].offset.y.toFixed(2) : null, engineReady: Engine.ready, voices: Engine.ready ? Engine.voices.length : 0 };
  return { treads: trec.treads.length, treadOffset: trec.treads[0] ? +trec.treads[0].offset.y.toFixed(2) : null, engineReady: Engine.ready, voices, gains, engineActive: gains.some(g => g > 0.001) };
});
await page.waitForTimeout(700);
const eng = await page.evaluate(() => { const g = Engine.ready ? Engine.voices.map(v => +v.g.gain.value.toFixed(4)) : []; return { gains: g, active: g.some(x => x > 0.0005) }; });
console.log('motion/engine:', JSON.stringify(motion), JSON.stringify(eng));

// ---------- 3) adaptive music layers ----------
const music = await page.evaluate(async () => {
  const A = AudioSys;
  A.init(); A.startMusic();
  await new Promise(r => setTimeout(r, 300));
  A.intensity = 0; A.tension = 0; A.updateLayers();
  const calm0 = A.layerNodes ? A.layerNodes.calm.gain.value : null;
  A.intensity = 1; A.tension = 1; A.updateLayers();
  await new Promise(r => setTimeout(r, 150));
  return { layers: !!A.layerNodes, calmAtRest: +calm0.toFixed(2), battleGainAfter: A.layerNodes ? +A.layerNodes.battle.gain.value.toFixed(2) : null, progs: A.PROGS.length, themes: Object.keys(A.THEME_PROG).length, step: A.step };
});
console.log('music:', JSON.stringify(music));

// ---------- 4) HUD: hint line + collapse ----------
await page.evaluate(() => { __RF.render3D = ((orig) => function(dt) { return orig.call(__RF, dt); })(__RF.render3D); });
await page.waitForTimeout(500);
const hint0 = await page.textContent('#hintText');
await page.evaluate(() => { __RF.selectAllCombat(); __RF.updateHud(0.3); });
const hint1 = await page.textContent('#hintText');
await page.click('#btnCollapse'); await page.waitForTimeout(150);
const collapsed = await page.evaluate(() => ({ cls: document.getElementById('bottomPanel').classList.contains('collapsed'), cardsVisible: getComputedStyle(document.getElementById('cards')).display !== 'none', bp: getComputedStyle(document.documentElement).getPropertyValue('--bp') }));
await page.click('#btnCollapse'); await page.waitForTimeout(150);
const expanded = await page.evaluate(() => ({ cardsVisible: getComputedStyle(document.getElementById('cards')).display !== 'none' }));
console.log('hud:', JSON.stringify({ hint0, hint1, collapsed, expanded }));

// ---------- 5) bug fixes: blocked cells, nudge, harvester skip ----------
const fixes = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'archipelago', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0], M = S.M;
  S.units = S.units.filter(u => u.team === 0);
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  // find water cell
  let wx = 1200, wz = 900;
  const tank = R.addUnit(0, 'ir_tank', cc.x + 60, cc.z - 40, { free: true });
  R.orderMove([tank], wx, wz, false);
  let inWater = 0, moved = 0;
  const sx = tank.x, sz = tank.z;
  for (let i = 0; i < 30 * 12; i++) { R.updateSim(1/30); const k = Math.floor(tank.z / 30) * 80 + Math.floor(tank.x / 30); if (M.terr[k] === 1) inWater++; }
  moved = Math.hypot(tank.x - sx, tank.z - sz);
  // nudge: place a building on top of a unit
  const u2 = R.addUnit(0, 'ir_militia', cc.x + 90, cc.z + 30, { free: true });
  const before = [u2.x, u2.z];
  const nb = R.addBuilding(0, 'barracks', cc.x + 90, cc.z + 30, true, true);
  const after = [u2.x, u2.z];
  const pushedOut = Math.hypot(after[0] - before[0], after[1] - before[1]) > 20;
  if (!pushedOut) return { dbg: { before, after, hasB: !!nb, tank: [tank.x, tank.z], cc: [cc.x, cc.z], n: S.units.length } };
  // harvester skips unreachable ore: put harvester on a small island without ore nearby? simpler: verify skip array resets on orderHarvest
  const h = S.units.find(u => u.type === 'harvester');
  h.skip = [1, 2];
  R.orderHarvest([h], S.M.ores[0]);
  const skipReset = h.skip.length === 0 && h.oreId === 0;
  return { tankEndInWaterFrames: inWater, tankMoved: Math.round(moved), pushedOut, skipReset };
});
console.log('fixes:', JSON.stringify(fixes));

// ---------- 6) smarter AI: AI vs AI, idle player beatable, AA response, retreat ----------
const ai = await page.evaluate(() => {
  const R = __RF, out = {};
  // AI vs AI on redplains
  R.startMatch({ mapId: 'redplains', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', color:'#37c871', team:1, isAI:true, diff:'normal' }, { name:'B', faction:'us', color:'#a05cff', team:2, isAI:true, diff:'normal' } ] });
  let S = R.S, retreatSeen = false, scoutSeen = false, tEnd = 0;
  for (let i = 0; i < 30 * 420 && !S.over; i++) {
    R.updateSim(1/30);
    if (!retreatSeen) for (const u of S.units) if (u.retreating) { retreatSeen = true; break; }
    if (!scoutSeen) for (const u of S.units) if (u.scout) { scoutSeen = true; break; }
  }
  out.aiVsAi = { over: S.over, t: Math.round(S.time), winner: S.winnerTeam, kills: S.players.reduce((s, p) => s + p.stats.kills, 0), retreatSeen, scoutSeen, abil: S.players.reduce((s, p) => s + p.stats.abilities, 0) };
  // idle player vs AI (normal) on desert: AI should eventually win (beatable = player CAN win when playing, AI wins vs idle)
  R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'H', faction:'ir', color:'#37c871', team:1, isAI:false }, { name:'AI', faction:'ru', color:'#f2c230', team:2, isAI:true, diff:'normal' } ] });
  S = R.S;
  for (let i = 0; i < 30 * 420 && !S.over; i++) R.updateSim(1/30);
  out.idlePlayer = { over: S.over, t: Math.round(S.time), winner: S.winnerTeam, humanAlive: S.players[0].alive, aiKills: S.players[1].stats.kills };
  // AA response: give AI an enemy aircraft nearby; AI should build a SAM / train AA
  R.startMatch({ mapId: 'redplains', startCredits: 4000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'H', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'AI', faction:'ru', color:'#f2c230', team:2, isAI:true, diff:'normal' } ] });
  S = R.S; const aiP = S.players[1]; aiP.level = 2; aiP.xp = 150;
  // give AI radar+power so sam is unlocked, then fly an enemy aircraft around
  const ac = S.buildings.find(b => b.team === 1 && b.type === 'cc');
  R.addBuilding(1, 'radar', ac.x + 90, ac.z + 60, true, true);
  R.addBuilding(1, 'power', ac.x - 90, ac.z + 60, true, true);
  R.addBuilding(1, 'power', ac.x - 90, ac.z - 10, true, true);
  const jet = R.addUnit(0, 'us_fighter', ac.x - 120, ac.z - 100, { free: true });
  jet.alt = 30;
  for (let i = 0; i < 30 * 25; i++) R.updateSim(1/30);
  out.aaResponse = { sams: S.buildings.filter(b => b.team === 1 && b.type === 'sam').length, aiAAunits: S.units.filter(u => u.team === 1 && u.def.airOnly).length, jetHp: Math.round(jet.hp) };
  return out;
});
console.log('ai:', JSON.stringify(ai));
console.log('errors', errors.length);
await browser.close();
