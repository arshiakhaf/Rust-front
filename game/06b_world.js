/* =====================================================================
   بخش ۶ب: صحنه، نورپردازی، زمین بافت‌دار، آب متحرک، آسمان، دکال‌ها، دوربین
   ===================================================================== */
function addPart(g, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, name) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (rx) m.rotation.x = rx;
  if (ry) m.rotation.y = ry;
  if (rz) m.rotation.z = rz;
  if (name) m.name = name;
  g.add(m);
  return m;
}

const R3 = {
  ok: false, renderer: null, scene: null, camera: null, canvas: null,
  mapGroup: null, entGroup: null, fxGroup: null, decalGroup: null,
  cam: { tx: WORLD_W / 2, tz: WORLD_H / 2, dist: 760, yaw: 0, el: 0.96, ttx: 0, ttz: 0, tdist: 760, tyaw: 0, tel: 0.96 },
  entMeshes: new Map(), rings: [], ringIdx: 0, blobs: [],
  particles: [], smokeParts: [], sparkParts: [], fireGeo: null, smokeGeo: null, sparkGeo: null,
  flashes: [], temps: [], waterMesh: null, waterTex: null, fogMesh: null, fogCanvas: null,
  decals: [], decalIdx: 0, MAXP: 520,
  quality: 'medium', shadows: false, sun: null, hemi: null,
  lastFrame: 0, frames: 0, fps: 60, time: 0, blobTex: null, flashTex: null,
};

function qualityCaps(q) {
  if (q === 'low') return { dpr: 1.0, shadows: false, maxP: 240, aa: false, aniso: 1 };
  if (q === 'high') return { dpr: 2.0, shadows: true, maxP: 640, aa: true, aniso: 4 };
  return { dpr: 1.5, shadows: false, maxP: 480, aa: false, aniso: 2 };
}

// ---- procedural small textures ----------------------------------------
function makeRadialTex(inner, outer, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2);
  g.addColorStop(0, inner); g.addColorStop(0.55, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  return new THREE.CanvasTexture(c);
}
function makeWaterTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const n = hash2(x >> 2, y >> 2, 11) * 0.5 + hash2(x >> 1, y >> 1, 13) * 0.3 + hash2(x, y, 17) * 0.2;
    const v = 150 + n * 105;
    const o = (y * 128 + x) * 4;
    img.data[o] = v * 0.82; img.data[o + 1] = v * 0.94; img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
  return t;
}
function makeCraterTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(8,6,4,.95)'); g.addColorStop(0.42, 'rgba(18,14,10,.82)'); g.addColorStop(0.62, 'rgba(40,32,24,.5)'); g.addColorStop(1, 'rgba(40,32,24,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 31, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,100,70,.35)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3; ctx.beginPath(); ctx.moveTo(32 + Math.cos(a) * 8, 32 + Math.sin(a) * 8); ctx.lineTo(32 + Math.cos(a) * 29, 32 + Math.sin(a) * 29); ctx.stroke(); }
  return new THREE.CanvasTexture(c);
}
function makeWindowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b8bcc2'; ctx.fillRect(0, 0, 64, 64);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const lit = hash2(i, j, 5) > 0.72;
    ctx.fillStyle = lit ? '#ffe7a8' : (hash2(i, j, 9) > 0.5 ? '#25313e' : '#1b242e');
    ctx.fillRect(5 + i * 15, 6 + j * 15, 9, 10);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(5 + i * 15, 6 + j * 15, 9, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, 64, 3); ctx.fillRect(0, 61, 64, 3);
  return new THREE.CanvasTexture(c);
}

