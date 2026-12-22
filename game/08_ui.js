/* =====================================================================
   بخش ۸: رابط کاربری، ورودی لمسی/ماوس/کیبورد، HUD، منوها، لابی LAN
   ===================================================================== */
const $ = (id) => document.getElementById(id);
const UI = {
  setup: { faction: 'ir', color: '#37c871', mapId: 'gulf', team: 1, credits: 1000, speed: 1, botSlots: [], playerSpawn: -1 },
  tab: 'build', placeType: null, abilityKey: null,
  hudT: 0, miniT: 0, cardSig: '', selSig: '', warnSig: '', abilSig: '',
  overTimer: null, overShown: false, ghost: null, ghostValid: true, ghostX: 0, ghostZ: 0, _ghostReason: '',
  lobby: null, lobbyIsHost: false, lobbyChat: [], lanInGame: false,
  soundOn: true, transferRes: 'credits', speedIdx: 0, boxMode: false,
  lastTap: null, previewT: 0, baseMini: {},
  cardCache: {}, botSlotSig: '',
  defeatShown: false, spectator: false,
};

function toast(msg, cls) {
  const el = $('toast'); if (!el) return;
  el.textContent = msg;
  el.className = 'show ' + (cls || '');
  clearTimeout(UI._toastT);
  UI._toastT = setTimeout(() => { el.className = ''; }, 2400);
}
const ICON = (n, cls) => svgIcon(n, cls);

// =====================================================================
// Screens
// =====================================================================
const SCREENS = ['menu', 'setup', 'lan', 'help', 'pause', 'over', 'webglFail'];
function showScreen(name) {
  for (const s of SCREENS) { const el = $(s); if (el) el.classList.toggle('hidden', s !== name); }
  const hud = $('hud');
  if (hud) hud.classList.toggle('hidden', !(name === null || name === 'pause' || name === 'over' || name === 'help'));
}
function hideAllScreens() { for (const s of SCREENS) { const el = $(s); if (el) el.classList.add('hidden'); } }

// =====================================================================
// Setup helpers: bot slots + spawn assignment
// =====================================================================
function setupCapacity() { return Math.min(10, getMapDef(UI.setup.mapId).maxPlayers || 4); }
function enemyTeamDefault() { return UI.setup.team === 1 ? 2 : 1; }
function nextBotFaction() {
  const used = [UI.setup.faction].concat(UI.setup.botSlots.map(b => b.faction));
  for (const f of FACTION_IDS) if (!used.includes(f)) return f;
  return FACTION_IDS[(used.length) % FACTION_IDS.length];
}
function addBot(role) {
  const st = UI.setup;
  if (1 + st.botSlots.length >= setupCapacity()) { toast('ظرفیت این نقشه پر شده است (حداکثر ' + fa(setupCapacity()) + ' فرمانده)', 'err'); sfx('error'); return false; }
  const enemyN = st.botSlots.filter(b => b.role === 'enemy').length, allyN = st.botSlots.filter(b => b.role === 'ally').length;
  if (role === 'enemy' && enemyN >= 5) { toast('حداکثر ۵ ربات دشمن', ''); return false; }
  if (role === 'ally' && allyN >= 4) { toast('حداکثر ۴ ربات هم‌تیمی', ''); return false; }
  const team = role === 'ally' ? st.team : enemyTeamDefault();
  st.botSlots.push({ role, faction: nextBotFaction(), team, diff: role === 'ally' ? 'normal' : (st.diff || 'normal') });
  refreshSetupUI();
  return true;
}
function removeBot(idx) { UI.setup.botSlots.splice(idx, 1); refreshSetupUI(); }
function syncBotRoles() {
  const st = UI.setup;
  for (const b of st.botSlots) {
    b.role = (b.team === st.team) ? 'ally' : 'enemy';
  }
}
// assign spawn indices: player picks or auto; bots take remaining ascending
function computeSetupSpawns() {
  const st = UI.setup, def = getMapDef(st.mapId), M = makeMap(def), n = M.bases.length;
  const used = {};
  let ps = st.playerSpawn;
  if (ps < 0 || ps >= n) { ps = 0; for (let k = 0; k < n; k++) if (!used[k]) { ps = k; break; } }
  used[ps] = true;
  const spawns = [ps];
  const botSpawns = [];
  for (const b of st.botSlots) {
    let k = (Number.isInteger(b.spawn) && b.spawn >= 0 && b.spawn < n && !used[b.spawn]) ? b.spawn : -1;
    if (k < 0) { for (let j = 0; j < n; j++) if (!used[j]) { k = j; break; } }
    if (k < 0) k = 0;
    used[k] = true; spawns.push(k); botSpawns.push(k);
  }
  return { spawns, botSpawns, playerSpawn: ps, bases: n };
}

function buildSetupUI() {
  const fg = $('facGrid');
  fg.innerHTML = FACTION_IDS.map(fid => {
    const f = FACTIONS[fid];
    return '<button class="fac" data-fac="' + fid + '" style="--fc:' + f.color + '">' +
      '<div class="emb">' + emblemSVG(fid) + '</div>' +
      '<div class="fname">' + f.name + '</div>' +
      '<div class="fbonus">' + f.bonus + '</div></button>';
  }).join('');
  fg.addEventListener('click', (e) => {
    const b = e.target.closest('.fac'); if (!b) return;
    selectFaction(b.dataset.fac); sfx('click');
  });
  const mg = $('mapGrid');
  mg.innerHTML = MAPS.map(m => {
    return '<button class="mapcard" data-map="' + m.id + '">' +
      '<canvas width="160" height="120" data-mapcanvas="' + m.id + '"></canvas>' +
      '<div class="mname">' + m.name + '</div>' +
      '<div class="mmeta">' + fa(m.maxPlayers) + ' بازیکن • ' + mapThemeName(m.theme) + '</div></button>';
  }).join('');
  for (const m of MAPS) {
    const c = mg.querySelector('canvas[data-mapcanvas="' + m.id + '"]');
    if (c) drawMapImage(c.getContext('2d'), makeMap(m), c.width, c.height);
  }
  mg.addEventListener('click', (e) => {
    const b = e.target.closest('.mapcard'); if (!b) return;
    selectMap(b.dataset.map); sfx('click');
  });
  // preview click -> pick spawn
  const pv = $('mapPreview');
  const pvPick = (e) => {
    const r = pv.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * pv.width, py = (e.clientY - r.top) / r.height * pv.height;
    const def = getMapDef(UI.setup.mapId), M = makeMap(def);
    const wx = px / pv.width * WORLD_W, wz = py / pv.height * WORLD_H;
    let best = -1, bd = 1e9;
    for (let i = 0; i < M.bases.length; i++) {
      const d = Math.hypot(M.bases[i].x - wx, M.bases[i].z - wz);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0 && bd < 150) {
      UI.setup.playerSpawn = best; sfx('click'); refreshSetupUI();
    }
  };
  pv.addEventListener('click', pvPick);

  $('optTeam').innerHTML = [1, 2, 3, 4].map(t => '<option value="' + t + '">تیم ' + fa(t) + '</option>').join('');
  $('optRes').innerHTML = [[1000, 'کم (۱۰۰۰)'], [1500, 'معمولی (۱۵۰۰)'], [2500, 'زیاد (۲۵۰۰)'], [4000, 'بسیار زیاد (۴۰۰۰)']].map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  $('optSpeed').innerHTML = [[1, 'عادی (۱×)'], [1.25, 'سریع (۱٫۲۵×)'], [1.5, 'خیلی سریع (۱٫۵×)'], [2, 'برق‌آسا (۲×)']].map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  $('optColor').innerHTML = PLAYER_COLORS.map(c => '<button class="sw" data-color="' + c + '" style="background:' + c + ';--sc:' + c + '" title="' + c + '"></button>').join('');
  $('optColor').addEventListener('click', (e) => {
    const b = e.target.closest('.sw'); if (!b) return;
    UI.setup.color = b.dataset.color; refreshSetupUI(); sfx('click');
  });
  $('optTeam').addEventListener('change', () => {
    const st = UI.setup, old = st.team;
    st.team = parseInt($('optTeam').value, 10);
    for (const b of st.botSlots) {
      if (b.role === 'ally') b.team = st.team;
      else if (b.team === st.team || b.team === old && b.role === 'enemy') b.team = enemyTeamDefault();
    }
    syncBotRoles(); refreshSetupUI();
  });
  $('optRes').addEventListener('change', () => { UI.setup.credits = parseInt($('optRes').value, 10); });
  $('optSpeed').addEventListener('change', () => { UI.setup.speed = parseFloat($('optSpeed').value); });
  $('optSpawn').addEventListener('change', () => {
    const val = parseInt($('optSpawn').value, 10);
    UI.setup.playerSpawn = val;
    if (val >= 0) UI.setup.botSlots.forEach(q => { if (q.spawn === val) q.spawn = -1; });
    refreshSetupUI();
  });
  $('botEnemyPlus').onclick = () => { addBot('enemy'); sfx('click'); };
  $('botAllyPlus').onclick = () => { addBot('ally'); sfx('click'); };
  $('botEnemyMinus').onclick = () => { const i = UI.setup.botSlots.map(b => b.role).lastIndexOf('enemy'); if (i >= 0) removeBot(i); sfx('click'); };
  $('botAllyMinus').onclick = () => { const i = UI.setup.botSlots.map(b => b.role).lastIndexOf('ally'); if (i >= 0) removeBot(i); sfx('click'); };
  // bot slots (event delegation)
  $('botSlots').addEventListener('change', (e) => {
    const row = e.target.closest('.botrow'); if (!row) return;
    const i = parseInt(row.dataset.i, 10), b = UI.setup.botSlots[i]; if (!b) return;
    if (e.target.classList.contains('bs-fac')) { b.faction = e.target.value; }
    else if (e.target.classList.contains('bs-team')) { b.team = parseInt(e.target.value, 10); syncBotRoles(); }
    else if (e.target.classList.contains('bs-diff')) { b.diff = e.target.value; }
    else if (e.target.classList.contains('bs-spawn')) {
      const val = parseInt(e.target.value, 10);
      if (val >= 0) {
        // uniqueness: if another bot or the player already uses this spawn, move the other to auto
        const st = UI.setup;
        if (st.playerSpawn === val) { st.playerSpawn = -1; }
        st.botSlots.forEach((q, qi) => { if (qi !== i && q.spawn === val) q.spawn = -1; });
        b.spawn = val;
      } else b.spawn = -1;
    }
    refreshSetupUI();
  });
  $('botSlots').addEventListener('click', (e) => {
    const rm = e.target.closest('.rm'); if (!rm) return;
    removeBot(parseInt(rm.closest('.botrow').dataset.i, 10)); sfx('click');
  });
  // default: 1 enemy bot
  UI.setup.botSlots = [{ role: 'enemy', faction: 'us', team: 2, diff: 'normal' }];
  selectFaction('ir'); selectMap('gulf');
  $('menuEmblems').innerHTML = FACTION_IDS.map(f => '<div class="memb" title="' + FACTIONS[f].name + '">' + emblemSVG(f) + '</div>').join('');
}

