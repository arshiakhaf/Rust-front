/* =====================================================================
   بخش ۵ب: منطق پرواز — جنگنده/بمب‌افکن (حملهٔ دقیق)، پهپاد شناسایی مسلح
   (گشت‌زنی و موشک)، پهپادهای انتحاری (شاهد-۱۳۶، شاهد-۲۳۸ جت، آرش گشت‌زن)
   و بالگردها (شناور، بدون بازگشت به فرودگاه)
   ===================================================================== */
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

function airHome(u) {
  let h = u.homeId ? findEnt(u.homeId) : null;
  if (!h || h.dead || h.hp <= 0 || h.team !== u.team) {
    h = null; let bd = 1e12;
    for (const b of S.buildings) {
      if (b.team !== u.team || b.hp <= 0 || b.dead) continue;
      const d = dist2(b.x, b.z, u.x, u.z) * (b.type === 'airfield' ? 0.12 : (b.built ? 1 : 3));
      if (d < bd) { bd = d; h = b; }
    }
    u.homeId = h ? h.id : 0;
  }
  return h;
}
// 4 numbered parking pads on every airfield (local offsets from the airfield centre)
const AIR_PADS = [[-33, 10], [-11, 10], [11, 10], [33, 10]];
function airParkIndex(u, home) {
  if (home.type !== 'airfield') return 0;
  const list = S.units.filter(q => q.team === u.team && q.homeId === home.id && q.air && q.def.arch !== 'heli' && !q.temp && q.hp > 0);
  list.sort((a, b) => a.id - b.id);
  const idx = list.findIndex(q => q.id === u.id);
  return idx < 0 ? (u.id % 4) : (idx % 4);
}
function airParkSpot(u, home) {
  if (home.type === 'airfield') {
    const pad = AIR_PADS[airParkIndex(u, home)];
    return { x: home.x + pad[0], z: home.z + pad[1], yaw: Math.PI / 2 };
  }
  return { x: home.x - 10 + ((u.id * 5) % 3) * 10, z: home.z - 10 + ((u.id * 3) % 3) * 10, yaw: 0 };
}
function keepInBounds(u) {
  const m = 46;
  if (u.x < m) { u.x = m; u.yaw = angLerp(u.yaw, Math.PI / 2, 0.08); }
  else if (u.x > WORLD_W - m) { u.x = WORLD_W - m; u.yaw = angLerp(u.yaw, -Math.PI / 2, 0.08); }
  if (u.z < m) { u.z = m; u.yaw = angLerp(u.yaw, 0, 0.08); }
  else if (u.z > WORLD_H - m) { u.z = WORLD_H - m; u.yaw = angLerp(u.yaw, Math.PI, 0.08); }
}
function flyTo(u, tx, tz, ap, dt) {
  const desired = Math.atan2(tx - u.x, tz - u.z);
  const diff = angDiff(u.yaw, desired);
  const maxTurn = ap.turn * dt;
  u.yaw += clamp(diff, -maxTurn, maxTurn);
  u.bank = lerp(u.bank || 0, clamp(diff * 0.85, -0.55, 0.55), Math.min(1, dt * 4));
  u.speedNow = lerp(u.speedNow || ap.speed, ap.speed, Math.min(1, dt * 2));
  u.alt = lerp(u.alt, ap.alt, Math.min(1, dt * 1.8));
  u.pitch = lerp(u.pitch || 0, 0, Math.min(1, dt * 3));
  u.x += Math.sin(u.yaw) * u.speedNow * dt;
  u.z += Math.cos(u.yaw) * u.speedNow * dt;
  keepInBounds(u);
}
function startTakeoff(u, ap, home) {
  u.af = 'takeoff'; u.speedNow = ap.speed * 0.38; u.alt = 1.2;
  if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw; }
  u.ammo = u.ammoMax;
}

