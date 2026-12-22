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
  const ang = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0], e = S.players[1];
  S.units = S.units.filter(u => u.team === 0);
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  // target building to the east (+x) of the tank: tank must aim yaw ~ +PI/2
  const eb = R.addBuilding(1, 'power', cc.x + 300, cc.z - 60, true, true);
  const tank = R.addUnit(0, 'us_tank', cc.x + 80, cc.z - 60, { free: true });
  tank.yaw = Math.PI; tank.turretYaw = Math.PI; // start facing away (south)
  R.orderAttack([tank], eb);
  let aimed = false, fired = false, shotDirOk = false, shotFront = false, firstPr = null;
  for (let i = 0; i < 30 * 6; i++) {
    R.updateSim(1/30);
    const want = Math.atan2(eb.x - tank.x, eb.z - tank.z);
    if (!fired && S.projectiles.length) {
      const pr = S.projectiles[S.projectiles.length - 1];
      firstPr = pr;
      fired = true;
      // projectile started ahead of the tank along aim dir and flies toward target
      const fx = Math.sin(tank.turretYaw), fz = Math.cos(tank.turretYaw);
      const sx = pr.sx - tank.x, sz = pr.sz - tank.z;
      shotFront = (sx * fx + sz * fz) > 10;
      const vdir = Math.atan2(pr.vx, pr.vz);
      const tdir = Math.atan2(pr.tx - pr.sx, pr.tz - pr.sz);
      shotDirOk = ang(vdir, tdir) < 0.6 && (pr.vx * (eb.x - tank.x) + pr.vz * (eb.z - tank.z)) > 0;
      aimed = ang(tank.turretYaw, want) < 0.35;
    }
  }
  out.tank = { aimedAtTarget: aimed, turretYaw: +tank.turretYaw.toFixed(2), wantYaw: +Math.atan2(eb.x - tank.x, eb.z - tank.z).toFixed(2), fired, shotFront, shotDirOk, kind: firstPr && firstPr.kind, hpDrop: Math.round(eb.maxHp - eb.hp) };
  // moving vehicle faces movement direction; firing on the move aims the turret
  const tank2 = R.addUnit(0, 'us_tank', cc.x + 60, cc.z + 90, { free: true });
  tank2.yaw = Math.PI; tank2.turretYaw = Math.PI;
  R.orderMove([tank2], cc.x + 60, cc.z + 260, false); // move north (+z)
  let facedMove = true, movedFired = false, turretToTarget = false;
  const eb2 = R.addBuilding(1, 'power', cc.x + 240, cc.z + 170, true, true);
  for (let i = 0; i < 30 * 2.5; i++) {
    R.updateSim(1/30);
    if (tank2.state === 'move' && i > 6) {
      const mvYaw = Math.atan2(tank2.tx - tank2.x, tank2.tz - tank2.z);
      if (ang(tank2.yaw, mvYaw) > 0.6 && Math.hypot(tank2.tx - tank2.x, tank2.tz - tank2.z) > 30) facedMove = false;
    }
    if (S.projectiles.some(pr => pr.srcEnt === tank2)) { movedFired = true; turretToTarget = ang(tank2.turretYaw, Math.atan2(eb2.x - tank2.x, eb2.z - tank2.z)) < 0.5; break; }
  }
  out.moveAim = { facedMove, movedFired, turretToTarget };
  // building turret: enemy unit near a turret
  R.addBuilding(0, 'turret', cc.x + 20, cc.z - 120, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z - 100, true, true); R.addBuilding(0, 'power', cc.x - 100, cc.z - 30, true, true);
  const tur = S.buildings.find(b => b.team === 0 && b.type === 'turret');
  const eu = R.addUnit(1, 'ru_tank', tur.x + 150, tur.z + 40, { free: true });
  let bAimed = false, bFired = false, bPrDir = false;
  for (let i = 0; i < 30 * 4; i++) {
    R.updateSim(1/30);
    const want = Math.atan2(eu.x - tur.x, eu.z - tur.z);
    if (ang(tur.turretYaw, want) < 0.25) bAimed = true;
    const pr = S.projectiles.find(q => q.srcEnt === tur);
    if (pr) { bFired = true; bPrDir = (pr.vx * (eu.x - tur.x) + pr.vz * (eu.z - tur.z)) > 0; break; }
  }
  out.turret = { aimed: bAimed, fired: bFired, dirOk: bPrDir, turretYaw: +tur.turretYaw.toFixed(2) };
  // MLRS arc: projectile rises above its start height mid-flight
  const arty = R.addUnit(0, 'us_arty', cc.x + 40, cc.z + 60, { free: true });
  const eb3 = R.addBuilding(1, 'bank', cc.x + 360, cc.z + 60, true, true);
  R.orderAttack([arty], eb3);
  let arcSeen = false, maxY = 0, startY = 0;
  for (let i = 0; i < 30 * 5; i++) {
    R.updateSim(1/30);
    const pr = S.projectiles.find(q => q.srcEnt === arty);
    if (pr) { if (!startY) startY = pr.sy; maxY = Math.max(maxY, pr.y); if (pr.y > pr.sy + 8) arcSeen = true; }
  }
  out.mlrs = { arcSeen, maxY: Math.round(maxY), startY: Math.round(startY) };
  // SAM homing missile: flies toward the aircraft and hits it
  R.addBuilding(0, 'radar', cc.x + 30, cc.z + 150, true, true);
  const sam = R.addBuilding(0, 'sam', cc.x + 100, cc.z + 160, true, true);
  const jet = R.addUnit(1, 'ru_heli', sam.x + 160, sam.z + 60, { free: true });
  jet.alt = 17; jet.state = 'idle'; jet.order = null;
  let samFired = false, jetHit = false, homingOk = true;
  const jh0 = jet.hp;
  for (let i = 0; i < 30 * 8; i++) {
    R.updateSim(1/30);
    const pr = S.projectiles.find(q => q.srcEnt === sam);
    if (pr) {
      samFired = true;
      if (pr.homing && i > 2 && Math.hypot(pr.tx - pr.x, pr.tz - pr.z) > 0) {
        // velocity roughly points toward the target at launch
      }
    }
    if (jet.hp < jh0) { jetHit = true; break; }
  }
  out.sam = { fired: samFired, hit: jetHit, kind: 'sam' };
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('errors', errors.length);
await browser.close();