function mapThemeName(th) {
  return ({ coast: 'ساحلی', oil: 'نفتی', desert: 'کویری', mountain: 'کوهستانی', urban: 'شهری', snow: 'برفی', island: 'جزیره‌ای', strait: 'تنگه', red: 'صخره‌ای', grass: 'دشت' })[th] || th;
}
function selectFaction(fid) {
  UI.setup.faction = fid;
  UI.setup.color = FACTIONS[fid].color;
  // if the first enemy bot uses the same faction, pick another
  for (const b of UI.setup.botSlots) if (b.faction === fid) b.faction = nextBotFaction();
  refreshSetupUI();
}
function selectMap(id) {
  const def = getMapDef(id), st = UI.setup;
  st.mapId = id;
  const cap = setupCapacity();
  while (1 + st.botSlots.length > cap) st.botSlots.pop();
  if (st.playerSpawn >= def.bases.length) st.playerSpawn = -1;
  refreshSetupUI();
}
function refreshSetupUI() {
  const st = UI.setup, f = FACTIONS[st.faction], def = getMapDef(st.mapId), M = makeMap(def);
  document.querySelectorAll('.fac').forEach(el => el.classList.toggle('sel', el.dataset.fac === st.faction));
  document.querySelectorAll('.mapcard').forEach(el => el.classList.toggle('sel', el.dataset.map === st.mapId));
  document.querySelectorAll('#optColor .sw').forEach(el => el.classList.toggle('sel', el.dataset.color === st.color));
  $('facDetail').innerHTML = '<b>' + f.name + '</b> — ' + f.desc + '<br><span style="color:' + f.color + '">' + f.bonus + '</span><br>' +
    '<span class="tag">پیاده: ' + f.inf.map(k => UNITS[k].name).join('، ') + '</span><span class="tag">خودرو: ' + f.veh.map(k => UNITS[k].name).join('، ') + '</span><span class="tag">هوایی: ' + f.air.map(k => UNITS[k].name).join('، ') + '</span>';
  const sp = computeSetupSpawns();
  const enemyN = st.botSlots.filter(b => b.role === 'enemy').length, allyN = st.botSlots.filter(b => b.role === 'ally').length;
  $('botEnemyVal').textContent = fa(enemyN);
  $('botAllyVal').textContent = fa(allyN);
  // bot rows
  let html = '';
  let botIdx = 0;
  st.botSlots.forEach((b, i) => {
    const ff = FACTIONS[b.faction];
    const bs = sp.botSpawns[i];
  const bsel = b.spawn;
    html += '<div class="botrow" data-i="' + i + '">' +
      '<span class="dot" style="background:' + ff.color + '"></span>' +
      '<span class="side ' + (b.role === 'ally' ? 'ally' : 'enemy') + '">' + (b.role === 'ally' ? 'هم‌تیمی' : 'دشمن') + '</span>' +
      '<div class="emb">' + emblemSVG(b.faction) + '</div>' +
      '<select class="bs-fac">' + FACTION_IDS.map(x => '<option value="' + x + '"' + (x === b.faction ? ' selected' : '') + '>' + FACTIONS[x].name + '</option>').join('') + '</select>' +
      '<select class="bs-team">' + [1, 2, 3, 4].map(t => '<option value="' + t + '"' + (t === b.team ? ' selected' : '') + '>تیم ' + fa(t) + '</option>').join('') + '</select>' +
      '<select class="bs-diff">' + Object.values(DIFFS).map(d => '<option value="' + d.key + '"' + (d.key === b.diff ? ' selected' : '') + '>' + d.label + '</option>').join('') + '</select>' +
      '<select class="bs-spawn" title="نقطهٔ شروع این ربات">' + '<option value="-1"' + (!(Number.isInteger(b.spawn) && b.spawn >= 0) ? ' selected' : '') + '>نقطه: خودکار (' + fa(bs + 1) + ')</option>' +
        Array.from({ length: M.bases.length }, (_, j) => '<option value="' + j + '"' + (b.spawn === j ? ' selected' : '') + '>نقطه ' + fa(j + 1) + '</option>').join('') + '</select>' +
      '<button class="rm" title="حذف ربات">×</button></div>';
    botIdx++;
  });
  if (!st.botSlots.length) html = '<div class="lan-status">هیچ رباتی انتخاب نشده؛ برای افزودن از دکمه‌های بالا استفاده کنید.</div>';
  $('botSlots').innerHTML = html;
  // map desc + spawn select + preview
  $('mapDesc').innerHTML = '<b>' + def.name + '</b> — ' + def.desc + '<br><span style="color:#93a4b7;font-size:10.5px">ظرفیت: ' + fa(def.maxPlayers) + ' بازیکن • ' + mapThemeName(def.theme) + ' • ' + fa(M.bases.length) + ' نقطهٔ شروع</span>';
  const sel = $('optSpawn');
  let opts = '<option value="-1">خودکار (نقطه ' + fa(sp.playerSpawn + 1) + ')</option>';
  for (let i = 0; i < M.bases.length; i++) opts += '<option value="' + i + '"' + (st.playerSpawn === i ? ' selected' : '') + '>نقطه ' + fa(i + 1) + '</option>';
  sel.innerHTML = opts;
  sel.value = String(st.playerSpawn);
  const markers = [{ idx: sp.playerSpawn, color: st.color, label: 'شما', self: true }];
  st.botSlots.forEach((b, i) => markers.push({ idx: sp.botSpawns[i], color: FACTIONS[b.faction].color, label: 'ربات ' + fa(i + 1) }));
  drawMapPreview($('mapPreview'), def, markers);
  const total = 1 + st.botSlots.length;
  $('setupNote').innerHTML = fa(total) + ' فرمانده • ' + fa(allyN) + ' هم‌تیمی، ' + fa(enemyN) + ' دشمن • شما در نقطهٔ ' + fa(sp.playerSpawn + 1) +
    '<br>ربات‌ها از همان قوانین اقتصاد و ارتش شما استفاده می‌کنند.';
  $('optTeam').value = String(st.team); $('optRes').value = String(st.credits); $('optSpeed').value = String(st.speed);
}

function startSkirmish() {
  const st = UI.setup, def = getMapDef(st.mapId), M = makeMap(def);
  syncBotRoles();
  const cap = setupCapacity();
  while (1 + st.botSlots.length > cap) st.botSlots.pop();
  const sp = computeSetupSpawns();
  const players = [{ name: 'شما', faction: st.faction, color: st.color, team: st.team, isAI: false, diff: 'normal' }];
  st.botSlots.forEach((b, i) => {
    players.push({ name: 'ربات ' + fa(i + 1) + ' (' + FACTIONS[b.faction].name + ')', faction: b.faction, color: FACTIONS[b.faction].color, team: b.team, isAI: true, diff: b.diff || 'normal' });
  });
  const cfg = { mapId: st.mapId, startCredits: st.credits, speed: st.speed, players, spawns: sp.spawns, netMode: null, localPlayer: 0 };
  UI.lanInGame = false;
  hideAllScreens(); $('hud').classList.remove('hidden');
  AudioSys.unlock();
  startMatch(cfg);
}
function startQuickSkirmish() {
  const st = UI.setup;
  st.faction = pick(FACTION_IDS); st.color = FACTIONS[st.faction].color;
  st.mapId = pick(MAPS).id;
  const def = getMapDef(st.mapId);
  const bots = Math.min(3, def.maxPlayers - 1);
  st.botSlots = [];
  const pool = FACTION_IDS.filter(f => f !== st.faction);
  for (let i = 0; i < bots; i++) st.botSlots.push({ role: i === 0 ? 'ally' : 'enemy', faction: pool[i % pool.length], team: i === 0 ? 1 : 2, diff: 'normal' });
  st.team = 1; st.credits = 1000; st.speed = 1; st.playerSpawn = -1;
  startSkirmish();
}

// =====================================================================
// Match start / game over
// =====================================================================
function onMatchStart() {
  UI.tab = 'build'; UI.placeType = null; UI.abilityKey = null; UI.cardSig = ''; UI.selSig = ''; UI.warnSig = ''; UI.abilSig = '';
  UI.overShown = false; hideDefeatUI(); UI.paused = false; UI.speedIdx = 0; UI.boxMode = false; UI.lastTap = null;
  const bq = $('btnBoxSelect'); if (bq) bq.classList.remove('on');
  const bam = $('btnAttackMove'); if (bam) bam.classList.remove('on');
  const bpl = $('bottomPanel'); if (bpl) { bpl.classList.remove('collapsed'); setTimeout(() => document.documentElement.style.setProperty('--bp', bpl.offsetHeight + 'px'), 30); }
  if (UI.overTimer) { clearTimeout(UI.overTimer); UI.overTimer = null; }
  hideAllScreens(); $('hud').classList.remove('hidden');
  buildWorld(S.M);
  initGhost();
  buildAbilityBar();
  rebuildCards(true);
  updateHud(0.016);
  S.paused = false;
  const lp0 = S.players[S.localPlayer];
  const hf = $('hudFlag'); if (hf && lp0) hf.innerHTML = emblemSVG(lp0.faction);
  if (UI.lanInGame) toast(S.netMode === 'client' ? 'به نبرد متصل شدید!' : 'نبرد شبکه‌ای آغاز شد!', 'ok');
  else toast('نبرد آغاز شد — پیروز باشی، فرمانده!', 'ok');
  sfx('start');
}

function onLocalBuildingsLost() {
  const lp = S.players[S.localPlayer];
  if (!lp) return;
  const allyAlive = S.players.some(q => q.id !== lp.id && q.team === lp.team && q.alive);
  if (UI.defeatShown) return;
  UI.defeatShown = true;
  sfx('lose');
  const bn = $('defeatBanner');
  $('defeatTitle').textContent = 'شکست خوردی!';
  $('defeatSub').textContent = allyAlive
    ? 'تمام ساختمان‌هایت نابود شد، اما هم‌تیمی‌ات هنوز می‌جنگد. می‌توانی نبرد را تماشا کنی.'
    : 'تمام ساختمان‌هایت نابود شد.';
  if (bn) bn.classList.add('show');
  const st = $('spectateTag'); if (st) st.classList.toggle('show', !!allyAlive);
  UI.spectator = true;
  deselect();
  UI.placeType = null; UI.abilityKey = null; if (typeof setGhostVisible === 'function') setGhostVisible(false);
  if (allyAlive && typeof toast === 'function') toast('تیمت هنوز در نبرد است — می‌توانی تماشا کنی', '');
}

function hideDefeatUI() {
  UI.defeatShown = false; UI.spectator = false;
  const bn = $('defeatBanner'); if (bn) bn.classList.remove('show');
  const st = $('spectateTag'); if (st) st.classList.remove('show');
}

function onGameOver() {
  if (UI.overShown) return;
  UI.overShown = true;
  UI.placeType = null; UI.abilityKey = null; setGhostVisible(false);
  const lp = S.players[S.localPlayer];
  const win = lp && S.winnerTeam === lp.team;
  if (win) sfx('win'); else sfx('lose');
  UI.overTimer = setTimeout(() => showOverScreen(), 900);
}

