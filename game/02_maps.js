/* =====================================================================
   بخش ۲: تولید نقشه‌ها (۱۰ نقشهٔ دست‌ساز با هستهٔ رویه‌ای)، پیش‌نمایش، ارتفاع
   ===================================================================== */
const MAP_CACHE = {};

function idxOf(cx, cz) { return cz * GCOLS + cx; }
function cellX(x) { return clamp(Math.floor(x / CELL), 0, GCOLS - 1); }
function cellZ(z) { return clamp(Math.floor(z / CELL), 0, GROWS - 1); }

function makeMap(def) {
  if (MAP_CACHE[def.id]) return MAP_CACHE[def.id];
  const rnd = mulberry32(def.seed * 7919 + 13);
  const terr = new Uint8Array(GN);
  const height = new Float32Array(GN);
  const blocked = new Uint8Array(GN);
  const hScale = def.hills || 2;

  // --- base height noise (hills / dunes) ---
  for (let j = 0; j < GROWS; j++) {
    for (let i = 0; i < GCOLS; i++) {
      const n = hash2(Math.floor(i / 5), Math.floor(j / 5), def.seed) * 0.65 +
                hash2(Math.floor(i / 2), Math.floor(j / 2), def.seed + 7) * 0.35;
      const edge = Math.min(i, GCOLS - 1 - i, j, GROWS - 1 - j);
      const em = edge < 3 ? edge / 3 : 1;
      height[idxOf(i, j)] = LAND_Y + (n - 0.45) * hScale * (0.4 + 0.6 * em);
    }
  }
  function inEllipse(i, j, s, f) {
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
    const dx = (x - s.x) / s.rx, dz = (z - s.y) / s.rz;
    return dx * dx + dz * dz <= (f || 1);
  }
  // --- water ---
  if (def.water) for (const s of def.water) {
    for (let j = 0; j < GROWS; j++) for (let i = 0; i < GCOLS; i++) {
      if (inEllipse(i, j, s)) { terr[idxOf(i, j)] = 1; height[idxOf(i, j)] = -2.4; }
    }
  }
  // --- islands / land shapes ---
  if (def.land) for (const s of def.land) {
    for (let j = 0; j < GROWS; j++) for (let i = 0; i < GCOLS; i++) {
      if (inEllipse(i, j, s)) {
        const k = idxOf(i, j);
        terr[k] = 0;
        const dx = ((i + 0.5) * CELL - s.x) / s.rx, dz = ((j + 0.5) * CELL - s.y) / s.rz;
        const r = Math.sqrt(dx * dx + dz * dz);
        height[k] = LAND_Y + (1 - r) * 1.2 + hash2(i, j, def.seed + 3) * hScale * 0.35;
      }
    }
  }
  // --- bridges / sand bars ---
  function carveLine(x1, z1, x2, z2, w, type, flat) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.ceil(len / (CELL * 0.5)));
    for (let s = 0; s <= steps; s++) {
      const x = lerp(x1, x2, s / steps), z = lerp(z1, z2, s / steps);
      const r = Math.ceil(w / CELL);
      const ci = cellX(x), cj = cellZ(z);
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= GCOLS || j >= GROWS) continue;
        if (Math.hypot((i - ci) * CELL, (j - cj) * CELL) > w) continue;
        const k = idxOf(i, j);
        if (type !== null && (terr[k] === 1 || terr[k] === 0)) terr[k] = type;
        if (flat) height[k] = LAND_Y;
      }
    }
  }
  if (def.bridges) for (const b of def.bridges) carveLine(b[0], b[1], b[2], b[3], b[4], 0, true);
  // --- urban districts ---
  if (def.urban) for (const u of def.urban) {
    const i0 = cellX(u.x), i1 = cellX(u.x + u.w), j0 = cellZ(u.y), j1 = cellZ(u.y + u.h);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (i < 1 || j < 1 || i >= GCOLS - 1 || j >= GROWS - 1) continue;
      const k = idxOf(i, j);
      if (terr[k] === 1) continue;
      const isRoad = ((i - i0) % 4 === 0) || ((j - j0) % 4 === 0);
      terr[k] = isRoad ? 3 : 4;
      height[k] = LAND_Y + (isRoad ? 0 : 0.1);
    }
  }
  // --- roads ---
  if (def.roads) for (const r of def.roads) carveLine(r[0], r[1], r[2], r[3], 26, 3, true);
  // --- rocks / mountains ---
  if (def.rocks) for (const rc of def.rocks) {
    for (let n = 0; n < (rc.n || 4); n++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * rc.r;
      const x = rc.x + Math.cos(a) * d, z = rc.y + Math.sin(a) * d;
      const rr = (rc.r * 0.34) * (0.6 + rnd() * 0.6);
      const ci = cellX(x), cj = cellZ(z), cr = Math.ceil(rr / CELL);
      for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 1 || j < 1 || i >= GCOLS - 1 || j >= GROWS - 1) continue;
        if (Math.hypot(di * CELL, dj * CELL) > rr) continue;
        const k = idxOf(i, j);
        if (terr[k] === 1) continue;
        terr[k] = 2;
        height[k] = Math.max(height[k], LAND_Y + 5 + rnd() * 12 + rr * 0.08);
      }
    }
  }
  // --- carve helper: force land & flatten ---
  function carve(x, z, r) {
    const ci = cellX(x), cj = cellZ(z), cr = Math.ceil(r / CELL);
    for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 1 || j < 1 || i >= GCOLS - 1 || j >= GROWS - 1) continue;
      const d = Math.hypot(di * CELL, dj * CELL);
      if (d > r) continue;
      const k = idxOf(i, j);
      if (terr[k] === 1 || terr[k] === 2 || d < r * 0.8) { terr[k] = 0; }
      if (d < r * 0.9) height[k] = LAND_Y;
    }
  }
  // --- bases ---
  const bases = def.bases.map(b => ({ x: b[0], z: b[1] }));
  for (const b of bases) carve(b.x, b.z, BASE_CLEAR_R);
  // --- ore & oil lists ---
  const oreDefs = (def.ore || []).slice();
  const oilDefs = (def.oil || []).slice();
  // auto resource near each base (towards map centre, alternating side)
  for (let bi = 0; bi < bases.length; bi++) {
    const b = bases[bi];
    const ang = Math.atan2(WORLD_H / 2 - b.z, WORLD_W / 2 - b.x);
    const side = (bi % 2 === 0) ? 0.62 : -0.62;
    const ox = clamp(b.x + Math.cos(ang + side) * 270, 80, WORLD_W - 80);
    const oz = clamp(b.z + Math.sin(ang + side) * 270, 80, WORLD_H - 80);
    oreDefs.push([ox, oz, 60]);
    const ox2 = clamp(b.x + Math.cos(ang - side * 0.9) * 390, 80, WORLD_W - 80);
    const oz2 = clamp(b.z + Math.sin(ang - side * 0.9) * 390, 80, WORLD_H - 80);
    oreDefs.push([ox2, oz2, 50]);
  }
  const ores = [], oils = [];
  for (const o of oreDefs) {
    const [x, z, r] = o;
    carve(x, z, r * 0.75);
    const max = Math.round((1000 + r * 16) * (def.oreRich || 1));
    ores.push({ x, z, r, credits: max, max, cells: [] });
  }
  for (const o of oilDefs) {
    const x = o[0], z = o[1];
    carve(x, z, 46);
    if (!oils.some(q => dist(q.x, q.z, x, z) < 60)) oils.push({ x, z });
  }
  // --- ensure no duplicate/overlapping ore ---
  for (let a = ores.length - 1; a >= 0; a--) {
    for (let b = 0; b < a; b++) {
      if (dist(ores[a].x, ores[a].z, ores[b].x, ores[b].z) < 70) { ores.splice(a, 1); break; }
    }
  }
  // --- smoothing pass (land only) ---
  const h2 = new Float32Array(height);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 1; j < GROWS - 1; j++) for (let i = 1; i < GCOLS - 1; i++) {
      const k = idxOf(i, j);
      if (terr[k] === 1) continue;
      if (terr[k] === 2) { continue; }
      let sum = 0, cnt = 0, wet = false;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const kk = idxOf(i + di, j + dj);
        if (terr[kk] === 2) continue;
        if (terr[kk] === 1) { wet = true; continue; }
        sum += height[kk]; cnt++;
      }
      let v = cnt ? sum / cnt : height[k];
      if (wet) v = Math.min(v, 0.9);
      h2[k] = clamp(v, 0.7, 26);
    }
    height.set(h2);
  }
  // --- blocked static ---
  for (let k = 0; k < GN; k++) blocked[k] = (terr[k] === 1 || terr[k] === 2) ? 1 : 0;
  // --- decor ---
  const decor = { trees: [], rocks: [], blocks: [] };
  const nearBase = (x, z, r) => bases.some(b => dist2(b.x, b.z, x, z) < r * r);
  for (let j = 1; j < GROWS - 1; j++) for (let i = 1; i < GCOLS - 1; i++) {
    const k = idxOf(i, j);
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
    const hv = hash2(i, j, def.seed + 31);
    if (terr[k] === 4) {
      if (hv < 0.82 && !nearBase(x, z, 110)) {
        // keep a small plaza free in the very centre
        if (!(Math.abs(x - WORLD_W / 2) < 70 && Math.abs(z - WORLD_H / 2) < 70)) {
          decor.blocks.push({ x: x + (hv - 0.4) * 8, z: z + (hash2(i, j, 5) - 0.5) * 8, h: 6 + hv * 22, w: 18 + hv * 8, ruined: hv < 0.28 });
          blocked[k] = 1;
        }
      }
    } else if (terr[k] === 0) {
      const dens = def.trees || 0;
      if (dens > 0 && hv < dens * 0.42 && !nearBase(x, z, 250) && hash2(i, j, 77) < 0.7) {
        decor.trees.push({ x: x + (hv - 0.5) * 18, z: z + (hash2(i, j, 9) - 0.5) * 18, s: 0.75 + hash2(i, j, 12) * 0.7, palm: (def.theme === 'coast' || def.theme === 'island') && hash2(i, j, 15) < 0.55 });
      } else if (hv > 0.94 && !nearBase(x, z, 200)) {
        decor.rocks.push({ x: x + (hv - 0.5) * 20, z: z + (hash2(i, j, 19) - 0.5) * 20, s: 0.6 + hash2(i, j, 21) * 0.9 });
      }
    }
  }
  // ore crystal decor positions
  for (const o of ores) {
    const n = Math.max(4, Math.round(o.r / 9));
    o.crystals = [];
    for (let c = 0; c < n; c++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * o.r * 0.72;
      o.crystals.push({ x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d, s: 0.8 + rnd() * 1.3 });
    }
    // mark cells inside ore for minimap
    const cr = Math.ceil(o.r / CELL);
    const ci = cellX(o.x), cj = cellZ(o.z);
    for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= GCOLS || j >= GROWS) continue;
      if (Math.hypot(di * CELL, dj * CELL) <= o.r * 0.75) o.cells.push(idxOf(i, j));
    }
  }

  // ---- forest clusters (dense tree groups) ----
  for (const fo of (def.forests || [])) {
    const [fx, fz, fr, fn] = fo;
    for (let n = 0; n < fn; n++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * fr;
      const x = clamp(fx + Math.cos(a) * d, 30, WORLD_W - 30), z = clamp(fz + Math.sin(a) * d, 30, WORLD_H - 30);
      const k = idxOf(cellX(x), cellZ(z));
      if (terr[k] !== 0) continue;
      if (nearBase(x, z, 230)) continue;
      decor.trees.push({ x, z, s: 0.85 + rnd() * 0.75, palm: (def.theme === 'coast' || def.theme === 'island') && rnd() < 0.35 });
    }
  }
  // ---- designed set pieces (non-blocking landmark decor: hangars, docks, silos, bunkers, ruins…) ----
  decor.pieces = [];
  for (const pc of (def.pieces || [])) {
    const [type, x, z, rot] = pc;
    const k = idxOf(cellX(x), cellZ(z));
    if (terr[k] === 1 || terr[k] === 2) continue;
    if (nearBase(x, z, 150)) continue;
    if (ores.some(o => dist(o.x, o.z, x, z) < o.r + 26)) continue;
    if (oils.some(o => dist(o.x, o.z, x, z) < 44)) continue;
    // make set pieces solid obstacles (pathfinding blocked, units pushed out)
    const PR = { hangar: 15, tower: 5, silo: 7, tankbig: 10, container: 6, crate: 2.4, bunker: 7, ruin: 8, house: 7, crane: 4, dock: 12, wall: 9 };
    const pr = PR[type] || 6;
    const cr = Math.ceil(pr / CELL), ci = cellX(x), cj = cellZ(z);
    for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
      const ii = ci + di, jj = cj + dj;
      if (ii < 1 || jj < 1 || ii >= GCOLS - 1 || jj >= GROWS - 1) continue;
      const kk = idxOf(ii, jj);
      if (terr[kk] === 1 || terr[kk] === 2) continue;
      if (Math.hypot(di * CELL, dj * CELL) > pr) continue;
      blocked[kk] = 1;
    }
    decor.pieces.push({ type, x, z, rot: rot || 0 });
  }

  const M = {
    def, id: def.id, name: def.name, themeKey: def.theme, theme: THEMES[def.theme],
    cols: GCOLS, rows: GROWS, terr, height, blocked, bases, ores, oils, decor,
    hScale,
    terrAt(x, z) { return terr[idxOf(cellX(x), cellZ(z))]; },
    heightAt(x, z) {
      const gx = clamp(x / CELL - 0.5, 0, GCOLS - 1.001), gz = clamp(z / CELL - 0.5, 0, GROWS - 1.001);
      const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
      const k = idxOf(i, j);
      const a = height[k], b = height[k + 1], c = height[k + GCOLS], d = height[k + GCOLS + 1];
      return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
    },
  };
  MAP_CACHE[def.id] = M;
  return M;
}

