import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const relay = spawn('node', ['relay-server.mjs', '8765', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
relay.stdout.on('data', d => process.stdout.write('[relay] ' + d));
relay.stderr.on('data', d => process.stdout.write('[relay-err] ' + d));
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const errors = [];
async function mkPage() {
  const page = await browser.newPage({ viewport:{width:1100, height:720} });
  page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('CONSOLE ERR:', m.text()); } });
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR:', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
  await page.goto(FILE); await page.waitForTimeout(1500);
  return page;
}
try {
  const A = await mkPage();
  const B = await mkPage();
  // Host
  await A.click('#mLan'); await A.waitForTimeout(200);
  await A.fill('#lanName', 'میزبان'); await A.fill('#lanAddr', 'ws://127.0.0.1:8765');
  await A.click('#lanHostBtn'); await A.waitForTimeout(700);
  console.log('A lobby visible:', await A.isVisible('#lobbyPanel'), 'status:', await A.textContent('#lanStatus'));
  // change map & bots as host
  await A.selectOption('#lobbyMap', 'redplains'); await A.waitForTimeout(150);
  await A.selectOption('#lobbyBots', '1'); await A.waitForTimeout(150);
  await A.selectOption('#lobbyTeam', '1');
  // Join
  await B.click('#mLan'); await B.waitForTimeout(200);
  await B.fill('#lanName', 'کلاینت'); await B.fill('#lanAddr', 'ws://127.0.0.1:8765');
  await B.click('#lanJoinBtn'); await B.waitForTimeout(900);
  console.log('B lobby visible:', await B.isVisible('#lobbyPanel'), 'list rows:', await B.locator('#lobbyList .prow').count());
  // B selects faction us, team 1, ready
  await B.selectOption('#lobbyFac', 'us'); await B.waitForTimeout(150);
  await B.selectOption('#lobbyTeam', '1'); await B.waitForTimeout(150);
  await B.click('#lobbyReady'); await B.waitForTimeout(400);
  console.log('A sees rows:', await A.locator('#lobbyList .prow').count(), 'A info:', (await A.textContent('#lobbyInfo')).slice(0,80));
  // chat from B
  await B.fill('#lobbyChatInput', 'سلام از کلاینت'); await B.click('#lobbyChatSend'); await B.waitForTimeout(400);
  console.log('A chat has msg:', (await A.textContent('#lobbyChat')).includes('سلام از کلاینت'));
  // host starts
  await A.click('#lobbyStart');
  await A.waitForTimeout(2500);
  const stA = await A.evaluate(() => { const {S,Net} = window.__RF; return { mode:S.mode, net:S.netMode, lp:S.localPlayer, players:S.players.map(p=>({n:p.name,f:p.faction,t:p.team,ai:p.isAI})), units:S.units.filter(u=>u.team===0).length, connected:Net.connected }; });
  const stB = await B.evaluate(() => { const {S,Net} = window.__RF; return { mode:S.mode, net:S.netMode, lp:S.localPlayer, players:S.players.length, units:S.units.filter(u=>u.team===1).length, blds:S.buildings.length, snaps:Net.snapCount, connected:Net.connected }; });
  console.log('A state:', JSON.stringify(stA));
  console.log('B state:', JSON.stringify(stB));
  // B issues move command
  const mv = await B.evaluate(() => {
    const R = window.__RF; const S = R.S; const p = S.players[S.localPlayer];
    const us = S.units.filter(u => u.team === p.id && u.def.range > 0).slice(0, 2);
    window.__mvIds = us.map(u => u.id); window.__mv0 = us.map(u => [u.x, u.z]);
    R.issueCommand({ k: 'move', ids: us.map(u => u.id), x: p.startX + 160, z: p.startZ + 120, am: false });
    return { ids: us.map(u=>u.id), n: us.length };
  });
  await B.waitForTimeout(2200);
  const mvA = await A.evaluate((ids) => { const S = window.__RF.S; return ids.map(id => { const u = S.entMap.get(id); return u ? { st:u.state, x:Math.round(u.x), z:Math.round(u.z) } : null; }); }, mv.ids);
  console.log('move on host:', JSON.stringify(mvA));
  // B builds power plant
  const buildRes = await B.evaluate(() => {
    const R = window.__RF, S = R.S, p = S.players[S.localPlayer];
    const cc = S.buildings.find(b => b.team === p.id && b.type === 'cc');
    // find valid spot locally
    let spot = null;
    for (let ring = 1; ring < 8 && !spot; ring++) for (let a = 0; a < 12; a++) {
      const ang = a/12*Math.PI*2, x = cc.x + Math.cos(ang)*(90+ring*26), z = cc.z + Math.sin(ang)*(90+ring*26);
      if (R.canPlace(p, 'power', x, z).ok) { spot = {x,z}; break; }
    }
    if (!spot) return { err: 'no spot' };
    window.__buildSpot = spot;
    R.issueCommand({ k: 'build', type: 'power', x: spot.x, z: spot.z });
    return spot;
  });
  await B.waitForTimeout(1500);
  const bA = await A.evaluate((spot) => { const S = window.__RF.S; const b = S.buildings.find(b => b.team === 1 && b.type === 'power'); return b ? { ok:true, x:Math.round(b.x), z:Math.round(b.z), spot, prog:+b.progress.toFixed(2) } : { ok:false }; }, buildRes);
  console.log('B build on host:', JSON.stringify(bA));
  // transfer from B to host
  const before = await A.evaluate(() => { const S = window.__RF.S; return { c0: Math.round(S.players[0].credits), c1: Math.round(S.players[1].credits) }; });
  await B.evaluate(() => { window.__RF.issueCommand({ k: 'transfer', to: 0, res: 'credits', amt: 200 }); });
  await B.waitForTimeout(900);
  const after = await A.evaluate(() => { const S = window.__RF.S; return { c0: Math.round(S.players[0].credits), c1: Math.round(S.players[1].credits) }; });
  const afterB = await B.evaluate(() => { const S = window.__RF.S; return { c0: Math.round(S.players[0].credits), c1: Math.round(S.players[1].credits) }; });
  console.log('transfer before:', JSON.stringify(before), 'afterA:', JSON.stringify(after), 'afterB:', JSON.stringify(afterB));
  // snapshot size
  const snapInfo = await A.evaluate(() => { const s = JSON.stringify(window.__RF.buildSnapshot()); return { len: s.length }; });
  console.log('snapshot bytes:', snapInfo.len);
  await A.screenshot({ path:'shot_lan_host.png' });
  await B.screenshot({ path:'shot_lan_client.png' });
  console.log('errors:', errors.length);
} catch (e) { console.log('TEST FAIL', e); }
await browser.close();
relay.kill();
