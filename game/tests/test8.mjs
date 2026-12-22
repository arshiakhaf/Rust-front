import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:800, height:600} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForTimeout(1200);
const res = await page.evaluate(() => {
  const R = __RF, out = [];
  for (const diff of ['easy','normal','hard','legend']) {
    R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0,
      players: [ { name:'H', faction:'ir', team:1, isAI:false }, { name:'AI', faction:'us', team:2, isAI:true, diff } ] });
    const S = R.S; const p = S.players[0];
    let tLose = -1;
    for (let i = 0; i < 30 * 420 && !S.over; i++) { R.updateSim(1/30); if (tLose < 0 && !p.alive) tLose = S.time; }
    out.push({ diff, over: S.over, t: Math.round(S.time), humanAlive: p.alive, aiBld: S.buildings.filter(b=>b.team===1).length, aiUnits: S.units.filter(u=>u.team===1).length, aiKills: S.players[1].stats.kills, aiAbil: S.players[1].stats.abilities, aiEarned: Math.round(S.players[1].stats.earned), tLose: Math.round(tLose) });
  }
  // AI vs AI across maps (2 bots) to see resolution & time
  for (const mid of ['gulf','archipelago','city','zagros','grandarena','redplains']) {
    const n = mid === 'grandarena' ? 4 : 2;
    const players = [];
    for (let i = 0; i < n; i++) players.push({ name:'B'+i, faction:['ir','us','il','cn'][i], team: i%2+1, isAI: true, diff: 'normal' });
    R.startMatch({ mapId: mid, startCredits: 1500, speed: 1, netMode: null, localPlayer: 0, players });
    const S = R.S;
    for (let i = 0; i < 30 * 420 && !S.over; i++) R.updateSim(1/30);
    out.push({ map: mid, over: S.over, t: Math.round(S.time), w: S.winnerTeam, alive: S.players.filter(p=>p.alive).length, kills: S.players.reduce((s,p)=>s+p.stats.kills,0) });
  }
  return out;
});
for (const r of res) console.log(JSON.stringify(r));
await browser.close();