// ---- terrain paint (1024x768, smooth roads, detail noise) -------------
function paintTerrain(M) {
  const W = 1024, H = 768;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const th = M.theme;
  const gr = th.ground.map(v => v * 255), g2 = th.ground2.map(v => v * 255);
  const rk = th.rock.map(v => v * 255);
  const treeRGB = [(th.tree >> 16) & 255, (th.tree >> 8) & 255, th.tree & 255];
  const isWater = (ci, cj) => ci < 0 || cj < 0 || ci >= GCOLS || cj >= GROWS || M.terr[idxOf(ci, cj)] === 1;
  for (let py = 0; py < H; py++) {
    const wz = (py + 0.5) / H * WORLD_H;
    const cj = cellZ(wz);
    for (let px = 0; px < W; px++) {
      const wx = (px + 0.5) / W * WORLD_W;
      const ci = cellX(wx), k = idxOf(ci, cj), t = M.terr[k];
      const o = (py * W + px) * 4;
      let r, g, b;
      const n1 = hash2(px >> 1, py >> 1, 3), n2 = hash2(px >> 3, py >> 3, 7), n3 = hash2(px, py, 5);
      const n4 = hash2(px >> 5, py >> 5, 23), n5 = hash2(px >> 2, py >> 2, 29);
      if (t === 1) {
        const nearLand = !isWater(ci - 1, cj) || !isWater(ci + 1, cj) || !isWater(ci, cj - 1) || !isWater(ci, cj + 1);
        const v = 0.82 + n2 * 0.2 + n4 * 0.2;
        r = 22 * v; g = 70 * v; b = 104 * v;
        // wave streaks
        const st = Math.sin((wx * 0.9 + wz * 0.5) * 0.06 + n4 * 5) * 5;
        r += st; g += st; b += st;
        if (nearLand) { const f = 0.35 + n1 * 0.35; r = lerp(r, 208, f); g = lerp(g, 226, f); b = lerp(b, 232, f); }
      } else if (t === 2) {
        const strata = Math.sin((wz * 0.8 + wx * 0.25) * 0.09 + n4 * 6) * 0.12;
        const v = 0.78 + n2 * 0.28 + n3 * 0.14 + strata;
        r = rk[0] * v; g = rk[1] * v; b = rk[2] * v;
        if (M.height[k] > 9) { const hf = clamp((M.height[k] - 9) / 12, 0, 1); r = lerp(r, 232, hf * 0.45); g = lerp(g, 236, hf * 0.45); b = lerp(b, 240, hf * 0.45); }
      } else if (t === 3) {
        // roads are painted smoothly afterwards; keep ground underneath
        const f = n2 * 0.6 + n1 * 0.4;
        r = lerp(gr[0], g2[0], f) * 0.82; g = lerp(gr[1], g2[1], f) * 0.82; b = lerp(gr[2], g2[2], f) * 0.82;
      } else if (t === 4) {
        const v = 0.86 + n3 * 0.2;
        r = 58 * v; g = 60 * v; b = 64 * v;
      } else {
        const f = n2 * 0.45 + n1 * 0.3 + n4 * 0.25;
        const hgt = M.height[k];
        const hf = 0.8 + clamp((hgt - 1.5) / 9, 0, 1) * 0.4;
        r = lerp(gr[0], g2[0], f) * hf; g = lerp(gr[1], g2[1], f) * hf; b = lerp(gr[2], g2[2], f) * hf;
        // mottling: dark & light patches
        const mot = (n4 - 0.5) * 0.15 + (n5 - 0.5) * 0.08;
        r *= 1 + mot; g *= 1 + mot; b *= 1 + mot;
        const sp = (n3 - 0.5) * 18; r += sp; g += sp; b += sp;
        if (th.ripple) { const rp = Math.sin((wx + wz * 0.35) * 0.05 + n4 * 4) * 10; r += rp; g += rp * 0.8; b += rp * 0.4; }
        // grass tufts / snow sparkle
        if (th.tree && n4 > 0.6 && n4 < 0.67 && n5 > 0.45 && M.terr[k] === 0) { const tg = 0.85 + n5 * 0.3; r = lerp(r, treeRGB[0] * tg, 0.3); g = lerp(g, treeRGB[1] * tg, 0.3); b = lerp(b, treeRGB[2] * tg, 0.3); }
        // shoreline sand
        const nearWater = isWater(ci - 1, cj) || isWater(ci + 1, cj) || isWater(ci, cj - 1) || isWater(ci, cj + 1);
        if (nearWater) { r = lerp(r, 222, 0.5); g = lerp(g, 208, 0.5); b = lerp(b, 168, 0.5); }
      }
      d[o] = clamp(r, 0, 255); d[o + 1] = clamp(g, 0, 255); d[o + 2] = clamp(b, 0, 255); d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const sx = W / WORLD_W, sy = H / WORLD_H;
  // ---- urban asphalt overlay ----
  if (M.def.urban) for (const u of M.def.urban) {
    ctx.fillStyle = 'rgba(58,60,64,.92)';
    ctx.fillRect(u.x * sx, u.y * sy, u.w * sx, u.h * sy);
    // parking lines / cracks
    ctx.strokeStyle = 'rgba(220,215,190,.35)'; ctx.lineWidth = 1;
    const step = CELL * 4;
    for (let gx = u.x; gx <= u.x + u.w; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx * sx, u.y * sy); ctx.lineTo(gx * sx, (u.y + u.h) * sy); ctx.stroke();
    }
    for (let gz = u.y; gz <= u.y + u.h; gz += step) {
      ctx.beginPath(); ctx.moveTo(u.x * sx, gz * sy); ctx.lineTo((u.x + u.w) * sx, gz * sy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,20,22,.5)'; ctx.lineWidth = 2;
    ctx.strokeRect(u.x * sx, u.y * sy, u.w * sx, u.h * sy);
  }
  // ---- smooth roads ----
  if (M.def.roads) for (const rd of M.def.roads) {
    const x1 = rd[0] * sx, y1 = rd[1] * sy, x2 = rd[2] * sx, y2 = rd[3] * sy;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(40,38,34,.55)'; ctx.lineWidth = 26 * sx + 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = '#5a5b5e'; ctx.lineWidth = 26 * sx;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,30,32,.35)'; ctx.lineWidth = 26 * sx - 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(230,210,150,.85)'; ctx.lineWidth = 1.8; ctx.setLineDash([12, 14]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // ---- oil stains ----
  for (const ol of M.oils) {
    const x = ol.x * sx, y = ol.z * sy, r = 40;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(8,6,4,.8)'); g.addColorStop(0.5, 'rgba(14,10,6,.45)'); g.addColorStop(1, 'rgba(14,10,6,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // ---- ore dust ----
  for (const or of M.ores) {
    const x = or.x * sx, y = or.z * sy, r = or.r * sx * 1.6;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(255,205,90,.5)'); g.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // bright gold speckles so deposits sparkle and read clearly as money
  for (const or of M.ores) {
    for (let i = 0; i < 30; i++) {
      const a = hash2(i, or.id * 3 + 1, 51) * TAU, rr = hash2(i, or.id * 7 + 2, 53) * or.r * sx;
      ctx.fillStyle = 'rgba(255,232,160,' + (0.45 + hash2(i, 9, 57) * 0.55) + ')';
      ctx.fillRect(or.x * sx + Math.cos(a) * rr, or.z * sy + Math.sin(a) * rr, 2.4, 2.4);
    }
  }
  // ---- scattered dark patches / craters ----
  for (let i = 0; i < 70; i++) {
    const x = hash2(i, 3, 91) * W, y = hash2(i, 7, 93) * H;
    const r = 6 + hash2(i, 5, 95) * 18;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.03 + hash2(i, 9, 97) * 0.06) + ')';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, hash2(i, 1, 99) * 3, 0, TAU); ctx.fill();
  }
  return c;
}

// =====================================================================
// Init
// =====================================================================
function init3D() {
  const canvas = document.getElementById('gl');
  if (typeof THREE === 'undefined') return false;
  let savedQ = 'medium';
  try { savedQ = localStorage.getItem('rf_quality') || (('ontouchstart' in window) ? 'medium' : 'high'); } catch (e) {}
  if (!qualityCaps(savedQ)) savedQ = 'medium';
  R3.quality = savedQ;
  const caps = qualityCaps(savedQ);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: caps.aa, powerPreference: 'high-performance', alpha: false });
  } catch (e) { return false; }
  if (!renderer || !renderer.getContext()) return false;
  R3.renderer = renderer; R3.canvas = canvas;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.dpr));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = caps.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1219);
  R3.scene = scene;
  const cam = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 2, 6000);
  R3.camera = cam;
  scene.add(cam);
  const hemi = new THREE.HemisphereLight(0xe6f0ff, 0x5a4632, 0.78);
  scene.add(hemi); R3.hemi = hemi;
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.45);
  sun.position.set(-500, 900, 400);
  scene.add(sun); scene.add(sun.target); R3.sun = sun;
  const fill = new THREE.DirectionalLight(0x8fb6e0, 0.32);
  fill.position.set(600, 300, -400);
  scene.add(fill);
  if (caps.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -520; sc.right = 520; sc.top = 520; sc.bottom = -520; sc.near = 60; sc.far = 1500;
    sun.shadow.bias = -0.0008;
  }
  R3.mapGroup = new THREE.Group(); scene.add(R3.mapGroup);
  R3.entGroup = new THREE.Group(); scene.add(R3.entGroup);
  R3.decalGroup = new THREE.Group(); scene.add(R3.decalGroup);
  R3.fxGroup = new THREE.Group(); scene.add(R3.fxGroup);

  // particle systems
  function mkPoints(max, size, additive, opacity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    g.setDrawRange(0, 0);
    const mat = new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, opacity, depthWrite: false, sizeAttenuation: true });
    if (additive) mat.blending = THREE.AdditiveBlending;
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; R3.fxGroup.add(pts);
    return { geo: g, pts };
  }
  const fp = mkPoints(640, 5.5, true, 0.95); R3.fireGeo = fp.geo; R3.firePts = fp.pts;
  const sp = mkPoints(640, 10.5, false, 0.55); R3.smokeGeo = sp.geo; R3.smokePts = sp.pts;
  const kp = mkPoints(320, 2.6, true, 1.0); R3.sparkGeo = kp.geo; R3.sparkPts = kp.pts;

  // selection rings
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9df2a8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  R3.ringMats = [ringMat, ringMat2];
  for (let i = 0; i < 32; i++) {
    const r = new THREE.Mesh(G_RING, ringMat);
    r.rotation.x = -Math.PI / 2; r.visible = false; r.renderOrder = 3; r.frustumCulled = false;
    R3.fxGroup.add(r); R3.rings.push(r);
  }
  // shared textures
  R3.blobTex = makeRadialTex('rgba(0,0,0,.62)', 'rgba(0,0,0,0)', 64);
  R3.flashTex = makeRadialTex('rgba(255,240,200,1)', 'rgba(255,140,40,0)', 64);
  R3.craterTex = makeCraterTex();
  R3.waterTex = makeWaterTex();
  R3.windowTex = makeWindowTex();
  R3.ok = true;
  resize3D();
  return true;
}

function setQuality(q) {
  if (!R3.ok || !qualityCaps(q)) return;
  R3.quality = q;
  try { localStorage.setItem('rf_quality', q); } catch (e) {}
  const caps = qualityCaps(q);
  R3.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.dpr));
  R3.renderer.setSize(window.innerWidth, window.innerHeight, false);
  const wantShadows = caps.shadows;
  if (R3.renderer.shadowMap.enabled !== wantShadows) {
    R3.renderer.shadowMap.enabled = wantShadows;
    R3.sun.castShadow = wantShadows;
    if (wantShadows) {
      R3.sun.shadow.mapSize.set(2048, 2048);
      const sc = R3.sun.shadow.camera;
      sc.left = -520; sc.right = 520; sc.top = 520; sc.bottom = -520; sc.near = 60; sc.far = 1500;
      R3.sun.shadow.bias = -0.0008;
    }
    R3.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const mm of ms) mm.needsUpdate = true; } });
  }
  R3.MAXP = caps.maxP;
}

function resize3D() {
  if (!R3.ok) return;
  const w = window.innerWidth, h = window.innerHeight;
  const caps = qualityCaps(R3.quality);
  R3.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.dpr));
  R3.renderer.setSize(w, h, false);
  R3.camera.aspect = w / h;
  R3.camera.updateProjectionMatrix();
}

function clearGroup(g) {
  while (g.children.length) {
    const c = g.children.pop();
    if (c.isInstancedMesh) { try { c.dispose(); } catch (e) {} }
    if (c.children && c.children.length) clearGroup(c);
  }
}