// auto-engage radius: an idle aircraft only reacts to enemies inside this radius of itself
function airAutoRange(u) { return Math.max((u.def.range || 0) * 1.6, (u.def.vision || 260) * 0.72); }
function findAirTarget(u, x, z, radius, groundOnly) {
  let best = null, bd = radius * radius;
  for (const o of S.units) {
    if (o.team === u.team || o.hp <= 0 || o.dead) continue;
    if (groundOnly && o.air) continue;
    const dd = dist2(x, z, o.x, o.z);
    if (dd > bd) continue;
    if (!canHit(u, o)) continue;
    bd = dd; best = o;
  }
  for (const o of S.buildings) {
    if (o.team === u.team || o.hp <= 0 || o.dead) continue;
    const dd = dist2(x, z, o.x, o.z);
    if (dd > bd) continue;
    if (!canHit(u, o)) continue;
    bd = dd; best = o;
  }
  return best;
}
function targetRadiusOf(t) { return t ? (t.kind === 'b' ? t.def.radius * 0.9 : Math.max(10, t.def.radius)) : 10; }

function fireAirRocket(u, t, ap) {
  const ax = u.x + Math.sin(u.yaw) * 7, az = u.z + Math.cos(u.yaw) * 7;
  spawnProjectile({ team: u.team, x: ax, y: u.y - 1.0, z: az, target: t, speed: 430, dmg: ap.dmg, splash: ap.splash, kind: 'rocket', srcType: u.def.key, missile: true, homing: false, aimYaw: u.yaw, arcH: 6, wc: 'rocket' });
  addFx({ type: 'muzzle', x: ax, y: u.y - 1.0, z: az, tx: t.x, ty: t.y + 1, tz: t.z, kind: 'rocket' });
  sfx('rocket', u.x, u.z);
}
function fireAirMissile(u, t, ap) {
  const ax = u.x + Math.sin(u.yaw) * 6, az = u.z + Math.cos(u.yaw) * 6;
  spawnProjectile({ team: u.team, x: ax, y: u.y - 1.0, z: az, target: t, speed: 390, dmg: ap.dmg, splash: ap.splash, kind: 'missile', srcType: u.def.key, missile: true, homing: true, aimYaw: u.yaw, wc: 'rocket', turn: 3.0 });
  addFx({ type: 'muzzle', x: ax, y: u.y - 1.0, z: az, tx: t.x, ty: t.y + 1, tz: t.z, kind: 'missile' });
  sfx('rocket', u.x, u.z);
}

