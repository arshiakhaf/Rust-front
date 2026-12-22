/* =====================================================================
   بخش ۷: شبکهٔ محلی (LAN) — لایهٔ انتقال WebSocket + پروتکل میزبان‌محور
   Relay: هر پیام متنی را برای همهٔ کلاینت‌های متصل بازپخش می‌کند.
   ===================================================================== */
function defaultRelayUrl() {
  try {
    if (window.RF_NET && window.RF_NET.relayUrl) return window.RF_NET.relayUrl;
    let host = '127.0.0.1';
    if (location.protocol.startsWith('http') && location.hostname) host = location.hostname;
    return 'ws://' + host + ':8765';
  } catch (e) { return 'ws://127.0.0.1:8765'; }
}
function androidLanIp() {
  try {
    if (window.RF_NET && window.RF_NET.lanIp) return window.RF_NET.lanIp;
    const AB = window.AndroidBridge || window.Android;
    if (AB) {
      if (typeof AB.getLanIp === 'function') return String(AB.getLanIp());
      if (typeof AB.getLocalIp === 'function') return String(AB.getLocalIp());
    }
  } catch (e) {}
  return '';
}

const Net = {
  ws: null, connected: false, role: null, cid: '', name: 'فرمانده', room: 'rf',
  lobby: null, hostCfg: { mapId: 'gulf', diff: 'normal', bots: 0 }, lanIp: '',
  cb: {}, gameActive: false, lastSnapT: 0, snapCount: 0, closeReason: '',
  myFaction: 'ir', myColor: '#37c871', myTeam: 1, ready: false,

  makeCid() { return 'c' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); },

  setCb(cb) { this.cb = cb || {}; },

  status(text, cls) { if (this.cb.onStatus) this.cb.onStatus(text, cls || ''); },

  async connect(role, url, name) {
    this.disconnect(true);
    this.role = role; this.name = (name || 'فرمانده').trim().slice(0, 14) || 'فرمانده';
    this.cid = role === 'host' ? 'host' : this.makeCid();
    this.room = 'rf';
    this.lanIp = androidLanIp();
    url = (url || defaultRelayUrl()).trim();
    if (!/^wss?:\/\//i.test(url)) url = 'ws://' + url;
    this.url = url;
    if (role === 'host') {
      try {
        const AB = window.AndroidBridge || window.Android;
        if (AB && typeof AB.startRelay === 'function') {
          let port = 8765;
          try { const u = new URL(url); if (u.port) port = parseInt(u.port, 10) || 8765; } catch (e) {}
          AB.startRelay(port);
          await new Promise(r => setTimeout(r, 700));
        }
      } catch (e) {}
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
      let ws;
      try { ws = new WebSocket(url); } catch (e) { this.status('نشانی سرور نامعتبر است: ' + url, 'err'); done(false); return; }
      this.ws = ws;
      const timeout = setTimeout(() => {
        if (!this.connected) { this.status('اتصال به سرور برقرار نشد. مطمئن شوید میزبان، سرور محلی (پورت ۸۷۶۵) را اجرا کرده است.', 'err'); try { ws.close(); } catch (e) {} done(false); }
      }, 5000);
      ws.onopen = () => {
        clearTimeout(timeout);
        this.connected = true;
        this.send({ t: 'join', cid: this.cid, name: this.name, role: this.role, room: this.room });
        if (this.role === 'host') {
          this.lobby = {
            players: [{ cid: 'host', name: this.name, faction: this.myFaction, color: this.myColor, team: 1, ready: true, host: true }],
            mapId: this.hostCfg.mapId, diff: this.hostCfg.diff, bots: this.hostCfg.bots || 0, hostSpawn: this.hostCfg.hostSpawn === undefined ? -1 : this.hostCfg.hostSpawn, inGame: false,
          };
          this.broadcastLobby();
        } else {
          this.status('به سرور متصل شدید؛ در انتظار پاسخ میزبان…', 'ok');
        }
        done(true);
      };
      ws.onmessage = (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg) this.onMessage(msg);
      };
      ws.onerror = () => {
        if (!this.connected) { this.status('خطا در اتصال به ' + url + ' — سرور محلی در دسترس نیست.', 'err'); done(false); }
      };
      ws.onclose = () => {
        const was = this.connected; this.connected = false;
        if (this.ws === ws) this.ws = null;
        if (was) { this.status('اتصال قطع شد.', 'err'); if (this.cb.onClose) this.cb.onClose(); }
        done(false);
      };
    });
  },

  disconnect(silent) {
    if (this.ws) {
      const ws = this.ws; this.ws = null; this.connected = false;
      try { ws.onclose = null; ws.onmessage = null; ws.onerror = null; ws.close(); } catch (e) {}
    }
    this.connected = false; this.lobby = null; this.gameActive = false;
    if (!silent) { if (this.cb.onClose) this.cb.onClose(); }
  },

  send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  },

  broadcastLobby() {
    if (this.role !== 'host' || !this.lobby) return;
    const msg = { t: 'lobby', players: this.lobby.players, mapId: this.lobby.mapId, diff: this.lobby.diff, bots: this.lobby.bots, hostSpawn: this.lobby.hostSpawn === undefined ? -1 : this.lobby.hostSpawn, inGame: this.lobby.inGame, hostIp: this.lanIp || '' };
    this.send(msg);
    if (this.cb.onLobby) this.cb.onLobby(this.lobby);
  },

  // host updates its own player entry
  hostSetSelf(patch) {
    if (!this.lobby) return;
    const me = this.lobby.players.find(p => p.cid === 'host');
    if (me) Object.assign(me, patch);
    this.broadcastLobby();
  },
  hostSetCfg(patch) {
    if (!this.lobby) return;
    Object.assign(this.lobby, patch); this.hostCfg = { mapId: this.lobby.mapId, diff: this.lobby.diff, bots: this.lobby.bots, hostSpawn: this.lobby.hostSpawn };
    this.broadcastLobby();
  },

  onMessage(msg) {
    switch (msg.t) {
      case 'join': {
        if (this.role !== 'host' || !this.lobby) return;
        if (msg.cid === 'host' || msg.cid === this.cid) return;
        if (msg.room && msg.room !== this.room) return;
        if (this.lobby.inGame) return;
        let pl = this.lobby.players.find(p => p.cid === msg.cid);
        if (!pl) {
          if (this.lobby.players.length >= 10) { this.send({ t: 'reject', cid: msg.cid, reason: 'اتاق پر است (حداکثر ۱۰ بازیکن)' }); return; }
          const usedF = this.lobby.players.map(p => p.faction);
          const fac = FACTION_IDS.find(f => !usedF.includes(f)) || pick(FACTION_IDS);
          const usedTeams = this.lobby.players.map(p => p.team);
          let team = 1; for (let t = 1; t <= 5; t++) if (!usedTeams.includes(t)) { team = t; break; }
          pl = { cid: msg.cid, name: (msg.name || 'فرمانده').slice(0, 14), faction: fac, color: FACTIONS[fac].color, team, ready: false, host: false };
          this.lobby.players.push(pl);
        }
        this.broadcastLobby();
        break;
      }
      case 'lobby': {
        if (this.role === 'host') return;
        this.lobby = msg;
        if (this.cb.onLobby) this.cb.onLobby(msg);
        break;
      }
      case 'ready': {
        if (this.role !== 'host' || !this.lobby) return;
        const pl = this.lobby.players.find(p => p.cid === msg.cid);
        if (!pl) return;
        if (msg.faction && FACTIONS[msg.faction]) { pl.faction = msg.faction; if (!msg.color) pl.color = FACTIONS[msg.faction].color; }
        if (msg.color) pl.color = msg.color;
        if (msg.team) pl.team = clamp(parseInt(msg.team, 10) || 1, 1, 5);
        if (msg.name) pl.name = String(msg.name).slice(0, 14);
        if (msg.ready !== undefined) pl.ready = !!msg.ready;
        this.broadcastLobby();
        break;
      }
      case 'cfg': {
        if (this.role !== 'host' || !this.lobby) return;
        if (msg.mapId && MAPS.some(m => m.id === msg.mapId)) this.lobby.mapId = msg.mapId;
        if (msg.diff && DIFFS[msg.diff]) this.lobby.diff = msg.diff;
        if (msg.bots !== undefined) this.lobby.bots = clamp(parseInt(msg.bots, 10) || 0, 0, 9);
        if (msg.hostSpawn !== undefined) this.lobby.hostSpawn = clamp(parseInt(msg.hostSpawn, 10) || -1, -1, 9);
        if (this.lobby.hostSpawn >= getMapDef(this.lobby.mapId).maxPlayers) this.lobby.hostSpawn = -1;
        this.broadcastLobby();
        break;
      }
      case 'chat': {
        if (msg.cid === this.cid && msg.echo) return;
        if (this.cb.onChat) this.cb.onChat(msg);
        break;
      }
      case 'reject': {
        if (msg.cid === this.cid) { this.status(msg.reason || 'اتصال رد شد', 'err'); this.disconnect(); }
        break;
      }
      case 'start': {
        if (this.role === 'host') return;
        if (!msg.cids) return;
        const idx = msg.cids.indexOf(this.cid);
        if (idx < 0) { this.status('شما در این نبرد نیستید.', 'err'); return; }
        this.gameActive = true;
        if (this.cb.onStart) this.cb.onStart(msg, idx);
        break;
      }
      case 'snap': {
        if (this.role === 'host') return;
        this.snapCount++;
        if (this.cb.onSnap) this.cb.onSnap(msg);
        break;
      }
      case 'ping': {
        if (msg.cid === this.cid && msg.from && msg.from !== this.cid) this.send({ t: 'pong', cid: msg.from, to: this.cid });
        break;
      }
      case 'leave': {
        if (this.role === 'host' && this.lobby && !this.lobby.inGame) {
          this.lobby.players = this.lobby.players.filter(p => p.cid !== msg.cid || p.host);
          this.broadcastLobby();
        }
        break;
      }
      case 'cmd': {
        if (this.role !== 'host' || S.netMode !== 'host') return;
        if (!this.netCidToPlayer) return;
        const pid = this.netCidToPlayer[msg.cid];
        if (pid === undefined) return;
        try { applyNetCommand(pid, msg.c); } catch (e) { console.error(e); }
        break;
      }
    }
  },

  // host builds player list and starts
  hostStartMatch(lobby) {
    if (this.role !== 'host' || !lobby) return false;
    const humans = lobby.players.slice(0, 10);
    const players = [];
    const cids = [];
    this.netCidToPlayer = {};
    humans.forEach((pl, i) => {
      cids.push(pl.cid);
      this.netCidToPlayer[pl.cid] = i;
      players.push({ name: pl.name, faction: pl.faction, color: pl.color, team: pl.team, isAI: false, diff: 'normal' });
    });
    // add AI bots up to map capacity
    const mapDef = getMapDef(lobby.mapId);
    const capacity = Math.min(10, mapDef.maxPlayers || 4);
    let bots = lobby.bots || 0;
    const usedFacs = players.map(p => p.faction);
    const humanTeams = [...new Set(players.map(p => p.team))];
    const hMax = Math.max(...humanTeams);
    const teamSlots = [];
    if (humanTeams.length < 2) teamSlots.push(hMax === 1 ? 2 : 1);
    for (let t = 1; t <= Math.min(5, Math.max(hMax, 2)); t++) teamSlots.push(t);
    for (let b = 0; b < bots && players.length < capacity; b++) {
      const fac = FACTION_IDS[(FACTION_IDS.indexOf(usedFacs[b % usedFacs.length] || 'ir') + 1 + b) % FACTION_IDS.length];
      const team = teamSlots[b % teamSlots.length];
      players.push({ name: 'ربات ' + fa(b + 1), faction: fac, color: FACTIONS[fac].color, team, isAI: true, diff: lobby.diff || 'normal' });
    }
    // spawn assignment: host picks (or auto), everyone else takes remaining points in order
    const basesN = makeMap(mapDef).bases.length;
    const usedS = {};
    let hs = (lobby.hostSpawn === undefined) ? -1 : lobby.hostSpawn;
    if (hs < 0 || hs >= basesN) hs = 0;
    usedS[hs] = true;
    const spawns = [hs];
    for (let i = 1; i < players.length; i++) {
      let k = -1;
      for (let j = 0; j < basesN; j++) if (!usedS[j]) { k = j; break; }
      if (k < 0) k = i % basesN;
      usedS[k] = true; spawns.push(k);
    }
    const cfg = {
      mapId: lobby.mapId, startCredits: lobby.startCredits || 1500, speed: 1,
      players, spawns, netMode: 'host', isHost: true, localPlayer: 0,
    };
    lobby.inGame = true;
    this.broadcastLobby();
    this.gameActive = true;
    this.send({ t: 'start', cids, cfg, hostCid: 'host' });
    startMatch(cfg);
    return true;
  },

  sendChat(text) {
    const t = String(text || '').trim().slice(0, 120);
    if (!t) return;
    this.send({ t: 'chat', cid: this.cid, name: this.name, text: t, ts: Date.now() });
  },
  sendReady(patch) {
    if (this.role === 'host') return;
    Object.assign(patch || {}, {});
    this.send(Object.assign({ t: 'ready', cid: this.cid }, patch || {}));
  },
  sendCmd(c) {
    if (this.role !== 'client') return false;
    return this.send({ t: 'cmd', cid: this.cid, c });
  },
};

