/* =====================================================================
   بخش ۶الف: مدل‌های سه‌بعدی کم‌پلی ولی پرجزئیات (ادغام هندسه، سایه، رنگ قدرت)
   ===================================================================== */
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const G_CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const G_CYL14 = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const G_CONE = new THREE.ConeGeometry(0.5, 1, 10);
const G_CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
const G_CONE14 = new THREE.ConeGeometry(0.5, 1, 14);
const G_SPH = new THREE.SphereGeometry(0.5, 10, 8);
const G_OCT = new THREE.OctahedronGeometry(0.5, 0);
const G_DODE = new THREE.DodecahedronGeometry(0.5, 0);
const G_PLANE = new THREE.PlaneGeometry(1, 1);
const G_RING = new THREE.RingGeometry(0.86, 1, 30);
const G_TORUS = new THREE.TorusGeometry(0.5, 0.12, 6, 14);
const G_COOL = new THREE.CylinderGeometry(0.34, 0.5, 1, 16, 1, true);
const G_DISH = new THREE.CylinderGeometry(0.5, 0.18, 1, 14, 1, false);

// triangular prism / wedge: base 1x1 in XZ, front (+Z) slopes down
function makeWedgeGeo() {
  const v = [
    // bottom
    -0.5, -0.5, -0.5,  0.5, -0.5, -0.5,  0.5, -0.5, 0.5,
    -0.5, -0.5, -0.5,  0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
    // back
    -0.5, -0.5, -0.5, -0.5, 0.5, -0.5,  0.5, 0.5, -0.5,
    -0.5, -0.5, -0.5,  0.5, 0.5, -0.5,  0.5, -0.5, -0.5,
    // slope (top)
    -0.5, 0.5, -0.5, -0.5, -0.2, 0.5,  0.5, -0.2, 0.5,
    -0.5, 0.5, -0.5,  0.5, -0.2, 0.5,  0.5, 0.5, -0.5,
    // left
    -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.2, 0.5,
    -0.5, -0.5, -0.5, -0.5, -0.2, 0.5, -0.5, 0.5, -0.5,
    // right
    0.5, -0.5, -0.5,  0.5, -0.2, 0.5,  0.5, -0.5, 0.5,
    0.5, -0.5, -0.5,  0.5, 0.5, -0.5,  0.5, -0.2, 0.5,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
const G_WEDGE = makeWedgeGeo();

const LMAT = {
  metal: new THREE.MeshLambertMaterial({ color: 0x6a717c }),
  metalDark: new THREE.MeshLambertMaterial({ color: 0x3a4048 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x24282f }),
  black: new THREE.MeshLambertMaterial({ color: 0x14171c }),
  tire: new THREE.MeshLambertMaterial({ color: 0x15171b }),
  rubber: new THREE.MeshLambertMaterial({ color: 0x1d2026 }),
  glass: new THREE.MeshLambertMaterial({ color: 0xa8dcff }),
  glassDark: new THREE.MeshLambertMaterial({ color: 0x2a3b4c }),
  skin: new THREE.MeshLambertMaterial({ color: 0xd6a172 }),
  gold: new THREE.MeshLambertMaterial({ color: 0xffd257 }),
  white: new THREE.MeshLambertMaterial({ color: 0xeeeeee }),
  red: new THREE.MeshLambertMaterial({ color: 0xd8402f }),
  orange: new THREE.MeshLambertMaterial({ color: 0xff9a3a }),
  concrete: new THREE.MeshLambertMaterial({ color: 0x8d8f92 }),
  concreteD: new THREE.MeshLambertMaterial({ color: 0x6c6e72 }),
  asphalt: new THREE.MeshLambertMaterial({ color: 0x30343a }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffa23a }),
  flameB: new THREE.MeshBasicMaterial({ color: 0xffe08a }),
  light: new THREE.MeshBasicMaterial({ color: 0xfff2c0 }),
  lightR: new THREE.MeshBasicMaterial({ color: 0xff4a3a }),
  lightG: new THREE.MeshBasicMaterial({ color: 0x7dffa0 }),
  flagR: new THREE.MeshLambertMaterial({ color: 0xd8402f }),
};

// Shared procedural detail texture (panel lines, rivets, scratches) multiplied by vertex colours
let _detailTex = null;
function getDetailTex() {
  if (_detailTex) return _detailTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ececec'; ctx.fillRect(0, 0, 128, 128);
  // subtle mottling
  for (let i = 0; i < 900; i++) {
    const x = hash2(i, 1, 3) * 128, y = hash2(i, 2, 5) * 128, r = 1 + hash2(i, 3, 7) * 3;
    const v = hash2(i, 4, 9) > 0.5 ? 255 : 120;
    ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.06)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // panel lines
  ctx.strokeStyle = 'rgba(40,42,46,.45)'; ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(0, k * 64 + 0.5); ctx.lineTo(128, k * 64 + 0.5); ctx.stroke(); }
  for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(k * 64 + 0.5, 0); ctx.lineTo(k * 64 + 0.5, 128); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(0, k * 64 + 1.5); ctx.lineTo(128, k * 64 + 1.5); ctx.stroke(); }
  // rivets
  ctx.fillStyle = 'rgba(50,52,56,.5)';
  for (let y = 6; y < 128; y += 16) for (let x = 6; x < 128; x += 16) { if ((x + y) % 32 === 0 || true) { ctx.beginPath(); ctx.arc(x, y, 0.9, 0, TAU); ctx.fill(); } }
  // scratches
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 16; i++) {
    const x = hash2(i, 7, 11) * 128, y = hash2(i, 8, 13) * 128, a = hash2(i, 9, 17) * 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); ctx.stroke();
  }
  _detailTex = new THREE.CanvasTexture(c);
  _detailTex.wrapS = _detailTex.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in _detailTex) _detailTex.colorSpace = THREE.SRGBColorSpace;
  return _detailTex;
}
const MERGE_LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
const MERGE_BASIC = new THREE.MeshBasicMaterial({ vertexColors: true });
function mergeParts(meshes, basic) {
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let total = 0;
  for (const m of meshes) {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    total += g.attributes.position.count;
  }
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3), U = new Float32Array(total * 2);
  let o = 0, uo = 0;
  for (const m of meshes) {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const p = g.attributes.position, n = g.attributes.normal;
    nm.getNormalMatrix(m.matrix);
    const c = m.material.color;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrix);
      P[o] = v.x; P[o + 1] = v.y; P[o + 2] = v.z;
      // box-ish triplanar UV from local-space position (texel density ~ 1 tile / 14 units)
      U[uo] = (v.x + v.z * 0.62) * 0.07; U[uo + 1] = (v.y + v.z * 0.25) * 0.07;
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      N[o] = v.x; N[o + 1] = v.y; N[o + 2] = v.z;
      C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b;
      o += 3; uo += 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (!basic && !MERGE_LAMBERT.map) { MERGE_LAMBERT.map = getDetailTex(); MERGE_LAMBERT.needsUpdate = true; }
  const mesh = new THREE.Mesh(geo, basic ? MERGE_BASIC : MERGE_LAMBERT);
  mesh.castShadow = !basic;
  mesh.receiveShadow = false;
  return mesh;
}
function finalizeProto(g) {
  const merged = new THREE.Group();
  const animGroups = [], animMeshes = [], staticL = [], staticB = [];
  for (const c of g.children.slice()) {
    if (c.isGroup) animGroups.push(c);
    else if (c.name) animMeshes.push(c);
    else if (c.material && c.material.isMeshBasicMaterial) staticB.push(c);
    else staticL.push(c);
  }
  if (staticL.length) merged.add(mergeParts(staticL, false));
  if (staticB.length) merged.add(mergeParts(staticB, true));
  for (const ag of animGroups) {
    const sub = ag.children.slice();
    const sm = new THREE.Group(); sm.name = ag.name; sm.position.copy(ag.position); sm.rotation.copy(ag.rotation);
    const l = sub.filter(m => !(m.material && m.material.isMeshBasicMaterial)), b = sub.filter(m => m.material && m.material.isMeshBasicMaterial);
    if (l.length) sm.add(mergeParts(l, false));
    if (b.length) sm.add(mergeParts(b, true));
    merged.add(sm);
  }
  for (const am of animMeshes) {
    if (am.material && !am.material.isMeshBasicMaterial) { am.castShadow = true; }
    merged.add(am);
  }
  return merged;
}

// Realistic faction palettes: [body, dark, light, secondary/camo patch] — faction color is used only for accents/trim.
const FAC_PALETTE = {
  ir: ['#5c6a41', '#3b4530', '#7e8a58', '#9a8a5c'],   // olive drab + sand
  us: ['#6b7168', '#464b46', '#8e948a', '#59605a'],   // grey-olive
  il: ['#b39c72', '#7f6c4b', '#cfbc94', '#8e7a58'],   // desert tan
  cn: ['#3f5a3e', '#2a3d2b', '#5d7a54', '#4c4a36'],   // dark green digital + tan
  ru: ['#4f5a3e', '#2c3126', '#6f7b58', '#23261f'],   // green / black
};
function mixHex(a, b, t) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const r = Math.round(((na >> 16) & 255) * (1 - t) + ((nb >> 16) & 255) * t);
  const g = Math.round(((na >> 8) & 255) * (1 - t) + ((nb >> 8) & 255) * t);
  const bl = Math.round((na & 255) * (1 - t) + (nb & 255) * t);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
}
const MAT_CACHE = {};
function matsFor(color, fac) {
  const key = color + '|' + (fac || 'ir');
  let m = MAT_CACHE[key];
  if (!m) {
    const pal = FAC_PALETTE[fac] || FAC_PALETTE.ir;
    const tint = (hex, t) => mixHex(hex, color, t);
    m = {
      body: new THREE.MeshLambertMaterial({ color: new THREE.Color(tint(pal[0], 0.10)) }),
      dark: new THREE.MeshLambertMaterial({ color: new THREE.Color(tint(pal[1], 0.08)) }),
      light: new THREE.MeshLambertMaterial({ color: new THREE.Color(tint(pal[2], 0.10)) }),
      mid: new THREE.MeshLambertMaterial({ color: new THREE.Color(tint(pal[3], 0.10)) }),
      accent: new THREE.MeshLambertMaterial({ color: new THREE.Color(color) }),
      accentD: new THREE.MeshLambertMaterial({ color: new THREE.Color(darken(color, 0.35)) }),
      camo: new THREE.MeshLambertMaterial({ color: new THREE.Color(tint(pal[3], 0.06)) }),
    };
    MAT_CACHE[key] = m;
  }
  return m;
}

// =====================================================================
// Prototype builders (forward = +Z)
// =====================================================================
const PROTOS = {};
function getProto(arch, color, faction) {
  const key = arch + '|' + color + '|' + (faction || '');
  if (!PROTOS[key]) PROTOS[key] = buildProto(arch, color, faction || 'ir');
  return PROTOS[key];
}