function showOverScreen() {
  hideDefeatUI();
  const lp = S.players[S.localPlayer];
  const win = lp && S.winnerTeam === lp.team;
  const t = $('overTitle');
  t.innerHTML = (win
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>') +
    (win ? 'پیروزی!' : 'شکست');
  t.className = 'over-title ' + (win ? 'win' : 'lose');
  const wt = S.players.find(p => p.team === S.winnerTeam);
  const localDead = lp && !S.players.some(q => q.team === lp.team && q.alive);
  $('overSub').textContent = win ? 'میدان نبرد از آنِ شماست، فرمانده!' : (wt ? 'تیم ' + fa(wt.team) + ' (' + FACTIONS[wt.faction].name + ') میدان را فتح کرد.' : (localDead ? 'تمام ساختمان‌های تیم تو نابود شد.' : 'نبرد بی‌نتیجه پایان یافت.'));
  const st = lp ? lp.stats : { kills: 0, lost: 0, built: 0, mined: 0, dmg: 0, earned: 0, abilities: 0, intercepts: 0 };
  const dur = Math.max(0, S.time);
  $('overStats').innerHTML =
    '<div class="statbox"><div class="sl">مدت نبرد</div><div class="sv">' + fmtTime(dur) + '</div></div>' +
    '<div class="statbox"><div class="sl">اعتبار کسب‌شده</div><div class="sv">' + fa(Math.round(st.earned)) + '</div></div>' +
    '<div class="statbox"><div class="sl">دشمنان نابودشده</div><div class="sv">' + fa(st.kills) + '</div></div>' +
    '<div class="statbox"><div class="sl">نیروهای ازدست‌رفته</div><div class="sv">' + fa(st.lost) + '</div></div>' +
    '<div class="statbox"><div class="sl">ساختمان‌های ساخته‌شده</div><div class="sv">' + fa(st.built) + '</div></div>' +
    '<div class="statbox"><div class="sl">توانایی‌های استفاده‌شده</div><div class="sv">' + fa(st.abilities) + '</div></div>' +
    '<div class="statbox"><div class="sl">آسیب واردشده</div><div class="sv">' + fa(Math.round(st.dmg)) + '</div></div>' +
    '<div class="statbox"><div class="sl">رهگیری گنبد آهنین</div><div class="sv">' + fa(st.intercepts) + '</div></div>';
  $('overAgain').style.display = (S.netMode === 'client' || UI.lanInGame) ? 'none' : '';
  showScreen('over');
}

function goToMenu() {
  S.mode = 'menu'; S.paused = false; S.over = false;
  if (UI.overTimer) { clearTimeout(UI.overTimer); UI.overTimer = null; }
  UI.placeType = null; UI.abilityKey = null; setGhostVisible(false);
  if (Net.connected) { Net.send({ t: 'leave', cid: Net.cid }); Net.disconnect(true); }
  UI.lanInGame = false; Net.gameActive = false;
  hideAllScreens(); $('hud').classList.add('hidden'); showScreen('menu');
}
function restartMatch() {
  if (!S.config) { goToMenu(); return; }
  const cfg = Object.assign({}, S.config);
  hideAllScreens(); $('hud').classList.remove('hidden');
  startMatch(cfg);
}

// =====================================================================
// Ghost (building placement preview)
// =====================================================================
function initGhost() {
  if (!R3.ok) return;
  if (UI.ghost) { R3.fxGroup.remove(UI.ghost); UI.ghost = null; }
  const g = new THREE.Group();
  const box = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x6fe07a, transparent: true, opacity: 0.32, depthWrite: false }));
  box.name = 'box';
  const ring = new THREE.Mesh(G_RING, new THREE.MeshBasicMaterial({ color: 0x6fe07a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; ring.scale.setScalar(30);
  g.add(box); g.add(ring);
  g.visible = false;
  R3.fxGroup.add(g);
  UI.ghost = g;
}
function setGhostVisible(v) { if (UI.ghost) UI.ghost.visible = v; }
function updateGhost(x, z) {
  if (!UI.ghost || !UI.placeType || !S.M) return;
  UI.ghostX = x; UI.ghostZ = z;
  const p = S.players[S.localPlayer];
  const def = BUILDINGS[UI.placeType];
  const chk = canPlace(p, UI.placeType, x, z);
  UI.ghostValid = chk.ok;
  UI._ghostReason = chk.reason;
  const y = S.M.heightAt(x, z);
  UI.ghost.position.set(x, y, z);
  UI.ghost.visible = true;
  const box = UI.ghost.getObjectByName('box');
  box.scale.set(def.radius * 1.7, 7, def.radius * 1.7);
  box.position.y = 3.5;
  const col = chk.ok ? 0x6fe07a : 0xff5a4a;
  box.material.color.setHex(col);
  UI.ghost.children[1].material.color.setHex(col);
  UI.ghost.children[1].scale.setScalar(def.radius + 6);
}

function startPlacement(type) {
  const p = S.players[S.localPlayer];
  if (!p) return;
  if (!prereqOk(p, type)) { toast('پیش‌نیاز این ساختمان ساخته نشده است', 'err'); sfx('error'); return; }
  if (p.credits < BUILDINGS[type].cost) { toast('اعتبار کافی نیست', 'err'); sfx('error'); return; }
  UI.placeType = type; UI.abilityKey = null;
  const w = Input.lastGround || { x: R3.cam.tx, z: R3.cam.tz };
  updateGhost(w.x, w.z);
  toast('محل ساخت «' + bldName(p.faction, type) + '» را روی نقشه انتخاب کنید', '');
}

function tryPlaceAt(x, z) {
  if (!UI.placeType) return;
  const p = S.players[S.localPlayer];
  const type = UI.placeType;
  const chk = canPlace(p, type, x, z);
  if (!chk.ok) { toast(chk.reason, 'err'); sfx('error'); return; }
  if (p.credits < BUILDINGS[type].cost) { toast('اعتبار کافی نیست', 'err'); sfx('error'); return; }
  issueCommand({ k: 'build', type, x, z });
  addPulseRing(x, z, BUILDINGS[type].radius + 10, 0x6fe07a);
  if (!Input.shiftDown) { UI.placeType = null; setGhostVisible(false); }
  updateHud(0.2);
}

// =====================================================================
// Abilities bar
// =====================================================================
function buildAbilityBar() {
  const p = S.players[S.localPlayer];
  const bar = $('abilityBar');
  bar.innerHTML = '';
  UI.abilityEls = {};
  if (!p) return;
  const allKeys = FACTIONS[p.faction].abilities.concat(['super']);
  for (const key of allKeys) {
    const ab = key === 'super' ? Object.assign({}, ABILITIES.super, { name: SUPERWEAPONS[p.faction].name, icon: SUPERWEAPONS[p.faction].icon }) : ABILITIES[key];
    const b = document.createElement('button');
    b.className = 'abtn'; b.dataset.key = key;
    b.innerHTML = svgIcon(ab.icon) + '<span class="an">' + ab.name + '</span><span class="cd" style="display:none"></span>';
    b.addEventListener('click', () => onAbilityClick(key));
    bar.appendChild(b);
    UI.abilityEls[key] = b;
  }
  UI.abilSig = '';
}
function abilityLocked(p, key) {
  if (key === 'super') return (p.level || 1) < 3 || !hasBuilding(p, 'super', true);
  return (key === 'ballistic' || key === 'airstrike' || key === 'barrage' || key === 'saturation') && !hasBuilding(p, 'radar', true);
}
function abilityLabel(p, key) {
  if (key === 'super') return SUPERWEAPONS[p.faction].name;
  return ABILITIES[key].name;
}
function onAbilityClick(key) {
  const p = S.players[S.localPlayer];
  if (!p) return;
  const ab = key === 'super' ? Object.assign({}, ABILITIES.super, { name: SUPERWEAPONS[p.faction].name, desc: SUPERWEAPONS[p.faction].desc, radius: SUPERWEAPONS[p.faction].radius }) : ABILITIES[key];
  if (p.abilCd[key] > 0) { toast('توانایی در حال بازیابی است (' + fa(Math.ceil(p.abilCd[key])) + ' ثانیه)', ''); sfx('deny'); return; }
  if (abilityLocked(p, key)) {
    toast(key === 'super' ? ((p.level || 1) < 3 ? 'سوپرواپن در سطح ۳ باز می‌شود' : 'ابتدا ساختمان سوپرواپن را بسازید') : 'برای این توانایی ابتدا رادار بسازید', 'err'); sfx('error'); return;
  }
  if (ab.target) {
    if (UI.abilityKey === key) { UI.abilityKey = null; toast('انتخاب توانایی لغو شد', ''); }
    else { UI.abilityKey = key; UI.placeType = null; setGhostVisible(false); toast('محل فرود «' + ab.name + '» را روی نقشه انتخاب کنید', ''); }
    sfx('click');
  } else {
    issueCommand({ k: 'ability', key });
  }
}
function updateAbilityBar() {
  const p = S.players[S.localPlayer]; if (!p) return;
  let sig = '';
  const allKeys = FACTIONS[p.faction].abilities.concat(['super']);
  for (const key of allKeys) {
    const cd = Math.ceil(p.abilCd[key] || 0);
    sig += key + ':' + cd + ':' + (abilityLocked(p, key) ? 1 : 0) + ':' + (UI.abilityKey === key ? 1 : 0) + '|';
  }
  if (sig === UI.abilSig) return;
  UI.abilSig = sig;
  for (const key of allKeys) {
    const b = UI.abilityEls[key]; if (!b) continue;
    const cd = Math.ceil(p.abilCd[key] || 0), locked = abilityLocked(p, key);
    const cdel = b.querySelector('.cd');
    if (cd > 0) { cdel.style.display = 'flex'; cdel.textContent = fa(cd); cdel.style.fontSize = '15px'; }
    else if (locked) { cdel.style.display = 'flex'; cdel.innerHTML = svgIcon('lock'); cdel.style.fontSize = '14px'; }
    else cdel.style.display = 'none';
    b.classList.toggle('ready', cd <= 0 && !locked);
    b.classList.toggle('arm', UI.abilityKey === key);
    b.classList.toggle('dis', locked || cd > 0);
    b.title = (key === 'super' ? SUPERWEAPONS[p.faction].desc + ' — سطح ۳ و ساختمان سوپرواپن' : ABILITIES[key].desc + ' — بازیابی: ' + fa(ABILITIES[key].cd) + ' ثانیه');
    if (key === 'super') b.style.borderColor = locked ? '' : '#ff7a4a';
  }
}

// =====================================================================
// Cards / tabs / queue
// =====================================================================
const TABS = [
  { key: 'build', label: 'ساختمان', icon: 'tBuild' },
  { key: 'inf', label: 'پیاده', icon: 'tInf' },
  { key: 'veh', label: 'خودرو', icon: 'tVeh' },
  { key: 'air', label: 'هوایی', icon: 'tAir' },
];
function renderTabs() {
  const t = $('tabs');
  t.innerHTML = TABS.map(tb => '<button class="tab' + (UI.tab === tb.key ? ' on' : '') + '" data-tab="' + tb.key + '">' + svgIcon(tb.icon) + tb.label + '</button>').join('');
}
function cardsSignature() {
  const p = S.players[S.localPlayer]; if (!p) return '';
  const cnt = {};
  for (const b of S.buildings) if (b.team === p.id) cnt[b.type] = (cnt[b.type] || 0) + 1;
  let sig = UI.tab + '|' + p.faction + '|' + Math.floor(p.credits / 25) + '|' + (p.fuelLow ? 1 : 0) + '|' + (p.powerOk ? 1 : 0) + '|';
  for (const k of ALL_BLD_KEYS) sig += (cnt[k] || 0);
  for (const b of S.buildings) if (b.team === p.id) sig += 'q' + b.queue.length;
  const uc = {}; for (const u of S.units) if (u.team === p.id) uc[u.type] = (uc[u.type] || 0) + 1;
  sig += '|' + Object.keys(uc).sort().map(k => k + uc[k]).join(',');
  return sig;
}
function rebuildCards(force) {
  const p = S.players[S.localPlayer]; if (!p) return;
  const sig = cardsSignature();
  if (!force && sig === UI.cardSig) return;
  UI.cardSig = sig;
  const f = FACTIONS[p.faction];
  let items = [];
  if (UI.tab === 'build') {
    const order = ['power', 'refinery', 'bank', 'barracks', 'factory', 'airfield', 'turret', 'sam', 'radar', 'super'];
    items = order.map(type => {
      const def = BUILDINGS[type];
      const locked = !prereqOk(p, type);
      const poor = p.credits < def.cost;
      let lockTxt = 'نیازمند ' + (def.prereq || []).map(r => bldName(p.faction, r)).join(' و ');
      if (def.tier && (p.level || 1) < def.tier) lockTxt = 'نیازمند سطح ' + fa(def.tier);
      else if (def.superBld && countBuilding(p, 'super') > 0) lockTxt = 'فقط یک سوپرواپن مجاز است';
      const name = type === 'super' ? SUPERWEAPONS[p.faction].name : bldName(p.faction, type);
      return { act: 'build', key: type, icon: type, name, cost: def.cost, locked, poor, lockTxt };
    });
  } else if (UI.tab === 'inf' || UI.tab === 'veh' || UI.tab === 'air') {
    const keys = UI.tab === 'veh' ? ['harvester'].concat(f.veh) : f[UI.tab];
    const counts = {};
    for (const u of S.units) if (u.team === p.id) counts[u.type] = (counts[u.type] || 0) + 1;
    items = keys.map(key => {
      const d = UNITS[key];
      const locked = !unitUnlocked(p, key);
      const poor = p.credits < d.cost;
      let lockTxt = 'نیازمند رادار';
      if (d.tier && (p.level || 1) < d.tier) lockTxt = 'نیازمند سطح ' + fa(d.tier);
      return { act: 'train', key, icon: d.arch, name: d.name, cost: d.cost, locked, poor, count: counts[key] || 0, lockTxt, fuel: d.cat !== 'inf' && p.fuelLow };
    });
  }
  const el = $('cards');
  el.innerHTML = items.map((it, idx) => {
    const cls = 'card' + (it.locked ? ' locked' : '') + (it.poor ? ' poor' : '');
    const isB = it.act === 'build';
    let url = null;
    try { url = (typeof getPortrait === 'function') ? getPortrait(it.icon, p.faction, p.color, isB) : null; } catch (e) { url = null; }
    const ico = url ? '<div class="cico port"><img src="' + url + '" alt="" draggable="false">' + svgIcon(it.icon) + '</div>'
                    : '<div class="cico">' + svgIcon(it.icon) + '</div>';
    return '<button class="' + cls + '" data-act="' + it.act + '" data-key="' + it.key + '" title="' + (it.locked ? it.lockTxt : it.name) + '">' +
      (idx < 9 ? '<span class="hot">' + fa(idx + 1) + '</span>' : '') +
      (it.count ? '<span class="cnt">' + fa(it.count) + '</span>' : '') +
      ico +
      '<div class="cname">' + it.name + '</div>' +
      '<div class="ccost">' + svgIcon('money') + fa(it.cost) + (it.fuel ? svgIcon('fuel', 'fuelI') : '') + '</div></button>';
  }).join('');
}
function onCardClick(act, key) {
  const p = S.players[S.localPlayer]; if (!p) return;
  if (act === 'build') {
    startPlacement(key);
  } else if (act === 'train') {
    const d = UNITS[key];
    const needType = d.from;
    if (!unitUnlocked(p, key)) { toast('ابتدا رادار بسازید', 'err'); sfx('error'); return; }
    if (d.cat !== 'inf' && p.fuelLow) { toast('سوخت ندارید! پالایشگاه را کنار چاه نفت بسازید', 'err'); sfx('error'); return; }
    // Routing: if a specific producer is selected it alone builds; otherwise the work is
    // distributed across all matching producers (shortest queue first, oldest on ties).
    const bp = pickProducer(p, needType, S.selectedB || 0);
    if (!bp) {
      toast('ابتدا ' + bldName(p.faction, needType) + ' بسازید', 'err'); sfx('error'); return;
    }
    if (bp.queue.length >= 5) { toast('صف تولید این ساختمان پر است', 'err'); sfx('error'); return; }
    if (p.credits < d.cost) { toast('اعتبار کافی نیست', 'err'); sfx('error'); return; }
    issueCommand({ k: 'train', bid: bp.id, key });
    sfx('click');
    updateHud(0.2);
  }
}
function activeQueueBuilding() {
  const p = S.players[S.localPlayer]; if (!p) return null;
  if (S.selectedB) { const b = findEnt(S.selectedB); if (b && b.kind === 'b' && b.team === p.id && b.queue.length) return b; }
  const wantType = UI.tab === 'inf' ? 'barracks' : UI.tab === 'veh' ? 'factory' : UI.tab === 'air' ? 'airfield' : null;
  let best = null, bl = 0;
  for (const b of S.buildings) {
    if (b.team !== p.id || !b.queue.length) continue;
    if (wantType && b.type !== wantType) continue;
    if (b.queue.length > bl) { bl = b.queue.length; best = b; }
  }
  if (best) return best;
  for (const b of S.buildings) if (b.team === p.id && b.queue.length) return b;
  return null;
}
function renderQueue() {
  const p = S.players[S.localPlayer]; if (!p) return;
  const b = activeQueueBuilding();
  const el = $('queue');
  if (!b) { if (el.innerHTML) el.innerHTML = ''; return; }
  let html = '';
  b.queue.forEach((q, i) => {
    const d = UNITS[q.type];
    html += '<button class="qitem" data-bid="' + b.id + '" title="لغو: ' + d.name + '">' + svgIcon(d.arch) +
      (i === 0 ? '<span class="qprog" style="width:' + Math.round(clamp(q.progress, 0, 1) * 100) + '%"></span>' : '') + '</button>';
  });
  if (el.innerHTML !== html) el.innerHTML = html;
}
function onQueueClick(e) {
  const it = e.target.closest('.qitem'); if (!it) return;
  issueCommand({ k: 'cancel', bid: parseInt(it.dataset.bid, 10) });
  sfx('click'); UI.cardSig = '';
}

// =====================================================================
// Selection info
// =====================================================================
const AIR_STATE_FA = { landed: 'روی باند (آماده)', takeoff: 'در حال برخاستن', outbound: 'در حال پرواز به هدف', attack: 'حملهٔ هوایی', loiter: 'گشت‌زنی بر فراز هدف', rtb: 'بازگشت به فرودگاه', landing: 'در حال فرود', rearm: 'بارگیری مجدد', hover: 'شناور' };
function updateSelInfo() {
  const p = S.players[S.localPlayer]; if (!p) return;
  const el = $('selInfo');
  let sig = '';
  const sel = S.selection.map(findEnt).filter(e => e && e.hp > 0);
  if (UI.placeType) sig = 'place:' + UI.placeType + ':' + Math.round(p.credits) + ':' + (UI.ghostValid ? 1 : 0) + ':' + UI._ghostReason;
  else if (UI.abilityKey) sig = 'abil:' + UI.abilityKey;
  else if (sel.length === 1) {
    const e = sel[0];
    sig = e.id + ':' + Math.round(e.hp) + ':' + (e.queue ? e.queue.map(q => q.type + Math.round(q.progress * 20)).join(',') : '') + ':' + Math.round(e.cargo || 0) + ':' + (e.built ? 1 : 0) + ':' + Math.round((e.progress || 0) * 20) + ':' + (e.af || '') + ':' + (e.ammo || 0);
  } else if (sel.length > 1) sig = 'multi:' + sel.length + ':' + Math.round(sel.reduce((s, e) => s + e.hp, 0) / 10) + ':' + sel[0].type;
  else sig = 'none';
  if (sig === UI.selSig) return;
  UI.selSig = sig;
  if (sig === 'none') { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  if (UI.placeType) {
    const def = BUILDINGS[UI.placeType];
    el.innerHTML = '<div class="sicon">' + svgIcon(UI.placeType) + '</div><div class="sinfo"><div class="sname">' + bldName(p.faction, UI.placeType) + '</div>' +
      '<div class="sdesc" style="color:' + (UI.ghostValid ? '#9ff0a0' : '#ff8b80') + '">' + (UI.ghostValid ? 'محل مناسب است — برای ساخت لمس/کلیک کنید' : (UI._ghostReason || 'محل نامناسب است')) + '</div>' +
      '<div class="sdesc">هزینه: ' + fa(def.cost) + ' • برق: ' + (def.power > 0 ? '+' : '') + fa(def.power) + '</div>' +
      (UI.placeType === 'refinery' ? '<div class="sdesc" style="color:#ffd166">پالایشگاه فقط وقتی سوخت تولید می‌کند که کنار چاه نفت (ذخیرهٔ سیاه براق) و در فاصلهٔ کمتر از ۱۵۰ ساخته شود — حلقه‌های طلایی روی نقشه محل‌های مناسب را نشان می‌دهند</div>' : '') + '</div>' +
      '<button class="mbtn small" id="selCancel">لغو</button>';
  } else if (UI.abilityKey) {
    const ab = UI.abilityKey === 'super' ? Object.assign({}, ABILITIES.super, { name: SUPERWEAPONS[p.faction].name, desc: SUPERWEAPONS[p.faction].desc, icon: SUPERWEAPONS[p.faction].icon }) : ABILITIES[UI.abilityKey];
    el.innerHTML = '<div class="sicon">' + svgIcon(ab.icon) + '</div><div class="sinfo"><div class="sname">' + ab.name + '</div>' +
      '<div class="sdesc">' + ab.desc + '</div><div class="sdesc" style="color:#9ff0a0">هدف را روی نقشه انتخاب کنید</div></div>' +
      '<button class="mbtn small" id="selCancel">لغو</button>';
  } else if (sel.length === 1) {
    const e = sel[0];
    const isB = e.kind === 'b';
    const name = isB ? e.name : e.def.name;
    const icon = isB ? e.type : e.def.arch;
    const ratio = clamp(e.hp / e.maxHp, 0, 1);
    let desc = '';
    if (isB) {
      if (!e.built) desc = 'در حال ساخت… ' + fa(Math.round(e.progress * 100)) + '٪' + (e.builders > 0 ? ' • بیل مکانیکی در محل' : ' • در انتظار بیل مکانیکی');
      else if (e.queue.length) { const q = e.queue[0]; desc = 'در حال ساخت: ' + UNITS[q.type].name + ' (' + fa(Math.round(q.progress * 100)) + '٪)'; }
      else desc = 'برق: ' + (e.def.power > 0 ? '+' : '') + fa(e.def.power) + (e.def.income ? ' • درآمد: ' + fa(e.def.income) + '/ثانیه' : '');
    } else if (e.air) {
      desc = (AIR_STATE_FA[e.af] || '') + (e.ammoMax ? ' • مهمات: ' + fa(e.ammo) + '/' + fa(e.ammoMax) : '');
    } else if (e.def.arch === 'harvester') {
      desc = 'محموله: ' + fa(Math.round(e.cargo)) + '/' + fa(HARVEST_CAP) + ' • ' + ({ harvest: 'در حال برداشت', mining: 'در حال استخراج', return: 'بازگشت به پالایشگاه', unload: 'تخلیه', idle: 'بی‌کار', move: 'در حرکت' }[e.state] || '');
    } else {
      desc = 'آسیب: ' + fa(e.def.dmg) + ' • برد: ' + fa(e.def.range);
    }
    el.innerHTML = '<div class="sicon">' + svgIcon(icon) + '</div><div class="sinfo"><div class="sname">' + name + '</div>' +
      '<div class="shp"><div class="sbar"><i style="width:' + Math.round(ratio * 100) + '%"></i></div><span>' + fa(Math.round(e.hp)) + '/' + fa(e.maxHp) + '</span></div>' +
      '<div class="sdesc">' + desc + '</div></div>' +
      (isB && !e.built ? '<button class="mbtn small" id="selCancelSite">لغو ساخت</button>' : '') +
      (isB && e.built && e.queue.length ? '<button class="mbtn small" id="selCancelQ">لغو تولید</button>' : '') +
      (isB && e.built && e.type !== 'cc' && e.team === p.id ? '<button class="mbtn small" id="selSell">فروش: +' + fa(Math.round(e.def.cost * 0.5)) + '</button>' : '');
  } else if (sel.length > 1) {
    const first = sel[0];
    el.innerHTML = '<div class="sicon">' + svgIcon(first.def ? first.def.arch : first.type) + '</div><div class="sinfo"><div class="sname">' + fa(sel.length) + ' نیرو انتخاب شده</div>' +
      '<div class="sdesc">برای حرکت روی زمین و برای حمله روی دشمن بزنید</div></div>' +
      '<button class="mbtn small" id="selStop">توقف</button>';
  }
  const c = $('selCancel'); if (c) c.onclick = () => { UI.placeType = null; UI.abilityKey = null; setGhostVisible(false); UI.selSig = ''; sfx('click'); };
  const cq = $('selCancelQ'); if (cq) cq.onclick = () => { issueCommand({ k: 'cancel', bid: S.selection[0] }); sfx('click'); UI.selSig = ''; };
  const cs = $('selCancelSite'); if (cs) cs.onclick = () => { issueCommand({ k: 'cancelBuild', bid: S.selection[0] }); toast('ساخت لغو شد و ۶۰٪ هزینه بازگشت', ''); sfx('click'); UI.selSig = ''; };
  const st = $('selStop'); if (st) st.onclick = () => { stopSelected(); };
  const sl = $('selSell'); if (sl) sl.onclick = () => { issueCommand({ k: 'sell', bid: S.selection[0] }); sfx('click'); UI.selSig = ''; };
}

// =====================================================================
// HUD update
// =====================================================================
function updateHud(rdt) {
  if (S.mode !== 'playing') return;
  UI.hudT -= rdt; UI.miniT -= rdt;
  if (UI.hudT <= 0) {
    UI.hudT = 0.15;
    const p = S.players[S.localPlayer];
    if (p) {
      $('hMoney').textContent = fa(Math.floor(p.credits));
      let inc = 0; for (const b of S.buildings) if (b.team === p.id && b.built && b.def.income) inc += b.def.income;
      $('hIncome').textContent = inc > 0 ? '+' + fa(inc) + '/ث' : '';
      $('hPower').textContent = fa(p.powerProd) + '/' + fa(p.powerUse);
      $('hPowerBox').classList.toggle('bad', !p.powerOk);
      $('hFuel').textContent = fa(Math.floor(p.fuel)) + (p.fuelProd > 0 ? ' +' + faNum(p.fuelProd, 1) : '');
      // level badge + xp progress
      {
        const lvl = p.level || 1;
        const xp = p.xp || 0;
        const lo = LEVEL_XP[lvl - 1], hi = lvl < 3 ? LEVEL_XP[lvl] : LEVEL_XP[2];
        const prog = lvl >= 3 ? 1 : clamp((xp - lo) / Math.max(1, hi - lo), 0, 1);
        const ln = $('hudLevelNum'), lf = $('hudLevelFill'), lb = $('hudLevel');
        if (ln) ln.textContent = fa(lvl);
        if (lf) lf.style.width = Math.round(prog * 100) + '%';
        if (lb) { lb.classList.toggle('max', lvl >= 3); lb.title = 'سطح ' + fa(lvl) + (lvl < 3 ? ' — تا سطح ' + fa(lvl + 1) + ': ' + fa(Math.max(0, Math.ceil(hi - xp))) + ' امتیاز' : ' — سوپرواپن باز است'); }
      }
      $('hFuelBox').classList.toggle('bad', !!p.fuelLow || p.fuel < 15);
      let warns = '';
      if (!p.powerOk) warns += '<div class="warn">' + svgIcon('warn') + 'کمبود برق! ' + fa(p.powerUse - p.powerProd) + ' برق کم است — دفاع‌ها و تولید از کار افتادند</div>';
      if (p.fuelLow) warns += '<div class="warn">' + svgIcon('fuel') + 'سوخت تمام شد! خودروها و هواپیماها از کار افتادند</div>';
      else if (p.fuel < 15 && p.fuelProd <= 0) warns += '<div class="warn amber">' + svgIcon('fuel') + 'سوخت در حال تمام‌شدن است — پالایشگاه را کنار چاه نفت بسازید</div>';
      let refNoOil = 0;
      for (const b of S.buildings) {
        if (b.team === p.id && b.built && b.type === 'refinery') {
          let near = false; for (const o of S.M.oils) if (dist2(o.x, o.z, b.x, b.z) < 150 * 150) { near = true; break; }
          if (!near) refNoOil++;
        }
      }
      if (refNoOil > 0) warns += '<div class="warn amber">' + svgIcon('warn') + fa(refNoOil) + ' پالایشگاه به چاه نفت نزدیک نیست و سوخت تولید نمی‌کند</div>';
      if (warns !== UI.warnSig) { UI.warnSig = warns; $('warnBar').innerHTML = warns; }
      const st = $('speedTag');
      if (S.paused) { st.classList.remove('hidden'); st.innerHTML = svgIcon('pause') + 'توقف'; }
      else if (S.speed !== 1) { st.classList.remove('hidden'); st.textContent = 'سرعت ' + faNum(S.speed, 2) + '×'; }
      else st.classList.add('hidden');
      $('btnPause').classList.toggle('on', S.paused);
    }
    rebuildCards(false);
    renderQueue();
    updateAbilityBar();
    updateSelInfo();
    // contextual hint line
    {
      let hint;
      if (UI.placeType) hint = 'محل ساخت «' + bldName(p.faction, UI.placeType) + '» را روی نقشه انتخاب کنید — بیل مکانیکی به محل اعزام می‌شود';
      else if (UI.abilityKey) hint = 'محل هدف «' + (UI.abilityKey === 'super' ? SUPERWEAPONS[p.faction].name : ABILITIES[UI.abilityKey].name) + '» را روی نقشه انتخاب کنید';
      else if (UI.boxMode) hint = 'حالت انتخاب گروهی فعال است: روی زمین بکشید تا کادر انتخاب رسم شود';
      else if (S.modeTag === 'attackmove') hint = 'حالت حمله‌به‌حرکت: هدف را روی نقشه بزنید تا نیروها پیشروی و هر دشمنی را در مسیر بزنند';
      else if (!S.selection.length) hint = 'برای شروع یک واحد یا ساختمان را لمس کنید؛ ساخت و آموزش از نوار پایین انجام می‌شود';
      else {
        const selE = S.selection.map(findEnt).filter(e => e && e.hp > 0);
        if (selE.length === 1 && selE[0].kind === 'b') hint = 'ساختمان انتخاب شد — با زدن کارت‌های پایین نیرو بسازید؛ برای لغو ساخت روی صف بزنید';
        else if (selE.length && selE[0].kind === 'u') hint = 'برای حرکت روی زمین و برای حمله روی دشمن بزنید • دو ضربه سریع روی یک واحد: انتخاب همهٔ هم‌نوع‌ها';
        else hint = 'برای حمله روی دشمن و برای حرکت روی زمین بزنید';
      }
      if (hint !== UI._hint) { UI._hint = hint; const ht = $('hintText'); if (ht) ht.textContent = hint; }
    }
    if (UI.placeType && UI.ghost && UI.ghost.visible) {
      const w = Input.lastGround; if (w) updateGhost(w.x, w.z);
    }
  }
  if (UI.miniT <= 0) { UI.miniT = 0.2; drawMinimap(); }
}

function drawMinimap() {
  const cv = $('minimap'); if (!cv || !S.M) return;
  const ctx = cv.getContext('2d');
  const W = 132, H = 99;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  let base = UI.baseMini[S.mapId];
  if (!base) {
    base = document.createElement('canvas'); base.width = 160; base.height = 120;
    drawMapImage(base.getContext('2d'), S.M, 160, 120, {});
    UI.baseMini[S.mapId] = base;
  }
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(base, 0, 0, W, H);
  const sx = W / WORLD_W, sz = H / WORLD_H;
  const lp = S.players[S.localPlayer];
  const myTeam = lp ? lp.team : 1;
  for (const o of S.M.ores) {
    if (o.credits > 0 && (S.mode !== 'playing' || isExplored(o.x, o.z))) {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(o.x * sx - 1.5, o.z * sz - 1.5, 3, 3);
    }
  }
  for (const o of S.M.oils) {
    if (S.mode !== 'playing' || isExplored(o.x, o.z)) { ctx.fillStyle = '#ff9d5c'; ctx.fillRect(o.x * sx - 1.5, o.z * sz - 1.5, 3, 3); }
  }
  // flag pins at each base / start point
  if (S.M.bases) {
    if (!UI._miniFlag) UI._miniFlag = {};
    for (let i = 0; i < S.M.bases.length; i++) {
      const bs = S.M.bases[i];
      let owner = null;
      for (const pl of S.players) if (pl.spawnIndex === i) { owner = pl; break; }
      if (!owner) continue;
      const vis = owner.team === myTeam || (S.mode !== 'playing') || isExplored(bs.x, bs.z);
      if (!vis) continue;
      const fx = bs.x * sx, fz = bs.z * sz;
      if (!UI._miniFlag[owner.faction]) { const fc = document.createElement('canvas'); fc.width = 22; fc.height = 15; paintFlagCanvas(fc.getContext('2d'), owner.faction, 22, 15); UI._miniFlag[owner.faction] = fc; }
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(fx - 9.5, fz - 9.5, 19, 15);
      ctx.drawImage(UI._miniFlag[owner.faction], fx - 8.5, fz - 8.5, 17, 11.5);
    }
  }
  for (const b of S.buildings) {
    const p = S.players[b.team];
    const vis = b.team === S.localPlayer || (p && p.team === myTeam) || fogAt(b.x, b.z) >= 1;
    if (!vis) continue;
    ctx.fillStyle = p ? p.color : '#fff';
    const r = Math.max(2, b.def.radius * sx * 1.1);
    ctx.fillRect(b.x * sx - r, b.z * sz - r, r * 2, r * 2);
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.strokeRect(b.x * sx - r, b.z * sz - r, r * 2, r * 2);
  }
  for (const u of S.units) {
    const p = S.players[u.team];
    if (!p) continue;
    const own = p.team === myTeam;
    if (!own && !isVisible(u.x, u.z)) continue;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(u.x * sx, u.z * sz, u.air ? 2.2 : 1.8, 0, TAU); ctx.fill();
  }
  for (const rz of S.reconZones) if (rz.team === myTeam) {
    ctx.strokeStyle = 'rgba(127,224,255,.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(rz.x * sx, rz.z * sz, rz.r * sx, 0, TAU); ctx.stroke();
  }
  if (S.fogEnabled && S.fogCanvas && S.mode === 'playing') {
    // stack the soft veil twice so the minimap keeps readable contrast
    ctx.globalAlpha = 0.85;
    ctx.drawImage(S.fogCanvas, 0, 0, W, H);
    ctx.drawImage(S.fogCanvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  const c = R3.cam;
  const vw = Math.max(18, c.dist * 0.55 * sx), vh = Math.max(14, c.dist * 0.42 * sz);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
  ctx.strokeRect(c.tx * sx - vw / 2, c.tz * sz - vh / 2, vw, vh);
}

// =====================================================================
// Selection helpers
// =====================================================================
function selectedOwnUnits() {
  const out = [];
  for (const id of S.selection) {
    const e = findEnt(id);
    if (e && e.kind === 'u' && e.team === S.localPlayer && e.hp > 0) out.push(e);
  }
  return out;
}
function selectUnits(ids) {
  S.selection = ids.slice(0, 80);
  S.selectedB = 0;
  if (ids.length) { S.modeTag = 'normal'; sfx('select'); }
  UI.selSig = '';
}
function selectBuilding(b) {
  S.selection = [b.id]; S.selectedB = b.id; sfx('select'); UI.selSig = '';
  if (b.team === S.localPlayer) {
    if (b.type === 'barracks') { UI.tab = 'inf'; renderTabs(); UI.cardSig = ''; }
    else if (b.type === 'factory') { UI.tab = 'veh'; renderTabs(); UI.cardSig = ''; }
    else if (b.type === 'airfield') { UI.tab = 'air'; renderTabs(); UI.cardSig = ''; }
  }
}
function deselect() { S.selection = []; S.selectedB = 0; UI.selSig = ''; }
function selectAllCombat() {
  const ids = [];
  for (const u of S.units) {
    if (u.team !== S.localPlayer || u.hp <= 0 || u.dead) continue;
    if (u.def.range > 0) ids.push(u.id);
  }
  if (!ids.length) { toast('نیروی رزمی ندارید', ''); sfx('deny'); return; }
  selectUnits(ids);
  toast(fa(Math.min(ids.length, 80)) + ' واحد انتخاب شد', 'ok');
  sfx('select');
}
function stopSelected() {
  const us = selectedOwnUnits();
  if (!us.length) return;
  issueCommand({ k: 'stop', ids: us.map(u => u.id) });
  sfx('click');
}
function toggleBoxMode(force) {
  UI.boxMode = force !== undefined ? !!force : !UI.boxMode;
  const b = $('btnBoxSelect'); if (b) b.classList.toggle('on', UI.boxMode);
  if (UI.boxMode) { UI.placeType = null; UI.abilityKey = null; setGhostVisible(false); toast('انتخاب کادری: روی زمین بکشید تا واحدها انتخاب شوند', ''); }
  sfx('click');
}

function pickEntity(sx, sy) {
  if (!S.M || !R3.ok) return null;
  const rect = R3.canvas.getBoundingClientRect();
  const pxPerUnit = rect.height / (0.82 * R3.cam.dist);
  let best = null, bs = 1e9;
  const lp = S.players[S.localPlayer];
  const myTeam = lp ? lp.team : 1;
  function test(e, rad, y) {
    if (e.hp <= 0 || e.dead) return;
    const own = e.team === S.localPlayer || (S.players[e.team] && S.players[e.team].team === myTeam);
    if (!own) {
      if (e.kind === 'u' && !isVisible(e.x, e.z)) return;
      if (e.kind === 'b' && !isExplored(e.x, e.z)) return;
    }
    const sp = worldToScreen(e.x, y, e.z);
    if (sp.behind) return;
    const d = Math.hypot(sp.x - sx, sp.y - sy);
    const thr = Math.max(36, rad * pxPerUnit * 1.3 + 18); // generous tap target (touch-friendly)
    if (d > thr) return;
    let score = d / thr;
    if (e.kind === 'b') score += 0.25;
    if (own && e.kind === 'u') score -= 0.1;
    if (score < bs) { bs = score; best = e; }
  }
  for (const u of S.units) test(u, u.def.radius + (u.air ? 10 : 9), u.y + (u.air ? 0 : 2));
  for (const b of S.buildings) test(b, b.def.radius * 0.95, S.M.heightAt(b.x, b.z) + 6);
  return best;
}

function addPingMarker(x, z, color) { addPulseRing(x, z, 16, color); }

function handleTap(sx, sy, shift) {
  const w = screenToGround(sx, sy);
  if (!w) return;
  Input.lastGround = w;
  if (UI.placeType) { tryPlaceAt(w.x, w.z); return; }
  if (UI.abilityKey) {
    const key = UI.abilityKey; UI.abilityKey = null;
    issueCommand({ k: 'ability', key, x: w.x, z: w.z });
    UI.abilSig = '';
    return;
  }
  const ent = pickEntity(sx, sy);
  if (ent) {
    const p = S.players[ent.team];
    const myTeam = S.players[S.localPlayer].team;
    if (p && p.team === myTeam) {
      if (ent.kind === 'b') { selectBuilding(ent); UI.lastTap = null; }
      else {
        // double-tap / double-click: select all own units of the same type
        const now = performance.now();
        const lt = UI.lastTap;
        if (!shift && lt && lt.type === ent.type && now - lt.t < 380 && Math.hypot(sx - lt.x, sy - lt.y) < 34) {
          const ids = [];
          for (const u of S.units) if (u.team === S.localPlayer && u.type === ent.type && u.hp > 0 && !u.dead) ids.push(u.id);
          selectUnits(ids);
          toast(fa(Math.min(ids.length, 80)) + ' واحد انتخاب شد', 'ok');
          UI.lastTap = null;
          return;
        }
        UI.lastTap = { type: ent.type, t: now, x: sx, y: sy };
        const cur = selectedOwnUnits();
        if (shift) {
          const ids = cur.map(u => u.id);
          if (ids.includes(ent.id)) selectUnits(ids.filter(i => i !== ent.id)); else selectUnits(ids.concat([ent.id]));
        } else selectUnits([ent.id]);
      }
    } else {
      UI.lastTap = null;
      const us = selectedOwnUnits().filter(u => u.def.range > 0 && canHit(u, ent));
      if (us.length) { issueCommand({ k: 'attack', ids: us.map(u => u.id), tid: ent.id }); sfx('order'); addPingMarker(ent.x, ent.z, 0xff5a4a); }
      else if (shift) { S.selection = [ent.id]; S.selectedB = 0; UI.selSig = ''; }
      else { toast('برای حمله ابتدا نیروی خودی انتخاب کنید', ''); }
    }
    return;
  }
  UI.lastTap = null;
  const us = selectedOwnUnits();
  if (us.length) {
    const am = S.modeTag === 'attackmove';
    issueCommand({ k: 'move', ids: us.map(u => u.id), x: w.x, z: w.z, am });
    if (am) { S.modeTag = 'normal'; toast('حمله‌به‌حرکت اجرا شد', ''); }
    sfx('order'); addPingMarker(w.x, w.z, am ? 0xffb454 : 0x8ef29a);
  } else {
    deselect();
  }
}

function handleRightClick(sx, sy) {
  const w = screenToGround(sx, sy); if (!w) return;
  const us = selectedOwnUnits(); if (!us.length) return;
  const ent = pickEntity(sx, sy);
  if (ent && S.players[ent.team].team !== S.players[S.localPlayer].team) {
    const can = us.filter(u => u.def.range > 0 && canHit(u, ent));
    if (can.length) { issueCommand({ k: 'attack', ids: can.map(u => u.id), tid: ent.id }); sfx('order'); addPingMarker(ent.x, ent.z, 0xff5a4a); return; }
  }
  issueCommand({ k: 'move', ids: us.map(u => u.id), x: w.x, z: w.z, am: S.modeTag === 'attackmove' });
  S.modeTag = 'normal'; sfx('order'); addPingMarker(w.x, w.z, 0x8ef29a);
}

// =====================================================================
// Pointer / touch input (gesture state is re-baselined on every down/up)
// =====================================================================
const Input = {
  pointers: new Map(), mode: null, downX: 0, downY: 0, lastX: 0, lastY: 0, moved: false, button: 0,
  pDist: 0, pAngle: 0, pMidX: 0, pMidY: 0, pMidY0: 0, pYaw0: 0, pEl0: 0, pZoom0: 0,
  pinchT: 0, pinchMoved: false, twoTap: false,
  lastGround: null, shiftDown: false, miniDrag: false, miniId: -1, marqueeEl: null,
};

function inputReset() {
  Input.pointers.clear(); Input.mode = null; Input.moved = false;
  hideMarquee();
  Input.miniDrag = false; Input.miniId = -1;
}
function ptsSorted() {
  const a = [];
  for (const [id, p] of Input.pointers) a.push(p);
  return a;
}
// Recompute gesture baseline from the currently active pointers. Never moves the camera.
function rebaseline() {
  const pts = ptsSorted();
  if (pts.length >= 3) {
    let sx = 0, sy = 0; for (let i = 0; i < 3; i++) { sx += pts[i].x; sy += pts[i].y; }
    Input.mode = 'tilt3';
    Input.pMidX = sx / 3; Input.pMidY = sy / 3; Input.pMidY0 = Input.pMidY;
    Input.pEl0 = R3.cam.tel;
    Input.moved = true;
    hideMarquee();
  } else if (pts.length === 2) {
    const a = pts[0], b = pts[1];
    Input.mode = 'pinch';
    Input.pDist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    Input.pAngle = Math.atan2(b.y - a.y, b.x - a.x);
    Input.pMidX = (a.x + b.x) / 2; Input.pMidY = (a.y + b.y) / 2; Input.pMidY0 = Input.pMidY;
    Input.pYaw0 = R3.cam.tyaw; Input.pEl0 = R3.cam.tel; Input.pZoom0 = R3.cam.tdist;
    Input.moved = true;
    hideMarquee();
  } else if (pts.length === 1) {
    const p = pts[0];
    Input.mode = (p.type === 'mouse') ? (p.button === 1 ? 'pan' : (p.button === 2 ? 'rpan' : 'left')) : (UI.boxMode ? 'box' : 'touch');
    Input.lastX = p.x; Input.lastY = p.y; Input.downX = p.sx; Input.downY = p.sy;
    Input.button = p.button;
  } else {
    Input.mode = null;
  }
}

function initInput() {
  const dok = $('defeatOk'); if (dok) dok.onclick = () => { const bn = $('defeatBanner'); if (bn) bn.classList.remove('show'); };
  const cv = R3.canvas;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', onPointerDown);
  cv.addEventListener('pointermove', onPointerMove);
  cv.addEventListener('pointerup', onPointerUp);
  cv.addEventListener('pointercancel', onPointerUp);
  cv.addEventListener('lostpointercapture', (e) => { if (Input.pointers.has(e.pointerId)) onPointerUp(e); });
  cv.addEventListener('wheel', (e) => {
    if (S.mode !== 'playing') return;
    e.preventDefault();
    camZoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.12 : 0.89);
  }, { passive: false });
  // minimap
  const mm = $('minimap');
  const miniJump = (e) => {
    const r = mm.getBoundingClientRect();
    const x = clamp((e.clientX - r.left) / r.width, 0, 1) * WORLD_W;
    const z = clamp((e.clientY - r.top) / r.height, 0, 1) * WORLD_H;
    R3.cam.ttx = x; R3.cam.ttz = z; clampCam(R3.cam);
  };
  mm.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    Input.miniDrag = true; Input.miniId = e.pointerId;
    try { mm.setPointerCapture(e.pointerId); } catch (er) {}
    miniJump(e);
  });
  mm.addEventListener('pointermove', (e) => { if (Input.miniDrag && e.pointerId === Input.miniId) miniJump(e); });
  const miniEnd = (e) => { if (e.pointerId === Input.miniId) { Input.miniDrag = false; Input.miniId = -1; } };
  mm.addEventListener('pointerup', miniEnd);
  mm.addEventListener('pointercancel', miniEnd);
  mm.addEventListener('contextmenu', e => e.preventDefault());
  // keyboard
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift') Input.shiftDown = false; });
  window.addEventListener('blur', inputReset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) inputReset(); });
  AudioSys.bindUnlock();
}