// =====================================================================
// World building
// =====================================================================
function buildWorld(M) {
  clearGroup(R3.mapGroup);
  clearGroup(R3.entGroup);
  clearGroup(R3.decalGroup);
  clearGroup(R3.fxGroup);
  R3.entMeshes.clear();
  R3.particles.length = 0; R3.smokeParts.length = 0; R3.sparkParts.length = 0;
  R3.flashes.length = 0; R3.temps.length = 0; R3.decals = []; R3.decalIdx = 0;
  R3.rings.forEach(r => { R3.fxGroup.add(r); r.visible = false; });
  R3.fxGroup.add(R3.firePts); R3.fxGroup.add(R3.smokePts); R3.fxGroup.add(R3.sparkPts);
  if (R3.wrecks) { for (const w of R3.wrecks) { w.active = false; w.grp.visible = false; } }
  const th = M.theme;
  R3.scene.background = new THREE.Color(th.sky);
  R3.scene.fog = new THREE.Fog(th.fog, 1500, 3800);

  // ---- sky dome (gradient via vertex colors) ----
  const skyGeo = new THREE.SphereGeometry(3400, 20, 12);
  const skyPos = skyGeo.attributes.position;
  const skyCol = new Float32Array(skyPos.count * 3);
  const top = new THREE.Color(th.sky).multiplyScalar(0.55).lerp(new THREE.Color(0x16294a), 0.55);
  const hor = new THREE.Color(th.fog);
  const bot = new THREE.Color(th.ground[0] * 0.5, th.ground[1] * 0.5, th.ground[2] * 0.5);
  const tmpC = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const y = skyPos.getY(i) / 3400;
    if (y >= 0) tmpC.copy(hor).lerp(top, Math.pow(y, 0.55)); else tmpC.copy(hor).lerp(bot, Math.min(1, -y * 3));
    skyCol[i * 3] = tmpC.r; skyCol[i * 3 + 1] = tmpC.g; skyCol[i * 3 + 2] = tmpC.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCol, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  R3.mapGroup.add(sky); R3.skyMesh = sky;

  // ---- terrain ----
  const segX = 96, segZ = 72;
  const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_H, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + WORLD_W / 2, wz = pos.getZ(i) + WORLD_H / 2;
    const h = M.heightAt(wx, wz);
    pos.setY(i, h);
    const ci = cellX(wx), cj = cellZ(wz), k = idxOf(ci, cj);
    const t = M.terr[k];
    let shade = 0.9 + clamp((h - 1.5) / 14, 0, 1) * 0.16 + hash2(ci, cj, 3) * 0.05;
    if (t === 1) shade = 0.88;
    else if (t === 2) shade = 0.86 + hash2(ci, cj, 8) * 0.18;
    else if (t === 3) shade = 1.0;
    else if (t === 4) shade = 0.96;
    cols[i * 3] = shade; cols[i * 3 + 1] = shade; cols[i * 3 + 2] = shade;
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const ny = nrm.getY(i);
    const f = 0.7 + 0.3 * clamp(ny, 0, 1);
    cols[i * 3] *= f; cols[i * 3 + 1] *= f; cols[i * 3 + 2] *= f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  if (!M._paint) M._paint = paintTerrain(M);
  if (!M._terrTex) {
    M._terrTex = new THREE.CanvasTexture(M._paint);
    if ('colorSpace' in M._terrTex) M._terrTex.colorSpace = THREE.SRGBColorSpace;
    M._terrTex.anisotropy = Math.max(qualityCaps(R3.quality).aniso, 4);
  }
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: M._terrTex, vertexColors: true }));
  terrain.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  terrain.receiveShadow = true;
  R3.mapGroup.add(terrain);
  // thin terrain skirt to hide edges
  const skirtMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(th.ground[0] * 0.35, th.ground[1] * 0.35, th.ground[2] * 0.35) });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 60, 8, WORLD_H + 60), skirtMat);
  skirt.position.set(WORLD_W / 2, -4.2, WORLD_H / 2);
  R3.mapGroup.add(skirt);

  // ---- water ----
  const wgeo = new THREE.PlaneGeometry(7000, 7000);
  wgeo.rotateX(-Math.PI / 2);
  const wmat = new THREE.MeshPhongMaterial({ color: th.water, map: R3.waterTex, transparent: true, opacity: 0.88, shininess: 110, specular: 0xbfe6ff });
  const water = new THREE.Mesh(wgeo, wmat);
  water.position.set(WORLD_W / 2, WATER_Y, WORLD_H / 2);
  water.receiveShadow = false;
  R3.mapGroup.add(water);
  R3.waterMesh = water;

  // ---- decor: trees (instanced) ----
  const dummy = new THREE.Object3D();
  const trees = M.decor.trees;
  const normal = trees.filter(t => !t.palm), palms = trees.filter(t => t.palm);
  function addTreeSet(list, palm) {
    if (!list.length) return;
    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.62, 1, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: palm ? 0x8a6a42 : 0x5a4228 });
    const leafMat = new THREE.MeshLambertMaterial({ color: th.tree });
    const leafMat2 = new THREE.MeshLambertMaterial({ color: th.tree2 });
    const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const leafGeo = palm ? new THREE.ConeGeometry(0.5, 1, 7) : new THREE.ConeGeometry(0.5, 1, 7);
    const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, list.length);
    const leafIM2 = new THREE.InstancedMesh(leafGeo, leafMat2, list.length);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    list.forEach((t, i) => {
      const y = M.heightAt(t.x, t.z);
      const s = t.s;
      const th0 = palm ? 8.5 * s : 4.2 * s;
      dummy.position.set(t.x, y + th0 / 2, t.z); dummy.rotation.set(0, hash2(i, 1, 9) * 6, 0);
      dummy.scale.set(palm ? 0.9 * s : 1.4 * s, th0, palm ? 0.9 * s : 1.4 * s);
      dummy.updateMatrix(); trunkIM.setMatrixAt(i, dummy.matrix);
      if (palm) {
        // palm: flattened umbrella crown + tilted fronds
        dummy.position.set(t.x, y + th0 + 0.8 * s, t.z);
        dummy.rotation.set(0, hash2(i, 2, 4) * 6, 0);
        dummy.scale.set(10.5 * s, 1.6 * s, 10.5 * s);
        dummy.updateMatrix();
        if (i % 2) { leafIM2.setMatrixAt(i, dummy.matrix); leafIM.setMatrixAt(i, zero); }
        else { leafIM.setMatrixAt(i, dummy.matrix); leafIM2.setMatrixAt(i, zero); }
      } else {
        dummy.position.set(t.x, y + th0 + 3.4 * s, t.z);
        dummy.rotation.set(0, hash2(i, 2, 4) * 6, 0);
        dummy.scale.set(5.4 * s, 8.0 * s, 5.4 * s);
        dummy.updateMatrix();
        if (i % 3 === 0) { leafIM2.setMatrixAt(i, dummy.matrix); leafIM.setMatrixAt(i, zero); }
        else { leafIM.setMatrixAt(i, dummy.matrix); leafIM2.setMatrixAt(i, zero); }
      }
    });
    // per-instance colour variation so forests read as living, varied trees (not clones)
    const cTmp = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const v = 0.75 + hash2(i, 7, 31) * 0.45;
      cTmp.setRGB(v * (0.9 + hash2(i, 3, 17) * 0.18), v, v * (0.88 + hash2(i, 5, 23) * 0.22));
      leafIM.setColorAt(i, cTmp); leafIM2.setColorAt(i, cTmp);
      const tv = 0.78 + hash2(i, 11, 41) * 0.42;
      cTmp.setRGB(tv, tv * (0.9 + hash2(i, 13, 43) * 0.12), tv * 0.94);
      trunkIM.setColorAt(i, cTmp);
    }
    if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
    if (leafIM2.instanceColor) leafIM2.instanceColor.needsUpdate = true;
    if (trunkIM.instanceColor) trunkIM.instanceColor.needsUpdate = true;
    trunkIM.instanceMatrix.needsUpdate = true; leafIM.instanceMatrix.needsUpdate = true; leafIM2.instanceMatrix.needsUpdate = true;
    R3.mapGroup.add(trunkIM, leafIM, leafIM2);
  }
  addTreeSet(normal, false); addTreeSet(palms, true);

  // ---- scattered rocks ----
  if (M.decor.rocks.length) {
    const rim = new THREE.InstancedMesh(G_DODE, new THREE.MeshLambertMaterial({ color: new THREE.Color(th.rock[0] * 0.88, th.rock[1] * 0.88, th.rock[2] * 0.88) }), M.decor.rocks.length);
    M.decor.rocks.forEach((r, i) => {
      dummy.position.set(r.x, M.heightAt(r.x, r.z) + r.s * 1.1, r.z);
      dummy.rotation.set(r.s * 3, r.s * 5, r.s * 2);
      dummy.scale.set(r.s * 3.2, r.s * 2.4, r.s * 3.0);
      dummy.updateMatrix(); rim.setMatrixAt(i, dummy.matrix);
    });
    rim.instanceMatrix.needsUpdate = true; R3.mapGroup.add(rim);
  }
  // ---- urban blocks: detailed instanced building variants (tower / midrise / house / ruined) ----
  if (M.decor.blocks.length) {
    if (!R3.cityProtos) R3.cityProtos = buildCityProtos();
    const variants = R3.cityProtos; // {tower, midrise, house, ruin}
    const groups = { tower: [], midrise: [], house: [], ruin: [] };
    M.decor.blocks.forEach((b, i) => {
      let kind;
      if (b.ruined) kind = 'ruin';
      else if (b.h >= 20) kind = 'tower';
      else if (b.h >= 12) kind = 'midrise';
      else kind = 'house';
      groups[kind].push(b);
    });
    const col = new THREE.Color();
    const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: R3.windowTex });
    const detMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const kind of Object.keys(groups)) {
      const list = groups[kind]; if (!list.length) continue;
      const proto = variants[kind];
      const wIM = new THREE.InstancedMesh(proto.wallGeo, wallMat, list.length);
      const dIM = new THREE.InstancedMesh(proto.detGeo, detMat, list.length);
      wIM.receiveShadow = true; wIM.castShadow = false;
      list.forEach((b, i) => {
        const h = b.ruined ? 1 : b.h;
        dummy.position.set(b.x, M.heightAt(b.x, b.z), b.z);
        dummy.rotation.set(0, hash2(i, 4, 7) * 0.5 - 0.25, 0);
        const sc = b.w / 14;
        dummy.scale.set(sc, kind === 'ruin' ? sc : h / proto.h, sc);
        dummy.updateMatrix();
        wIM.setMatrixAt(i, dummy.matrix); dIM.setMatrixAt(i, dummy.matrix);
        const shade = 0.52 + hash2(i, 8, 2) * 0.3;
        col.setRGB(shade * 1.04, shade * 0.99, shade * 0.92, THREE.SRGBColorSpace);
        wIM.setColorAt(i, col); dIM.setColorAt(i, col);
      });
      wIM.instanceMatrix.needsUpdate = true; dIM.instanceMatrix.needsUpdate = true;
      if (wIM.instanceColor) wIM.instanceColor.needsUpdate = true; if (dIM.instanceColor) dIM.instanceColor.needsUpdate = true;
      R3.mapGroup.add(wIM, dIM);
    }
  }
  // ---- designed set pieces (instanced boxes + cylinders) ----
  if (M.decor.pieces && M.decor.pieces.length) {
    const PIECE = {
      hangar:    { s: [26, 10, 16], y: 5, c: 0x5e665c, roof: true },
      tower:     { s: [5, 22, 5], y: 11, c: 0x7b8088 },
      silo:      { s: [10, 14, 10], y: 7, c: 0xd8d8d4, cyl: true },
      tankbig:   { s: [16, 10, 16], y: 5, c: 0xcfcfc9, cyl: true },
      container: { s: [11, 4.2, 4.6], y: 2.1, c: 0x9a3a2a, palette: [0x9a3a2a, 0x2f5f8a, 0x3f7a4a, 0xb98a2a, 0x6a6f76] },
      crate:     { s: [3.2, 3.2, 3.2], y: 1.6, c: 0x8a6a3a, palette: [0x8a6a3a, 0x6f7a4a, 0x5a5f66] },
      bunker:    { s: [12, 3.6, 9], y: 1.8, c: 0x6c6e68, roof: true },
      ruin:      { s: [13, 8, 10], y: 4, c: 0x55524c, tilt: 0.18 },
      house:     { s: [12, 9, 10], y: 4.5, c: 0x8d8478, palette: [0x8d8478, 0x9a8f7c, 0x7c7a74], roof: true },
      crane:     { s: [4, 30, 4], y: 15, c: 0xb9862a },
      dock:      { s: [34, 2.2, 12], y: 1.1, c: 0x77736a },
      wall:      { s: [18, 4, 2], y: 2, c: 0x7a7c78 },
    };
    const boxes = [], cyls = [];
    for (const pc of M.decor.pieces) {
      const d = PIECE[pc.type]; if (!d) continue;
      const gy = M.heightAt(pc.x, pc.z);
      if (d.cyl) cyls.push({ pc, d, gy });
      else boxes.push({ pc, d, gy });
    }
    const dummyP = new THREE.Object3D();
    const colP = new THREE.Color();
    if (boxes.length) {
      const im = new THREE.InstancedMesh(G_BOX, new THREE.MeshLambertMaterial({ color: 0xffffff }), boxes.length);
      boxes.forEach((b, i) => {
        dummyP.position.set(b.pc.x, b.gy + b.d.y, b.pc.z);
        dummyP.rotation.set(b.d.tilt ? (hash2(i, 1, 3) - 0.5) * b.d.tilt : 0, b.pc.rot + (b.d.tilt ? hash2(i, 2, 5) * 0.5 : 0), b.d.tilt ? (hash2(i, 3, 7) - 0.5) * b.d.tilt : 0);
        dummyP.scale.set(b.d.s[0], b.d.s[1], b.d.s[2]);
        dummyP.updateMatrix(); im.setMatrixAt(i, dummyP.matrix);
        const hex = b.d.palette ? b.d.palette[Math.floor(hash2(i, 4, 9) * b.d.palette.length)] : b.d.c;
        colP.setHex(hex, THREE.SRGBColorSpace); im.setColorAt(i, colP);
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.receiveShadow = true;
      R3.mapGroup.add(im);
      // roofs for hangars / houses / bunkers (dark slabs on top)
      const roofList = boxes.filter(b => b.d.roof);
      if (roofList.length) {
        const rim = new THREE.InstancedMesh(G_BOX, new THREE.MeshLambertMaterial({ color: 0x3d4247 }), roofList.length);
        roofList.forEach((b, i) => {
          dummyP.position.set(b.pc.x, b.gy + b.d.s[1] + 0.45, b.pc.z);
          dummyP.rotation.set(0, b.pc.rot, 0);
          dummyP.scale.set(b.d.s[0] * 1.08, 0.9, b.d.s[2] * 1.08);
          dummyP.updateMatrix(); rim.setMatrixAt(i, dummyP.matrix);
        });
        rim.instanceMatrix.needsUpdate = true; R3.mapGroup.add(rim);
      }
    }
    if (cyls.length) {
      const cim = new THREE.InstancedMesh(G_CYL14, new THREE.MeshLambertMaterial({ color: 0xffffff }), cyls.length);
      cyls.forEach((b, i) => {
        dummyP.position.set(b.pc.x, b.gy + b.d.y, b.pc.z);
        dummyP.rotation.set(0, 0, 0);
        dummyP.scale.set(b.d.s[0], b.d.s[1], b.d.s[2]);
        dummyP.updateMatrix(); cim.setMatrixAt(i, dummyP.matrix);
        colP.setHex(b.d.c, THREE.SRGBColorSpace); cim.setColorAt(i, colP);
      });
      cim.instanceMatrix.needsUpdate = true; if (cim.instanceColor) cim.instanceColor.needsUpdate = true;
      R3.mapGroup.add(cim);
    }
  }
  // ---- ore crystals ----
  const oreMat = new THREE.MeshPhongMaterial({ color: 0xffc94a, emissive: 0x7a4d00, shininess: 70, specular: 0xffe9a8 });
  for (const o of M.ores) {
    const grp = new THREE.Group();
    grp.position.set(o.x, M.heightAt(o.x, o.z), o.z);
    for (const c of o.crystals) {
      const cm = new THREE.Mesh(G_OCT, oreMat);
      cm.position.set(c.x - o.x, 1.8 + c.s * 1.6, c.z - o.z);
      cm.scale.set(c.s * 3.4, c.s * 5.4, c.s * 3.4);
      cm.rotation.y = c.s * 3;
      grp.add(cm);
    }
    grp.userData.ore = o;
    R3.mapGroup.add(grp);
    o._grp = grp;
  }
  // ---- oil derricks ----
  const oilProto = buildDerrick();
  R3.tarPools = [];
  for (const o of M.oils) {
    const g = oilProto.clone();
    g.position.set(o.x, M.heightAt(o.x, o.z), o.z);
    g.rotation.y = hash2(Math.round(o.x), Math.round(o.z), 5) * 3;
    g.traverse(m2 => {
      if (m2.isMesh && m2.material && m2.material.isMeshPhongMaterial && m2.material.color.getHex() === 0x0b0b0c) {
        m2.userData.bs = { x: m2.scale.x, y: m2.scale.y };
        m2.userData.ph = R3.tarPools.length * 1.7;
        R3.tarPools.push(m2);
      }
    });
    o._tarGrp = g;
    R3.mapGroup.add(g);
  }
  // ---- decal pool ----
  const decalMat = () => new THREE.MeshBasicMaterial({ map: R3.craterTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (let i = 0; i < 26; i++) {
    const d = new THREE.Mesh(G_PLANE, decalMat());
    d.rotation.x = -Math.PI / 2; d.visible = false; d.renderOrder = 2;
    R3.decalGroup.add(d);
    R3.decals.push({ mesh: d, t: 0, life: 0, active: false });
  }
  // ---- fog of war plane ----
  if (!S.fogCanvas || S.fogCanvas.width !== 240) {
    S.fogCanvas = document.createElement('canvas'); S.fogCanvas.width = 240; S.fogCanvas.height = 180;
    S.fogCtx = S.fogCanvas.getContext('2d');
    S.fogTex = new THREE.CanvasTexture(S.fogCanvas);
    S.fogTex.magFilter = THREE.LinearFilter; S.fogTex.minFilter = THREE.LinearFilter;
  }
  // fog mesh hugs the terrain (same segmentation + height sampling) so it never floats or clips
  const fgeo = new THREE.PlaneGeometry(WORLD_W, WORLD_H, segX, segZ);
  fgeo.rotateX(-Math.PI / 2);
  const fpos = fgeo.attributes.position;
  for (let i = 0; i < fpos.count; i++) {
    const wx = fpos.getX(i) + WORLD_W / 2, wz = fpos.getZ(i) + WORLD_H / 2;
    fpos.setY(i, M.heightAt(wx, wz) + 0.45);
  }
  fpos.needsUpdate = true;
  const fmat = new THREE.MeshBasicMaterial({ map: S.fogTex, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const fmesh = new THREE.Mesh(fgeo, fmat);
  fmesh.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  fmesh.renderOrder = 20;
  R3.mapGroup.add(fmesh);
  R3.fogMesh = fmesh;
  if (S.M) updateFogCanvas();
  const lp = S.players[S.localPlayer];
  if (lp) {
    R3.cam.tx = lp.startX; R3.cam.tz = lp.startZ; R3.cam.ttx = lp.startX; R3.cam.ttz = lp.startZ;
    R3.cam.dist = 640; R3.cam.tdist = 640; R3.cam.yaw = 0; R3.cam.tyaw = 0; R3.cam.el = 0.96; R3.cam.tel = 0.96;
  }
  updateCamera(1, true);
}

// Detailed city building prototypes: merged wall geometry (windows) + detail geometry (roofs, tanks, antennas, rubble)
function buildCityProtos() {
  function toGeo(meshes) { const m = mergeParts(meshes, false); return m.geometry; }
  function mk() { const g = new THREE.Group(); return g; }
  const out = {};
  // --- tower (24 tall) ---
  {
    const g = mk();
    addPart(g, G_BOX, LMAT.concrete, 0, 3, 0, 18, 6, 16);
    addPart(g, G_BOX, LMAT.concreteD, 0, 0.6, 0, 20, 1.2, 18);
    addPart(g, G_BOX, LMAT.white, 0, 15, 0, 14, 24, 12);
    addPart(g, G_BOX, LMAT.white, 0, 28.5, 0, 10, 3, 8);
    addPart(g, G_BOX, LMAT.concreteD, 0, 27.2, 0, 14.6, 0.8, 12.6);
    const wallGeo = toGeo([...g.children]);
    const d = mk();
    addPart(d, G_BOX, LMAT.dark, 0, 30.4, 0, 10.8, 0.8, 8.8);
    addPart(d, G_CYL6, LMAT.metalDark, 0, 35, 0, 0.7, 9, 0.7);
    addPart(d, G_SPH, LMAT.lightR, 0, 39.8, 0, 1.0, 1.0, 1.0);
    addPart(d, G_CYL14, LMAT.metal, 3.0, 32.4, 1.8, 3.2, 3.0, 3.2);
    addPart(d, G_CYL6, LMAT.metalDark, -3.2, 31.6, -2.0, 2.4, 1.6, 2.4);
    addPart(d, G_BOX, LMAT.metalDark, 3.4, 31.2, -2.4, 3.0, 1.8, 2.6);
    addPart(d, G_BOX, LMAT.glassDark, 0, 3.4, 8.1, 4.0, 4.0, 0.5);
    addPart(d, G_BOX, LMAT.dark, 0, 6.4, 8.3, 6.0, 0.6, 1.4);
    addPart(d, G_BOX, LMAT.metalDark, -6.6, 21, 5.2, 2.0, 1.2, 1.6);
    addPart(d, G_BOX, LMAT.metalDark, 6.6, 12, -5.2, 2.0, 1.2, 1.6);
    out.tower = { wallGeo, detGeo: toGeo([...d.children]), h: 30 };
  }
  // --- midrise (14 tall) ---
  {
    const g = mk();
    addPart(g, G_BOX, LMAT.white, 0, 7, 0, 14, 14, 12);
    addPart(g, G_BOX, LMAT.concrete, 0, 14.4, 0, 15.2, 0.8, 13.2);
    const wallGeo = toGeo([...g.children]);
    const d = mk();
    addPart(d, G_BOX, LMAT.concreteD, 0, 15.4, 0, 14.4, 0.9, 12.4);
    addPart(d, G_CYL14, LMAT.metal, -3.6, 17.8, -2.4, 4.0, 3.8, 4.0);
    addPart(d, G_CYL6, LMAT.metalDark, -3.6, 20.2, -2.4, 2.2, 1.0, 2.2);
    addPart(d, G_BOX, LMAT.metalDark, 3.0, 16.4, 2.6, 3.4, 2.0, 2.8);
    addPart(d, G_BOX, LMAT.dark, 4.0, 16.4, -2.2, 3.0, 2.6, 3.6);
    addPart(d, G_BOX, LMAT.glassDark, 0, 2.4, 6.1, 3.2, 3.4, 0.4);
    addPart(d, G_BOX, LMAT.dark, 0, 4.4, 6.4, 5.0, 0.5, 1.4);
    addPart(d, G_BOX, LMAT.metalDark, -5.2, 10.0, 5.6, 1.8, 1.0, 1.4);
    addPart(d, G_BOX, LMAT.metalDark, 5.2, 6.0, -5.6, 1.8, 1.0, 1.4);
    addPart(d, G_CYL6, LMAT.dark, -5.0, 18.0, 4.4, 0.4, 6.0, 0.4);
    out.midrise = { wallGeo, detGeo: toGeo([...d.children]), h: 15 };
  }
  // --- low house (7 tall) with pitched roof + chimney ---
  {
    const g = mk();
    addPart(g, G_BOX, LMAT.white, 0, 3.5, 0, 14, 7, 11);
    const wallGeo = toGeo([...g.children]);
    const d = mk();
    addPart(d, G_WEDGE, LMAT.dark, 0, 7.6, 0, 14.6, 3.0, 11.6, 0, Math.PI / 2, 0).scale.set(11.6, 3.0, 14.6);
    addPart(d, G_BOX, LMAT.dark, 0, 7.2, 0, 14.8, 0.5, 11.8);
    addPart(d, G_BOX, LMAT.concreteD, 4.2, 9.6, -2.0, 1.8, 4.2, 1.8);
    addPart(d, G_BOX, LMAT.glassDark, 0, 2.2, 5.6, 3.0, 3.2, 0.4);
    addPart(d, G_BOX, LMAT.metalDark, 5.4, 4.4, 5.8, 2.6, 0.3, 1.8, 0.2);
    addPart(d, G_CYL6, LMAT.dark, -5.4, 9.0, 3.6, 0.35, 5.0, 0.35);
    addPart(d, G_BOX, LMAT.metalDark, -4.6, 4.0, 5.6, 1.6, 1.0, 1.2);
    out.house = { wallGeo, detGeo: toGeo([...d.children]), h: 9 };
  }
  // --- ruined building (broken walls + rubble + beams) ---
  {
    const g = mk();
    addPart(g, G_BOX, LMAT.concreteD, 0, 1.0, 0, 15, 2.0, 13);
    addPart(g, G_BOX, LMAT.white, -6.0, 4.5, -4.0, 2.4, 9, 8);
    addPart(g, G_BOX, LMAT.white, 5.0, 3.0, -5.2, 4.0, 6, 2.0);
    addPart(g, G_BOX, LMAT.white, 2.0, 2.2, 5.2, 8.0, 4.4, 1.8);
    const wallGeo = toGeo([...g.children]);
    const d = mk();
    addPart(d, G_DODE, LMAT.concreteD, 1.5, 1.6, 0.5, 9, 4.2, 8);
    addPart(d, G_DODE, LMAT.concrete, -3.0, 1.2, 3.0, 5, 2.8, 5);
    addPart(d, G_DODE, LMAT.concreteD, 4.5, 1.0, -2.0, 4, 2.2, 4);
    addPart(d, G_BOX, LMAT.metalDark, -2.5, 3.6, -2.0, 9, 0.4, 0.5, 0, 0.5, 0.6);
    addPart(d, G_BOX, LMAT.metalDark, 2.0, 4.2, 2.4, 0.4, 0.4, 8.0, 0.5, 0.4, 0);
    addPart(d, G_BOX, LMAT.dark, -5.8, 8.4, 3.0, 2.2, 1.2, 1.8);
    out.ruin = { wallGeo, detGeo: toGeo([...d.children]), h: 9 };
  }
  return out;
}

function buildDerrick() {
  // Oil seep: glossy black tar pool with sheen + pump jack + small storage tank
  const HALF = Math.PI / 2;
  const g = new THREE.Group();
  const m = { dark: LMAT.metalDark, body: LMAT.metal, mid: LMAT.metal, light: LMAT.white, accent: LMAT.red, gold: LMAT.gold, black: LMAT.black };
  // tar pool: layered dark ellipses with a wet sheen highlight
  const tarMat = new THREE.MeshPhongMaterial({ color: 0x0b0b0c, shininess: 120, specular: 0x6a7a8a });
  const tarMat2 = new THREE.MeshLambertMaterial({ color: 0x16130f });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 20), tarMat);
  pool.rotation.x = -HALF; pool.scale.set(30, 22, 1); pool.position.y = 0.22;
  g.add(pool);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.4;
    const lobe = new THREE.Mesh(new THREE.CircleGeometry(1, 14), i % 2 ? tarMat : tarMat2);
    lobe.rotation.x = -HALF; lobe.scale.set(8 + i * 2, 6 + (i % 3) * 2, 1);
    lobe.position.set(Math.cos(a) * 22, 0.2, Math.sin(a) * 15);
    g.add(lobe);
  }
  // wet sheen streaks
  const sheen = new THREE.Mesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: 0x5a6a78, transparent: true, opacity: 0.25 }));
  sheen.rotation.x = -HALF; sheen.scale.set(12, 4, 1); sheen.position.set(-6, 0.27, 2); sheen.rotation.z = 0.5;
  g.add(sheen);
  const sheen2 = sheen.clone(); sheen2.scale.set(7, 2.4, 1); sheen2.position.set(9, 0.27, -5); g.add(sheen2);
  // gravel pad + berm
  addPart(g, G_BOX, LMAT.concreteD, 0, 0.12, 0, 9, 0.3, 8);
  // pump jack: base skid, A-frame samson post, walking beam, horsehead, counterweight, motor
  addPart(g, G_BOX, LMAT.metalDark, 0, 0.8, 0, 10, 1.0, 14);
  addPart(g, G_BOX, LMAT.metalDark, -4.6, 2.6, -3, 0.7, 4.0, 10);
  addPart(g, G_BOX, LMAT.metalDark, 4.6, 2.6, -3, 0.7, 4.0, 10);
  // A-frame post (two legs + cross)
  addPart(g, G_BOX, m.dark, -1.6, 5.6, -4.6, 0.8, 9.5, 0.8, 0.18, 0, 0.12);
  addPart(g, G_BOX, m.dark, 1.6, 5.6, -4.6, 0.8, 9.5, 0.8, 0.18, 0, -0.12);
  addPart(g, G_BOX, m.dark, 0, 5.2, -4.2, 4.2, 0.6, 0.7);
  // walking beam (pivots at top of the A-frame, front down over the wellhead)
  addPart(g, G_BOX, m.accent, 0, 10.6, -1.6, 1.3, 1.0, 13.5, 0.16);
  addPart(g, G_BOX, m.body, 0, 10.3, 4.6, 3.6, 3.4, 0.8, 0.16);           // horsehead
  addPart(g, G_BOX, LMAT.metalDark, 0, 10.4, 5.0, 0.5, 7.0, 0.5);          // bridle
  addPart(g, G_BOX, LMAT.metalDark, 0, 6.4, 5.4, 0.9, 0.9, 0.9);           // polished rod
  addPart(g, G_CYL14, LMAT.metalDark, 0, 1.3, 5.8, 4.0, 1.6, 4.0);         // wellhead
  addPart(g, G_CYL6, LMAT.metal, 0, 2.6, 5.8, 2.2, 1.0, 2.2);
  // counterweight at the back of the beam
  addPart(g, G_CYL14, LMAT.metalDark, 0, 9.4, -7.6, 5.2, 1.6, 5.2, 0, 0, HALF);
  addPart(g, G_BOX, m.dark, 0, 10.2, -7.6, 4.4, 0.6, 4.4);
  // motor + belt guard + exhaust
  addPart(g, G_BOX, m.mid, -3.4, 2.6, -6.0, 3.0, 2.6, 3.6);
  addPart(g, G_BOX, LMAT.metalDark, -2.0, 2.6, -5.4, 2.6, 2.0, 1.4);
  addPart(g, G_CYL6, LMAT.metalDark, -4.4, 4.6, -6.8, 0.5, 3.4, 0.5);
  // storage tank + pipe + flare + sign
  addPart(g, G_CYL14, LMAT.white, 14, 3.0, -4, 8.0, 6.0, 8.0);
  addPart(g, G_CONE14, m.light, 14, 6.8, -4, 8.4, 1.6, 8.4);
  addPart(g, G_CYL, LMAT.metal, 6, 1.4, -2, 1.2, 16, 1.2, 0, 0, HALF);
  addPart(g, G_CYL, LMAT.metal, 14, 4.6, -12, 1.0, 14, 1.0, HALF);
  addPart(g, G_BOX, LMAT.gold, -7.5, 2.4, 2, 3.2, 2.4, 0.4);
  addPart(g, G_CYL6, LMAT.dark, 8, 5.6, 4, 0.35, 6, 0.35);
  addPart(g, G_SPH, LMAT.lightR, 8, 8.8, 4, 0.7, 0.7, 0.7);
  return g;
}

