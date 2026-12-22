/* =====================================================================
   بخش ۵: به‌روزرسانی شبیه‌سازی — اقتصاد، تولید، نبرد، توانایی‌ها، هوش مصنوعی
   ===================================================================== */
function angLerp(a, b, t) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}
function addCredits(p, amt) {
  if (p.isAI && p.ai) amt *= DIFFS[p.ai.diff].income;
  p.credits += amt; p.stats.earned += amt;
}

function nearestOre(x, z, p, skip) {
  let best = null, bd = 1e12;
  for (const o of S.M.ores) {
    if (o.credits <= 0.5) continue;
    if (skip && skip.includes(o.id)) continue;
    const d = dist2(x, z, o.x, o.z);
    // slight preference for ore closer to own base
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
function nearestDepot(x, z, p) {
  let best = null, bd = 1e12;
  for (const b of S.buildings) {
    if (b.team !== p.id || !b.built) continue;
    if (b.type !== 'refinery' && b.type !== 'cc') continue;
    const d = dist2(x, z, b.x, b.z) * (b.type === 'refinery' ? 0.85 : 1);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function unitCanOperate(u, p) { return u.def.cat === 'inf' || !p.fuelLow; }

function canHit(att, tgt) {
  const d = att.def;
  if (!(d.range > 0)) return false;
  const tAir = tgt.kind === 'u' && tgt.air;
  if (d.airOnly && !tAir) return false;
  if (tAir && !d.canHitAir) return false;
  return true;
}

function tryAcquire(att, p, radius, isB) {
  let best = null, bs = radius * radius;
  for (const o of S.units) {
    if (o.team === att.team || o.hp <= 0 || o.dead) continue;
    const dd = dist2(att.x, att.z, o.x, o.z);
    if (dd > bs * 1.2) continue;
    if (!canHit(att, o)) continue;
    // focus fire: wounded targets are preferred when within reach
    const sc = dd * (o.hp < o.maxHp * 0.38 ? 0.55 : 1);
    if (sc < bs) { bs = sc; best = o; }
  }
  for (const o of S.buildings) {
    if (o.team === att.team || o.hp <= 0 || o.dead) continue;
    const dd = dist2(att.x, att.z, o.x, o.z);
    if (dd > bs * 1.2) continue;
    if (!canHit(att, o)) continue;
    if (dd < bs) { bs = dd; best = o; }
  }
  return best;
}

function stepToward(u, dt, tx, tz) {
  const M = S.M;
  if (u.air) {
    // aircraft/helicopters fly straight over terrain, water and obstacles — never ground pathfinding
    const dd = Math.hypot(tx - u.x, tz - u.z);
    u.path = null;
    if (dd < 8) { u.bank = lerp(u.bank || 0, 0, Math.min(1, dt * 4)); u.pitch = lerp(u.pitch || 0, 0, Math.min(1, dt * 3)); return true; }
    const sp = u.speed * 1.12, step = Math.min(dd, sp * dt);
    const yawTo = Math.atan2(tx - u.x, tz - u.z);
    const turn = angDiff(u.yaw, yawTo);
    u.yaw = angLerp(u.yaw, yawTo, Math.min(1, dt * 6));
    // smooth banking into turns + slight nose-down when cruising (helicopters)
    u.bank = lerp(u.bank || 0, clamp(turn * 1.1, -0.5, 0.5), Math.min(1, dt * 4));
    u.pitch = lerp(u.pitch || 0, 0.1, Math.min(1, dt * 3));
    u.x = clamp(u.x + (tx - u.x) / dd * step, 20, WORLD_W - 20);
    u.z = clamp(u.z + (tz - u.z) / dd * step, 20, WORLD_H - 20);
    return dd - step < 10;
  }
  if (!u.path && u.noPathUntil && S.time < u.noPathUntil) return false;
  const goalChanged = u.gx === undefined || dist2(u.gx, u.gz, tx, tz) > 42 * 42;
  if (!u.path || goalChanged || u.repath) {
    u.path = findPath(u.x, u.z, tx, tz, !!u.amph);
    u.pi = 0; u.gx = tx; u.gz = tz; u.repath = false;
    u.stuckT = 0; u.lastX = u.x; u.lastZ = u.z;
    if (!u.path) { u.noPathUntil = S.time + 0.9; return true; }
  }
  if (!u.path || u.path.length === 0) {
    // no route found (water / rocks / blocked) — stop instead of walking through obstacles
    return true;
  }
  let wp = u.path[u.pi];
  if (!wp) { u.path = null; return true; }
  let ddx = wp.x - u.x, ddz = wp.z - u.z, dd = Math.hypot(ddx, ddz);
  if (dd < 12) {
    u.pi++;
    if (u.pi >= u.path.length) {
      u.path = null;
      return Math.hypot(tx - u.x, tz - u.z) < 22;
    }
    wp = u.path[u.pi]; ddx = wp.x - u.x; ddz = wp.z - u.z; dd = Math.hypot(ddx, ddz);
  }
  const sp = u.speed * (u.jammed ? 0.72 : 1) * (M.terrAt(u.x, u.z) === 3 ? 1.12 : 1) * (M.terrAt(u.x, u.z) === 1 ? 0.85 : 1);
  const step = Math.min(dd, sp * dt);
  const yawTo = Math.atan2(ddx, ddz);
  u.yaw = angLerp(u.yaw, yawTo, Math.min(1, dt * 9));
  const px = u.x, pz = u.z;
  u.x = clamp(u.x + ddx / dd * step, 16, WORLD_W - 16);
  u.z = clamp(u.z + ddz / dd * step, 16, WORLD_H - 16);
  if (cellBlockedFor(cellX(u.x), cellZ(u.z), !!u.amph)) { u.x = px; u.z = pz; u.repath = true; }
  u.stuckT += dt;
  if (u.stuckT > 1.1) {
    if (dist2(u.x, u.z, u.lastX, u.lastZ) < 12 * 12) u.repath = true;
    u.lastX = u.x; u.lastZ = u.z; u.stuckT = 0;
  }
  return false;
}

function updateHarvester(u, dt, p) {
  if (u.state === 'harvest') {
    if (!u.skip) u.skip = [];
    let ore = u.oreId >= 0 ? S.M.ores[u.oreId] : null;
    if (!ore || ore.credits <= 0) {
      ore = nearestOre(u.x, u.z, p, u.skip);
      if (!ore) { u.state = 'idle'; return; }
      u.oreId = ore.id;
    }
    const dd = dist(u.x, u.z, ore.x, ore.z);
    if (dd <= ore.r * 0.6 + 14) { u.state = 'mining'; u.path = null; }
    else if (stepToward(u, dt, ore.x, ore.z)) {
      // unreachable ore (e.g. on another island): skip it and try the next one
      if (!u.skip.includes(ore.id)) u.skip.push(ore.id);
      u.oreId = -1; u.path = null;
      if (u.skip.length > 8) { u.skip = []; u.state = 'idle'; }
    }
  } else if (u.state === 'mining') {
    const ore = S.M.ores[u.oreId];
    if (!ore || ore.credits <= 0) { u.state = 'return'; u.path = null; return; }
    const take = Math.min(HARVEST_RATE * dt, ore.credits, HARVEST_CAP - u.cargo);
    u.cargo += take; ore.credits -= take; p.stats.mined += take;
    if (u.cargo >= HARVEST_CAP - 0.01) { u.state = 'return'; u.path = null; u.skip = []; }
    if (Math.random() < dt * 5) addFx({ type: 'mine', x: u.x + rand(-9, 9), z: u.z + rand(-9, 9), y: terrainY(u.x, u.z) + 1.2 });
  } else if (u.state === 'return') {
    const dep = nearestDepot(u.x, u.z, p);
    if (!dep) { u.state = 'idle'; return; }
    if (dist(u.x, u.z, dep.x, dep.z) <= dep.def.radius + 22) {
      u.state = 'unload'; u.unloadT = 0.8; u.path = null; u.depotId = dep.id;
    } else if (stepToward(u, dt, dep.x, dep.z)) { u.state = 'idle'; u.autoOre = false; }
  } else if (u.state === 'unload') {
    u.unloadT -= dt;
    if (u.unloadT <= 0) {
      addCredits(p, u.cargo);
      u.cargo = 0; u.state = 'harvest'; u.oreId = -1; u.path = null;
      if (u.team === S.localPlayer) sfx('unload');
    }
  }
}

function updateUnit(u, dt, p) {
  if (u.hp <= 0 || u.dead) return;
  const d = u.def;
  u.cd -= dt; u.scanT -= dt;
  if (u.expire) {
    u.expire -= dt;
    if (u.expire <= 0) { killEntity(u, -1, true); return; }
  }
  if (!unitCanOperate(u, p)) {
    // out of fuel: ground vehicles are immobilized but keep their orders and can still
    // fight from a standstill; they resume moving automatically once fuel returns.
    if (!u.noFuelWarn || S.time - u.noFuelWarn > 8) { u.noFuelWarn = S.time; }
    if (d.range > 0 && !u.air) {
      let tgt2 = u.targetId ? findEnt(u.targetId) : null;
      if (tgt2 && (tgt2.hp <= 0 || tgt2.dead || tgt2.team === u.team)) { tgt2 = null; u.targetId = 0; }
      if (!tgt2 && u.scanT <= 0) { u.scanT = 0.4; tgt2 = tryAcquire(u, p, d.range + 12, false); if (tgt2) u.targetId = tgt2.id; }
      if (tgt2) {
        const rng2 = d.range + (tgt2.def.radius || 0) * 0.75;
        if (dist(u.x, u.z, tgt2.x, tgt2.z) <= rng2) {
          aimUnit(u, tgt2, dt, true);
          if (u.cd <= 0 && turretAligned(u, tgt2)) { fireFrom(u, tgt2, false); unitFireCd(u, d); }
        }
      }
    }
    updateUnitPos(u); return;
  }
  if (u.air) {
    if (u.def.arch !== 'heli') { updateFixedWing(u, dt, p); updateUnitPos(u); return; }
    if (heliDockTick(u, dt, p)) { updateUnitPos(u); return; } // RTB to airfield for reload+repair
  }
  let tgt = u.targetId ? findEnt(u.targetId) : null;
  if (tgt && (tgt.hp <= 0 || tgt.dead || tgt.team === u.team)) { tgt = null; u.targetId = 0; }

  if (u.state === 'harvest' || u.state === 'mining' || u.state === 'return' || u.state === 'unload') {
    updateHarvester(u, dt, p); updateUnitPos(u); return;
  }
  // EW jamming state (refreshed ~1/s): enemy جنگ الکترونیک nearby slows us and our fire rate
  u.ewT = (u.ewT || 0) - dt;
  if (u.ewT <= 0) {
    u.ewT = 1;
    u.jammed = false;
    for (const e of S.units) {
      if (e.team === u.team || e.hp <= 0 || e.def.arch !== 'ew') continue;
      if (dist2(e.x, e.z, u.x, u.z) < 280 * 280) { u.jammed = true; break; }
    }
  }
  // repair unit: drives to the most damaged own building and slowly repairs it (3%/s)
  if (u.def.arch === 'repair') {
    if (u.state === 'repair') {
      const b = u.repairId ? findEnt(u.repairId) : null;
      if (!b || b.team !== u.team || b.hp <= 0 || b.dead || b.hp >= b.maxHp - 0.5) {
        u.repairId = 0; u.state = 'idle'; u.path = null;
      } else {
        const rr = (b.def.radius || 30) + 26;
        if (dist(u.x, u.z, b.x, b.z) <= rr) {
          b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.03 * dt);
          if (b.hp < b.maxHp && Math.random() < dt * 3) {
            addFx({ type: 'spark', x: b.x + rand(-b.def.radius, b.def.radius) * 0.6, y: terrainY(b.x, b.z) + 10, z: b.z + rand(-b.def.radius, b.def.radius) * 0.6, s: 1 });
            sfx('repair', b.x, b.z);
          }
          updateUnitPos(u); return;
        }
        stepToward(u, dt, b.x, b.z);
        updateUnitPos(u); return;
      }
    }
    if (u.state === 'idle') {
      let best = null, bs = 1e12;
      for (const b of S.buildings) {
        if (b.team !== u.team || !b.built || b.hp <= 0 || b.hp >= b.maxHp - 0.5) continue;
        const dd = dist2(u.x, u.z, b.x, b.z);
        if (dd < bs) { bs = dd; best = b; }
      }
      if (best) { u.repairId = best.id; u.state = 'repair'; u.path = null; }
    }
  }
  if (u.state === 'attack') {
    if (!tgt) {
      if (u.am && u.tx !== undefined) { u.state = 'attackmove'; u.path = null; }
      else { u.state = 'idle'; }
      updateUnitPos(u); return;
    }
    const rng = d.range + (tgt.def.radius || 0) * 0.75;
    const dd = dist(u.x, u.z, tgt.x, tgt.z);
    if (dd <= rng) {
      u.path = null;
      aimUnit(u, tgt, dt, true);
      if (u.cd <= 0 && turretAligned(u, tgt)) {
        fireFrom(u, tgt, false); unitFireCd(u, d);
        if (u.def.arch === 'heli' && u.ammo > 0) u.ammo--;
      }
    } else {
      stepToward(u, dt, tgt.x, tgt.z);
      if (d.range > 0 && dd <= d.range * 1.35 && turretedArch(u.def.arch)) aimUnit(u, tgt, dt, false);
    }
    updateUnitPos(u); return;
  }

  if (u.state === 'move' || u.state === 'attackmove') {
    if (u.state === 'attackmove' && d.range > 0) {
      if (!tgt && u.scanT <= 0) {
        u.scanT = 0.4;
        tgt = tryAcquire(u, p, Math.max(d.vision, d.range) + 25, false);
        if (tgt) u.targetId = tgt.id;
      }
      if (tgt) {
        const rng = d.range + (tgt.def.radius || 0) * 0.75;
        if (dist(u.x, u.z, tgt.x, tgt.z) <= rng) {
          u.state = 'attack'; u.am = true; u.path = null; updateUnitPos(u); return;
        }
        // chase target
        if (stepToward(u, dt, tgt.x, tgt.z)) { u.path = null; }
        updateUnitPos(u); return;
      }
    }
    // fire on the move: keep driving toward the destination, but swing the turret onto any target in range
    if (d.range > 0 && u.def.cat === 'veh' && turretedArch(u.def.arch)) {
      if (!tgt && u.scanT <= 0) {
        u.scanT = 0.35;
        tgt = tryAcquire(u, p, d.range + 10, false);
        if (tgt) u.targetId = tgt.id;
      }
      if (tgt) {
        const rng = d.range + (tgt.def.radius || 0) * 0.75;
        if (dist(u.x, u.z, tgt.x, tgt.z) <= rng) {
          aimUnit(u, tgt, dt, false);
          if (u.cd <= 0 && turretAligned(u, tgt)) { fireFrom(u, tgt, false); u.cd = d.cd * rand(0.92, 1.08); }
        }
      }
    }
    if (stepToward(u, dt, u.tx, u.tz)) {
      u.path = null;
      u.state = u.am ? 'attackmove' : 'idle';
    }
    updateUnitPos(u); return;
  }

  // idle
  if (d.range > 0) {
    if (!tgt && u.scanT <= 0) {
      u.scanT = 0.32 + Math.random() * 0.12;
      tgt = tryAcquire(u, p, d.range + 12, false);
      if (tgt) { u.targetId = tgt.id; u.state = 'attack'; u.am = false; }
    } else if (tgt) {
      const rng = d.range + (tgt.def.radius || 0) * 0.75;
      if (dist(u.x, u.z, tgt.x, tgt.z) <= rng) {
        aimUnit(u, tgt, dt, true);
        if (u.cd <= 0 && turretAligned(u, tgt)) { fireFrom(u, tgt, false); unitFireCd(u, d); if (u.def.arch === 'heli' && u.ammo > 0) u.ammo--; }
      } else { u.state = 'attack'; u.am = false; }
    }
  }
  if (u.autoOre && d.arch === 'harvester' && u.state === 'idle') { u.state = 'harvest'; u.oreId = -1; }
  // no target: turret eases back to the hull heading
  if (!tgt && u.turretYaw !== undefined) u.turretYaw = angLerp(u.turretYaw, u.yaw, Math.min(1, dt * 3));
  updateUnitPos(u);
}

// =====================================================================
// Combat
// =====================================================================
// burst-fire cadence: multi-shot salvos with a short gap, then the full reload
function unitFireCd(u, d) {
  const jm = u.jammed ? 1.6 : 1; // EW jamming slows the fire rate by ~35%
  if (u.burstLeft > 0) { u.burstLeft--; u.cd = (d.burstGap || 0.1) * rand(0.9, 1.1) * jm; }
  else { u.burstLeft = (d.burst || 1) - 1; u.cd = d.cd * rand(0.92, 1.08) * jm; }
  u.recoil = 1;
}
// ---------- aiming helpers ----------
const TURRETED = { tank: 1, apc: 1, arty: 1, aa: 1, boat: 1, heli: 1, sam: 1, ew: 1 };
function turretedArch(a) { return !!TURRETED[a]; }
// Muzzle offsets (forward along the barrel / hull) and heights above the unit origin.
const MUZZLE = {
  tank: [15.5, 9.4], apc: [5.2, 10.0], arty: [10.5, 14.5], aa: [8.0, 14.0], sam: [7.0, 13.0], boat: [8.5, 6.2], ew: [0, 9],
  harvester: [10.5, 6.5], heli: [6.4, 2.4], fighter: [9.0, 2.2], bomber: [3.0, 2.0], drone: [4.5, 1.2],
  inf1: [5.6, 6.4], inf2: [6.6, 7.6], inf3: [6.4, 6.6],
  turret: [15.5, 10.6], cc: [10, 14], power: [10, 10], refinery: [10, 10], bank: [10, 10], barracks: [10, 10], factory: [10, 10], airfield: [10, 10], radar: [10, 10],
};
function unitAimYaw(u) { return (u.turretYaw !== undefined) ? u.turretYaw : u.yaw; }
function aimUnit(u, tgt, dt, turnBody) {
  const yawTo = Math.atan2(tgt.x - u.x, tgt.z - u.z);
  if (turretedArch(u.def.arch)) {
    if (u.turretYaw === undefined) u.turretYaw = u.yaw;
    u.turretYaw = angLerp(u.turretYaw, yawTo, Math.min(1, dt * (u.def.turnRate || 8)));
    // slow body turn only when standing still (hull can't turn while moving)
    if (turnBody && u.state !== 'move' && u.state !== 'attackmove') u.yaw = angLerp(u.yaw, yawTo, Math.min(1, dt * 2.2));
  } else {
    u.yaw = angLerp(u.yaw, yawTo, Math.min(1, dt * 10));
    u.turretYaw = u.yaw;
  }
}
function turretAligned(u, tgt) {
  const yawTo = Math.atan2(tgt.x - u.x, tgt.z - u.z);
  const aim = unitAimYaw(u);
  let d = (yawTo - aim) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
  return Math.abs(d) < 0.32;
}

// weapon class per archetype
function weaponClass(arch) {
  switch (arch) {
    case 'tank': return 'ap';
    case 'apc': return 'mg';
    case 'arty': return 'mlrs';
    case 'aa': return 'flakmissile';
    case 'sam': return 'sam';
    case 'boat': return 'naval';
    case 'fighter': return 'rocket';
    case 'heli': return 'rocket';
    case 'bomber': return 'bomb';
    case 'drone': return 'warhead';
    case 'ew': return 'pulse';
    case 'turret': return 'autocannon';
    default: return 'bullet';
  }
}
function projectileKindFor(wc) {
  switch (wc) {
    case 'ap': return 'shell';
    case 'mg': return 'mg';
    case 'mlrs': return 'mlrs';
    case 'flakmissile': return 'flak';
    case 'sam': return 'sam';
    case 'naval': return 'naval';
    case 'rocket': return 'rocket';
    case 'bomb': return 'bomb';
    case 'warhead': return 'warhead';
    case 'pulse': return 'pulse';
    case 'autocannon': return 'autocannon';
    default: return 'bullet';
  }
}

function spawnProjectile(o) {
  const pr = {
    id: S.nextId++, team: o.team, x: o.x, y: o.y, z: o.z, sx: o.x, sy: o.y, sz: o.z, px: o.x, py: o.y, pz: o.z,
    vx: Math.sin(o.aimYaw || 0) * (o.speed || 500), vy: 0, vz: Math.cos(o.aimYaw || 0) * (o.speed || 500),
    targetId: o.target ? o.target.id : 0, tx: o.tx, ty: o.ty, tz: o.tz,
    speed: o.speed || 500, dmg: o.dmg || 10, splash: o.splash || 0, kind: o.kind || 'bullet',
    srcType: o.srcType || '', missile: !!o.missile, homing: !!o.homing, aimYaw: o.aimYaw || 0,
    arcH: o.arcH || 0, t: 0, dur: 0.5, life: 0, wc: o.wc || '', turn: o.turn || 3.2, srcTeam: o.team,
  };
  if (o.target) {
    pr.tx = o.target.x; pr.tz = o.target.z;
    pr.ty = o.target.kind === 'b' ? terrainY(o.target.x, o.target.z) + 3 : o.target.y + (o.target.air ? 0 : 1.2);
  }
  const d0 = Math.max(1, Math.hypot(pr.tx - pr.x, pr.tz - pr.z));
  pr.dur = Math.max(0.05, d0 / pr.speed);
  pr.life = pr.dur + 0.8;
  S.projectiles.push(pr);
  if (S.projectiles.length > 300) S.projectiles.shift();
  return pr;
}

function fireFrom(att, tgt, isB) {
  const d = att.def;
  const wc = weaponClass(d.arch);
  const baseY = terrainY(att.x, att.z);
  // aim direction = turret (or hull for fixed-wing / infantry), guaranteed toward the target when firing
  let aimYaw;
  if (isB) aimYaw = (att.turretYaw !== undefined) ? att.turretYaw : Math.atan2(tgt.x - att.x, tgt.z - att.z);
  else if (att.air && d.arch !== 'heli') aimYaw = Math.atan2(tgt.x - att.x, tgt.z - att.z);
  else aimYaw = unitAimYaw(att);
  // hard-align on target so projectiles never leave backwards
  const toTgt = Math.atan2(tgt.x - att.x, tgt.z - att.z);
  let dy = (toTgt - aimYaw) % TAU; if (dy > Math.PI) dy -= TAU; if (dy < -Math.PI) dy += TAU;
  if (Math.abs(dy) < 0.6) aimYaw = aimYaw + dy * 0.35;
  const mz = MUZZLE[d.arch] || [6, 4];
  const bx = att.x + Math.sin(aimYaw) * mz[0], bz = att.z + Math.cos(aimYaw) * mz[0];
  let y0;
  if (isB) y0 = baseY + mz[1];
  else if (att.air && d.arch !== 'heli') y0 = att.y - 0.6;
  else if (d.arch === 'heli') y0 = att.y - 1.0;
  else if (d.cat === 'inf') y0 = baseY + 6.2;
  else y0 = Math.max(baseY, att.y) + (d.arch === 'tank' ? 9.2 : (d.arch === 'arty' ? 12.5 : (d.arch === 'boat' ? 5.6 : 8.6)));
  const distToTgt = Math.hypot(tgt.x - bx, tgt.z - bz);
  let kind = projectileKindFor(wc), missile = false, homing = false, arcH = 0, turn = 3.2;
  let pspeed = d.pspeed || 520;
  switch (wc) {
    case 'ap': arcH = Math.min(10, distToTgt * 0.035); break;
    case 'mg': pspeed = 680; break;
    case 'autocannon': pspeed = 640; arcH = Math.min(6, distToTgt * 0.02); break;
    case 'mlrs': missile = true; arcH = Math.min(46, distToTgt * 0.16); pspeed = 300; break;
    case 'flakmissile': missile = true; homing = true; turn = 4.2; pspeed = 460; break;
    case 'sam': missile = true; homing = true; turn = 5.0; pspeed = 420; break;
    case 'rocket': missile = true; homing = (tgt.kind === 'u' && tgt.air); turn = 3.4; arcH = tgt.kind === 'u' && tgt.air ? 0 : Math.min(14, distToTgt * 0.05); break;
    case 'naval': arcH = Math.min(14, distToTgt * 0.05); break;
    case 'bullet': pspeed = 620; break;
    case 'warhead': missile = true; homing = true; turn = 2.6; pspeed = 360; break;
  }
  if (wc === 'pulse') {
    // instant energy pulse: visual beam + immediate damage
    addFx({ type: 'beam', x: bx, y: y0, z: bz, tx: tgt.x, ty: (tgt.kind === 'b' ? terrainY(tgt.x, tgt.z) + 3 : tgt.y + 1), tz: tgt.z, team: att.team });
    damageEntity(tgt, d.dmg, att.team, d.key, att);
    sfx('laser', att.x, att.z);
    return;
  }
  const pr = spawnProjectile({
    team: att.team, x: bx, y: y0, z: bz, target: tgt,
    speed: pspeed, dmg: d.dmg, splash: d.splash || 0, kind, srcType: d.key, missile, homing, aimYaw, arcH, wc, turn,
  });
  pr.srcEnt = att;
  pr.arcH = arcH;
  addFx({ type: 'muzzle', x: bx, y: y0, z: bz, tx: tgt.x, ty: (tgt.kind === 'b' ? terrainY(tgt.x, tgt.z) + 3 : tgt.y + 1), tz: tgt.z, kind: wc });
  // weapon-class sound
  const sx0 = att.x, sz0 = att.z;
  switch (wc) {
    case 'bullet': sfx('shot', sx0, sz0); break;
    case 'mg': sfx('mg', sx0, sz0); break;
    case 'autocannon': sfx('autocannon', sx0, sz0); break;
    case 'ap': case 'naval': sfx('shell', sx0, sz0); break;
    case 'mlrs': sfx('mlrs', sx0, sz0); break;
    case 'flakmissile': sfx('flak', sx0, sz0); break;
    case 'sam': sfx('missile', sx0, sz0); break;
    case 'rocket': sfx('rocket', sx0, sz0); break;
    default: sfx('shot', sx0, sz0);
  }
}

function damageEntity(tgt, dmg, srcTeam, srcType, srcEnt) {
  if (!tgt || tgt.hp <= 0 || tgt.dead) return;
  const sd = UNITS[srcType];
  let mult = 1;
  if (sd && sd.bonus) {
    if (tgt.kind === 'b') mult *= (sd.bonus.bld || 1);
    else if (tgt.air) mult *= (sd.bonus.air || 1);
    else if (tgt.def.cat === 'veh') mult *= (sd.bonus.veh || 1);
    else if (tgt.def.cat === 'inf') mult *= (sd.bonus.inf || 1);
  }
  // electronic warfare aura: enemy EW units near the attacker reduce its damage
  if (srcEnt && srcTeam !== undefined) {
    for (const e of S.units) {
      if (e.team === srcTeam || e.hp <= 0 || e.def.arch !== 'ew') continue;
      if (dist2(e.x, e.z, srcEnt.x, srcEnt.z) < 280 * 280) { mult *= 0.7; break; }
    }
  }
  const real = dmg * mult;
  tgt.hp -= real; tgt.lastHitT = S.time;
  if (srcTeam >= 0 && S.players[srcTeam]) S.players[srcTeam].stats.dmg += real;
  if (tgt.hp <= 0) killEntity(tgt, srcTeam);
}

function killEntity(e, killerTeam, silent) {
  if (!e || e.dead) return;
  const M = S.M;
  const y = e.kind === 'b' ? terrainY(e.x, e.z) + 2 : e.y + 1;
  const owner = S.players[e.team];
  removeEntity(e);
  if (owner) owner.stats.lost++;
  if (killerTeam >= 0 && S.players[killerTeam]) { S.players[killerTeam].stats.kills++; addXp(S.players[killerTeam], e.kind === 'b' ? 22 : 6); }
  const big = e.kind === 'b';
  if (!silent) {
    S.netFx.push({ t: S.time, x: e.x, z: e.z, s: big ? 2.2 : 0.9 }); if (S.netFx.length > 40) S.netFx.shift();
    addFx({ type: 'explode', x: e.x, y, z: e.z, s: big ? 2.2 : 0.9, big });
    addFx({ type: 'smoke', x: e.x, y, z: e.z, s: big ? 3 : 1.2 });
    // death animation descriptor (wreck / crash / debris / ragdoll puff handled by the renderer)
    const arch = e.kind === 'b' ? e.type : e.def.arch;
    addFx({ type: 'death', x: e.x, y: e.kind === 'b' ? terrainY(e.x, e.z) : e.y, z: e.z, kind: e.kind, arch, air: e.kind === 'u' && !!e.air,
      yaw: e.yaw || 0, team: e.team, color: owner ? owner.color : '#888', fac: owner ? owner.faction : 'ir', big, alt: e.kind === 'u' ? (e.alt || 0) : 0 });
    if (big) {
      sfx('bigexplode', e.x, e.z);
      addFx({ type: 'superBlast', x: e.x, z: e.z, r: e.type === 'super' ? 170 : 95, small: e.type !== 'super', noDecal: true });
      if (e.type === 'super') { addFx({ type: 'ping', x: e.x, z: e.z, r: 220, color: '#ff7a4a', y: terrainY(e.x, e.z) + 1.5 }); S.shake = Math.max(S.shake, 1.0); }
      if (e.team === S.localPlayer) { toast('ساختمان نابود شد: ' + e.name, 'err'); S.shake = Math.max(S.shake, 0.7); }
      for (let k = 0; k < 3; k++) schedule(0.25 + k * 0.3 + rand(0, 0.2), () => { addFx({ type: 'explode', x: e.x + rand(-22, 22), y: terrainY(e.x, e.z) + 2 + rand(0, 6), z: e.z + rand(-22, 22), s: 1.3, big: false }); });
    }
    else sfx('explode', e.x, e.z);
  } else {
    addFx({ type: 'death', x: e.x, y: e.kind === 'b' ? terrainY(e.x, e.z) : e.y, z: e.z, kind: e.kind, arch: e.kind === 'b' ? e.type : e.def.arch,
      air: e.kind === 'u' && !!e.air, yaw: e.yaw || 0, team: e.team, color: owner ? owner.color : '#888', fac: owner ? owner.faction : 'ir', big, alt: e.kind === 'u' ? (e.alt || 0) : 0 });
  }
}

function explodeAt(x, z, radius, dmg, team, srcType, scale) {
  const r2 = radius * radius;
  const y = terrainY(x, z);
  S.netFx.push({ t: S.time, x, z, s: scale || 1.4 }); if (S.netFx.length > 40) S.netFx.shift();
  addFx({ type: 'explode', x, y: y + 1.5, z, s: scale || 1.4, big: (scale || 1) > 1.3 });
  sfx('bigexplode', x, z);
  const victims = [];
  const tp = S.players[team];
  const isAlly = (e) => tp && S.players[e.team] && S.players[e.team].team === tp.team;
  for (const u of S.units) if (!isAlly(u) && u.hp > 0) { const d2 = dist2(u.x, u.z, x, z); if (d2 <= r2) victims.push([u, Math.sqrt(d2)]); }
  for (const b of S.buildings) if (!isAlly(b) && b.hp > 0) { const d2 = dist2(b.x, b.z, x, z); const rr = radius + b.def.radius * 0.6; if (d2 <= rr * rr) victims.push([b, Math.sqrt(d2) * 0.7]); }
  for (const v of victims) {
    const fall = 1 - 0.45 * clamp(v[1] / radius, 0, 1);
    damageEntity(v[0], dmg * fall, team, srcType, null);
  }
  // shake for local player if near
  const lp = S.players[S.localPlayer];
  if (lp) {
    for (const b of S.buildings) if (b.team === lp.id && dist2(b.x, b.z, x, z) < 500 * 500) { S.shake = Math.max(S.shake, 0.35); break; }
  }
}

function projectileImpact(pr, tgt) {
  // impact fx per weapon class + damage
  const wc = pr.wc || '';
  const ty = pr.ty;
  if (pr.splash > 0) {
    const sc = pr.splash > 90 ? 1.5 : (pr.splash > 50 ? 1.2 : 0.9);
    explodeAt(pr.x, pr.z, pr.splash, pr.dmg, pr.team, pr.srcType, sc);
  } else if (tgt && tgt.hp > 0) {
    damageEntity(tgt, pr.dmg, pr.team, pr.srcType, pr.srcEnt && !pr.srcEnt.dead ? pr.srcEnt : null);
    addFx({ type: 'hit', x: pr.x, y: ty, z: pr.z, kind: pr.kind, wc });
  } else if (wc === 'mlrs' || wc === 'naval' || wc === 'rocket') {
    addFx({ type: 'explode', x: pr.x, y: ty, z: pr.z, s: 0.7, big: false });
  } else {
    addFx({ type: 'hit', x: pr.x, y: ty, z: pr.z, kind: pr.kind, wc });
  }
}

function updateProjectiles(dt) {
  const arr = S.projectiles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const pr = arr[i];
    pr.px = pr.x; pr.py = pr.y; pr.pz = pr.z;
    if (pr.kind === 'bomb') {
      pr.bombT += dt;
      const k = clamp(pr.bombT / pr.bombDur, 0, 1);
      pr.x = pr.bombX0 + pr.bombVx * pr.bombT; pr.z = pr.bombZ0 + pr.bombVz * pr.bombT;
      pr.y = pr.sy + (pr.ty - pr.sy) * k * k;
      if (k >= 1) {
        arr.splice(i, 1);
        explodeAt(pr.x, pr.z, pr.splash, pr.dmg, pr.team, pr.srcType, 1.6);
      }
      continue;
    }
    pr.life -= dt; pr.t += dt;
    const tgt = pr.targetId ? findEnt(pr.targetId) : null;
    if (tgt && tgt.hp > 0) {
      if (pr.homing) {
        pr.tx = tgt.x; pr.tz = tgt.z;
        pr.ty = tgt.kind === 'b' ? terrainY(tgt.x, tgt.z) + 3 : tgt.y + (tgt.air ? 0 : 1.2);
      }
      // Iron Dome interception
      if (pr.missile) {
        const tp = S.players[tgt.team];
        if (tp && tp.ironDomeT > 0 && dist2(pr.x, pr.z, tgt.x, tgt.z) < 320 * 320) {
          addFx({ type: 'explode', x: pr.x, y: pr.y, z: pr.z, s: 0.7, big: false });
          sfx('dome');
          tp.stats.intercepts++;
          arr.splice(i, 1); continue;
        }
      }
    }
    let hit = false;
    if (pr.homing) {
      // steer velocity toward the target; the missile model follows the velocity vector
      const dx = pr.tx - pr.x, dy = pr.ty - pr.y, dz = pr.tz - pr.z;
      const dist3 = Math.max(0.001, Math.hypot(dx, dy, dz));
      let vyaw = Math.atan2(pr.vx, pr.vz), vpitch = Math.atan2(pr.vy, Math.hypot(pr.vx, pr.vz));
      const wyaw = Math.atan2(dx, dz), wpitch = Math.atan2(dy, Math.hypot(dx, dz));
      let dyaw = (wyaw - vyaw) % TAU; if (dyaw > Math.PI) dyaw -= TAU; if (dyaw < -Math.PI) dyaw += TAU;
      const maxTurn = (pr.turn || 3.2) * dt;
      vyaw += clamp(dyaw, -maxTurn, maxTurn);
      vpitch += clamp(wpitch - vpitch, -maxTurn, maxTurn);
      const sp = pr.speed;
      pr.vx = Math.sin(vyaw) * Math.cos(vpitch) * sp; pr.vy = Math.sin(vpitch) * sp; pr.vz = Math.cos(vyaw) * Math.cos(vpitch) * sp;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      if (dist3 < Math.max(7, sp * dt * 1.6)) hit = true;
    } else {
      const k = clamp(pr.t / pr.dur, 0, 1);
      const ax = pr.sx, ay = pr.sy, az = pr.sz, bx = pr.tx, by = pr.ty, bz = pr.tz;
      // control point: forward along the barrel at launch, curving to the target
      const ddx = bx - ax, ddz = bz - az, d0 = Math.max(1, Math.hypot(ddx, ddz));
      const lead = Math.min(d0 * 0.55, 70);
      const cx = ax + Math.sin(pr.aimYaw) * lead, cz = az + Math.cos(pr.aimYaw) * lead;
      const cy = ay + (by - ay) * 0.35 + pr.arcH * 2.0;
      const u = 1 - k;
      pr.x = u * u * ax + 2 * u * k * cx + k * k * bx;
      pr.y = u * u * ay + 2 * u * k * cy + k * k * by;
      pr.z = u * u * az + 2 * u * k * cz + k * k * bz;
      if (k >= 1) hit = true;
    }
    // velocity from actual motion (for renderer orientation)
    if (dt > 0) { pr.vx = (pr.x - pr.px) / dt; pr.vy = (pr.y - pr.py) / dt; pr.vz = (pr.z - pr.pz) / dt; }
    if (hit || pr.life <= 0) {
      arr.splice(i, 1);
      if (hit || pr.homing) projectileImpact(pr, pr.targetId ? findEnt(pr.targetId) : null);
    }
  }
}

// =====================================================================
// Abilities
// =====================================================================
function abilityReady(p, key) {
  if (p.abilCd[key] > 0) return false;
  const ab = ABILITIES[key];
  if ((key === 'ballistic' || key === 'airstrike' || key === 'barrage' || key === 'saturation') && !hasBuilding(p, 'radar', true)) return false;
  if (key === 'super') { if ((p.level || 1) < 3 || !hasBuilding(p, 'super', true)) return false; }
  return true;
}
function schedule(delay, fn) { S.timers.push({ t: S.time + delay, fn }); }

function findOwnBuilding(p, type) {
  let best = null, bd = 1e12;
  for (const b of S.buildings) {
    if (b.team !== p.id || b.type !== type || !b.built) continue;
    const d = dist2(b.x, b.z, p.startX, p.startZ);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function useAbility(p, key, x, z) {
  const ab = ABILITIES[key];
  if (!ab || !abilityReady(p, key)) return { ok: false, reason: 'توانایی آماده نیست' };
  if (ab.target && (x === undefined || isNaN(x))) return { ok: false, reason: 'هدف را انتخاب کنید' };
  p.abilCd[key] = ab.cd; p.stats.abilities++;
  const isLocal = p.id === S.localPlayer;
  const rad = ab.radius || 100;
  if (isLocal) { sfx('ability'); addFx({ type: 'ping', x: x || p.startX, z: z || p.startZ, r: rad, color: p.color, y: terrainY(x || p.startX, z || p.startZ) + 1 }); }
  switch (key) {
    case 'ballistic': {
      addFx({ type: 'ping', x, z, r: rad, color: '#ff7b4a', y: terrainY(x, z) + 1.2 });
      for (let i = 0; i < 5; i++) {
        const ox = x + rand(-rad * 0.75, rad * 0.75), oz = z + rand(-rad * 0.75, rad * 0.75);
        schedule(2.3 + i * 0.22, () => {
          addFx({ type: 'missileStrike', x: ox, z: oz, y: terrainY(ox, oz) });
          schedule(0.45, () => explodeAt(ox, oz, 115, 190, p.id, 'ir_bomber', 2.0));
        });
      }
      break;
    }
    case 'recon': {
      S.reconZones.push({ team: p.team, x, z, r: rad, t: 15, max: 15 });
      break;
    }
    case 'swarm': {
      const src = findOwnBuilding(p, 'airfield') || findOwnBuilding(p, 'cc');
      if (src) {
        const droneKey = FACTIONS[p.faction].air.find(k => UNITS[k].arch === 'drone') || FACTIONS[p.faction].air[0];
        for (let i = 0; i < 4; i++) {
          const u = addUnit(p.id, droneKey, src.x + rand(-30, 30), src.z + rand(-30, 30), { free: true, temp: true, expire: 40 });
          if (u) { u.temp = true; u.x = clamp(u.x, 30, WORLD_W - 30); u.z = clamp(u.z, 30, WORLD_H - 30); orderMove([u], x + rand(-50, 50), z + rand(-50, 50), true); }
        }
      }
      break;
    }
    case 'airstrike': {
      addFx({ type: 'ping', x, z, r: rad, color: '#ffb454', y: terrainY(x, z) + 1.2 });
      addFx({ type: 'airstrike', x, z, team: p.id, color: p.color });
      for (let i = 0; i < 4; i++) {
        const ox = x + rand(-rad * 0.7, rad * 0.7), oz = z + rand(-rad * 0.7, rad * 0.7);
        schedule(1.7 + i * 0.16, () => explodeAt(ox, oz, 82, 130, p.id, 'us_bomber', 1.6));
      }
      break;
    }
    case 'iron_dome': {
      p.ironDomeT = 12;
      for (const b of S.buildings) if (b.team === p.id) addFx({ type: 'dome', x: b.x, z: b.z, y: terrainY(b.x, b.z) + 1, r: 120 });
      break;
    }
    case 'barrage': {
      addFx({ type: 'ping', x, z, r: rad, color: '#ffb454', y: terrainY(x, z) + 1.2 });
      for (let i = 0; i < 8; i++) {
        const ox = x + rand(-rad, rad), oz = z + rand(-rad, rad);
        schedule(0.9 + i * 0.3, () => {
          addFx({ type: 'missileStrike', x: ox, z: oz, y: terrainY(ox, oz) });
          schedule(0.3, () => explodeAt(ox, oz, 78, 82, p.id, 'ru_arty', 1.2));
        });
      }
      break;
    }
    case 'mobilize': {
      const inf = FACTIONS[p.faction].inf[0];
      let spawned = 0;
      for (const b of S.buildings) {
        if (b.team !== p.id || !b.built || (b.type !== 'barracks' && b.type !== 'cc')) continue;
        for (let i = 0; i < (b.type === 'barracks' ? 3 : 2) && spawned < 7; i++) {
          const sp = findSpawnPos(b, 13);
          const u = addUnit(p.id, inf, sp.x, sp.z, { free: true });
          if (u) spawned++;
        }
      }
      break;
    }
    case 'saturation': {
      addFx({ type: 'ping', x, z, r: rad, color: '#ff7b4a', y: terrainY(x, z) + 1.2 });
      for (let i = 0; i < 10; i++) {
        const ox = x + rand(-rad, rad), oz = z + rand(-rad, rad);
        schedule(1.8 + i * 0.34, () => {
          addFx({ type: 'missileStrike', x: ox, z: oz, y: terrainY(ox, oz) });
          schedule(0.4, () => explodeAt(ox, oz, 88, 92, p.id, 'ru_arty', 1.3));
        });
      }
      break;
    }
    case 'super': {
      // faction superweapon — long cooldown, dramatic visuals, big but balanced damage
      const sw = SUPERWEAPONS[p.faction];
      p.abilCd.super = sw.cd;
      if (isLocal) { sfx('superweapon'); toast('سوپرواپن فعال شد: ' + sw.name, 'ok'); }
      addFx({ type: 'ping', x, z, r: sw.radius, color: '#ff5a3a', y: terrainY(x, z) + 1.5 });
      addFx({ type: 'superWarn', x, z, r: sw.radius });
      if (p.faction === 'ir') {
        // شهاب قاره‌پیما: one huge missile, 3s flight, massive blast
        addFx({ type: 'bigMissile', x, z, dur: 3.0, team: p.id });
        schedule(3.05, () => { addFx({ type: 'superBlast', x, z, r: 250 }); explodeAt(x, z, 250, 2400, p.id, 'ir_bomber', 2.6); });
      } else if (p.faction === 'us') {
        // B-2 bunker buster line
        addFx({ type: 'airstrike', x, z, team: p.id, color: p.color });
        addFx({ type: 'airstrike', x: x + 80, z: z + 40, team: p.id, color: p.color });
        for (let i = 0; i < 5; i++) {
          const ox = x + (i - 2) * 64, oz = z + (i - 2) * 18;
          schedule(1.6 + i * 0.22, () => { addFx({ type: 'missileStrike', x: ox, z: oz, y: terrainY(ox, oz) }); schedule(0.35, () => { addFx({ type: 'superBlast', x: ox, z: oz, r: 150, small: true }); explodeAt(ox, oz, 150, 880, p.id, 'us_bomber', 2.0); }); });
        }
      } else if (p.faction === 'il') {
        // laser beam strikes from the sky
        for (let i = 0; i < 3; i++) {
          const ox = x + (i - 1) * 55, oz = z + (i % 2 ? 30 : -30);
          schedule(0.8 + i * 0.85, () => {
            addFx({ type: 'skyBeam', x: ox, z: oz, r: 90 });
            schedule(0.18, () => { explodeAt(ox, oz, 95, 760, p.id, 'il_arty', 1.8); addFx({ type: 'superBlast', x: ox, z: oz, r: 100, small: true }); });
          });
        }
      } else if (p.faction === 'cn') {
        // hypersonic storm: 10 rapid strikes
        for (let i = 0; i < 10; i++) {
          const ox = x + rand(-130, 130), oz = z + rand(-130, 130);
          schedule(1.4 + i * 0.16, () => { addFx({ type: 'missileStrike', x: ox, z: oz, y: terrainY(ox, oz), fast: true }); schedule(0.25, () => explodeAt(ox, oz, 105, 580, p.id, 'cn_bomber', 1.6)); });
        }
      } else {
        // ru: tactical Sarmat — huge delayed blast + shockwave
        addFx({ type: 'bigMissile', x, z, dur: 3.2, team: p.id, heavy: true });
        schedule(3.25, () => { addFx({ type: 'superBlast', x, z, r: 290, nuke: true }); explodeAt(x, z, 290, 2800, p.id, 'ru_bomber', 2.8); });
      }
      break;
    }
  }
  if (isLocal) addFx({ type: 'ring', x: x || p.startX, z: z || p.startZ, r: rad, color: p.color });
  return { ok: true };
}

// =====================================================================
// Building update / economy
// =====================================================================
function updateBuilding(b, dt, p) {
  if (b.hp <= 0 || b.dead) return;
  if (!b.built) {
    // construction progresses automatically over time (no builder unit needed);
    // speed rises a little with player level; power deficit slows it
    const sp = (FACTIONS[p.faction].prodBonus || 1) * (p.powerOk ? 1 : 0.4) * (p.isAI ? DIFFS[p.ai.diff].prod : 1) * (1 + 0.14 * ((p.level || 1) - 1));
    b.progress += dt * sp / Math.max(1, b.def.time);
    b.hp = Math.min(b.maxHp, b.def.hp * (0.2 + 0.8 * Math.min(1, b.progress)));
    if (b.progress >= 1) {
      b.built = true; b.progress = 1; b.hp = b.maxHp; p.stats.built++;
      // NOTE: no XP for building — levels come only from destroying enemies
      if (b.def.superBld) {
        p.abilCd.super = SUPERWEAPONS[p.faction].charge;
        if (b.team === S.localPlayer && !p.isAI) { toast('سوپرواپن آماده شد — در حال شارژ: ' + SUPERWEAPONS[p.faction].name, 'ok'); sfx('superweapon'); }
      }
      addFx({ type: 'built', x: b.x, z: b.z, y: terrainY(b.x, b.z) + 2 });
      if (b.type === 'power' || b.type === 'radar') recalcPower(p);
      if (b.def.freeHarvester) {
        const s = findSpawnPos(b, 18);
        const h = addUnit(p.id, 'harvester', s.x, s.z, { free: true });
        if (h) h.autoOre = true;
      }
      if (b.team === S.localPlayer && !p.isAI) {
        sfx('built'); toast('ساخته شد: ' + b.name, 'ok');
      }
    }
    return;
  }
  if (b.queue.length) {
    const item = b.queue[0]; const d = UNITS[item.type];
    let speed = prodSpeed(p, b);
    if (d.cat !== 'inf' && p.fuelLow) speed = 0;
    if (speed > 0) {
      item.progress += dt * speed / Math.max(0.5, item.time);
      if (item.progress >= 1) spawnProduced(b);
    }
  }
  if (b.def.income) {
    // diminishing returns: each extra bank yields less than the previous one
    let nb = 0;
    for (const bb of S.buildings) if (bb.team === p.id && bb.built && bb.def.income) nb++;
    addCredits(p, b.def.income * Math.pow(0.55, Math.max(0, nb - 1)) * dt);
  }
  if (b.def.range > 0) {
    b.cd -= dt; b.scanT -= dt;
    let tgt = b.targetId ? findEnt(b.targetId) : null;
    if (tgt && (tgt.hp <= 0 || tgt.dead || tgt.team === b.team)) { tgt = null; b.targetId = 0; }
    if (b.scanT <= 0) {
      b.scanT = 0.3;
      if (!tgt) { tgt = tryAcquire(b, p, b.def.range + 25, true); if (tgt) b.targetId = tgt.id; }
    }
    if (tgt) {
      const wantYaw = Math.atan2(tgt.x - b.x, tgt.z - b.z);
      b.turretYaw = angLerp(b.turretYaw, wantYaw, Math.min(1, dt * 7));
      const inRange = dist(b.x, b.z, tgt.x, tgt.z) <= b.def.range + (tgt.def.radius || 0) * 0.5;
      let ad = (wantYaw - b.turretYaw) % TAU; if (ad > Math.PI) ad -= TAU; if (ad < -Math.PI) ad += TAU;
      if (inRange && b.cd <= 0 && p.powerOk && Math.abs(ad) < 0.25) {
        fireFrom(b, tgt, true);
        b.cd = b.def.cd * rand(0.92, 1.08); b.recoil = 1;
      }
    }
  }
}

function updateEconomy(p, dt) {
  // refinery fuel production (needs an oil well within 150)
  let fuelProd = 0;
  for (const b of S.buildings) {
    if (b.team !== p.id || !b.built || b.type !== 'refinery') continue;
    for (const o of S.M.oils) { if (dist2(o.x, o.z, b.x, b.z) < 150 * 150) { fuelProd += b.def.fuelProd; break; } }
  }
  p.fuelProd = fuelProd;
  if (fuelProd > 0) p.fuel = Math.min(FUEL_CAP, p.fuel + fuelProd * dt);
  let use = 0;
  for (const u of S.units) {
    if (u.team !== p.id || u.hp <= 0) continue;
    if (u.def.cat === 'inf' || u.def.arch === 'dozer') continue;
    use += u.def.air ? 0.12 : (u.def.arch === 'harvester' ? 0.04 : 0.06);
  }
  p.fuelUse = use;
  if (!p.fuelLow && p.fuel > 0) p.fuel = Math.max(0, p.fuel - use * dt);
  if (p.fuel <= 0.02) { p.fuel = Math.max(0, p.fuel); p.fuelLow = true; }
  else if (p.fuel >= 45) p.fuelLow = false;
}

// =====================================================================
// AI
// =====================================================================
function makeAI(p, diffKey) {
  const D = DIFFS[diffKey];
  p.ai = {
    diff: diffKey, baseX: p.startX, baseZ: p.startZ,
    thinkT: rand(0.4, 1.2), waveT: D.firstWave, waveSize: 4, kamikazeT: 18, kamiCmdT: 2,
    abilT: rand(16, 28), lastAttackT: -999, defendT: 0, buildFail: 0,
  };
}
function aiFindSpot(p, type) {
  const def = BUILDINGS[type];
  // refineries prefer spots near unserved oil wells
  if (type === 'refinery') {
    const oils = S.M.oils.slice().sort((a, b) => dist2(a.x, a.z, p.startX, p.startZ) - dist2(b.x, b.z, p.startX, p.startZ));
    for (const o of oils) {
      let served = false;
      for (const b of S.buildings) if (b.team === p.id && b.type === 'refinery' && dist2(b.x, b.z, o.x, o.z) < 150 * 150) { served = true; break; }
      if (served) continue;
      for (let ring = 0; ring < 4; ring++) {
        const rr = def.radius + 24 + ring * 16;
        for (let a = 0; a < 10; a++) {
          const ang = (a / 10) * TAU + ring * 0.5;
          const x = clamp(o.x + Math.cos(ang) * rr, 60, WORLD_W - 60), z = clamp(o.z + Math.sin(ang) * rr, 60, WORLD_H - 60);
          if (canPlace(p, type, x, z).ok) return { x, z };
        }
      }
    }
  }
  const anchors = [];
  const cc = findOwnBuilding(p, 'cc');
  if (cc) anchors.push({ x: cc.x, z: cc.z });
  anchors.push({ x: p.startX, z: p.startZ });
  for (const b of S.buildings) if (b.team === p.id && b.type === 'refinery') anchors.push({ x: b.x, z: b.z });
  for (const an of anchors) {
    for (let ring = 0; ring < 14; ring++) {
      const rr = 80 + ring * 26;
      if (rr > BUILD_RANGE - def.radius) break;
      const n = 8 + ring * 2;
      const off = (p.id * 1.7 + S.time * 0.01) % TAU;
      for (let a = 0; a < n; a++) {
        const ang = off + (a / n) * TAU;
        const x = clamp(an.x + Math.cos(ang) * rr, 50, WORLD_W - 50), z = clamp(an.z + Math.sin(ang) * rr, 50, WORLD_H - 50);
        if (canPlace(p, type, x, z).ok) return { x, z };
      }
    }
  }
  return null;
}

function pickAITarget(p) {
  let best = null, bd = 1e12;
  for (const b of S.buildings) {
    if (S.players[b.team].team === p.team || b.hp <= 0) continue;
    const d = dist2(b.x, b.z, p.startX, p.startZ) * (b.type === 'cc' ? 0.8 : 1);
    if (d < bd) { bd = d; best = b; }
  }
  if (best) return { x: best.x, z: best.z, ent: best };
  let bu = null; bd = 1e12;
  for (const u of S.units) {
    if (S.players[u.team].team === p.team || u.hp <= 0) continue;
    const d = dist2(u.x, u.z, p.startX, p.startZ);
    if (d < bd) { bd = d; bu = u; }
  }
  return bu ? { x: bu.x, z: bu.z, ent: bu } : null;
}

function aiThink(p) {
  const ai = p.ai;
  if (!ai) return;
  const f = FACTIONS[p.faction];
  const has = t => hasBuilding(p, t, false);
  const cnt = t => countBuilding(p, t);
  // ---- construction ----
  const nPower = cnt('power'), nRef = cnt('refinery'), nBank = cnt('bank'), nBarr = cnt('barracks'),
    nFac = cnt('factory'), nAir = cnt('airfield'), nRadar = cnt('radar'), nTur = cnt('turret'), nSam = cnt('sam');
  // count power plants already under construction so the AI doesn't queue dozens of them
  let pendingP = 0;
  for (const b of S.buildings) if (b.team === p.id && !b.built && b.type === 'power') pendingP += BUILDINGS.power.power * 0.85;
  const needPower = (p.powerProd + pendingP) < p.powerUse + 30;
  const totalB = nPower + nRef + nBank + nBarr + nFac + nAir + nRadar + nTur + nSam;
  let order = [];
  if (totalB < 16) {
    if (nPower === 0) order.push('power');
    if (nBarr === 0) order.push('barracks');
    if (nFac === 0) order.push('factory');
    if (nRef === 0) order.push('refinery');
    if (needPower && nPower < 6) order.push('power');
    if (nBank < 2) order.push('bank');
    if (nTur < 1) order.push('turret');
    if (nRadar === 0) order.push('radar');
    if (nAir === 0) order.push('airfield');
    if (nRef < 2) order.push('refinery');
    if (nSam === 0) order.push('sam');
    if (nTur < 2) order.push('turret');
    if (nBank < 3) order.push('bank');
    if (nRef < 3) order.push('refinery');
    if (needPower) order.push('power');
    if (nSam < 2) order.push('sam');
    if (nTur < 4) order.push('turret');
    if (nAir < 2) order.push('airfield');
  } else {
    // endless growth: keep expanding forever (more producers, banks, refineries, defenses)
    if (needPower) order.push('power');
    if (nFac < 4) order.push('factory');
    if (nBarr < 3) order.push('barracks');
    if (nAir < 2) order.push('airfield');
    if (nRef < 3) order.push('refinery');
    if (nBank < 4) order.push('bank');
    if (nRadar === 0) order.push('radar');
    if (nSam < 2) order.push('sam');
    if (nTur < 5) order.push('turret');
    if (needPower) order.push('power');
  }
  if ((p.level || 1) >= 3 && countBuilding(p, 'super') === 0 && hasBuilding(p, 'radar', true)) { order.unshift('super'); }
  // AI production buildings up to a few more when rich
  if (totalB >= 16 && p.credits > 1200) { if (nFac < 3) order.push('factory'); else if (nBarr < 2) order.push('barracks'); }
  const sites = S.buildings.filter(b => b.team === p.id && !b.built).length;
  const maxSites = p.credits > 900 ? 3 : 2;
  if (sites >= maxSites && p.credits < 800) order = order.slice(0, 0);
  for (const type of order) {
    const def = BUILDINGS[type];
    if (!prereqOk(p, type)) continue;
    if (S.buildings.filter(b => b.team === p.id && !b.built).length >= maxSites && type !== 'power' && type !== 'super') continue;
    if (p.credits < def.cost) { if (order.indexOf(type) === 0) break; else continue; }
    if (type === 'power' && !needPower) continue;
    if (type === 'turret' && nTur >= 2 && nPower < 2) continue;
    const spot = aiFindSpot(p, type);
    if (!spot) continue;
    const r = placeBuilding(p, type, spot.x, spot.z, false, false);
    if (r.ok) break;
  }
  // save up for the superweapon once level 3 is reached
  const savingForSuper = (p.level || 1) >= 3 && countBuilding(p, 'super') === 0 && hasBuilding(p, 'radar', true) && p.credits < BUILDINGS.super.cost;
  // ---- training (composition aware) ----
  const hcount = S.units.filter(u => u.team === p.id && u.type === 'harvester').length +
    S.buildings.filter(b => b.team === p.id && b.queue.some(q => q.type === 'harvester')).length;
  const ownU = S.units.filter(u => u.team === p.id && u.hp > 0);
  const enemyAirN = S.units.reduce((n, u) => n + ((u.hp > 0 && u.air && S.players[u.team].team !== p.team) ? 1 : 0), 0);
  const aaKeys = f.veh.filter(k => UNITS[k].airOnly);
  const aaN = ownU.filter(u => u.def.airOnly).length + cnt('sam');
  const enemyArmorN = S.units.reduce((n, u) => n + ((u.hp > 0 && u.def.cat === 'veh' && !u.air && S.players[u.team].team !== p.team) ? 1 : 0), 0);
  const atKeys = f.inf.filter(k => (UNITS[k].bonus && UNITS[k].bonus.veh || 1) > 1.3);
  const armorN = ownU.filter(u => u.def.arch === 'tank').length;
  for (const b of S.buildings) {
    if (b.team !== p.id || !b.built || b.queue.length >= (DIFFS[ai.diff].trainQ || 3)) continue;
    if (savingForSuper) break;
    let want = null;
    if (b.type === 'cc') {
      if (hcount < 2 && p.credits >= UNITS.harvester.cost) want = 'harvester';
      else continue;
    } else if (b.type === 'barracks') {
      const pool = f.inf.filter(k => unitUnlocked(p, k));
      if (enemyArmorN > 0 && atKeys.length && Math.random() < 0.55) want = atKeys[0];
      else { const r = Math.random(); want = r < 0.15 && pool.length >= 3 ? pool[2] : (r < 0.55 ? pool[1] : pool[0]); }
    } else if (b.type === 'factory') {
      if (enemyAirN > 0 && aaKeys.length && aaN < 2 && unitUnlocked(p, aaKeys[0])) want = aaKeys[0];
      else {
        const pool = f.veh.filter(k => unitUnlocked(p, k) && !UNITS[k].airOnly);
        const tanks = pool.filter(k => UNITS[k].arch === 'tank');
        const arts = pool.filter(k => UNITS[k].arch === 'arty');
        const apcs = pool.filter(k => UNITS[k].arch === 'apc');
        const r = Math.random();
        if (tanks.length && r < 0.42) want = pick(tanks);
        else if (apcs.length && r < 0.66) want = pick(apcs);
        else if (arts.length && r < 0.86 && armorN >= 2) want = pick(arts);
        else want = pick(pool);
      }
    } else if (b.type === 'airfield') {
      const pool = f.air.filter(k => unitUnlocked(p, k));
      const fighters = pool.filter(k => UNITS[k].arch === 'fighter');
      const kamis = pool.filter(k => UNITS[k].kamikaze);
      if (kamis.length && (ai.kamikazeT || 0) <= 0) { want = pick(kamis); ai.kamikazeT = DIFFS[ai.diff].kamiGap || 17; }
      else want = (enemyAirN > 0 && fighters.length && Math.random() < 0.6) ? pick(fighters) : pick(pool);
    }
    if (want) {
      const d = UNITS[want];
      if (p.credits >= d.cost && (d.cat === 'inf' || !p.fuelLow) && (p.credits - d.cost >= (DIFFS[ai.diff].reserve || 0) || p.credits < 700)) {
        if (queueUnit(p, b, want).ok && p.team === S.localTeam && S.time - ai.lastAttackT < 1) { /* silent */ }
      }
    }
  }
}

function updateAI(p, dt) {
  const ai = p.ai, D = DIFFS[ai.diff];
  ai.waveT -= dt; ai.abilT -= dt; ai.thinkT -= dt;
  if (ai.scoutT === undefined) { ai.scoutT = 14 + Math.random() * 10; ai.retreatT = 2 + Math.random(); }
  ai.scoutT -= dt; ai.retreatT -= dt;
  if (ai.kamikazeT === undefined) ai.kamikazeT = 18;
  ai.kamikazeT -= dt; ai.kamiCmdT = (ai.kamiCmdT || 0) - dt;
  if (ai.thinkT <= 0) { ai.thinkT = 1.1 + Math.random() * 0.3; aiThink(p); }

  // --- scouting: send a spare infantryman toward the enemy side periodically ---
  if (ai.scoutT <= 0) {
    ai.scoutT = 24 + Math.random() * 12;
    const scout = S.units.find(u => u.team === p.id && u.hp > 0 && u.def.cat === 'inf' && !u.scout && u.state === 'idle' && dist2(u.x, u.z, ai.baseX, ai.baseZ) < 520 * 520);
    if (scout) {
      const tgt = pickAITarget(p);
      if (tgt) { scout.scout = true; orderMove([scout], clamp(tgt.x + rand(-140, 140), 40, WORLD_W - 40), clamp(tgt.z + rand(-140, 140), 40, WORLD_H - 40), false); }
    }
  }
  // --- retreat badly damaged units (not while the base itself is under attack) ---
  if (ai.retreatT <= 0) {
    ai.retreatT = 2.4;
    let baseThreat = false;
    for (const u of S.units) { if (u.hp > 0 && S.players[u.team].team !== p.team && dist2(u.x, u.z, ai.baseX, ai.baseZ) < 380 * 380) { baseThreat = true; break; } }
    for (const u of S.units) {
      if (u.team !== p.id || u.hp <= 0 || u.air || u.type === 'harvester' || u.def.range <= 0) continue;
      if (!baseThreat && u.hp < u.maxHp * 0.3 && !u.retreating) { u.retreating = true;
        orderMove([u], clamp(ai.baseX + rand(-70, 70), 40, WORLD_W - 40), clamp(ai.baseZ + rand(-70, 70), 40, WORLD_H - 40), false);
        u.state = 'move'; u.am = false;
      } else if (u.retreating && (dist2(u.x, u.z, ai.baseX, ai.baseZ) < 210 * 210)) { u.retreating = false; u.state = 'idle'; u.path = null; }
    }
  }
  // --- react to enemy air power: build a SAM site when available ---
  if (ai.thinkT > 0.9 && ai.thinkT < 1.0) {
    const enemyAir = S.units.some(u => u.hp > 0 && u.air && S.players[u.team].team !== p.team);
    if (enemyAir && countBuilding(p, 'sam') < 1 && hasBuilding(p, 'radar', true) && prereqOk(p, 'sam') && p.credits >= BUILDINGS.sam.cost + 60) {
      const spot = aiFindSpot(p, 'sam');
      if (spot) placeBuilding(p, 'sam', spot.x, spot.z, false, false);
    }
  }

  // defense: enemies near base
  ai.defendT -= dt;
  if (ai.defendT <= 0) {
    ai.defendT = 1.5;
    let threat = null, bd = 460 * 460;
    for (const u of S.units) {
      if (S.players[u.team].team === p.team || u.hp <= 0) continue;
      const d = dist2(u.x, u.z, ai.baseX, ai.baseZ);
      if (d < bd) { bd = d; threat = u; }
    }
    if (threat) {
      for (const u of S.units) {
        if (u.team !== p.id || u.hp <= 0 || u.def.cat === 'inf' && false) continue;
        if (u.type === 'harvester' || u.def.range <= 0) continue;
        if (u.state === 'idle' || (u.state === 'attackmove' && u.am && dist2(u.x, u.z, threat.x, threat.z) > 500 * 500)) {
          orderMove([u], threat.x, threat.z, true);
        }
      }
    }
  }

  // kamikaze drones: launch parked ones at the nearest enemy building (Arash hunts vehicles/air first)
  if (ai.kamiCmdT <= 0) {
    ai.kamiCmdT = 3;
    for (const u of S.units) {
      if (u.team !== p.id || u.hp <= 0 || !u.def.kamikaze) continue;
      if (u.af && u.af !== 'landed' && u.af !== 'rearm') continue;
      if (u.type === 'ir_arash') {
        let t = null;
        const veh = S.units.filter(o => o.hp > 0 && S.players[o.team].team !== p.team && (o.def.cat === 'veh' || o.air));
        if (veh.length) { veh.sort((a, b) => dist2(u.x, u.z, a.x, a.z) - dist2(u.x, u.z, b.x, b.z)); t = veh[0]; }
        if (t) orderAttack([u], t);
        else { const bt = pickAITarget(p); if (bt && bt.ent) orderAttack([u], bt.ent); }
      } else {
        const t = pickAITarget(p);
        if (t && t.ent) orderAttack([u], t.ent);
      }
    }
  }

  // attack waves
  const army = S.units.filter(u => u.team === p.id && u.hp > 0 && u.type !== 'harvester' && u.def.range > 0 && !u.temp);
  const losing = p.credits < 200 && army.length <= 8;
  if (losing) {
    // survival instinct: pull the army back around the base core instead of feeding waves
    for (const u of army) {
      if (u.state === 'idle' || u.state === 'attackmove') orderMove([u], clamp(ai.baseX + rand(-90, 90), 40, WORLD_W - 40), clamp(ai.baseZ + rand(-90, 90), 40, WORLD_H - 40), true);
    }
  }
  const wantSize = Math.min(42, (D.waveBase || 7) + Math.floor(S.time / 20));
  if (ai.waveT <= 0 && army.length >= Math.min(wantSize, 3)) {
    let tgt = null;
    // allied coordination: follow a teammate's recent push
    if (Math.random() < 0.6) {
      for (const q of S.players) {
        if (q.id === p.id || !q.isAI || q.team !== p.team || !q.ai || !q.ai.lastTgt) continue;
        if (S.time - q.ai.lastTgt.t < 26) { tgt = { x: q.ai.lastTgt.x, z: q.ai.lastTgt.z }; break; }
      }
    }
    if (!tgt) tgt = pickAITarget(p);
    if (tgt) {
      ai.lastTgt = { x: tgt.x, z: tgt.z, t: S.time };
      for (const u of army) {
        if (losing && Math.random() < 0.45) continue; // keep a home guard while losing
        if (dist2(u.x, u.z, ai.baseX, ai.baseZ) < 900 * 900) {
          orderMove([u], clamp(tgt.x + rand(-70, 70), 40, WORLD_W - 40), clamp(tgt.z + rand(-70, 70), 40, WORLD_H - 40), true);
        }
      }
      ai.lastAttackT = S.time;
      ai.waveT = D.waveGap * rand(0.85, 1.2);
    } else ai.waveT = 5;
  } else if (ai.waveT < -40) ai.waveT = 8;

  // abilities
  if (ai.abilT <= 0) {
    ai.abilT = rand(20, 34) / Math.max(0.45, D.ability);
    if (Math.random() < D.ability + 0.2) {
      const keys = FACTIONS[p.faction].abilities.filter(k => abilityReady(p, k));
      if (p.level >= 3 && hasBuilding(p, 'super', true) && abilityReady(p, 'super') && Math.random() < 0.85) keys.push('super');
      if (keys.length) {
        const key = pick(keys);
        const ab = ABILITIES[key];
        if (!ab.target) useAbility(p, key);
        else {
          // find enemy building or unit cluster
          const tgt = pickAITarget(p);
          if (tgt) {
            const targets = S.buildings.filter(b => S.players[b.team].team !== p.team && b.hp > 0 && dist2(b.x, b.z, tgt.x, tgt.z) < 420 * 420);
            const tt = targets.length ? pick(targets) : tgt;
            useAbility(p, key, clamp(tt.x + rand(-40, 40), 40, WORLD_W - 40), clamp(tt.z + rand(-40, 40), 40, WORLD_H - 40));
          }
        }
      }
    }
  }
}

// =====================================================================
// Orders
// =====================================================================
function orderMove(units, x, z, attackMove) {
  const n = units.length;
  if (!n) return;
  // formation offsets
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const u = units[i];
    const ox = ((i % cols) - (cols - 1) / 2) * 30, oz = (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * 30;
    u.tx = clamp(x + ox, 25, WORLD_W - 25); u.tz = clamp(z + oz, 25, WORLD_H - 25);
    u.state = attackMove ? 'attackmove' : 'move';
    u.am = !!attackMove; u.targetId = 0; u.path = null; u.repath = false; u.pi = 0; u.gx = undefined;
    if (u.air) {
      u.order = { x: u.tx, z: u.tz, am: !!attackMove, tid: 0, explicit: false };
      // kamikaze sent straight onto an enemy dives on it (even if the tap/click missed the entity pick)
      if (u.def.kamikaze) {
        let best = null, bd = 1e12;
        const consider = (e) => {
          if (e.team === u.team || e.hp <= 0 || e.dead || !canHit(u, e)) return;
          const rr = (e.def.radius || 12) + 34;
          const dd = dist2(u.tx, u.tz, e.x, e.z);
          if (dd < rr * rr && dd < bd) { bd = dd; best = e; }
        };
        for (const e of S.units) consider(e);
        for (const e of S.buildings) consider(e);
        if (best) { u.order.tid = best.id; u.order.explicit = true; u.order.am = false; u.order.x = best.x; u.order.z = best.z; }
      }
      if (u.def.arch !== 'heli') {
        if (u.af === 'loiter' || u.af === 'attack' || u.af === 'rtb') u.af = u.ammo > 0 ? 'outbound' : 'rtb';
      }
    }
  }
}
function orderAttack(units, target) {
  for (const u of units) {
    if (u.def.range <= 0) continue;
    if (!canHit(u, target)) continue;
    u.targetId = target.id; u.state = 'attack'; u.am = false; u.path = null; u.repath = false; u.gx = undefined;
    if (u.air) {
      u.order = { x: target.x, z: target.z, am: false, tid: target.id, explicit: true };
      if (u.def.arch !== 'heli') {
        if (u.af === 'loiter' || u.af === 'attack' || u.af === 'rtb') u.af = u.ammo > 0 ? 'outbound' : 'rtb';
      }
    }
  }
}
function orderStop(units) {
  for (const u of units) {
    if (u.state === 'harvest' || u.state === 'mining' || u.state === 'return' || u.state === 'unload') continue;
    u.state = 'idle'; u.targetId = 0; u.path = null; u.am = false;
    if (u.air) {
      u.order = null;
      if (u.def.arch !== 'heli') { if (u.af !== 'landed' && u.af !== 'rearm' && u.af !== 'landing') u.af = 'rtb'; }
    }
  }
}
function orderHarvest(units, ore) {
  for (const u of units) {
    if (u.type !== 'harvester') continue;
    u.autoOre = true; u.oreId = ore ? ore.id : -1; u.state = 'harvest'; u.path = null; u.skip = [];
  }
}

// =====================================================================
// Main update
// =====================================================================
function updateSim(dt) {
  if (S.mode !== 'playing' || S.paused || S.over) { updateFxOnly(dt); return; }
  S.time += dt;
  const M = S.M;
  // timers
  for (let i = S.timers.length - 1; i >= 0; i--) {
    if (S.time >= S.timers[i].t) { const fn = S.timers[i].fn; S.timers.splice(i, 1); try { fn(); } catch (e) { console.error(e); } }
  }
  // recon zones
  for (let i = S.reconZones.length - 1; i >= 0; i--) {
    S.reconZones[i].t -= dt;
    if (S.reconZones[i].t <= 0) S.reconZones.splice(i, 1);
  }
  // iron dome timers + ability cooldowns
  for (const p of S.players) {
    if (p.ironDomeT > 0) p.ironDomeT = Math.max(0, p.ironDomeT - dt);
    for (const k in p.abilCd) if (p.abilCd[k] > 0) p.abilCd[k] = Math.max(0, p.abilCd[k] - dt);
  }
  // player levels: XP is earned ONLY by destroying enemy units/buildings (see killEntity)
  // power
  S.powerT = (S.powerT || 0) - dt;
  if (S.powerT <= 0) {
    S.powerT = 0.4;
    for (const p of S.players) { recalcPower(p); }
  }
  // economy & AI
  for (const p of S.players) {
    if (!p.alive) continue;
    updateEconomy(p, dt);
    if (p.isAI) updateAI(p, dt);
  }
  // buildings
  for (const b of S.buildings) {
    if (b.hp <= 0 || b.dead) continue;
    if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dt * 5.5);
    updateBuilding(b, dt, S.players[b.team]);
  }
  // units
  for (const u of S.units) {
    if (u.hp <= 0 || u.dead) continue;
    if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 6);
    updateUnit(u, dt, S.players[u.team]);
  }
  separateUnits();
  updateProjectiles(dt);
  // jet flyby whoosh when an aircraft passes close to the camera focus
  S.flyT = (S.flyT || 0) - dt;
  if (S.flyT <= 0) {
    S.flyT = 0.22;
    if (R3.ok) {
      for (const u of S.units) {
        if (!u.air || u.hp <= 0 || u.def.arch === 'heli' || u.af === 'landed' || u.af === 'rearm' || u.af === 'takeoff') continue;
        const d2 = dist2(u.x, u.z, R3.cam.tx, R3.cam.tz);
        const jet = u.def.arch === 'jetdrone' || u.def.arch === 'fighter' || u.def.arch === 'bomber';
        if (d2 < 520 * 520) { sfx(jet ? 'flyby' : 'flyby', u.x, u.z); break; }
      }
    }
  }
  // cleanup dead
  if (S.units.some(u => u.dead)) S.units = S.units.filter(u => !u.dead);
  if (S.buildings.some(b => b.dead)) S.buildings = S.buildings.filter(b => !b.dead);
  // fog
  S.fogT -= dt;
  if (S.fogT <= 0) { S.fogT = 0.25; recomputeFog(); }
  // win check
  S.checkT -= dt;
  if (S.checkT <= 0) { S.checkT = 1.0; checkWin(); }
  // shake decay
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.2);
  // audio intensity
  let battle = 0;
  for (const pr of S.projectiles) if (pr.kind !== 'bullet') battle++;
  const lpA = S.players[S.localPlayer];
  let nearThreat = 0;
  if (lpA) {
    for (const u of S.units) {
      if (u.hp <= 0) continue;
      const up = S.players[u.team];
      if (!up || up.team === lpA.team) continue;
      for (const b of S.buildings) {
        if (b.team === lpA.id && dist2(b.x, b.z, u.x, u.z) < 620 * 620) { nearThreat++; break; }
      }
      if (nearThreat > 4) break;
    }
  }
  AudioSys.tension = clamp(nearThreat / 3, 0, 1);
  AudioSys.intensity = clamp(battle / 12, 0, 1);
  updateFxOnly(dt);
}

function updateFxOnly(dt) {
  for (const p of S.players) { /* nothing */ }
  if (S.shake > 0 && S.paused) S.shake = Math.max(0, S.shake - dt * 2);
}

function separateUnits() {
  const us = S.units, n = us.length;
  for (let i = 0; i < n; i++) {
    const a = us[i];
    if (a.air || a.dead || a.hp <= 0) continue;
    for (let j = i + 1; j < n; j++) {
      const b = us[j];
      if (b.air || b.dead || b.hp <= 0) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const rr = (a.def.radius + b.def.radius) * 0.92;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) {
        if (d2 < 0.01) { a.x += rand(-1.5, 1.5); a.z += rand(-1.5, 1.5); continue; }
        const d = Math.sqrt(d2), push = (rr - d) * 0.3;
        const ux = dx / d, uz = dz / d;
        const am = (a.state === 'move' || a.state === 'attackmove') ? 0.5 : 1;
        a.x -= ux * push * am; a.z -= uz * push * am;
        b.x += ux * push * am; b.z += uz * push * am;
      }
    }
  }
  for (const u of us) { u.x = clamp(u.x, 14, WORLD_W - 14); u.z = clamp(u.z, 14, WORLD_H - 14); }
}