function onPointerDown(e) {
  if (S.mode !== 'playing' || UI.paused) return;
  if (e.target !== R3.canvas) return;
  e.preventDefault();
  Input.shiftDown = !!e.shiftKey;
  Input.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType || 'mouse', button: e.button || 0 });
  try { R3.canvas.setPointerCapture(e.pointerId); } catch (er) {}
  if (Input.pointers.size === 1) { Input.moved = false; Input.pinchMoved = false; Input.twoTap = false; }
  if (Input.pointers.size === 2) { Input.pinchT = performance.now(); Input.pinchMoved = false; }
  rebaseline();
  if (UI.placeType) {
    const w = screenToGround(e.clientX, e.clientY);
    if (w) { Input.lastGround = w; updateGhost(w.x, w.z); }
  }
}

function onPointerMove(e) {
  const p = Input.pointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (S.mode !== 'playing' || UI.paused) return;
  if (Input.mode === 'pinch' && Input.pointers.size >= 2) {
    const pts = ptsSorted();
    const a = pts[0], b = pts[1];
    const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    // pan with the centroid
    const dxm = midX - Input.pMidX, dym = midY - Input.pMidY;
    if (!Input.pinchMoved) {
      let maxMove = 0;
      for (const q of pts) maxMove = Math.max(maxMove, Math.hypot(q.x - q.sx, q.y - q.sy));
      if (maxMove > 14 || Math.abs(d - Input.pDist) > 14) Input.pinchMoved = true;
    }
    // horizontal pan with the centroid (content follows the fingers, same as one-finger pan)
    if (dxm) camPanByScreen(dxm, 0);
    // zoom relative to the gesture baseline distance; ignore sub-2% jitter so tilt/rotate/pan never drift the camera
    if (Input.pDist > 10) {
      const ratio = d / Input.pDist;
      if (Math.abs(ratio - 1) > 0.02) {
        camZoomAt(midX, midY, 1 / ratio);
        Input.pDist = d;
      }
    }
    // rotate relative to the gesture baseline angle
    let da = ang - Input.pAngle;
    if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.8) R3.cam.tyaw = clamp(Input.pYaw0 - da, -CAM_YAW_MAX, CAM_YAW_MAX);
    // vertical two-finger drag tilts the camera: dragging fingers DOWN raises the view to a more top-down angle
    R3.cam.tel = clamp(Input.pEl0 + (midY - Input.pMidY0) * 0.0034, CAM_EL_MIN, CAM_EL_MAX);
    Input.pMidX = midX;
    return;
  }
  if (Input.mode === 'tilt3' && Input.pointers.size >= 3) {
    const pts = ptsSorted();
    const midY = (pts[0].y + pts[1].y + pts[2].y) / 3;
    // three-finger vertical drag: up = steeper (more top-down), down = flatter (toward horizon)
    R3.cam.tel = clamp(Input.pEl0 - (midY - Input.pMidY0) * 0.0032, CAM_EL_MIN, CAM_EL_MAX);
    return;
  }
  if (!Input.mode) return;
  const dx = e.clientX - Input.lastX, dy = e.clientY - Input.lastY;
  if (!Input.moved && Math.hypot(e.clientX - Input.downX, e.clientY - Input.downY) > 10) Input.moved = true;
  if (Input.moved) {
    if (Input.mode === 'touch' || Input.mode === 'pan' || Input.mode === 'rpan') {
      camPanByScreen(dx, dy);
      if (UI.placeType && Input.mode === 'touch') setGhostVisible(false);
    } else if (Input.mode === 'left') {
      showMarquee(Input.downX, Input.downY, e.clientX, e.clientY);
    } else if (Input.mode === 'box') {
      showMarquee(Input.downX, Input.downY, e.clientX, e.clientY);
    }
  } else if (UI.placeType) {
    const w = screenToGround(e.clientX, e.clientY);
    if (w) { Input.lastGround = w; updateGhost(w.x, w.z); }
  }
  Input.lastX = e.clientX; Input.lastY = e.clientY;
}