// =====================================================================
// Camera
// =====================================================================
const CAM_EL_MIN = 0.5, CAM_EL_MAX = 1.36, CAM_YAW_MAX = 1.15, CAM_DIST_MIN = 170, CAM_DIST_MAX = 1500;
function clampCam(c) {
  c.ttx = clamp(c.ttx, 0, WORLD_W); c.ttz = clamp(c.ttz, 0, WORLD_H);
  c.tdist = clamp(c.tdist, CAM_DIST_MIN, CAM_DIST_MAX);
  c.tel = clamp(c.tel, CAM_EL_MIN, CAM_EL_MAX);
  c.tyaw = clamp(c.tyaw, -CAM_YAW_MAX, CAM_YAW_MAX);
}
function updateCamera(dt, instant) {
  const c = R3.cam;
  clampCam(c);
  const k = instant ? 1 : Math.min(1, dt * 10);
  c.tx += (c.ttx - c.tx) * k; c.tz += (c.ttz - c.tz) * k;
  c.dist += (c.tdist - c.dist) * k; c.yaw += (c.tyaw - c.yaw) * k; c.el += (c.tel - c.el) * k;
  c.yaw = clamp(c.yaw, -CAM_YAW_MAX, CAM_YAW_MAX); c.el = clamp(c.el, CAM_EL_MIN, CAM_EL_MAX);
  const ce = Math.cos(c.el) * c.dist, se = Math.sin(c.el) * c.dist;
  let sx = 0, sz = 0, sy = 0;
  if (S.shake > 0) { sx = (Math.random() - 0.5) * S.shake * 12; sy = (Math.random() - 0.5) * S.shake * 8; sz = (Math.random() - 0.5) * S.shake * 12; }
  R3.camera.position.set(c.tx + Math.sin(c.yaw) * ce + sx, se + sy, c.tz + Math.cos(c.yaw) * ce + sz);
  R3.camera.lookAt(c.tx + sx * 0.3, 0, c.tz + sz * 0.3);
  // shadow camera follows target
  if (R3.sun && R3.sun.castShadow) {
    R3.sun.position.set(c.tx - 280, 420, c.tz + 240);
    R3.sun.target.position.set(c.tx, 0, c.tz);
    R3.sun.target.updateMatrixWorld();
  }
}
function camPanByScreen(dx, dy) {
  const c = R3.cam;
  const k = (c.dist * 1.5) / window.innerHeight;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  c.ttx += rx * (-dx) * k + fx * dy * k;
  c.ttz += rz * (-dx) * k + fz * dy * k;
  clampCam(c);
}
function camZoomAt(sx, sy, factor) {
  const c = R3.cam;
  const before = screenToGround(sx, sy, true);
  c.tdist = clamp(c.tdist * factor, CAM_DIST_MIN, CAM_DIST_MAX);
  const after = screenToGround(sx, sy, true);
  if (before && after) {
    c.ttx += (before.x - after.x) * 0.85; c.ttz += (before.z - after.z) * 0.85;
    clampCam(c);
  }
}
function camRotateBy(deltaYaw) {
  const c = R3.cam;
  c.tyaw = clamp(c.tyaw + deltaYaw, -CAM_YAW_MAX, CAM_YAW_MAX);
}
function camTiltBy(delta) {
  const c = R3.cam;
  c.tel = clamp(c.tel + delta, CAM_EL_MIN, CAM_EL_MAX);
}

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hit = new THREE.Vector3();
function screenToGround(sx, sy, instant) {
  if (!R3.ok) return null;
  const rect = R3.canvas.getBoundingClientRect();
  _ndc.x = ((sx - rect.left) / rect.width) * 2 - 1;
  _ndc.y = -((sy - rect.top) / rect.height) * 2 + 1;
  if (instant) updateCamera(1, true);
  _ray.setFromCamera(_ndc, R3.camera);
  _plane.constant = -LAND_Y;
  const p = _ray.ray.intersectPlane(_plane, _hit);
  if (!p) return null;
  return { x: clamp(p.x, 0, WORLD_W), z: clamp(p.z, 0, WORLD_H) };
}
const _v3 = new THREE.Vector3();
function worldToScreen(x, y, z) {
  _v3.set(x, y, z);
  _v3.project(R3.camera);
  const rect = R3.canvas.getBoundingClientRect();
  return { x: (_v3.x * 0.5 + 0.5) * rect.width + rect.left, y: (-_v3.y * 0.5 + 0.5) * rect.height + rect.top, behind: _v3.z > 1 };
}

