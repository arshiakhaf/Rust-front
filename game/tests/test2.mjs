import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280,height:800} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('CONSOLE ERR:', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR:', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE);
await page.waitForTimeout(1500);

// helper injected into page
await page.evaluate(() => {
  window.T = {
    sim(sec) { const n = Math.ceil(sec * 30); for (let i = 0; i < n; i++) { __RF.updateSim(1 / 30); if (__RF.S.over) break; } },
    spot(p, type) {
      const def = __RF.BUILDINGS[type];
      for (let ring = 1; ring < 12; ring++) for (let a = 0; a < 16; a++) {
        const ang = a / 16 * Math.PI * 2, rr = 70 + ring * 28;
        const x = p.startX + Math.cos(ang) * rr, z = p.startZ + Math.sin(ang) * rr;
        if (__RF.canPlace(p, type, x, z).ok) return { x, z };
      }
      return null;
    },
  };
});

// ---------- 1) per-faction building + unit + ability tests ----------
const facResult = await page.evaluate(() => {
  const out = {};
  const R = __RF;
  for (const fid of ['ir', 'us', 'il', 'cn', 'ru']) {
    const cfg = { mapId: 'grandarena', startCredits: 20000, speed: 1, netMode: null, localPlayer: 0,
      players: [ { name: 'A', faction: fid, color: R.FACTIONS[fid].color, team: 1, isAI: false },
                 { name: 'B', faction: 'ir', color: '#f00', team: 2, isAI: true, diff: 'easy' } ] };
    R.startMatch(cfg);
    const p = R.S.players[0];
    p.level = 3; p.xp = 400;
    const res = { buildings: {}, units: {}, abilities: {}, err: [] };
    // buildings
    for (const type of R.ALL_BLD_KEYS) {
      if (type === 'cc') continue;
      const sp = T.spot(p, type);
      if (!sp) { res.err.push('no spot ' + type); continue; }
      const r = R.placeBuilding(p, type, sp.x, sp.z, true, true);
      if (!r.ok) res.err.push('place fail ' + type + ' ' + r.reason);
      else res.buildings[type] = 1;
    }
    T.sim(0.6);
    // queue every unit type from appropriate building
    for (const key of R.ALL_UNIT_KEYS) {
      const d = R.UNITS[key];
      // airfield holds at most 4 fixed-wing aircraft: clear previous ones before testing the next air unit
      if (d.cat === 'air' && d.arch !== 'heli') { for (const u of R.S.units) if (u.team === 0 && u.air) u.dead = true; R.S.units = R.S.units.filter(u => !u.dead); }
      const b = R.S.buildings.find(x => x.team === 0 && x.built && x.type === d.from);
      if (!b) { res.err.push('no producer for ' + key); continue; }
      p.credits = 20000; p.fuel = 500; p.fuelLow = false;
      const q = R.queueUnit(p, b, key);
      if (!q.ok) { res.err.push('queue fail ' + key + ' ' + q.reason); continue; }
      b.queue[0].progress = 0.999;
      T.sim(0.2);
      const has = R.S.units.some(u => u.team === 0 && u.type === key);
      res.units[key] = has ? 1 : 0;
    }
    // abilities
    for (const key of R.FACTIONS[fid].abilities) {
      p.abilCd[key] = 0;
      const ab = R.ABILITIES[key];
      const ok = R.useAbility(p, key, p.startX + 200, p.startZ + 100);
      res.abilities[key] = ok.ok ? (p.abilCd[key] > 0 ? 1 : 0) : ('fail:' + ok.reason);
    }
    T.sim(4.5);
    res.unitCount = R.S.units.filter(u => u.team === 0).length;
    res.bldCount = R.S.buildings.filter(b => b.team === 0).length;
    out[fid] = res;
  }
  return out;
});
console.log('FACTION TESTS');
for (const [f, r] of Object.entries(facResult)) {
  const badU = Object.entries(r.units).filter(([k,v]) => !v).map(([k]) => k);
  const badA = Object.entries(r.abilities).filter(([k,v]) => v !== 1);
  console.log(f, 'buildings:', Object.keys(r.buildings).length, 'units trained:', Object.values(r.units).filter(v=>v).length + '/' + Object.keys(r.units).length,
    'badUnits:', badU.join(',') || '-', 'abilities:', JSON.stringify(r.abilities), 'err:', r.err.join('; ') || '-');
}

// ---------- 2) power deficit + fuel zero ----------
const eco = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'redplains', startCredits: 5000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name: 'A', faction: 'ir', color: '#37c871', team: 1, isAI: false }, { name: 'B', faction: 'us', color: '#a05cff', team: 2, isAI: false } ] });
  const p = R.S.players[0];
  const out = {};
  // build power + barracks + turret
  for (const t of ['power', 'barracks', 'turret', 'factory']) { const sp = T.spot(p, t); R.placeBuilding(p, t, sp.x, sp.z, true, true); }
  R.updateSim(0.5);
  R.updateSim(0.5);
  out.powerOk1 = p.powerOk; out.prod = p.powerProd; out.use = p.powerUse;
  // now add consumers until deficit: airfield, sam, radar, 4 turrets...
  for (const t of ['airfield', 'airfield', 'radar', 'sam', 'sam', 'turret', 'turret', 'bank', 'bank', 'refinery']) {
    const sp = T.spot(p, t); if (sp) R.placeBuilding(p, t, sp.x, sp.z, true, true);
  }
  T.sim(0.6);
  out.powerOk2 = p.powerOk; out.prod2 = p.powerProd; out.use2 = p.powerUse;
  // production speed check
  const b = R.S.buildings.find(x => x.team === 0 && x.type === 'barracks' && x.built);
  p.credits = 5000; R.queueUnit(p, b, 'ir_militia'); const q = b.queue[0]; const before = q.progress;
  T.sim(1); out.prodDeficitProgress = +(q.progress - before).toFixed(3);
  // add power plant → recovers
  for (let k=0;k<3;k++){ const sp = T.spot(p, 'power'); if (sp) R.placeBuilding(p, 'power', sp.x, sp.z, true, true); }
  T.sim(0.6);
  out.powerOk3 = p.powerOk;
  out.prodNormalProgress = +(q.progress - before).toFixed(3);
  // fuel zero test: tank immobile, infantry moves
  const tank = R.addUnit(0, 'ir_tank', p.startX + 120, p.startZ + 120, { free: true });
  const inf = R.addUnit(0, 'ir_militia', p.startX + 150, p.startZ + 150, { free: true });
  p.fuel = 0; p.fuelLow = true;
  const tx0 = tank.x, tz0 = tank.z, ix0 = inf.x, iz0 = inf.z;
  R.orderMove([tank], tank.x + 150, tank.z, false);
  R.orderMove([inf], inf.x + 150, inf.z, false);
  T.sim(1.2);
  out.tankMovedWhileNoFuel = +Math.hypot(tank.x - tx0, tank.z - tz0).toFixed(1);
  out.infMovedWhileNoFuel = +Math.hypot(inf.x - ix0, inf.z - iz0).toFixed(1);
  // refinery near oil should produce fuel: place refinery next to nearest oil
  const oil = R.S.M.oils.slice().sort((a,b)=>Math.hypot(a.x-p.startX,a.z-p.startZ)-Math.hypot(b.x-p.startX,b.z-p.startZ))[0];
  p.fuel = 0; p.fuelLow = true;
  const rf = R.addBuilding(0, 'refinery', oil.x + 50, oil.z + 50, true, true);
  T.sim(12);
  out.fuelAfterRefinery = +p.fuel.toFixed(1); out.fuelLowAfter = p.fuelLow; out.fuelProd = p.fuelProd;
  T.sim(2);
  out.tankResumed = +Math.hypot(tank.x - tx0, tank.z - tz0).toFixed(1);
  // transfer to teammate: make player 2 teammate
  R.S.players[1].team = 1; const c0 = p.credits, c1 = R.S.players[1].credits;
  const tr = R.transferResources(p, 1, 'credits', 300);
  out.transfer = { ok: tr.ok, dc0: Math.round(c0 - p.credits), dc1: Math.round(R.S.players[1].credits - c1) };
  const trBad = R.transferResources(p, 1, 'credits', 1e9); out.transferOver = trBad.ok;
  // harvester mining income
  R.startMatch({ mapId: 'redplains', startCredits: 1000, speed: 1, netMode: null, localPlayer: 0, players: [ { name:'A', faction:'ir', team:1, isAI:false }, { name:'B', faction:'us', team:2, isAI:false } ] });
  const p2 = R.S.players[0]; const cStart = p2.credits; T.sim(30);
  out.minedIncome = Math.round(p2.credits - cStart); out.oreLeft = R.S.M.ores.reduce((s,o)=>s+o.credits,0);
  return out;
});
console.log('ECONOMY:', JSON.stringify(eco, null, 1));
console.log('errors so far:', errors.length);
await browser.close();
