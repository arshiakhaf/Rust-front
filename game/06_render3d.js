/* =====================================================================
   بخش ۶: رندر سه‌بعدی (three.js) — زمین، مدل‌ها، دوربین، جلوه‌ها، مه جنگ
   ===================================================================== */
const R3 = {
  ok: false, renderer: null, scene: null, camera: null, canvas: null,
  mapGroup: null, entGroup: null, fxGroup: null,
  cam: { tx: WORLD_W / 2, tz: WORLD_H / 2, dist: 760, yaw: 0, el: 0.96, ttx: 0, ttz: 0, tdist: 760, tyaw: 0, tel: 0.96 },
  entMeshes: new Map(), rings: [], ringIdx: 0,
  particles: [], smokeParts: [], firePts: null, smokePts: null, fireGeo: null, smokeGeo: null,
  flashes: [], temps: [], waterMesh: null, fogMesh: null, fogCanvas: null,
  MAXP: 600, fogTime: 0, lastFrame: 0, frames: 0, fps: 60,
};

const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const G_CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const G_CONE = new THREE.ConeGeometry(0.5, 1, 8);
const G_CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
const G_SPH = new THREE.SphereGeometry(0.5, 8, 6);
const G_OCT = new THREE.OctahedronGeometry(0.5, 0);
const G_DODE = new THREE.DodecahedronGeometry(0.5, 0);
const G_PLANE = new THREE.PlaneGeometry(1, 1);
const G_RING = new THREE.RingGeometry(0.86, 1, 28);

const LMAT = {
  metal: new THREE.MeshLambertMaterial({ color: 0x5a616c }),
  metalDark: new THREE.MeshLambertMaterial({ color: 0x33383f }),
  dark: new THREE.MeshLambertMaterial({ color: 0x23272e }),
  tire: new THREE.MeshLambertMaterial({ color: 0x14161a }),
  glass: new THREE.MeshLambertMaterial({ color: 0x9ad4ff, emissive: 0x16303f }),
  skin: new THREE.MeshLambertMaterial({ color: 0xd6a172 }),
  gold: new THREE.MeshLambertMaterial({ color: 0xffc94a, emissive: 0x5a3a00 }),
  white: new THREE.MeshLambertMaterial({ color: 0xe9e9e9 }),
  red: new THREE.MeshLambertMaterial({ color: 0xd23c2f }),
  flame: new THREE.MeshBasicMaterial({ color: 0xff9a3a }),
  glassDark: new THREE.MeshLambertMaterial({ color: 0x30414f }),
  concrete: new THREE.MeshLambertMaterial({ color: 0x8a8c8f }),
};
const MAT_CACHE = {};
function matsFor(color) {
  let m = MAT_CACHE[color];
  if (!m) {
    m = {
      body: new THREE.MeshLambertMaterial({ color: new THREE.Color(color) }),
      dark: new THREE.MeshLambertMaterial({ color: new THREE.Color(darken(color, 0.55)) }),
      light: new THREE.MeshLambertMaterial({ color: new THREE.Color(lighten(color, 0.38)) }),
    };
    MAT_CACHE[color] = m;
  }
  return m;
}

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

