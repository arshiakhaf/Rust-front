/* =====================================================================
   بخش ۶ج: همگام‌سازی موجودیت‌ها، پرتابه‌ها، ذرات و رندر فریم
   ===================================================================== */
function makeBar(h, color) {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(G_PLANE, new THREE.MeshBasicMaterial({ color: 0x0a0d12, transparent: true, opacity: 0.75, depthTest: false }));
  bg.scale.set(1.1, 0.14, 1); bg.renderOrder = 12;
  const fg = new THREE.Mesh(G_PLANE, new THREE.MeshBasicMaterial({ color: color, depthTest: false }));
  fg.scale.set(1.0, 0.09, 1); fg.renderOrder = 13; fg.position.z = 0.01;
  g.add(bg); g.add(fg);
  g.userData.fg = fg; g.visible = false;
  return g;
}

// ---------- building role badge sprites (billboard) ----------
function drawRoleGlyph(ctx, type, s) {
  const cx = s / 2, cy = s / 2;
  ctx.lineWidth = s * 0.075; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  const bolt = () => { ctx.beginPath(); ctx.moveTo(cx + 6, cy - 22); ctx.lineTo(cx - 12, cy + 3); ctx.lineTo(cx - 1, cy + 3); ctx.lineTo(cx - 6, cy + 22); ctx.lineTo(cx + 13, cy - 4); ctx.lineTo(cx + 2, cy - 4); ctx.closePath(); ctx.fill(); };
  const star = (r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r; const a = -Math.PI / 2 + i * Math.PI / 5; const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.fill(); };
  switch (type) {
    case 'cc': star(21); break;
    case 'power': bolt(); break;
    case 'refinery': ctx.beginPath(); ctx.moveTo(cx, cy - 21); ctx.bezierCurveTo(cx + 16, cy - 2, cx + 14, cy + 18, cx, cy + 20); ctx.bezierCurveTo(cx - 14, cy + 18, cx - 16, cy - 2, cx, cy - 21); ctx.fill(); break;
    case 'bank': ctx.beginPath(); ctx.arc(cx, cy, 19, 0, TAU); ctx.stroke(); ctx.font = 'bold 26px Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', cx, cy + 2); break;
    case 'barracks': ctx.beginPath(); ctx.arc(cx, cy - 11, 8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx - 17, cy + 20); ctx.quadraticCurveTo(cx, cy - 2, cx + 17, cy + 20); ctx.closePath(); ctx.fill(); break;
    case 'factory': for (let i = 0; i < 3; i++) ctx.fillRect(cx - 20 + i * 14, cy - 8 - (i === 1 ? 12 : 0), 11, 30 + (i === 1 ? 12 : 0)); break;
    case 'airfield': ctx.beginPath(); ctx.moveTo(cx, cy - 22); ctx.lineTo(cx + 7, cy - 2); ctx.lineTo(cx + 23, cy + 6); ctx.lineTo(cx + 23, cy + 11); ctx.lineTo(cx + 6, cy + 7); ctx.lineTo(cx + 5, cy + 18); ctx.lineTo(cx + 12, cy + 22); ctx.lineTo(cx - 12, cy + 22); ctx.lineTo(cx - 5, cy + 18); ctx.lineTo(cx - 6, cy + 7); ctx.lineTo(cx - 23, cy + 11); ctx.lineTo(cx - 23, cy + 6); ctx.lineTo(cx - 7, cy - 2); ctx.closePath(); ctx.fill(); break;
    case 'turret': ctx.beginPath(); ctx.arc(cx, cy, 15, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, cy - 23); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 23); ctx.moveTo(cx - 23, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 23, cy); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, TAU); ctx.fill(); break;
    case 'sam': ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.7); ctx.fillRect(-4, -22, 8, 32); ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(0, -30); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill(); ctx.fillRect(-10, 10, 20, 6); ctx.restore(); break;
    case 'radar': ctx.beginPath(); ctx.arc(cx, cy + 12, 20, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy + 12, 11, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy + 12, 3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx + 9, cy - 8); ctx.stroke(); break;
    case 'super': star(22); ctx.beginPath(); ctx.arc(cx, cy, 9, 0, TAU); ctx.fillStyle = '#0d141c'; ctx.fill(); ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); break;
    default: ctx.beginPath(); ctx.arc(cx, cy, 14, 0, TAU); ctx.fill();
  }
}
function getRoleBadgeTex(type) {
  if (!R3.badgeTex) R3.badgeTex = {};
  if (R3.badgeTex[type]) return R3.badgeTex[type];
  const s = 64;
  const cv = document.createElement('canvas'); cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  // rounded dark badge with accent border
  const r = 12;
  ctx.beginPath(); ctx.moveTo(r, 2); ctx.lineTo(s - r, 2); ctx.quadraticCurveTo(s - 2, 2, s - 2, r); ctx.lineTo(s - 2, s - r); ctx.quadraticCurveTo(s - 2, s - 2, s - r, s - 2); ctx.lineTo(r, s - 2); ctx.quadraticCurveTo(2, s - 2, 2, s - r); ctx.lineTo(2, r); ctx.quadraticCurveTo(2, 2, r, 2); ctx.closePath();
  ctx.fillStyle = 'rgba(8,12,18,0.82)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = type === 'super' ? '#ff7a4a' : '#ffcf8a'; ctx.stroke();
  drawRoleGlyph(ctx, type, s);
  const t = new THREE.CanvasTexture(cv);
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  R3.badgeTex[type] = t;
  return t;
}
// flag pole anchor per building archetype: [x, yBase, z, poleHeight] in proto-local coords
const FLAG_ANCHOR = {
  cc: [-25, 2.4, 20, 23], power: [-22, 2.2, 21, 22], refinery: [-22, 2.2, 21, 24], bank: [-20, 2.2, 19, 22],
  barracks: [-23, 2.0, 14, 18], factory: [-27, 2.0, 16, 24], airfield: [-34, 2.0, 12, 24],
  turret: [-6.5, 2.6, -6.5, 16], sam: [-10.5, 2.4, -10.5, 16], radar: [-12, 2.4, -10, 16],
  super: [36, 2.4, 30, 30],
};
function getFlagTex(fid) {
  if (!R3.flagTex) R3.flagTex = {};
  if (!R3.flagTex[fid]) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 86;
    paintFlagCanvas(c.getContext('2d'), fid, 128, 86);
    const t = new THREE.CanvasTexture(c);
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    R3.flagTex[fid] = t;
  }
  return R3.flagTex[fid];
}
function addBuildingFlag(group, rec, fac) {
  const an = FLAG_ANCHOR[rec.type] || FLAG_ANCHOR.bank;
  const fg = new THREE.Group();
  fg.position.set(an[0], an[1], an[2]);
  const pole = new THREE.Mesh(G_CYL6, LMAT.metalDark);
  pole.scale.set(0.7, an[3], 0.7); pole.position.y = an[3] / 2;
  fg.add(pole);
  const knob = new THREE.Mesh(G_SPH, LMAT.gold);
  knob.scale.set(1.1, 1.1, 1.1); knob.position.y = an[3] + 0.3;
  fg.add(knob);
  const cw = 15.0, ch = 9.2;
  const geo = new THREE.PlaneGeometry(cw, ch, 7, 2);
  geo.translate(cw / 2 + 0.35, 0, 0);           // anchored at the pole
  const mat = new THREE.MeshLambertMaterial({ map: getFlagTex(fac), side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(geo, mat);
  cloth.position.y = an[3] - ch / 2 - 0.4;
  cloth.rotation.y = -0.25;
  fg.add(cloth);
  group.add(fg);
  rec.flag = { cloth, geo, base: geo.attributes.position.array.slice(), phase: (rec.phase || 0) + 0.7, w: cw };
}
const WHEEL_SETS = {
  apc: { x: 5.9, y: 2.7, z: [-6.6, -2.2, 2.2, 6.6], r: 2.6 },
  arty: { x: 4.9, y: 2.7, z: [-7.2, -2.6, 2.4, 7.2], r: 2.7 },
  aa: { x: 5.0, y: 2.7, z: [-7.2, -2.4, 2.4, 7.2], r: 2.7 },
  ew: { x: 5.0, y: 2.7, z: [-6.8, -2.2, 2.2, 6.8], r: 2.7 },
  harvester: { x: 5.2, y: 2.9, z: [-6.6, -1.4, 3.2, 7.6], r: 2.9 },
};
function getTreadTex() {
  if (R3.treadTex) return R3.treadTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a1c1f'; ctx.fillRect(0, 0, 32, 64);
  ctx.fillStyle = '#2f3237';
  for (let y = 0; y < 64; y += 8) { ctx.fillRect(0, y, 32, 4); ctx.fillStyle = '#3a3d42'; ctx.fillRect(4, y + 1, 24, 1.5); ctx.fillStyle = '#2f3237'; }
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, 0, 2, 64); ctx.fillRect(30, 0, 2, 64);
  R3.treadTex = new THREE.CanvasTexture(c);
  R3.treadTex.wrapS = R3.treadTex.wrapT = THREE.RepeatWrapping;
  return R3.treadTex;
}
function createEntityMesh(e) {
  const p = S.players[e.team];
  const color = p ? p.color : '#cccccc';
  const fac = p ? p.faction : 'ir';
  const proto = getProto(e.kind === 'b' ? e.type : e.def.arch, color, fac);
  const group = proto.group.clone();
  group.rotation.order = 'YXZ';
  const bar = makeBar(proto.barH, p && p.team === S.localTeam ? '#6fe07a' : '#ff6b5e');
  bar.position.y = proto.barH;
  R3.entGroup.add(group);
  R3.entGroup.add(bar);
  const rec = { group, bar, proto, barH: proto.barH, team: e.team, kind: e.kind, type: e.type, blob: null, plate: null, flag: null, smokeT: Math.random(), phase: (e.id * 1.7) % TAU, dmgT: Math.random() * 0.5, dmgAcc: 0, wreck: null };
  if (e.kind === 'u') {
    // small coloured base plate (faction/team colour) under every unit
    const pl = new THREE.Mesh(G_RING, new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    pl.rotation.x = -Math.PI / 2; pl.renderOrder = 1; pl.frustumCulled = false;
    R3.entGroup.add(pl); rec.plate = pl;
    if (e.air) {
      const blob = new THREE.Mesh(G_PLANE, new THREE.MeshBasicMaterial({ map: R3.blobTex, transparent: true, opacity: 0.5, depthWrite: false }));
      blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1;
      R3.entGroup.add(blob); rec.blob = blob;
    } else {
      // moving parts: spinning wheel hubs for wheeled vehicles, scrolling tread strips for tanks
      const arch = e.def.arch;
      rec.wheels = []; rec.treads = []; rec.spin = 0; rec.wakeT = 0;
      const ws = WHEEL_SETS[arch];
      if (ws) {
        for (const sgn of [-1, 1]) for (const z of ws.z) {
          const grp = new THREE.Group();
          grp.position.set(sgn * (ws.x + 1.15), ws.y, z);
          grp.rotation.z = Math.PI / 2;
          const hub = new THREE.Mesh(G_CYL6, LMAT.metal); hub.scale.set(ws.r * 0.95, 0.5, ws.r * 0.95);
          const bar = new THREE.Mesh(G_BOX, LMAT.dark); bar.scale.set(ws.r * 0.86, 0.64, ws.r * 0.3);
          const bar2 = new THREE.Mesh(G_BOX, LMAT.dark); bar2.scale.set(ws.r * 0.3, 0.64, ws.r * 0.86);
          hub.add(bar); hub.add(bar2);
          grp.add(hub); group.add(grp); rec.wheels.push(hub);
        }
      } else if (arch === 'tank') {
        const tex = getTreadTex().clone(); tex.needsUpdate = true; tex.repeat.set(1, 4);
        const mat = new THREE.MeshLambertMaterial({ map: tex });
        for (const sgn of [-1, 1]) {
          const strip = new THREE.Mesh(G_BOX, mat);
          strip.scale.set(0.24, 2.9, 19.6);
          strip.position.set(sgn * 9.06, 2.05, 0);
          group.add(strip); rec.treads.push(tex);
        }
      }
    }
  } else {
    addBuildingFlag(group, rec, fac);
    // role badge sprite floating above the building
    const bmat = new THREE.SpriteMaterial({ map: getRoleBadgeTex(e.type), transparent: true, depthTest: false, depthWrite: false });
    const badge = new THREE.Sprite(bmat);
    badge.scale.set(11, 11, 1);
    badge.renderOrder = 14;
    badge.visible = false;
    R3.entGroup.add(badge);
    rec.badge = badge;
  }
  R3.entMeshes.set(e.id, rec);
  return rec;
}
function removeEntityMesh(rec) {
  R3.entGroup.remove(rec.group); R3.entGroup.remove(rec.bar);
  if (rec.badge) { R3.entGroup.remove(rec.badge); rec.badge.material.dispose(); }
  if (rec.blob) R3.entGroup.remove(rec.blob);
  if (rec.plate) { R3.entGroup.remove(rec.plate); rec.plate.material.dispose(); }
  if (rec.flag) rec.flag.geo.dispose();
}

function syncEntities(dt) {
  const camQ = R3.camera.quaternion;
  for (const [id, rec] of R3.entMeshes) {
    if (!S.entMap.has(id)) { removeEntityMesh(rec); R3.entMeshes.delete(id); }
  }
  const lp = S.players[S.localPlayer];
  const myTeam = lp ? lp.team : 1;
  const fogOn = S.fogEnabled && S.mode === 'playing';
  const t = S.time;
  for (const r of R3.rings) r.visible = false;
  R3.ringIdx = 0;
  const selSet = new Set(S.selection);
  function useRing(e, colorIdx, rad) {
    if (R3.ringIdx >= R3.rings.length) return;
    const r = R3.rings[R3.ringIdx++];
    r.visible = true; r.material = R3.ringMats[colorIdx];
    const ep = S.players[e.team];
    if (ep) r.material.color.set(ep.id === S.localPlayer ? lighten(ep.color, 0.35) : ep.color);
    r.position.set(e.x, (e.kind === 'b' ? terrainY(e.x, e.z) : e.y) + 0.45, e.z);
    r.scale.set(rad, rad, rad);
  }
  // ---- units ----
  for (const u of S.units) {
    if (u.hp <= 0 || u.dead) continue;
    let rec = R3.entMeshes.get(u.id);
    if (!rec) rec = createEntityMesh(u);
    const g = rec.group;
    g.position.set(u.x, u.y, u.z);
    const isFW = u.air && u.def.arch !== 'heli';
    if (isFW) {
      g.rotation.y = u.yaw; g.rotation.x = -(u.pitch || 0); g.rotation.z = -(u.bank || 0);
    } else if (u.air) {
      // helicopters: bank into turns and pitch slightly while flying, always at altitude
      g.rotation.y = u.yaw; g.rotation.x = -(u.pitch || 0) * 0.8; g.rotation.z = -(u.bank || 0) * 1.15;
    } else {
      g.rotation.y = u.yaw; g.rotation.x = 0; g.rotation.z = 0;
    }
    const tur = g.getObjectByName('turret');
    if (tur) { tur.rotation.y = (u.turretYaw !== undefined ? u.turretYaw : u.yaw) - u.yaw; const rc = (u.recoil || 0); tur.position.z = (tur.userData.bz !== undefined ? tur.userData.bz : (tur.userData.bz = tur.position.z)) - rc * 1.6; }
    const rot = g.getObjectByName('rotor');
    if (rot) rot.rotation.y = t * 30 + u.id;
    const tr = g.getObjectByName('tailrotor');
    if (tr) tr.rotation.x = t * 40 + u.id;
    const prop = g.getObjectByName('prop');
    if (prop) prop.rotation.z = t * 46 + u.id;
    const dish = g.getObjectByName('dish');
    if (dish) dish.rotation.y = t * 1.1 + u.id;
    const crane = g.getObjectByName('crane');
    if (crane) crane.rotation.y = (u.state === 'repair') ? Math.sin(t * 0.9 + u.id) * 0.7 : Math.sin(u.id * 1.7) * 0.15;
    if (u.def.arch === 'ew') {
      rec.ewT = (rec.ewT || 0) - dt;
      if (rec.ewT <= 0) { rec.ewT = 2.6; addFx({ type: 'ring', x: u.x, z: u.z, y: Math.max(terrainY(u.x, u.z), WATER_Y) + 2, r: 280, color: '#7ad7ff' }); }
    }
    let vis = true;
    const up = S.players[rec.team];
    if (fogOn && !(up && up.team === myTeam)) vis = isVisible(u.x, u.z);
    g.visible = vis;
    if (rec.plate) {
      const gy = u.air ? Math.max(terrainY(u.x, u.z), WATER_Y) + 0.3 : terrainY(u.x, u.z) + 0.3;
      rec.plate.position.set(u.x, gy, u.z);
      const ps = Math.max(11, u.def.radius + 4);
      rec.plate.scale.set(ps, ps, ps);
      rec.plate.visible = vis;
    }
    // moving parts animation
    const moving = !u.air && (u.state === 'move' || u.state === 'attackmove');
    if (rec.wheels && rec.wheels.length) {
      if (moving) rec.spin -= u.speed * dt / 2.6;
      for (const h of rec.wheels) h.rotation.y = rec.spin;
    }
    if (rec.treads && rec.treads.length) {
      if (moving) rec.treadOff = (rec.treadOff || 0) - u.speed * dt * 0.11;
      for (const tx of rec.treads) tx.offset.y = rec.treadOff || 0;
    }
    if (!u.air && u.def.cat === 'inf' && moving) {
      g.position.y += Math.abs(Math.sin(t * 9 + rec.phase)) * 0.38;
      g.rotation.z = Math.sin(t * 9 + rec.phase) * 0.05;
    } else if (!u.air && u.def.cat === 'inf') {
      g.rotation.z = 0;
    }
    if (!u.air && u.def.arch === 'boat' && moving && vis) {
      rec.wakeT -= dt;
      if (rec.wakeT <= 0) {
        rec.wakeT = 0.07;
        const sx = u.x - Math.sin(u.yaw) * 10.5, sz = u.z - Math.cos(u.yaw) * 10.5;
        addFx({ type: 'wake', x: sx, y: Math.max(terrainY(sx, sz), WATER_Y) + 0.15, z: sz, s: 1 });
      }
    }
    // ground blob for aircraft
    if (rec.blob) {
      const gy = Math.max(terrainY(u.x, u.z), WATER_Y) + 0.32;
      rec.blob.position.set(u.x, gy, u.z);
      const sc = 22 + (u.alt || 0) * 0.45;
      rec.blob.scale.set(sc, sc, 1);
      rec.blob.material.opacity = clamp(0.52 - (u.alt || 0) * 0.007, 0.12, 0.52);
      rec.blob.visible = vis;
    }
    // landing smoke / dust for vehicles
    if (!u.air && vis && (u.state === 'move' || u.state === 'attackmove') && Math.random() < dt * 2.2) {
      addFx({ type: 'smoke', x: u.x - Math.sin(u.yaw) * 6, y: terrainY(u.x, u.z) + 0.6, z: u.z - Math.cos(u.yaw) * 6, s: 0.35 });
    }
    // damage states: smoke plumes grow as HP drops; sparks when critical; aircraft trail smoke
    const hpr = u.hp / u.maxHp;
    if (vis && hpr < 0.62) {
      rec.dmgT -= dt;
      if (rec.dmgT <= 0) {
        const sev = hpr < 0.3 ? 3 : (hpr < 0.45 ? 2 : 1);
        rec.dmgT = sev === 3 ? 0.12 : (sev === 2 ? 0.22 : 0.42);
        const gy2 = Math.max(terrainY(u.x, u.z), WATER_Y);
        addFx({ type: 'smoke', x: u.x + rand(-2, 2), y: (u.air ? u.y : gy2) + 2.6, z: u.z + rand(-2, 2), s: 0.35 + sev * 0.35 });
        if (sev >= 2 && Math.random() < 0.35) addFx({ type: 'spark', x: u.x, y: (u.air ? u.y : gy2) + 2.4, z: u.z, s: 1 });
        if (sev === 3 && Math.random() < 0.5) addFx({ type: 'flame', x: u.x + rand(-2, 2), y: (u.air ? u.y : gy2) + 2.2, z: u.z + rand(-2, 2), s: 0.55 });
      }
    }
    const showBar = vis && (u.hp < u.maxHp - 0.5 || selSet.has(u.id));
    rec.bar.visible = showBar;
    if (showBar) {
      rec.bar.position.set(u.x, u.y + rec.barH + 2.5, u.z);
      rec.bar.quaternion.copy(camQ);
      const ratio = clamp(u.hp / u.maxHp, 0, 1);
      rec.bar.userData.fg.scale.x = Math.max(0.02, ratio);
      rec.bar.userData.fg.position.x = -0.5 * (1 - ratio);
    }
    if (selSet.has(u.id)) useRing(u, 0, Math.max(13, u.def.radius + 6));
  }
  // ---- buildings ----
  for (const b of S.buildings) {
    if (b.hp <= 0 || b.dead) continue;
    let rec = R3.entMeshes.get(b.id);
    if (!rec) rec = createEntityMesh(b);
    const g = rec.group;
    const by = terrainY(b.x, b.z);
    g.position.set(b.x, by, b.z);
    g.rotation.y = b.yaw || 0;
    // progressive destruction stages: slight sag / tilt as HP drops
    let sc = b.built ? 1 : (0.35 + 0.65 * clamp(b.progress, 0, 1));
    const bhp = b.built ? clamp(b.hp / b.maxHp, 0, 1) : 1;
    const stage = bhp < 0.33 ? 2 : (bhp < 0.66 ? 1 : 0);
    g.scale.set(sc * (1 - stage * 0.035), sc * (1 - stage * 0.08), sc * (1 - stage * 0.035));
    g.rotation.z = stage ? Math.sin(rec.phase + b.id * 1.3) * 0.02 * stage : 0;
    g.rotation.x = stage ? Math.cos(rec.phase * 1.7 + b.id) * 0.018 * stage : 0;
    const tur = g.getObjectByName('turret');
    if (tur) { tur.rotation.y = b.turretYaw || 0; const rc = (b.recoil || 0); tur.position.z = (tur.userData.bz !== undefined ? tur.userData.bz : (tur.userData.bz = tur.position.z)) - rc * 1.2; }
    const dish = g.getObjectByName('dish');
    if (dish) dish.rotation.y = t * 0.85 + b.id;
    if (rec.flag) {
      const f = rec.flag, arr = f.geo.attributes.position.array, base = f.base;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i], by = base[i + 1];
        const k = clamp((bx - 0.35) / f.w, 0, 1);
        arr[i + 2] = Math.sin(bx * 0.85 - t * 6.2 + f.phase) * 0.95 * k + Math.sin(by * 0.7 + t * 3.1 + f.phase) * 0.25 * k;
        arr[i + 1] = by - k * k * 0.7 + Math.sin(bx * 0.6 - t * 5.0 + f.phase) * 0.25 * k;
      }
      f.geo.attributes.position.needsUpdate = true;
      f.geo.computeVertexNormals();
    }
    let vis = true;
    const bp = S.players[rec.team];
    if (fogOn && !(bp && bp.team === myTeam)) vis = isExplored(b.x, b.z);
    g.visible = vis;
    // building smoke / fire when damaged or producing
    rec.smokeT -= dt;
    const bhr = b.hp / b.maxHp;
    if (vis && rec.smokeT <= 0) {
      if (bhr < 0.35) {
        rec.smokeT = 0.12;
        addFx({ type: 'smoke', x: b.x + rand(-10, 10), y: by + rec.barH * 0.45, z: b.z + rand(-10, 10), s: 2.0 });
        addFx({ type: 'flame', x: b.x + rand(-9, 9), y: by + rec.barH * 0.35, z: b.z + rand(-9, 9), s: 1.5 });
        if (Math.random() < 0.3) addFx({ type: 'spark', x: b.x + rand(-6, 6), y: by + rec.barH * 0.4, z: b.z + rand(-6, 6), s: 1.5 });
      } else if (bhr < 0.65) {
        rec.smokeT = 0.22;
        addFx({ type: 'smoke', x: b.x + rand(-8, 8), y: by + rec.barH * 0.55, z: b.z + rand(-8, 8), s: 1.6 });
        if (Math.random() < 0.25) addFx({ type: 'flame', x: b.x + rand(-6, 6), y: by + rec.barH * 0.4, z: b.z + rand(-6, 6), s: 0.9 });
      }
      else if (b.built && (b.type === 'power' || b.type === 'factory')) { rec.smokeT = 1.4; addFx({ type: 'smoke', x: b.x + (b.type === 'factory' ? 20 : 19), y: by + (b.type === 'factory' ? 49 : 39), z: b.z + (b.type === 'factory' ? -12 : 12), s: 1.8 }); }
      else if (b.built && b.type === 'refinery') { rec.smokeT = 0.8; addFx({ type: 'trail', x: b.x + 22, y: by + 44, z: b.z - 16, s: 1.4 }); }
      else rec.smokeT = 1.0;
    }
    const showBar = vis && (b.hp < b.maxHp - 0.5 || selSet.has(b.id) || S.selectedB === b.id || !b.built);
    rec.bar.visible = showBar;
    if (showBar) {
      rec.bar.position.set(b.x, by + rec.barH * sc + 4, b.z);
      rec.bar.quaternion.copy(camQ);
      const ratio = clamp(b.hp / b.maxHp, 0, 1);
      rec.bar.userData.fg.scale.x = Math.max(0.02, ratio);
      rec.bar.userData.fg.position.x = -0.5 * (1 - ratio);
    }
    if (selSet.has(b.id)) useRing(b, 1, b.def.radius + 8);
    if (rec.badge) {
      const show = vis && b.built;
      rec.badge.visible = show;
      if (show) {
        rec.badge.position.set(b.x, by + rec.barH * sc + 17, b.z);
        const bs = clamp(R3.cam.dist / 62, 8, 20);
        rec.badge.scale.set(bs, bs, 1);
      }
    }
  }
  // ore crystals scale with remaining credits
  for (const o of S.M.ores) {
    if (!o._grp) continue;
    const k = 0.35 + 0.65 * clamp(o.credits / o.max, 0, 1);
    o._grp.scale.set(k, 0.6 + 0.4 * k, k);
    o._grp.visible = fogOn ? isExplored(o.x, o.z) : true;
  }
  // ---- decals fade ----
  for (const d of R3.decals) {
    if (!d.active) continue;
    d.t += dt;
    if (d.t > d.life) { d.active = false; d.mesh.visible = false; continue; }
    d.mesh.material.opacity = 0.9 * clamp((d.life - d.t) / 8, 0, 1);
  }
}