// ---------- KAMIKAZE (Shahed-136 prop, Shahed-238 jet, Arash fast loiter) ----------
// RULES: parked on the airfield pad until explicitly ordered. Never auto-engages anything.
// An explicit attack order dives on that one target only; if it dies first the drone aborts home.
// Attack-move orders may pick up targets near the destination. Plain move = reposition & hold.
function updateKamikaze(u, dt, p) {
  const ap = AIR[u.def.arch] || { alt: 26, speed: 132, turn: 1.1 };
  u.cd -= dt; u.trailT -= dt;
  const trail = () => { if (u.trailT <= 0) { u.trailT = ap.jet ? 0.03 : 0.06; addFx({ type: 'trail', x: u.x, y: u.y - 0.4, z: u.z, big: !!ap.jet }); } };

  // --- parked on the pad: wait for orders ---
  if (!u.af || u.af === 'landed' || u.af === 'rearm') {
    u.af = 'landed'; u.speedNow = 0; u.bank = 0; u.pitch = 0;
    u.alt = lerp(u.alt || 1.1, 1.1, Math.min(1, dt * 5));
    const home = airHome(u);
    if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = angLerp(u.yaw, sp.yaw, Math.min(1, dt * 2)); }
    if (!u.order) return;
    u.af = 'takeoff'; u.speedNow = ap.speed * 0.38; u.alt = 1.2;
    if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw; }
  }
  if (u.af === 'takeoff') {
    u.speedNow = Math.min(ap.speed, (u.speedNow || ap.speed * 0.4) + 62 * dt);
    u.alt = Math.min(ap.alt, (u.alt || 1.2) + 22 * dt);
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    keepInBounds(u); u.pitch = 0.14; u.bank = 0;
    if (!u.order) u.af = 'rtb';
    else if (u.alt >= ap.alt - 0.6) u.af = 'outbound';
    trail();
    return;
  }

  // --- resolve target: ONLY from orders (explicit entity, or attack-move near the destination) ---
  let tgt = (u.order && u.order.tid) ? findEnt(u.order.tid) : null;
  if (tgt && (tgt.hp <= 0 || tgt.dead || S.players[tgt.team].team === p.team)) tgt = null;
  if (u.order && u.order.explicit && !tgt) { u.order = null; u.af = 'rtb'; }
  if (u.order && tgt) { u.order.x = tgt.x; u.order.z = tgt.z; }
  if (!u.order) u.af = 'rtb';
  if (u.order && !tgt && u.order.am && u.scanT <= 0) {
    u.scanT = 0.3;
    const t2 = findAirTarget(u, u.order.x, u.order.z, 180, false);
    if (t2) { u.order.tid = t2.id; tgt = t2; u.order.x = t2.x; u.order.z = t2.z; }
  }

  if (u.af === 'rtb') {
    const home = airHome(u);
    if (!home) {
      u.alt = lerp(u.alt, ap.alt, Math.min(1, dt * 1.5));
      u.speedNow = lerp(u.speedNow || ap.speed, ap.speed * 0.62, Math.min(1, dt));
      u.yaw += dt * 0.35; u.bank = lerp(u.bank || 0, 0.22, Math.min(1, dt * 2));
      u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
      keepInBounds(u);
      if (u.order) u.af = 'outbound';
    } else {
      const sp = airParkSpot(u, home);
      flyTo(u, sp.x, sp.z, ap, dt);
      if (Math.hypot(sp.x - u.x, sp.z - u.z) < 150) { u.af = 'landing'; u.landX = sp.x; u.landZ = sp.z; u.landYaw = sp.yaw; }
    }
    trail(); return;
  }
  if (u.af === 'landing') {
    u.speedNow = Math.max(ap.speed * 0.3, (u.speedNow || ap.speed) - 55 * dt);
    u.alt = Math.max(1.1, u.alt - 17 * dt);
    const dd = Math.hypot(u.landX - u.x, u.landZ - u.z);
    if (dd > 4) u.yaw = angLerp(u.yaw, Math.atan2(u.landX - u.x, u.landZ - u.z), Math.min(1, dt * 2.4));
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    u.pitch = -0.1; u.bank = 0;
    if (u.alt <= 1.3 && dd < 30) {
      u.af = 'landed'; u.alt = 1.1; u.speedNow = 0; u.order = null;
      const home = airHome(u);
      if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw; }
      addFx({ type: 'smoke', x: u.x, y: Math.max(terrainY(u.x, u.z), WATER_Y) + 1, z: u.z, s: 0.7 });
    }
    trail(); return;
  }

  // --- outbound / loiter(hold) / dive ---
  const ox = u.order ? u.order.x : u.x, oz = u.order ? u.order.z : u.z;
  const tx = tgt ? tgt.x : ox, tz = tgt ? tgt.z : oz;
  const dd = Math.hypot(tx - u.x, tz - u.z);
  if (!u.order) u.af = 'rtb';
  else if (u.af === 'loiter' || (!tgt && dd < 60 && u.af === 'outbound')) {
    u.af = 'loiter';
    u.loiterA = (u.loiterA || 0) + (ap.speed / 80) * dt * 0.9;
    flyTo(u, ox + Math.cos(u.loiterA) * 80, oz + Math.sin(u.loiterA) * 80, ap, dt);
    u.alt = lerp(u.alt, ap.alt, Math.min(1, dt * 1.5));
    if (tgt) u.af = 'dive';
  } else if (u.af === 'dive') {
    if (!tgt) { u.af = (u.order && u.order.am) ? 'outbound' : 'rtb'; }
    else {
      const contactR = Math.max(11, targetRadiusOf(tgt) + 5);
      const lead = clamp(dd / Math.max(60, (u.speedNow || ap.speed) * 1.15), 0, 0.5);
      const ptx = tx + (tgt.vx || 0) * lead, ptz = tz + (tgt.vz || 0) * lead;
      u.alt = Math.max(2.0, u.alt - 26 * dt);
      u.speedNow = Math.min(ap.speed * 1.3, (u.speedNow || ap.speed) + 45 * dt);
      const desired = Math.atan2(ptx - u.x, ptz - u.z);
      const turnD = angDiff(u.yaw, desired);
      u.yaw = angLerp(u.yaw, desired, Math.min(1, dt * 5.5));
      u.bank = lerp(u.bank || 0, clamp(turnD, -0.4, 0.4), Math.min(1, dt * 4));
      u.pitch = -0.32;
      u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
      keepInBounds(u);
      if (dd < contactR || dist2(tgt.x, tgt.z, u.x, u.z) < contactR * contactR) {
        const gy = Math.max(terrainY(u.x, u.z), WATER_Y);
        const dmg = u.def.dmg || 150;
        damageEntity(tgt, dmg, u.team, u.def.key, u);
        explodeAt(u.x, u.z, 58, dmg * 0.3, u.team, u.def.key, 1.5);
        addFx({ type: 'explode', x: u.x, y: gy + 2, z: u.z, s: 1.6, big: true });
        sfx('explode', u.x, u.z);
        killEntity(u, -1, true);
        return;
      }
    }
  } else { // outbound
    flyTo(u, tx, tz, ap, dt);
    if (tgt && dd < 95) u.af = 'dive';
  }
  trail();
}

