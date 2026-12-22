/* =====================================================================
   بخش ۳: صدا — نمونه‌های واقعی ضبط‌شده (بدون موسیقی و بدون تولید صدا)
   جلوه‌های جنگی: بستهٔ CC0 پروژهٔ Overbuilt (برش از Freesound)
   فضای پس‌زمینه: لوپ‌های طبیعت آرام (جنگل/باران/رود) از Chill n' Sound (MIT)
   دادهٔ صوتی (base64) توسط build.py در SFX_DATA و AMB_DATA تزریق می‌شود.
   ===================================================================== */
const AudioSys = {
  ctx: null, master: null, sfxGain: null, ambGain: null, noiseBuf: null,
  muted: false, last: {},
  intensity: 0, tension: 0,
  unlockTries: 0, unlocked: false, _listenersBound: false, volScale: 1,
  buffers: {}, ambBuffers: [], ambStarted: false, ambTimer: null, musicTimer: null,
  ambCur: null, ambNext: null, ambIdx: -1, ambNextAt: 0,
  // Create / resume the AudioContext. MUST be called synchronously from a user gesture.
  init() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6;
        this.master.connect(this.ctx.destination);
        this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.85; this.sfxGain.connect(this.master);
        this.ambGain = this.ctx.createGain(); this.ambGain.gain.value = 0.34; this.ambGain.connect(this.master);
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const self = this;
        this.ctx.onstatechange = () => {
          if (self.ctx && self.ctx.state === 'running') { self.unlocked = true; self.loadSamples(); self.startAmbience(); }
        };
      }
      try {
        const sb = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource(); src.buffer = sb; src.connect(this.ctx.destination); src.start(0);
      } catch (e) {}
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        try { const pr = this.ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
      }
      if (this.ctx.state === 'running') { this.unlocked = true; this.loadSamples(); this.startAmbience(); }
      return this.ctx.state === 'running';
    } catch (e) { return false; }
  },
  unlock() {
    this.unlockTries++;
    const ok = this.init();
    if (this.ctx) { this.loadSamples(); this.startAmbience(); }
    return ok;
  },
  bindUnlock() {
    if (this._listenersBound) return;
    this._listenersBound = true;
    const self = this;
    const handler = function () {
      if (self.unlocked && self.ctx && self.ctx.state === 'running' && self.ambTimer) return;
      self.unlock();
    };
    for (const ev of ['pointerdown', 'touchstart', 'click', 'keydown', 'mousedown']) {
      document.addEventListener(ev, handler, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { self.init(); if (self.ctx) self.startAmbience(); }
    });
    window.addEventListener('focus', function () { if (self.ctx && self.ctx.state === 'suspended') self.init(); });
    window.addEventListener('pageshow', function () { if (self.ctx && self.ctx.state === 'suspended') self.init(); });
  },
  setMuted(m) {
    this.muted = !!m;
    if (this.master) { try { this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.05); } catch (e) {} }
  },
  can(name, gap) {
    if (!this.ctx || this.muted) return false;
    const now = this.ctx.currentTime;
    if (this.last[name] !== undefined && now - this.last[name] < gap) return false;
    this.last[name] = now;
    return true;
  },
  // ---------------- samples ----------------
  _loading: false, _loaded: false,
  loadSamples() {
    if (!this.ctx || this._loaded || this._loading) return;
    const sd = (typeof SFX_DATA !== 'undefined') ? SFX_DATA : null;
    const ad = (typeof AMB_DATA !== 'undefined') ? AMB_DATA : null;
    if (!sd && !ad) return;
    this._loading = true;
    const self = this, ctx = this.ctx;
    const dec = (uri) => fetch(uri).then(r => r.arrayBuffer()).then(ab => ctx.decodeAudioData(ab));
    const jobs = [];
    if (sd) for (const k in sd) jobs.push(dec(sd[k]).then(b => { self.buffers[k] = b; }).catch(() => {}));
    if (ad) for (const k in ad) jobs.push(dec(ad[k]).then(b => { self.ambBuffers.push({ name: k, buf: b }); }).catch(() => {}));
    Promise.all(jobs).then(() => {
      self._loaded = true; self._loading = false;
      self.startAmbience();
      try { Engine.buildVoices(); } catch (e) {}
    }).catch(() => { self._loading = false; });
  },
  buf(name) { return this.buffers[name] || null; },
  // play a sampled buffer once (vol already includes distance attenuation via volScale)
  play(name, vol, rate, delay, dur) {
    if (!this.ctx || this.muted) return;
    const b = Array.isArray(name) ? this.buffers[name[(Math.random() * name.length) | 0]] : this.buffers[name];
    if (!b) return;
    try {
      const t0 = this.ctx.currentTime + (delay || 0);
      const s = this.ctx.createBufferSource(); s.buffer = b;
      s.playbackRate.value = rate || 1;
      const g = this.ctx.createGain();
      g.gain.value = Math.max(0.0001, (vol || 0.5) * (this.volScale || 1));
      s.connect(g); g.connect(this.sfxGain || this.master);
      s.start(t0);
      if (dur) { try { s.stop(t0 + dur); } catch (e) {} }
    } catch (e) {}
  },
  // minimal procedural fallback (only used if sample data is missing, e.g. raw dev load)
  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (vol || 0.2) * (this.volScale || 1)), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.sfxGain || this.master);
      o.start(t0); o.stop(t0 + dur + 0.04);
    } catch (e) {}
  },
  // ---------------- nature ambience (replaces music) ----------------
  startAmbience() {
    if (!this.ctx || this.ambStarted || !this.ambBuffers.length) return;
    this.ambStarted = true;
    const self = this;
    this.ambIdx = (Math.random() * this.ambBuffers.length) | 0;
    this.ambCur = this._ambSource(this.ambBuffers[this.ambIdx].buf, 1);
    this.ambNextAt = this.ctx.currentTime + 45 + Math.random() * 25;
    this.ambTimer = setInterval(() => self._ambTick(), 600);
    this.musicTimer = this.ambTimer; // legacy flag used by bindUnlock
  },
  _ambSource(buf, gainVal) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = this.ctx.createGain(); g.gain.value = gainVal;
    s.connect(g); g.connect(this.ambGain);
    try { s.start(); } catch (e) {}
    return { s, g };
  },
  _ambTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try { this.ambGain.gain.setTargetAtTime(0.34 * (1 - 0.45 * clamp(this.intensity, 0, 1)), now, 0.8); } catch (e) {}
    if (this.ambBuffers.length < 2 || !this.ambCur) return;
    if (now >= this.ambNextAt && !this.ambNext) {
      let n = (Math.random() * this.ambBuffers.length) | 0;
      if (n === this.ambIdx) n = (n + 1) % this.ambBuffers.length;
      this.ambIdx = n;
      const nx = this._ambSource(this.ambBuffers[n].buf, 0);
      try { nx.g.gain.setTargetAtTime(1, now, 3); this.ambCur.g.gain.setTargetAtTime(0, now, 3); } catch (e) {}
      this.ambNext = nx;
      const old = this.ambCur;
      setTimeout(() => { try { old.s.stop(); } catch (e) {} }, 9000);
      this.ambCur = nx; this.ambNext = null;
      this.ambNextAt = now + 45 + Math.random() * 30;
    }
  },
  startMusic() { this.startAmbience(); }, // no music anymore — ambience only (API compat)
  stopMusic() { if (this.ambTimer) { clearInterval(this.ambTimer); this.ambTimer = null; this.musicTimer = null; } },
};