// =====================================================================
// Unit / building portraits rendered once from the real 3D model (cached data URLs)
// =====================================================================
const Portraits = { cache: {}, renderer: null, scene: null, cam: null, ready: false, failed: false };
function initPortraits() {
  if (Portraits.ready || Portraits.failed) return Portraits.ready;
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(96, 96, false);
    if ('outputColorSpace' in r) r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xf0f6ff, 0x4a4038, 1.15));
    const dl = new THREE.DirectionalLight(0xfff2e0, 1.25); dl.position.set(-3, 5, 4); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 500);
    Portraits.renderer = r; Portraits.scene = sc; Portraits.cam = cam; Portraits.ready = true;
    return true;
  } catch (e) { Portraits.failed = true; return false; }
}
function getPortrait(arch, fac, color, isB) {
  const key = (isB ? 'b:' : 'u:') + arch + '|' + fac;
  if (Portraits.cache[key] !== undefined) return Portraits.cache[key];
  if (!initPortraits()) { Portraits.cache[key] = null; return null; }
  try {
    const proto = getProto(arch, color, fac);
    const g = proto.group.clone();
    Portraits.scene.add(g);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const rad = Math.max(size.x, size.y, size.z) * 0.62;
    const cam = Portraits.cam;
    cam.position.set(c.x - rad * 1.75, c.y + rad * 1.55, c.z + rad * 1.95);
    cam.lookAt(c);
    cam.near = Math.max(0.1, rad * 0.2); cam.far = rad * 20; cam.updateProjectionMatrix();
    Portraits.renderer.render(Portraits.scene, cam);
    const url = Portraits.renderer.domElement.toDataURL('image/jpeg', 0.86);
    Portraits.scene.remove(g);
    Portraits.cache[key] = url;
    return url;
  } catch (e) { Portraits.cache[key] = null; return null; }
}

