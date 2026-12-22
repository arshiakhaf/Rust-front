/* =====================================================================
   بخش ۴: هستهٔ شبیه‌سازی — وضعیت بازی، مسیریابی، موجودیت‌ها، اقتصاد
   ===================================================================== */
const S = {
  mode: 'menu', paused: false, speed: 1, time: 0, localPlayer: 0, localTeam: 1,
  mapId: 'gulf', M: null, players: [], units: [], buildings: [], projectiles: [],
  nextId: 1, fx: [], timers: [], selection: [], selectedB: 0,
  placeMode: null, abilityMode: null, modeTag: 'normal', // 'normal' | 'attackmove'
  blockCount: new Int16Array(GN),
  entMap: new Map(),
  fogVis: new Uint8Array(GN), fogExp: new Uint8Array(GN), fogT: 0, fogCanvas: null, fogCtx: null, fogTex: null,
  reconZones: [],
  winnerTeam: -1, over: false, overAt: 0, checkT: 0,
  netMode: null, isHost: false, localNetId: 0,
  config: null, shake: 0, stats: null, fogEnabled: true,
  lastWarn: {}, snapT: 0, ambientT: 0, harvesterHintT: 0,
  netFx: [], lastNetFxT: 0,
};

const ALL_UNIT_KEYS = Object.keys(UNITS);
const ALL_BLD_KEYS = Object.keys(BUILDINGS);
const UNIT_IDX = {}, BLD_IDX = {};
ALL_UNIT_KEYS.forEach((k, i) => UNIT_IDX[k] = i);
ALL_BLD_KEYS.forEach((k, i) => BLD_IDX[k] = i);

function addFx(e) { if (S.fx.length < 160) S.fx.push(e); }
function getPlayer(id) { return S.players[id]; }
function findEnt(id) { return S.entMap.get(id) || null; }
function isAliveEnt(e) { return !!e && e.hp > 0; }

function bldName(faction, type) {
  const f = FACTIONS[faction], d = BUILDINGS[type];
  if (type === 'bank') return f.bankName;
  if (type === 'power') return f.powerName;
  if (type === 'refinery') return f.refineryName;
  if (type === 'cc') return f.ccName;
  return d.name;
}
function bldDesc(faction, type) {
  const f = FACTIONS[faction], d = BUILDINGS[type];
  if (type === 'bank') return d.desc + ' (' + f.bankName + ')';
  return d.desc;
}

// =====================================================================
// Pathfinding (A* on grid, 8-directional)
// =====================================================================
const pfG = new Float32Array(GN), pfF = new Float32Array(GN), pfCame = new Int32Array(GN);
const pfOpen = new Int32Array(GN * 4), pfOpenF = new Float32Array(GN * 4);
let pfOpenN = 0;

function pfPush(node, f) {
  let i = pfOpenN++;
  pfOpen[i] = node; pfOpenF[i] = f;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (pfOpenF[p] <= pfOpenF[i]) break;
    const tn = pfOpen[p], tf = pfOpenF[p];
    pfOpen[p] = pfOpen[i]; pfOpenF[p] = pfOpenF[i];
    pfOpen[i] = tn; pfOpenF[i] = tf;
    i = p;
  }
}
function pfPop() {
  const top = pfOpen[0];
  pfOpenN--;
  if (pfOpenN > 0) {
    pfOpen[0] = pfOpen[pfOpenN]; pfOpenF[0] = pfOpenF[pfOpenN];
    let i = 0;
    for (;;) {
      let l = i * 2 + 1, r = l + 1, m = i;
      if (l < pfOpenN && pfOpenF[l] < pfOpenF[m]) m = l;
      if (r < pfOpenN && pfOpenF[r] < pfOpenF[m]) m = r;
      if (m === i) break;
      const tn = pfOpen[m], tf = pfOpenF[m];
      pfOpen[m] = pfOpen[i]; pfOpenF[m] = pfOpenF[i];
      pfOpen[i] = tn; pfOpenF[i] = tf;
      i = m;
    }
  }
  return top;
}