// ---------- FIXED WING: fighter / bomber / recon UAV / drone ----------
function updateFixedWing(u, dt, p) {
  const ap = AIR[u.def.arch]; if (!ap) return;
  if (u.def.kamikaze) { updateKamikaze(u, dt, p); return; }
  const M = S.M;
  const home = airHome(u);
  u.trailT -= dt; u.gunT -= dt; u.dropT -= dt; u.cd -= dt;
  const curState = u.af || 'landed';
  const isRecon = ap.role === 'recon';

  if (curState === 'landed') {
    if (u.order && u.ammo > 0) { startTakeoff(u, ap, home); }
    else if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = angLerp(u.yaw, sp.yaw, Math.min(1, dt * 2)); u.alt = 1.1; u.speedNow = 0; }
    u.pitch = 0; u.bank = 0;
  } else if (curState === 'rearm') {
    // parked on the airfield: reload ammunition AND repair hull damage (4% HP/s); waits until both done
    if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z; u.yaw = angLerp(u.yaw, sp.yaw, Math.min(1, dt * 2)); }
    u.alt = 1.1; u.speedNow = 0; u.bank = 0; u.pitch = 0;
    if (u.ammo < u.ammoMax) u.ammo = Math.min(u.ammoMax, u.ammo + dt * (u.ammoMax / Math.max(1, ap.rearm)));
    if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.04 * dt);
    u._fxT = (u._fxT || 0) - dt;
    if (u._fxT <= 0 && (u.hp < u.maxHp - 1 || u.ammo < u.ammoMax - 0.01)) { u._fxT = 0.45; addFx({ type: 'spark', x: u.x + rand(-5, 5), y: (u.y || 3) + 2, z: u.z + rand(-5, 5), s: 1 }); if (Math.random() < 0.5) sfx('repair', u.x, u.z); }
    if (u.ammo >= u.ammoMax - 0.01 && u.hp >= u.maxHp - 0.5) {
      if (u.order) startTakeoff(u, ap, home); else u.af = 'landed';
    }
  } else if (curState === 'takeoff') {
    u.speedNow = Math.min(ap.speed, u.speedNow + 60 * dt);
    u.alt = Math.min(ap.alt, u.alt + 21 * dt);
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    keepInBounds(u);
    u.pitch = 0.14; u.bank = 0;
    if (u.alt >= ap.alt - 0.6) {
      if (u.order && u.ammo > 0) u.af = 'outbound'; else u.af = 'rtb';
    }
  } else if (curState === 'outbound') {
    // resolve the order target: only valid enemy entities are attacked
    let tgt = (u.order && u.order.tid) ? findEnt(u.order.tid) : null;
    if (tgt && (tgt.hp <= 0 || tgt.dead || S.players[tgt.team].team === p.team)) tgt = null;
    if (tgt && u.order) { u.order.x = tgt.x; u.order.z = tgt.z; }
    else if (u.order) {
      // Air units engage ONLY their specified target, or enemies found at an attack-move destination.
      // An explicit target that is gone ends the sortie; plain move flies there and back without firing.
      if (u.order.explicit) { u.order = null; }
      else {
        u.order.tid = 0;
        if (u.order.am && u.scanT <= 0) {
          u.scanT = 0.35;
          const t2 = findAirTarget(u, u.order.x, u.order.z, 260, false);
          if (t2) { u.order.tid = t2.id; tgt = t2; u.order.x = t2.x; u.order.z = t2.z; }
        }
      }
      if (u.order && !tgt && !u.order.am && dist2(u.x, u.z, u.order.x, u.order.z) < 60 * 60) {
        // reached the ordered point, nothing ordered to attack: go home
        u.af = 'rtb';
      }
    }
    if (!u.order || u.ammo <= 0) { u.af = 'rtb'; }
    else {
      const tx = u.order.x, tz = u.order.z;
      flyTo(u, tx, tz, ap, dt);
      const dd = Math.hypot(tx - u.x, tz - u.z);
      if (isRecon) {
        // armed recon UAV: loiter over the target area and fire missiles at valid enemies
        if (dd < 90) { u.af = 'loiter'; u.loiterT = ap.loiter; u.passX = tx; u.passZ = tz; u.loiterA = Math.atan2(u.z - tz, u.x - tx); }
      } else if (ap.role === 'bomber') {
        // level bomber: start the bombing pass only with a real target (entity or ordered bomb point)
        if ((tgt || (u.order && u.order.bombPoint)) && dd < ap.passLen * 0.62 + 40) {
          u.passX = tx; u.passZ = tz;
          u.passDir = Math.atan2(tx - u.x, tz - u.z);
          u.passT = 0; u.bombsDropped = 0;
          u.af = 'attack';
          u.yaw = angLerp(u.yaw, u.passDir, 0.7);
        }
      } else {
        // fighter: attack run along the specified target only
        if (tgt && dd < ap.passLen * 0.5 + 40) {
          u.passX = tx; u.passZ = tz;
          u.passDir = Math.atan2(tx - u.x, tz - u.z);
          u.passT = 0;
          u.af = 'attack';
          u.yaw = angLerp(u.yaw, u.passDir, 0.8);
        }
      }
    }
  } else if (curState === 'loiter') {
    // recon / armed UAV: circle the area, shoot missiles at enemies inside the loiter zone
    const tx = u.passX, tz = u.passZ;
    u.loiterT -= dt;
    u.loiterA += (ap.speed / ap.loiterR) * dt * 0.95;
    const gx = tx + Math.cos(u.loiterA) * ap.loiterR, gz = tz + Math.sin(u.loiterA) * ap.loiterR;
    flyTo(u, gx, gz, ap, dt);
    if (u.scanT <= 0) {
      u.scanT = 0.3;
      if (u.order && u.order.explicit) {
        const et = u.order.tid ? findEnt(u.order.tid) : null;
        u.retTarget = (et && et.hp > 0 && !et.dead) ? et.id : 0;
      } else if (u.order && u.order.am) {
        const t = findAirTarget(u, tx, tz, ap.loiterR + (u.def.range || 150) + 60, true);
        u.retTarget = t ? t.id : 0;
      } else u.retTarget = 0; // plain move: recon only, never fires on its own
    }
    const rt = u.retTarget ? findEnt(u.retTarget) : null;
    if (rt && rt.hp > 0 && !rt.dead && u.cd <= 0 && u.ammo > 0) {
      const d2 = dist2(u.x, u.z, rt.x, rt.z);
      if (d2 < (ap.loiterR + 90) * (ap.loiterR + 90)) {
        // face the target before launching (loitering UAV turns toward it)
        const want = Math.atan2(rt.x - u.x, rt.z - u.z);
        u.yaw = angLerp(u.yaw, want, Math.min(1, dt * 3));
        if (Math.abs(angDiff(u.yaw, want)) < 0.5) { fireAirMissile(u, rt, ap); u.ammo--; u.cd = 1.05; }
      }
    } else if (rt && u.cd <= 0 && u.ammo > 0) {
      const want = Math.atan2(rt.x - u.x, rt.z - u.z);
      u.yaw = angLerp(u.yaw, want, Math.min(1, dt * 3));
    }
    if (u.loiterT <= 0 || u.ammo <= 0) {
      if (u.order && u.order.am && u.ammo > 0) {
        const t = findAirTarget(u, u.order.x, u.order.z, 300, false);
        if (t) { u.order.tid = t.id; u.order.x = t.x; u.order.z = t.z; u.af = 'outbound'; }
        else u.af = 'rtb';
      } else u.af = 'rtb';
    }
  } else if (curState === 'attack' && ap.role === 'bomber') {
    // straight bombing run; bombs only released when the predicted impact point is on the target
    u.speedNow = ap.speed;
    u.yaw = angLerp(u.yaw, u.passDir, Math.min(1, dt * 1.8));
    u.bank = lerp(u.bank || 0, 0, Math.min(1, dt * 4));
    u.pitch = 0;
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    keepInBounds(u);
    u.passT += dt;
    let tgt = (u.order && u.order.tid) ? findEnt(u.order.tid) : null;
    if (tgt && (tgt.hp <= 0 || tgt.dead)) tgt = null;
    if (u.order && u.order.explicit && !tgt && !(u.order && u.order.bombPoint)) u.af = 'rtb'; // target gone: abort, no blind bombing
    if (tgt) { u.passX = tgt.x; u.passZ = tgt.z; } else if (u.order) { u.passX = u.order.x; u.passZ = u.order.z; }
    const dx = u.x - u.passX, dz = u.z - u.passZ;
    const along = dx * Math.sin(u.passDir) + dz * Math.cos(u.passDir);
    const perp = Math.abs(dx * Math.cos(u.passDir) - dz * Math.sin(u.passDir));
    if (u.dropT <= 0 && u.ammo > 0 && u.passT > 0.25) {
      // predicted bomb impact for a release right now
      const vx = Math.sin(u.yaw) * u.speedNow, vz = Math.cos(u.yaw) * u.speedNow;
      const gy = Math.max(terrainY(u.passX, u.passZ), WATER_Y);
      const lead = clamp(Math.sqrt(2 * Math.max(4, u.y - gy) / 26) + 0.12, 0.25, 1.1);
      const ix = u.x + vx * lead, iz = u.z + vz * lead;
      // release only onto a live specified target or a player-ordered bomb point — never empty ground
      const tr = tgt ? targetRadiusOf(tgt) + ap.splash * 0.25 : ((u.order && u.order.bombPoint) ? ap.splash * 0.45 : -1);
      const err = Math.hypot(ix - u.passX, iz - u.passZ);
      if (err <= tr + 2 && along < 60) {
        dropBomb(u, ap, tgt, lead, ix, iz);
        u.dropT = 0.18; u.ammo--; u.bombsDropped = (u.bombsDropped || 0) + 1;
      }
    }
    const passed = along > ap.passLen * 0.45 + 30;
    const offLine = perp > 140 && along > 20;
    if (passed || offLine || u.passT > 9 || u.ammo <= 0) {
      // another pass only if there is still a valid target and ammo (attack-move / attack orders)
      let again = null;
      if (u.ammo > 0 && u.order && u.order.am) again = findAirTarget(u, u.order.x, u.order.z, 320, false);
      else if (u.ammo > 0 && tgt && u.order && !u.order.am && u.order.tid === tgt.id && u.bombsDropped < 3) again = tgt;
      if (again) { u.order.tid = again.id; u.order.x = again.x; u.order.z = again.z; u.af = 'outbound'; }
      else u.af = 'rtb';
    }
  } else if (curState === 'attack') {
    // fighter strafing run: guns + rockets while the target is in front and in range
    u.speedNow = ap.speed;
    u.yaw = angLerp(u.yaw, u.passDir, Math.min(1, dt * 2.2));
    u.bank = lerp(u.bank || 0, 0, Math.min(1, dt * 4));
    u.pitch = 0;
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    keepInBounds(u);
    u.passT += dt;
    let tgt = (u.order && u.order.tid) ? findEnt(u.order.tid) : null;
    if (tgt && (tgt.hp <= 0 || tgt.dead)) tgt = null;
    if (tgt) { u.passX = tgt.x; u.passZ = tgt.z; } else if (u.order) { u.passX = u.order.x; u.passZ = u.order.z; }
    const dx = u.x - u.passX, dz = u.z - u.passZ;
    const along = dx * Math.sin(u.passDir) + dz * Math.cos(u.passDir);
    const perp = Math.abs(dx * Math.cos(u.passDir) - dz * Math.sin(u.passDir));
    if (u.gunT <= 0) {
      const t = tgt ? tgt : ((u.order && u.order.am) ? findAirTarget(u, u.passX, u.passZ, 140, true) : null);
      if (t && dist2(u.x, u.z, t.x, t.z) < ap.gunRange * ap.gunRange && perp < 70) {
        spawnProjectile({ team: u.team, x: u.x + Math.sin(u.yaw) * 8, y: u.y - 0.8, z: u.z + Math.cos(u.yaw) * 8, target: t, speed: 780, dmg: 9, kind: 'bullet', srcType: u.def.key, missile: false, homing: false, aimYaw: u.yaw, wc: 'bullet' });
        addFx({ type: 'muzzle', x: u.x + Math.sin(u.yaw) * 8, y: u.y - 0.8, z: u.z + Math.cos(u.yaw) * 8, tx: t.x, ty: t.y + 1, tz: t.z, kind: 'bullet' });
        sfx('mg', u.x, u.z); u.gunT = 0.08;
      } else u.gunT = 0.15;
    }
    if (u.cd <= 0 && u.ammo > 0 && perp < 60) {
      const t = tgt ? tgt : ((u.order && u.order.am) ? findAirTarget(u, u.passX, u.passZ, 170, true) : null);
      if (t) { fireAirRocket(u, t, ap); u.ammo--; u.cd = 0.45; }
    }
    if (along > ap.passLen * 0.45 + 30 || u.passT > 7 || u.ammo <= 0) {
      let again = null;
      if (u.ammo > 0 && u.order && u.order.am) again = findAirTarget(u, u.order.x, u.order.z, 280, false);
      else if (u.ammo > 0 && tgt && u.order && !u.order.am && u.order.tid === tgt.id) again = tgt;
      if (again) { u.order.tid = again.id; u.order.x = again.x; u.order.z = again.z; u.af = 'outbound'; }
      else u.af = 'rtb';
    }
  } else if (curState === 'rtb') {
    if (!home) {
      // no airfield: orbit and rearm in the air
      u.rearmT -= dt;
      u.alt = lerp(u.alt, ap.alt, Math.min(1, dt * 1.5));
      u.speedNow = lerp(u.speedNow || ap.speed, ap.speed * 0.72, Math.min(1, dt));
      u.yaw += dt * 0.55;
      u.bank = lerp(u.bank || 0, 0.3, Math.min(1, dt * 2));
      u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
      keepInBounds(u);
      if (u.rearmT <= 0) { u.ammo = u.ammoMax; u.rearmT = 1; u.af = (u.order && u.ammo > 0) ? 'outbound' : 'landed'; if (u.af === 'landed' && u.order) u.af = 'outbound'; }
    } else {
      const sp = airParkSpot(u, home);
      flyTo(u, sp.x, sp.z, ap, dt);
      const dd = Math.hypot(sp.x - u.x, sp.z - u.z);
      if (dd < 150) { u.af = 'landing'; u.landX = sp.x; u.landZ = sp.z; u.landYaw = sp.yaw; }
    }
  } else if (curState === 'landing') {
    u.speedNow = Math.max(ap.speed * 0.3, (u.speedNow || ap.speed) - 55 * dt);
    u.alt = Math.max(1.1, u.alt - 17 * dt);
    const dd = Math.hypot(u.landX - u.x, u.landZ - u.z);
    if (dd > 4) { const yawTo = Math.atan2(u.landX - u.x, u.landZ - u.z); u.yaw = angLerp(u.yaw, yawTo, Math.min(1, dt * 2.4)); }
    u.x += Math.sin(u.yaw) * u.speedNow * dt; u.z += Math.cos(u.yaw) * u.speedNow * dt;
    u.pitch = -0.1; u.bank = 0;
    if (u.alt <= 1.3 && dd < 30) {
      u.af = 'rearm'; u.rearmT = ap.rearm; u.alt = 1.1; u.speedNow = 0;
      const sp = home ? airParkSpot(u, home) : { x: u.landX, z: u.landZ, yaw: u.landYaw };
      u.x = sp.x; u.z = sp.z; u.yaw = sp.yaw;
      addFx({ type: 'smoke', x: u.x, y: Math.max(terrainY(u.x, u.z), WATER_Y) + 1, z: u.z, s: 0.7 });
    }
  }
  // NOTE: aircraft never auto-engage. Without an order they RTB; with one they only hit their specified target (or attack-move targets at the destination).

  // contrail
  if (u.af !== 'landed' && u.af !== 'rearm' && u.trailT <= 0) {
    u.trailT = 0.06;
    addFx({ type: 'trail', x: u.x, y: u.y - 0.4, z: u.z, big: u.def.arch === 'bomber' });
  }
}