function onPointerUp(e) {
  if (!Input.pointers.has(e.pointerId)) return;
  Input.pointers.delete(e.pointerId);
  try { R3.canvas.releasePointerCapture(e.pointerId); } catch (er) {}
  const prevMode = Input.mode;
  if (Input.pointers.size >= 1) {
    // two-finger tap: both fingers landed and one lifted quickly with no movement -> deselect
    if (prevMode === 'pinch' && !Input.twoTap && !Input.pinchMoved && (performance.now() - Input.pinchT) < 420) {
      Input.twoTap = true;
      deselect();
      if (UI.placeType) { UI.placeType = null; if (typeof setGhostVisible === 'function') setGhostVisible(false); if (typeof rebuildCards === 'function') rebuildCards(true); }
      if (typeof sfx === 'function') sfx('click');
      Input.moved = true;
    }
    // one finger lifted from a pinch/tilt: re-baseline without touching the camera; suppress the tap
    rebaseline();
    if (prevMode === 'pinch' || prevMode === 'tilt3') Input.moved = true;
    hideMarquee();
    return;
  }
  Input.mode = null;
  if (S.mode !== 'playing' || UI.paused || prevMode === 'pinch' || prevMode === 'tilt3') { hideMarquee(); return; }
  const sx = e.clientX, sy = e.clientY;
  if (prevMode === 'left') {
    if (Input.moved) finishMarquee(e); else { hideMarquee(); handleTap(sx, sy, e.shiftKey); }
  } else if (prevMode === 'box') {
    if (Input.moved) finishMarquee(e); else { hideMarquee(); handleTap(sx, sy, false); }
  } else if (prevMode === 'rpan') {
    hideMarquee();
    if (!Input.moved) handleRightClick(sx, sy);
  } else if (prevMode === 'touch') {
    hideMarquee();
    if (!Input.moved) handleTap(sx, sy, false);
    else if (UI.placeType) { const w = screenToGround(sx, sy); if (w) { Input.lastGround = w; updateGhost(w.x, w.z); } }
  } else hideMarquee();
}