function cellBlockedFor(i, j, amph) {
  if (i < 0 || j < 0 || i >= GCOLS || j >= GROWS) return true;
  const k = idxOf(i, j);
  const t = S.M.terr[k];
  if (t === 2) return true;
  if (t === 1 && !amph) return true;
  if (S.blockCount[k] > 0) return true;
  return false;
}
function isBlockedAt(x, z, amph) { return cellBlockedFor(cellX(x), cellZ(z), amph); }

function nearestFreeCell(i, j, amph, maxRing) {
  if (!cellBlockedFor(i, j, amph)) return { i, j };
  for (let r = 1; r <= (maxRing || 8); r++) {
    let best = null, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
      const ni = i + di, nj = j + dj;
      if (cellBlockedFor(ni, nj, amph)) continue;
      const d = di * di + dj * dj;
      if (d < bd) { bd = d; best = { i: ni, j: nj }; }
    }
    if (best) return best;
  }
  return null;
}

function findPath(sx, sz, tx, tz, amph) {
  const si = cellX(sx), sj = cellZ(sz);
  let ti = cellX(tx), tj = cellZ(tz);
  let s = { i: si, j: sj }, g = { i: ti, j: tj };
  if (cellBlockedFor(s.i, s.j, amph)) { const f = nearestFreeCell(si, sj, amph, 6); if (!f) return null; s = f; }
  if (cellBlockedFor(g.i, g.j, amph)) { const f = nearestFreeCell(ti, tj, amph, 8); if (!f) return null; g = f; }
  const startK = idxOf(s.i, s.j), goalK = idxOf(g.i, g.j);
  if (startK === goalK) return [{ x: tx, z: tz }];
  pfG.fill(1e9); pfF.fill(1e9); pfCame.fill(-1);
  pfOpenN = 0;
  pfG[startK] = 0; pfF[startK] = 0;
  pfPush(startK, 0);
  const closed = pfClosed; closed.fill(0);
  let found = false, iter = 0;
  while (pfOpenN > 0 && iter++ < 9000) {
    const cur = pfPop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goalK) { found = true; break; }
    const ci = cur % GCOLS, cj = (cur / GCOLS) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (di === 0 && dj === 0) continue;
      const ni = ci + di, nj = cj + dj;
      if (cellBlockedFor(ni, nj, amph)) continue;
      if (di !== 0 && dj !== 0) {
        if (cellBlockedFor(ci + di, cj, amph) || cellBlockedFor(ci, cj + dj, amph)) continue;
      }
      const nk = idxOf(ni, nj);
      if (closed[nk]) continue;
      const step = (di !== 0 && dj !== 0) ? 1.4142 : 1;
      const ng = pfG[cur] + step;
      if (ng < pfG[nk]) {
        pfG[nk] = ng; pfCame[nk] = cur;
        const dx = Math.abs(ni - g.i), dz = Math.abs(nj - g.j);
        const h = (dx + dz) + (1.4142 - 2) * Math.min(dx, dz);
        const f = ng + h * 1.05;
        pfF[nk] = f;
        if (pfOpenN < pfOpen.length - 1) pfPush(nk, f);
      }
    }
  }
  if (!found) return null;
  const pts = [];
  let k = goalK;
  let guard = 0;
  while (k !== -1 && k !== startK && guard++ < 5000) {
    pts.push({ x: ((k % GCOLS) + 0.5) * CELL, z: (((k / GCOLS) | 0) + 0.5) * CELL });
    k = pfCame[k];
  }
  pts.reverse();
  if (pts.length === 0) return [{ x: tx, z: tz }];
  // if exact target is free and close to goal cell, use exact target as last waypoint
  const last = pts[pts.length - 1];
  if (!cellBlockedFor(cellX(tx), cellZ(tz), amph) && dist(last.x, last.z, tx, tz) < CELL * 1.6) {
    last.x = tx; last.z = tz;
  }
  return pts;
}
const pfClosed = new Uint8Array(GN);