function checkWin() {
  // Per player: losing every building means defeat (units may still fight on),
  // but the player is only eliminated once nothing of theirs is left.
  for (const p of S.players) {
    if (!p.alive) continue;
    let hasB = false, hasU = false;
    for (const b of S.buildings) if (b.team === p.id && b.hp > 0) { hasB = true; break; }
    if (!hasB) for (const u of S.units) if (u.team === p.id && u.hp > 0) { hasU = true; break; }
    if (!hasB && !p.lostB) {
      p.lostB = true;
      if (S.mode === 'playing' && p.id === S.localPlayer && typeof onLocalBuildingsLost === 'function') onLocalBuildingsLost();
      else if (S.mode === 'playing' && typeof toast === 'function' && !p.isAI) {
        toast('فرمانده ' + p.name + ' (' + FACTIONS[p.faction].name + ') همهٔ ساختمان‌هایش را از دست داد', '');
      }
    }
    if (hasB) p.lostB = false;
    if (!hasB && !hasU) {
      p.alive = false;
      if (S.mode === 'playing' && typeof toast === 'function' && p.id !== S.localPlayer) {
        toast('فرمانده ' + p.name + ' (' + FACTIONS[p.faction].name + ') حذف شد', '');
      }
    }
  }
  // A team is defeated once none of its members has a building left.
  const teamHasB = {};
  for (const b of S.buildings) {
    if (b.hp <= 0) continue;
    const owner = S.players[b.team];
    if (owner && owner.alive) teamHasB[owner.team] = true;
  }
  for (const p of S.players) {
    if (p.alive && !teamHasB[p.team]) {
      p.alive = false;
      if (S.mode === 'playing' && p.id === S.localPlayer && typeof onLocalBuildingsLost === 'function') onLocalBuildingsLost();
    }
  }
  const teams = new Set();
  for (const p of S.players) if (p.alive) teams.add(p.team);
  const lp = S.players[S.localPlayer];
  const localTeamDead = lp && !S.players.some(q => q.team === lp.team && q.alive);
  if (S.players.length >= 2 && !S.over && (teams.size <= 1 || localTeamDead)) {
    S.over = true;
    S.winnerTeam = teams.size === 1 ? [...teams][0] : -1;
    if (localTeamDead) S.winnerTeam = [...teams].find(t => t !== lp.team);
    if (S.winnerTeam === undefined) S.winnerTeam = -1;
    S.overAt = S.time;
    if (typeof onGameOver === 'function') onGameOver();
  }
}

