import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
// ---------- contact links (item 18) ----------
const contact = await page.evaluate(() => {
  const links = [...document.querySelectorAll('[data-contact]')];
  const inMenu = document.querySelectorAll('#menu [data-contact]').length;
  const inHelp = document.querySelectorAll('#help [data-contact]').length;
  const inPause = document.querySelectorAll('#pause [data-contact]').length;
  const a = links[0];
  const rect = a.getBoundingClientRect();
  return { total: links.length, inMenu, inHelp, inPause, href: a.getAttribute('href'), target: a.getAttribute('target'), hasSvg: !!a.querySelector('svg'), text: a.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(rect.height), visible: rect.width > 0 && rect.height > 0, note: !!document.querySelector('.contact-note') };
});
console.log('contact:', JSON.stringify(contact));
// click test: window.open stub
const opened = await page.evaluate(() => { let called = null; const orig = window.open; window.open = (u) => { called = u; return {}; }; document.querySelector('#menu [data-contact]').click(); window.open = orig; return called; });
console.log('contact click opens:', opened);
// ---------- helicopter flight (item 17) ----------
const heli = await page.evaluate(() => {
  const R = __RF;
  R.startMatch({ mapId: 'archipelago', startCredits: 9000, speed: 1, netMode: null, localPlayer: 0,
    players: [ { name:'A', faction:'us', color:'#a05cff', team:1, isAI:false }, { name:'B', faction:'ru', color:'#f2c230', team:2, isAI:false } ] });
  const S = R.S, p = S.players[0]; p.level = 2; p.xp = 200;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  R.addBuilding(0, 'power', cc.x - 100, cc.z + 50, true, true); R.addBuilding(0, 'power', cc.x - 100, cc.z - 20, true, true);
  const af = R.addBuilding(0, 'airfield', cc.x + 60, cc.z - 60, true, true);
  p.credits = 9000; p.fuel = 500;
  const q = R.queueUnit(p, af, 'us_heli');
  af.queue[0].progress = 0.999; R.updateSim(1/30);
  const h = S.units.find(u => u.team === 0 && u.type === 'us_heli');
  const out = { queued: q.ok, spawned: !!h, afAfterSpawn: h.af, altAfterSpawn: +h.alt.toFixed(1), distFromAf: Math.round(Math.hypot(h.x - af.x, h.z - af.z)) };
  // order across the water/rocks: must fly straight (no ground path), keep altitude, bank into turns
  h.yaw = Math.PI; // face away first so the order requires a turn
  R.orderMove([h], cc.x + 420, cc.z - 300, true);
  let minClear = 999, maxBank = 0, pathUsed = false, yawChanges = 0, lastYaw = h.yaw, rtb = false, minAlt = 999;
  for (let i = 0; i < 30 * 8; i++) {
    R.updateSim(1/30);
    const gy = Math.max(R.terrainY(h.x, h.z), 0.7);
    minClear = Math.min(minClear, h.y - gy);
    minAlt = Math.min(minAlt, h.alt || 0);
    maxBank = Math.max(maxBank, Math.abs(h.bank || 0));
    if (h.path) pathUsed = true;
    if (h.af === 'rtb' || h.af === 'rearm' || h.af === 'landed') rtb = true;
    if (Math.abs(h.yaw - lastYaw) > 0.002) { yawChanges++; lastYaw = h.yaw; }
  }
  out.flight = { minClearance: +minClear.toFixed(2), minAlt: +minAlt.toFixed(1), maxBank: +maxBank.toFixed(3), pathUsed, yawChanges, everRTB: rtb, afEnd: h.af, ammo: h.ammo, max: h.ammoMax, stateEnd: h.state };
  // heli does not consume an airfield slot: 4 fighters can still be queued
  let added = 0;
  for (let i = 0; i < 4; i++) { p.fuel = 500; const u = R.addUnit(0, 'us_fighter', af.x, af.z, { free: true, homeId: af.id }); if (u) added++; }
  out.slots = { fightersAdded: added, fifthQueue: R.queueUnit(p, af, 'us_fighter').ok };
  return out;
});
console.log('heli:', JSON.stringify(heli));
console.log('errors', errors.length);
await browser.close();