// =====================================================================
// Entities
// =====================================================================
function recalcPower(p) {
  let prod = 0, use = 0;
  for (const b of S.buildings) {
    if (b.team !== p.id || !b.built) continue;
    const pw = b.def.power || 0;
    if (pw > 0) prod += pw * (pw === 30 ? 1 : (FACTIONS[p.faction].powerBonus || 1));
    else use += -pw;
  }
  p.powerProd = Math.round(prod); p.powerUse = Math.round(use);
  p.powerOk = p.powerProd >= p.powerUse;
}

function hasBuilding(p, type, builtOnly) {
  for (const b of S.buildings) {
    if (b.team === p.id && b.type === type && (!builtOnly || b.built)) return true;
  }
  return false;
}
function hasBuildingTeam(team, type, builtOnly) {
  for (const b of S.buildings) {
    if (b.team === team && b.type === type && (!builtOnly || b.built)) return true;
  }
  return false;
}
function countBuilding(p, type) {
  let n = 0;
  for (const b of S.buildings) if (b.team === p.id && b.type === type) n++;
  return n;
}

function markBuilding(b, delta) {
  const r = b.def.radius * 0.86;
  const ci = cellX(b.x), cj = cellZ(b.z), cr = Math.ceil(r / CELL);
  for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= GCOLS || j >= GROWS) continue;
    if (Math.hypot(di * CELL, dj * CELL) <= r) S.blockCount[idxOf(i, j)] += delta;
  }
}

function addBuilding(team, type, x, z, complete, free) {
  const p = S.players[team], def = BUILDINGS[type];
  if (!p) return null;
  if (!free && p.credits < def.cost) return null;
  if (!free) { p.credits -= def.cost; }
  const b = {
    id: S.nextId++, kind: 'b', team, type, def, x, z, y: 0, yaw: 0, turretYaw: 0, dishYaw: 0,
    hp: complete ? def.hp : def.hp * 0.2, maxHp: def.hp, built: !!complete,
    progress: complete ? 1 : 0, builders: 0, paid: free ? 0 : def.cost, queue: [], cd: 0, targetId: 0, scanT: rand(0, 0.3),
    incomeAcc: 0, name: bldName(p.faction, type), smokeT: rand(0, 1.5), totalTime: def.time, bornT: S.time,
    lastHitT: 0, animT: rand(0, 6),
  };
  S.buildings.push(b); S.entMap.set(b.id, b);
  markBuilding(b, 1);
  // push any ground units standing inside the new footprint out to the nearest free cell
  for (const u of S.units) {
    if (u.air || u.hp <= 0) continue;
    const rr = def.radius * 0.86 + u.def.radius + 2;
    if (dist2(u.x, u.z, x, z) < rr * rr) {
      const ang = Math.atan2(u.z - z, u.x - x) || Math.random() * TAU;
      for (let ring = 1; ring <= 6; ring++) {
        const nx = clamp(x + Math.cos(ang) * (rr + ring * 14), 30, WORLD_W - 30), nz = clamp(z + Math.sin(ang) * (rr + ring * 14), 30, WORLD_H - 30);
        if (!isBlockedAt(nx, nz, !!u.amph)) { u.x = nx; u.z = nz; u.path = null; u.gx = undefined; break; }
      }
    }
  }
  if (complete) {
    p.stats.built++;
    if (type === 'cc') recalcPower(p);
    if (def.superBld) p.abilCd.super = SUPERWEAPONS[p.faction].charge;
  }
  return b;
}