// ---- geometry merging (fewer draw calls per model) ----
const MERGE_LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
const MERGE_BASIC = new THREE.MeshBasicMaterial({ vertexColors: true });
function mergeParts(meshes, basic) {
  const pos = [], norm = [], col = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of meshes) {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const p = g.attributes.position, n = g.attributes.normal;
    nm.getNormalMatrix(m.matrix);
    const c = m.material.color;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); norm.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geo, basic ? MERGE_BASIC : MERGE_LAMBERT);
}
function finalizeProto(g) {
  const merged = new THREE.Group();
  const animGroups = [], animMeshes = [], staticL = [], staticB = [];
  for (const c of g.children.slice()) {
    if (c.isGroup) animGroups.push(c);
    else if (c.name === 'prop') animMeshes.push(c);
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
  for (const am of animMeshes) merged.add(am);
  return merged;
}

// =====================================================================
// Prototype builders (all low-poly, forward = +Z)
// =====================================================================
const PROTOS = {};
function getProto(arch, color) {
  const key = arch + '|' + color;
  if (!PROTOS[key]) PROTOS[key] = buildProto(arch, color);
  return PROTOS[key];
}

function buildProto(arch, color) {
  const m = matsFor(color);
  const g = new THREE.Group();
  const P = (geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, name) => addPart(g, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, name);
  let barH = 14;
  const HALF_PI = Math.PI / 2;
  switch (arch) {
    // ---------------- infantry ----------------
    case 'inf1': case 'inf2': case 'inf3': {
      barH = 13;
      P(G_BOX, LMAT.dark, -1.05, 1.9, 0, 1.3, 3.8, 1.6);       // legs
      P(G_BOX, LMAT.dark, 1.05, 1.9, 0, 1.3, 3.8, 1.6);
      P(G_BOX, m.body, 0, 5.6, 0, 3.3, 4.2, 2.1);              // torso
      P(G_BOX, m.dark, 0, 5.7, 1.1, 2.6, 2.8, 0.5);            // vest
      P(G_SPH, LMAT.skin, 0, 8.6, 0, 2.2, 2.3, 2.2);           // head
      P(G_SPH, m.dark, 0, 9.2, -0.1, 2.6, 1.9, 2.6);           // helmet
      if (arch === 'inf1') {
        P(G_BOX, LMAT.dark, 1.9, 5.8, 2.0, 0.7, 0.7, 5.2);     // rifle
        P(G_BOX, LMAT.metalDark, 1.9, 5.6, 4.6, 0.5, 0.5, 1.6);
      } else if (arch === 'inf2') {
        P(G_CYL, LMAT.metalDark, 1.6, 7.2, 1.2, 1.2, 6.0, 1.2, HALF_PI);  // RPG tube
        P(G_CONE, LMAT.red, 1.6, 7.2, 4.6, 1.7, 2.2, 1.7, HALF_PI);
        P(G_BOX, m.light, -1.2, 6.0, -1.2, 1.8, 3.0, 1.4);     // backpack
      } else {
        P(G_BOX, LMAT.dark, 1.9, 5.8, 2.2, 0.6, 0.6, 6.0);
        P(G_BOX, LMAT.glass, 1.9, 6.7, 2.2, 0.5, 0.5, 1.6);    // scope
        P(G_BOX, m.light, 0, 6.0, -1.5, 2.4, 3.6, 1.4);        // pack
        P(G_CYL6, LMAT.dark, -1.1, 10.5, -1.4, 0.3, 5.0, 0.3); // antenna
      }
      break;
    }
    // ---------------- tank ----------------
    case 'tank': {
      barH = 16;
      P(G_BOX, LMAT.tire, -6.8, 1.9, 0, 4.0, 3.8, 21);         // tracks
      P(G_BOX, LMAT.tire, 6.8, 1.9, 0, 4.0, 3.8, 21);
      P(G_BOX, m.dark, -6.8, 4.1, 0, 4.2, 0.7, 21.4);
      P(G_BOX, m.dark, 6.8, 4.1, 0, 4.2, 0.7, 21.4);
      P(G_BOX, m.body, 0, 4.6, -0.5, 10.2, 3.4, 18.5);         // hull
      P(G_BOX, m.light, 0, 5.2, 8.2, 9.0, 2.0, 3.2, -0.32);    // glacis
      P(G_BOX, m.dark, 0, 4.2, -9.6, 9.4, 2.8, 1.2);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 6.6, -1.2); g.add(tur);
      addPart(tur, G_CYL, m.body, 0, 1.2, 0, 10.4, 2.8, 10.4);
      addPart(tur, G_BOX, m.light, 0, 2.8, -1.2, 6.2, 1.4, 5.0);
      addPart(tur, G_CYL, LMAT.metalDark, 0, 1.5, 8.6, 1.5, 14.0, 1.5, HALF_PI);   // barrel
      addPart(tur, G_CYL, LMAT.metalDark, 0, 1.5, 15.2, 2.1, 2.2, 2.1, HALF_PI);   // muzzle
      addPart(tur, G_CYL6, LMAT.dark, -2.6, 3.8, -2.4, 0.35, 5.0, 0.35);            // antenna
      addPart(tur, G_BOX, m.dark, 2.4, 3.0, 1.0, 1.6, 0.8, 2.0);
      break;
    }
    // ---------------- APC ----------------
    case 'apc': {
      barH = 14;
      for (const zz of [-6, 0, 6]) {
        P(G_CYL, LMAT.tire, -5.7, 2.6, zz, 5.2, 2.2, 5.2, 0, 0, HALF_PI);
        P(G_CYL, LMAT.tire, 5.7, 2.6, zz, 5.2, 2.2, 5.2, 0, 0, HALF_PI);
        P(G_CYL, LMAT.metalDark, -5.9, 2.6, zz, 2.4, 2.5, 2.4, 0, 0, HALF_PI);
        P(G_CYL, LMAT.metalDark, 5.9, 2.6, zz, 2.4, 2.5, 2.4, 0, 0, HALF_PI);
      }
      P(G_BOX, m.body, 0, 5.6, 0, 10.4, 4.6, 18.5);
      P(G_BOX, m.light, 0, 6.6, 8.0, 9.0, 2.6, 3.0, -0.5);
      P(G_BOX, LMAT.glass, 0, 7.2, 7.4, 7.2, 1.5, 1.2, -0.5);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 8.4, 0.5); g.add(tur);
      addPart(tur, G_CYL, m.light, 0, 0.8, 0, 4.6, 1.8, 4.6);
      addPart(tur, G_CYL, LMAT.metalDark, 0, 1.0, 4.4, 0.9, 7.5, 0.9, HALF_PI);
      break;
    }
    // ---------------- artillery (rocket launcher truck) ----------------
    case 'arty': {
      barH = 17;
      for (const zz of [-6.5, 0, 6.5]) {
        P(G_CYL, LMAT.tire, -5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
        P(G_CYL, LMAT.tire, 5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
      }
      P(G_BOX, m.dark, 0, 3.6, 0, 9.2, 1.8, 20);
      P(G_BOX, m.body, 0, 5.4, 6.8, 9.4, 4.4, 6.4);            // cab
      P(G_BOX, LMAT.glass, 0, 6.4, 9.6, 7.8, 1.7, 1.0, -0.25);
      P(G_BOX, m.dark, 0, 6.2, -4.2, 8.6, 1.6, 9.0);
      for (let i = 0; i < 6; i++) {
        const row = i < 3 ? 0 : 1, col = i % 3;
        const x = (col - 1) * 2.7, y = 7.2 + row * 2.3, z = -3.2 - row * 1.2;
        P(G_CYL, LMAT.metalDark, x, y + 2.0, z - 2.6, 1.7, 13.0, 1.7, -1.02);
        P(G_CONE, LMAT.red, x, y + 5.6, z - 8.0, 1.7, 2.2, 1.7, -1.02);
      }
      P(G_BOX, m.light, 0, 8.8, -1.0, 7.4, 1.0, 3.0, 0.5);
      break;
    }
    // ---------------- mobile AA ----------------
    case 'aa': {
      barH = 16;
      for (const zz of [-6, 0, 6]) {
        P(G_CYL, LMAT.tire, -5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
        P(G_CYL, LMAT.tire, 5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
      }
      P(G_BOX, m.dark, 0, 3.6, 0, 9.2, 1.8, 20);
      P(G_BOX, m.body, 0, 5.4, 6.6, 9.4, 4.4, 6.2);
      P(G_BOX, LMAT.glass, 0, 6.4, 9.4, 7.8, 1.7, 1.0, -0.25);
      P(G_BOX, m.dark, 0, 5.0, -3.6, 8.6, 1.6, 9.4);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 6.4, -3.6); g.add(tur);
      addPart(tur, G_BOX, m.body, 0, 1.0, 0, 6.4, 2.4, 6.4);
      addPart(tur, G_CYL, LMAT.metalDark, -2.6, 3.6, 0.5, 1.5, 9.5, 1.5, -0.9);
      addPart(tur, G_CYL, LMAT.metalDark, 2.6, 3.6, 0.5, 1.5, 9.5, 1.5, -0.9);
      addPart(tur, G_CYL, LMAT.metalDark, -2.6, 4.2, -1.8, 1.5, 9.5, 1.5, -0.9);
      addPart(tur, G_CYL, LMAT.metalDark, 2.6, 4.2, -1.8, 1.5, 9.5, 1.5, -0.9);
      addPart(tur, G_CYL, m.light, 0, 3.0, 1.0, 6.4, 0.8, 4.6, 0.9);
      addPart(tur, G_BOX, LMAT.glass, 0, 4.0, -0.4, 2.0, 1.6, 0.5, -0.9);
      break;
    }
    // ---------------- fast attack boat ----------------
    case 'boat': {
      barH = 12;
      P(G_BOX, m.body, 0, 2.2, 0, 6.0, 2.8, 17);
      P(G_CONE, m.body, 0, 2.4, 10.5, 6.2, 6.0, 3.2, HALF_PI);
      P(G_BOX, m.light, 0, 4.0, 0, 6.3, 0.6, 17.4);
      P(G_BOX, m.dark, 0, 4.6, 4.4, 5.4, 2.2, 3.4);
      P(G_BOX, LMAT.glass, 0, 5.9, 4.2, 4.2, 1.2, 2.6);
      P(G_BOX, m.light, 0, 5.0, -4.6, 5.2, 2.4, 4.4);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 6.2, 6.0); g.add(tur);
      addPart(tur, G_CYL, m.dark, 0, 0.6, 0, 3.4, 1.4, 3.4);
      addPart(tur, G_CYL, LMAT.metalDark, 0, 0.8, 3.6, 0.8, 7.5, 0.8, HALF_PI);
      P(G_CYL, LMAT.red, -1.6, 5.6, -7.0, 1.4, 3.0, 1.4);
      P(G_CYL, LMAT.red, 1.6, 5.6, -7.0, 1.4, 3.0, 1.4);
      break;
    }
    // ---------------- electronic warfare vehicle ----------------
    case 'ew': {
      barH = 18;
      for (const zz of [-6, 0, 6]) {
        P(G_CYL, LMAT.tire, -5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
        P(G_CYL, LMAT.tire, 5.0, 2.4, zz, 4.8, 2.2, 4.8, 0, 0, HALF_PI);
      }
      P(G_BOX, m.body, 0, 5.2, 0, 9.4, 5.6, 18.5);
      P(G_BOX, m.dark, 0, 6.0, 8.6, 8.6, 4.0, 1.6);
      P(G_BOX, LMAT.glass, 0, 7.2, 9.5, 7.0, 1.5, 0.5, -0.15);
      P(G_CYL6, LMAT.metalDark, 0, 11.0, -2.0, 1.2, 7.0, 1.2);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 14.8, -2.0); g.add(dish);
      addPart(dish, G_CYL, m.light, 0, 0, 0, 10.5, 1.0, 10.5, 0.55);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 1.6, 2.4, 0.35, 5.0, 0.35, 0.5);
      addPart(dish, G_SPH, LMAT.gold, 0, 3.0, 4.4, 1.4, 1.4, 1.4);
      P(G_CYL6, LMAT.dark, -3.6, 13.5, -6.0, 0.3, 12.0, 0.3);
      P(G_CYL6, LMAT.dark, 3.6, 13.5, -6.0, 0.3, 12.0, 0.3);
      P(G_BOX, m.light, 0, 8.4, -6.0, 8.6, 1.0, 4.0);
      break;
    }
    // ---------------- fighter jet ----------------
    case 'fighter': {
      barH = 12;
      P(G_CYL, m.body, 0, 2.6, 0, 2.6, 14.0, 2.6, HALF_PI);
      P(G_CONE, m.body, 0, 2.6, 9.0, 2.6, 5.0, 2.6, HALF_PI);
      P(G_CONE, LMAT.dark, 0, 2.6, -8.2, 2.4, 3.0, 2.4, -HALF_PI);
      P(G_BOX, m.light, 0, 2.7, -0.5, 17.0, 0.7, 5.2);         // main wings
      P(G_BOX, m.body, 0, 2.7, 3.0, 6.0, 0.6, 2.6);            // strakes
      P(G_BOX, m.light, 0, 2.8, -6.6, 7.4, 0.6, 2.6);          // tail plane
      P(G_BOX, m.body, -1.5, 4.8, -6.2, 0.6, 4.2, 3.2, 0.25);  // twin fins
      P(G_BOX, m.body, 1.5, 4.8, -6.2, 0.6, 4.2, 3.2, 0.25);
      P(G_SPH, LMAT.glass, 0, 3.9, 3.4, 1.9, 1.5, 3.4);
      P(G_CYL, LMAT.flame, 0, 2.6, -9.4, 1.9, 1.6, 1.9, HALF_PI);
      P(G_BOX, m.dark, -8.6, 2.7, -0.5, 0.5, 1.0, 2.2);
      P(G_BOX, m.dark, 8.6, 2.7, -0.5, 0.5, 1.0, 2.2);
      break;
    }
    // ---------------- bomber ----------------
    case 'bomber': {
      barH = 14;
      P(G_CYL, m.dark, 0, 3.6, 0, 3.8, 20.0, 3.8, HALF_PI);
      P(G_CONE, m.dark, 0, 3.6, 12.6, 3.8, 6.0, 3.8, HALF_PI);
      P(G_BOX, m.body, 0, 3.8, -0.5, 26.0, 1.0, 7.0);          // wings
      P(G_BOX, m.light, 0, 3.9, -7.6, 10.5, 0.8, 3.4);         // tail plane
      P(G_BOX, m.body, 0, 7.0, -8.0, 0.8, 5.5, 4.0);           // fin
      P(G_SPH, LMAT.glass, 0, 5.2, 7.2, 2.4, 1.6, 3.6);
      for (const xx of [-9.5, -5.5, 5.5, 9.5]) {
        P(G_CYL, LMAT.metalDark, xx, 3.0, 0.6, 2.4, 5.0, 2.4, HALF_PI);
        P(G_CYL, LMAT.flame, xx, 3.0, -2.4, 1.8, 1.2, 1.8, HALF_PI);
      }
      P(G_BOX, LMAT.red, 0, 2.2, 0, 3.0, 0.5, 9.0);
      break;
    }
    // ---------------- drone ----------------
    case 'drone': {
      barH = 9;
      P(G_CYL, m.dark, 0, 1.4, 0, 1.6, 9.0, 1.6, HALF_PI);
      P(G_CONE, m.body, 0, 1.4, 5.6, 1.6, 2.8, 1.6, HALF_PI);
      P(G_BOX, m.light, 0, 1.5, -0.6, 19.0, 0.45, 2.6);
      P(G_BOX, m.dark, -1.6, 2.6, -4.2, 0.4, 3.2, 2.2, 0, 0, -0.5);
      P(G_BOX, m.dark, 1.6, 2.6, -4.2, 0.4, 3.2, 2.2, 0, 0, 0.5);
      P(G_BOX, m.body, 0, 1.6, -4.6, 4.6, 0.5, 1.6);
      P(G_CYL, LMAT.metalDark, 0, 1.4, -5.2, 0.4, 0.4, 3.4, HALF_PI, 0, 0, 'prop');
      P(G_SPH, LMAT.glass, 0, 1.0, 3.0, 1.2, 1.0, 1.6);
      break;
    }
    // ---------------- helicopter ----------------
    case 'heli': {
      barH = 14;
      P(G_BOX, m.body, 0, 4.2, 0.5, 4.4, 4.2, 10.5);
      P(G_SPH, m.light, 0, 4.0, 5.4, 4.0, 3.6, 5.0);
      P(G_SPH, LMAT.glass, 0, 4.4, 6.6, 3.2, 2.6, 3.2);
      P(G_CYL, m.body, 0, 4.8, -7.0, 1.7, 10.0, 1.7, HALF_PI);
      P(G_BOX, m.body, 0, 6.6, -11.6, 0.5, 4.2, 2.4, 0.25);
      P(G_BOX, m.light, 0, 5.0, -11.2, 4.4, 0.4, 1.6);
      P(G_BOX, m.light, -3.8, 3.8, 1.0, 3.6, 0.6, 3.2);
      P(G_BOX, m.light, 3.8, 3.8, 1.0, 3.6, 0.6, 3.2);
      P(G_CYL, LMAT.metalDark, -4.8, 3.2, 1.4, 1.6, 4.2, 1.6, HALF_PI);
      P(G_CYL, LMAT.metalDark, 4.8, 3.2, 1.4, 1.6, 4.2, 1.6, HALF_PI);
      P(G_BOX, LMAT.dark, -2.6, 1.2, 0.4, 0.5, 0.5, 8.0);
      P(G_BOX, LMAT.dark, 2.6, 1.2, 0.4, 0.5, 0.5, 8.0);
      P(G_BOX, LMAT.dark, -2.2, 1.8, 2.0, 0.4, 1.6, 0.4);
      P(G_BOX, LMAT.dark, 2.2, 1.8, 2.0, 0.4, 1.6, 0.4);
      P(G_CYL6, LMAT.metalDark, 0, 7.0, 0.5, 0.9, 2.0, 0.9);
      const rot = new THREE.Group(); rot.name = 'rotor'; rot.position.set(0, 8.2, 0.5); g.add(rot);
      for (let i = 0; i < 4; i++) {
        addPart(rot, G_BOX, LMAT.dark, 0, 0, 0, 1.1, 0.25, 17.0, 0, i * Math.PI / 4, 0);
      }
      addPart(rot, G_CYL, LMAT.metalDark, 0, 0, 0, 1.8, 0.5, 1.8);
      break;
    }
    // ---------------- harvester truck ----------------
    case 'harvester': {
      barH = 15;
      for (const zz of [-6, 0, 6]) {
        P(G_CYL, LMAT.tire, -5.2, 2.6, zz, 5.4, 2.4, 5.4, 0, 0, HALF_PI);
        P(G_CYL, LMAT.tire, 5.2, 2.6, zz, 5.4, 2.4, 5.4, 0, 0, HALF_PI);
      }
      P(G_BOX, m.dark, 0, 3.8, 0, 9.4, 1.8, 19.5);
      P(G_BOX, m.body, 0, 6.0, 7.0, 9.2, 4.8, 5.6);
      P(G_BOX, LMAT.glass, 0, 7.2, 9.8, 7.6, 1.8, 0.8, -0.15);
      P(G_BOX, m.dark, 0, 7.0, -3.2, 10.2, 6.2, 11.5);
      P(G_BOX, m.light, 0, 10.3, -3.2, 10.6, 0.6, 11.9);
      P(G_BOX, LMAT.gold, 0, 8.0, -3.2, 8.6, 3.2, 9.6);
      P(G_BOX, LMAT.metalDark, 0, 2.6, 10.6, 9.4, 1.6, 3.0, 0.25);
      P(G_BOX, LMAT.metalDark, 0, 1.8, 12.0, 9.8, 1.0, 1.4);
      break;
    }
    // ================= buildings =================
    case 'cc': {
      barH = 52;
      P(G_BOX, LMAT.concrete, 0, 1.2, 0, 62, 2.4, 62);
      P(G_BOX, m.dark, 0, 3.0, 0, 50, 2.0, 50);
      P(G_BOX, m.body, 0, 11.5, -2, 38, 17, 34);
      P(G_BOX, m.light, 0, 23.5, -4, 24, 9, 20);
      P(G_BOX, LMAT.glass, 0, 12.5, 15.2, 26, 4.0, 0.8);
      P(G_BOX, LMAT.glass, 0, 20.5, 6.2, 20, 2.4, 0.8);
      P(G_BOX, m.dark, 0, 6.0, 15.6, 12, 9, 1.2);
      P(G_BOX, m.light, -13, 9, 12, 6, 11, 6);
      P(G_BOX, m.light, 13, 9, 12, 6, 11, 6);
      P(G_CYL6, LMAT.metalDark, 9, 36, -8, 1.0, 24, 1.0);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(9, 48, -8); g.add(dish);
      addPart(dish, G_CYL, LMAT.white, 0, 0, 0, 9.5, 1.0, 9.5, 0.7);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 2.4, 2.6, 0.4, 5.0, 0.4, 0.7);
      P(G_CYL6, LMAT.metalDark, -16, 22, -14, 0.6, 26, 0.6);
      P(G_BOX, m.light, -19, 32, -14, 6.5, 3.6, 0.3);
      P(G_BOX, m.body, -19, 32, -14, 6.5, 1.2, 0.35);
      P(G_BOX, LMAT.flame, 16, 30, 6, 1.6, 1.6, 1.6);
      break;
    }
    case 'power': {
      barH = 36;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 46, 2.0, 46);
      P(G_BOX, m.body, 0, 8, 2, 34, 12, 26);
      P(G_BOX, m.dark, 0, 14.6, 2, 36, 1.4, 28);
      P(G_BOX, LMAT.glass, 0, 9, 15.2, 22, 2.4, 0.8);
      P(G_CYL, m.light, -10, 17, -7, 15, 20, 15);
      P(G_CYL, LMAT.metalDark, -10, 27.4, -7, 16, 1.4, 16);
      P(G_CYL, m.light, 9, 15, -9, 11, 16, 11);
      P(G_CYL, LMAT.metalDark, 9, 23.2, -9, 11.8, 1.2, 11.8);
      P(G_CYL6, LMAT.metalDark, 17, 26, 8, 3.2, 24, 3.2);
      P(G_CYL6, LMAT.red, 17, 38.4, 8, 3.5, 1.0, 3.5);
      P(G_BOX, LMAT.gold, 0, 5.5, 15.4, 3.0, 3.0, 0.4);
      break;
    }
    case 'refinery': {
      barH = 40;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 52, 2.0, 48);
      P(G_CYL, LMAT.white, -12, 9, -4, 16, 16, 16);
      P(G_CYL, m.light, -12, 17.4, -4, 16.6, 1.2, 16.6);
      P(G_CYL, LMAT.metalDark, -12, 18.4, -4, 9, 1.0, 9);
      P(G_CYL, LMAT.white, -12, 9, 13, 13, 16, 13);
      P(G_CYL, m.light, -12, 17.4, 13, 13.6, 1.2, 13.6);
      P(G_BOX, m.body, 12, 10, -2, 16, 18, 20);
      P(G_BOX, m.dark, 12, 20, -2, 18, 2.0, 22);
      P(G_BOX, LMAT.glass, 12, 13, 8.2, 10, 2.4, 0.8);
      P(G_CYL, LMAT.metalDark, 16, 29, -8, 3.2, 20, 3.2);
      P(G_CONE, LMAT.flame, 16, 40.5, -8, 3.0, 4.0, 3.0);
      P(G_CYL, LMAT.metalDark, 0, 5.0, 12, 1.8, 24, 1.8, 0, 0, HALF_PI);
      P(G_CYL, LMAT.metalDark, 4, 5.0, -8, 1.8, 22, 1.8, 0, 0, HALF_PI);
      P(G_BOX, LMAT.gold, 12, 7, 9, 7, 2.2, 1.6);
      break;
    }
    case 'bank': {
      barH = 34;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 44, 2.0, 42);
      P(G_BOX, m.body, 0, 8, 0, 32, 12, 28);
      P(G_BOX, m.light, 0, 14.6, 0, 34, 1.6, 30);
      P(G_SPH, LMAT.gold, 0, 17, 0, 17, 10, 17);
      P(G_CYL, LMAT.white, -11, 9, 14.6, 2.6, 12, 2.6);
      P(G_CYL, LMAT.white, -4, 9, 14.6, 2.6, 12, 2.6);
      P(G_CYL, LMAT.white, 4, 9, 14.6, 2.6, 12, 2.6);
      P(G_CYL, LMAT.white, 11, 9, 14.6, 2.6, 12, 2.6);
      P(G_BOX, m.dark, 0, 9, 14.4, 9, 9, 1.0);
      P(G_BOX, LMAT.gold, 0, 12.4, 15.2, 7, 2.2, 0.5);
      P(G_BOX, LMAT.glass, -11, 12.5, -14.2, 6, 2.2, 0.6);
      P(G_BOX, LMAT.glass, 11, 12.5, -14.2, 6, 2.2, 0.6);
      break;
    }
    case 'barracks': {
      barH = 24;
      P(G_BOX, LMAT.concrete, 0, 0.9, 0, 46, 1.8, 34);
      P(G_BOX, m.body, 0, 6.5, 0, 38, 11, 22);
      P(G_BOX, m.dark, 0, 12.6, 0, 40, 1.6, 24);
      P(G_BOX, m.light, -12, 15.0, 0, 12, 4.4, 18);
      P(G_BOX, m.light, 12, 15.0, 0, 12, 4.4, 18);
      P(G_BOX, m.dark, 0, 5.5, 11.4, 8, 9, 1.0);
      P(G_BOX, LMAT.glass, -12, 8, 11.2, 5, 2.2, 0.5);
      P(G_BOX, LMAT.glass, 12, 8, 11.2, 5, 2.2, 0.5);
      P(G_CYL6, LMAT.metalDark, 17, 20, -10, 0.6, 16, 0.6);
      P(G_BOX, m.light, 20.5, 26, -10, 6.5, 3.4, 0.3);
      P(G_BOX, LMAT.concrete, -14, 2.8, 15, 9, 2.2, 4.4);
      P(G_BOX, LMAT.concrete, 14, 2.8, 15, 9, 2.2, 4.4);
      break;
    }
    case 'factory': {
      barH = 32;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 58, 2.0, 46);
      P(G_BOX, m.body, 0, 9.5, 0, 46, 15, 32);
      P(G_BOX, m.dark, 0, 17.6, 0, 48, 1.8, 34);
      P(G_BOX, m.light, -15, 20.5, 0, 14, 4.6, 30);
      P(G_BOX, m.light, 0, 20.5, 0, 14, 4.6, 30);
      P(G_BOX, m.light, 15, 20.5, 0, 14, 4.6, 30);
      P(G_BOX, m.dark, 0, 7.0, 16.2, 16, 11, 1.0);
      P(G_BOX, LMAT.glass, -16, 10, 16.2, 6, 2.4, 0.6);
      P(G_BOX, LMAT.glass, 16, 10, 16.2, 6, 2.4, 0.6);
      P(G_CYL6, LMAT.metalDark, -20, 27, -12, 3.6, 26, 3.6);
      P(G_CYL6, LMAT.red, -20, 40.4, -12, 4.0, 1.2, 4.0);
      P(G_BOX, LMAT.metalDark, 8, 22, -10, 18, 1.2, 1.2);
      P(G_BOX, m.light, 8, 20, 6, 4, 1.0, 8);
      P(G_BOX, LMAT.gold, 19, 4.5, 17, 5, 3, 2);
      break;
    }
    case 'airfield': {
      barH = 34;
      P(G_BOX, LMAT.dark, 0, 0.6, 0, 74, 0.7, 30);
      for (let i = -3; i <= 3; i++) P(G_BOX, LMAT.white, i * 10, 1.05, 0, 4.6, 0.2, 1.2);
      P(G_BOX, LMAT.white, -30, 1.05, 11, 8, 0.2, 0.9);
      P(G_BOX, LMAT.white, 30, 1.05, -11, 8, 0.2, 0.9);
      P(G_BOX, m.body, -22, 12, -12, 9, 24, 9);
      P(G_BOX, LMAT.glass, -22, 25, -12, 10.4, 4.0, 10.4);
      P(G_BOX, m.dark, -22, 28, -12, 11, 1.2, 11);
      P(G_CYL6, LMAT.metalDark, -22, 36, -12, 0.5, 12, 0.5);
      P(G_BOX, m.body, 16, 7, -14, 26, 12, 16);
      P(G_CYL, m.light, 16, 13, -14, 27, 10, 17, HALF_PI, 0, 0).scale.set(27, 10, 8);
      P(G_BOX, m.dark, 16, 5.5, -5.8, 16, 9, 0.8);
      P(G_BOX, LMAT.gold, 2, 3.2, 12, 2.6, 4.4, 2.6);
      P(G_CYL6, LMAT.metalDark, 2, 7, 12, 0.35, 8, 0.35);
      P(G_BOX, m.light, 4.4, 10.2, 12, 4.0, 1.8, 0.3);
      break;
    }
    case 'turret': {
      barH = 17;
      P(G_CYL, LMAT.concrete, 0, 1.4, 0, 17, 2.8, 17);
      P(G_CYL, m.dark, 0, 4.2, 0, 11, 3.2, 11);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 6.4, 0); g.add(tur);
      addPart(tur, G_BOX, m.body, 0, 2.2, 0, 8.0, 4.4, 9.0);
      addPart(tur, G_BOX, m.light, 0, 4.8, -0.6, 6.0, 1.2, 6.4);
      addPart(tur, G_CYL, LMAT.metalDark, -1.2, 2.6, 7.4, 1.3, 12.5, 1.3, HALF_PI);
      addPart(tur, G_CYL, LMAT.metalDark, 1.2, 2.6, 7.4, 1.3, 12.5, 1.3, HALF_PI);
      addPart(tur, G_BOX, m.dark, 0, 2.6, 5.2, 6.6, 3.0, 1.0);
      break;
    }
    case 'sam': {
      barH = 20;
      P(G_BOX, LMAT.concrete, 0, 1.2, 0, 24, 2.4, 24);
      P(G_BOX, m.dark, 0, 4.6, 0, 15, 4.4, 15);
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 8.0, 0); g.add(tur);
      addPart(tur, G_BOX, m.body, 0, 1.4, 0, 10, 2.8, 10);
      for (const xx of [-2.2, 2.2]) for (const yy of [0, 2.6]) {
        addPart(tur, G_CYL, LMAT.metalDark, xx, 3.2 + yy, 1.0, 1.8, 11.0, 1.8, -0.85);
        addPart(tur, G_CONE, LMAT.red, xx, 7.6 + yy, 5.2, 1.8, 2.4, 1.8, -0.85);
      }
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 6.4, -3.6); g.add(dish);
      addPart(dish, G_CYL, m.light, 0, 0, 0, 6.4, 0.8, 6.4, 0.6);
      break;
    }
    case 'radar': {
      barH = 26;
      P(G_BOX, LMAT.concrete, 0, 1.0, 0, 28, 2.0, 28);
      P(G_BOX, m.body, 0, 5.0, 0, 16, 8, 16);
      P(G_BOX, LMAT.glass, 0, 6.0, 8.2, 10, 2.4, 0.6);
      P(G_BOX, m.dark, 0, 9.6, 0, 18, 1.4, 18);
      P(G_CYL, LMAT.metalDark, 0, 13.5, 0, 4.0, 8.0, 4.0);
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 18.0, 0); g.add(dish);
      addPart(dish, G_CYL, m.light, 0, 0, 0, 21, 1.6, 21, 0.85);
      addPart(dish, G_CYL, LMAT.white, 0, 1.2, 0, 17, 1.0, 17, 0.85);
      addPart(dish, G_CYL6, LMAT.metalDark, 0, 4.4, 5.6, 0.5, 9.0, 0.5, 0.85);
      addPart(dish, G_SPH, LMAT.gold, 0, 8.6, 10.4, 1.6, 1.6, 1.6);
      break;
    }
    default:
      P(G_BOX, m.body, 0, 4, 0, 14, 8, 14);
  }
  return { group: finalizeProto(g), barH };
}