// =====================================================================
// Death animations (wrecks, crashes, debris) & damage states
// =====================================================================
function getWreckPool() {
  if (R3.wrecks) return R3.wrecks;
  R3.wrecks = [];
  const matDark = new THREE.MeshLambertMaterial({ color: 0x1b1c1d });
  const matHull = new THREE.MeshLambertMaterial({ color: 0x2a2a28 });
  for (let i = 0; i < 10; i++) {
    const grp = new THREE.Group();
    const hull = new THREE.Mesh(G_BOX, matHull); hull.position.y = 2.6; grp.add(hull);
    const cab = new THREE.Mesh(G_BOX, matDark); cab.position.set(0, 4.6, -1); grp.add(cab);
    const tur = new THREE.Mesh(G_CYL6, matDark); tur.position.set(1.2, 5.8, 1.0); tur.rotation.set(0.3, 0.6, 0.5); grp.add(tur);
    grp.visible = false;
    R3.entGroup.add(grp);
    R3.wrecks.push({ grp, hull, cab, tur, t: 0, life: 0, active: false, smokeT: 0, fireT: 0 });
  }
  R3.wreckIdx = 0;
  return R3.wrecks;
}
function spawnWreck(e) {
  const pool = getWreckPool();
  const w = pool[R3.wreckIdx % pool.length]; R3.wreckIdx++;
  const big = e.big ? 1.25 : (e.arch === 'tank' || e.arch === 'harvester' || e.arch === 'arty' ? 1.05 : (e.arch === 'inf1' || e.arch === 'inf2' || e.arch === 'inf3' ? 0.32 : 0.85));
  w.active = true; w.t = 0; w.life = 14; w.smokeT = 0; w.fireT = 0; w.big = e.big;
  w.grp.visible = true;
  w.grp.position.set(e.x, Math.max(S.M ? terrainY(e.x, e.z) : 1, WATER_Y - 0.1), e.z);
  w.grp.rotation.set(0, (e.yaw || 0) + (Math.random() - 0.5) * 0.5, 0);
  w.grp.scale.setScalar(big);
  w.hull.scale.set(e.big ? 30 : (e.arch === 'harvester' ? 10 : 9), e.big ? 8 : 3.4, e.big ? 28 : (e.arch === 'harvester' ? 19 : 16));
  w.cab.scale.set(e.big ? 20 : 6, e.big ? 6 : 3, e.big ? 18 : 7);
  w.cab.position.set(0, e.big ? 8 : 4.6, e.big ? -2 : -1);
  w.tur.visible = !(e.arch === 'inf1' || e.arch === 'inf2' || e.arch === 'inf3');
  w.tur.scale.set(e.big ? 12 : 4, e.big ? 5 : 2.4, e.big ? 12 : 4);
  if (e.big) { w.hull.position.y = 4; }
  else w.hull.position.y = 2.2;
  return w;
}
function updateWrecks(dt) {
  if (!R3.wrecks) return;
  for (const w of R3.wrecks) {
    if (!w.active) continue;
    w.t += dt;
    if (w.t > w.life) { w.active = false; w.grp.visible = false; continue; }
    const k = w.t / w.life;
    if (k > 0.72) { w.grp.position.y -= dt * 0.6 * (w.big ? 1.4 : 1); if (w.grp.position.y < -4) { w.active = false; w.grp.visible = false; } }
    w.smokeT -= dt; w.fireT -= dt;
    if (w.smokeT <= 0 && k < 0.8) {
      w.smokeT = 0.22 + k * 0.4;
      addFx({ type: 'smoke', x: w.grp.position.x + rand(-4, 4), y: w.grp.position.y + (w.big ? 7 : 4), z: w.grp.position.z + rand(-4, 4), s: w.big ? 1.8 : 0.9 });
    }
    if (w.fireT <= 0 && k < 0.55) {
      w.fireT = 0.14;
      addFx({ type: 'flame', x: w.grp.position.x + rand(-5, 5), y: w.grp.position.y + (w.big ? 5 : 3), z: w.grp.position.z + rand(-5, 5), s: w.big ? 1.5 : 0.7 });
    }
  }
}
function spawnDebris(e, n) {
  const caps = qualityCaps(R3.quality);
  const count = Math.min(n, Math.round(10 * caps.maxP / 480));
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshLambertMaterial({ color: i % 3 === 0 ? 0x2c2c2a : (i % 3 === 1 ? 0x3a3a36 : 0x1c1c1c) });
    const mesh = new THREE.Mesh(i % 4 === 0 ? G_CYL6 : G_BOX, mat);
    const sc = (e.big ? 2.2 : 1.0) * (0.6 + Math.random() * 0.9);
    mesh.scale.set(sc * (1 + Math.random()), sc * (0.5 + Math.random()), sc * (1 + Math.random() * 0.8));
    const gy = Math.max(S.M ? terrainY(e.x, e.z) : 1, WATER_Y);
    mesh.position.set(e.x + rand(-5, 5), e.y + (e.big ? 8 : 2), e.z + rand(-5, 5));
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    R3.fxGroup.add(mesh);
    const a = Math.random() * TAU, sp = (e.big ? 16 : 9) * (0.4 + Math.random());
    R3.temps.push({ kind: 'debris', mesh, t: 0, dur: 1.6 + Math.random() * 0.8, vx: Math.cos(a) * sp, vy: 10 + Math.random() * (e.big ? 16 : 9), vz: Math.sin(a) * sp,
      rx: rand(-6, 6), ry: rand(-6, 6), floor: gy + 0.6, mat });
    if (R3.temps.length > 60) { const old = R3.temps.shift(); R3.fxGroup.remove(old.mesh); if (old.mat) old.mat.dispose(); }
  }
}
function spawnCrash(e) {
  // aircraft spirals down trailing smoke, then explodes on the ground
  const arch = e.arch;
  const proto = getProto(arch, e.color, e.fac);
  const grp = proto.group.clone();
  grp.rotation.order = 'YXZ';
  const gy = Math.max(S.M ? terrainY(e.x, e.z) : 1, WATER_Y);
  grp.position.set(e.x, gy + Math.max(12, e.alt || 20), e.z);
  grp.rotation.y = e.yaw || 0;
  R3.fxGroup.add(grp);
  R3.temps.push({ kind: 'crash', mesh: grp, t: 0, dur: arch === 'heli' ? 1.7 : 1.3, x: e.x, z: e.z, y0: grp.position.y, yaw: e.yaw || 0, arch, trailT: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (arch === 'heli' ? 5 : 3.2) });
  if (R3.temps.length > 60) { const old = R3.temps.shift(); R3.fxGroup.remove(old.mesh); }
}