function addUnit(team, type, x, z, opts) {
  const p = S.players[team], def = UNITS[type];
  if (!p || !def) return null;
  opts = opts || {};
  if (!opts.free && p.credits < def.cost) return null;
  if (!opts.free) p.credits -= def.cost;
  const u = {
    id: S.nextId++, kind: 'u', team, type, def, x, z, y: 0, yaw: opts.yaw || 0,
    hp: def.hp, maxHp: def.hp, state: 'idle', path: null, pi: 0, tx: x, tz: z,
    targetId: 0, cd: rand(0, 0.4), scanT: rand(0, 0.3), cargo: 0, oreId: -1,
    amph: !!def.amph, air: !!def.air, speed: def.speed, moveT: 0, stuckT: 0, lastX: x, lastZ: z,
    unloadT: 0, expire: opts.expire || 0, temp: !!opts.temp, am: false, retargetT: 0,
    vision: def.vision, turretYaw: opts.yaw || 0, rotorT: rand(0, 6), spawnT: S.time,
    autoOre: false, noFuelWarn: 0, yawGoal: opts.yaw || 0, bobT: rand(0, 6),
    // --- aircraft fields ---
    homeId: opts.homeId || 0, alt: 0, bank: 0, pitch: 0, ammo: 0, ammoMax: 0, af: '',
    rearmT: 0, order: null, passT: 0, passDir: 0, passX: 0, passZ: 0, loiterT: 0, loiterA: 0,
    dropT: 0, gunT: 0, trailT: 0, speedNow: 0, retTarget: 0, landX: 0, landZ: 0,
    burstLeft: 0, recoil: 0, buildId: 0,
  };
  if (def.cat === 'air') {
    const ap = AIR[def.arch] || null;
    if (ap) { u.ammoMax = ap.ammo; u.ammo = ap.ammo; u.af = 'landed'; u.alt = 1.2; }
    else if (def.arch === 'heli') { u.ammoMax = HELI.ammo; u.ammo = HELI.ammo; u.af = 'hover'; u.alt = 17; }
    if (!u.homeId) {
      let best = null, bd = 1e12;
      for (const b of S.buildings) {
        if (b.team !== team || !b.built) continue;
        const d = dist2(b.x, b.z, x, z) * (b.type === 'airfield' ? 0.2 : 1);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) u.homeId = best.id;
    }
    const home = u.homeId ? findEnt(u.homeId) : null;
    if (ap) {
      if (opts.launch && home) {
        const sp = airParkSpot(u, home);
        u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw;
        u.af = 'takeoff'; u.alt = 1.4; u.speedNow = ap.speed * 0.55;
      } else if (home) {
        const sp = airParkSpot(u, home);
        u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw; u.af = 'landed'; u.alt = 1.1;
      }
      if (def.kamikaze) { u.ammo = 1; u.ammoMax = 1; }
    } else if (def.arch === 'heli') {
      // helicopters hover next to the airfield right after being built and never occupy a parking slot
      u.af = 'hover'; u.alt = 17; u.ammo = HELI.ammo; u.ammoMax = HELI.ammo;
      if (opts.launch && home) { const ang = (u.id % 4) * Math.PI / 2 + 0.6; u.x = home.x + Math.cos(ang) * 60; u.z = home.z + Math.sin(ang) * 60; u.yaw = ang; }
    }
  }
  S.units.push(u); S.entMap.set(u.id, u);
  if (u.air) updateUnitPos(u);
  return u;
}

function removeEntity(e) {
  if (!e || e.dead) return;
  e.dead = true; e.hp = 0;
  S.entMap.delete(e.id);
  if (e.kind === 'b') {
    markBuilding(e, -1);
    e._assigned = false;
    if (!e.built) for (const u of S.units) if (u.buildId === e.id) { u.buildId = 0; u.state = 'idle'; u.path = null; }
    if (S.selection.includes(e.id)) S.selection = S.selection.filter(id => id !== e.id);
    if (S.selectedB === e.id) S.selectedB = 0;
  } else {
    if (S.selection.includes(e.id)) S.selection = S.selection.filter(id => id !== e.id);
  }
}

