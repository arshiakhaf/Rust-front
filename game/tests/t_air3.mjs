import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1000, height:600} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const res = await page.evaluate(() => {
  const R = __RF, out = {};
  const mk = (fac) => R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction: fac, color: R.FACTIONS[fac].color, team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  // ---- 1) bomber: ordered attack on far enemy building; bombs must land on it ----
  mk('us');
  let S = R.S, p = S.players[0]; p.level = 2; p.xp = 200;
  S.units = S.units.filter(u => u.team === 0);
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const ec = S.buildings.find(b => b.team === 1 && b.type === 'cc');
  ec.x = cc.x + 620; ec.z = cc.z - 120;
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 60, true, true); R.addBuilding(0, 'power', cc.x - 100, cc.z - 10, true, true);
  R.addBuilding(0, 'radar', cc.x + 40, cc.z + 90, true, true);
  const af = R.addBuilding(0, 'airfield', cc.x + 60, cc.z - 60, true, true);
  const eb = R.addBuilding(1, 'factory', ec.x + 20, ec.z + 80, true, true);
  const other = R.addBuilding(1, 'power', ec.x - 260, ec.z + 160, true, true); // decoy building elsewhere
  p.credits = 9000; p.fuel = 500;
  const bomber = R.addUnit(0, 'us_bomber', af.x, af.z, { free: true, homeId: af.id, launch: true });
  R.orderAttack([bomber], eb);
  const hp0 = eb.hp, otherHp0 = other.hp;
  let bombs = [], minDist = 1e9, maxDist = 0, hist = [];
  const seenBombs = new Set();
  for (let i = 0; i < 30 * 40; i++) {
    R.updateSim(1/30);
    for (const pr of S.projectiles) if (pr.kind === 'bomb' && !seenBombs.has(pr.id)) { seenBombs.add(pr.id); bombs.push({ x: pr.tx, z: pr.tz, dbg: Math.hypot(pr.dbgIx - pr.dbgX, pr.dbgIz - pr.dbgZ), ix: pr.dbgIx, px: pr.dbgX }); }
    if (!hist.length || hist[hist.length-1] !== bomber.af) hist.push(bomber.af);
  }
  for (const b of bombs) { const d = Math.hypot(b.x - eb.x, b.z - eb.z); minDist = Math.min(minDist, d); maxDist = Math.max(maxDist, d); }
  out.bomber = { hist: hist.slice(0, 14), bombsDropped: bombs.length, maxDistFromTarget: bombs.length ? +maxDist.toFixed(1) : null, bombDists: bombs.map(b => Math.round(Math.hypot(b.x - eb.x, b.z - eb.z))), dbg: bombs.map(b => [Math.round(b.dbg), Math.round(b.ix), Math.round(b.px), Math.round(b.x)]), targetRadius: eb.def.radius, bldDmg: Math.round(hp0 - (eb.dead ? 0 : eb.hp)), decoyDmg: Math.round(otherHp0 - (other.dead ? 0 : other.hp)) };
  // ---- 2) fighter: ordered attack on building; damage lands on target, no stray rockets ----
  const f2 = R.addUnit(0, 'us_fighter', af.x, af.z, { free: true, homeId: af.id, launch: true });
  R.orderAttack([f2], eb);
  const hpf = eb.hp;
  for (let i = 0; i < 30 * 25; i++) R.updateSim(1/30);
  out.fighter = { dmg: Math.round(hpf - (eb.dead ? 0 : eb.hp)), decoyStillFull: other.dead || other.hp === otherHp0, ammoLeft: f2.ammo };
  // ---- 3) idle aircraft does not hunt far enemies; auto-engages only inside auto range ----
  const f3 = R.addUnit(0, 'us_fighter', cc.x, cc.z, { free: true, homeId: af.id, launch: true });
  f3.af = 'landed'; f3.order = null; f3.x = cc.x; f3.z = cc.z;
  let orderCreated = false;
  for (let i = 0; i < 30 * 4; i++) { R.updateSim(1/30); if (f3.order) orderCreated = true; }
  out.idleNoHunt = { orderCreated, af: f3.af };
  // ---- 4) kamikaze Shahed-136 ordered onto a far building: hits and damages it (never mid-air) ----
  mk('ir');
  S = R.S; p = S.players[0]; p.level = 2; p.xp = 200;
  S.units = S.units.filter(u => u.team === 0);
  const cc2 = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const ec2 = S.buildings.find(b => b.team === 1 && b.type === 'cc'); ec2.x = cc2.x + 640; ec2.z = cc2.z - 100;
  R.addBuilding(0, 'power', cc2.x - 100, cc2.z + 60, true, true); R.addBuilding(0, 'power', cc2.x - 100, cc2.z - 10, true, true);
  R.addBuilding(0, 'radar', cc2.x + 40, cc2.z + 90, true, true);
  const af2 = R.addBuilding(0, 'airfield', cc2.x + 60, cc2.z - 60, true, true);
  const tgt = R.addBuilding(1, 'power', ec2.x - 20, ec2.z + 90, true, true);
  p.credits = 9000; p.fuel = 500;
  const kd = R.addUnit(0, 'ir_drone', af2.x, af2.z, { free: true, homeId: af2.id, launch: true });
  R.orderAttack([kd], tgt);
  const kh0 = tgt.hp;
  const kh = []; let midAirDeath = false, minD = 1e9;
  for (let i = 0; i < 30 * 25; i++) {
    R.updateSim(1/30);
    if (!kh.length || kh[kh.length-1] !== kd.af) kh.push(kd.af);
    if (!kd.dead) minD = Math.min(minD, Math.hypot(kd.x - tgt.x, kd.z - tgt.z));
    if (kd.dead) { if (minD > 70) midAirDeath = true; break; }
  }
  out.kamikaze = { hist: kh, dead: !!kd.dead, midAirDeath, minDistToTarget: Math.round(minD), targetDmg: Math.round(kh0 - (tgt.dead ? 0 : tgt.hp)), targetDead: !!tgt.dead };
  // ---- 5) kamikaze with no target: loiters, never explodes ----
  const kd2 = R.addUnit(0, 'ir_drone', cc2.x, cc2.z - 100, { free: true, homeId: af2.id, launch: true });
  kd2.order = { x: cc2.x + 200, z: cc2.z, am: false, tid: 0 };
  let survived = true;
  for (let i = 0; i < 30 * 20; i++) { R.updateSim(1/30); if (kd2.dead) { survived = false; break; } }
  out.kamikazeNoTarget = { survived, af: kd2.af };
  // ---- 6) Shahed-238 jet kamikaze (Iran heavy air unit) ----
  const jetk = R.addUnit(0, 'ir_bomber', af2.x, af2.z, { free: true, homeId: af2.id, launch: true });
  const tgt2 = R.addBuilding(1, 'factory', ec2.x + 30, ec2.z - 20, true, true);
  R.orderAttack([jetk], tgt2);
  const jh0 = tgt2.hp;
  for (let i = 0; i < 30 * 20; i++) R.updateSim(1/30);
  out.jetdrone = { dead: !!jetk.dead, dmg: Math.round(jh0 - (tgt2.dead ? 0 : tgt2.hp)), kamikaze: !!jetk.def.kamikaze };
  // ---- 7) ground attack-move does not hunt beyond range ----
  mk('ir');
  S = R.S; const cc3 = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  S.units = S.units.filter(u => u.team === 0);
  const tk = R.addUnit(0, 'ir_tank', cc3.x + 80, cc3.z, { free: true });
  const farE = R.addUnit(1, 'ru_tank', cc3.x + 480, cc3.z, { free: true });
  R.orderMove([tk], cc3.x + 60, cc3.z + 200, true); // attack-move away from enemy
  let engagedFar = false;
  for (let i = 0; i < 30 * 6; i++) { R.updateSim(1/30); if (tk.targetId === farE.id) engagedFar = true; }
  out.groundNoHunt = { engagedFar, tankState: tk.state };
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('errors', errors.length);
await browser.close();