const R3_SECONDARY = [];
function scheduleSecondary(x, z, n, delay) {
  for (let i = 0; i < n; i++) R3_SECONDARY.push({ x: x + rand(-40, 40), z: z + rand(-40, 40), t: delay * (i + 1) + rand(0, 0.15), s: 1.1 + rand(0, 0.5) });
}

// =====================================================================
// Projectiles
// =====================================================================
const PROJ_MATS = {
  bullet: new THREE.MeshBasicMaterial({ color: 0xffe08a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 }),
  mg: new THREE.MeshBasicMaterial({ color: 0xffb347, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 }),
  autocannon: new THREE.MeshBasicMaterial({ color: 0xffd27a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 }),
  shell: new THREE.MeshBasicMaterial({ color: 0xffc56b }),
  rocket: new THREE.MeshLambertMaterial({ color: 0xd6d9de }),
  mlrs: new THREE.MeshLambertMaterial({ color: 0xc7ccd2 }),
  missile: new THREE.MeshLambertMaterial({ color: 0xf0f0f0 }),
  sam: new THREE.MeshLambertMaterial({ color: 0xe8e8e4 }),
  flak: new THREE.MeshLambertMaterial({ color: 0xe0e0d8 }),
  bomb: new THREE.MeshLambertMaterial({ color: 0x3a3f36 }),
  warhead: new THREE.MeshLambertMaterial({ color: 0x50555a }),
  naval: new THREE.MeshBasicMaterial({ color: 0xffd08a }),
  pulse: new THREE.MeshBasicMaterial({ color: 0x7fe0ff, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.9 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffa23a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.9 }),
};
const projMeshes = new Map();
function buildProjectileMesh(pr) {
  const g = new THREE.Group();
  const k = pr.kind;
  if (k === 'bullet' || k === 'mg' || k === 'autocannon') {
    const len = k === 'mg' ? 7.5 : (k === 'autocannon' ? 6.0 : 5.4);
    const w = k === 'mg' ? 0.32 : (k === 'autocannon' ? 0.55 : 0.38);
    const mat = k === 'mg' ? PROJ_MATS.mg : (k === 'autocannon' ? PROJ_MATS.autocannon : PROJ_MATS.bullet);
    addPart(g, G_BOX, mat, 0, 0, 0, w, w, len);
    return g;
  }
  if (k === 'shell' || k === 'naval') {
    addPart(g, G_CONE, PROJ_MATS.shell, 0, 0, 1.4, 1.2, 3.4, 1.2, Math.PI / 2);
    addPart(g, G_CYL, PROJ_MATS.shell, 0, 0, -0.8, 1.2, 1.8, 1.2, Math.PI / 2);
    addPart(g, G_SPH, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), 0, 0, -2.2, 2.6, 2.6, 2.6);
    return g;
  }
  if (k === 'rocket') {
    addPart(g, G_CYL6, PROJ_MATS.rocket, 0, 0, 0, 0.95, 4.6, 0.95, Math.PI / 2);
    addPart(g, G_CONE, LMAT.red, 0, 0, 2.8, 0.95, 1.8, 0.95, Math.PI / 2);
    addPart(g, G_CONE, PROJ_MATS.flame, 0, 0, -3.4, 1.05, 3.2, 1.05, -Math.PI / 2);
    return g;
  }
  if (k === 'mlrs') {
    addPart(g, G_CYL6, PROJ_MATS.mlrs, 0, 0, 0, 1.25, 6.0, 1.25, Math.PI / 2);
    addPart(g, G_CONE, LMAT.red, 0, 0, 3.6, 1.25, 2.2, 1.25, Math.PI / 2);
    for (let i = 0; i < 4; i++) addPart(g, G_BOX, LMAT.metalDark, Math.cos(i * Math.PI / 2) * 0.8, Math.sin(i * Math.PI / 2) * 0.8, -2.6, 0.2, 1.0, 1.2, 0, i * Math.PI / 2, 0);
    addPart(g, G_CONE, PROJ_MATS.flame, 0, 0, -4.4, 1.3, 4.0, 1.3, -Math.PI / 2);
    return g;
  }
  if (k === 'missile' || k === 'sam' || k === 'flak') {
    const sc = k === 'sam' ? 1.15 : (k === 'flak' ? 0.85 : 1.0);
    addPart(g, G_CYL6, k === 'sam' ? PROJ_MATS.sam : PROJ_MATS.missile, 0, 0, 0, 0.95 * sc, 5.8 * sc, 0.95 * sc, Math.PI / 2);
    addPart(g, G_CONE, LMAT.red, 0, 0, 3.5 * sc, 0.95 * sc, 1.7 * sc, 0.95 * sc, Math.PI / 2);
    for (let i = 0; i < 4; i++) addPart(g, G_BOX, LMAT.metalDark, Math.cos(i * Math.PI / 2) * 0.7 * sc, Math.sin(i * Math.PI / 2) * 0.7 * sc, -2.2 * sc, 0.16, 0.9 * sc, 1.2 * sc, 0, i * Math.PI / 2, 0);
    addPart(g, G_CONE, PROJ_MATS.flame, 0, 0, -4.3 * sc, 1.1 * sc, 4.0 * sc, 1.1 * sc, -Math.PI / 2);
    addPart(g, G_CONE, new THREE.MeshBasicMaterial({ color: 0xfff0b0 }), 0, 0, -3.4 * sc, 0.6 * sc, 2.2 * sc, 0.6 * sc, -Math.PI / 2);
    return g;
  }
  if (k === 'warhead') {
    addPart(g, G_CYL6, PROJ_MATS.warhead, 0, 0, 0, 1.5, 4.6, 1.5, Math.PI / 2);
    addPart(g, G_CONE, LMAT.dark, 0, 0, 2.8, 1.5, 1.8, 1.5, Math.PI / 2);
    addPart(g, G_BOX, LMAT.dark, 0, 0, -0.2, 9.0, 0.28, 2.2);
    addPart(g, G_BOX, LMAT.dark, 0, 0.9, -2.4, 0.28, 2.2, 1.6);
    addPart(g, G_CONE, PROJ_MATS.flame, 0, 0, -3.2, 0.9, 2.4, 0.9, -Math.PI / 2);
    return g;
  }
  if (k === 'pulse') {
    addPart(g, G_BOX, PROJ_MATS.pulse, 0, 0, 0, 0.6, 0.6, 9.0);
    return g;
  }
  if (k === 'bomb') {
    addPart(g, G_CYL6, PROJ_MATS.bomb, 0, 0, 0, 1.6, 4.8, 1.6, Math.PI / 2);
    addPart(g, G_CONE, LMAT.dark, 0, 0, 2.8, 1.6, 2.0, 1.6, Math.PI / 2);
    for (let i = 0; i < 4; i++) addPart(g, G_BOX, LMAT.metalDark, Math.cos(i * Math.PI / 2) * 0.95, Math.sin(i * Math.PI / 2) * 0.95, -2.4, 0.22, 1.1, 1.8, 0, i * Math.PI / 2, 0);
    addPart(g, G_CONE, PROJ_MATS.flame, 0, 0, -3.2, 0.9, 1.6, 0.9, -Math.PI / 2);
    return g;
  }
  addPart(g, G_SPH, PROJ_MATS.shell, 0, 0, 0, 1.6, 1.6, 1.6);
  return g;
}
const _pv = new THREE.Vector3();
function syncProjectiles(dt) {
  const seen = new Set();
  for (const pr of S.projectiles) {
    seen.add(pr.id);
    let rec = projMeshes.get(pr.id);
    if (!rec) {
      const g = buildProjectileMesh(pr);
      g.frustumCulled = false;
      R3.fxGroup.add(g);
      rec = { g, tr: 0, trail: (pr.kind === 'rocket' || pr.kind === 'mlrs' || pr.kind === 'missile' || pr.kind === 'sam' || pr.kind === 'flak' || pr.kind === 'warhead') ? (pr.wc === 'sam' || pr.kind === 'sam' ? 0.028 : 0.045) : 0 };
      projMeshes.set(pr.id, rec);
    }
    const g = rec.g;
    g.position.set(pr.x, pr.y, pr.z);
    let vx = pr.vx || 0, vy = pr.vy || 0, vz = pr.vz || 0;
    if (pr.kind === 'bomb') {
      // velocity along the falling arc
      vx = pr.bombVx || 0; vz = pr.bombVz || 0; vy = -18 - (pr.bombT || 0) * 30;
    }
    const vl = Math.hypot(vx, vy, vz);
    if (vl > 0.001) {
      _pv.set(pr.x + vx, pr.y + vy, pr.z + vz);
      g.lookAt(_pv);
    }
    // trails
    if (rec.trail > 0) {
      rec.tr -= dt;
      if (rec.tr <= 0) {
        rec.tr = rec.trail;
        if (pr.kind === 'mlrs' || pr.kind === 'sam') spawnParticles(pr.x, pr.y, pr.z, 2, 0.8, [0.78, 0.78, 0.78], 1.3, 0.3, 'smoke');
        else if (pr.kind === 'missile' || pr.kind === 'rocket' || pr.kind === 'warhead') spawnParticles(pr.x, pr.y, pr.z, 1, 0.5, [0.74, 0.74, 0.74], 0.9, 0.2, 'smoke');
        else spawnParticles(pr.x, pr.y, pr.z, 1, 0.4, [0.85, 0.85, 0.85], 0.4, 0.1, 'smoke');
      }
    }
    if (pr.kind === 'naval' || pr.kind === 'shell' || pr.kind === 'autocannon') {
      rec.tr -= dt;
      if (rec.tr <= 0) { rec.tr = 0.03; spawnParticles(pr.x, pr.y, pr.z, 1, 0.3, [1.0, 0.8, 0.5], 0.25, 0.1); }
    }
  }
  for (const [id, rec] of projMeshes) {
    if (!seen.has(id)) { R3.fxGroup.remove(rec.g); projMeshes.delete(id); }
  }
}