function dropBomb(u, ap, tgt, lead, ixRef, izRef) {
  // release a bomb that falls along the aircraft's flight path and lands at the predicted point
  const vx = Math.sin(u.yaw) * u.speedNow, vz = Math.cos(u.yaw) * u.speedNow;
  const x0 = u.x, z0 = u.z;
  const tx = clamp(x0 + vx * lead, 24, WORLD_W - 24), tz = clamp(z0 + vz * lead, 24, WORLD_H - 24);
  const y0 = u.y - 1.6, ty = Math.max(terrainY(tx, tz), WATER_Y) + 0.6;
  S.projectiles.push({
    id: S.nextId++, team: u.team, x: x0, y: y0, z: z0, sx: x0, sy: y0, sz: z0, tx, ty, tz,
    speed: 0, dmg: ap.dmg, splash: ap.splash, kind: 'bomb', srcType: u.def.key, missile: false, homing: false,
    targetId: tgt ? tgt.id : 0, t: 0, dur: 1, life: 3, bombT: 0, bombDur: lead, bombVx: vx, bombVz: vz, bombX0: x0, bombZ0: z0,
    vx, vy: 0, vz, dbgX: u.passX, dbgZ: u.passZ, dbgIx: ixRef ? ixRef : tx, dbgIz: izRef ? izRef : tz,
  });
  if (S.projectiles.length > 260) S.projectiles.shift();
  sfx('rocket', u.x, u.z);
}