// =====================================================================
// Init
// =====================================================================
function init3D() {
  const canvas = document.getElementById('gl');
  if (typeof THREE === 'undefined') return false;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance', alpha: false });
  } catch (e) { return false; }
  if (!renderer || !renderer.getContext()) return false;
  R3.renderer = renderer; R3.canvas = canvas;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1219);
  R3.scene = scene;
  const cam = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 2, 5000);
  R3.camera = cam;
  scene.add(cam);
  const hemi = new THREE.HemisphereLight(0xe6f0ff, 0x5a4632, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.25);
  sun.position.set(-500, 900, 400);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x8fb6e0, 0.35);
  fill.position.set(600, 300, -400);
  scene.add(fill);
  R3.mapGroup = new THREE.Group(); scene.add(R3.mapGroup);
  R3.entGroup = new THREE.Group(); scene.add(R3.entGroup);
  R3.fxGroup = new THREE.Group(); scene.add(R3.fxGroup);

  // particles
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(R3.MAXP * 3), 3));
  fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(R3.MAXP * 3), 3));
  fg.setDrawRange(0, 0);
  R3.fireGeo = fg;
  R3.firePts = new THREE.Points(fg, new THREE.PointsMaterial({ size: 5.5, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  R3.firePts.frustumCulled = false; R3.fxGroup.add(R3.firePts);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(R3.MAXP * 3), 3));
  sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(R3.MAXP * 3), 3));
  sg.setDrawRange(0, 0);
  R3.smokeGeo = sg;
  R3.smokePts = new THREE.Points(sg, new THREE.PointsMaterial({ size: 9.0, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
  R3.smokePts.frustumCulled = false; R3.fxGroup.add(R3.smokePts);

  // selection rings pool
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9df2a8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  R3.ringMats = [ringMat, ringMat2];
  for (let i = 0; i < 28; i++) {
    const r = new THREE.Mesh(G_RING, ringMat);
    r.rotation.x = -Math.PI / 2; r.visible = false; r.renderOrder = 3; r.frustumCulled = false;
    R3.fxGroup.add(r); R3.rings.push(r);
  }
  R3.ok = true;
  resize3D();
  return true;
}

function resize3D() {
  if (!R3.ok) return;
  const w = window.innerWidth, h = window.innerHeight;
  R3.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  R3.renderer.setSize(w, h, false);
  R3.camera.aspect = w / h;
  R3.camera.updateProjectionMatrix();
}

function clearGroup(g) {
  while (g.children.length) {
    const c = g.children.pop();
    // geometry/materials are shared; only dispose InstancedMesh instance buffers
    if (c.isInstancedMesh) { try { c.dispose(); } catch (e) {} }
    if (c.children && c.children.length) clearGroup(c);
  }
}

// =====================================================================
// World building (terrain, water, decor, fog)
// =====================================================================
function buildWorld(M) {
  clearGroup(R3.mapGroup);
  clearGroup(R3.entGroup);
  clearGroup(R3.fxGroup);
  R3.entMeshes.clear();
  R3.particles.length = 0; R3.smokeParts.length = 0; R3.flashes.length = 0; R3.temps.length = 0;
  R3.rings.forEach(r => { R3.fxGroup.add(r); r.visible = false; });
  R3.fxGroup.add(R3.firePts); R3.fxGroup.add(R3.smokePts);
  const th = M.theme;
  R3.scene.background = new THREE.Color(th.sky);
  R3.scene.fog = new THREE.Fog(th.fog, 1400, 3400);

  // --- terrain mesh ---
  const seg = 80, segZ = 60;
  const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_H, seg, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + WORLD_W / 2, wz = pos.getZ(i) + WORLD_H / 2;
    const h = M.heightAt(wx, wz);
    pos.setY(i, h);
    const ci = cellX(wx), cj = cellZ(wz), k = idxOf(ci, cj);
    const t = M.terr[k];
    const n = hash2(ci, cj, 3);
    let r, g, b;
    if (t === 1) { r = 0.12; g = 0.30; b = 0.42; }
    else if (t === 2) { const f = 0.85 + n * 0.35; r = th.rock[0] * f; g = th.rock[1] * f; b = th.rock[2] * f; }
    else if (t === 3) { const f = 0.9 + n * 0.2; r = th.road[0] * f; g = th.road[1] * f; b = th.road[2] * f; }
    else if (t === 4) { const f = 0.88 + n * 0.24; r = th.urban[0] * f; g = th.urban[1] * f; b = th.urban[2] * f; }
    else {
      const mix = n;
      const hf = 0.86 + clamp((h - 1.5) / 8, 0, 1) * 0.3;
      r = lerp(th.ground[0], th.ground2[0], mix) * hf;
      g = lerp(th.ground[1], th.ground2[1], mix) * hf;
      b = lerp(th.ground[2], th.ground2[2], mix) * hf;
    }
    cols[i * 3] = s2l(clamp(r, 0, 1)); cols[i * 3 + 1] = s2l(clamp(g, 0, 1)); cols[i * 3 + 2] = s2l(clamp(b, 0, 1));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  R3.mapGroup.add(terrain);

  // --- water ---
  const wgeo = new THREE.PlaneGeometry(6000, 6000);
  wgeo.rotateX(-Math.PI / 2);
  const wmat = new THREE.MeshPhongMaterial({ color: th.water, transparent: true, opacity: 0.82, shininess: 90, specular: 0x9fd0ff });
  const water = new THREE.Mesh(wgeo, wmat);
  water.position.set(WORLD_W / 2, WATER_Y, WORLD_H / 2);
  R3.mapGroup.add(water);
  R3.waterMesh = water;

  // --- trees (instanced) ---
  const dummy = new THREE.Object3D();
  const trees = M.decor.trees;
  const normal = trees.filter(t => !t.palm), palms = trees.filter(t => t.palm);
  function addTreeSet(list, palm) {
    if (!list.length) return;
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 1, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: palm ? 0x8a6a42 : 0x5a4228 });
    const leafGeo = palm ? new THREE.ConeGeometry(0.5, 1, 7) : new THREE.ConeGeometry(0.5, 1, 6);
    const leafMat = new THREE.MeshLambertMaterial({ color: th.tree });
    const leafMat2 = new THREE.MeshLambertMaterial({ color: th.tree2 });
    const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, list.length);
    const leafIM2 = new THREE.InstancedMesh(leafGeo, leafMat2, list.length);
    list.forEach((t, i) => {
      const y = M.heightAt(t.x, t.z);
      const s = t.s;
      const th0 = palm ? 9 * s : 4.4 * s;
      dummy.position.set(t.x, y + th0 / 2, t.z); dummy.rotation.set(0, hash2(i, 1, 9) * 6, 0);
      dummy.scale.set(palm ? 1.0 * s : 1.4 * s, th0, palm ? 1.0 * s : 1.4 * s);
      dummy.updateMatrix(); trunkIM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, y + th0 + (palm ? 1.0 * s : 4.2 * s), t.z);
      dummy.scale.set(palm ? 9.5 * s : 5.2 * s, palm ? 2.4 * s : 9.0 * s, palm ? 9.5 * s : 5.2 * s);
      dummy.updateMatrix();
      if (i % 3 === 0) { leafIM2.setMatrixAt(i, dummy.matrix); leafIM.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
      else { leafIM.setMatrixAt(i, dummy.matrix); leafIM2.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
    });
    trunkIM.instanceMatrix.needsUpdate = true; leafIM.instanceMatrix.needsUpdate = true; leafIM2.instanceMatrix.needsUpdate = true;
    R3.mapGroup.add(trunkIM, leafIM, leafIM2);
  }
  addTreeSet(normal, false); addTreeSet(palms, true);

  // --- scattered rocks ---
  if (M.decor.rocks.length) {
    const rim = new THREE.InstancedMesh(G_DODE, new THREE.MeshLambertMaterial({ color: new THREE.Color(th.rock[0] * 0.9, th.rock[1] * 0.9, th.rock[2] * 0.9) }), M.decor.rocks.length);
    M.decor.rocks.forEach((r, i) => {
      dummy.position.set(r.x, M.heightAt(r.x, r.z) + r.s * 1.2, r.z);
      dummy.rotation.set(r.s * 3, r.s * 5, r.s * 2);
      dummy.scale.set(r.s * 3.2, r.s * 2.6, r.s * 3.0);
      dummy.updateMatrix(); rim.setMatrixAt(i, dummy.matrix);
    });
    rim.instanceMatrix.needsUpdate = true; R3.mapGroup.add(rim);
  }
  // --- urban blocks ---
  if (M.decor.blocks.length) {
    const bmat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const bim = new THREE.InstancedMesh(G_BOX, bmat, M.decor.blocks.length);
    const col = new THREE.Color();
    M.decor.blocks.forEach((b, i) => {
      const h = b.ruined ? b.h * 0.45 : b.h;
      dummy.position.set(b.x, M.heightAt(b.x, b.z) + h / 2, b.z);
      dummy.rotation.set(b.ruined ? (hash2(i, 2, 5) - 0.5) * 0.3 : 0, hash2(i, 4, 7) * 0.4, b.ruined ? (hash2(i, 3, 5) - 0.5) * 0.3 : 0);
      dummy.scale.set(b.w, h, b.w * 0.82);
      dummy.updateMatrix(); bim.setMatrixAt(i, dummy.matrix);
      const shade = 0.42 + hash2(i, 8, 2) * 0.3;
      col.setRGB(shade * 1.04, shade * 0.98, shade * 0.9, THREE.SRGBColorSpace);
      bim.setColorAt(i, col);
    });
    bim.instanceMatrix.needsUpdate = true; if (bim.instanceColor) bim.instanceColor.needsUpdate = true;
    R3.mapGroup.add(bim);
  }
  // --- ore crystals ---
  const oreMat = new THREE.MeshLambertMaterial({ color: 0xffc94a, emissive: 0x4a3000 });
  for (const o of M.ores) {
    const grp = new THREE.Group();
    grp.position.set(o.x, M.heightAt(o.x, o.z), o.z);
    for (const c of o.crystals) {
      const cm = new THREE.Mesh(G_OCT, oreMat);
      cm.position.set(c.x - o.x, 1.4 + c.s * 1.2, c.z - o.z);
      cm.scale.set(c.s * 2.6, c.s * 4.2, c.s * 2.6);
      cm.rotation.y = c.s * 3;
      grp.add(cm);
    }
    grp.userData.ore = o;
    R3.mapGroup.add(grp);
    o._grp = grp;
  }
  // --- oil derricks ---
  const oilProto = buildDerrick();
  for (const o of M.oils) {
    const g = oilProto.clone();
    g.position.set(o.x, M.heightAt(o.x, o.z), o.z);
    g.rotation.y = hash2(Math.round(o.x), Math.round(o.z), 5) * 3;
    R3.mapGroup.add(g);
  }
  // --- fog of war plane ---
  if (!S.fogCanvas) {
    S.fogCanvas = document.createElement('canvas'); S.fogCanvas.width = FOGC; S.fogCanvas.height = FOGR;
    S.fogCtx = S.fogCanvas.getContext('2d');
  }
  S.fogTex = new THREE.CanvasTexture(S.fogCanvas);
  S.fogTex.magFilter = THREE.LinearFilter; S.fogTex.minFilter = THREE.LinearFilter;
  const fgeo = new THREE.PlaneGeometry(WORLD_W, WORLD_H);
  fgeo.rotateX(-Math.PI / 2);
  const fmat = new THREE.MeshBasicMaterial({ map: S.fogTex, transparent: true, depthWrite: false });
  const fmesh = new THREE.Mesh(fgeo, fmat);
  fmesh.position.set(WORLD_W / 2, 46, WORLD_H / 2);
  fmesh.renderOrder = 20;
  R3.mapGroup.add(fmesh);
  R3.fogMesh = fmesh;
  if (S.M) updateFogCanvas();
  // reset camera to local base
  const lp = S.players[S.localPlayer];
  if (lp) {
    R3.cam.tx = lp.startX; R3.cam.tz = lp.startZ; R3.cam.ttx = lp.startX; R3.cam.ttz = lp.startZ;
    R3.cam.dist = 620; R3.cam.tdist = 620; R3.cam.yaw = 0; R3.cam.tyaw = 0; R3.cam.el = 0.98; R3.cam.tel = 0.98;
  }
  updateCamera(1, true);
}

