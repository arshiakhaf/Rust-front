import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:900, height:560} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const res = await page.evaluate(() => {
  const R = __RF, out = { fights: {}, buildingTTK: {}, ai: [] };
  const mk = (f1, f2, map) => R.startMatch({ mapId: map || 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction: f1, color: R.FACTIONS[f1].color, team:1, isAI:false }, { name:'B', faction: f2, color: R.FACTIONS[f2].color, team:2, isAI:false } ] });
  // 1) tank vs tank: 5 vs 5, equal cost-ish -> measure survivors
  const tankKey = { ir:'ir_tank', us:'us_tank', il:'il_tank', cn:'cn_tank', ru:'ru_tank' };
  const facs = ['ir','us','il','cn','ru'];
  for (let a = 0; a < facs.length; a++) for (let b = a + 1; b < facs.length; b++) {
    const f1 = facs[a], f2 = facs[b];
    mk(f1, f2);
    const S = R.S; S.units = S.units.filter(u => u.team === 0);
    const cc = S.buildings.find(x => x.team === 0 && x.type === 'cc');
    const ec = S.buildings.find(x => x.team === 1 && x.type === 'cc');
    ec.x = cc.x + 300; ec.z = cc.z;
    S.blockCount.fill(0); // ignore collision for clean fight
    S.units.length = 0; S.entMap.clear();
    const n1 = Math.max(1, Math.floor(1000 / R.UNITS[tankKey[f1]].cost)), n2 = Math.max(1, Math.floor(1000 / R.UNITS[tankKey[f2]].cost));
    for (let i = 0; i < n1; i++) { const u = R.addUnit(0, tankKey[f1], cc.x + 100, cc.z - 60 + i * 22, { free: true }); R.orderMove([u], cc.x + 200, cc.z, true); }
    for (let i = 0; i < n2; i++) { const u = R.addUnit(1, tankKey[f2], cc.x + 220, cc.z - 60 + i * 22, { free: true }); R.orderMove([u], cc.x + 120, cc.z, true); }
    let t = 0;
    for (let i = 0; i < 30 * 60; i++) { R.updateSim(1/30); t += 1/30; if (S.units.filter(u => u.team === 0 && u.hp > 0).length === 0 || S.units.filter(u => u.team === 1 && u.hp > 0).length === 0) break; }
    const a1 = S.units.filter(u => u.team === 0 && u.hp > 0).length, a2 = S.units.filter(u => u.team === 1 && u.hp > 0).length;
    out.fights[f1 + ' vs ' + f2] = { nA: n1, nB: n2, leftA: a1, leftB: a2, t: Math.round(t) };
  }
  // 2) building time-to-kill: 6 tanks vs power plant / cc
  mk('us', 'ir');
  let S = R.S; const cc = S.buildings.find(x => x.team === 0 && x.type === 'cc');
  const ec = S.buildings.find(x => x.team === 1 && x.type === 'cc'); ec.x = cc.x + 320; ec.z = cc.z;
  S.units = S.units.filter(u => u.team === 0);
  const pw = R.addBuilding(1, 'power', cc.x + 260, cc.z + 60, true, true);
  const cc2 = R.addBuilding(1, 'cc', cc.x + 300, cc.z - 120, true, true);
  for (let i = 0; i < 6; i++) { const u = R.addUnit(0, 'us_tank', cc.x + 150 + i * 16, cc.z + 20, { free: true }); R.orderAttack([u], pw); }
  let t = 0; while (!pw.dead && t < 90) { R.updateSim(1/30); t += 1/30; }
  out.buildingTTK.power_6tanks = +t.toFixed(1);
  for (const u of S.units.filter(u => u.team === 0 && u.hp > 0)) R.orderAttack([u], cc2);
  t = 0; while (!cc2.dead && t < 180) { R.updateSim(1/30); t += 1/30; }
  out.buildingTTK.cc_6tanks = +t.toFixed(1);
  // 3) AI vs AI round-robin (5 pairs), speed 2, cap 480 sim-seconds
  const pairs = [['ir','us'], ['us','il'], ['il','cn'], ['cn','ru'], ['ru','ir']];
  for (const [f1, f2] of pairs) {
    R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0,
      players: [ { name:'A', faction: f1, color: R.FACTIONS[f1].color, team:1, isAI:true, diff:'normal' }, { name:'B', faction: f2, color: R.FACTIONS[f2].color, team:2, isAI:true, diff:'normal' } ] });
    const S2 = R.S; let tt = 0;
    for (let i = 0; i < 30 * 480 && !S2.over; i++) { R.updateSim(1/30); tt += 1/30; }
    out.ai.push({ pair: f1 + ' vs ' + f2, over: S2.over, t: Math.round(tt), winner: S2.winnerTeam === 1 ? f1 : (S2.winnerTeam === 2 ? f2 : '-'), lvl: S2.players.map(p => p.level), superB: S2.buildings.filter(b => b.type === 'super').length, kills: S2.players.reduce((s, p) => s + p.stats.kills, 0), supUses: S2.players.reduce((s, p) => s + (p.abilCd.super > 0 ? 1 : 0), 0) });
  }
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('errors', errors.length);
await browser.close();