function getMapDef(id) { return MAPS.find(m => m.id === id) || MAPS[0]; }

// --- minimap / preview drawing ---
function drawMapImage(ctx, M, w, h, opts) {
  opts = opts || {};
  const sx = w / GCOLS, sz = h / GROWS;
  const th = M.theme;
  for (let j = 0; j < GROWS; j++) for (let i = 0; i < GCOLS; i++) {
    const t = M.terr[idxOf(i, j)];
    let r, g, b;
    if (t === 1) { r = 24; g = 84; b = 132; }
    else if (t === 2) { r = 96; g = 88; b = 80; }
    else if (t === 3) { r = 78; g = 74; b = 66; }
    else if (t === 4) { r = 92; g = 88; b = 82; }
    else {
      const hgt = M.height[idxOf(i, j)];
      const f = clamp((hgt - 1) / 5, 0, 1);
      r = Math.round((th.ground[0] * (0.8 + f * 0.35)) * 255);
      g = Math.round((th.ground[1] * (0.8 + f * 0.35)) * 255);
      b = Math.round((th.ground[2] * (0.8 + f * 0.35)) * 255);
    }
    ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
    ctx.fillRect(Math.floor(i * sx), Math.floor(j * sz), Math.ceil(sx), Math.ceil(sz));
  }
  // ore
  for (const o of M.ores) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(o.x / WORLD_W * w, o.z / WORLD_H * h, Math.max(2, o.r / WORLD_W * w), 0, TAU); ctx.fill();
  }
  // oil
  for (const o of M.oils) {
    ctx.fillStyle = '#101010'; ctx.strokeStyle = '#ff9d5c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(o.x / WORLD_W * w, o.z / WORLD_H * h, Math.max(2, 9 / WORLD_W * w), 0, TAU); ctx.fill(); ctx.stroke();
  }
  // bases
  for (let i = 0; i < M.bases.length; i++) {
    const b = M.bases[i];
    ctx.fillStyle = opts.baseColors ? (opts.baseColors[i] || '#fff') : '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(b.x / WORLD_W * w, b.z / WORLD_H * h, Math.max(3, 22 / WORLD_W * w), 0, TAU); ctx.fill(); ctx.stroke();
  }
}

