/* =====================================================================
   بخش ۹: راه‌اندازی با صفحهٔ بارگذاری، حلقهٔ اصلی بازی، نمای پس‌زمینهٔ منو
   ===================================================================== */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function ldSet(pct, text) {
  const f = $('ldFill'), s = $('ldStep');
  if (f) f.style.width = Math.round(pct) + '%';
  if (s && text) s.textContent = text;
}
function isPortrait() { return window.innerHeight > window.innerWidth; }

async function boot() {
  const t0 = performance.now();
  ldSet(6, 'در حال آماده‌سازی موتور گرافیکی…');
  await sleep(30);
  if (!init3D()) {
    const loading = $('loading'); if (loading) loading.classList.add('hidden');
    showScreen('webglFail');
    return;
  }
  ldSet(26, 'در حال بارگذاری رابط فرماندهی…');
  await sleep(30);
  initUI();
  initInput();
  try { AudioSys.bindUnlock(); } catch (e) {}
  window.addEventListener('resize', () => { resize3D(); });
  window.addEventListener('orientationchange', () => { setTimeout(resize3D, 220); });
  ldSet(52, 'در حال ساخت میدان نبرد…');
  await sleep(30);
  try {
    const M = makeMap(MAPS[0]);
    S.M = M;
    buildWorld(M);
    if (R3.fogMesh) R3.fogMesh.visible = false;
    R3.cam.tx = WORLD_W / 2; R3.cam.tz = WORLD_H / 2; R3.cam.ttx = R3.cam.tx; R3.cam.ttz = R3.cam.tz;
    R3.cam.dist = 900; R3.cam.tdist = 900; R3.cam.el = 0.7; R3.cam.tel = 0.7; R3.cam.yaw = 0.45; R3.cam.tyaw = 0.45;
    updateCamera(1, true);
  } catch (e) { console.error(e); }
  ldSet(78, 'در حال آماده‌سازی ارتش‌ها…');
  await sleep(40);
  try { getProto('tank', '#37c871', 'ir'); getProto('fighter', '#a05cff', 'us'); getProto('cc', '#37c871', 'ir'); } catch (e) { console.error(e); }
  ldSet(100, 'آماده است!');
  const wait = Math.max(0, 420 - (performance.now() - t0));
  if (wait > 0) await sleep(wait);
  const loading = $('loading'); if (loading) loading.classList.add('hidden');
  showScreen('menu');
  UI.lastT = performance.now();
  requestAnimationFrame(frame);
}

let _frameErrCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.1, Math.max(0.001, (now - (UI.lastT || now)) / 1000));
  UI.lastT = now;
  try {
    const portrait = isPortrait();
    if (S.mode === 'playing' && !S.paused && !portrait && S.netMode !== 'client') {
      let remaining = rdt * (S.speed || 1), guard = 0;
      while (remaining > 0.0001 && guard++ < 8) {
        const step = Math.min(remaining, 1 / 30);
        updateSim(step);
        remaining -= step;
        if (S.over) break;
      }
    } else if (S.mode === 'playing' && S.netMode === 'client') {
      if (S.shake > 0) S.shake = Math.max(0, S.shake - rdt * 2.2);
    }
    if (S.netMode === 'host' && Net.connected && S.mode === 'playing' && !portrait) {
      S.snapT -= rdt;
      if (S.snapT <= 0) { S.snapT = 0.1; Net.send(buildSnapshot()); }
    }
    if (S.mode === 'menu') {
      R3.cam.tyaw += rdt * 0.05;
      if (R3.cam.tyaw > 1.1) R3.cam.tyaw = -1.1;
    }
    render3D(rdt);
    try { Engine.update(rdt); } catch (e) {}
    if (S.mode === 'playing') updateHud(rdt);
  } catch (err) {
    if (_frameErrCount++ < 5) console.error('frame error', err);
  }
}

// Debug / test hooks (harmless in production)
window.__RF = {
  S, UI, R3, Net, Input, FACTIONS, UNITS, BUILDINGS, ABILITIES, MAPS, DIFFS, PLAYER_COLORS, THEMES, AIR, ALL_UNIT_KEYS, ALL_BLD_KEYS,
  startMatch, startSkirmish, startQuickSkirmish, goToMenu, restartMatch, issueCommand, applyNetCommand, useAbility,
  canPlace, placeBuilding, queueUnit, addUnit, addBuilding, updateSim, buildSnapshot, applySnapshot,
  transferResources, makeMap, buildWorld, render3D, updateHud, onMatchStart, checkWin, selectBuilding, handleTap, pickEntity,
  orderMove, orderAttack, orderStop, orderHarvest, updateFogCanvas, recomputeFog,
  toast, showScreen, defaultRelayUrl, setQuality, cycleQuality, toggleBoxMode, selectAllCombat, stopSelected, refreshSetupUI,
  computeSetupSpawns, startPlacement, tryPlaceAt, handleRightClick, rebaseline, inputReset, camPanByScreen, camZoomAt, camRotateBy, camTiltBy,
  drawMapPreview, paintTerrain, getProto, updateCamera, isPortrait, killEntity, damageEntity, explodeAt, emblemSVG, paintFlagCanvas, cycleTilt, addXp, LEVEL_XP, SUPERWEAPONS, getPortrait, terrainY, airParkSpot, prereqOk, unitUnlocked, rebuildCards, countBuilding, hasBuilding,
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