function buildDerrick() {
  const g = new THREE.Group();
  const m = LMAT.metalDark, m2 = LMAT.metal;
  addPart(g, G_BOX, LMAT.concrete, 0, 0.7, 0, 16, 1.4, 16);
  for (const xx of [-3.2, 3.2]) for (const zz of [-3.2, 3.2]) {
    addPart(g, G_CYL6, m, xx, 8, zz, 0.8, 14, 0.8, zz * 0.03, 0, -xx * 0.03);
  }
  addPart(g, G_BOX, m2, 0, 15.2, 0, 9, 1.0, 9);
  addPart(g, G_CONE4, m2, 0, 22, 0, 7, 13, 7);
  addPart(g, G_CYL6, m, 0, 29, 0, 1.0, 4, 1.0);
  addPart(g, G_BOX, LMAT.red, 6, 6, 0, 6, 2.4, 3.2);
  addPart(g, G_BOX, m2, 9, 4, 0, 1.6, 5, 1.6);
  addPart(g, G_CYL6, m, 9, 8, 0, 1.0, 7, 1.0);
  addPart(g, G_BOX, m2, 9, 12, 1.6, 2.4, 1.0, 4.4);
  addPart(g, G_CYL, m, 0, 2, 6, 2.4, 6, 2.4, Math.PI / 2);
  return g;
}