function makeMapPreview(def, w, h) {
  const c = document.createElement('canvas');
  c.width = w || 160; c.height = h || 120;
  drawMapImage(c.getContext('2d'), makeMap(def), c.width, c.height);
  return c;
}

// --- cached base render + spawn-point overlay for the setup preview ---
const MAP_BASE_CACHE = {};
function getMapBase(def, w, h) {
  const key = def.id + '|' + w + 'x' + h;
  if (!MAP_BASE_CACHE[key]) {
    const M = makeMap(def);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    drawMapImage(ctx, M, w, h, {});
    const sx = w / WORLD_W, sz = h / WORLD_H;
    ctx.save();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = '#d9d2c0'; ctx.lineWidth = Math.max(1, w / 300);
    for (const r of (def.roads || [])) {
      ctx.setLineDash([w / 90, w / 110]);
      ctx.beginPath(); ctx.moveTo(r[0] * sx, r[1] * sz); ctx.lineTo(r[2] * sx, r[3] * sz); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const o of M.oils) {
      const g = ctx.createRadialGradient(o.x * sx, o.z * sz, 0, o.x * sx, o.z * sz, w / 26);
      g.addColorStop(0, 'rgba(10,8,6,.75)'); g.addColorStop(1, 'rgba(10,8,6,0)');
      ctx.globalAlpha = 0.7; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x * sx, o.z * sz, w / 26, 0, TAU); ctx.fill();
    }
    ctx.restore();
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(0,0,0,.18)'); grd.addColorStop(.4, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
    MAP_BASE_CACHE[key] = c;
  }
  return MAP_BASE_CACHE[key];
}

