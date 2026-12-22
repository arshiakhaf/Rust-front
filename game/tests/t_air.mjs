import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:1280, height:800} });
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')); });
await page.goto(FILE); await page.waitForTimeout(1700);
const res = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'redplains', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0], e = S.players[1];
  p.level = 2; p.xp = 150;
  // airfield near player base
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const af = R.addBuilding(0, 'airfield', cc.x + 110, cc.z - 30, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z - 60, true, true);
  R.addBuilding(0, 'radar', cc.x + 40, cc.z - 80, true, true);
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 10, true, true);
  p.credits = 9000; p.fuel = 500;
  // enemy target building ~ 500 units away
  const eb = R.addBuilding(1, 'cc', cc.x + 600, cc.z - 250, true, true);
  R.addBuilding(1, 'power', cc.x + 660, cc.z - 250, true, true);
  // train one of each fixed wing + heli
  const log = {};
  const types = ['us_fighter', 'us_bomber', 'us_drone', 'us_heli'];
  const units = {};
  for (const t of types) {
    p.credits = 9000; p.fuel = 500;
    const q = R.queueUnit(p, af, t);
    if (!q.ok) { log[t] = 'queuefail:' + q.reason; continue; }
    af.queue[0].progress = 0.999;
    R.updateSim(1/30);
    const u = S.units.find(x => x.team === 0 && x.type === t);
    units[t] = u;
    log[t] = u ? { af: u.af, alt: +u.alt.toFixed(1), ammo: u.ammo } : 'nos';
  }
  // order all to attack-move near enemy base
  const arr = Object.values(units).filter(Boolean);
  R.orderMove(arr, eb.x - 60, eb.z + 30, true);
  const hist = {};
  for (const t of types) hist[t] = [];
  let seen = {};
  for (let i = 0; i < 30 * 40; i++) {
    R.updateSim(1/30);
    for (const t of types) {
      const u = units[t]; if (!u) continue;
      const st = u.af || u.state;
      const h = hist[t];
      if (!h.length || h[h.length - 1] !== st) h.push(st);
    }
    if (S.over) break;
  }
  const out = { log, hist, hpAfter: {}, ammo: {}, ebHp: Math.round(eb.hp), ebDead: eb.dead || eb.hp <= 0 };
  for (const t of types) { const u = units[t]; if (u) { out.hpAfter[t] = u.hp > 0 ? Math.round(u.hp) : 0; out.ammo[t] = u.ammo; out.afEnd = u.af; } }
  // test order attack specific target for fighter (relaunch cycle)
  const f = units['us_fighter'];
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log('errors', errors.length);
await browser.close();