// =====================================================================
// Camera
// =====================================================================
function updateCamera(dt, instant) {
  const c = R3.cam;
  const k = instant ? 1 : Math.min(1, dt * 10);
  c.tx += (c.ttx - c.tx) * k; c.tz += (c.ttz - c.tz) * k;
  c.dist += (c.tdist - c.dist) * k; c.yaw += (c.tyaw - c.yaw) * k; c.el += (c.tel - c.el) * k;
  c.ttx = clamp(c.ttx, 0, WORLD_W); c.ttz = clamp(c.ttz, 0, WORLD_H);
  c.tdist = clamp(c.tdist, 170, 1500); c.tel = clamp(c.tel, 0.5, 1.38);
  const ce = Math.cos(c.el) * c.dist, se = Math.sin(c.el) * c.dist;
  let sx = 0, sz = 0, sy = 0;
  if (S.shake > 0) { sx = (Math.random() - 0.5) * S.shake * 14; sy = (Math.random() - 0.5) * S.shake * 10; sz = (Math.random() - 0.5) * S.shake * 14; }
  R3.camera.position.set(c.tx + Math.sin(c.yaw) * ce + sx, se + sy, c.tz + Math.cos(c.yaw) * ce + sz);
  R3.camera.lookAt(c.tx + sx * 0.3, 0, c.tz + sz * 0.3);
}
function camPanByScreen(dx, dy) {
  const c = R3.cam;
  const k = (c.dist * 1.55) / window.innerHeight;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  c.ttx += rx * (-dx) * k + fx * dy * k;
  c.ttz += rz * (-dx) * k + fz * dy * k;
  c.ttx = clamp(c.ttx, 0, WORLD_W); c.ttz = clamp(c.ttz, 0, WORLD_H);
}
function camZoomAt(sx, sy, factor) {
  const c = R3.cam;
  const before = screenToGround(sx, sy, true);
  c.tdist = clamp(c.tdist * factor, 170, 1500);
  const after = screenToGround(sx, sy, true);
  if (before && after) {
    c.ttx += (before.x - after.x) * 0.85; c.ttz += (before.z - after.z) * 0.85;
    c.ttx = clamp(c.ttx, 0, WORLD_W); c.ttz = clamp(c.ttz, 0, WORLD_H);
  }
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
// Particles, flashes, temporary visuals
// =====================================================================
function spawnParticles(x, y, z, n, speed, color, life, up, kind) {
  const arr = kind === 'smoke' ? R3.smokeParts : R3.particles;
  const cap = kind === 'smoke' ? 220 : 420;
  for (let i = 0; i < n; i++) {
    if (arr.length >= cap) arr.shift();
    const a = Math.random() * TAU, e = Math.random() * Math.PI * 0.5;
    const sp = speed * (0.3 + Math.random() * 0.7);
    arr.push({
      x, y, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.abs(Math.sin(e)) * sp * (up || 1) + (kind === 'smoke' ? 2.5 : 0), vz: Math.sin(a) * Math.cos(e) * sp,
      life: life * (0.6 + Math.random() * 0.6), max: life, r: color[0], g: color[1], b: color[2], grav: kind === 'smoke' ? 1.0 : 9,
    });
  }
}
function addFlash(x, y, z, r, color) {
  const mat = new THREE.MeshBasicMaterial({ color: color || 0xffb04a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.Mesh(G_SPH, mat);
  mesh.position.set(x, y, z); mesh.scale.set(r, r, r);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 0.32, r });
  if (R3.flashes.length > 14) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}
function addTempJet(x, z, color, bomber) {
  const proto = getProto(bomber ? 'bomber' : 'fighter', color || '#ffffff');
  const grp = proto.group.clone();
  const ang = Math.random() * TAU;
  const sx = x - Math.cos(ang) * 700, sz = z - Math.sin(ang) * 700;
  grp.position.set(sx, 62, sz);
  grp.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
  grp.scale.setScalar(1.5);
  R3.fxGroup.add(grp);
  R3.temps.push({ mesh: grp, t: 0, dur: 2.6, sx, sz, ex: x + Math.cos(ang) * 380, ez: z + Math.sin(ang) * 380, kind: 'jet' });
}
function addTempMissile(x, z, ttl) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc56b });
  const grp = new THREE.Group();
  addPart(grp, G_CYL, mat, 0, 0, 0, 2.4, 12, 2.4, Math.PI / 2);
  addPart(grp, G_CONE, LMAT.red, 0, 0, 7, 2.4, 4, 2.4, Math.PI / 2);
  addPart(grp, G_CYL, LMAT.flame, 0, 0, -8, 1.8, 6, 1.8, Math.PI / 2);
  grp.position.set(x, 130, z);
  R3.fxGroup.add(grp);
  R3.temps.push({ mesh: grp, t: 0, dur: ttl || 0.5, kind: 'missile' });
}
function addPulseRing(x, z, r, color, y) {
  const mat = new THREE.MeshBasicMaterial({ color: color || 0xffc56b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(G_RING, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, (y !== undefined ? y : S.M ? S.M.heightAt(x, z) : 1) + 0.6, z);
  mesh.scale.setScalar(2);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 0.9, r, ring: true, color });
  if (R3.flashes.length > 14) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}