function buildProto(arch, color, fac) {
  const m = matsFor(color, fac);
  const g = new THREE.Group();
  const P = (geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, name) => addPart(g, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, name);
  const HALF = Math.PI / 2;
  let barH = 14;

  // helpers -----------------------------------------------------------
  function wheel(x, y, z, r, w) {
    P(G_CYL14, LMAT.tire, x, y, z, r * 2, w, r * 2, 0, 0, HALF);
    P(G_CYL6, LMAT.metalDark, x + (x > 0 ? 0.1 : -0.1), y, z, r * 0.95, w + 0.5, r * 0.95, 0, 0, HALF);
    P(G_CYL6, LMAT.metal, x + (x > 0 ? 0.35 : -0.35), y, z, r * 0.35, w + 0.7, r * 0.35, 0, 0, HALF);
  }
  function tracks(halfW, y, len, h, t) {
    for (const s of [-1, 1]) {
      P(G_BOX, LMAT.tire, s * halfW, y, 0, t, h, len);
      P(G_BOX, m.dark, s * halfW, y + h / 2, 0, t + 0.6, h * 0.18, len + 0.5);
      P(G_BOX, m.dark, s * halfW, y - h / 2, 0, t + 0.6, h * 0.18, len + 0.5);
      // road wheels
      const n = Math.max(5, Math.round(len / 3.6));
      for (let i = 0; i < n; i++) {
        const z = -len / 2 + (i + 0.5) * (len / n);
        P(G_CYL6, LMAT.metalDark, s * (halfW + 0.25), y - h * 0.12, z, h * 0.62, t * 0.5, h * 0.62, 0, 0, HALF);
        P(G_CYL6, LMAT.metal, s * (halfW + 0.5), y - h * 0.12, z, h * 0.24, t * 0.55, h * 0.24, 0, 0, HALF);
      }
      // sprockets
      P(G_CYL6, LMAT.metalDark, s * (halfW + 0.25), y + h * 0.22, len * 0.44, h * 0.55, t * 0.5, h * 0.55, 0, 0, HALF);
      P(G_CYL6, LMAT.metalDark, s * (halfW + 0.25), y + h * 0.22, -len * 0.44, h * 0.55, t * 0.5, h * 0.55, 0, 0, HALF);
      // mudguards / side skirts
      P(G_BOX, m.body, s * (halfW + 0.15), y + h * 0.52, 0, t * 0.45, 1.2, len * 0.94);
    }
  }
  function eraRow(x, y, z, n, sx, sz, alongX) {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2.4;
      P(G_BOX, m.mid, alongX ? x + o : x, y, alongX ? z : z + o, sx, 1.1, sz);
    }
  }

  switch (arch) {
    // ================= INFANTRY =================
    case 'inf1': case 'inf2': case 'inf3': {
      barH = 13;
      const helmetCol = fac === 'il' ? LMAT.dark : (fac === 'us' ? m.mid : m.dark);
      // legs & boots
      P(G_BOX, m.dark, -1.05, 2.1, 0, 1.35, 4.2, 1.65);
      P(G_BOX, m.dark, 1.05, 2.1, 0, 1.35, 4.2, 1.65);
      P(G_BOX, LMAT.black, -1.05, 0.4, 0.35, 1.55, 0.9, 2.2);
      P(G_BOX, LMAT.black, 1.05, 0.4, 0.35, 1.55, 0.9, 2.2);
      P(G_BOX, m.mid, -1.05, 3.0, 0.6, 1.5, 1.2, 1.4);   // knee pads
      P(G_BOX, m.mid, 1.05, 3.0, 0.6, 1.5, 1.2, 1.4);
      // torso + vest + belt
      P(G_BOX, m.body, 0, 5.8, 0, 3.5, 4.4, 2.1);
      P(G_BOX, m.dark, 0, 5.9, 1.15, 2.9, 3.0, 0.5);
      P(G_BOX, LMAT.dark, 0, 4.0, 0.1, 3.7, 0.6, 2.3);
      P(G_BOX, m.mid, 0, 6.6, 1.3, 2.2, 1.2, 0.35);     // chest pouches
      // shoulders / arms
      P(G_BOX, m.body, -2.1, 7.0, 0.2, 1.2, 2.0, 2.2);
      P(G_BOX, m.body, 2.1, 7.0, 0.2, 1.2, 2.0, 2.2);
      P(G_BOX, m.dark, -2.15, 5.6, 1.2, 1.0, 2.4, 1.2, -0.5);
      P(G_BOX, m.dark, 2.0, 5.8, 1.6, 1.0, 1.1, 2.2);
      P(G_BOX, m.accent, 2.1, 7.4, 0.2, 1.24, 0.5, 2.24);
      P(G_BOX, m.accent, -2.1, 7.4, 0.2, 1.24, 0.5, 2.24);
      // head + helmet
      P(G_SPH, LMAT.skin, 0, 8.7, 0.1, 2.2, 2.3, 2.3);
      P(G_SPH, helmetCol, 0, 9.25, 0.05, 2.9, 2.2, 2.95);
      P(G_BOX, helmetCol, 0, 8.75, 1.15, 2.6, 0.45, 0.9);  // brim
      P(G_BOX, LMAT.glassDark, 0, 8.85, 1.18, 1.9, 0.5, 0.25); // goggles
      if (arch === 'inf1') {
        // rifle held across chest
        P(G_BOX, LMAT.dark, 1.4, 6.0, 2.3, 0.6, 0.8, 5.4, 0.25, 0.35);
        P(G_CYL6, LMAT.metalDark, 1.9, 6.2, 5.2, 0.35, 2.4, 0.35, 0.25 + HALF, 0.35);
        P(G_BOX, LMAT.dark, 1.1, 5.4, 1.5, 0.55, 1.4, 0.9, 0.25, 0.35); // mag
        P(G_BOX, LMAT.glassDark, 1.6, 6.8, 2.6, 0.45, 0.5, 1.4, 0.25, 0.35); // scope
        P(G_BOX, m.dark, -1.3, 6.2, -1.4, 1.9, 3.0, 1.3);   // pack
        P(G_CYL6, LMAT.dark, -1.7, 10.0, -1.4, 0.25, 4.6, 0.25); // antenna
      } else if (arch === 'inf2') {
        // RPG launcher on shoulder
        P(G_CYL, LMAT.metalDark, 1.3, 7.6, 1.6, 1.25, 8.6, 1.25, HALF + 0.12);
        P(G_CONE, m.mid, 1.3, 7.55, 6.4, 2.0, 2.6, 2.0, HALF + 0.12);
        P(G_CONE, LMAT.dark, 1.3, 7.67, -2.9, 1.8, 1.8, 1.8, -HALF + 0.12);
        P(G_BOX, m.dark, 1.3, 7.1, 1.2, 0.8, 0.7, 0.8);
        P(G_CYL6, LMAT.dark, -1.4, 7.2, -1.3, 1.0, 3.4, 1.0, 0.4); // spare rockets
        P(G_CYL6, LMAT.dark, -0.4, 7.2, -1.4, 1.0, 3.4, 1.0, 0.4);
        P(G_BOX, m.dark, 0, 6.0, -1.4, 3.4, 3.2, 1.5);
        P(G_CONE, LMAT.red, -1.4, 8.9, -0.6, 0.9, 1.2, 0.9, 0.4);
      } else {
        // special forces: carbine + goggles + backpack radio
        P(G_BOX, LMAT.dark, 1.4, 6.1, 2.6, 0.55, 0.75, 5.8, 0.2, 0.3);
        P(G_CYL, LMAT.black, 2.0, 6.2, 5.9, 0.5, 2.6, 0.5, 0.2 + HALF, 0.3);  // suppressor
        P(G_BOX, LMAT.dark, 1.3, 5.6, 2.2, 0.5, 1.3, 0.8, 0.2, 0.3);
        P(G_BOX, LMAT.glassDark, 1.6, 6.9, 2.9, 0.45, 0.5, 1.3, 0.2, 0.3);
        P(G_BOX, m.light, 0, 6.2, -1.7, 2.6, 3.8, 1.4);
        P(G_CYL6, LMAT.dark, -1.2, 11.0, -1.8, 0.28, 5.8, 0.28);
        P(G_CYL6, LMAT.dark, 1.2, 10.6, -1.8, 0.24, 5.0, 0.24);
        P(G_BOX, m.mid, -2.3, 7.9, 0.1, 1.0, 0.9, 2.2);  // shoulder pads
        P(G_BOX, m.mid, 2.3, 7.9, 0.1, 1.0, 0.9, 2.2);
      }
      break;
    }

    // ================= TANK (faction variants) =================
    case 'tank': {
      barH = 18;
      const L = 21;
      tracks(6.9, 2.0, L, 4.0, 4.2);
      // lower & upper hull
      P(G_BOX, m.dark, 0, 4.0, 0, 9.4, 2.0, L - 1.5);
      P(G_BOX, m.body, 0, 5.6, -1.2, 10.0, 2.2, L - 3.4);
      P(G_WEDGE, m.body, 0, 4.9, 8.0, 10.0, 3.4, 5.2);
      P(G_BOX, m.light, 0, 6.9, 4.2, 7.4, 0.6, 3.0);             // glacis plate accent
      // engine deck & grilles
      P(G_BOX, m.dark, 0, 6.6, -7.6, 9.6, 1.4, 5.4);
      for (let i = 0; i < 4; i++) P(G_BOX, LMAT.metalDark, -3.0 + i * 2.0, 7.35, -7.6, 1.3, 0.35, 4.4);
      P(G_CYL6, LMAT.metalDark, -4.2, 6.4, -10.3, 1.0, 2.2, 1.0, 0.5);
      P(G_CYL6, LMAT.metalDark, 4.2, 6.4, -10.3, 1.0, 2.2, 1.0, 0.5);
      // headlights & tow hooks
      P(G_SPH, LMAT.light, -4.0, 5.2, 10.0, 0.9, 0.9, 0.9);
      P(G_SPH, LMAT.light, 4.0, 5.2, 10.0, 0.9, 0.9, 0.9);
      P(G_BOX, LMAT.metalDark, -2.6, 3.6, 10.5, 0.8, 0.8, 1.6);
      P(G_BOX, LMAT.metalDark, 2.6, 3.6, 10.5, 0.8, 0.8, 1.6);
      // side stowage / fuel drums
      P(G_CYL, m.dark, -6.0, 5.2, -4.0, 1.6, 5.6, 1.6, HALF);
      P(G_CYL, m.dark, 6.0, 5.2, -4.0, 1.6, 5.6, 1.6, HALF);
      P(G_BOX, m.dark, -6.0, 5.6, 3.5, 1.8, 1.6, 4.6);
      P(G_BOX, m.dark, 6.0, 5.6, 3.5, 1.8, 1.6, 4.6);
      // ERA / side armor by faction
      if (fac === 'us' || fac === 'ru' || fac === 'cn') {
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) P(G_BOX, m.mid, s * 6.2, 4.4, -8 + i * 3.6, 0.9, 2.6, 3.0);
        eraRow(0, 6.4, 6.6, 5, 1.7, 1.6, true);
        eraRow(0, 5.0, 9.4, 5, 1.7, 1.6, true);
      }
      // turret
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 7.2, fac === 'il' ? -1.2 : -0.6); g.add(tur);
      const T = (geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) => addPart(tur, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz);
      T(G_CYL, m.dark, 0, 0.5, 0, 9.0, 1.0, 9.0);                  // ring
      if (fac === 'ru') {
        T(G_SPH, m.body, 0, 1.6, -0.2, 10.2, 5.4, 9.6);            // dome turret
        T(G_BOX, m.mid, 0, 2.2, 2.4, 7.6, 2.2, 3.4);
      } else if (fac === 'il') {
        T(G_BOX, m.body, 0, 2.4, -0.4, 8.6, 3.2, 10.4);            // long angular turret
        T(G_WEDGE, m.body, 0, 2.2, 5.6, 8.4, 3.0, 2.8);
        T(G_BOX, m.dark, 0, 2.6, -5.6, 7.4, 2.8, 2.2);             // bustle
      } else if (fac === 'cn') {
        T(G_BOX, m.body, 0, 2.2, -0.6, 8.8, 2.8, 9.0);
        T(G_WEDGE, m.body, 0, 2.0, 4.6, 8.4, 3.0, 3.4);
        T(G_BOX, m.mid, -2.8, 2.6, 4.2, 1.8, 1.4, 2.6);
        T(G_BOX, m.mid, 2.8, 2.6, 4.2, 1.8, 1.4, 2.6);
        T(G_BOX, m.dark, 0, 2.4, -5.2, 7.8, 2.2, 2.4);
      } else if (fac === 'us') {
        T(G_BOX, m.body, 0, 2.3, -0.4, 9.0, 2.8, 8.4);
        T(G_WEDGE, m.body, 0, 2.1, 4.4, 8.8, 3.0, 2.8);
        T(G_BOX, m.dark, 0, 2.4, -6.0, 8.2, 2.4, 4.0);             // big bustle
        T(G_BOX, m.mid, -3.2, 2.6, 2.0, 2.0, 1.4, 3.4);
        T(G_BOX, m.mid, 3.2, 2.6, 2.0, 2.0, 1.4, 3.4);
        eraRow(0, 3.8, 1.0, 5, 1.6, 1.4, true);
        T(G_CYL6, LMAT.metalDark, -2.6, 4.4, -2.6, 0.5, 3.0, 0.5, 0, 0, 0.3);
        T(G_BOX, LMAT.metalDark, -2.6, 5.6, -2.2, 0.5, 0.5, 2.4);
      } else {
        // iran: rounded welded turret
        T(G_BOX, m.body, 0, 2.0, -0.4, 8.2, 2.6, 8.2);
        T(G_WEDGE, m.body, 0, 1.9, 4.2, 8.0, 2.8, 2.6);
        T(G_CYL, m.mid, 0, 2.8, -2.2, 6.4, 1.4, 5.4);
        T(G_BOX, m.dark, 0, 2.3, -5.0, 7.0, 2.0, 2.4);
      }
      // faction recognition stripes (fenders) + turret roof panel
      for (const sgn of [-1, 1]) {
        T(G_BOX, m.accent, sgn * 5.6, 6.35, -2.2, 1.6, 0.14, 4.2);
        T(G_BOX, m.accent, sgn * 5.6, 6.35, 3.6, 1.6, 0.14, 1.2);
      }
      T(G_BOX, m.accent, 0, 4.0, -3.4, 3.0, 0.16, 2.2);
      // mantlet + main gun
      T(G_BOX, m.dark, 0, 2.2, 5.0, 4.6, 2.4, 2.4);
      T(G_CYL, LMAT.metalDark, 0, 2.2, 11.2, 1.35, 13.0, 1.35, HALF);
      T(G_CYL, LMAT.metalDark, 0, 2.2, 15.6, 1.9, 2.2, 1.9, HALF);      // bore evacuator
      T(G_CYL, LMAT.metalDark, 0, 2.2, 17.9, 1.9, 2.6, 1.9, HALF);      // muzzle brake
      T(G_CYL, LMAT.black, 0, 2.2, 19.25, 1.1, 0.3, 1.1, HALF);
      // cupola, hatch, MG, smoke launchers, antennas
      T(G_CYL, m.light, fac === 'il' ? -2.0 : -2.2, 4.0, fac === 'il' ? 0.6 : -0.4, 2.6, 1.4, 2.6);
      T(G_CYL, m.dark, fac === 'il' ? -2.0 : -2.2, 4.8, fac === 'il' ? 0.6 : -0.4, 2.0, 0.4, 2.0);
      T(G_CYL6, LMAT.metalDark, fac === 'il' ? -2.0 : -2.2, 5.8, 0.6, 0.4, 3.4, 0.4);
      T(G_BOX, m.dark, fac === 'il' ? -2.0 : -2.2, 7.4, 0.8, 0.6, 0.6, 2.0);
      T(G_CYL, m.light, 2.4, 3.6, 0.4, 2.0, 1.0, 2.0);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        T(G_CYL6, LMAT.metalDark, s * 4.3, 2.6, 2.2 + i * 0.9, 0.8, 1.8, 0.8, 0, 0, s * 0.5);
      }
      T(G_CYL6, LMAT.dark, 3.6, 5.0, -3.6, 0.28, 6.4, 0.28);
      T(G_CYL6, LMAT.dark, -3.6, 5.0, -4.4, 0.24, 5.0, 0.24);
      T(G_BOX, m.dark, 3.4, 3.6, -2.2, 1.6, 1.4, 2.6);               // stowage
      if (fac === 'il') T(G_CYL6, LMAT.metalDark, 1.0, 3.9, -3.0, 0.9, 2.2, 0.9, -0.5); // mortar
      break;
    }

    // ================= APC (8 wheels) =================
    case 'apc': {
      barH = 15;
      for (const zz of [-6.6, -2.2, 2.2, 6.6]) { wheel(-5.9, 2.7, zz, 2.6, 1.9); wheel(5.9, 2.7, zz, 2.6, 1.9); }
      P(G_BOX, m.dark, 0, 4.0, 0, 8.8, 1.8, 18.4);                 // belly
      P(G_BOX, m.body, 0, 6.4, -1.0, 10.6, 4.6, 16.4);            // hull
      P(G_WEDGE, m.body, 0, 5.8, 8.6, 10.4, 4.4, 3.6);             // sloped nose
      P(G_BOX, m.light, 0, 7.6, 7.4, 8.0, 0.8, 1.8);               // glacis plate
      P(G_BOX, LMAT.glassDark, 0, 8.2, 8.9, 6.6, 1.1, 0.5, -0.5);  // driver vision blocks
      P(G_BOX, m.dark, -5.5, 6.2, 0, 0.8, 3.0, 12.0);              // side armor
      P(G_BOX, m.dark, 5.5, 6.2, 0, 0.8, 3.0, 12.0);
      P(G_BOX, m.dark, 0, 6.0, -9.3, 8.0, 3.8, 0.8);               // rear ramp
      P(G_BOX, LMAT.metalDark, 0, 6.0, -9.75, 6.4, 0.4, 0.4);
      P(G_BOX, LMAT.metalDark, -3.2, 6.0, -9.75, 0.4, 3.4, 0.4);
      P(G_BOX, LMAT.metalDark, 3.2, 6.0, -9.75, 0.4, 3.4, 0.4);
      // roof hatches, stowage
      P(G_BOX, m.light, -2.2, 8.85, 1.6, 3.0, 0.5, 3.6);
      P(G_BOX, m.light, 2.2, 8.85, 1.6, 3.0, 0.5, 3.6);
      P(G_BOX, m.dark, 0, 8.8, -4.6, 7.4, 1.0, 5.0);
      P(G_CYL6, LMAT.dark, -4.2, 11.4, -6.4, 0.26, 5.2, 0.26);
      P(G_SPH, LMAT.light, -4.6, 7.2, 9.4, 0.9, 0.9, 0.9);
      P(G_SPH, LMAT.light, 4.6, 7.2, 9.4, 0.9, 0.9, 0.9);
      P(G_BOX, m.accent, -4.2, 8.9, -0.4, 1.4, 0.14, 9.6);
      P(G_BOX, m.accent, 4.2, 8.9, -0.4, 1.4, 0.14, 9.6);
      P(G_BOX, m.accent, 0, 8.8, -6.6, 5.0, 0.16, 1.4);
      // remote weapon station
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 9.2, 1.6); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.4, 0, 3.4, 0.8, 3.4);
      addPart(tur, G_BOX, m.body, 0, 1.4, 0, 2.4, 1.8, 2.6);
      addPart(tur, G_BOX, LMAT.glassDark, 0, 1.7, 1.4, 1.6, 0.8, 0.3);
      addPart(tur, G_CYL6, LMAT.metalDark, 0, 1.4, 3.6, 0.55, 5.4, 0.55, HALF);
      addPart(tur, G_CYL6, LMAT.metalDark, 0.9, 1.2, 2.8, 0.4, 3.0, 0.4, HALF);
      break;
    }

    // ================= ARTILLERY (MLRS truck) =================
    case 'arty': {
      barH = 19;
      // chassis
      P(G_BOX, LMAT.metalDark, 0, 3.4, 0, 8.6, 1.6, 21);
      P(G_BOX, m.dark, 0, 3.0, 0, 6.4, 1.0, 20);
      for (const zz of [-7.2, -2.6, 2.4, 7.2]) { wheel(-4.9, 2.7, zz, 2.7, 2.2); wheel(4.9, 2.7, zz, 2.7, 2.2); }
      // cab
      P(G_BOX, m.body, 0, 6.4, 7.0, 8.8, 5.6, 6.2);
      P(G_WEDGE, m.body, 0, 6.2, 10.6, 8.6, 5.0, 1.6);
      P(G_BOX, LMAT.glassDark, 0, 7.6, 10.3, 7.6, 2.0, 0.5, -0.35);
      P(G_BOX, LMAT.glassDark, -4.45, 7.6, 8.0, 0.4, 1.8, 2.6);
      P(G_BOX, LMAT.glassDark, 4.45, 7.6, 8.0, 0.4, 1.8, 2.6);
      P(G_BOX, LMAT.metalDark, 0, 4.0, 10.8, 8.8, 1.2, 0.8);       // bumper
      P(G_BOX, LMAT.dark, 0, 5.6, 10.75, 5.0, 1.6, 0.4);           // grille
      P(G_SPH, LMAT.light, -3.4, 4.8, 11.0, 1.0, 1.0, 0.8);
      P(G_SPH, LMAT.light, 3.4, 4.8, 11.0, 1.0, 1.0, 0.8);
      P(G_CYL6, LMAT.metalDark, -4.8, 8.2, 9.6, 0.35, 2.2, 0.35, 0, 0, 0.4); // mirrors
      P(G_CYL6, LMAT.metalDark, 4.8, 8.2, 9.6, 0.35, 2.2, 0.35, 0, 0, -0.4);
      // fuel tanks / toolboxes
      P(G_CYL, LMAT.metal, -4.6, 4.4, 1.8, 2.4, 6.0, 2.4, HALF);
      P(G_BOX, m.dark, 4.6, 4.6, 1.8, 1.8, 2.4, 5.0);
      P(G_CYL6, LMAT.metalDark, -4.2, 8.6, 5.6, 0.6, 5.6, 0.6);    // exhaust stack
      P(G_BOX, m.dark, 0, 9.3, 7.2, 8.0, 0.6, 5.0);                 // roof rack
      P(G_BOX, m.dark, 0, 8.8, -2.2, 8.4, 1.4, 10.6);              // launcher base
      P(G_BOX, m.accent, 0, 6.3, 9.4, 7.2, 0.5, 1.4);
      P(G_BOX, m.accent, -4.42, 5.6, 8.6, 0.12, 1.0, 3.6);
      P(G_BOX, m.accent, 4.42, 5.6, 8.6, 0.12, 1.0, 3.6);
      // launcher (elevated)
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 9.6, -3.2); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.3, 0, 8.4, 1.2, 8.4);
      addPart(tur, G_BOX, m.body, 0, 1.4, 0, 7.6, 1.8, 9.0);
      addPart(tur, G_BOX, m.dark, 0, 4.2, -1.0, 8.8, 6.2, 9.6, 0.32);   // pod frame tilted up
      for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
        const x = (col - 1) * 2.85, y = 3.4 + row * 2.9;
        addPart(tur, G_CYL14, LMAT.metalDark, x, y + 1.6, 2.2, 2.5, 14.0, 2.5, HALF - 0.32);
        addPart(tur, G_CONE, LMAT.red, x, y + 0.05 + 1.6 - 1.0, 9.0, 2.5, 2.4, 2.5, HALF - 0.32);
        addPart(tur, G_CYL, LMAT.black, x, y + 0.55 + 1.6, 9.35, 2.0, 0.3, 2.0, HALF - 0.32);
      }
      addPart(tur, G_BOX, m.light, 0, 6.6, -2.6, 7.0, 0.8, 4.6, 0.32);
      // rear outriggers
      P(G_BOX, LMAT.metalDark, -5.4, 1.4, -9.4, 1.2, 1.2, 3.0);
      P(G_BOX, LMAT.metalDark, 5.4, 1.4, -9.4, 1.2, 1.2, 3.0);
      P(G_BOX, LMAT.metalDark, -5.4, 0.6, -10.2, 2.6, 0.5, 2.6);
      P(G_BOX, LMAT.metalDark, 5.4, 0.6, -10.2, 2.6, 0.5, 2.6);
      break;
    }

    // ================= MOBILE AA / SAM =================
    case 'aa': {
      barH = 18;
      P(G_BOX, LMAT.metalDark, 0, 3.4, 0, 8.8, 1.6, 20);
      for (const zz of [-7.2, -2.4, 2.4, 7.2]) { wheel(-5.0, 2.7, zz, 2.7, 2.2); wheel(5.0, 2.7, zz, 2.7, 2.2); }
      P(G_BOX, m.body, 0, 6.4, 6.8, 9.0, 5.6, 6.0);
      P(G_WEDGE, m.body, 0, 6.2, 10.4, 8.8, 5.0, 1.6);
      P(G_BOX, LMAT.glassDark, 0, 7.6, 10.1, 7.8, 2.0, 0.5, -0.35);
      P(G_BOX, LMAT.metalDark, 0, 4.0, 10.6, 9.0, 1.2, 0.8);
      P(G_BOX, LMAT.dark, 0, 5.6, 10.55, 5.0, 1.6, 0.4);
      P(G_SPH, LMAT.light, -3.4, 4.8, 10.8, 1.0, 1.0, 0.8);
      P(G_SPH, LMAT.light, 3.4, 4.8, 10.8, 1.0, 1.0, 0.8);
      P(G_CYL, LMAT.metal, -4.6, 4.4, 1.6, 2.4, 6.0, 2.4, HALF);
      P(G_BOX, m.dark, 0, 9.2, -2.0, 8.8, 1.4, 10.4);
      P(G_BOX, m.accent, 0, 6.3, 9.2, 7.4, 0.5, 1.4);
      P(G_BOX, m.accent, -4.44, 5.6, 8.4, 0.12, 1.0, 3.4);
      P(G_BOX, m.accent, 4.44, 5.6, 8.4, 0.12, 1.0, 3.4);
      // turret with angled launchers + radar
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 9.8, -3.2); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.4, 0, 8.2, 1.4, 8.2);
      addPart(tur, G_BOX, m.body, 0, 1.6, 0, 7.6, 2.4, 8.2);
      addPart(tur, G_BOX, m.dark, 0, 4.4, -1.4, 8.8, 1.2, 6.4);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const x = s * (1.5 + (i % 2) * 2.4), z = 0.6 - Math.floor(i / 2) * 2.4 + (i === 2 ? -0.0 : 0);
        addPart(tur, G_CYL14, LMAT.metalDark, x, 4.4, z + 1.4, 2.0, 11.5, 2.0, -0.95);
        addPart(tur, G_CONE, LMAT.red, x, 7.6, z + 3.9, 2.0, 2.4, 2.0, -0.95);
        addPart(tur, G_CYL, LMAT.black, x, 7.85, z + 4.55, 1.5, 0.25, 1.5, -0.95);
      }
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 6.6, -4.6); g.add(dish);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, -1.6, 0, 1.0, 3.4, 1.0);
      addPart(dish, G_DISH, m.light, 0, 0.4, 0.2, 6.4, 1.6, 6.4, 0.5);
      addPart(dish, G_BOX, m.dark, 0, 1.6, 1.0, 4.6, 1.4, 0.5, 0.5);
      addPart(dish, G_CYL6, LMAT.dark, 0, 2.2, 2.0, 0.3, 3.0, 0.3);
      addPart(tur, G_BOX, LMAT.glassDark, 2.6, 3.4, 3.2, 1.8, 1.2, 0.6, -0.4);
      break;
    }

    // ================= EW vehicle =================
    case 'ew': {
      barH = 20;
      P(G_BOX, LMAT.metalDark, 0, 3.4, 0, 8.8, 1.6, 20);
      for (const zz of [-6.8, -2.2, 2.2, 6.8]) { wheel(-5.0, 2.7, zz, 2.7, 2.2); wheel(5.0, 2.7, zz, 2.7, 2.2); }
      P(G_BOX, m.body, 0, 7.6, -1.6, 9.6, 8.2, 15.2);
      P(G_WEDGE, m.body, 0, 5.0, 9.2, 9.0, 5.6, 3.2);
      P(G_BOX, LMAT.glassDark, 0, 8.4, 10.2, 7.8, 1.8, 0.5, -0.5);
      P(G_BOX, LMAT.metalDark, 0, 4.0, 10.8, 9.0, 1.2, 0.8);
      P(G_BOX, m.dark, -4.9, 7.6, -1.6, 0.4, 2.0, 10.0);
      P(G_BOX, m.dark, 4.9, 7.6, -1.6, 0.4, 2.0, 10.0);
      P(G_BOX, LMAT.glassDark, -4.95, 8.6, 2.2, 0.3, 1.2, 3.0);
      P(G_BOX, LMAT.glassDark, 4.95, 8.6, 2.2, 0.3, 1.2, 3.0);
      P(G_BOX, m.light, 0, 11.9, -1.6, 9.8, 0.5, 14.0);
      // generator + radome + mast + dish
      P(G_BOX, LMAT.metalDark, 0, 12.6, -7.4, 5.0, 1.8, 3.2);
      P(G_CYL6, LMAT.metalDark, 3.6, 13.4, -6.0, 0.7, 2.4, 0.7);
      P(G_SPH, m.light, -3.2, 13.6, 2.8, 3.6, 3.6, 3.6);
      P(G_CYL6, LMAT.metalDark, 0, 16.0, -1.6, 1.3, 8.4, 1.3);
      P(G_BOX, m.dark, 0, 15.0, -1.6, 6.4, 0.5, 1.6);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 20.6, -1.6); g.add(dish);
      addPart(dish, G_DISH, m.light, 0, 0.6, 0.3, 10.4, 2.2, 10.4, 0.75);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 2.6, 2.8, 0.4, 4.6, 0.4, 0.75);
      addPart(dish, G_SPH, LMAT.gold, 0, 4.4, 4.4, 1.4, 1.4, 1.4);
      for (const s of [-1, 1]) for (const z of [-5.4, -3.4, 3.0]) {
        P(G_CYL6, LMAT.dark, s * 3.8, 16.0 + (z === 3 ? 1.5 : 0), z, 0.3, 8.6, 0.3);
      }
      P(G_SPH, LMAT.lightR, 0, 21.0, 4.6, 0.7, 0.7, 0.7);
      break;
    }

    // ================= FAST ATTACK BOAT =================
    case 'boat': {
      barH = 13;
      P(G_BOX, m.dark, 0, 1.8, 0, 5.4, 1.6, 18);
      P(G_BOX, m.body, 0, 3.0, -0.4, 6.2, 2.2, 18.6);
      P(G_CONE, m.body, 0, 3.0, 11.4, 6.2, 6.0, 3.0, HALF);       // bow
      P(G_BOX, m.light, 0, 4.15, -0.4, 6.4, 0.35, 18.8);           // deck edge
      P(G_BOX, m.accent, -3.2, 3.3, -0.4, 0.16, 0.9, 15.0);
      P(G_BOX, m.accent, 3.2, 3.3, -0.4, 0.16, 0.9, 15.0);
      P(G_BOX, m.dark, 0, 4.4, 0.0, 5.2, 0.4, 14.0);              // deck
      P(G_BOX, LMAT.dark, 0, 5.2, 4.6, 5.0, 2.4, 4.2);            // cabin
      P(G_BOX, LMAT.glassDark, 0, 5.9, 6.8, 4.0, 1.2, 0.4, -0.35);
      P(G_BOX, LMAT.glassDark, -2.55, 5.9, 4.8, 0.3, 1.0, 2.6);
      P(G_BOX, LMAT.glassDark, 2.55, 5.9, 4.8, 0.3, 1.0, 2.6);
      P(G_BOX, m.light, 0, 6.6, 4.4, 4.4, 0.5, 3.6);
      P(G_CYL6, LMAT.metalDark, 0, 9.4, 4.0, 0.5, 5.6, 0.5);       // mast
      P(G_BOX, LMAT.metalDark, 0, 9.8, 4.0, 4.2, 0.3, 0.4);
      P(G_SPH, LMAT.light, 0, 12.2, 4.0, 0.8, 0.8, 0.8);
      // twin launchers on stern + torps
      P(G_BOX, m.dark, -1.7, 4.8, -5.6, 1.7, 1.4, 4.6);
      P(G_BOX, m.dark, 1.7, 4.8, -5.6, 1.7, 1.4, 4.6);
      P(G_CYL14, LMAT.metalDark, -1.7, 6.4, -5.2, 1.5, 5.6, 1.5, 0.3);
      P(G_CYL14, LMAT.metalDark, 1.7, 6.4, -5.2, 1.5, 5.6, 1.5, 0.3);
      P(G_CONE, LMAT.red, -1.7, 7.4, -2.6, 1.5, 1.6, 1.5, 0.3);
      P(G_CONE, LMAT.red, 1.7, 7.4, -2.6, 1.5, 1.6, 1.5, 0.3);
      // engines
      P(G_BOX, LMAT.dark, -1.8, 3.0, -9.6, 1.8, 2.6, 1.6);
      P(G_BOX, LMAT.dark, 1.8, 3.0, -9.6, 1.8, 2.6, 1.6);
      P(G_CYL, LMAT.metalDark, -1.8, 2.6, -10.6, 1.4, 1.0, 1.4, HALF);
      P(G_CYL, LMAT.metalDark, 1.8, 2.6, -10.6, 1.4, 1.0, 1.4, HALF);
      // forward gun
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 4.9, 7.6); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.5, 0, 2.8, 1.0, 2.8);
      addPart(tur, G_BOX, m.body, 0, 1.2, 0, 1.8, 1.4, 2.0);
      addPart(tur, G_CYL6, LMAT.metalDark, 0, 1.3, 2.8, 0.55, 4.6, 0.55, HALF);
      break;
    }

    // ================= HARVESTER TRUCK =================
    // ================= REPAIR UNIT (workshop truck with crane) =================
    case 'repair': {
      barH = 18;
      const GREEN = new THREE.MeshLambertMaterial({ color: 0x2fae4e });
      P(G_BOX, LMAT.metalDark, 0, 3.4, 0, 8.8, 1.8, 20);
      for (const zz of [-6.8, -1.8, 3.0, 7.4]) { wheel(-5.0, 2.8, zz, 2.8, 2.3); wheel(5.0, 2.8, zz, 2.8, 2.3); }
      // cab (front, +z)
      P(G_BOX, m.body, 0, 6.8, 7.4, 9.4, 6.0, 5.2);
      P(G_WEDGE, m.body, 0, 6.6, 10.4, 9.2, 5.4, 1.6);
      P(G_BOX, LMAT.glassDark, 0, 8.2, 10.6, 8.2, 2.0, 0.5, -0.3);
      P(G_BOX, LMAT.glassDark, -4.75, 8.2, 8.2, 0.4, 1.8, 2.6);
      P(G_BOX, LMAT.glassDark, 4.75, 8.2, 8.2, 0.4, 1.8, 2.6);
      P(G_BOX, LMAT.metalDark, 0, 4.0, 11.0, 9.4, 1.4, 0.9);
      P(G_SPH, LMAT.light, -3.6, 5.0, 11.3, 1.1, 1.1, 0.8);
      P(G_SPH, LMAT.light, 3.6, 5.0, 11.3, 1.1, 1.1, 0.8);
      // flatbed + toolboxes + spare parts
      P(G_BOX, m.dark, 0, 5.2, -3.4, 10.2, 1.2, 12.6);
      P(G_BOX, m.light, -3.4, 6.6, -6.4, 3.2, 1.8, 4.6);
      P(G_BOX, m.light, 3.4, 6.6, -6.4, 3.2, 1.8, 4.6);
      P(G_BOX, LMAT.metalDark, -3.4, 6.4, -0.6, 3.0, 1.5, 3.4);
      P(G_CYL6, LMAT.metal, 2.8, 6.8, -1.6, 1.4, 4.4, 1.4, 0, 0, HALF);
      // green-cross emblem plates (repair marking)
      for (const s of [-1, 1]) {
        P(G_BOX, LMAT.white, s * 5.16, 7.6, 7.4, 0.25, 3.4, 3.4);
        P(G_BOX, GREEN, s * 5.34, 7.6, 7.4, 0.15, 2.4, 0.9);
        P(G_BOX, GREEN, s * 5.34, 7.6, 7.4, 0.15, 0.9, 2.4);
      }
      // crane: pedestal + animated boom group + cable/hook block
      P(G_CYL14, LMAT.metalDark, 0, 6.6, -4.4, 3.4, 2.4, 3.4);
      const crane = new THREE.Group(); crane.name = 'crane'; crane.position.set(0, 7.6, -4.4); g.add(crane);
      addPart(crane, G_BOX, LMAT.gold, 0, 1.6, 2.2, 1.1, 1.1, 7.4, -0.5);
      addPart(crane, G_BOX, LMAT.metalDark, 0, 4.6, 5.2, 0.35, 3.4, 0.35);
      addPart(crane, G_BOX, LMAT.metal, 0, 2.9, 5.2, 0.5, 0.5, 0.6);
      addPart(crane, G_SPH, LMAT.lightR, -1.2, 2.2, 0.6, 0.7, 0.7, 0.7);
      addPart(crane, G_SPH, LMAT.lightR, 1.2, 2.2, 0.6, 0.7, 0.7, 0.7);
      P(G_CYL6, LMAT.metalDark, -4.3, 9.4, 5.4, 0.6, 5.4, 0.6);
      P(G_SPH, LMAT.lightR, 0, 10.4, 6.8, 0.8, 0.8, 0.8);
      break;
    }

    case 'harvester': {
      barH = 16;
      P(G_BOX, LMAT.metalDark, 0, 3.4, 0, 8.8, 1.8, 20);
      for (const zz of [-6.6, -1.4, 3.2, 7.6]) { wheel(-5.2, 2.9, zz, 2.9, 2.3); wheel(5.2, 2.9, zz, 2.9, 2.3); }
      // cab
      P(G_BOX, m.body, 0, 6.6, 7.2, 9.2, 5.8, 5.6);
      P(G_WEDGE, m.body, 0, 6.4, 10.4, 9.0, 5.2, 1.4);
      P(G_BOX, LMAT.glassDark, 0, 8.0, 10.2, 8.0, 2.0, 0.5, -0.3);
      P(G_BOX, LMAT.glassDark, -4.65, 8.0, 8.0, 0.4, 1.8, 2.4);
      P(G_BOX, LMAT.glassDark, 4.65, 8.0, 8.0, 0.4, 1.8, 2.4);
      P(G_BOX, LMAT.metalDark, 0, 4.0, 10.9, 9.2, 1.4, 0.9);
      P(G_BOX, LMAT.dark, 0, 5.8, 10.85, 5.4, 1.8, 0.4);
      P(G_SPH, LMAT.light, -3.6, 5.0, 11.1, 1.1, 1.1, 0.8);
      P(G_SPH, LMAT.light, 3.6, 5.0, 11.1, 1.1, 1.1, 0.8);
      P(G_CYL6, LMAT.metalDark, -4.4, 9.0, 6.0, 0.6, 7.0, 0.6);    // exhaust
      P(G_BOX, m.accent, 0, 6.4, 9.6, 7.6, 0.5, 1.4);
      // dump bed
      P(G_BOX, m.dark, 0, 7.2, -3.6, 10.4, 6.4, 12.0);
      P(G_BOX, m.light, 0, 10.5, -3.6, 10.9, 0.6, 12.4);
      P(G_BOX, m.dark, -5.3, 7.2, -3.6, 0.5, 6.4, 12.0);
      P(G_BOX, m.dark, 5.3, 7.2, -3.6, 0.5, 6.4, 12.0);
      // ore heap
      P(G_CONE4, LMAT.gold, -2.2, 11.2, -4.4, 4.6, 2.2, 4.8);
      P(G_CONE4, LMAT.gold, 1.8, 11.6, -2.6, 5.2, 3.0, 5.2);
      P(G_DODE, LMAT.gold, 0.4, 11.4, -6.0, 2.6, 2.0, 2.6);
      P(G_DODE, LMAT.gold, -3.4, 10.6, -1.4, 1.8, 1.4, 1.8);
      // front scoop
      P(G_BOX, LMAT.metalDark, 0, 2.4, 11.6, 9.6, 2.0, 3.2, 0.25);
      P(G_BOX, LMAT.metal, 0, 1.4, 12.6, 9.8, 0.8, 1.2);
      break;
    }

    // ================= FIGHTER JET =================
    case 'fighter': {
      barH = 12;
      const twin = (fac === 'cn' || fac === 'ru' || fac === 'us');
      // fuselage
      P(G_CYL, m.body, 0, 2.6, 0.6, 2.7, 15.0, 2.7, HALF);
      P(G_CONE, m.body, 0, 2.6, 10.4, 2.7, 6.2, 2.7, HALF);
      P(G_CYL, m.light, 0, 2.9, 2.4, 1.9, 5.0, 1.2);              // dorsal spine
      P(G_CONE, LMAT.metalDark, 0, 2.6, -8.4, 2.5, 3.4, 2.5, -HALF);
      P(G_CYL, LMAT.metalDark, 0, 2.6, -9.9, 1.9, 1.6, 1.9, HALF);
      P(G_CYL, LMAT.black, 0, 2.6, -10.7, 1.5, 0.4, 1.5, HALF);
      P(G_CONE, LMAT.flame, 0, 2.6, -12.6, 1.7, 4.0, 1.7, -HALF);
      P(G_CONE, LMAT.flameB, 0, 2.6, -11.6, 0.9, 2.0, 0.9, -HALF);
      // canopy
      P(G_SPH, LMAT.glass, 0, 4.0, 4.2, 2.0, 1.7, 4.4);
      P(G_BOX, m.dark, 0, 3.9, 1.8, 1.9, 0.5, 1.4);
      P(G_CYL6, LMAT.dark, 0, 2.6, 12.6, 0.25, 3.0, 0.25, HALF);   // pitot
      // wings (swept)
      P(G_BOX, m.light, -6.6, 2.7, -1.0, 11.4, 0.55, 5.2, 0, 0.42, 0);
      P(G_BOX, m.light, 6.6, 2.7, -1.0, 11.4, 0.55, 5.2, 0, -0.42, 0);
      P(G_BOX, m.body, -4.4, 2.75, 4.4, 6.4, 0.45, 1.8, 0, 0.55, 0);   // LERX
      P(G_BOX, m.body, 4.4, 2.75, 4.4, 6.4, 0.45, 1.8, 0, -0.55, 0);
      // wingtip rails + missiles
      for (const s of [-1, 1]) {
        P(G_BOX, m.dark, s * 12.2, 2.6, -3.6, 0.5, 1.1, 2.4);
        P(G_CYL, LMAT.white, s * 12.2, 2.1, -3.4, 0.8, 4.8, 0.8, HALF);
        P(G_CONE, LMAT.red, s * 12.2, 2.1, -0.2, 0.8, 1.4, 0.8, HALF);
      }
      // underwing pylons + ordnance
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const wx = s * (4.4 + i * 2.8), wz = -0.2 - i * 1.2;
        P(G_BOX, m.dark, wx, 2.2, wz, 0.5, 1.0, 2.2);
        P(G_CYL, LMAT.metalDark, wx, 1.3, wz - 0.4, 0.9, 5.2, 0.9, HALF);
        P(G_CONE, LMAT.red, wx, 1.3, wz + 2.7, 0.9, 1.6, 0.9, HALF);
      }
      // tail
      if (twin) {
        P(G_BOX, m.body, -1.9, 5.6, -6.6, 0.6, 5.2, 3.6, 0, 0, -0.2);
        P(G_BOX, m.body, 1.9, 5.6, -6.6, 0.6, 5.2, 3.6, 0, 0, 0.2);
        P(G_BOX, m.light, -3.4, 2.7, -7.2, 6.0, 0.45, 2.6, 0, 0.35, 0);
        P(G_BOX, m.light, 3.4, 2.7, -7.2, 6.0, 0.45, 2.6, 0, -0.35, 0);
      } else {
        P(G_BOX, m.body, 0, 5.8, -6.6, 0.65, 5.6, 4.0, 0, 0, 0);
        P(G_BOX, m.light, -3.2, 2.7, -7.2, 6.2, 0.45, 2.6, 0, 0.35, 0);
        P(G_BOX, m.light, 3.2, 2.7, -7.2, 6.2, 0.45, 2.6, 0, -0.35, 0);
      }
      // intakes
      P(G_BOX, m.dark, -2.1, 2.0, 2.4, 1.6, 1.8, 4.2);
      P(G_BOX, m.dark, 2.1, 2.0, 2.4, 1.6, 1.8, 4.2);
      P(G_BOX, LMAT.black, -2.1, 2.0, 4.5, 1.3, 1.5, 0.2);
      P(G_BOX, LMAT.black, 2.1, 2.0, 4.5, 1.3, 1.5, 0.2);
      // faction tail band + wing stripes
      if (twin) {
        P(G_BOX, m.accent, -1.9, 6.6, -6.9, 0.66, 1.4, 2.0, 0, 0, -0.2);
        P(G_BOX, m.accent, 1.9, 6.6, -6.9, 0.66, 1.4, 2.0, 0, 0, 0.2);
      } else {
        P(G_BOX, m.accent, 0, 6.8, -6.9, 0.7, 1.4, 2.2);
      }
      P(G_BOX, m.accent, -11.2, 2.98, -2.2, 2.4, 0.08, 0.8, 0, 0.42, 0);
      P(G_BOX, m.accent, 11.2, 2.98, -2.2, 2.4, 0.08, 0.8, 0, -0.42, 0);
      // roundel accents
      P(G_BOX, m.dark, -5.6, 3.0, -1.0, 1.6, 0.08, 1.6, 0, 0.42, 0);
      P(G_BOX, m.dark, 5.6, 3.0, -1.0, 1.6, 0.08, 1.6, 0, -0.42, 0);
      break;
    }

    // ================= BOMBER =================
    case 'bomber': {
      barH = 15;
      P(G_CYL, m.dark, 0, 3.8, 0, 3.9, 21.0, 3.9, HALF);
      P(G_CONE, m.dark, 0, 3.8, 13.8, 3.9, 6.4, 3.9, HALF);
      P(G_CYL, m.body, 0, 4.2, 4.0, 3.5, 8.0, 3.0);
      P(G_CYL, m.body, 0, 3.8, -9.0, 2.8, 4.0, 2.8, HALF);
      P(G_CONE, m.dark, 0, 3.8, -12.6, 2.2, 3.0, 2.2, -HALF);
      P(G_SPH, LMAT.glass, 0, 5.4, 9.6, 2.6, 1.5, 3.4);
      P(G_BOX, LMAT.glassDark, -1.8, 5.0, 8.2, 0.4, 1.0, 2.0);
      P(G_BOX, LMAT.glassDark, 1.8, 5.0, 8.2, 0.4, 1.0, 2.0);
      // wings (long, slight sweep)
      P(G_BOX, m.light, -13.0, 3.9, -0.6, 23.0, 0.9, 7.0, 0, 0.22, 0);
      P(G_BOX, m.light, 13.0, 3.9, -0.6, 23.0, 0.9, 7.0, 0, -0.22, 0);
      P(G_BOX, m.body, 0, 4.4, -0.6, 4.6, 1.2, 9.0);               // wing root
      // 4 engines
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const wx = s * (5.4 + i * 4.4), wz = 1.2 - i * 1.0;
        P(G_CYL, LMAT.metalDark, wx, 3.3, wz, 2.4, 5.6, 2.4, HALF);
        P(G_BOX, m.dark, wx, 3.3, wz + 2.6, 2.6, 2.6, 0.5);
        P(G_CYL, LMAT.black, wx, 3.3, wz + 2.9, 2.0, 0.3, 2.0, HALF);
        P(G_CONE, LMAT.flame, wx, 3.3, wz - 3.6, 1.6, 2.4, 1.6, -HALF);
        P(G_BOX, m.body, wx, 4.9, wz - 0.4, 0.8, 1.4, 4.0);        // pylon
      }
      // tail
      P(G_BOX, m.body, 0, 8.0, -8.6, 0.9, 6.2, 4.6, 0.25);
      P(G_BOX, m.light, -5.2, 4.0, -9.0, 10.4, 0.7, 3.0, 0, 0.3, 0);
      P(G_BOX, m.light, 5.2, 4.0, -9.0, 10.4, 0.7, 3.0, 0, -0.3, 0);
      P(G_BOX, LMAT.red, 0, 6.8, -9.9, 0.95, 1.2, 1.4, 0.25);
      // bomb bay
      P(G_BOX, LMAT.dark, 0, 1.9, 0.6, 3.0, 1.0, 9.0);
      for (let i = 0; i < 3; i++) P(G_CYL, LMAT.metalDark, 0, 1.5, -2.4 + i * 2.8, 1.2, 4.2, 1.2, HALF);
      P(G_BOX, m.accent, 0, 8.6, -9.1, 0.95, 1.6, 2.0, 0.25);
      P(G_BOX, m.accent, -21.5, 4.1, -3.2, 3.0, 0.9, 2.6, 0, 0.22, 0);
      P(G_BOX, m.accent, 21.5, 4.1, -3.2, 3.0, 0.9, 2.6, 0, -0.22, 0);
      // tail gun / sensors
      P(G_SPH, LMAT.lightR, 0, 1.9, -11.2, 0.8, 0.8, 0.8);
      P(G_CYL6, LMAT.dark, 0, 8.6, 4.4, 0.3, 4.0, 0.3);
      break;
    }

    // ================= DRONE =================
    case 'drone': {
      barH = 9;
      P(G_CYL, m.dark, 0, 1.5, 0.2, 1.7, 9.6, 1.7, HALF);
      P(G_CONE, m.body, 0, 1.5, 6.0, 1.7, 3.0, 1.7, HALF);
      P(G_CYL, m.body, 0, 1.7, 0.4, 2.0, 4.0, 1.4);
      P(G_BOX, m.light, 0, 1.8, -0.4, 21.0, 0.42, 2.7);            // long straight wings
      P(G_BOX, m.body, 0, 1.9, -0.2, 3.0, 0.8, 3.6);
      for (const s of [-1, 1]) {
        P(G_BOX, m.dark, s * 9.6, 1.8, -0.4, 0.6, 1.0, 2.2);       // wingtip fins? no: tip pods
        P(G_CYL, LMAT.metalDark, s * 9.0, 1.3, -0.6, 0.7, 3.6, 0.7, HALF);
        P(G_CONE, LMAT.red, s * 9.0, 1.3, 1.6, 0.7, 1.2, 0.7, HALF);
      }
      P(G_BOX, m.accent, -8.2, 2.05, -0.4, 1.4, 0.1, 2.7);
      P(G_BOX, m.accent, 8.2, 2.05, -0.4, 1.4, 0.1, 2.7);
      // V-tail
      P(G_BOX, m.body, -1.4, 2.6, -4.4, 0.45, 3.2, 2.4, 0, 0, -0.5);
      P(G_BOX, m.body, 1.4, 2.6, -4.4, 0.45, 3.2, 2.4, 0, 0, 0.5);
      P(G_BOX, m.dark, 0, 1.6, -4.6, 4.2, 0.45, 1.6);
      // pusher prop
      P(G_CYL6, LMAT.metalDark, 0, 1.5, -5.4, 0.8, 1.2, 0.8, HALF);
      const prop = new THREE.Group(); prop.name = 'prop'; prop.position.set(0, 1.5, -5.9); g.add(prop);
      addPart(prop, G_BOX, LMAT.dark, 0, 0, 0, 0.35, 8.4, 0.18);
      addPart(prop, G_BOX, LMAT.dark, 0, 0, 0, 8.4, 0.35, 0.18);
      // sensor ball + skid
      P(G_SPH, LMAT.glass, 0, 0.9, 3.0, 1.5, 1.4, 1.8);
      P(G_SPH, LMAT.dark, 0, 0.8, 3.5, 0.7, 0.7, 0.6);
      P(G_BOX, LMAT.dark, -0.9, 0.25, 0.2, 0.25, 0.25, 6.4);
      P(G_BOX, LMAT.dark, 0.9, 0.25, 0.2, 0.25, 0.25, 6.4);
      P(G_BOX, LMAT.dark, -0.9, 0.7, 1.6, 0.25, 0.8, 0.25);
      P(G_BOX, LMAT.dark, 0.9, 0.7, 1.6, 0.25, 0.8, 0.25);
      P(G_CYL6, LMAT.dark, 0, 3.0, 2.0, 0.22, 3.6, 0.22);
      break;
    }

    // ================= IRANIAN DRONES =================
    case 'shahed': case 'loiter': {
      // Shahed-136 / Arash style: delta wing, V-tail, rear pusher propeller, no landing gear
      barH = 9;
      const sc = arch === 'loiter' ? 1.12 : 1.0;
      P(G_CYL, m.dark, 0, 1.5, 0, 1.7 * sc, 10.0 * sc, 1.7 * sc, HALF);
      P(G_CONE, m.body, 0, 1.5, 6.2 * sc, 1.7 * sc, 3.2 * sc, 1.7 * sc, HALF);
      // delta wing: swept triangular wings merged into the fuselage
      P(G_BOX, m.light, -3.6 * sc, 1.55, -0.6 * sc, 7.4 * sc, 0.34, 4.2 * sc, 0, 0.62, 0);
      P(G_BOX, m.light, 3.6 * sc, 1.55, -0.6 * sc, 7.4 * sc, 0.34, 4.2 * sc, 0, -0.62, 0);
      P(G_BOX, m.body, 0, 1.62, -0.8 * sc, 3.0 * sc, 0.5, 7.0 * sc);
      P(G_BOX, m.accent, -5.2 * sc, 1.8, -2.2 * sc, 1.6 * sc, 0.12, 1.2 * sc, 0, 0.62, 0);
      P(G_BOX, m.accent, 5.2 * sc, 1.8, -2.2 * sc, 1.6 * sc, 0.12, 1.2 * sc, 0, -0.62, 0);
      // V-tail
      P(G_BOX, m.body, -1.25 * sc, 2.7 * sc, -4.6 * sc, 0.4, 3.0 * sc, 2.4 * sc, 0, 0, -0.55);
      P(G_BOX, m.body, 1.25 * sc, 2.7 * sc, -4.6 * sc, 0.4, 3.0 * sc, 2.4 * sc, 0, 0, 0.55);
      // rear pusher propeller
      P(G_CYL6, LMAT.metalDark, 0, 1.5, -5.4 * sc, 0.85, 1.2, 0.85, HALF);
      const prop = new THREE.Group(); prop.name = 'prop'; prop.position.set(0, 1.5, -5.95 * sc); g.add(prop);
      addPart(prop, G_BOX, LMAT.dark, 0, 0, 0, 0.32, 7.6 * sc, 0.16);
      addPart(prop, G_BOX, LMAT.dark, 0, 0, 0, 7.6 * sc, 0.32, 0.16);
      // warhead nose + sensor
      P(G_CONE, LMAT.red, 0, 1.5, 7.4 * sc, 1.2 * sc, 1.6 * sc, 1.2 * sc, HALF);
      P(G_SPH, LMAT.glass, 0, 0.7, 3.4 * sc, 1.2, 1.1, 1.4);
      P(G_CYL6, LMAT.dark, 0, 3.0, 1.4, 0.2, 3.0, 0.2);
      break;
    }
    case 'jetdrone': {
      // Shahed-238: jet-powered delta-wing kamikaze, no propeller, dorsal jet intake + exhaust
      barH = 10;
      P(G_CYL, m.dark, 0, 1.6, 0.2, 1.9, 11.0, 1.9, HALF);
      P(G_CONE, m.body, 0, 1.6, 7.0, 1.9, 3.6, 1.9, HALF);
      P(G_BOX, m.light, -3.9, 1.65, -0.8, 8.0, 0.36, 4.6, 0, 0.62, 0);
      P(G_BOX, m.light, 3.9, 1.65, -0.8, 8.0, 0.36, 4.6, 0, -0.62, 0);
      P(G_BOX, m.body, 0, 1.72, -1.0, 3.2, 0.55, 7.6);
      P(G_BOX, m.accent, -5.6, 1.92, -2.5, 1.8, 0.12, 1.3, 0, 0.62, 0);
      P(G_BOX, m.accent, 5.6, 1.92, -2.5, 1.8, 0.12, 1.3, 0, -0.62, 0);
      P(G_BOX, m.body, -1.3, 2.9, -4.9, 0.42, 3.2, 2.6, 0, 0, -0.55);
      P(G_BOX, m.body, 1.3, 2.9, -4.9, 0.42, 3.2, 2.6, 0, 0, 0.55);
      // dorsal intake + jet pipe + afterburner
      P(G_BOX, m.dark, 0, 3.0, 1.6, 1.5, 1.2, 3.0);
      P(G_CYL6, LMAT.metalDark, 0, 1.6, -6.0, 1.6, 2.2, 1.6, HALF);
      P(G_CYL, LMAT.black, 0, 1.6, -7.2, 1.3, 0.4, 1.3, HALF);
      P(G_CONE, LMAT.flame, 0, 1.6, -8.8, 1.4, 3.2, 1.4, -HALF);
      P(G_CONE, new THREE.MeshBasicMaterial({ color: 0xfff0b0 }), 0, 1.6, -8.0, 0.8, 1.8, 0.8, -HALF);
      P(G_CONE, LMAT.red, 0, 1.6, 8.4, 1.3, 1.8, 1.3, HALF);
      P(G_SPH, LMAT.glass, 0, 0.8, 4.2, 1.3, 1.2, 1.5);
      break;
    }
    case 'uav': {
      // Shahed-129 style armed recon UAV: long straight wings, twin-boom V-tail, sensor turret, no gear
      barH = 10;
      P(G_CYL, m.body, 0, 1.6, 0.4, 2.0, 10.4, 2.0, HALF);
      P(G_SPH, m.light, 0, 1.6, 5.4, 2.0, 2.0, 3.2);
      P(G_CYL, m.dark, 0, 1.6, -5.2, 1.6, 1.6, 1.6, HALF);
      // long straight wings with slight taper
      P(G_BOX, m.light, -7.2, 2.0, 0.2, 12.4, 0.36, 2.6);
      P(G_BOX, m.light, 7.2, 2.0, 0.2, 12.4, 0.36, 2.6);
      P(G_BOX, m.body, 0, 2.05, 0.2, 3.6, 0.6, 4.2);
      P(G_BOX, m.accent, -11.8, 2.1, -0.2, 1.8, 0.1, 2.0);
      P(G_BOX, m.accent, 11.8, 2.1, -0.2, 1.8, 0.1, 2.0);
      // twin tail booms + V-tail
      for (const s of [-1, 1]) {
        P(G_BOX, m.dark, s * 1.8, 1.9, -4.2, 0.45, 0.55, 7.2);
        P(G_BOX, m.body, s * 1.8, 3.0, -7.2, 0.4, 2.6, 2.0, 0, 0, s * -0.5);
        P(G_CYL6, LMAT.metalDark, s * 3.6, 1.8, 0.2, 0.45, 1.8, 0.45, HALF);
        P(G_CYL6, LMAT.dark, s * 3.6, 1.8, 1.4, 1.5, 0.16, 1.5, 0, 0, HALF);
        P(G_CYL6, LMAT.dark, s * 3.6, 1.8, 1.4, 0.16, 1.5, 1.5, 0, 0, HALF);
      }
      P(G_BOX, m.dark, 0, 1.9, -7.4, 4.2, 0.4, 1.6);
      // satcom hump, sensor ball, missiles under wings
      P(G_SPH, m.light, 0, 3.2, 1.2, 2.2, 1.6, 4.4);
      P(G_SPH, LMAT.glass, 0, 0.7, 3.8, 1.5, 1.4, 1.8);
      P(G_SPH, LMAT.dark, 0, 0.6, 4.4, 0.7, 0.7, 0.6);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const wx = s * (3.6 + i * 2.8);
        P(G_CYL, LMAT.metalDark, wx, 1.4, 0.2, 0.7, 4.4, 0.7, HALF);
        P(G_CONE, LMAT.red, wx, 1.4, 2.8, 0.7, 1.2, 0.7, HALF);
        P(G_BOX, m.dark, wx, 1.75, 0.2, 0.4, 0.4, 1.4);
      }
      P(G_CYL6, LMAT.dark, 0, 3.0, 4.6, 0.22, 3.0, 0.22);
      break;
    }
    // ================= HELICOPTER =================
    case 'heli': {
      barH = 15;
      // fuselage
      P(G_SPH, m.body, 0, 4.6, 1.2, 4.4, 4.6, 9.6);
      P(G_BOX, m.body, 0, 4.6, -1.6, 4.0, 4.0, 7.0);
      P(G_SPH, m.light, 0, 4.3, 5.6, 3.8, 3.4, 4.6);
      P(G_SPH, LMAT.glass, 0, 4.9, 6.4, 3.1, 2.5, 3.2);
      P(G_BOX, LMAT.glassDark, 0, 4.4, 8.1, 2.6, 1.2, 0.5, -0.4);
      // engine housing + exhausts
      P(G_BOX, m.dark, 0, 7.2, -1.0, 3.2, 2.4, 6.4);
      P(G_CYL, LMAT.metalDark, -1.8, 7.4, -4.2, 1.2, 2.0, 1.2, HALF);
      P(G_CYL, LMAT.metalDark, 1.8, 7.4, -4.2, 1.2, 2.0, 1.2, HALF);
      P(G_BOX, m.light, 0, 8.4, -1.2, 3.4, 0.5, 5.0);
      // tail boom
      P(G_CYL, m.body, 0, 5.2, -8.4, 1.7, 11.0, 1.7, HALF);
      P(G_BOX, m.body, 0, 7.4, -12.8, 0.5, 4.8, 2.8, 0.35);
      P(G_BOX, m.light, 0, 5.4, -12.4, 5.0, 0.45, 1.8);
      const tailrotor = new THREE.Group(); tailrotor.name = 'tailrotor'; tailrotor.position.set(0.9, 6.4, -13.2); g.add(tailrotor);
      addPart(tailrotor, G_BOX, LMAT.dark, 0, 0, 0, 0.25, 4.6, 0.4);
      addPart(tailrotor, G_BOX, LMAT.dark, 0, 0, 0, 0.25, 0.4, 4.6);
      addPart(tailrotor, G_CYL6, LMAT.metalDark, 0, 0, 0, 0.6, 0.5, 0.6, 0, 0, HALF);
      P(G_BOX, m.accent, 0, 5.9, -9.6, 1.8, 1.4, 2.2);
      // stub wings + weapon pods + missiles
      for (const s of [-1, 1]) {
        P(G_BOX, m.light, s * 3.8, 4.3, 0.8, 4.0, 0.55, 2.8);
        P(G_CYL, m.dark, s * 4.8, 3.3, 1.0, 1.8, 4.6, 1.8, HALF);
        P(G_CYL, LMAT.black, s * 4.8, 3.3, 3.4, 1.4, 0.2, 1.4, HALF);
        P(G_CYL, LMAT.metalDark, s * 3.6, 3.0, 1.2, 0.8, 4.6, 0.8, HALF);
        P(G_CONE, LMAT.red, s * 3.6, 3.0, 3.7, 0.8, 1.2, 0.8, HALF);
        P(G_BOX, m.dark, s * 3.8, 3.5, 0.8, 0.5, 1.2, 1.4);
      }
      // chin gun
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 2.4, 6.2); g.add(tur);
      addPart(tur, G_CYL, LMAT.metalDark, 0, 0, 0, 1.8, 1.2, 1.8);
      addPart(tur, G_CYL6, LMAT.dark, 0, -0.2, 2.2, 0.55, 4.6, 0.55, HALF);
      // skids
      for (const s of [-1, 1]) {
        P(G_BOX, LMAT.dark, s * 2.3, 1.0, 0.6, 0.5, 0.5, 9.6);
        P(G_BOX, LMAT.dark, s * 2.0, 2.0, 3.0, 0.35, 2.0, 0.35, 0.25);
        P(G_BOX, LMAT.dark, s * 2.0, 2.0, -2.0, 0.35, 2.0, 0.35, -0.25);
        P(G_CYL, LMAT.tire, s * 2.3, 1.0, 5.2, 1.0, 0.6, 1.0, HALF);
      }
      // rotor mast + blades
      P(G_CYL, LMAT.metalDark, 0, 8.6, 0.8, 1.2, 2.4, 1.2);
      const rot = new THREE.Group(); rot.name = 'rotor'; rot.position.set(0, 9.9, 0.8); g.add(rot);
      addPart(rot, G_CYL, LMAT.metalDark, 0, 0, 0, 2.0, 0.6, 2.0);
      for (let i = 0; i < 5; i++) addPart(rot, G_BOX, LMAT.dark, 0, 0, 0, 1.25, 0.22, 19.0, 0, i * Math.PI / 5, 0);
      // nose sensor + antenna
      P(G_SPH, LMAT.glass, 0, 3.0, 8.0, 1.2, 1.2, 1.4);
      P(G_CYL6, LMAT.dark, 0, 9.4, -4.0, 0.2, 4.0, 0.2);
      break;
    }

    // ================= BULLDOZER / WORKER =================
    case 'dozer': {
      barH = 13;
      for (const sgn of [-1, 1]) {
        P(G_BOX, LMAT.tire, sgn * 4.6, 1.9, 0, 2.6, 3.4, 13.0);
        for (let i = 0; i < 3; i++) P(G_CYL6, LMAT.metalDark, sgn * 5.9, 1.9, -4.4 + i * 4.4, 3.0, 2.2, 3.0, 0, 0, HALF);
      }
      P(G_BOX, m.body, 0, 4.4, -1.2, 6.6, 3.2, 10.4);
      P(G_BOX, m.dark, 0, 7.4, 3.4, 4.2, 3.6, 4.2);          // cab
      P(G_BOX, LMAT.glassDark, 0, 8.0, 5.6, 3.6, 1.8, 0.4, -0.2);
      P(G_BOX, LMAT.glassDark, -2.15, 8.0, 3.6, 0.35, 1.6, 3.0);
      P(G_BOX, LMAT.glassDark, 2.15, 8.0, 3.6, 0.35, 1.6, 3.0);
      P(G_BOX, m.light, 0, 9.5, 3.4, 4.6, 0.4, 4.6);         // roof
      P(G_CYL6, LMAT.metalDark, 2.0, 11.6, 1.8, 0.3, 4.0, 0.3); // exhaust stack
      P(G_BOX, LMAT.gold, 0, 6.2, -3.6, 5.2, 1.8, 4.6);      // engine cover
      P(G_CYL6, LMAT.dark, -2.4, 10.4, 3.0, 0.25, 3.6, 0.25);
      // dozer blade assembly (front, +Z)
      P(G_BOX, LMAT.metalDark, 0, 3.2, 6.6, 8.0, 3.0, 1.0, 0.25);
      P(G_BOX, LMAT.metal, 0, 1.8, 7.4, 8.6, 1.4, 0.8, 0.3);
      P(G_BOX, m.accent, 0, 4.9, 6.7, 8.2, 0.4, 0.9, 0.25);
      P(G_BOX, LMAT.metalDark, -2.6, 3.4, 5.2, 0.7, 0.7, 2.6);
      P(G_BOX, LMAT.metalDark, 2.6, 3.4, 5.2, 0.7, 0.7, 2.6);
      P(G_SPH, LMAT.light, -2.0, 5.2, 5.5, 0.7, 0.7, 0.7);
      P(G_SPH, LMAT.light, 2.0, 5.2, 5.5, 0.7, 0.7, 0.7);
      break;
    }
    // ================= BUILDINGS =================
    case 'cc': {
      barH = 54;
      // base slab with apron
      P(G_BOX, LMAT.concrete, 0, 1.1, 0, 64, 2.2, 64);
      P(G_BOX, LMAT.concreteD, 0, 2.4, 0, 52, 0.8, 52);
      P(G_BOX, LMAT.asphalt, 0, 2.85, 24, 40, 0.2, 12);
      // main block + floors
      P(G_BOX, m.body, 0, 12.5, -3, 34, 19, 28);
      P(G_BOX, m.dark, 0, 22.4, -3, 35.4, 1.0, 29.4);
      P(G_BOX, m.light, 0, 12.5, 11.2, 30, 2.2, 0.5);
      // window strips (front + sides)
      for (let f = 0; f < 3; f++) {
        P(G_BOX, LMAT.glassDark, 0, 7.4 + f * 5.0, 11.05, 27, 1.9, 0.4);
        P(G_BOX, LMAT.glassDark, -17.1, 7.4 + f * 5.0, -3, 0.4, 1.9, 21);
        P(G_BOX, LMAT.glassDark, 17.1, 7.4 + f * 5.0, -3, 0.4, 1.9, 21);
      }
      P(G_BOX, LMAT.glass, 0, 13.0, 11.2, 16, 3.2, 0.5);
      // entrance
      P(G_BOX, m.dark, 0, 7.6, 11.4, 11, 10, 2.2);
      P(G_BOX, LMAT.glass, 0, 7.0, 12.6, 8, 7.0, 0.4);
      P(G_BOX, m.light, 0, 13.6, 15.0, 16, 0.9, 6.0);
      P(G_BOX, m.dark, -7.0, 7.0, 15.0, 1.0, 12.4, 1.0);
      P(G_BOX, m.dark, 7.0, 7.0, 15.0, 1.0, 12.4, 1.0);
      // side wings
      P(G_BOX, m.mid, -19.5, 8.5, 4, 9, 11.4, 18);
      P(G_BOX, m.mid, 19.5, 8.5, 4, 9, 11.4, 18);
      P(G_BOX, LMAT.glassDark, -19.5, 9.4, 13.1, 6, 1.8, 0.4);
      P(G_BOX, LMAT.glassDark, 19.5, 9.4, 13.1, 6, 1.8, 0.4);
      P(G_BOX, m.dark, -19.5, 14.4, 4, 9.6, 0.8, 18.6);
      P(G_BOX, m.dark, 19.5, 14.4, 4, 9.6, 0.8, 18.6);
      // upper command tower + dome
      P(G_BOX, m.body, 0, 28.6, -5, 22, 11, 18);
      P(G_BOX, LMAT.glass, 0, 29.4, 4.1, 17, 2.6, 0.4);
      P(G_BOX, LMAT.glassDark, -11.1, 29.4, -5, 0.4, 2.6, 12);
      P(G_BOX, LMAT.glassDark, 11.1, 29.4, -5, 0.4, 2.6, 12);
      P(G_BOX, m.dark, 0, 34.4, -5, 23.4, 1.2, 19.4);
      P(G_SPH, m.light, 0, 36.2, -5, 12, 5.6, 12);
      P(G_CYL, LMAT.metalDark, 0, 39.6, -5, 1.4, 2.6, 1.4);
      // radar mast (rotating dish)
      P(G_CYL6, LMAT.metalDark, 10, 43, -9, 1.0, 16, 1.0);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(10, 51, -9); g.add(dish);
      addPart(dish, G_DISH, m.light, 0, 0.6, 0.4, 9.6, 2.2, 9.6, 0.8);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 2.6, 2.6, 0.4, 5.0, 0.4, 0.8);
      addPart(dish, G_SPH, LMAT.gold, 0, 4.2, 4.2, 1.4, 1.4, 1.4);
      // antenna mast + flag
      P(G_CYL6, LMAT.metalDark, -14, 34, -12, 0.7, 30, 0.7);
      P(G_BOX, m.dark, -16.5, 44, -12, 5.6, 0.4, 0.4);
      P(G_BOX, m.dark, -16.5, 41, -12, 4.0, 0.4, 0.4);
      P(G_SPH, LMAT.lightR, -14, 49.4, -12, 1.0, 1.0, 1.0);
      P(G_CYL6, LMAT.metalDark, -25, 15, 20, 0.6, 26, 0.6);
      P(G_BOX, m.body, -25, 24.4, 20, 9.0, 5.2, 0.35);
      P(G_BOX, m.light, -25, 24.4, 20.25, 9.0, 1.7, 0.3);
      P(G_BOX, m.dark, -25, 21.8, 20.25, 9.0, 0.4, 0.3);
      // helipad + crates + barriers + vents + lights
      P(G_CYL, LMAT.asphalt, 20, 3.05, 22, 16, 0.25, 16);
      P(G_RING, LMAT.white, 20, 3.2, 22, 13, 13, 13, -HALF);
      P(G_BOX, LMAT.white, 17.4, 3.22, 22, 0.9, 0.1, 5.4);
      P(G_BOX, LMAT.white, 22.6, 3.22, 22, 0.9, 0.1, 5.4);
      P(G_BOX, LMAT.white, 20, 3.22, 22, 4.4, 0.1, 0.9);
      for (let i = 0; i < 4; i++) P(G_BOX, m.dark, -27 + i * 2.2, 3.6, -22, 1.8, 1.4, 1.8);
      P(G_BOX, LMAT.metalDark, -22, 5.2, -20, 4.0, 1.4, 3.0);
      P(G_BOX, LMAT.metalDark, -17, 5.2, -20, 4.0, 1.4, 3.0);
      for (const s of [-1, 1]) { P(G_BOX, LMAT.concreteD, s * 26, 4.2, 28, 10, 2.8, 3.0); P(G_BOX, m.mid, s * 26, 6.4, 28, 10, 1.4, 3.0); }
      P(G_BOX, LMAT.dark, 26, 3.4, -26, 5.0, 2.4, 5.0);
      P(G_BOX, m.light, 26, 4.8, -26, 5.4, 0.5, 5.4);
      P(G_SPH, LMAT.light, -26, 6, 26, 1.0, 1.0, 1.0);
      P(G_SPH, LMAT.light, 26, 6, -20, 1.0, 1.0, 1.0);
      break;
    }
    case 'power': {
      barH = 38;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 50, 2.0, 48);
      P(G_BOX, LMAT.concreteD, 0, 2.2, 0, 44, 0.5, 42);
      // turbine hall
      P(G_BOX, m.body, -4, 9, 8, 32, 13, 22);
      P(G_BOX, m.dark, -4, 16.2, 8, 33.4, 1.4, 23.4);
      for (let i = 0; i < 4; i++) P(G_BOX, LMAT.glassDark, -14 + i * 6.6, 11, 19.1, 4.4, 2.6, 0.4);
      P(G_BOX, m.dark, -4, 7.2, 19.2, 12, 9, 0.8);
      P(G_BOX, m.light, -4, 15.0, 19.6, 30, 1.2, 0.4);
      for (let i = 0; i < 3; i++) P(G_BOX, LMAT.metalDark, -14 + i * 10, 17.4, 8, 5.0, 1.2, 6.0);
      // cooling towers (hyperboloid shells + inner dark)
      function tower(x, z, r, h) {
        P(G_COOL, LMAT.concrete, x, 2 + h / 2, z, r * 2, h, r * 2);
        P(G_CYL, LMAT.dark, x, 2 + h * 0.44, z, r * 1.56, h * 0.86, r * 1.56);
        P(G_CYL, LMAT.metalDark, x, 2 + h, z, r * 1.36, 1.2, r * 1.36);
        P(G_CYL, m.dark, x, 2.6, z, r * 2.1, 1.2, r * 2.1);
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P(G_BOX, m.dark, x + Math.cos(a) * r * 0.98, 2 + h * 0.5, z + Math.sin(a) * r * 0.98, 0.7, h * 0.98, 0.7); }
      }
      tower(-14, -10, 12, 28);
      tower(12, -12, 10, 22);
      // chimney
      P(G_CYL14, LMAT.concrete, 19, 20, 12, 4.2, 36, 4.2);
      P(G_CYL14, m.dark, 19, 31, 12, 4.5, 3.0, 4.5);
      P(G_CYL14, LMAT.metalDark, 19, 38.6, 12, 4.8, 1.0, 4.8);
      // transformers + insulators
      for (let i = 0; i < 2; i++) {
        const tx = -19 + i * 10, tz = 15;
        P(G_BOX, LMAT.metalDark, tx, 5, tz, 6.0, 5.0, 4.4);
        for (let k = 0; k < 3; k++) P(G_CYL6, m.light, tx - 1.8 + k * 1.8, 9.6, tz, 1.2, 4.2, 1.2);
        P(G_BOX, LMAT.metal, tx, 2.8, tz, 6.6, 0.6, 5.0);
      }
      // fence posts / lights / sign
      for (let i = 0; i < 5; i++) { P(G_CYL6, LMAT.metalDark, -23 + i * 11.5, 4, 23, 0.4, 4.0, 0.4); }
      P(G_BOX, LMAT.gold, -4, 7.5, 19.7, 4.0, 3.0, 0.3);
      P(G_SPH, LMAT.light, -23, 6.5, 22, 0.9, 0.9, 0.9);
      P(G_SPH, LMAT.light, 22, 6.5, 22, 0.9, 0.9, 0.9);
      P(G_BOX, LMAT.metalDark, 22, 4.5, -20, 3.0, 4.6, 3.0);
      break;
    }
    case 'refinery': {
      barH = 40;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 54, 2.0, 48);
      P(G_BOX, LMAT.concreteD, 0, 2.2, 0, 48, 0.5, 42);
      // storage tanks
      function tank(x, z, r, h, mat) {
        P(G_CYL14, mat, x, 2 + h / 2, z, r * 2, h, r * 2);
        P(G_CYL14, m.dark, x, 2 + h * 0.35, z, r * 2.06, h * 0.12, r * 2.06);
        P(G_CYL14, m.dark, x, 2 + h * 0.72, z, r * 2.06, h * 0.12, r * 2.06);
        P(G_CONE14, m.light, x, 2 + h + r * 0.28, z, r * 2.1, r * 0.6, r * 2.1);
        P(G_CYL6, LMAT.metalDark, x, 2 + h + r * 0.65, z, 0.8, 1.6, 0.8);
        P(G_BOX, LMAT.metalDark, x + r * 0.95, 2 + h / 2, z, 0.6, h, 0.9);     // ladder
        P(G_BOX, LMAT.metalDark, x, 2 + h + 0.5, z + r + 0.4, r * 1.4, 0.4, 0.4);
      }
      tank(-15, 6, 9.5, 14, LMAT.white);
      tank(-15, -12, 8.0, 12, LMAT.white);
      // cracking tower
      P(G_CYL14, LMAT.metal, 10, 18, -8, 8.0, 32, 8.0);
      for (const yy of [10, 17, 24, 30]) {
        P(G_CYL14, m.dark, 10, yy, -8, 8.7, 0.9, 8.7);
        P(G_TORUS, LMAT.metalDark, 10, yy, -8, 9.4, 9.4, 9.4, HALF);
      }
      P(G_CONE14, m.light, 10, 35.2, -8, 8.2, 3.0, 8.2);
      P(G_CYL6, LMAT.metalDark, 10, 37.6, -8, 1.0, 4.0, 1.0);
      // pipes
      P(G_CYL, LMAT.metal, -15, 6.5, -3, 1.6, 14, 1.6, HALF);
      P(G_CYL, LMAT.metal, -3, 6.5, -6, 1.6, 12, 1.6, HALF, 0, 0.2);
      P(G_CYL, LMAT.metal, 3, 9.5, 6, 1.6, 16, 1.6, 0, 0, HALF);
      P(G_CYL, LMAT.metal, 10, 12.5, 6, 1.6, 14, 1.6, HALF);
      P(G_CYL, LMAT.red, -15, 16.5, 6, 0.9, 12, 0.9, HALF);
      // control building
      P(G_BOX, m.body, 14, 8, 12, 18, 12, 14);
      P(G_BOX, m.dark, 14, 14.4, 12, 19.2, 1.2, 15.2);
      P(G_BOX, LMAT.glass, 14, 9.6, 19.1, 13, 2.4, 0.4);
      P(G_BOX, LMAT.glassDark, 5.1, 9.6, 12, 0.4, 2.4, 9);
      P(G_BOX, LMAT.glassDark, 22.9, 9.6, 12, 0.4, 2.4, 9);
      P(G_BOX, m.dark, 14, 5.6, 19.2, 7, 7, 0.8);
      P(G_BOX, LMAT.gold, 14, 6.4, 19.7, 4.0, 2.6, 0.3);
      // flare stack
      P(G_CYL6, LMAT.metalDark, 22, 20, -16, 1.0, 38, 1.0);
      P(G_CYL, LMAT.dark, 22, 39.4, -16, 2.2, 1.6, 2.2);
      P(G_CONE, LMAT.flame, 22, 42.6, -16, 2.8, 5.2, 2.8);
      P(G_CONE, LMAT.flameB, 22, 41.8, -16, 1.4, 2.6, 1.4);
      // pump jacks
      for (let i = 0; i < 2; i++) {
        const px = -23 + i * 46, pz = -18;
        P(G_BOX, LMAT.metalDark, px, 3.6, pz, 5.0, 2.6, 5.0);
        P(G_BOX, m.dark, px, 8.0, pz, 1.2, 9.0, 1.2, 0, 0, 0.25);
        P(G_BOX, m.light, px + 4.0, 11.6, pz, 10.0, 0.9, 1.6, 0, 0, 0.18);
        P(G_BOX, m.dark, px + 8.4, 9.2, pz, 1.4, 3.0, 1.4);
      }
      P(G_BOX, LMAT.asphalt, 0, 2.4, 20, 30, 0.2, 6);
      P(G_BOX, LMAT.white, 0, 2.56, 20, 22, 0.1, 0.5, 0, 0, 0);
      break;
    }
    case 'bank': {
      barH = 34;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 46, 2.0, 44);
      P(G_BOX, LMAT.concreteD, 0, 2.2, 0, 40, 0.5, 38);
      if (fac === 'ir') {
        // black market: stalls, containers, canopies, crates
        P(G_BOX, m.body, -8, 6, -6, 20, 10, 14);
        P(G_BOX, m.dark, -8, 11.6, -6, 21.2, 1.2, 15.2);
        P(G_BOX, LMAT.glassDark, -8, 7.4, 1.1, 15, 2.0, 0.4);
        P(G_BOX, m.dark, -8, 4.6, 1.3, 6, 5.0, 0.6);
        P(G_BOX, LMAT.gold, -8, 8.6, 1.6, 7.0, 2.4, 0.4);
        for (let i = 0; i < 3; i++) {
          const sx = 2 + i * 7, sz = 8 + (i % 2) * 4;
          P(G_CYL6, LMAT.metalDark, sx - 3, 4.5, sz, 0.4, 5.0, 0.4);
          P(G_CYL6, LMAT.metalDark, sx + 3, 4.5, sz, 0.4, 5.0, 0.4);
          P(G_BOX, i % 2 ? m.light : LMAT.red, sx, 8.0, sz, 7.6, 0.4, 6.0, 0.18, 0, 0);
          P(G_BOX, m.dark, sx, 3.8, sz, 6.0, 1.4, 4.0);
          P(G_BOX, LMAT.gold, sx - 1.2, 5.2, sz, 1.6, 1.4, 1.6);
          P(G_BOX, m.mid, sx + 1.4, 5.0, sz + 0.4, 1.8, 1.0, 1.8);
        }
        P(G_BOX, LMAT.red, -16, 6.0, 14, 10, 5.6, 5.0);
        P(G_BOX, LMAT.metal, -16, 9.0, 14, 10.4, 0.4, 5.4);
        P(G_BOX, m.mid, -3, 5.2, 15, 7, 4.0, 4.4);
        for (let i = 0; i < 6; i++) P(G_SPH, LMAT.light, -16 + i * 3.2, 9.8, 18.6, 0.7, 0.7, 0.7);
        P(G_CYL6, LMAT.metalDark, -18, 10, -14, 0.5, 14, 0.5);
        P(G_BOX, m.body, -18, 15, -12, 6.0, 3.0, 0.3);
        P(G_BOX, LMAT.gold, -18, 15, -11.8, 4.0, 1.6, 0.3);
      } else if (fac === 'us') {
        // supply depot: warehouse + crates + pallets
        P(G_BOX, m.body, -6, 9, -5, 26, 15, 18);
        P(G_BOX, m.dark, -6, 17.0, -5, 27.4, 1.4, 19.4);
        P(G_WEDGE, m.dark, -6, 17.4, 3.4, 26, 4.4, 7.6, 0);
        P(G_BOX, m.dark, -6, 7.0, 4.2, 12, 10, 0.8);
        P(G_BOX, LMAT.glassDark, 5, 10, 4.1, 6, 3.0, 0.4);
        P(G_BOX, m.light, -6, 12.6, 4.1, 25, 1.0, 0.3);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
          P(G_BOX, j ? m.light : LMAT.gold, 8 + i * 4.2, 3.6 + j * 3.2, 10 + (i % 2) * 2, 3.6, 3.0, 3.4);
          P(G_BOX, m.dark, 8 + i * 4.2, 3.6 + j * 3.2, 10 + (i % 2) * 2, 3.8, 0.3, 3.6);
        }
        P(G_BOX, LMAT.gold, 14, 4.0, 15, 8, 3.2, 4.0);
        P(G_CYL6, LMAT.metalDark, 15, 12, -16, 0.5, 20, 0.5);
        P(G_BOX, m.light, 19, 20, -16, 8.0, 5.0, 0.3);
        P(G_BOX, LMAT.red, 19, 20, -15.8, 8.0, 2.2, 0.3);
        P(G_BOX, m.dark, -18, 4.5, 10, 4, 4, 4);
      } else if (fac === 'il') {
        // tech fund: glass office + server units
        P(G_BOX, m.body, -6, 11, -4, 22, 19, 18);
        for (let f = 0; f < 5; f++) {
          P(G_BOX, LMAT.glassDark, -6, 5.4 + f * 3.4, 5.1, 19, 2.2, 0.4);
          P(G_BOX, LMAT.glassDark, -17.1, 5.4 + f * 3.4, -4, 0.4, 2.2, 14);
          P(G_BOX, LMAT.glassDark, 5.1, 5.4 + f * 3.4, -4, 0.4, 2.2, 14);
        }
        P(G_BOX, m.light, -6, 20.8, -4, 23.4, 1.0, 19.4);
        P(G_BOX, m.dark, 2, 22, -8, 6, 2.4, 6);
        P(G_CYL6, LMAT.metalDark, 4, 27, -9, 0.5, 8, 0.5);
        P(G_SPH, LMAT.lightR, 4, 31.2, -9, 0.8, 0.8, 0.8);
        for (let i = 0; i < 4; i++) {
          P(G_BOX, m.dark, 10 + (i % 2) * 5, 4.6, 4 + Math.floor(i / 2) * 6, 4.0, 5.2, 4.6);
          P(G_BOX, LMAT.glass, 10 + (i % 2) * 5, 5.0, 6.4 + Math.floor(i / 2) * 6, 3.0, 0.6, 0.3);
        }
        P(G_CYL, LMAT.white, -16, 4.5, 14, 5, 4, 5);
        P(G_BOX, LMAT.gold, -6, 12.6, 5.4, 8.0, 2.6, 0.3);
      } else if (fac === 'cn') {
        // export factory: warehouse + stacked containers
        P(G_BOX, m.body, -8, 9.5, -6, 28, 15, 18);
        P(G_BOX, m.dark, -8, 17.2, -6, 29.4, 1.4, 19.4);
        for (let i = 0; i < 3; i++) P(G_WEDGE, m.light, -17 + i * 9, 18.2, -6, 8.6, 3.0, 17, 0, HALF);
        P(G_BOX, m.dark, 4, 7.0, 3.2, 9, 10, 0.8);
        P(G_BOX, m.dark, -12, 7.0, 3.2, 9, 10, 0.8);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
          P(G_BOX, [LMAT.red, m.light, m.body, LMAT.gold, m.mid][(i + j) % 5], 8 + (i % 2) * 5, 4.0 + j * 3.0, 8 + Math.floor(i / 2) * 6.2, 4.6, 2.8, 5.8);
        }
        P(G_CYL6, LMAT.metalDark, -19, 16, -15, 2.0, 30, 2.0);
        P(G_CYL6, LMAT.red, -19, 31.4, -15, 2.3, 1.4, 2.3);
        P(G_BOX, LMAT.gold, -8, 12.2, 3.4, 9.0, 2.6, 0.3);
      } else {
        // ru energy cartel: tanks + office
        P(G_BOX, m.body, -10, 8.5, -6, 18, 13, 16);
        P(G_BOX, m.dark, -10, 15.4, -6, 19.4, 1.2, 17.4);
        for (let i = 0; i < 3; i++) P(G_BOX, LMAT.glassDark, -10, 9.0, 2.1 + 0, 0.4, 2.4, 0.4).scale.set(13 - i * 0, 2.2, 0.4);
        P(G_BOX, LMAT.glass, -10, 9.2, 2.1, 13, 2.4, 0.4);
        P(G_BOX, m.dark, -10, 5.4, 2.2, 6, 6.4, 0.8);
        P(G_CYL14, LMAT.white, 12, 8, -6, 11, 12, 11);
        P(G_CONE14, m.light, 12, 14.8, -6, 11.4, 2.6, 11.4);
        P(G_CYL14, m.dark, 12, 7, -6, 11.3, 1.0, 11.3);
        P(G_CYL14, LMAT.white, 12, 7, 8, 8, 10, 8);
        P(G_CONE14, m.light, 12, 12.6, 8, 8.4, 2.2, 8.4);
        P(G_CYL, LMAT.metal, 0, 4.4, -4, 1.6, 12, 1.6, 0, 0, HALF);
        P(G_CYL, LMAT.metal, 2, 6.0, 8, 1.6, 16, 1.6, HALF);
        P(G_BOX, LMAT.gold, -10, 10.4, 2.4, 8.0, 2.8, 0.3);
        P(G_CYL6, LMAT.metalDark, -18, 14, -14, 0.6, 18, 0.6);
        P(G_BOX, m.dark, -21, 22, -14, 5.6, 0.4, 0.4);
        P(G_BOX, m.dark, -21, 19, -14, 4.0, 0.4, 0.4);
      }
      break;
    }
    case 'barracks': {
      barH = 26;
      P(G_BOX, LMAT.concrete, 0, 0.9, 0, 48, 1.8, 36);
      P(G_BOX, LMAT.concreteD, 0, 2.0, 0, 42, 0.4, 30);
      // main hall + pitched roof
      P(G_BOX, m.body, -4, 7, -2, 36, 11, 20);
      P(G_WEDGE, m.dark, -4, 12.6, -2, 38, 4.4, 20, 0, HALF);
      P(G_BOX, m.light, -4, 13.2, -2, 37.4, 0.5, 0.6);
      for (let i = 0; i < 4; i++) P(G_BOX, LMAT.glassDark, -16 + i * 8, 8.4, 8.1, 4.4, 2.2, 0.4);
      P(G_BOX, m.dark, 2, 6.2, 8.2, 8, 8.6, 0.8);
      P(G_BOX, LMAT.glass, 2, 7.2, 8.8, 5.4, 5.4, 0.3);
      // side wing
      P(G_BOX, m.mid, 16, 6.5, 4, 10, 9, 16);
      P(G_BOX, m.dark, 16, 11.4, 4, 11.2, 1.0, 17.2);
      P(G_BOX, LMAT.glassDark, 16, 7.4, 12.1, 6, 1.8, 0.4);
      // watchtower
      P(G_BOX, LMAT.metalDark, 19, 9, -14, 5.0, 16, 5.0);
      P(G_BOX, m.body, 19, 17.6, -14, 7.2, 3.0, 7.2);
      P(G_BOX, LMAT.glassDark, 19, 17.8, -10.3, 6.0, 1.6, 0.4);
      P(G_WEDGE, m.dark, 19, 20.2, -14, 8.2, 2.2, 8.2);
      P(G_SPH, LMAT.light, 19, 22.4, -14, 0.9, 0.9, 0.9);
      // flag, sandbags, obstacle course, crates, lights
      P(G_CYL6, LMAT.metalDark, -22, 9, 12, 0.5, 16, 0.5);
      P(G_BOX, m.light, -22, 15.4, 13.6, 0.3, 4.4, 6.4);
      P(G_BOX, LMAT.gold, -22, 15.4, 13.7, 0.4, 1.5, 6.4);
      for (let i = 0; i < 4; i++) { P(G_BOX, LMAT.concreteD, 12 + i * 3.4, 2.8, 13, 3.0, 1.2, 1.6); P(G_BOX, LMAT.concreteD, 13.2 + i * 3.4, 3.8, 13, 3.0, 1.2, 1.6); }
      for (let i = 0; i < 3; i++) P(G_BOX, m.dark, -20 + i * 2.2, 3.4, -14, 1.9, 2.4, 1.9);
      P(G_BOX, LMAT.metalDark, -14, 4.2, -13, 4.0, 1.2, 2.4);
      P(G_SPH, LMAT.light, -22, 5.6, 16, 0.9, 0.9, 0.9);
      P(G_SPH, LMAT.light, 21, 5.6, 12, 0.9, 0.9, 0.9);
      break;
    }
    case 'factory': {
      barH = 34;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 60, 2.0, 48);
      P(G_BOX, LMAT.asphalt, 0, 2.2, 12, 52, 0.25, 22);
      // hall + sawtooth roof
      P(G_BOX, m.body, -2, 9.5, -4, 46, 15, 30);
      for (let i = 0; i < 3; i++) {
        P(G_WEDGE, m.light, -17.5 + i * 15.4, 20.4, -4, 15.0, 5.0, 30, 0, 0);
        P(G_BOX, LMAT.glassDark, -14.6 + i * 15.4, 19.4, 8.6, 0.5, 3.2, 10.0);
      }
      P(G_BOX, m.dark, -2, 16.8, -4, 47.4, 1.0, 31.4);
      // big roller door + windows
      P(G_BOX, m.dark, -4, 8.6, 11.2, 20, 13, 1.2);
      for (let k = 0; k < 6; k++) P(G_BOX, m.mid, -4, 3.2 + k * 2.1, 11.9, 19, 0.4, 0.4);
      P(G_BOX, LMAT.glass, -4, 15.4, 11.3, 18, 1.6, 0.4);
      for (let i = 0; i < 2; i++) P(G_BOX, LMAT.glassDark, 12 + i * 7, 10.4, 11.1, 4.6, 2.6, 0.4);
      P(G_BOX, m.light, -2, 16.6, 11.3, 42, 0.9, 0.3);
      // chimneys
      P(G_CYL14, LMAT.concrete, 20, 26, -12, 4.0, 44, 4.0);
      P(G_CYL14, m.dark, 20, 33, -12, 4.3, 3.0, 4.3);
      P(G_CYL14, LMAT.metalDark, 20, 47.8, -12, 4.4, 1.0, 4.4);
      P(G_CYL14, LMAT.concrete, 13, 22, -16, 3.2, 36, 3.2);
      P(G_CYL14, LMAT.metalDark, 13, 40.2, -16, 3.6, 0.8, 3.6);
      // gantry crane + tanks + crates + sign
      P(G_BOX, LMAT.metalDark, -20, 20, 12, 1.0, 1.0, 20);
      P(G_BOX, LMAT.metalDark, 22, 20, 12, 1.0, 1.0, 20);
      P(G_BOX, m.light, 1, 21.6, 18, 44, 1.4, 1.8);
      P(G_BOX, m.dark, 8, 19.0, 18, 3.0, 2.6, 3.0);
      P(G_CYL6, LMAT.metalDark, 8, 17.0, 18, 0.4, 3.0, 0.4);
      P(G_CYL14, LMAT.white, 22, 6.4, 8, 7, 8, 7);
      P(G_CONE14, m.light, 22, 10.8, 8, 7.2, 1.6, 7.2);
      for (let i = 0; i < 3; i++) P(G_BOX, i === 1 ? m.light : LMAT.gold, -25 + i * 2.4, 4.0, 14, 2.2, 3.4, 2.2);
      P(G_BOX, LMAT.gold, -4, 12.6, 11.5, 10.0, 2.6, 0.3);
      P(G_BOX, LMAT.metalDark, -27, 6.0, -18, 4.0, 8.0, 6.0);
      break;
    }
    case 'airfield': {
      barH = 38;
      // big apron + runway with centreline dashes and threshold markings
      P(G_BOX, LMAT.concrete, 0, 0.45, 0, 112, 0.9, 54);
      P(G_BOX, LMAT.asphalt, 0, 0.95, 0, 108, 0.25, 40);
      for (let i = -4; i <= 4; i++) P(G_BOX, LMAT.white, i * 11, 1.1, -4, 5.6, 0.1, 1.0);
      for (const sgn of [-1, 1]) {
        P(G_BOX, LMAT.white, sgn * 52, 1.1, -4, 1.4, 0.1, 20);
        for (let k = 0; k < 5; k++) P(G_BOX, LMAT.white, sgn * (49.6 - k * 1.7), 1.1, 5.4, 0.7, 0.1, 8.0);
        P(G_BOX, LMAT.gold, sgn * 50, 1.1, -14, 1.0, 0.1, 20);
      }
      P(G_BOX, LMAT.gold, 0, 1.1, 15.6, 96, 0.1, 0.9);
      P(G_BOX, LMAT.gold, 0, 1.1, -16.0, 96, 0.1, 0.9);
      // hangar with arched roof and open front (left half)
      P(G_BOX, m.body, -34, 8, -18, 30, 14, 15);
      P(G_CYL14, m.light, -34, 15, -18, 31, 13, 17, 0, 0, HALF).scale.set(15, 31, 13);
      P(G_BOX, m.dark, -34, 6.8, -10.2, 23, 12, 1.0);
      P(G_BOX, LMAT.black, -34, 6.8, -9.6, 21, 10.4, 0.6);
      P(G_BOX, LMAT.gold, -34, 13.8, -9.8, 25, 1.0, 0.6);
      P(G_BOX, m.light, -34, 16.4, -18, 8.0, 1.2, 10.0);
      // control tower (right side) with glass cab, antenna, beacon
      P(G_BOX, m.mid, 34, 12, -18, 9, 22, 9);
      P(G_BOX, m.dark, 34, 23.4, -18, 10.4, 1.4, 10.4);
      P(G_BOX, LMAT.glass, 34, 26.4, -18, 12.0, 5.2, 12.0);
      P(G_BOX, m.dark, 34, 29.4, -18, 13.0, 1.2, 13.0);
      P(G_CYL6, LMAT.metalDark, 34, 34.4, -18, 0.5, 10, 0.5);
      P(G_SPH, LMAT.lightR, 34, 39.8, -18, 1.1, 1.1, 1.1);
      P(G_BOX, LMAT.glassDark, 34, 14, -13.4, 5.0, 2.6, 0.4);
      // rotating radar
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(-6, 17, -20); g.add(dish);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, -6, 0, 1.0, 12, 1.0);
      addPart(dish, G_DISH, m.light, 0, 1.0, 0.4, 13.0, 3.0, 13.0, 0.8);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 4.0, 4.0, 0.4, 5.6, 0.4, 0.8);
      addPart(dish, G_SPH, LMAT.gold, 0, 6.4, 6.6, 1.4, 1.4, 1.4);
      // fuel tanks + truck + windsock + perimeter lights
      P(G_CYL14, LMAT.white, 46, 5.2, -8, 7.0, 7.4, 7.0);
      P(G_CONE14, m.light, 46, 9.4, -8, 7.4, 1.8, 7.4);
      P(G_CYL14, LMAT.white, 46, 5.2, 2, 6.0, 7.4, 6.0);
      P(G_CONE14, m.light, 46, 9.4, 2, 6.4, 1.6, 6.4);
      P(G_BOX, m.accent, -20, 3.6, 17, 7.0, 2.2, 3.0);
      P(G_CYL6, LMAT.tire, -22, 2.2, 17, 2.6, 1.6, 2.6, 0, 0, HALF);
      P(G_CYL6, LMAT.tire, -18, 2.2, 17, 2.6, 1.6, 2.6, 0, 0, HALF);
      P(G_CYL6, LMAT.metalDark, -48, 10, 18, 0.4, 16, 0.4);
      P(G_CONE, LMAT.orange, -48, 19.2, 19.6, 2.4, 5.0, 2.4, HALF);
      for (let i = 0; i < 7; i++) { P(G_SPH, LMAT.light, -54 + i * 18, 2.4, 25.0, 0.8, 0.8, 0.8); P(G_SPH, LMAT.light, -54 + i * 18, 2.4, -25.0, 0.8, 0.8, 0.8); }
      P(G_BOX, LMAT.metalDark, 8, 4.6, 19, 5.0, 2.8, 3.6);
      P(G_BOX, m.accent, 8, 6.4, 19, 5.2, 0.4, 3.8);
      break;
    }
    case 'super': {
      barH = 50;
      // superweapon complex: hardened silo + launcher gantry + bunker + radar + cooling
      P(G_BOX, LMAT.concrete, 0, 1.1, 0, 84, 2.2, 74);
      P(G_BOX, LMAT.concreteD, 0, 2.5, 0, 72, 0.7, 62);
      // hazard stripes around silo
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU;
        P(G_BOX, i % 2 ? LMAT.gold : LMAT.dark, Math.cos(a) * 22, 2.95, Math.sin(a) * 22, 6.0, 0.12, 2.4, 0, -a + HALF, 0);
      }
      // silo ring + open hatch
      P(G_CYL14, LMAT.concreteD, -8, 3.6, -2, 34, 2.4, 34);
      P(G_CYL14, LMAT.black, -8, 4.4, -2, 28, 1.4, 28);
      P(G_BOX, m.dark, -8, 5.6, -16, 28, 1.2, 14, -0.5);
      // big missile in silo (faction-coloured band)
      P(G_CYL14, LMAT.white, -8, 15, -2, 10, 24, 10);
      P(G_CONE14, LMAT.red, -8, 31, -2, 10, 9, 10);
      P(G_CYL14, m.accent, -8, 20, -2, 10.4, 2.4, 10.4);
      P(G_CYL14, LMAT.dark, -8, 8, -2, 11, 3.0, 11);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; P(G_BOX, m.dark, -8 + Math.cos(a) * 6.2, 8, -2 + Math.sin(a) * 6.2, 1.4, 7, 3.4, 0, -a, 0); }
      // launch gantry tower + crane arm
      P(G_BOX, LMAT.metalDark, 10, 18, -2, 5.0, 34, 5.0);
      for (let k = 0; k < 6; k++) P(G_BOX, m.mid, 10, 6 + k * 5.4, -2, 5.8, 0.8, 5.8);
      P(G_BOX, m.light, 2, 33.4, -2, 18, 1.6, 2.4);
      P(G_BOX, LMAT.dark, -4, 30.4, -2, 1.2, 5.0, 1.2);
      P(G_SPH, LMAT.lightR, 10, 36.4, -2, 1.2, 1.2, 1.2);
      // control bunker
      P(G_BOX, m.body, 24, 8.5, 14, 24, 13, 18);
      P(G_BOX, m.dark, 24, 15.6, 14, 25.4, 1.4, 19.4);
      P(G_BOX, LMAT.glassDark, 24, 10.4, 23.1, 17, 2.4, 0.5);
      P(G_BOX, LMAT.glass, 24, 12.4, 23.1, 9, 1.6, 0.5);
      P(G_BOX, m.dark, 24, 6.4, 23.2, 8, 8, 0.8);
      P(G_BOX, LMAT.gold, 24, 9.2, 23.6, 6.0, 2.4, 0.3);
      P(G_CYL6, LMAT.metalDark, 32, 24, 10, 0.6, 16, 0.6);
      P(G_BOX, m.dark, 28, 29, 10, 8, 0.4, 0.4);
      P(G_BOX, m.dark, 28, 26.4, 10, 5.6, 0.4, 0.4);
      // power/cooling units
      P(G_BOX, m.mid, -30, 7, 18, 16, 11, 14);
      P(G_BOX, m.dark, -30, 12.8, 18, 17.4, 1.2, 15.4);
      for (let k = 0; k < 3; k++) P(G_BOX, LMAT.metalDark, -35 + k * 5, 14, 18, 3.6, 1.2, 9.0);
      P(G_CYL14, LMAT.concrete, -30, 16, -22, 14, 24, 14);
      P(G_CYL14, LMAT.dark, -30, 28.4, -22, 11, 1.4, 11);
      P(G_CYL14, LMAT.metalDark, -30, 29.4, -22, 15, 0.8, 15);
      // rotating phased-array radar
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(-8, 26, 22); g.add(dish);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, -10, 0, 1.6, 20, 1.6);
      addPart(dish, G_BOX, m.light, 0, 2, 0.6, 16, 9, 1.4, 0.25);
      addPart(dish, G_BOX, LMAT.glassDark, 0, 2, 1.5, 13, 6.5, 0.4, 0.25);
      addPart(dish, G_BOX, m.accent, 0, 7.4, 0.2, 16.6, 1.4, 1.8, 0.25);
      // lights & fence posts
      for (const [lx, lz] of [[-38, 32], [38, 32], [-38, -32], [38, -32], [0, 34], [0, -34]]) P(G_SPH, LMAT.light, lx, 4.4, lz, 1.0, 1.0, 1.0);
      for (let i = 0; i < 8; i++) P(G_CYL6, LMAT.metalDark, -38 + i * 10.8, 4.4, 35, 0.4, 4.6, 0.4);
      break;
    }
    case 'turret': {
      barH = 18;
      P(G_CYL, LMAT.concrete, 0, 1.4, 0, 19, 2.8, 19);
      P(G_CYL, LMAT.concreteD, 0, 3.2, 0, 14, 1.2, 14);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; P(G_BOX, m.dark, Math.cos(a) * 8.4, 4.0, Math.sin(a) * 8.4, 3.0, 1.4, 1.8, 0, -a, 0); }
      P(G_CYL, m.dark, 0, 4.6, 0, 11, 3.0, 11);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 7.0, 0); g.add(tur);
      addPart(tur, G_BOX, m.body, 0, 2.0, -0.4, 8.4, 4.0, 8.6);
      addPart(tur, G_WEDGE, m.body, 0, 1.8, 4.4, 8.0, 3.8, 2.8);
      addPart(tur, G_BOX, m.light, 0, 4.3, -1.0, 6.4, 0.7, 6.6);
      addPart(tur, G_BOX, m.dark, 0, 2.2, 5.6, 7.0, 2.6, 1.0);
      for (const s of [-1, 1]) {
        addPart(tur, G_CYL14, LMAT.metalDark, s * 1.3, 2.4, 9.0, 1.2, 13.0, 1.2, HALF);
        addPart(tur, G_CYL, LMAT.metalDark, s * 1.3, 2.4, 15.0, 1.7, 2.2, 1.7, HALF);
        addPart(tur, G_BOX, m.mid, s * 3.6, 3.4, 0.4, 1.4, 2.0, 4.4);
      }
      addPart(tur, G_CYL6, LMAT.dark, -3.2, 5.8, -2.4, 0.28, 6.0, 0.28);
      addPart(tur, G_SPH, LMAT.lightR, 0, 4.8, -2.6, 0.8, 0.8, 0.8);
      addPart(tur, G_BOX, LMAT.metalDark, 2.4, 2.4, -4.4, 2.0, 2.0, 1.2);
      break;
    }
    case 'sam': {
      barH = 21;
      P(G_BOX, LMAT.concrete, 0, 1.2, 0, 26, 2.4, 26);
      P(G_BOX, LMAT.asphalt, 0, 2.6, 0, 20, 0.4, 20);
      P(G_BOX, m.dark, 0, 4.4, 0, 15, 3.6, 15);
      P(G_BOX, m.mid, 0, 6.4, 0, 12, 1.2, 12);
      for (const s of [-1, 1]) { P(G_BOX, LMAT.metalDark, s * 10, 3.0, 9, 2.0, 0.6, 5.0); P(G_CYL6, LMAT.metalDark, s * 10, 4.6, 10.6, 0.7, 3.4, 0.7); }
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 7.6, 0); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.5, 0, 11.0, 1.0, 11.0);
      addPart(tur, G_BOX, m.body, 0, 1.8, 0, 9.0, 2.4, 9.0);
      addPart(tur, G_BOX, m.light, 0, 3.2, -1.4, 8.0, 1.0, 5.0);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const xx = s * (1.6 + i * 2.3);
        addPart(tur, G_CYL14, LMAT.metalDark, xx, 4.6, 0.6, 2.1, 13.0, 2.1, -0.85);
        addPart(tur, G_CONE, LMAT.red, xx, 8.4, 5.6, 2.1, 2.6, 2.1, -0.85);
        addPart(tur, G_CYL, LMAT.black, xx, 8.7, 6.3, 1.6, 0.25, 1.6, -0.85);
      }
      addPart(tur, G_BOX, m.dark, 0, 5.6, 0.2, 5.0, 1.2, 3.2);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 5.6, -4.4); g.add(dish);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, -1.4, 0, 0.9, 3.0, 0.9);
      addPart(dish, G_DISH, m.light, 0, 0.6, 0.2, 7.4, 1.8, 7.4, 0.5);
      addPart(dish, G_BOX, m.dark, 0, 1.8, 1.2, 5.4, 1.6, 0.5, 0.5);
      addPart(tur, G_BOX, LMAT.glassDark, 3.2, 3.4, 3.0, 1.8, 1.2, 0.6, -0.5);
      addPart(tur, G_CYL6, LMAT.dark, -4.0, 5.0, -3.0, 0.25, 5.0, 0.25);
      break;
    }
    case 'radar': {
      barH = 28;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 30, 2.0, 30);
      P(G_BOX, LMAT.concreteD, 0, 2.2, 0, 24, 0.5, 24);
      // shelter
      P(G_BOX, m.body, -6, 6.4, 4, 12, 8.0, 12);
      P(G_BOX, m.dark, -6, 10.6, 4, 13.2, 1.0, 13.2);
      P(G_BOX, LMAT.glass, -6, 7.4, 10.1, 8, 2.2, 0.4);
      P(G_BOX, m.dark, -6, 4.8, 10.2, 4, 4.6, 0.6);
      P(G_CYL6, LMAT.metalDark, -10, 14, 6, 0.4, 8, 0.4);
      // lattice mast
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(G_CYL6, LMAT.metalDark, 8 + sx * 2.4, 13, -8 + sz * 2.4, 0.7, 22, 0.7, sz * -0.06, 0, sx * 0.06);
      for (let k = 0; k < 4; k++) {
        const yy = 6 + k * 6, w = 4.8 - k * 0.6;
        P(G_BOX, LMAT.metalDark, 8, yy, -8 + w / 2, w, 0.4, 0.4);
        P(G_BOX, LMAT.metalDark, 8, yy, -8 - w / 2, w, 0.4, 0.4);
        P(G_BOX, LMAT.metalDark, 8 + w / 2, yy, -8, 0.4, 0.4, w);
        P(G_BOX, LMAT.metalDark, 8 - w / 2, yy, -8, 0.4, 0.4, w);
        P(G_BOX, LMAT.metalDark, 8, yy + 1.5, -8, w * 0.9, 0.3, 0.3, 0, 0, 0.5);
      }
      P(G_BOX, LMAT.metalDark, 8, 24.4, -8, 6.4, 0.8, 6.4);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(8, 27.2, -8); g.add(dish);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, -0.6, 0, 1.4, 2.4, 1.4);
      addPart(dish, G_DISH, m.light, 0, 1.0, 0.4, 22, 3.6, 22, 0.85);
      addPart(dish, G_DISH, LMAT.white, 0, 1.6, 0.8, 17, 2.0, 17, 0.85);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 4.6, 5.0, 0.5, 9.0, 0.5, 0.85);
      addPart(dish, G_SPH, LMAT.gold, 0, 8.8, 9.6, 1.8, 1.8, 1.8);
      addPart(dish, G_BOX, m.dark, -9, 0.2, 0, 3.0, 2.2, 0.5);
      P(G_SPH, LMAT.lightR, 8, 31.4, -8, 0.9, 0.9, 0.9);
      P(G_CYL, LMAT.metalDark, 2, 3.2, 11, 1.4, 6, 1.4, 0, 0, HALF);
      P(G_CYL, LMAT.metalDark, -12, 3.2, -10, 1.4, 6, 1.4, 0, 0, HALF);
      break;
    }
    default:
      P(G_BOX, m.body, 0, 4, 0, 14, 8, 14);
  }
  // ---------------- detail pass: small parts that make silhouettes richer (still merged) ----------------
  {
    const D = (geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) => P(geo, mat, x, y, z, sx, sy, sz, rx, ry, rz);
    const lightW = new THREE.MeshBasicMaterial({ color: 0xffffff });
    switch (arch) {
      case 'tank':
        // commander MG shield, gunner optic, spare track links, stowage rack, smoke dischargers
        D(G_BOX, m.dark, 1.8, 5.4, -0.8, 2.0, 1.6, 2.2); D(G_BOX, LMAT.glassDark, 1.8, 6.0, 0.4, 1.2, 0.6, 0.3);
        D(G_CYL6, LMAT.metalDark, 2.6, 6.4, 1.2, 0.28, 4.4, 0.28, HALF);
        for (let i = 0; i < 4; i++) D(G_BOX, LMAT.metalDark, -6.6, 4.2, 6.4 - i * 1.2, 1.6, 0.5, 0.8);
        D(G_BOX, m.dark, 0, 7.8, -7.4, 6.0, 0.8, 2.0);
        D(G_CYL6, LMAT.metalDark, 0, 6.6, -11.0, 0.7, 2.4, 0.7, HALF);
        D(G_SPH, lightW, -4.6, 5.6, 9.8, 0.5, 0.5, 0.5); D(G_SPH, lightW, 4.6, 5.6, 9.8, 0.5, 0.5, 0.5);
        break;
      case 'apc':
        D(G_CYL14, LMAT.tire, 0, 6.4, -9.6, 3.6, 1.4, 3.6, 0, 0, HALF);
        D(G_CYL6, LMAT.metalDark, 3.6, 10.2, -5.0, 0.3, 4.6, 0.3);
        D(G_BOX, m.dark, -3.4, 7.6, 8.4, 1.6, 1.2, 1.4); D(G_BOX, m.dark, 3.4, 7.6, 8.4, 1.6, 1.2, 1.4);
        D(G_SPH, lightW, -4.4, 7.0, 9.4, 0.6, 0.6, 0.6); D(G_SPH, lightW, 4.4, 7.0, 9.4, 0.6, 0.6, 0.6);
        break;
      case 'arty':
        D(G_BOX, m.dark, 0, 9.8, 7.4, 7.0, 0.5, 2.0);
        D(G_SPH, LMAT.light, -3.2, 9.6, 9.2, 0.8, 0.8, 0.8); D(G_SPH, LMAT.light, 3.2, 9.6, 9.2, 0.8, 0.8, 0.8);
        D(G_CYL6, LMAT.metalDark, -3.8, 10.6, 4.6, 0.28, 4.4, 0.28);
        break;
      case 'aa':
        D(G_BOX, m.dark, 0, 10.4, 7.0, 7.4, 0.5, 2.0);
        D(G_CYL6, LMAT.metalDark, -3.8, 11.0, 5.0, 0.28, 4.6, 0.28);
        D(G_SPH, lightW, -3.4, 10.2, 9.0, 0.8, 0.8, 0.8); D(G_SPH, lightW, 3.4, 10.2, 9.0, 0.8, 0.8, 0.8);
        break;
      case 'fighter': case 'bomber': case 'drone':
        // nav lights (red port / green starboard), landing gear (small wheels), pitot/antenna
        D(G_SPH, new THREE.MeshBasicMaterial({ color: 0xff4a3a }), arch === 'bomber' ? -13.5 : (arch === 'drone' ? -10.2 : -12.2), 2.9, -1.0, 0.5, 0.5, 0.5);
        D(G_SPH, new THREE.MeshBasicMaterial({ color: 0x6dff8a }), arch === 'bomber' ? 13.5 : (arch === 'drone' ? 10.2 : 12.2), 2.9, -1.0, 0.5, 0.5, 0.5);
        if (arch === 'fighter') {
          D(G_BOX, LMAT.metalDark, -2.2, 1.4, 1.6, 0.4, 1.8, 0.4); D(G_BOX, LMAT.metalDark, 2.2, 1.4, 1.6, 0.4, 1.8, 0.4);
          D(G_BOX, LMAT.metalDark, 0, 1.4, 5.0, 0.4, 1.8, 0.4);
          D(G_CYL6, LMAT.tire, -2.2, 0.7, 1.6, 1.5, 0.7, 1.5, 0, 0, HALF); D(G_CYL6, LMAT.tire, 2.2, 0.7, 1.6, 1.5, 0.7, 1.5, 0, 0, HALF);
          D(G_CYL6, LMAT.tire, 0, 0.7, 5.0, 1.3, 0.7, 1.3, 0, 0, HALF);
          D(G_CYL6, LMAT.metalDark, 0, 5.0, 6.4, 0.2, 2.4, 0.2, HALF);
        } else if (arch === 'bomber') {
          D(G_BOX, LMAT.metalDark, -4.0, 2.0, 2.0, 0.5, 1.8, 0.5); D(G_BOX, LMAT.metalDark, 4.0, 2.0, 2.0, 0.5, 1.8, 0.5);
          D(G_BOX, LMAT.metalDark, 0, 1.6, 8.0, 0.5, 1.6, 0.5);
          D(G_CYL6, LMAT.tire, -4.0, 0.9, 2.0, 2.0, 0.9, 2.0, 0, 0, HALF); D(G_CYL6, LMAT.tire, 4.0, 0.9, 2.0, 2.0, 0.9, 2.0, 0, 0, HALF);
          D(G_CYL6, LMAT.tire, 0, 0.9, 8.0, 1.8, 0.9, 1.8, 0, 0, HALF);
        } else {
          D(G_BOX, LMAT.metalDark, 0, 0.9, 2.4, 0.3, 1.4, 0.3); D(G_BOX, LMAT.metalDark, 0, 0.9, -2.4, 0.3, 1.4, 0.3);
        }
        break;
      case 'heli':
        D(G_CYL6, LMAT.dark, 0, 8.0, 7.0, 0.2, 2.4, 0.2, HALF);
        D(G_BOX, LMAT.metalDark, -2.4, 2.2, 4.2, 0.3, 0.9, 1.4); D(G_BOX, LMAT.metalDark, 2.4, 2.2, 4.2, 0.3, 0.9, 1.4);
        D(G_CYL6, LMAT.metalDark, -1.8, 8.0, -3.6, 0.9, 2.0, 0.9, HALF); D(G_CYL6, LMAT.metalDark, 1.8, 8.0, -3.6, 0.9, 2.0, 0.9, HALF);
        D(G_SPH, new THREE.MeshBasicMaterial({ color: 0xff4a3a }), -5.4, 4.6, -11.8, 0.5, 0.5, 0.5);
        break;
      case 'harvester':
        D(G_SPH, LMAT.light, -3.2, 9.8, 8.8, 0.7, 0.7, 0.7); D(G_SPH, LMAT.light, 3.2, 9.8, 8.8, 0.7, 0.7, 0.7);
        D(G_CYL6, LMAT.metalDark, 3.8, 10.2, 5.6, 0.3, 4.2, 0.3);
        D(G_SPH, LMAT.orange, 0, 12.6, 7.0, 0.8, 0.8, 0.8);
        break;
      // ---------- buildings: rooftop details ----------
      case 'cc':
        D(G_BOX, LMAT.metalDark, -9, 6.6, -22, 7.0, 3.2, 5.0); D(G_BOX, m.dark, -9, 8.4, -22, 7.4, 0.6, 5.4);
        D(G_BOX, LMAT.metalDark, 10, 6.6, -24, 6.0, 3.0, 4.4);
        D(G_BOX, LMAT.metalDark, 22, 6.4, 22, 5.0, 3.0, 5.0); D(G_SPH, LMAT.light, 22, 8.4, 22, 0.8, 0.8, 0.8);
        D(G_BOX, m.dark, 0, 24.0, 12.4, 30, 0.8, 1.4);
        break;
      case 'power':
        D(G_BOX, LMAT.metalDark, -4, 18.2, 12, 6.0, 2.0, 4.0); D(G_BOX, m.dark, 6, 18.2, 12, 5.0, 2.0, 4.0);
        D(G_CYL6, LMAT.metalDark, 12, 26, 18, 0.6, 12, 0.6);
        if (fac === 'il') { for (let i = 0; i < 4; i++) D(G_BOX, LMAT.glassDark, -22 + i * 4.4, 20.4, 16, 3.6, 0.4, 6.0, 0.4); }
        if (fac === 'cn') { D(G_BOX, m.accent, -4, 10, 19.4, 9.0, 4.0, 0.3); }
        break;
      case 'refinery':
        D(G_BOX, LMAT.metalDark, 14, 15.4, 12, 8.0, 2.0, 6.0);
        D(G_CYL6, LMAT.metalDark, -4, 12, 18, 0.8, 12, 0.8);
        D(G_SPH, LMAT.lightR, -4, 18.4, 18, 0.9, 0.9, 0.9);
        break;
      case 'bank':
        D(G_BOX, LMAT.metalDark, -12, 18, -8, 6.0, 2.0, 5.0);
        D(G_CYL6, LMAT.metalDark, 14, 16, -10, 0.5, 10, 0.5);
        if (fac === 'cn') D(G_BOX, m.accent, 0, 12.4, 14.9, 26, 2.6, 0.3);
        if (fac === 'ir') D(G_BOX, m.accent, -8, 12.4, 1.6, 17, 0.8, 0.4);
        if (fac === 'ru') D(G_CYL6, m.accent, 12, 16.4, 8, 8.4, 1.2, 8.4);
        break;
      case 'barracks':
        D(G_BOX, LMAT.metalDark, -14, 16.2, -8, 6.0, 2.0, 4.4);
        D(G_BOX, LMAT.metalDark, 12, 13.4, 4, 5.0, 2.0, 4.0);
        D(G_CYL6, LMAT.metalDark, -4, 16, 6, 0.4, 8, 0.4);
        if (fac === 'il') { D(G_BOX, LMAT.glassDark, 10, 14.6, 2, 12, 0.4, 6, 0.3); }
        if (fac === 'ir') { D(G_SPH, m.light, -4, 17.2, -2, 8, 5, 8); D(G_CYL6, LMAT.metalDark, -12, 16, 4, 0.8, 12, 0.8); }
        if (fac === 'ru') { D(G_CYL14, m.mid, -10, 16.4, -2, 6.4, 4.0, 6.4); D(G_CONE14, m.accent, -10, 19.4, -2, 6.6, 3.0, 6.6); }
        if (fac === 'us') { D(G_BOX, m.light, 6, 16.0, -6, 10, 0.6, 8); D(G_CYL6, LMAT.metalDark, 10, 18, -8, 0.4, 5, 0.4); }
        break;
      case 'factory':
        D(G_BOX, LMAT.metalDark, -10, 19.4, 8, 7.0, 2.2, 5.0); D(G_BOX, LMAT.metalDark, 6, 19.4, 8, 6.0, 2.2, 5.0);
        D(G_BOX, LMAT.metalDark, 0, 20.2, -10, 14.0, 1.6, 4.0);
        if (fac === 'cn') D(G_BOX, m.accent, -4, 13.6, 11.4, 18, 2.6, 0.3);
        if (fac === 'il') { for (let i = 0; i < 3; i++) D(G_BOX, LMAT.glassDark, -14 + i * 6, 22.6, -8, 5.0, 0.4, 6.0, 0.35); }
        break;
      case 'airfield':
        D(G_BOX, LMAT.metalDark, -34, 19.0, -18, 10.0, 1.8, 5.0);
        D(G_BOX, LMAT.metalDark, 34, 14.2, -18, 4.0, 2.0, 4.0);
        break;
      case 'turret':
        D(G_BOX, LMAT.metalDark, -5.0, 5.4, -5.0, 3.0, 2.2, 3.0);
        D(G_CYL6, LMAT.metalDark, 4.6, 9.2, -3.4, 0.25, 5.0, 0.25);
        break;
      case 'sam':
        D(G_BOX, LMAT.metalDark, -7.6, 5.6, -7.6, 3.6, 2.4, 3.6);
        D(G_CYL6, LMAT.metalDark, 7.2, 10.4, -5.0, 0.28, 6.0, 0.28);
        break;
      case 'radar':
        D(G_BOX, LMAT.metalDark, -6, 11.8, 4, 8.0, 1.6, 8.0);
        D(G_BOX, LMAT.metalDark, 3.6, 3.4, -3.0, 4.0, 2.2, 4.0);
        break;
      case 'super':
        D(G_BOX, LMAT.metalDark, 24, 17.0, 14, 12.0, 1.8, 8.0);
        D(G_CYL6, LMAT.metalDark, 12, 30, 22, 0.8, 14, 0.8);
        D(G_SPH, LMAT.lightR, 12, 37.4, 22, 1.0, 1.0, 1.0);
        break;
    }
  }
  const outGroup = finalizeProto(g);
  if (arch === 'airfield') {
    // numbered parking pads 1..4 (canvas texture overlay)
    try {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
      const cx = cv.getContext('2d');
      cx.clearRect(0, 0, 512, 96);
      const pads = [-33, -11, 11, 33];
      pads.forEach((px, i) => {
        const x = 256 + px / 50 * 256 - 44, y = 8;
        cx.fillStyle = 'rgba(20,24,28,.55)'; cx.fillRect(x, y, 88, 80);
        cx.strokeStyle = '#ffd166'; cx.lineWidth = 5; cx.strokeRect(x + 3, y + 3, 82, 74);
        cx.fillStyle = '#ffe2a0'; cx.font = 'bold 54px Tahoma, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText(String(i + 1), x + 44, y + 46);
      });
      const tex = new THREE.CanvasTexture(cv);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(100, 18), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(0, 1.24, 10);
      outGroup.add(plane);
    } catch (e) {}
  }
  return { group: outGroup, barH };
}