// distance from the camera focus -> volume scale (1 near, ~0.12 far); optional world position
function sfxAtten(x, z) {
  if (x === undefined || x === null || !R3.ok) return 1;
  const d = Math.hypot(x - R3.cam.tx, z - R3.cam.tz);
  const k = clamp(1 - d / 1500, 0, 1);
  return 0.1 + 0.9 * k * k;
}
function sfx(name, x, z) {
  const A = AudioSys;
  if (!A.ctx || A.muted) return;
  A.volScale = sfxAtten(x, z);
  const att = A.volScale;
  try {
    switch (name) {
      case 'click': if (A.can('click', 0.03)) A.play('click', 0.5); break;
      case 'select': if (A.can('select', 0.05)) { A.play('ping1', 0.5); A.play('click', 0.3, 1, 0.02); } break;
      case 'order': break; // order beep removed (player request)
      case 'place': if (A.can('place', 0.08)) { A.play('thud', 0.7); A.play('clang2', 0.35, 1, 0.03); } break;
      case 'built': if (A.can('built', 0.2)) A.play('bell1', 0.45); break;
      case 'ready': if (A.can('ready', 0.25)) A.play('bell2', 0.4); break;
      case 'error': if (A.can('error', 0.25)) A.play('beep', 0.4, 0.7, 0, 0.3); break;
      case 'deny': if (A.can('deny', 0.25)) A.play('beep', 0.35, 0.55, 0, 0.3); break;
      case 'warn': if (A.can('warn', 1.2)) A.play('beep', 0.4, 0.8, 0, 0.25); break;
      case 'shot': if (A.can('shot', 0.032)) A.play('gun', 0.5, rand(0.94, 1.06)); break;
      case 'mg': if (A.can('mg', 0.055)) A.play('gatling', 0.42, rand(0.95, 1.08)); break;
      case 'autocannon': if (A.can('autocannon', 0.07)) A.play('autocan', 0.6, rand(0.95, 1.05)); break;
      case 'shell': if (A.can('shell', 0.06)) A.play(['cannon1', 'cannon2'], 0.85, rand(0.94, 1.05)); break;
      case 'rocket': if (A.can('rocket', 0.11)) A.play('rocket', 0.55, rand(0.95, 1.05)); break;
      case 'missile': if (A.can('missile', 0.28)) { A.play('launch', 0.75); A.play('hiss' in A.buffers ? 'hiss' : 'rocket', 0.3, 0.8, 0.05); } break;
      case 'mlrs': if (A.can('mlrs', 0.09)) A.play('rocket', 0.5, rand(0.8, 0.92)); break;
      case 'flak': if (A.can('flak', 0.1)) A.play('pop', 0.55); break;
      case 'laser': if (A.can('laser', 0.12)) A.play('flare', 0.35, 1.5); break;
      case 'explode': if (A.can('explode', 0.065)) {
        if (att < 0.32) A.play('distant', 0.5, rand(0.95, 1.05));
        else A.play(['expl1', 'expl2', 'expl3'], 0.8, rand(0.92, 1.08));
      } break;
      case 'bigexplode': if (A.can('bigexplode', 0.13)) {
        if (att < 0.3) A.play('distant', 0.65, 0.9);
        else { A.play('blast', 0.95); A.play('thud', 0.5, 0.8, 0.12); }
      } break;
      case 'collapse': if (A.can('collapse', 0.3)) { A.play('blast', 0.85, 0.85); A.play('thud', 0.6, 0.7, 0.25); A.play('clang1', 0.3, 0.8, 0.4); } break;
      case 'repair': if (A.can('repair', 0.16)) A.play(Math.random() < 0.5 ? 'clang1' : 'clang2', 0.32, rand(1.1, 1.5)); break;
      case 'unload': if (A.can('unload', 0.3)) A.play('thud', 0.35, 1.1); break;
      case 'ability': if (A.can('ability', 0.3)) { A.play('ping1', 0.4, 1); A.play('ping2', 0.4, 1, 0.09); } break;
      case 'dome': if (A.can('dome', 0.5)) { A.play('ping1', 0.45, 1); A.play('ping2', 0.45, 1.2, 0.12); } break;
      case 'superweapon': if (A.can('superweapon', 0.5)) { A.play('ignite', 0.7); A.play('boom', 0.55, 0.8, 0.15); A.play('bell2', 0.3, 1, 0.3); } break;
      case 'flyby': if (A.can('flyby', 0.9)) A.play('boom', 0.6, rand(0.95, 1.1)); break;
      case 'start': A.play('bell1', 0.45); A.play('bell2', 0.4, 1, 0.15); break;
      case 'win': A.play('bell1', 0.5); A.play('bell2', 0.5, 1, 0.18); A.play('bell1', 0.4, 1.3, 0.36); break;
      case 'lose': A.play('klaxon', 0.5, 0.7, 0, 0.7); break;
      default:
        if (!A.buffers[name] && A.can(name, 0.1)) A.tone(520, 0.05, 'sine', 0.12);
        break;
    }
  } catch (e) {}
}