function addDomeFx(x, z, r) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x7fd7ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: false });
  const mesh = new THREE.Mesh(G_SPH, mat);
  mesh.position.set(x, (S.M ? S.M.heightAt(x, z) : 1) + 2, z);
  mesh.scale.set(r * 2, r * 1.2, r * 2);
  R3.fxGroup.add(mesh);
  R3.flashes.push({ mesh, t: 0, dur: 1.4, r: r * 2, dome: true });
  if (R3.flashes.length > 14) { const f = R3.flashes.shift(); R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); }
}

function consumeFx() {
  if (!R3.ok) { S.fx.length = 0; return; }
  for (const e of S.fx) {
    switch (e.type) {
      case 'explode': {
        const s = e.s || 1;
        addFlash(e.x, e.y, e.z, 5 * s, 0xffb04a);
        spawnParticles(e.x, e.y, e.z, Math.round(12 * s), 14 * s, [1.0, 0.55, 0.18], 0.6, 1.2);
        spawnParticles(e.x, e.y, e.z, Math.round(6 * s), 8 * s, [1.0, 0.9, 0.5], 0.4, 1.0);
        spawnParticles(e.x, e.y + 1, e.z, Math.round(8 * s), 4 * s, [0.25, 0.24, 0.24], 1.8, 1.6, 'smoke');
        break;
      }
      case 'muzzle': {
        spawnParticles(e.x, e.y, e.z, e.kind === 'bullet' ? 2 : 4, 7, [1.0, 0.8, 0.35], 0.16, 0.6);
        break;
      }
      case 'hit': {
        spawnParticles(e.x, e.y, e.z, 4, 9, [1.0, 0.7, 0.3], 0.25, 0.8);
        break;
      }
      case 'smoke': {
        spawnParticles(e.x, e.y + 1, e.z, 10, 5, [0.3, 0.29, 0.28], 2.0, 1.6, 'smoke');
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
      case 'ping': {
        addPulseRing(e.x, e.z, e.r || 100, 0xff7b4a, e.y - 1);
        break;
      }
      case 'ring': {
        addPulseRing(e.x, e.z, e.r || 100, 0xffc56b);
        break;
      }
      case 'dome': {
        addDomeFx(e.x, e.z, e.r || 120);
        break;
      }
      case 'airstrike': {
        addTempJet(e.x, e.z, e.color, false);
        addTempJet(e.x + 60, e.z - 40, e.color, false);
        break;
      }
      case 'missileStrike': {
        addTempMissile(e.x, e.z, 0.42);
        addPulseRing(e.x, e.z, 60, 0xff5a3a);
        break;
      }
    }
  }
  S.fx.length = 0;
}

// =====================================================================
// Entity mesh sync
// =====================================================================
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

function createEntityMesh(e) {
  const p = S.players[e.team];
  const color = p ? p.color : '#cccccc';
  const proto = getProto(e.kind === 'b' ? e.type : e.def.arch, color);
  const group = proto.group.clone();
  if (e.kind === 'b') group.scale.setScalar(1.0);
  const ep = S.players[e.team];
  const bar = makeBar(proto.barH, ep && ep.team === S.localTeam ? '#6fe07a' : '#ff6b5e');
  bar.position.y = proto.barH;
  R3.entGroup.add(group);
  R3.entGroup.add(bar);
  const rec = { group, bar, proto, barH: proto.barH, team: e.team, kind: e.kind, type: e.kind === 'b' ? e.type : e.type };
  R3.entMeshes.set(e.id, rec);
  return rec;
}

function syncEntities(dt) {
  const camQ = R3.camera.quaternion;
  // remove stale
  for (const [id, rec] of R3.entMeshes) {
    if (!S.entMap.has(id)) {
      R3.entGroup.remove(rec.group); R3.entGroup.remove(rec.bar);
      R3.entMeshes.delete(id);
    }
  }
  const lp = S.players[S.localPlayer];
  const myTeam = lp ? lp.team : 1;
  const fogOn = S.fogEnabled && S.mode === 'playing';
  const t = S.time;
  // rings
  for (const r of R3.rings) r.visible = false;
  R3.ringIdx = 0;
  const selSet = new Set(S.selection);
  function useRing(e, colorIdx, rad) {
    if (R3.ringIdx >= R3.rings.length) return;
    const r = R3.rings[R3.ringIdx++];
    r.visible = true; r.material = R3.ringMats[colorIdx];
    r.position.set(e.x, (e.kind === 'b' ? S.M.heightAt(e.x, e.z) : e.y) + 0.5, e.z);
    r.scale.set(rad, rad, rad);
  }
  // units
  for (const u of S.units) {
    if (u.hp <= 0 || u.dead) continue;
    let rec = R3.entMeshes.get(u.id);
    if (!rec) rec = createEntityMesh(u);
    const g = rec.group;
    g.position.set(u.x, u.y, u.z);
    g.rotation.y = u.yaw;
    // turret / rotor animations
    if (rec.proto.group.children.length) {
      const tur = g.getObjectByName('turret');
      if (tur) tur.rotation.y = (u.turretYaw !== undefined ? u.turretYaw : u.yaw) - u.yaw;
      const rot = g.getObjectByName('rotor');
      if (rot) rot.rotation.y = t * 28 + u.id;
      const prop = g.getObjectByName('prop');
      if (prop) prop.rotation.y = t * 30;
      const dish = g.getObjectByName('dish');
      if (dish) dish.rotation.y = t * 1.2 + u.id;
    }
    // visibility with fog
    let vis = true;
    const up = S.players[rec.team];
    if (fogOn && !(up && up.team === myTeam)) vis = isVisible(u.x, u.z);
    g.visible = vis;
    // hp bar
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
  // buildings
  for (const b of S.buildings) {
    if (b.hp <= 0 || b.dead) continue;
    let rec = R3.entMeshes.get(b.id);
    if (!rec) rec = createEntityMesh(b);
    const g = rec.group;
    const by = S.M.heightAt(b.x, b.z);
    g.position.set(b.x, by, b.z);
    g.rotation.y = b.yaw || 0;
    const sc = b.built ? 1 : (0.35 + 0.65 * clamp(b.progress, 0, 1));
    g.scale.set(sc, sc, sc);
    const tur = g.getObjectByName('turret');
    if (tur) tur.rotation.y = b.turretYaw || 0;
    const dish = g.getObjectByName('dish');
    if (dish) dish.rotation.y = t * 0.9 + b.id;
    let vis = true;
    const bp = S.players[rec.team];
    if (fogOn && !(bp && bp.team === myTeam)) vis = isExplored(b.x, b.z);
    g.visible = vis;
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
    // ore crystal shrinking is handled separately
  }
  // ore crystals scale with remaining credits
  for (const o of S.M.ores) {
    if (!o._grp) continue;
    const k = 0.35 + 0.65 * clamp(o.credits / o.max, 0, 1);
    o._grp.scale.set(k, 0.6 + 0.4 * k, k);
    o._grp.visible = fogOn ? isExplored(o.x, o.z) : true;
  }
}

// =====================================================================
// Projectiles / particles / flashes rendering
// =====================================================================
const PROJ_MATS = {
  bullet: new THREE.MeshBasicMaterial({ color: 0xffe08a }),
  shell: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
  rocket: new THREE.MeshBasicMaterial({ color: 0xff8a3a }),
  missile: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
};
const projMeshes = new Map();
function syncProjectiles() {
  const seen = new Set();
  for (const pr of S.projectiles) {
    seen.add(pr.id);
    let mesh = projMeshes.get(pr.id);
    if (!mesh) {
      if (pr.kind === 'bullet') {
        mesh = new THREE.Mesh(G_BOX, PROJ_MATS.bullet); mesh.scale.set(0.45, 0.45, 4.2);
      } else if (pr.kind === 'shell') {
        mesh = new THREE.Mesh(G_SPH, PROJ_MATS.shell); mesh.scale.set(1.8, 1.8, 1.8);
      } else if (pr.kind === 'rocket') {
        mesh = new THREE.Mesh(G_CONE, PROJ_MATS.rocket); mesh.scale.set(1.4, 5.5, 1.4);
      } else {
        mesh = new THREE.Mesh(G_CYL, PROJ_MATS.missile); mesh.scale.set(1.2, 6.0, 1.2); mesh.rotation.x = Math.PI / 2;
      }
      mesh.frustumCulled = false;
      R3.fxGroup.add(mesh); projMeshes.set(pr.id, mesh);
    }
    mesh.position.set(pr.x, pr.y, pr.z);
    if (pr.kind === 'bullet' || pr.kind === 'rocket') {
      const dx = (pr.tx || pr.x) - (pr.sx || pr.x), dz = (pr.tz || pr.z) - (pr.sz || pr.z);
      mesh.rotation.set(pr.kind === 'rocket' ? Math.PI / 2 : 0, Math.atan2(dx, dz), 0);
    }
  }
  for (const [id, mesh] of projMeshes) {
    if (!seen.has(id)) { R3.fxGroup.remove(mesh); projMeshes.delete(id); }
  }
}

function updateParticles(dt) {
  // fire
  const arr = R3.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life -= dt;
    if (p.life <= 0) { arr.splice(i, 1); continue; }
    p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.5) { p.y = 0.5; p.vy *= -0.3; }
  }
  const fpos = R3.fireGeo.attributes.position.array, fcol = R3.fireGeo.attributes.color.array;
  const n1 = Math.min(arr.length, R3.MAXP);
  for (let i = 0; i < n1; i++) {
    const p = arr[i], a = clamp(p.life / p.max, 0, 1);
    fpos[i * 3] = p.x; fpos[i * 3 + 1] = p.y; fpos[i * 3 + 2] = p.z;
    fcol[i * 3] = p.r * a; fcol[i * 3 + 1] = p.g * a; fcol[i * 3 + 2] = p.b * a;
  }
  R3.fireGeo.setDrawRange(0, n1);
  R3.fireGeo.attributes.position.needsUpdate = true; R3.fireGeo.attributes.color.needsUpdate = true;
  // smoke
  const sa = R3.smokeParts;
  for (let i = sa.length - 1; i >= 0; i--) {
    const p = sa[i];
    p.life -= dt;
    if (p.life <= 0) { sa.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= 0.985; p.vz *= 0.985; p.vy *= 0.99;
  }
  const spos = R3.smokeGeo.attributes.position.array, scol = R3.smokeGeo.attributes.color.array;
  const n2 = Math.min(sa.length, R3.MAXP);
  for (let i = 0; i < n2; i++) {
    const p = sa[i], a = clamp(p.life / p.max, 0, 1);
    spos[i * 3] = p.x; spos[i * 3 + 1] = p.y; spos[i * 3 + 2] = p.z;
    const c = 0.2 + (1 - a) * 0.35;
    scol[i * 3] = c * 1.05 * a + 0.05; scol[i * 3 + 1] = c * a + 0.05; scol[i * 3 + 2] = c * 1.05 * a + 0.05;
  }
  R3.smokeGeo.setDrawRange(0, n2);
  R3.smokeGeo.attributes.position.needsUpdate = true; R3.smokeGeo.attributes.color.needsUpdate = true;
  // flashes
  for (let i = R3.flashes.length - 1; i >= 0; i--) {
    const f = R3.flashes[i];
    f.t += dt;
    const k = f.t / f.dur;
    if (k >= 1) { R3.fxGroup.remove(f.mesh); f.mesh.material.dispose(); R3.flashes.splice(i, 1); continue; }
    if (f.ring) {
      const s = f.r * (0.25 + k * 0.95) * 2;
      f.mesh.scale.set(s, s, s);
      f.mesh.material.opacity = (1 - k) * 0.9;
    } else if (f.dome) {
      const s = f.r * (0.9 + k * 0.15) * 2;
      f.mesh.scale.set(s, s * 0.62, s);
      f.mesh.material.opacity = (1 - k) * 0.3;
    } else {
      const s = f.r * (0.6 + k * 1.4) * 2;
      f.mesh.scale.set(s, s, s);
      f.mesh.material.opacity = (1 - k) * 0.8;
    }
  }
  // temp meshes (jets, missiles)
  for (let i = R3.temps.length - 1; i >= 0; i--) {
    const tp = R3.temps[i];
    tp.t += dt;
    const k = tp.t / tp.dur;
    if (k >= 1) { R3.fxGroup.remove(tp.mesh); R3.temps.splice(i, 1); continue; }
    if (tp.kind === 'jet') {
      tp.mesh.position.set(lerp(tp.sx, tp.ex, k), 62, lerp(tp.sz, tp.ez, k));
    } else if (tp.kind === 'missile') {
      const y = 130 * (1 - k) + 4;
      tp.mesh.position.y = y;
      tp.mesh.rotation.y += dt * 2;
    }
  }
}

// =====================================================================
// Render frame
// =====================================================================
function render3D(rdt) {
  if (!R3.ok) return;
  const dt = Math.min(rdt, 0.1);
  updateCamera(dt, false);
  consumeFx();
  if (S.M && S.mode !== 'menu') {
    syncEntities(dt);
    syncProjectiles();
  } else {
    for (const [id, rec] of R3.entMeshes) { R3.entGroup.remove(rec.group); R3.entGroup.remove(rec.bar); }
    R3.entMeshes.clear();
    for (const [id, mesh] of projMeshes) { R3.fxGroup.remove(mesh); }
    projMeshes.clear();
    for (const r of R3.rings) r.visible = false;
  }
  updateParticles(dt);
  // animate water shimmer subtly
  if (R3.waterMesh) {
    R3.waterMesh.position.y = WATER_Y + Math.sin(performance.now() * 0.0007) * 0.12;
  }
  R3.renderer.render(R3.scene, R3.camera);
}
