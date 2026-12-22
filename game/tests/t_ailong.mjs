import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:900, height:560} });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
const r = await page.evaluate(() => {
  const R = __RF, out = [];
  const pairs = [['ir','us'], ['us','il'], ['cn','ru'], ['ru','ir'], ['ir','cn'], ['us','ru']];
  for (const [f1, f2] of pairs) {
    R.startMatch({ mapId: 'desert', startCredits: 1500, speed: 1, netMode: null, localPlayer: 0,
      players: [ { name:'A', faction: f1, color: R.FACTIONS[f1].color, team:1, isAI:true, diff:'normal' }, { name:'B', faction: f2, color: R.FACTIONS[f2].color, team:2, isAI:true, diff:'normal' } ] });
    const S = R.S; let t = 0;
    for (let i = 0; i < 30 * 720 && !S.over; i++) { R.updateSim(1/30); t += 1/30; }
    out.push({ pair: f1 + ' vs ' + f2, over: S.over, t: Math.round(t), winner: S.winnerTeam === 1 ? f1 : (S.winnerTeam === 2 ? f2 : '-'), bldsLeft: S.players.map(p => S.buildings.filter(b => b.team === p.id).length), kills: S.players.reduce((s, p) => s + p.stats.kills, 0) });
  }
  return out;
});
for (const x of r) console.log(JSON.stringify(x));
await browser.close();
