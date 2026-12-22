import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const relay = spawn('node', ['relay-server.mjs', '8765', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const errors = [];
async function mkPage(name) {
  const ctx = await browser.newContext({ viewport:{width:900, height:560}, hasTouch:true });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type()==='error') { errors.push(name + ': ' + m.text()); console.log('ERR', name, m.text()); } });
  page.on('pageerror', e => { errors.push(name + ': ' + e.message); console.log('PAGEERROR', name, e.message); });
  await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 40000 }); await page.waitForTimeout(250);
  await page.evaluate(() => { __RF.R3.renderer.render = () => {}; }); // keep CPU free for the other pages in software GL
  return page;
}
try {
  const A = await mkPage('A'), B = await mkPage('B'), C = await mkPage('C');
  // Host
  await A.click('#mLan'); await A.waitForTimeout(200);
  await A.fill('#lanName', 'میزبان'); await A.fill('#lanAddr', 'ws://127.0.0.1:8765');
  await A.click('#lanHostBtn'); await A.waitForTimeout(800);
  console.log('A lobby:', await A.isVisible('#lobbyPanel'));
  await A.selectOption('#lobbyMap', 'grandarena'); await A.waitForTimeout(200);
  await A.selectOption('#lobbyBots', '2'); await A.waitForTimeout(200);
  await A.selectOption('#lobbySpawn', '4'); await A.waitForTimeout(200);
  // clients join
  for (const [pg, nm, fac] of [[B, 'کلاینت۱', 'us'], [C, 'کلاینت۲', 'il']]) {
    await pg.click('#mLan'); await pg.waitForTimeout(200);
    await pg.fill('#lanName', nm); await pg.fill('#lanAddr', 'ws://127.0.0.1:8765');
    await pg.click('#lanJoinBtn'); await pg.waitForTimeout(900);
    await pg.selectOption('#lobbyFac', fac); await pg.waitForTimeout(150);
    await pg.selectOption('#lobbyTeam', fac === 'il' ? '2' : '1'); await pg.waitForTimeout(150);
    await pg.click('#lobbyReady'); await pg.waitForTimeout(350);
  }
  console.log('A rows:', await A.locator('#lobbyList .prow').count(), '| spawn options:', await A.locator('#lobbySpawn option').count());
  console.log('A list:', (await A.textContent('#lobbyList')).replace(/\s+/g, ' ').slice(0, 200));
  console.log('A info:', (await A.textContent('#lobbyInfo')).slice(0, 140));
  await A.click('#lobbyStart'); await A.waitForTimeout(2600);
  const infoA = await A.evaluate(() => { const S = __RF.S; return { mode:S.mode, net:S.netMode, players:S.players.map(p => ({ f:p.faction, t:p.team, ai:p.isAI, sp:p.spawnIndex, x:Math.round(p.startX), z:Math.round(p.startZ) })) }; });
  const infoB = await B.evaluate(() => { const S = __RF.S, N = __RF.Net; return { mode:S.mode, net:S.netMode, lp:S.localPlayer, players:S.players.length, snaps:N.snapCount }; });
  const infoC = await C.evaluate(() => { const S = __RF.S, N = __RF.Net; return { mode:S.mode, net:S.netMode, lp:S.localPlayer, players:S.players.length, snaps:N.snapCount }; });
  console.log('A match:', JSON.stringify(infoA));
  console.log('B:', JSON.stringify(infoB), 'C:', JSON.stringify(infoC));
  // host creates an airfield + fighter, orders attackmove -> client should see aircraft with af state
  const air = await A.evaluate(() => {
    const R = __RF, S = R.S, p = S.players[0];
    const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
    const af = R.addBuilding(0, 'airfield', cc.x + 120, cc.z + 40, true, true);
    R.addBuilding(0, 'power', cc.x - 100, cc.z + 60, true, true);
    R.addBuilding(0, 'power', cc.x - 100, cc.z - 10, true, true);
    R.addBuilding(0, 'radar', cc.x + 20, cc.z + 100, true, true);
    p.credits = 9000; p.fuel = 500;
    const f = R.addUnit(0, 'ir_fighter', af.x, af.z, { free: true, homeId: af.id, launch: true });
    R.orderMove([f], cc.x + 400, cc.z + 100, true);
    return f.id;
  });
  await A.waitForTimeout(1500);
  const seen = await B.evaluate((id) => { const S = __RF.S; const u = S.units.find(u => u.id === id); return u ? { af: u.af, y: Math.round(u.y), ammo: u.ammo, x: Math.round(u.x), z: Math.round(u.z), state: u.state } : null; }, air);
  console.log('aircraft on client:', JSON.stringify(seen));
  await A.waitForTimeout(2500);
  const seen2 = await B.evaluate((id) => { const S = __RF.S; const u = S.units.find(u => u.id === id); return u ? { af: u.af, y: Math.round(u.y), x: Math.round(u.x), z: Math.round(u.z) } : null; }, air);
  console.log('aircraft on client later:', JSON.stringify(seen2));
  // client B builds power via command; C transfers credits to B (same team 1? C is team 2) -> C transfers to host? host team 1, C team 2 -> should fail
  const spotB = await B.evaluate(() => {
    const R = __RF, S = R.S, p = S.players[S.localPlayer];
    const cc = S.buildings.find(b => b.team === p.id && b.type === 'cc');
    for (let ring = 1; ring < 8; ring++) for (let a = 0; a < 12; a++) {
      const ang = a/12*Math.PI*2, x = cc.x + Math.cos(ang)*(90+ring*26), z = cc.z + Math.sin(ang)*(90+ring*26);
      if (R.canPlace(p, 'power', x, z).ok) { R.issueCommand({ k: 'build', type: 'power', x, z }); return { x: Math.round(x), z: Math.round(z) }; }
    }
    return null;
  });
  await B.waitForTimeout(700);
  const bOnA = await A.evaluate(() => { const S = __RF.S; const b = S.buildings.find(b => b.team === 1 && b.type === 'power'); return b ? { x: Math.round(b.x), z: Math.round(b.z), built: b.built } : null; });
  console.log('B build spot', JSON.stringify(spotB), 'on host:', JSON.stringify(bOnA));
  // transfer from B (team1) to host (team1)
  const cb = await A.evaluate(() => Math.round(__RF.S.players[0].credits));
  await B.evaluate(() => __RF.issueCommand({ k: 'transfer', to: 0, res: 'credits', amt: 150 }));
  await B.waitForTimeout(800);
  const ca = await A.evaluate(() => Math.round(__RF.S.players[0].credits));
  const cb2 = await A.evaluate(() => Math.round(__RF.S.players[1].credits));
  console.log('transfer host credits:', cb, '->', ca, '| client credits on host:', cb2);
  // snapshot size mid game
  console.log('snapshot bytes:', await A.evaluate(() => JSON.stringify(__RF.buildSnapshot()).length));
  await A.screenshot({ path:'s_lan_host.png' });
  await B.screenshot({ path:'s_lan_client.png' });
  console.log('errors:', errors.length);
} catch (e) { console.log('TEST FAIL', e); }
await browser.close();
relay.kill();
