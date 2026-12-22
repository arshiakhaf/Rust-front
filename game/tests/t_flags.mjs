import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:1000, height:560} });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForSelector('#loading', { state:'hidden', timeout: 20000 }); await page.waitForTimeout(300);
// build a showcase overlay of flags at several sizes (SVG + canvas painted)
await page.evaluate(() => {
  const R = __RF;
  const d = document.createElement('div'); d.id = 'flagShow';
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#10161e;padding:16px;display:flex;flex-direction:column;gap:14px;color:#fff;font-family:Tahoma;overflow:auto';
  let html = '<div style="font-size:14px;font-weight:800">SVG flags — 180px, 64px, 28px, 16px</div><div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">';
  for (const f of ['ir','us','il','cn','ru']) {
    const svg = R.emblemSVG ? R.emblemSVG(f) : emblemSVG(f);
    html += '<div style="display:flex;flex-direction:column;gap:6px;align-items:center"><div style="width:180px;height:120px;border:1px solid #444;overflow:hidden">' + svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block" ') + '</div>' +
      '<div style="display:flex;gap:6px;align-items:center"><div style="width:64px;height:43px;border:1px solid #444;overflow:hidden">' + svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block" ') + '</div>' +
      '<div style="width:28px;height:19px;border:1px solid #444;overflow:hidden">' + svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block" ') + '</div>' +
      '<div style="width:16px;height:11px;border:1px solid #444;overflow:hidden">' + svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block" ') + '</div></div>' +
      '<div>' + R.FACTIONS[f].name + '</div></div>';
  }
  html += '</div><div style="font-size:14px;font-weight:800">Canvas painter (3D cloth texture source) — 180px</div><div style="display:flex;gap:14px">';
  for (const f of ['ir','us','il','cn','ru']) html += '<canvas id="fc_' + f + '" width="180" height="120" style="border:1px solid #444"></canvas>';
  html += '</div>';
  d.innerHTML = html; document.body.appendChild(d);
  for (const f of ['ir','us','il','cn','ru']) paintFlagCanvas(document.getElementById('fc_' + f).getContext('2d'), f, 180, 120);
});
await page.waitForTimeout(400);
await page.screenshot({ path:'s_flags.png' });
// structural assertions
const res = await page.evaluate(() => {
  const out = {};
  const cnt = (f, tag) => (emblemSVG(f).match(new RegExp('<' + tag, 'g')) || []).length;
  out.us = { redStripes: (emblemSVG('us').match(/fill="#b22234"/g) || []).length, stars: (emblemSVG('us').match(/<circle/g) || []).length, canton: emblemSVG('us').includes('#3c3b6e') };
  out.ir = { green: emblemSVG('ir').includes('#239f40'), white: emblemSVG('ir').includes('#f7f7f2'), red: emblemSVG('ir').includes('#da0000'), emblem: emblemSVG('ir').includes('translate(30 20)') };
  out.il = { stripes: (emblemSVG('il').match(/#0038b8/g) || []).length, triangles: (emblemSVG('il').match(/<path/g) || []).length };
  out.cn = { red: emblemSVG('cn').includes('#de2910'), stars: (emblemSVG('cn').match(/<path/g) || []).length };
  out.ru = { white: emblemSVG('ru').includes('#ffffff'), blue: emblemSVG('ru').includes('#0039a6'), red: emblemSVG('ru').includes('#d52b1e') };
  // HUD flag after match start
  return out;
});
console.log(JSON.stringify(res));
// start a match and check hudFlag + building flags + wheels + coloring
await page.evaluate(() => { const d = document.getElementById('flagShow'); d.remove(); });
await page.click('#mSkirmish'); await page.waitForTimeout(250);
await page.click('#setupStart'); await page.waitForTimeout(1500);
const inGame = await page.evaluate(() => {
  const R = __RF, S = R.S, p = S.players[0];
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const rec = R.R3.entMeshes.get(cc.id);
  // flags animation check
  const z0 = rec.flag ? Math.max.apply(null, Array.from(rec.flag.geo.attributes.position.array).filter((_, i) => i % 3 === 2).map(Math.abs)) : null;
  const tank = R.addUnit(0, 'ir_tank', cc.x + 90, cc.z - 80, { free: true });
  const apc = R.addUnit(0, 'ir_apc', cc.x + 130, cc.z - 80, { free: true });
  const trec = R.R3.entMeshes.get(tank.id) || null;
  // colours
  const pm = R.getProto ? null : null;
  const protos = {};
  for (const f of ['ir','us','il','cn','ru']) {
    const g = R.getProto('tank', R.FACTIONS[f].color, f);
    protos[f] = { hasChildren: g.group.children.length > 0 };
  }
  return { hudFlag: document.getElementById('hudFlag').innerHTML.slice(0, 40), hudFlagHasSvg: document.getElementById('hudFlag').innerHTML.includes('<svg'),
    ccFlag: !!rec.flag, flagBase: rec.flag ? Array.from(rec.flag.base.slice(0, 6)) : null, z0, tankId: tank.id, apcId: apc.id, protos };
});
await page.waitForTimeout(500);
const after = await page.evaluate((ids) => {
  const R = __RF, S = R.S;
  const cc = S.buildings.find(b => b.team === 0 && b.type === 'cc');
  const rec = R.R3.entMeshes.get(cc.id);
  const trec = R.R3.entMeshes.get(ids.tankId), arec = R.R3.entMeshes.get(ids.apcId);
  // move them to test wheel/tread animation
  R.orderMove([S.entMap.get(ids.tankId), S.entMap.get(ids.apcId)], cc.x + 260, cc.z - 80, false);
  for (let i = 0; i < 20; i++) R.updateSim(1/30);
  return { flagAnimated: rec.flag ? Math.abs(Math.max.apply(null, Array.from(rec.flag.geo.attributes.position.array).filter((_, i) => i % 3 === 2).map(Math.abs)) - ids.z0) > 0.05 : false, tankTreads: trec.treads.length, apcWheels: arec.wheels.length };
}, inGame);
await page.waitForTimeout(400);
const motion = await page.evaluate((ids) => {
  const R = __RF;
  const trec = R.R3.entMeshes.get(ids.tankId), arec = R.R3.entMeshes.get(ids.apcId);
  const t = R.S.entMap.get(ids.tankId), a = R.S.entMap.get(ids.apcId);
  return { tankOff: trec.treads[0] ? trec.treads[0].offset.y : null, tankState: t.state, apcSpin: arec.wheels[0] ? arec.wheels[0].rotation.y : null, apcState: a.state };
}, inGame);
console.log('inGame:', JSON.stringify(inGame));
console.log('after:', JSON.stringify(after), 'motion:', JSON.stringify(motion));
// materials: body realistic, accent = faction colour
const mats = await page.evaluate(() => {
  const R = __RF; const out = {};
  for (const f of ['ir','us','il','cn','ru']) {
    const pal = R.R3 && null;
    const g = R.getProto('tank', R.FACTIONS[f].color, f).group;
    const fc = R.FACTIONS[f].color.toLowerCase();
    const s2l = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); const fr = s2l(parseInt(fc.slice(1, 3), 16) / 255), fg = s2l(parseInt(fc.slice(3, 5), 16) / 255), fb = s2l(parseInt(fc.slice(5, 7), 16) / 255);
    let total = 0, nearFaction = 0, bodyDominant = 0; let firstBody = null;
    g.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.color) return;
      const c = o.geometry.attributes.color.array;
      for (let i = 0; i < c.length; i += 3) {
        total++;
        const d = Math.abs(c[i] - fr) + Math.abs(c[i + 1] - fg) + Math.abs(c[i + 2] - fb);
        if (d < 0.12) nearFaction++;
        if (!firstBody) firstBody = [c[i], c[i + 1], c[i + 2]];
      }
    });
    out[f] = { factionColor: fc, verts: total, factionShare: +(nearFaction / total).toFixed(3), hasFactionAccent: nearFaction > 0, bodyIsNotFaction: (Math.abs(firstBody[0] - fr) + Math.abs(firstBody[1] - fg) + Math.abs(firstBody[2] - fb)) > 0.3 };
  }
  return out;
});
console.log('mats:', JSON.stringify(mats));
console.log('errors', errors.length);
await browser.close();