function showMarquee(x1, y1, x2, y2) {
  if (!Input.marqueeEl) {
    const d = document.createElement('div'); d.id = 'marquee';
    document.body.appendChild(d); Input.marqueeEl = d;
  }
  const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  const m = Input.marqueeEl;
  m.style.display = 'block'; m.style.left = x + 'px'; m.style.top = y + 'px'; m.style.width = w + 'px'; m.style.height = h + 'px';
}
function hideMarquee() { if (Input.marqueeEl) Input.marqueeEl.style.display = 'none'; }
function finishMarquee(e) {
  const m = Input.marqueeEl; if (!m) return;
  const r = m.getBoundingClientRect();
  hideMarquee();
  if (r.width < 12 || r.height < 12) return;
  const ids = [];
  for (const u of S.units) {
    if (u.team !== S.localPlayer || u.hp <= 0 || u.dead) continue;
    const sp = worldToScreen(u.x, u.y + 2, u.z);
    if (sp.behind) continue;
    if (sp.x >= r.left - 12 && sp.x <= r.right + 12 && sp.y >= r.top - 16 && sp.y <= r.bottom + 16) ids.push(u.id);
  }
  if (ids.length) { selectUnits(ids); toast(fa(Math.min(ids.length, 80)) + ' واحد انتخاب شد', 'ok'); }
  else deselect();
  // one-shot: leave box-select mode after a marquee so the player can move/attack right away
  if (UI.boxMode) toggleBoxMode(false);
  UI.lastTap = null;
}