/* =====================================================================
// Engine loops — sampled recordings, up to ~8 voices with soft fades.
//   ground: tank_lo / car_lo (heavy vs light) · boat: diesel · air: jet/prop/rotor
   ===================================================================== */
const Engine = {
  voices: null, ready: false, t: 0,
  buildVoices() {
    const A = AudioSys;
    if (this.ready || !A.ctx || !A._loaded) return;
    const mk = (bufName) => {
      const b = A.buffers[bufName];
      if (!b) return null;
      const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000;
      s.connect(f); f.connect(g); g.connect(A.sfxGain || A.master);
      try { s.start(); } catch (e) {}
      return { s, g, f };
    };
    this.ctx = A.ctx;
    const v = {
      tank1: mk('tank_lo'), tank2: mk('tank_lo'), car1: mk('car_lo'), car2: mk('car_lo'),
      boat: mk('diesel'), jet: mk('jet_lo'), prop: mk('prop'), rotor: mk('rotor'),
    };
    if (!v.tank1 && !v.car1 && !v.jet) return;
    this.voices = v; this.ready = true;
  },
  setV(v, target, rate, freq) {
    if (!v) return;
    const now = AudioSys.ctx.currentTime;
    try {
      v.g.gain.setTargetAtTime(target, now, 0.18);
      if (rate) v.s.playbackRate.setTargetAtTime(rate, now, 0.15);
      if (freq) v.f.frequency.setTargetAtTime(freq, now, 0.15);
    } catch (e) { try { v.g.gain.value = target; } catch (e2) {} }
  },
  update(dt) {
    return; // continuous engine loops disabled (player request): only a one-shot sound when units are ordered
    const A = AudioSys;
    if (!A.ctx || !A.master) return;
    if (!this.ready) { this.buildVoices(); if (!this.ready) return; }
    this.t += dt;
    if (this.t < 0.12) return;
    this.t = 0;
    const v = this.voices;
    const silent = A.muted || A.ctx.state !== 'running' || S.mode !== 'playing' || S.paused;
    const cx = R3.ok ? R3.cam.tx : 0, cz = R3.ok ? R3.cam.tz : 0;
    const heavy = [], light = [], airs = [], boats = [];
    if (!silent) {
      for (const u of S.units) {
        if (u.hp <= 0 || u.dead) continue;
        const d2 = dist2(u.x, u.z, cx, cz);
        if (d2 > 900 * 900) continue;
        const d = Math.sqrt(d2);
        if (u.air) {
          if (u.def.arch === 'heli' || u.af === 'takeoff' || u.af === 'outbound' || u.af === 'attack' || u.af === 'rtb' || u.af === 'landing' || u.af === 'loiter' || u.af === 'dive') airs.push({ d, u });
        } else if (u.def.arch === 'boat') {
          if (u.state === 'move' || u.state === 'attackmove') boats.push({ d, u });
        } else if (u.def.cat === 'veh' && (u.state === 'move' || u.state === 'attackmove')) {
          const hv = u.def.arch === 'tank' || u.def.arch === 'harvester' || u.def.arch === 'arty';
          (hv ? heavy : light).push({ d, u });
        }
      }
      heavy.sort((a, b) => a.d - b.d); light.sort((a, b) => a.d - b.d);
      airs.sort((a, b) => a.d - b.d); boats.sort((a, b) => a.d - b.d);
    }
    const prox = (c, i) => clamp(1 - c.d / 900, 0, 1) / (1 + i * 0.5);
    this.setV(v.tank1, heavy[0] ? 0.16 * prox(heavy[0], 0) : 0, heavy[0] ? 0.92 + 0.14 * prox(heavy[0], 0) : 1);
    this.setV(v.tank2, heavy[1] ? 0.13 * prox(heavy[1], 1) : 0, heavy[1] ? 0.95 + 0.1 * prox(heavy[1], 1) : 1);
    this.setV(v.car1, light[0] ? 0.11 * prox(light[0], 0) : 0, light[0] ? 0.95 + 0.12 * prox(light[0], 0) : 1);
    this.setV(v.car2, light[1] ? 0.09 * prox(light[1], 1) : 0, light[1] ? 0.97 + 0.1 * prox(light[1], 1) : 1);
    this.setV(v.boat, boats[0] ? 0.11 * clamp(1 - boats[0].d / 900, 0, 1) : 0);
    this.setV(v.jet, 0); this.setV(v.prop, 0); this.setV(v.rotor, 0);
    if (airs[0]) {
      const a = airs[0], arch = a.u.def.arch, base = clamp(1 - a.d / 900, 0, 1);
      if (arch === 'heli') this.setV(v.rotor, 0.1 * base, 0.98 + 0.05 * Math.sin(A.ctx.currentTime * 20));
      else if (arch === 'drone' || arch === 'shahed' || arch === 'loiter') this.setV(v.prop, 0.07 * base);
      else this.setV(v.jet, (arch === 'jetdrone' ? 0.09 : 0.06) * base, 0.97 + 0.06 * base);
    }
  },
};