// =====================================================================
// Particles, flashes, decals, temporary visuals
// =====================================================================
function spawnParticles(x, y, z, n, speed, color, life, up, kind) {
  const caps = qualityCaps(R3.quality);
  const arr = kind === 'smoke' ? R3.smokeParts : (kind === 'spark' ? R3.sparkParts : R3.particles);
  const cap = Math.round((kind === 'smoke' ? 300 : (kind === 'spark' ? 160 : 420)) * caps.maxP / 480);
  for (let i = 0; i < n; i++) {
    if (arr.length >= cap) arr.shift();
    const a = Math.random() * TAU, e = Math.random() * Math.PI * 0.5;
    const sp = speed * (0.3 + Math.random() * 0.7);
    arr.push({
      x, y, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.abs(Math.sin(e)) * sp * (up || 1) + (kind === 'smoke' ? 2.2 : 0), vz: Math.sin(a) * Math.cos(e) * sp,
      life: life * (0.6 + Math.random() * 0.6), max: life, r: color[0], g: color[1], b: color[2], grav: kind === 'smoke' ? 0.6 : (kind === 'spark' ? 14 : 9),
    });
  }
}
function spawnDecal(x, z, size) {
  if (!R3.ok || !S.M) return;
  const d = R3.decals[R3.decalIdx % R3.decals.length]; R3.decalIdx++;
  d.active = true; d.t = 0; d.life = 28;
  d.mesh.visible = true;
  d.mesh.position.set(x, Math.max(S.M.heightAt(x, z), WATER_Y) + 0.22, z);
  d.mesh.rotation.z = Math.random() * TAU;
  d.mesh.scale.set(size, size, 1);
  d.mesh.material.opacity = 0.9;
}
function addFlash(x, y, z, r, color) {
  if (!R3.ok) return;
  const mat = new THREE.MeshBasicMaterial({ color: color || 0xffb04a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.Mesh(G_SPH, mat);
  mesh.position.set(x, y, z); mesh.scale.set(r, r, r);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 0.3, r });
  if (R3.flashes.length > 16) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}