function onKeyDown(e) {
  if (e.key === 'Shift') Input.shiftDown = true;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
  if (S.mode !== 'playing') return;
  if (e.key === 'Escape') {
    if (UI.placeType || UI.abilityKey || UI.boxMode) { UI.placeType = null; UI.abilityKey = null; setGhostVisible(false); if (UI.boxMode) toggleBoxMode(false); UI.selSig = ''; UI.abilSig = ''; }
    else if (UI.paused) resumeGame();
    else pauseGame();
    e.preventDefault(); return;
  }
  if (UI.paused) return;
  if (e.code === 'Space') { e.preventDefault(); pauseGame(); return; }
  if (e.key >= '1' && e.key <= '9') {
    const card = document.querySelectorAll('#cards .card')[parseInt(e.key, 10) - 1];
    if (card) { card.click(); e.preventDefault(); }
    return;
  }
  const kl = e.key.toLowerCase();
  if (kl === 'q' || kl === 'w' || kl === 'e' || kl === 'r') {
    const p = S.players[S.localPlayer];
    const keys = FACTIONS[p.faction].abilities;
    const key = kl === 'r' ? 'super' : keys[kl === 'q' ? 0 : kl === 'w' ? 1 : 2];
    if (key) onAbilityClick(key);
    return;
  }
  if (kl === 'a') { S.modeTag = S.modeTag === 'attackmove' ? 'normal' : 'attackmove'; toast(S.modeTag === 'attackmove' ? 'حالت حمله‌به‌حرکت: هدف را روی نقشه بزنید' : 'حالت حمله‌به‌حرکت خاموش شد', ''); return; }
  if (kl === 's') { stopSelected(); return; }
  if (kl === 'f') { selectAllCombat(); return; }
  if (kl === 'g') { toggleBoxMode(); return; }
  if (kl === 'm') { toggleSound(); return; }
  if (kl === 'x') { selectUnits([]); return; }
  if (kl === 't') { cycleTilt(); return; }
  if (e.key === 'ArrowLeft') R3.cam.ttx -= 90; else if (e.key === 'ArrowRight') R3.cam.ttx += 90;
  else if (e.key === 'ArrowUp') R3.cam.ttz -= 90; else if (e.key === 'ArrowDown') R3.cam.ttz += 90;
  else if (e.key === '+' || e.key === '=') R3.cam.tdist = clamp(R3.cam.tdist * 0.88, CAM_DIST_MIN, CAM_DIST_MAX);
  else if (e.key === '-') R3.cam.tdist = clamp(R3.cam.tdist * 1.13, CAM_DIST_MIN, CAM_DIST_MAX);
}

// =====================================================================
// Pause / speed / sound / quality / transfer
// =====================================================================
function pauseGame() {
  if (S.mode !== 'playing' || UI.paused) return;
  UI.paused = true; S.paused = true; inputReset();
  $('pauseSound').textContent = 'صدا: ' + (UI.soundOn ? 'روشن' : 'خاموش');
  $('pauseQuality').textContent = 'کیفیت گرافیک: ' + qualityLabel();
  showScreen('pause');
}
function resumeGame() {
  UI.paused = false; S.paused = false;
  hideAllScreens(); $('hud').classList.remove('hidden');
}
function toggleSound() {
  UI.soundOn = !UI.soundOn;
  AudioSys.setMuted(!UI.soundOn);
  $('mSoundLbl').textContent = 'صدا: ' + (UI.soundOn ? 'روشن' : 'خاموش');
  const ps = $('pauseSound'); if (ps) ps.textContent = 'صدا: ' + (UI.soundOn ? 'روشن' : 'خاموش');
}
function qualityLabel() { return ({ low: 'کم', medium: 'متوسط', high: 'بالا' })[R3.quality] || 'متوسط'; }
function cycleQuality() {
  const order = ['low', 'medium', 'high'];
  const nq = order[(order.indexOf(R3.quality) + 1) % order.length];
  setQuality(nq);
  $('mQualityLbl').textContent = 'کیفیت: ' + qualityLabel();
  const pq = $('pauseQuality'); if (pq) pq.textContent = 'کیفیت گرافیک: ' + qualityLabel();
  if (S.mode === 'playing') toast('کیفیت گرافیک: ' + qualityLabel() + (nq === 'high' ? ' (سایه‌ها فعال)' : ''), '');
  sfx('click');
}
function cycleTilt() {
  const presets = [0.72, 0.98, 1.24];
  const idx = presets.findIndex(p => p >= R3.cam.tel - 0.06);
  R3.cam.tel = presets[(idx + 1) % presets.length];
  toast('زاویهٔ دید: ' + ({ 0.72: 'مایل', 0.98: 'استاندارد', 1.24: 'از بالا' }[R3.cam.tel] || ''), '');
}
function cycleSpeed() {
  if (S.netMode === 'client') { toast('سرعت بازی را میزبان تعیین می‌کند', ''); return; }
  const opts = [1, 1.5, 2];
  UI.speedIdx = (UI.speedIdx + 1) % opts.length;
  S.speed = opts[UI.speedIdx];
  toast('سرعت بازی: ' + faNum(S.speed, 2) + '×', '');
}

function openTransferModal() {
  const p = S.players[S.localPlayer]; if (!p) return;
  const allies = S.players.filter(q => q.id !== p.id && q.team === p.team && q.alive);
  const body = $('xferBody');
  if (!allies.length) {
    body.innerHTML = '<div class="lan-status">شما هم‌تیمی فعالی ندارید. در نبردهای تیمی می‌توانید پول یا سوخت به هم‌تیمی‌ها بفرستید.</div>';
    $('xferSend').style.display = 'none';
  } else {
    $('xferSend').style.display = '';
    body.innerHTML = '<div class="transfer-row"><div class="opt"><label>گیرنده (هم‌تیمی)</label><select id="xferTo">' +
      allies.map(a => '<option value="' + a.id + '">' + a.name + ' — ' + FACTIONS[a.faction].name + ' (تیم ' + fa(a.team) + ')</option>').join('') + '</select></div></div>' +
      '<div class="xfer-res"><button data-res="credits" class="' + (UI.transferRes === 'credits' ? 'on' : '') + '">' + svgIcon('money') + 'پول</button><button data-res="fuel" class="' + (UI.transferRes === 'fuel' ? 'on' : '') + '">' + svgIcon('fuel') + 'سوخت</button></div>' +
      '<div class="transfer-row"><div class="opt"><label>مقدار</label><input type="number" id="xferAmt" min="1" value="200" inputmode="numeric"></div></div>' +
      '<div class="transfer-row" style="gap:5px"><button class="mbtn small" data-amt="100" style="flex:1">۱۰۰</button><button class="mbtn small" data-amt="250" style="flex:1">۲۵۰</button><button class="mbtn small" data-amt="500" style="flex:1">۵۰۰</button><button class="mbtn small" data-amt="max" style="flex:1">همه</button></div>' +
      '<div class="lan-status" style="margin-top:8px">موجودی شما: پول ' + fa(Math.floor(p.credits)) + ' • سوخت ' + fa(Math.floor(p.fuel)) + '</div>';
    body.querySelectorAll('.xfer-res button').forEach(b => b.onclick = () => {
      UI.transferRes = b.dataset.res;
      body.querySelectorAll('.xfer-res button').forEach(x => x.classList.toggle('on', x === b));
    });
    body.querySelectorAll('[data-amt]').forEach(b => b.onclick = () => {
      const inp = $('xferAmt');
      if (b.dataset.amt === 'max') inp.value = Math.floor(UI.transferRes === 'fuel' ? p.fuel : p.credits);
      else inp.value = b.dataset.amt;
    });
  }
  $('transferModal').classList.remove('hidden');
}
function sendTransfer() {
  const p = S.players[S.localPlayer];
  const to = parseInt($('xferTo').value, 10);
  const amt = parseInt($('xferAmt').value, 10);
  if (S.netMode === 'client') {
    if (!(amt > 0)) { toast('مقدار نامعتبر', 'err'); return; }
    issueCommand({ k: 'transfer', to, res: UI.transferRes, amt });
    toast('درخواست انتقال ارسال شد', 'ok');
  } else {
    const r = transferResources(p, to, UI.transferRes, amt);
    if (r.ok) toast(fa(r.amt) + (UI.transferRes === 'fuel' ? ' سوخت' : ' اعتبار') + ' به هم‌تیمی ارسال شد', 'ok');
    else { toast(r.reason, 'err'); sfx('error'); }
  }
  $('transferModal').classList.add('hidden');
  UI.selSig = '';
}