// =====================================================================
// Particles update
// =====================================================================
function updateParticleSet(arr, geo, dt, maxP, smokeMode) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life -= dt;
    if (p.life <= 0) { arr.splice(i, 1); continue; }
    p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.6 && p.grav > 3) { p.y = 0.6; p.vy *= -0.3; }
  }
  const pos = geo.attributes.position.array, col = geo.attributes.color.array;
  const n = Math.min(arr.length, maxP);
  for (let i = 0; i < n; i++) {
    const p = arr[i], a = clamp(p.life / p.max, 0, 1);
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    if (smokeMode) {
      const c = 0.18 + (1 - a) * 0.36;
      col[i * 3] = c * 1.05 * a + 0.04; col[i * 3 + 1] = c * a + 0.04; col[i * 3 + 2] = c * 1.05 * a + 0.04;
    } else {
      col[i * 3] = p.r * a; col[i * 3 + 1] = p.g * a; col[i * 3 + 2] = p.b * a;
    }
  }
  geo.setDrawRange(0, n);
  geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
}

function updateParticles(dt) {
  const maxP = qualityCaps(R3.quality).maxP + 120;
  updateParticleSet(R3.particles, R3.fireGeo, dt, maxP, false);
  updateParticleSet(R3.smokeParts, R3.smokeGeo, dt, maxP, true);
  updateParticleSet(R3.sparkParts, R3.sparkGeo, dt, 220, false);
  for (let i = R3.flashes.length - 1; i >= 0; i--) {
    const f = R3.flashes[i];
    f.t += dt;
    const k = f.t / f.dur;
    if (k >= 1) { R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); R3.flashes.splice(i, 1); continue; }
    if (f.beam) { f.mesh.material.opacity = (1 - k) * 0.9; continue; }
    if (f.ring) {
      const s = f.r * (0.25 + k * 0.95) * 2;
      f.mesh.scale.set(s, s, s);
      f.mesh.material.opacity = (1 - k) * 0.9;
    } else if (f.dome) {
      const s = f.r * (0.9 + k * 0.15) * 2;
      f.mesh.scale.set(s, s * 0.62, s);
      f.mesh.material.opacity = (1 - k) * 0.3;
    } else if (f.sprite) {
      const s = f.r * (0.7 + k * 0.8);
      f.mesh.scale.set(s, s, s);
      f.mesh.material.opacity = (1 - k) * 0.95;
    } else {
      const s = f.r * (0.6 + k * 1.4) * 2;
      f.mesh.scale.set(s, s, s);
      f.mesh.material.opacity = (1 - k) * 0.8;
    }
  }
  for (let i = R3.temps.length - 1; i >= 0; i--) {
    const tp = R3.temps[i];
    tp.t += dt;
    const k = tp.t / tp.dur;
    if (tp.kind === 'debris') {
      tp.vy -= 26 * dt;
      tp.mesh.position.x += tp.vx * dt; tp.mesh.position.y += tp.vy * dt; tp.mesh.position.z += tp.vz * dt;
      tp.mesh.rotation.x += tp.rx * dt; tp.mesh.rotation.y += tp.ry * dt;
      if (tp.mesh.position.y < tp.floor) {
        tp.mesh.position.y = tp.floor; tp.vy = Math.abs(tp.vy) * 0.32; tp.vx *= 0.55; tp.vz *= 0.55; tp.rx *= 0.5; tp.ry *= 0.5;
        if (Math.abs(tp.vy) < 1.2) { tp.vy = 0; tp.vx *= 0.6; tp.vz *= 0.6; }
      }
      if (tp.t >= tp.dur) { R3.fxGroup.remove(tp.mesh); if (tp.mat) tp.mat.dispose(); R3.temps.splice(i, 1); }
      continue;
    }
    if (tp.kind === 'bigmissile') {
      const kk = clamp(tp.t / tp.dur, 0, 1);
      const gy = Math.max(terrainY(tp.x, tp.z), WATER_Y);
      tp.mesh.position.set(tp.x, tp.y0 + (gy + 2 - tp.y0) * kk * kk * kk, tp.z);
      tp.mesh.rotation.y += dt * 0.6;
      tp.trailT -= dt;
      if (tp.trailT <= 0) {
        tp.trailT = 0.025;
        spawnParticles(tp.mesh.position.x, tp.mesh.position.y + 12, tp.mesh.position.z, tp.heavy ? 3 : 2, 2.2, [0.78, 0.78, 0.78], 2.2, 0.5, 'smoke');
        spawnParticles(tp.mesh.position.x, tp.mesh.position.y - 14, tp.mesh.position.z, 2, 3.0, [1.0, 0.65, 0.25], 0.4, 0.4);
      }
      if (tp.t >= tp.dur) { R3.fxGroup.remove(tp.mesh); R3.temps.splice(i, 1); }
      continue;
    }
    if (tp.kind === 'crash') {
      const kk = clamp(tp.t / tp.dur, 0, 1);
      const y = tp.y0 + (Math.max(S.M ? terrainY(tp.x, tp.z) : 1, WATER_Y) - tp.y0) * kk * kk;
      tp.mesh.position.set(tp.x + Math.sin(tp.t * 5) * 8 * kk, y, tp.z + Math.cos(tp.t * 4) * 8 * kk);
      tp.mesh.rotation.z = tp.spin * kk * 1.4;
      tp.mesh.rotation.x = 0.25 + kk * 0.5;
      tp.trailT -= dt;
      if (tp.trailT <= 0) { tp.trailT = 0.035; spawnParticles(tp.mesh.position.x, y, tp.mesh.position.z, 2, 1.6, [0.16, 0.15, 0.15], 1.3, 0.4, 'smoke'); spawnParticles(tp.mesh.position.x, y, tp.mesh.position.z, 1, 2.5, [1.0, 0.6, 0.2], 0.35, 0.6); }
      if (tp.t >= tp.dur) {
        const gx = tp.mesh.position.x, gz = tp.mesh.position.z, gy = Math.max(S.M ? terrainY(gx, gz) : 1, WATER_Y);
        R3.fxGroup.remove(tp.mesh); R3.temps.splice(i, 1);
        addFlash(gx, gy + 2, gz, 7, 0xffb04a); addSprite(gx, gy + 3, gz, 20, 0xffd08a, 0.2);
        spawnParticles(gx, gy + 1.5, gz, 18, 15, [1.0, 0.55, 0.18], 0.7, 1.2);
        spawnParticles(gx, gy + 1.5, gz, 8, 8, [1.0, 0.85, 0.5], 0.5, 1.0, 'spark');
        spawnParticles(gx, gy + 2, gz, 10, 5, [0.25, 0.24, 0.24], 2.4, 1.6, 'smoke');
        spawnDecal(gx, gz, 34);
        sfx('explode');
        if (S.players[S.localPlayer]) { for (const b of S.buildings) if (b.team === S.localPlayer && dist2(b.x, b.z, gx, gz) < 450 * 450) { S.shake = Math.max(S.shake, 0.3); break; } }
      }
      continue;
    }
    if (k >= 1) { R3.fxGroup.remove(tp.mesh); R3.temps.splice(i, 1); continue; }
    if (tp.kind === 'jet') {
      const px = lerp(tp.sx, tp.ex, k), pz = lerp(tp.sz, tp.ez, k);
      tp.mesh.position.set(px, 62, pz);
      tp.trailT -= dt;
      if (tp.trailT <= 0) { tp.trailT = 0.04; spawnParticles(px, 62, pz, 1, 0.3, [0.8, 0.8, 0.8], 1.4, 0.1, 'smoke'); }
    } else if (tp.kind === 'missile') {
      tp.mesh.position.y = 150 * (1 - k) + 4;
      tp.mesh.rotation.y += dt * 2;
      tp.trailT -= dt;
      if (tp.trailT <= 0) { tp.trailT = 0.03; spawnParticles(tp.x, tp.mesh.position.y, tp.z, 1, 0.8, [1.0, 0.75, 0.4], 0.7, 0.2); }
    }
  }
}