function addSprite(x, y, z, r, color, dur) {
  if (!R3.ok) return;
  const mat = new THREE.SpriteMaterial({ map: R3.flashTex, color: color || 0xffc56b, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.position.set(x, y, z); sp.scale.set(r, r, r);
  R3.fxGroup.add(sp);
  R3.flashes.push({ mesh: sp, t: 0, dur: dur || 0.14, r, sprite: true });
  if (R3.flashes.length > 16) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}
function addTempJet(x, z, color, bomber) {
  const proto = getProto(bomber ? 'bomber' : 'fighter', color || '#ffffff', 'us');
  const grp = proto.group.clone();
  const ang = Math.random() * TAU;
  const sx = x - Math.cos(ang) * 800, sz = z - Math.sin(ang) * 800;
  grp.position.set(sx, 66, sz);
  grp.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
  grp.scale.setScalar(1.6);
  R3.fxGroup.add(grp);
  R3.temps.push({ mesh: grp, t: 0, dur: 2.6, sx, sz, ex: x + Math.cos(ang) * 420, ez: z + Math.sin(ang) * 420, kind: 'jet', trailT: 0 });
}
function addTempMissile(x, z, ttl) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc56b });
  const grp = new THREE.Group();
  addPart(grp, G_CYL, mat, 0, 0, 0, 2.4, 12, 2.4, Math.PI / 2);
  addPart(grp, G_CONE, LMAT.red, 0, 0, 7, 2.4, 4, 2.4, Math.PI / 2);
  addPart(grp, G_CYL, LMAT.flame, 0, 0, -8, 1.8, 6, 1.8, Math.PI / 2);
  grp.position.set(x, 150, z);
  R3.fxGroup.add(grp);
  R3.temps.push({ mesh: grp, t: 0, dur: ttl || 0.5, kind: 'missile', x, z, trailT: 0 });
}
function addPulseRing(x, z, r, color, y) {
  if (!R3.ok) return;
  const mat = new THREE.MeshBasicMaterial({ color: color || 0xffc56b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(G_RING, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, (y !== undefined ? y : S.M ? S.M.heightAt(x, z) : 1) + 0.6, z);
  mesh.scale.setScalar(2);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 0.9, r, ring: true, color });
  if (R3.flashes.length > 16) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}