// =====================================================================
// Match setup
// =====================================================================
function startMatch(cfg) {
  S.config = cfg;
  S.mapId = cfg.mapId;
  const def = getMapDef(cfg.mapId);
  const M = makeMap(def);
  M.ores.forEach((o, i) => { o.id = i; o.credits = o.max; });
  S.M = M;
  S.players = []; S.units = []; S.buildings = []; S.projectiles = []; S.fx = []; S.timers = [];
  S.nextId = 1; S.entMap = new Map(); S.blockCount.fill(0);
  S.time = 0; S.over = false; S.winnerTeam = -1; S.selection = []; S.selectedB = 0;
  S.placeMode = null; S.abilityMode = null; S.modeTag = 'normal'; S.reconZones = [];
  S.fogVis.fill(0); S.fogExp.fill(0);
  S.netMode = cfg.netMode || null; S.isHost = !!cfg.isHost;
  S.localPlayer = cfg.localPlayer !== undefined ? cfg.localPlayer : 0;
  S.speed = cfg.speed || 1; S.baseSpeed = cfg.speed || 1;
  S.powerT = 0; S.checkT = 0; S.snapT = 0; S.shake = 0; S.netFx = []; S.lastNetFxT = 0;
  const startCredits = cfg.startCredits || 1200;
  cfg.players.forEach((pc, i) => {
    const p = {
      id: i, name: pc.name || ('فرمانده ' + fa(i + 1)), faction: pc.faction, color: pc.color || FACTIONS[pc.faction].color,
      team: pc.team || (i + 1), isAI: !!pc.isAI, diff: pc.diff || 'normal', alive: true, connected: pc.connected !== false,
      credits: startCredits + (pc.isAI ? DIFFS[pc.diff || 'normal'].bonus : 0), fuel: 70, fuelLow: false, fuelProd: 0, fuelUse: 0,
      powerProd: 0, powerUse: 0, powerOk: true, abilCd: {}, ironDomeT: 0, ai: null, level: 1, xp: 0,
      stats: { kills: 0, lost: 0, built: 0, mined: 0, dmg: 0, earned: 0, abilities: 0, intercepts: 0 },
      startX: 0, startZ: 0,
    };
    for (const k in ABILITIES) p.abilCd[k] = 0;
    S.players.push(p);
  });
  const n = S.players.length;
  const usedSpawns = {};
  for (let i = 0; i < n; i++) {
    const p = S.players[i];
    let si = (cfg.spawns && Number.isInteger(cfg.spawns[i])) ? cfg.spawns[i] : -1;
    if (si < 0 || si >= M.bases.length || usedSpawns[si]) {
      si = -1;
      for (let k = 0; k < M.bases.length; k++) if (!usedSpawns[k]) { si = k; break; }
      if (si < 0) si = i % M.bases.length;
    }
    usedSpawns[si] = true;
    p.spawnIndex = si;
    const base = M.bases[si];
    p.startX = base.x; p.startZ = base.z;
    let bx = base.x, bz = base.z;
    if (isBlockedAt(bx, bz, false)) {
      const f = nearestFreeCell(cellX(bx), cellZ(bz), false, 12);
      if (f) { bx = (f.i + 0.5) * CELL; bz = (f.j + 0.5) * CELL; }
    }
    const cc = addBuilding(i, 'cc', bx, bz, true, true);
    const sp = findSpawnPos(cc, 18);
    const h = addUnit(i, 'harvester', sp.x, sp.z, { free: true });
    if (h) h.autoOre = true;
    for (let k = 0; k < 2; k++) {
      const s2 = findSpawnPos(cc, 14);
      addUnit(i, FACTIONS[p.faction].inf[0], s2.x, s2.z, { free: true });
    }
    p.credits = startCredits + (p.isAI ? DIFFS[p.diff].bonus : 0);
  }
  for (const p of S.players) {
    recalcPower(p);
    if (p.isAI) makeAI(p, p.diff);
  }
  S.localTeam = S.players[S.localPlayer].team;
  S.mode = 'playing'; S.paused = false;
  recomputeFog();
  S.stats = { startT: performance.now() };
  if (typeof onMatchStart === 'function') onMatchStart();
}