// Height of the *rendered* terrain mesh (bilinear over the 96x72 mesh grid) so ground units sit exactly on it.
function terrainY(x, z) {
  const M = S.M;
  if (!M) return LAND_Y;
  if (!M._meshH) {
    const sx = 96, sz = 72, arr = new Float32Array((sx + 1) * (sz + 1));
    for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) arr[j * (sx + 1) + i] = M.heightAt(i / sx * WORLD_W, j / sz * WORLD_H);
    M._meshH = arr; M._meshSX = sx; M._meshSZ = sz;
  }
  const gx = clamp(x / WORLD_W, 0, 0.9999) * M._meshSX, gz = clamp(z / WORLD_H, 0, 0.9999) * M._meshSZ;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, W = M._meshSX + 1, a = M._meshH;
  const h00 = a[j * W + i], h10 = a[j * W + i + 1], h01 = a[(j + 1) * W + i], h11 = a[(j + 1) * W + i + 1];
  return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
}
function terrainSlope(x, z, dx, dz) {
  const h0 = terrainY(x, z);
  const h1 = terrainY(x + dx * 8, z + dz * 8);
  return Math.abs(h1 - h0) / 8;
}
function updateUnitPos(u) {
  const M = S.M;
  const baseY = terrainY(u.x, u.z);
  if (u.air) {
    const gy = Math.max(baseY, WATER_Y);
    if (u.alt === undefined || u.alt <= 0) u.alt = u.def.arch === 'heli' ? 17 : 26;
    if (u.def.arch === 'heli' && u.af !== 'landed') u.alt = Math.max(13, u.alt);
    u.y = gy + u.alt + (u.def.arch === 'heli' ? Math.sin((S.time + u.bobT) * 2.2) * 0.6 : 0);
  } else u.y = Math.max(baseY, WATER_Y - 0.25);
}

// =====================================================================
// Placement rules
// =====================================================================
function distToOwnBuilding(p, x, z, maxD) {
  let best = maxD;
  for (const b of S.buildings) {
    if (b.team !== p.id) continue;
    const d = dist(b.x, b.z, x, z);
    if (d < best) best = d;
  }
  return best;
}

function canPlace(p, type, x, z, silent) {
  const def = BUILDINGS[type], r = def.radius;
  if (x < r + 14 || z < r + 14 || x > WORLD_W - r - 14 || z > WORLD_H - r - 14) return { ok: false, reason: 'بیرون از میدان نبرد' };
  if (distToOwnBuilding(p, x, z, BUILD_RANGE + 1) > BUILD_RANGE) return { ok: false, reason: 'بیرون از شعاع ساخت (نزدیک ساختمان‌های خودی بسازید)' };
  const ci = cellX(x), cj = cellZ(z), cr = Math.ceil((r * 0.86) / CELL);
  for (let dj = -cr; dj <= cr; dj++) for (let di = -cr; di <= cr; di++) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= GCOLS || j >= GROWS) return { ok: false, reason: 'بیرون از میدان نبرد' };
    if (Math.hypot(di * CELL, dj * CELL) > r * 0.86) continue;
    const k = idxOf(i, j);
    if (S.M.blocked[k] || S.blockCount[k] > 0) return { ok: false, reason: 'زمین اشغال شده یا ناهموار است' };
  }
  for (const o of S.M.ores) if (dist(o.x, o.z, x, z) < o.r * 0.7 + r * 0.7) return { ok: false, reason: 'روی ذخیرهٔ طلا نمی‌توان ساخت' };
  for (const o of S.M.oils) if (dist(o.x, o.z, x, z) < r + 18) return { ok: false, reason: 'فاصله از چاه نفت کم است' };
  return { ok: true, reason: '' };
}

function placeBuilding(p, type, x, z, complete, free) {
  const def = BUILDINGS[type];
  if (!free) {
    if (p.credits < def.cost) return { ok: false, reason: 'اعتبار کافی نیست' };
    const chk = canPlace(p, type, x, z);
    if (!chk.ok) return chk;
  }
  const b = addBuilding(p.id, type, x, z, !!complete, true);
  if (!b) return { ok: false, reason: 'ناممکن' };
  sfx('place');
  addFx({ type: 'smoke', x, z, y: terrainY(x, z) + 1, s: 2.2 });
  return { ok: true, b };
}

