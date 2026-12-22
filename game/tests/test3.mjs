import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280,height:800} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('CONSOLE ERR:', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR:', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForTimeout(1500);
await page.evaluate(() => {
  window.T = { sim(sec) { const n = Math.ceil(sec * 30); for (let i = 0; i < n; i++) { __RF.updateSim(1 / 30); if (__RF.S.over) break; } } };
});
// ---- per-map AI smoke ----
const mapRes = await page.evaluate(() => {
  const R = __RF, out = [];
  const facs = ['ir', 'us', 'il', 'cn', 'ru'];
  for (const m of R.MAPS) {
    const n = Math.min(4, m.maxPlayers);
    const players = [];
    for (let i = 0; i < n; i++) players.push({ name: 'P' + i, faction: facs[i % 5], color: R.FACTIONS[facs[i % 5]].color, team: (i % 2) + 1, isAI: i > 0, diff: 'normal' });
    const t0 = performance.now();
    R.startMatch({ mapId: m.id, startCredits: 2500, speed: 1, netMode: null, localPlayer: 0, players });
    const S = R.S;
    const basesBlocked = S.buildings.filter(b => b.type === 'cc').length !== n;
    T.sim(60);
    let aiB = 0, aiU = 0, kills = 0;
    for (const b of S.buildings) if (b.team > 0) aiB++;
    for (const u of S.units) if (u.team > 0) aiU++;
    for (const p of S.players) kills += p.stats.kills;
    out.push({ map: m.id, name: m.name, players: n, cc: S.buildings.filter(b => b.type === 'cc').length, aiB, aiU, kills, over: S.over, ms: Math.round(performance.now() - t0), err: basesBlocked ? 'missing cc' : '' });
  }
  return out;
});
console.log('MAP TESTS');
for (const r of mapRes) console.log(JSON.stringify(r));
// ---- long 10-player AI battle ----
const battle = await page.evaluate(() => {
  const R = __RF;
  const facs = ['ir', 'us', 'il', 'cn', 'ru'];
  const players = [];
  for (let i = 0; i < 10; i++) players.push({ name: 'P' + i, faction: facs[i % 5], color: R.PLAYER_COLORS[i], team: (i % 2) + 1, isAI: i > 0, diff: i === 1 ? 'legend' : 'normal' });
  const t0 = performance.now();
  R.startMatch({ mapId: 'grandarena', startCredits: 3000, speed: 1, netMode: null, localPlayer: 0, players });
  const S = R.S;
  const snaps = [];
  let steps = 0;
  for (let sec = 0; sec < 300 && !S.over; sec += 30) {
    for (let i = 0; i < 30 * 30 && !S.over; i++) { R.updateSim(1 / 30); steps++; }
    snaps.push({ t: sec + 30, units: S.units.length, blds: S.buildings.length, kills: S.players.reduce((s, p) => s + p.stats.kills, 0),
      abil: S.players.reduce((s, p) => s + p.stats.abilities, 0), alive: S.players.filter(p => p.alive).length, over: S.over, w: S.winnerTeam });
  }
  return { snaps, ms: Math.round(performance.now() - t0), steps, finalUnits: S.units.length };
});
console.log('10P BATTLE ms:', battle.ms, 'steps:', battle.steps);
for (const s of battle.snaps) console.log(JSON.stringify(s));
// ---- performance: many units update cost ----
const perf = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'grandarena', startCredits: 5000, speed: 1, netMode: null, localPlayer: 0,
    players: [{ name: 'A', faction: 'ir', color: '#37c871', team: 1, isAI: false }, { name: 'B', faction: 'us', color: '#a05cff', team: 2, isAI: false }] });
  const S = R.S;
  for (let i = 0; i < 120; i++) { R.addUnit(0, i % 2 ? 'ir_tank' : 'ir_militia', 1000 + (i % 12) * 30, 900 + Math.floor(i / 12) * 30, { free: true }); }
  for (let i = 0; i < 120; i++) { R.addUnit(1, i % 2 ? 'us_tank' : 'us_rifle', 1200 + (i % 12) * 30, 900 + Math.floor(i / 12) * 30, { free: true }); }
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) R.updateSim(1 / 30);
  const ms = performance.now() - t0;
  return { units: S.units.length, msFor10s: Math.round(ms), msPerStep: +(ms / 300).toFixed(2) };
});
console.log('PERF:', JSON.stringify(perf));
console.log('total console errors:', errors.length);
await browser.close();