// Route a local command (works in single-player, LAN host and LAN client)
function issueCommand(c) {
  if (S.netMode === 'client') { Net.sendCmd(c); return; }
  applyNetCommand(S.localPlayer, c);
}

function transferResources(from, toId, res, amt) {
  const to = S.players[toId];
  if (!to || to.id === from.id) return { ok: false, reason: 'گیرنده نامعتبر است' };
  if (to.team !== from.team) return { ok: false, reason: 'فقط به هم‌تیمی‌ها می‌توانید انتقال دهید' };
  if (!to.alive) return { ok: false, reason: 'هم‌تیمی حذف شده است' };
  amt = Math.floor(Number(amt) || 0);
  if (amt <= 0) return { ok: false, reason: 'مقدار نامعتبر' };
  if (res === 'fuel') {
    amt = Math.min(amt, Math.floor(from.fuel));
    if (amt <= 0) return { ok: false, reason: 'سوختی ندارید' };
    from.fuel -= amt; to.fuel = Math.min(FUEL_CAP, to.fuel + amt);
  } else {
    amt = Math.min(amt, Math.floor(from.credits));
    if (amt <= 0) return { ok: false, reason: 'اعتبار کافی نیست' };
    from.credits -= amt; to.credits += amt;
  }
  if (from.id === S.localPlayer || to.id === S.localPlayer) sfx('ready');
  return { ok: true, amt };
}