// Helicopter docking cycle: when out of ammo or badly damaged, RTB to the airfield pad, land,
// reload + repair (4.5% HP/s), then take off again. Called at the top of updateUnit.
// Returns true while docking/repairing (normal ground combat is skipped then).
function heliDockTick(u, dt, p) {
  if (!u.heliDock) u.heliDock = 0;
  if (u.heliDock === 0) {
    if (u.ammo <= 0 || u.hp < u.maxHp * 0.4) u.heliDock = 1;
    else { if (u.ammo < u.ammoMax) u.ammo = Math.min(u.ammoMax, u.ammo + dt * 1.2); return false; }
  }
  if (u.heliDock === 1) {
    u.state = 'idle'; u.targetId = 0;
    const home = airHome(u);
    if (!home) {
      // no airfield left: hover-repair slowly in place until combat-worthy again
      if (u.ammo < u.ammoMax) u.ammo = Math.min(u.ammoMax, u.ammo + dt * 1.5);
      if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.02 * dt);
      if (u.hp > u.maxHp * 0.7 && u.ammo >= u.ammoMax - 0.01) u.heliDock = 0;
      return true;
    }
    const sp = airParkSpot(u, home);
    const gx = sp.x + ((u.id % 3) - 1) * 16, gz = sp.z + 14;
    stepToward(u, dt, gx, gz);
    if (Math.hypot(gx - u.x, gz - u.z) < 42) { u.heliDock = 2; u.af = 'landed'; }
    return true;
  }
  // docked on the pad: reload + repair, then lift off
  const home = airHome(u);
  if (home) { const sp = airParkSpot(u, home); u.x = sp.x; u.z = sp.z + 14; }
  if (u.af !== 'landed') u.af = 'landed';
  u.alt = Math.max(1.1, (u.alt || 17) - 30 * dt); u.speedNow = 0;
  if (u.ammo < u.ammoMax) u.ammo = Math.min(u.ammoMax, u.ammo + dt * (u.ammoMax / 4));
  if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.045 * dt);
  u._fxT = (u._fxT || 0) - dt;
  if (u._fxT <= 0 && (u.hp < u.maxHp - 1 || u.ammo < u.ammoMax - 0.01)) { u._fxT = 0.5; addFx({ type: 'spark', x: u.x + rand(-4, 4), y: (u.y || 3) + 2, z: u.z + rand(-4, 4), s: 1 }); if (Math.random() < 0.5) sfx('repair', u.x, u.z); }
  if (u.hp >= u.maxHp - 0.5 && u.ammo >= u.ammoMax - 0.01) { u.heliDock = 0; u.af = 'hover'; u.alt = Math.max(17, u.alt || 17); }
  return true;
}
function updateHeli(u, dt, p) { return heliDockTick(u, dt, p); }