// =====================================================================
// LAN snapshot (host authoritative)
// =====================================================================
function buildSnapshot() {
  const r = Math.round;
  return {
    t: 'snap', tm: r(S.time * 10) / 10, w: S.winnerTeam, ov: S.over ? 1 : 0,
    p: S.players.map(p => [r(p.credits), r(p.fuel), p.powerProd, p.powerUse, p.alive ? 1 : 0, p.team,
      Object.keys(ABILITIES).map(k => Math.ceil(p.abilCd[k] || 0)), r(p.ironDomeT * 10) / 10, r(p.stats.kills), r(p.stats.lost), r(p.fuelLow ? 1 : 0),
      p.level || 1, r(p.xp || 0)]),
    u: S.units.map(u => [u.id, u.team, UNIT_IDX[u.type], r(u.x), r(u.z), r(u.yaw * 100) / 100, r(u.hp), u.air ? (u.af || u.state) : u.state, r(u.cargo), u.temp ? 1 : 0, r(u.y), u.af || '', r(u.ammo || 0), r((u.bank || 0) * 100) / 100, u.buildId || 0]),
    b: S.buildings.map(b => [b.id, b.team, BLD_IDX[b.type], r(b.x), r(b.z), r(b.yaw * 100) / 100, r(b.hp), b.built ? 1 : 0,
      r(b.progress * 100) / 100, r(b.turretYaw * 100) / 100, b.queue.map(q => [UNIT_IDX[q.type], r(q.progress * 100) / 100]), b.builders || 0]),
    pr: S.projectiles.map(pr => [pr.id, pr.team, r(pr.x), r(pr.y), r(pr.z), r(pr.tx), r(pr.ty), r(pr.tz), pr.kind]),
    rz: S.reconZones.map(z => [z.team, r(z.x), r(z.z), r(z.r), r(z.t)]),
    fx: S.netFx.filter(e => e.t > S.time - 0.45).map(e => [r(e.x), r(e.z), e.s, r(e.t * 10) / 10]),
  };
}