// =====================================================================
// LAN lobby UI
// =====================================================================
function initLanUI() {
  $('lanName').value = 'فرمانده';
  $('lanAddr').value = defaultRelayUrl();
  $('lobbyFac').innerHTML = FACTION_IDS.map(f => '<option value="' + f + '">' + FACTIONS[f].name + '</option>').join('');
  $('lobbyTeam').innerHTML = [1, 2, 3, 4, 5].map(t => '<option value="' + t + '">تیم ' + fa(t) + '</option>').join('');
  $('lobbyColor').innerHTML = PLAYER_COLORS.map((c, i) => '<option value="' + c + '">رنگ ' + fa(i + 1) + '</option>').join('');
  $('lobbyMap').innerHTML = MAPS.map(m => '<option value="' + m.id + '">' + m.name + ' (' + fa(m.maxPlayers) + ' نفره)</option>').join('');
  $('lobbyDiff').innerHTML = Object.values(DIFFS).map(d => '<option value="' + d.key + '">' + d.label + '</option>').join('');
  $('lobbyBots').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => '<option value="' + i + '">' + fa(i) + ' ربات</option>').join('');

  $('lanHostBtn').onclick = async () => {
    sfx('click');
    UI.lobbyIsHost = true;
    Net.myFaction = UI.setup.faction; Net.myColor = UI.setup.color;
    Net.hostCfg = { mapId: UI.setup.mapId, diff: UI.setup.diff || 'normal', bots: Math.min(UI.setup.botSlots.length, 4), hostSpawn: UI.setup.playerSpawn };
    $('lanStatus').className = 'lan-status'; $('lanStatus').textContent = 'در حال راه‌اندازی اتاق…';
    const ok = await Net.connect('host', $('lanAddr').value, $('lanName').value);
    if (ok) {
      UI.lobby = Net.lobby;
      $('lanConnectPanel').classList.add('hidden'); $('lobbyPanel').classList.remove('hidden');
      renderLobby(Net.lobby);
      appendChat({ sys: true, text: 'اتاق ساخته شد. بازیکنان دیگر با نشانی ' + (Net.lanIp ? Net.lanIp + ':8765' : $('lanAddr').value) + ' به شما می‌پیوندند.' });
    }
  };
  $('lanJoinBtn').onclick = async () => {
    sfx('click');
    UI.lobbyIsHost = false;
    $('lanStatus').className = 'lan-status'; $('lanStatus').textContent = 'در حال اتصال…';
    const ok = await Net.connect('client', $('lanAddr').value, $('lanName').value);
    if (ok) {
      $('lanConnectPanel').classList.add('hidden'); $('lobbyPanel').classList.remove('hidden');
      $('lobbyList').innerHTML = '<div class="lan-status">در انتظار پاسخ میزبان…</div>';
      $('lobbyStart').style.display = 'none';
      $('lobbyReady').disabled = true;
      appendChat({ sys: true, text: 'به سرور متصل شدید. در انتظار ورود به اتاق…' });
    }
  };
  $('lanBack').onclick = () => { Net.disconnect(); showScreen('menu'); };
  $('lobbyLeave').onclick = () => {
    if (Net.connected) Net.send({ t: 'leave', cid: Net.cid });
    Net.disconnect(true); UI.lobby = null; UI.lanInGame = false;
    $('lobbyPanel').classList.add('hidden'); $('lanConnectPanel').classList.remove('hidden');
    $('lanStatus').className = 'lan-status'; $('lanStatus').textContent = 'از اتاق خارج شدید.';
    $('lobbyChat').innerHTML = '';
  };
  $('lobbyReady').onclick = () => {
    if (UI.lobbyIsHost) return;
    const pl = UI.lobby && UI.lobby.players.find(p => p.cid === Net.cid);
    const nr = !(pl && pl.ready);
    Net.sendReady({ ready: nr, faction: $('lobbyFac').value, team: parseInt($('lobbyTeam').value, 10), color: $('lobbyColor').value, name: $('lanName').value });
    sfx('click');
  };
  $('lobbyStart').onclick = () => {
    if (!UI.lobbyIsHost || !UI.lobby) return;
    const others = UI.lobby.players.filter(p => !p.host);
    if (others.some(p => !p.ready)) { appendChat({ sys: true, text: 'همهٔ بازیکنان هنوز آماده نیستند!' }); return; }
    const def = getMapDef(UI.lobby.mapId);
    const capacity = Math.min(10, def.maxPlayers || 4);
    if (UI.lobby.players.length > capacity) { appendChat({ sys: true, text: 'تعداد بازیکنان از ظرفیت این نقشه بیشتر است!' }); return; }
    if (UI.lobby.players.length + (UI.lobby.bots || 0) > capacity) { appendChat({ sys: true, text: 'تعداد بازیکنان و ربات‌ها از ظرفیت نقشه بیشتر است!' }); return; }
    UI.lanInGame = true;
    Net.hostStartMatch(UI.lobby);
  };
  const onLobbySelect = () => {
    if (!UI.lobby) return;
    const patch = { faction: $('lobbyFac').value, color: $('lobbyColor').value, team: parseInt($('lobbyTeam').value, 10) };
    const cfgPatch = { mapId: $('lobbyMap').value, diff: $('lobbyDiff').value, bots: parseInt($('lobbyBots').value, 10), hostSpawn: parseInt($('lobbySpawn').value, 10) };
    if (UI.lobbyIsHost) {
      Net.hostSetCfg(cfgPatch);
      Net.hostSetSelf(patch);
    } else {
      Net.sendReady(Object.assign({ ready: (UI.lobby.players.find(p => p.cid === Net.cid) || {}).ready || false, name: $('lanName').value }, patch));
    }
  };
  ['lobbyFac', 'lobbyColor', 'lobbyTeam', 'lobbyMap', 'lobbyDiff', 'lobbyBots', 'lobbySpawn'].forEach(id => { $(id).onchange = onLobbySelect; });
  $('lobbyChatSend').onclick = sendLobbyChat;
  $('lobbyChatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendLobbyChat(); });
}
function sendLobbyChat() {
  const inp = $('lobbyChatInput'); const t = inp.value.trim(); if (!t) return;
  Net.sendChat(t); inp.value = '';
  appendChat({ cid: Net.cid, name: Net.name, text: t, mine: true });
  sfx('click');
}
function appendChat(msg) {
  const box = $('lobbyChat'); if (!box) return;
  const div = document.createElement('div');
  div.className = 'cm' + (msg.sys ? ' sys' : '');
  if (msg.sys) div.textContent = '• ' + msg.text;
  else div.innerHTML = '<b>' + escapeHtml(msg.name || '?') + ':</b> ' + escapeHtml(msg.text || '');
  box.appendChild(div);
  while (box.children.length > 80) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function renderLobby(lobby) {
  if (!lobby) return;
  UI.lobby = lobby;
  const host = UI.lobbyIsHost;
  const def = getMapDef(lobby.mapId || 'gulf');
  const M = makeMap(def);
  $('lobbyRoom').textContent = host ? ('پورت ۸۷۶۵' + (Net.lanIp ? ' • IP: ' + Net.lanIp : '')) : 'اتاق rf';
  // host spawn + capacity-aware bot options
  const cap = Math.min(10, def.maxPlayers || 4);
  const maxBots = Math.max(0, cap - lobby.players.length);
  let spawnOpts = '<option value="-1">خودکار</option>';
  for (let i = 0; i < M.bases.length; i++) spawnOpts += '<option value="' + i + '">نقطه ' + fa(i + 1) + '</option>';
  $('lobbySpawn').innerHTML = spawnOpts;
  $('lobbySpawn').value = String(lobby.hostSpawn === undefined ? -1 : lobby.hostSpawn);
  let botOpts = '';
  for (let i = 0; i <= Math.min(9, maxBots); i++) botOpts += '<option value="' + i + '">' + fa(i) + ' ربات</option>';
  $('lobbyBots').innerHTML = botOpts;
  if ((lobby.bots || 0) > maxBots) $('lobbyBots').value = String(maxBots); else $('lobbyBots').value = String(lobby.bots || 0);

  const list = $('lobbyList');
  // compute spawn assignment preview for list
  const used = {};
  let hs = lobby.hostSpawn === undefined ? -1 : lobby.hostSpawn;
  if (hs < 0 || hs >= M.bases.length) { hs = 0; }
  used[hs] = true;
  const spawnOf = { host: hs };
  lobby.players.forEach(p => { if (p.host) return; let k = -1; for (let j = 0; j < M.bases.length; j++) if (!used[j]) { k = j; break; } if (k < 0) k = 0; used[k] = true; spawnOf[p.cid] = k; });
  list.innerHTML = lobby.players.map(p => {
    const f = FACTIONS[p.faction];
    return '<div class="prow' + (p.host ? ' host' : '') + '"><span class="flag">' + emblemSVG(p.faction) + '</span>' +
      '<span class="pn">' + escapeHtml(p.name) + '</span><span class="pt">' + f.name + ' • تیم ' + fa(p.team) + ' • نقطه ' + fa((spawnOf[p.cid] || 0) + 1) + '</span>' +
      '<span class="rd' + (p.ready ? '' : ' no') + '">' + (p.ready ? 'آماده' : 'در انتظار') + '</span></div>';
  }).join('') || '<div class="lan-status">هنوز کسی نیست…</div>';
  const me = host ? lobby.players.find(p => p.host) : lobby.players.find(p => p.cid === Net.cid);
  $('lobbyMap').disabled = !host; $('lobbyDiff').disabled = !host; $('lobbyBots').disabled = !host; $('lobbySpawn').disabled = !host;
  $('lobbyMap').value = lobby.mapId || 'gulf';
  $('lobbyDiff').value = lobby.diff || 'normal';
  if (me) { $('lobbyFac').value = me.faction; $('lobbyColor').value = me.color; $('lobbyTeam').value = String(me.team); }
  $('lobbyStart').style.display = host ? '' : 'none';
  $('lobbyStart').disabled = !host;
  const others = lobby.players.filter(p => !p.host);
  const totalN = lobby.players.length + (lobby.bots || 0);
  let info = '';
  if (host) {
    info = 'شما میزبان هستید. ' + (Net.lanIp ? 'بازیکنان با IP ' + Net.lanIp + ' و پورت ۸۷۶۵ وصل شوند. ' : '') +
      'ظرفیت نقشه: ' + fa(cap) + ' • بازیکنان: ' + fa(lobby.players.length) + ' + ' + fa(lobby.bots || 0) + ' ربات';
    if (totalN > cap) info += ' — ظرفیت نقشه پر شده؛ نقشهٔ بزرگ‌تری انتخاب کنید یا ربات‌ها را کم کنید.';
    else if (others.some(p => !p.ready)) info += ' — در انتظار آماده‌شدن بازیکنان…';
    else if (others.length) info += ' — همه آماده‌اند! می‌توانید نبرد را شروع کنید.';
  } else {
    const ready = me && me.ready;
    info = 'برای شروع، قدرت و تیم خود را انتخاب کنید و «آماده‌ام» را بزنید. ' + (ready ? 'شما آماده‌اید.' : 'هنوز آماده نشده‌اید.');
    $('lobbyReady').textContent = ready ? 'لغو آمادگی' : 'آماده‌ام';
    $('lobbyReady').disabled = false;
    $('lobbyReady').classList.toggle('blue', !!ready);
  }
  $('lobbyInfo').textContent = info;
}

function initNetCallbacks() {
  Net.setCb({
    onStatus: (text, cls) => {
      const el = $('lanStatus');
      if (el) { el.textContent = text; el.className = 'lan-status ' + (cls || ''); }
      if (cls === 'err') { $('lobbyPanel').classList.add('hidden'); $('lanConnectPanel').classList.remove('hidden'); }
    },
    onLobby: (lobby) => {
      if (!$('lan').classList.contains('hidden')) {
        $('lanConnectPanel').classList.add('hidden'); $('lobbyPanel').classList.remove('hidden');
        renderLobby(lobby);
      }
    },
    onStart: (msg, idx) => {
      const cfg = Object.assign({}, msg.cfg, { netMode: 'client', isHost: false, localPlayer: idx });
      UI.lanInGame = true;
      hideAllScreens(); $('hud').classList.remove('hidden');
      AudioSys.unlock();
      startMatch(cfg);
    },
    onSnap: (msg) => { if (S.mode === 'playing' && S.netMode === 'client') applySnapshot(msg); },
    onChat: (msg) => { if (msg.cid !== Net.cid) appendChat(msg); else appendChat({ name: msg.name, text: msg.text, mine: true }); },
    onClose: () => {
      if (S.mode === 'playing' && UI.lanInGame) {
        toast('اتصال شبکه قطع شد', 'err');
        goToMenu();
      }
    },
  });
}

// =====================================================================
// Wire up UI events
// =====================================================================
function initUI() {
  buildSetupUI();
  renderTabs();
  initLanUI();
  initNetCallbacks();
  const bpEl = $('bottomPanel');
  const setBp = () => { if (bpEl) document.documentElement.style.setProperty('--bp', bpEl.offsetHeight + 'px'); };
  setBp(); window.addEventListener('resize', () => setTimeout(setBp, 60));
  if (window.ResizeObserver) { try { new ResizeObserver(setBp).observe(bpEl); } catch (e) {} }
  $('mSoundLbl').textContent = 'صدا: ' + (UI.soundOn ? 'روشن' : 'خاموش');
  $('mQualityLbl').textContent = 'کیفیت: ' + qualityLabel();

  $('mSkirmish').onclick = () => { sfx('click'); showScreen('setup'); refreshSetupUI(); };
  $('mLan').onclick = () => {
    sfx('click'); showScreen('lan');
    $('lanConnectPanel').classList.remove('hidden'); $('lobbyPanel').classList.add('hidden');
    $('lanAddr').value = defaultRelayUrl();
    $('lanStatus').className = 'lan-status';
    $('lanStatus').textContent = 'برای بازی چندنفره، یکی از دستگاه‌ها میزبان می‌شود (سرور محلی روی پورت ۸۷۶۵) و بقیه با IP او و همان پورت وصل می‌شوند.';
  };
  $('mHelp').onclick = () => { sfx('click'); showScreen('help'); };
  $('mSound').onclick = () => { AudioSys.unlock(); toggleSound(); };
  $('mQuality').onclick = () => { AudioSys.unlock(); cycleQuality(); };
  $('mQuick').onclick = () => { sfx('click'); startQuickSkirmish(); };
  $('setupBack').onclick = () => { sfx('click'); showScreen('menu'); };
  $('setupStart').onclick = () => { sfx('click'); startSkirmish(); };
  $('helpBack').onclick = () => {
    sfx('click');
    if (S.mode === 'playing') { hideAllScreens(); $('hud').classList.remove('hidden'); if (UI.paused) showScreen('pause'); }
    else showScreen('menu');
  };
  $('btnPause').onclick = () => { if (UI.paused) resumeGame(); else pauseGame(); };
  $('btnSpeed').onclick = () => { cycleSpeed(); };
  $('btnMenu').onclick = () => { pauseGame(); };
  $('btnTransfer').onclick = () => { sfx('click'); openTransferModal(); };
  $('btnBoxSelect').onclick = () => toggleBoxMode();
  const bc = $('btnCollapse'); if (bc) bc.onclick = () => {
    const bp = $('bottomPanel'); bp.classList.toggle('collapsed');
    bc.title = bp.classList.contains('collapsed') ? 'باز کردن نوار ساخت' : 'جمع کردن نوار ساخت';
    sfx('click');
    setTimeout(() => { if (bpEl) document.documentElement.style.setProperty('--bp', bpEl.offsetHeight + 'px'); }, 30);
  };

  $('pauseResume').onclick = () => { sfx('click'); resumeGame(); };
  $('pauseHelp').onclick = () => { sfx('click'); $('pause').classList.add('hidden'); showScreen('help'); };
  $('pauseQuality').onclick = () => { cycleQuality(); };
  $('pauseSound').onclick = () => { AudioSys.unlock(); toggleSound(); };
  $('pauseQuit').onclick = () => { sfx('click'); goToMenu(); };
  $('overAgain').onclick = () => { sfx('click'); restartMatch(); };
  $('overMenu').onclick = () => { sfx('click'); goToMenu(); };
  $('xferSend').onclick = sendTransfer;
  $('xferClose').onclick = () => { $('transferModal').classList.add('hidden'); };
  $('transferModal').addEventListener('pointerdown', (e) => { if (e.target === $('transferModal')) $('transferModal').classList.add('hidden'); });
  $('cards').addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (!c) return;
    if (c.classList.contains('locked')) { sfx('error'); toast(c.title || 'قفل است', 'err'); return; }
    onCardClick(c.dataset.act, c.dataset.key);
  });
  $('tabs').addEventListener('click', (e) => {
    const t = e.target.closest('.tab'); if (!t) return;
    UI.tab = t.dataset.tab; UI.placeType = null; setGhostVisible(false);
    renderTabs(); UI.cardSig = ''; rebuildCards(true); sfx('click');
  });
  $('queue').addEventListener('click', onQueueClick);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('#hud') || e.target.id === 'gl') e.preventDefault(); });
  // contact developer links (Telegram) — works in browsers and via Android WebView bridge
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-contact]'); if (!a) return;
    e.preventDefault();
    const url = 'https://t.me/Arshia_La';
    try {
      const AB = window.AndroidBridge || window.Android;
      if (AB && typeof AB.openUrl === 'function') { AB.openUrl(url); return; }
      if (AB && typeof AB.openExternalUrl === 'function') { AB.openExternalUrl(url); return; }
      if (AB && typeof AB.openTelegram === 'function') { AB.openTelegram(url); return; }
    } catch (er) {}
    try { const w = window.open(url, '_blank', 'noopener'); if (!w) window.location.href = url; } catch (er) { try { window.location.href = url; } catch (er2) {} }
    if (typeof sfx === 'function') sfx('click');
  });
}