function addDomeFx(x, z, r) {
  if (!R3.ok) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0x7fd7ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 8), mat);
  mesh.position.set(x, (S.M ? S.M.heightAt(x, z) : 1) + 2, z);
  mesh.scale.set(r * 2, r * 1.2, r * 2);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 1.4, r: r * 2, dome: true });
  if (R3.flashes.length > 16) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}

function consumeFx() {
  if (!R3.ok) { S.fx.length = 0; return; }
  for (const e of S.fx) {
    switch (e.type) {
      case 'explode': {
        const s = e.s || 1;
        addFlash(e.x, e.y, e.z, 5 * s, 0xffb04a);
        addSprite(e.x, e.y + 1, e.z, 16 * s, 0xffd08a, 0.16);
        spawnParticles(e.x, e.y, e.z, Math.round(12 * s), 15 * s, [1.0, 0.55, 0.18], 0.6, 1.2);
        spawnParticles(e.x, e.y, e.z, Math.round(6 * s), 9 * s, [1.0, 0.9, 0.5], 0.4, 1.0);
        spawnParticles(e.x, e.y + 0.4, e.z, Math.round(10 * s), 6 * s, [1.0, 0.7, 0.25], 0.7, 1.0, 'spark');
        spawnParticles(e.x, e.y + 1, e.z, Math.round(8 * s), 4 * s, [0.25, 0.24, 0.24], 2.0, 1.6, 'smoke');
        if (s >= 0.8) spawnDecal(e.x, e.z, 26 * s);
        break;
      }
      case 'muzzle': {
        const wc = e.kind || 'bullet';
        const big = wc === 'ap' || wc === 'naval' || wc === 'mlrs' || wc === 'sam';
        const sz = wc === 'bullet' ? 2.2 : (wc === 'mg' ? 2.8 : (wc === 'autocannon' ? 3.4 : (wc === 'rocket' ? 4.2 : (big ? 7.0 : 5.0))));
        addSprite(e.x, e.y, e.z, sz, wc === 'mg' ? 0xffb347 : 0xffd27a, wc === 'mg' ? 0.05 : 0.08);
        if (big) { addFlash(e.x, e.y, e.z, 1.6, 0xffb04a); spawnParticles(e.x, e.y, e.z, 4, 8, [1.0, 0.8, 0.4], 0.2, 0.7); }
        else spawnParticles(e.x, e.y, e.z, wc === 'bullet' ? 1 : 2, 6, [1.0, 0.8, 0.35], 0.14, 0.6);
        if (wc === 'ap' || wc === 'naval' || wc === 'autocannon') spawnParticles(e.x, e.y, e.z, 2, 2.5, [0.6, 0.6, 0.6], 0.5, 0.6, 'smoke');
        if (wc === 'mlrs' || wc === 'sam') spawnParticles(e.x, e.y, e.z, 5, 4, [0.8, 0.8, 0.8], 0.9, 0.4, 'smoke');
        break;
      }
      case 'beam': {
        // instant energy pulse: thin glowing line from muzzle to target
        const ax = e.x, ay = e.y, az = e.z, bx = e.tx, by = e.ty, bz = e.tz;
        const len = Math.hypot(bx - ax, by - ay, bz - az) || 1;
        const mat = new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const m = new THREE.Mesh(G_CYL6, mat);
        m.scale.set(0.5, len, 0.5);
        m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
        m.lookAt(bx, by, bz); m.rotateX(Math.PI / 2);
        R3.fxGroup.add(m);
        R3.flashes.push({ mesh: m, t: 0, dur: 0.22, r: 1, beam: true });
        if (R3.flashes.length > 16) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
        addSprite(bx, by, bz, 4.5, 0x9fe8ff, 0.14);
        spawnParticles(bx, by, bz, 5, 6, [0.6, 0.9, 1.0], 0.3, 0.8, 'spark');
        break;
      }
      case 'hit': {
        const wc = e.wc || '';
        if (wc === 'flak' || wc === 'sam' || wc === 'autocannon') {
          // flak / AA burst: dark puff + bright core
          addSprite(e.x, e.y, e.z, wc === 'sam' ? 10 : 6, 0xfff0c0, 0.14);
          spawnParticles(e.x, e.y, e.z, 6, 8, [0.35, 0.33, 0.32], 0.8, 0.6, 'smoke');
          spawnParticles(e.x, e.y, e.z, 5, 12, [1.0, 0.85, 0.5], 0.25, 0.8, 'spark');
        } else if (wc === 'mg' || wc === 'bullet') {
          spawnParticles(e.x, e.y, e.z, 2, 7, [1.0, 0.85, 0.5], 0.18, 0.7, 'spark');
          if (Math.random() < 0.3) spawnParticles(e.x, e.y, e.z, 1, 3, [0.55, 0.55, 0.55], 0.35, 0.6, 'smoke');
        } else if (wc === 'ap' || wc === 'naval') {
          addSprite(e.x, e.y, e.z, 7, 0xffd08a, 0.1);
          spawnParticles(e.x, e.y, e.z, 5, 10, [1.0, 0.7, 0.3], 0.28, 0.8, 'spark');
          spawnParticles(e.x, e.y, e.z, 3, 4, [0.4, 0.4, 0.4], 0.7, 0.6, 'smoke');
        } else {
          addSprite(e.x, e.y, e.z, 8, 0xffc56b, 0.12);
          spawnParticles(e.x, e.y, e.z, 6, 10, [1.0, 0.7, 0.3], 0.3, 0.8);
          spawnParticles(e.x, e.y, e.z, 4, 11, [1.0, 0.85, 0.5], 0.32, 0.8, 'spark');
          spawnParticles(e.x, e.y, e.z, 2, 3, [0.35, 0.34, 0.33], 0.8, 0.6, 'smoke');
        }
        break;
      }
      case 'smoke': {
        spawnParticles(e.x, e.y + 1, e.z, 10, 5, [0.3, 0.29, 0.28], 2.0, 1.6, 'smoke');
        break;
      }
      case 'trail': {
        spawnParticles(e.x, e.y, e.z, 1, 0.4, [0.82, 0.84, 0.88], e.big ? 2.2 : 1.5, 0.15, 'smoke');
        break;
      }
      case 'mine': {
        spawnParticles(e.x, e.y, e.z, 2, 3, [1.0, 0.82, 0.3], 0.5, 1.0);
        break;
      }
      case 'built': {
        addPulseRing(e.x, e.z, 55, 0x9df2a8, e.y - 2);
        break;
      }
      case 'ping': addPulseRing(e.x, e.z, e.r || 100, 0xff7b4a, e.y - 1); break;
      case 'ring': addPulseRing(e.x, e.z, e.r || 100, 0xffc56b); break;
      case 'dome': addDomeFx(e.x, e.z, e.r || 120); break;
      case 'airstrike': addTempJet(e.x, e.z, e.color, false); addTempJet(e.x + 60, e.z - 40, e.color, false); break;
      case 'superWarn': {
        addPulseRing(e.x, e.z, e.r, 0xff5a3a);
        for (let k = 0; k < 3; k++) addTempMissile(e.x + rand(-e.r * 0.4, e.r * 0.4), e.z + rand(-e.r * 0.4, e.r * 0.4), 0.9 + k * 0.5);
        break;
      }
      case 'bigMissile': {
        const grp = new THREE.Group();
        const mat = new THREE.MeshLambertMaterial({ color: 0xe8e8e4 });
        addPart(grp, G_CYL14, mat, 0, 0, 0, 4.2, 26, 4.2);
        addPart(grp, G_CONE, LMAT.red, 0, 0, 16, 4.2, 8, 4.2);
        addPart(grp, G_CYL14, LMAT.dark, 0, 0, -8, 4.6, 4, 4.6);
        addPart(grp, G_CONE, PROJ_MATS.flame, 0, 0, -22, 5.0, 22, 5.0, Math.PI);
        addPart(grp, G_CONE, new THREE.MeshBasicMaterial({ color: 0xfff0b0 }), 0, 0, -16, 2.6, 12, 2.6, Math.PI);
        grp.position.set(e.x, 330, e.z);
        R3.fxGroup.add(grp);
        R3.temps.push({ kind: 'bigmissile', mesh: grp, t: 0, dur: e.dur || 3.0, x: e.x, z: e.z, y0: 330, trailT: 0, heavy: !!e.heavy });
        sfx('missile');
        break;
      }
      case 'skyBeam': {
        const gy = Math.max(terrainY(e.x, e.z), WATER_Y);
        const mat = new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
        const beam = new THREE.Mesh(G_CYL14, mat);
        beam.scale.set(7, 420, 7); beam.position.set(e.x, gy + 210, e.z);
        R3.fxGroup.add(beam);
        R3.flashes.push({ mesh: beam, t: 0, dur: 0.45, r: 1, beam: true });
        addPulseRing(e.x, e.z, e.r || 90, 0x8fe8ff, gy + 0.5);
        addFlash(e.x, gy + 3, e.z, 10, 0x9fe8ff);
        sfx('laser');
        break;
      }
      case 'superBlast': {
        const gy = Math.max(terrainY(e.x, e.z), WATER_Y);
        const r = e.r || 160;
        addPulseRing(e.x, e.z, r * 0.9, 0xffb454, gy + 0.6);
        addPulseRing(e.x, e.z, r * 1.25, 0xff6a3a, gy + 0.7);
        addFlash(e.x, gy + 8, e.z, r * 0.16, 0xffd08a);
        addSprite(e.x, gy + 10, e.z, r * 0.5, 0xfff0c0, 0.35);
        const caps = qualityCaps(R3.quality);
        const n = Math.round(26 * caps.maxP / 480);
        spawnParticles(e.x, gy + 3, e.z, n, r * 0.28, [1.0, 0.55, 0.18], 1.0, 1.4);
        spawnParticles(e.x, gy + 3, e.z, Math.round(n * 0.5), r * 0.2, [1.0, 0.9, 0.6], 0.7, 1.2);
        spawnParticles(e.x, gy + 3, e.z, Math.round(n * 0.6), 6, [1.0, 0.7, 0.25], 0.9, 1.0, 'spark');
        // mushroom column
        for (let k = 0; k < Math.round(n * 0.7); k++) {
          const a = Math.random() * TAU, d = Math.random() * r * 0.35;
          R3.smokeParts.push({ x: e.x + Math.cos(a) * d, y: gy + 4 + Math.random() * 10, z: e.z + Math.sin(a) * d, vx: Math.cos(a) * 2.5, vy: 8 + Math.random() * 12, vz: Math.sin(a) * 2.5, life: 3.5 + Math.random() * 2.5, max: 5.5, r: 0.3, g: 0.28, b: 0.26, grav: -1.2 });
        }
        if (R3.smokeParts.length > 420) R3.smokeParts.splice(0, R3.smokeParts.length - 420);
        if (!e.noDecal) spawnDecal(e.x, e.z, r * 1.15);
        if (e.nuke) {
          addDomeFx(e.x, e.z, r * 0.8);
          scheduleSecondary(e.x, e.z, 3, 0.25);
        }
        S.shake = Math.max(S.shake, e.small ? 0.5 : 1.1);
        sfx(e.small ? 'bigexplode' : 'bigexplode');
        break;
      }
      case 'wake': {
        spawnParticles(e.x, e.y, e.z, 3, 2.2, [0.82, 0.9, 0.95], 0.9, 0.6, 'smoke');
        spawnParticles(e.x, e.y, e.z, 1, 3.0, [0.95, 0.98, 1.0], 0.5, 0.8);
        break;
      }
      case 'flame': {
        spawnParticles(e.x, e.y, e.z, 2, 4 * (e.s || 1), [1.0, 0.55, 0.16], 0.5, 1.6);
        spawnParticles(e.x, e.y + 0.5, e.z, 1, 3, [1.0, 0.85, 0.45], 0.35, 1.2);
        break;
      }
      case 'death': {
        const gy = Math.max(S.M ? S.M.heightAt(e.x, e.z) : 1, WATER_Y);
        if (e.kind === 'b') {
          spawnDebris(e, 12); spawnDecal(e.x, e.z, 90);
          for (let i = 0; i < 6; i++) spawnParticles(e.x + rand(-18, 18), gy + rand(1, 5), e.z + rand(-18, 18), 6, 7, [0.36, 0.34, 0.31], 3.0, 1.2, 'smoke');
          spawnWreck(e);
        } else if (e.air) {
          spawnCrash(e);
        } else if (e.arch === 'inf1' || e.arch === 'inf2' || e.arch === 'inf3') {
          spawnParticles(e.x, gy + 0.8, e.z, 5, 2.4, [0.42, 0.34, 0.26], 0.7, 0.8, 'smoke');
          spawnParticles(e.x, gy + 0.6, e.z, 4, 3.5, [0.45, 0.06, 0.04], 0.5, 0.9);
          if (Math.random() < 0.6) spawnDecal(e.x, e.z, 9);
        } else {
          spawnDebris(e, 7);
          if (e.arch === 'boat') {
            spawnParticles(e.x, gy + 0.5, e.z, 10, 5, [0.75, 0.82, 0.86], 1.0, 1.2, 'smoke');
            spawnParticles(e.x, gy + 0.5, e.z, 6, 6, [1.0, 0.6, 0.2], 0.5, 1.2);
          } else {
            spawnWreck(e);
            spawnDecal(e.x, e.z, 30);
          }
        }
        break;
      }
      case 'missileStrike': addTempMissile(e.x, e.z, 0.42); addPulseRing(e.x, e.z, 60, 0xff5a3a); break;
    }
  }
  S.fx.length = 0;
}