// markers: array of { idx, color, label, self } — draws numbered spawn pins
function drawMapPreview(canvas, def, markers, highlightIdx) {
  const M = makeMap(def);
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const base = getMapBase(def, w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(base, 0, 0, w, h);
  const sx = w / WORLD_W, sz = h / WORLD_H;
  const byIdx = {};
  for (const mk of (markers || [])) byIdx[mk.idx] = mk;
  const R = Math.max(11, w / 26);
  for (let i = 0; i < M.bases.length; i++) {
    const b = M.bases[i], mk = byIdx[i];
    const x = b.x * sx, y = b.z * sz;
    ctx.beginPath(); ctx.arc(x, y, R + 4, 0, TAU);
    ctx.fillStyle = mk ? hexA(mk.color, 0.22) : 'rgba(0,0,0,.28)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU);
    ctx.fillStyle = mk ? mk.color : 'rgba(12,18,26,.78)';
    ctx.fill();
    ctx.lineWidth = mk && mk.self ? Math.max(2.5, R / 5) : 1.6;
    ctx.strokeStyle = mk && mk.self ? '#ffffff' : 'rgba(255,255,255,.55)';
    ctx.stroke();
    if (mk && mk.self) { ctx.beginPath(); ctx.arc(x, y, R + 5, 0, TAU); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(R * 1.15) + 'px Tahoma, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(fa(i + 1), x, y + 1);
    if (mk && mk.self) {
      ctx.font = '900 ' + Math.round(R * 0.72) + 'px Tahoma, sans-serif';
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 3;
      ctx.strokeText('شما', x, y - R - 9); ctx.fillText('شما', x, y - R - 9);
    } else if (mk) {
      ctx.font = '700 ' + Math.round(R * 0.62) + 'px Tahoma, sans-serif';
      ctx.fillStyle = '#e9edf2'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 3;
      ctx.strokeText(mk.label || '', x, y + R + 9); ctx.fillText(mk.label || '', x, y + R + 9);
    }
  }
}