// =====================================================================
// Builder dispatch (bulldozer walks to the site and constructs it)
// =====================================================================
function siteNeedsBuilder(b) { return b && !b.built && b.hp > 0 && !b.dead; }
function pickNextSite(p, x, z) {
  let best = null, bd = 1e12;
  for (const b of S.buildings) {
    if (b.team !== p.id || !siteNeedsBuilder(b)) continue;
    if (b._assigned) continue;
    const d = dist2(x, z, b.x, b.z);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function assignBuilder(p, b) {
  // choose an idle dozer nearest to the site; if none, any dozer will finish its current site first
  let best = null, bd = 1e12;
  for (const u of S.units) {
    if (u.team !== p.id || u.def.arch !== 'dozer' || u.hp <= 0 || u.dead) continue;
    const busy = u.buildId && siteNeedsBuilder(findEnt(u.buildId));
    const d = dist2(u.x, u.z, b.x, b.z) + (busy ? 1e9 : 0);
    if (d < bd) { bd = d; best = u; }
  }
  if (best && !(best.buildId && siteNeedsBuilder(findEnt(best.buildId)))) {
    best.buildId = b.id; best.state = 'build'; best.path = null; best.targetId = 0; best.gx = undefined; best.am = false;
    b._assigned = true;
  }
}

// =====================================================================
// Production
// =====================================================================
const LEVEL_XP = [0, 110, 320];   // xp needed for level 1, 2, 3
function prereqOk(p, type) {
  const def = BUILDINGS[type];
  for (const rq of (def.prereq || [])) if (!hasBuilding(p, rq, true)) return false;
  if (def.tier && (p.level || 1) < def.tier) return false;
  if (def.superBld && countBuilding(p, 'super') > 0) return false;
  return true;
}
function unitUnlocked(p, key) {
  const d = UNITS[key];
  if (!d) return false;
  if (d.requires && !hasBuilding(p, d.requires, true)) return false;
  if (d.tier && (p.level || 1) < d.tier) return false;
  return true;
}
function levelOf(xp) { return xp >= LEVEL_XP[2] ? 3 : (xp >= LEVEL_XP[1] ? 2 : 1); }
function addXp(p, amt) {
  if (!p || p.level >= 3) { if (p) p.xp += amt; return; }
  p.xp += amt;
  const nl = levelOf(p.xp);
  if (nl > (p.level || 1)) {
    p.level = nl;
    if (p.id === S.localPlayer) {
      if (typeof toast === 'function') toast(nl === 3 ? 'سطح ۳! ساختمان سوپرواپن باز شد' : 'سطح ۲! رادار، پدافند و نیروهای پیشرفته باز شد', 'ok');
      if (typeof sfx === 'function') sfx('built');
    }
  }
}
function prodSpeed(p, b) {
  const f = FACTIONS[p.faction];
  let m = (f.prodBonus || 1) * (p.powerOk ? 1 : 0.25);
  if (p.isAI) m *= DIFFS[p.ai.diff].prod;
  if (b && b.type === 'airfield') m *= 1;
  return m;
}
function queueUnit(p, b, key) {
  if (!b || !b.built) return { ok: false, reason: 'ساختمان آماده نیست' };
  const d = UNITS[key];
  if (!d) return { ok: false, reason: 'نامعتبر' };
  if (!unitUnlocked(p, key)) return { ok: false, reason: 'نیازمند رادار' };
  if (b.queue.length >= 5) return { ok: false, reason: 'صف ساخت پر است' };
  if (p.credits < d.cost) return { ok: false, reason: 'اعتبار کافی نیست' };
  if (d.cat !== 'inf' && p.fuel <= 0) return { ok: false, reason: 'سوخت ندارید! پالایشگاه کنار نفت بسازید' };
  // airfield capacity: at most 4 fixed-wing aircraft per airfield (helicopters don't use a slot)
  if (b.type === 'airfield' && d.cat === 'air' && d.arch !== 'heli') {
    const parked = S.units.filter(u => u.team === b.team && u.homeId === b.id && u.air && u.def.arch !== 'heli' && !u.temp && u.hp > 0).length;
    const queued = b.queue.filter(q => UNITS[q.type].cat === 'air' && UNITS[q.type].arch !== 'heli').length;
    if (parked + queued >= 4) return { ok: false, reason: 'فرودگاه پر است (حداکثر ۴ هواپیما)' };
  }
  const total = S.units.filter(u => u.team === p.id).length;
  if (total + b.queue.length >= MAX_UNITS_PER_TEAM) return { ok: false, reason: 'حداکثر نیروها' };
  p.credits -= d.cost;
  b.queue.push({ type: key, progress: 0, time: d.time, paid: d.cost });
  return { ok: true };
}

// Choose WHICH building will produce a unit:
// - if the player has selected one specific producer building, production comes ONLY from it;
// - otherwise (bottom bar, nothing selected) it is distributed round-robin: the producer with the
//   shortest queue wins, ties go to the OLDEST built one (so 4 tanks across 4 factories = 1 each).
function pickProducer(p, needType, explicitB) {
  const cands = S.buildings.filter(b => b.team === p.id && b.built && b.type === needType);
  if (!cands.length) return null;
  if (explicitB) {
    const b = findEnt(explicitB);
    if (b && b.kind === 'b' && b.team === p.id && b.built && b.type === needType) return b;
  }
  cands.sort((a, b2) => (a.queue.length - b2.queue.length) || ((a.bornT || 0) - (b2.bornT || 0)) || (a.id - b2.id));
  return cands[0];
}

// Sell a finished own building back: refund 50% of what was paid (queued units are refunded in full).
// The command centre can never be sold.
function sellBuilding(p, b) {
  if (!b || b.kind !== 'b' || b.team !== p.id || !b.built || b.type === 'cc' || b.dead) return { ok: false };
  let refund = Math.round((b.paid || b.def.cost) * 0.5);
  for (const q of b.queue) refund += (q.paid || 0);
  b.queue = [];
  if (refund > 0) addCredits(p, refund);
  addFx({ type: 'smoke', x: b.x, z: b.z, y: terrainY(b.x, b.z) + 1, s: 2.0 });
  addFx({ type: 'ring', x: b.x, z: b.z, r: b.def.radius + 14, color: '#ffd166' });
  removeEntity(b);
  recalcPower(p);
  return { ok: true, refund };
}

function findSpawnPos(b, radius) {
  const r = (radius || 16) + b.def.radius * 0.5;
  for (let ring = 0; ring < 7; ring++) {
    const rr = r + ring * 16;
    const n = 10 + ring * 4;
    const off = Math.random() * TAU;
    for (let a = 0; a < n; a++) {
      const ang = off + (a / n) * TAU;
      const x = clamp(b.x + Math.cos(ang) * rr, 40, WORLD_W - 40);
      const z = clamp(b.z + Math.sin(ang) * rr, 40, WORLD_H - 40);
      if (isBlockedAt(x, z, false)) continue;
      // avoid overlapping units too closely
      let ok = true;
      for (const u of S.units) { if (!u.air && dist2(u.x, u.z, x, z) < 18 * 18) { ok = false; break; } }
      if (ok) return { x, z };
    }
  }
  return { x: b.x + r, z: b.z };
}

function spawnProduced(b) {
  const p = S.players[b.team];
  const item = b.queue[0];
  const d = UNITS[item.type];
  let x, z;
  if (d.air) { x = b.x; z = b.z; }
  else { const sp = findSpawnPos(b, d.radius + 4); x = sp.x; z = sp.z; }
  const u = addUnit(p.id, item.type, x, z, { free: true, homeId: d.air ? b.id : 0, launch: !!d.air && !d.kamikaze });
  if (u && d.arch === 'heli') { const ang = (u.id % 4) * Math.PI / 2 + 0.6; u.x = b.x + Math.cos(ang) * 62; u.z = b.z + Math.sin(ang) * 62; updateUnitPos(u); }
  if (u) {
    // default facing outward from base centre
    const cc = S.buildings.find(q => q.team === p.id && q.type === 'cc');
    if (cc) u.yaw = Math.atan2(z - cc.z, x - cc.x);
    if (item.type === 'harvester') { u.autoOre = true; }
    if (b.team === S.localPlayer && !p.isAI) { sfx('ready'); }
    if (d.cat === 'air' && b.type === 'airfield') addFx({ type: 'smoke', x: b.x, z: b.z, y: S.M.heightAt(x, z) + 1, s: 1.4 });
  }
  b.queue.shift();
}

// =====================================================================
// Fog of war
// =====================================================================
function markVision(team, x, z, radius) {
  const r = radius, r2 = r * r;
  const i0 = clamp(cellX(x - r), 0, GCOLS - 1), i1 = clamp(cellX(x + r), 0, GCOLS - 1);
  const j0 = clamp(cellZ(z - r), 0, GROWS - 1), j1 = clamp(cellZ(z + r), 0, GROWS - 1);
  for (let j = j0; j <= j1; j++) {
    const cz = (j + 0.5) * CELL;
    for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * CELL;
      if (dist2(cx, cz, x, z) <= r2) {
        const k = idxOf(i, j);
        S.fogVis[k] = 1; S.fogExp[k] = 1;
      }
    }
  }
}
function recomputeFog() {
  if (!S.M) return;
  const p = S.players[S.localPlayer];
  if (!p) return;
  S.fogVis.fill(0);
  const team = p.team;
  for (const u of S.units) {
    if (u.hp > 0 && S.players[u.team] && S.players[u.team].team === team) markVision(team, u.x, u.z, u.def.vision);
  }
  for (const b of S.buildings) {
    if (b.hp > 0 && S.players[b.team] && S.players[b.team].team === team) markVision(team, b.x, b.z, b.built ? b.def.vision : b.def.vision * 0.6);
  }
  for (const rz of S.reconZones) {
    if (rz.team === team) markVision(team, rz.x, rz.z, rz.r);
  }
  updateFogCanvas();
}
function fogAt(x, z) {
  const k = idxOf(cellX(x), cellZ(z));
  return S.fogVis[k] ? 2 : (S.fogExp[k] ? 1 : 0);
}
function isVisible(x, z) { return S.fogVis[idxOf(cellX(x), cellZ(z))] === 1; }
function isExplored(x, z) { return S.fogExp[idxOf(cellX(x), cellZ(z))] === 1; }

function updateFogCanvas() {
  if (!S.fogCanvas) return;
  const ctx = S.fogCtx;
  const W = S.fogCanvas.width, H = S.fogCanvas.height;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  // bilinear up-sampling of the 80x60 visibility/explored grids -> smooth fog edges
  for (let y = 0; y < H; y++) {
    const gy = (y + 0.5) / H * FOGR - 0.5;
    const j0 = Math.floor(gy), fy = gy - j0;
    for (let x = 0; x < W; x++) {
      const gx = (x + 0.5) / W * FOGC - 0.5;
      const i0 = Math.floor(gx), fx = gx - i0;
      let vis = 0, exp = 0;
      for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) {
        const ii = clamp(i0 + di, 0, FOGC - 1), jj = clamp(j0 + dj, 0, FOGR - 1);
        const w = (di ? fx : 1 - fx) * (dj ? fy : 1 - fy);
        const k = jj * FOGC + ii;
        if (S.fogVis[k]) vis += w;
        if (S.fogExp[k]) exp += w;
      }
      const o = (y * W + x) * 4;
      d[o] = 7; d[o + 1] = 11; d[o + 2] = 20;
      // visible = clear, explored-but-not-visible = lightly dimmed, unexplored = soft dark veil
      const a = 1 - clamp(vis, 0, 1);
      const maxA = 0.34 + 0.32 * (1 - clamp(exp, 0, 1));
      d[o + 3] = Math.round(255 * a * maxA);
    }
  }
  ctx.putImageData(img, 0, 0);
  if (S.fogTex) S.fogTex.needsUpdate = true;
}