// =====================================================================
// Render frame
// =====================================================================
// golden 150-range rings over oil deposits while the player places a refinery
const oilRingPool = [];
function updateOilRings() {
  const placing = (typeof UI !== 'undefined' && UI.placeType === 'refinery' && S.M && S.mode === 'playing');
  const oils = placing ? S.M.oils : [];
  while (oilRingPool.length < oils.length) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 5; R3.mapGroup.add(m); oilRingPool.push(m);
  }
  const pulse = 0.42 + 0.26 * Math.sin(R3.time * 4);
  oilRingPool.forEach((m, i) => {
    if (i < oils.length) {
      const o = oils[i];
      m.visible = true;
      m.position.set(o.x, Math.max(terrainY(o.x, o.z), WATER_Y) + 2.4, o.z);
      m.scale.set(150, 150, 1);
      m.material.opacity = pulse;
    } else m.visible = false;
  });
}
function render3D(rdt) {
  if (!R3.ok) return;
  const dt = Math.min(rdt, 0.1);
  R3.time += dt;
  updateCamera(dt, false);
  if (R3.skyMesh) R3.skyMesh.position.set(R3.camera.position.x, 0, R3.camera.position.z);
  consumeFx();
  if (S.M && S.mode !== 'menu') {
    syncEntities(dt);
    syncProjectiles(dt);
  } else {
    for (const [id, rec] of R3.entMeshes) removeEntityMesh(rec);
    R3.entMeshes.clear();
    for (const [id, mesh] of projMeshes) R3.fxGroup.remove(mesh);
    projMeshes.clear();
    for (const r of R3.rings) r.visible = false;
    for (const d of R3.decals) { d.active = false; d.mesh.visible = false; }
  }
  for (let i = R3_SECONDARY.length - 1; i >= 0; i--) {
    const sc = R3_SECONDARY[i];
    sc.t -= dt;
    if (sc.t <= 0) {
      R3_SECONDARY.splice(i, 1);
      addFlash(sc.x, terrainY(sc.x, sc.z) + 3, sc.z, 5 * sc.s, 0xffb04a);
      spawnParticles(sc.x, terrainY(sc.x, sc.z) + 2, sc.z, 8, 9 * sc.s, [1.0, 0.6, 0.2], 0.6, 1.1);
      spawnParticles(sc.x, terrainY(sc.x, sc.z) + 2, sc.z, 6, 4 * sc.s, [0.25, 0.24, 0.24], 1.8, 1.4, 'smoke');
      sfx('explode');
    }
  }
  updateParticles(dt);
  updateWrecks(dt);
  if (R3.waterMesh && R3.waterTex) {
    R3.waterMesh.position.y = WATER_Y + Math.sin(R3.time * 0.7) * 0.1;
    R3.waterTex.offset.x = (R3.time * 0.012) % 1;
    R3.waterTex.offset.y = (R3.time * 0.007) % 1;
  }
  // wet tar pools slowly breathe/shimmer like liquid oil
  if (R3.tarPools) for (const p of R3.tarPools) {
    const s = 1 + 0.04 * Math.sin(R3.time * 0.9 + p.userData.ph);
    p.scale.x = p.userData.bs.x * s;
    p.scale.y = p.userData.bs.y * (1 - (s - 1) * 0.6);
  }
  updateOilRings();
  R3.renderer.render(R3.scene, R3.camera);
}