function applySnapshot(msg) {
  if (!S.M) return;
  const wasOver = S.over;
  S.time = msg.tm; S.over = !!msg.ov; S.winnerTeam = msg.w;
  if (msg.fx) for (const f of msg.fx) {
    if (f[3] > S.lastNetFxT) { S.lastNetFxT = f[3]; addFx({ type: 'explode', x: f[0], y: terrainY(f[0], f[1]) + 1.5, z: f[1], s: f[2], big: f[2] > 1.3 }); }
  }
  if (S.over && !wasOver && typeof onGameOver === 'function') onGameOver();
  msg.p.forEach((a, i) => {
    const p = S.players[i]; if (!p) return;
    p.credits = a[0]; p.fuel = a[1]; p.powerProd = a[2]; p.powerUse = a[3]; p.alive = !!a[4]; p.team = a[5];
    const keys = Object.keys(ABILITIES);
    keys.forEach((k, j) => { p.abilCd[k] = a[6][j]; });
    p.ironDomeT = a[7]; p.stats.kills = a[8]; p.stats.lost = a[9]; p.fuelLow = !!a[10]; p.powerOk = p.powerProd >= p.powerUse;
    if (a[11] !== undefined) { p.level = a[11]; p.xp = a[12] || 0; }
  });
  // units
  const seenU = new Set();
  for (const a of msg.u) {
    const id = a[0]; seenU.add(id);
    let u = S.entMap.get(id);
    const def = UNITS[ALL_UNIT_KEYS[a[2]]];
    if (!u) {
      u = { id, kind: 'u', team: a[1], type: def.key, def, x: a[3], z: a[4], y: a[10] || 0, yaw: a[5], hp: a[6], maxHp: def.hp,
        state: a[7], cargo: a[8], temp: !!a[9], air: !!def.air, turretYaw: a[5], rotorT: 0, bobT: 0, cd: 0, targetId: 0, spawnT: S.time,
        af: a[11] || '', ammo: a[12] || 0, bank: a[13] || 0, alt: 0, pitch: 0 };
      S.units.push(u); S.entMap.set(id, u);
    } else {
      u.x = a[3]; u.z = a[4]; u.yaw = a[5]; u.hp = a[6]; u.state = a[7]; u.cargo = a[8];
      u.af = a[11] || u.af; u.ammo = a[12] || 0; u.bank = a[13] || 0; u.buildId = a[14] || 0;
    }
    if (def.air) u.y = a[10] || u.y; else updateUnitPos(u);
  }
  for (let i = S.units.length - 1; i >= 0; i--) {
    const u = S.units[i];
    if (!seenU.has(u.id)) { S.units.splice(i, 1); S.entMap.delete(u.id); if (S.selection.includes(u.id)) S.selection = S.selection.filter(x => x !== u.id); }
  }
  // buildings
  const seenB = new Set();
  for (const a of msg.b) {
    const id = a[0]; seenB.add(id);
    let b = S.entMap.get(id);
    const type = ALL_BLD_KEYS[a[2]], def = BUILDINGS[type];
    if (!b) {
      b = { id, kind: 'b', team: a[1], type, def, x: a[3], z: a[4], y: 0, yaw: a[5], hp: a[6], maxHp: def.hp, built: !!a[7],
        progress: a[8], turretYaw: a[9], dishYaw: 0, queue: [], cd: 0, targetId: 0, scanT: 0, animT: Math.random() * 6,
        name: bldName(S.players[a[1]].faction, type), totalTime: def.time };
      S.buildings.push(b); S.entMap.set(id, b);
    } else {
      b.hp = a[6]; b.built = !!a[7]; b.progress = a[8]; b.turretYaw = a[9]; b.builders = a[11] || 0;
    }
    b.queue = (a[10] || []).map(q => ({ type: ALL_UNIT_KEYS[q[0]], progress: q[1] }));
  }
  for (let i = S.buildings.length - 1; i >= 0; i--) {
    const b = S.buildings[i];
    if (!seenB.has(b.id)) { S.buildings.splice(i, 1); S.entMap.delete(b.id); if (S.selection.includes(b.id)) S.selection = S.selection.filter(x => x !== b.id); }
  }
  // projectiles (visual only)
  S.projectiles = (msg.pr || []).map(a => ({ id: a[0], team: a[1], x: a[2], y: a[3], z: a[4], tx: a[5], ty: a[6], tz: a[7], kind: a[8], splash: 0 }));
  S.reconZones = (msg.rz || []).map(z => ({ team: z[0], x: z[1], z: z[2], r: z[3], t: z[4] }));
  S.fogT -= 0.1;
  if (S.fogT <= 0) { S.fogT = 0.25; recomputeFog(); }
}