// One-shot movement sound when the local player orders units (no looping engine sounds).
function orderMoveSound(us) {
  const A = AudioSys;
  if (!A.ctx || A.muted || !us || !us.length) return;
  if (!A.can('movesnd', 0.18)) return;
  const u = us[0], ar = u.def.arch;
  let n = null;
  if (u.air) n = (ar === 'heli') ? 'rotor' : (ar === 'jetdrone' || ar === 'fighter' || ar === 'bomber') ? 'jet_lo' : 'prop';
  else if (u.def.cat === 'veh') n = (ar === 'tank' || ar === 'arty' || ar === 'harvester') ? 'tank_lo' : 'car_lo';
  if (n) A.play(n, 0.32, rand(0.95, 1.05), 0, 0.5);
}

function applyNetCommand(pid, c) {
  const p = S.players[pid];
  if (!p || !p.alive || !c) return;
  const mine = () => (c.ids || []).map(findEnt).filter(e => e && e.kind === 'u' && e.team === pid && e.hp > 0 && !e.dead);
  switch (c.k) {
    case 'move': {
      const us = mine(); if (us.length) orderMove(us, c.x, c.z, !!c.am);
      if (pid === S.localPlayer) orderMoveSound(us);
      break;
    }
    case 'attack': {
      const t = findEnt(c.tid);
      if (t && t.hp > 0 && t.team !== p.team) { const us = mine(); if (us.length) { orderAttack(us, t); if (pid === S.localPlayer) orderMoveSound(us); } }
      break;
    }
    case 'stop': { const us = mine(); if (us.length) orderStop(us); break; }
    case 'harvest': {
      const ore = S.M.ores[c.ore];
      const us = mine(); if (us.length) orderHarvest(us, ore || null);
      break;
    }
    case 'build': {
      if (!BUILDINGS[c.type] || c.type === 'cc') return;
      if (!prereqOk(p, c.type)) return;
      placeBuilding(p, c.type, c.x, c.z, false, false);
      break;
    }
    case 'train': {
      const b = findEnt(c.bid);
      if (b && b.kind === 'b' && b.team === pid) queueUnit(p, b, c.key);
      break;
    }
    case 'cancel': {
      const b = findEnt(c.bid);
      if (b && b.kind === 'b' && b.team === pid && b.queue.length) {
        const q = b.queue.pop();
        p.credits += q.paid || 0;
      }
      break;
    }
    case 'cancelBuild': {
      const b = findEnt(c.bid);
      if (b && b.kind === 'b' && b.team === pid && !b.built && b.type !== 'cc') {
        // refund 60% of the cost and remove the unfinished site; its builder is freed
        p.credits += Math.round((b.paid || 0) * 0.6);
        for (const u of S.units) if (u.buildId === b.id) { u.buildId = 0; u.state = 'idle'; u.path = null; }
        addFx({ type: 'smoke', x: b.x, z: b.z, y: terrainY(b.x, b.z) + 1, s: 1.6 });
        removeEntity(b);
      }
      break;
    }
    case 'sell': {
      const b = findEnt(c.bid);
      if (b && b.kind === 'b' && b.team === pid) {
        const r = sellBuilding(p, b);
        if (r.ok && pid === S.localPlayer) { sfx('ready'); toast('ساختمان فروخته شد: +' + fa(r.refund) + ' اعتبار', 'ok'); }
      }
      break;
    }
    case 'ability': {
      if (p.abilCd[c.key] <= 0) useAbility(p, c.key, c.x, c.z);
      break;
    }
    case 'transfer': {
      transferResources(p, c.to, c.res, c.amt);
      break;
    }
  }
}
