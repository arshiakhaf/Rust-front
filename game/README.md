# Rust Front 3D — sources, build & tests (v2.2)

Deliverable: `../../files/rust-front.html` — ONE self-contained offline HTML (~1.37 MB).
three.js r160 (MIT UMD) and the two AI artwork images (JPEG, base64 data URIs, embedded once via CSS variables)
are inlined; there are no runtime network requests. `files/icon.png` is the APK icon export.

## Source layout (`work/game/`)

| file | purpose |
|------|---------|
| `00_head.html` | HTML shell, all CSS (landscape-first, dark military glass, rotate overlay, loading screen with progress bar), HUD/menu/setup/LAN/help/pause/over markup, `RF_CONFIG` JSON comment at top |
| `assets/loading.jpg`, `assets/icon.jpg` | optimized artwork (1280×854 JPEG q78, 256px JPEG) embedded by `build.py` as `{{LOADING_IMG}}` / `{{ICON_IMG}}` |
| `three.min.js` | three.js r160 UMD (deprecation warning stripped) |
| `01_data.js` | helpers, constants, 5 factions, 53 unit defs, 10 buildings, 8 abilities, SVG icons, detailed SVG flags, 10 maps, themes, fixed-wing `AIR` sortie params |
| `02_maps.js` | deterministic map generator + map preview painter (`drawMapPreview` with numbered spawn pins) |
| `03_audio.js` | procedural WebAudio music + layered SFX (edited post-run: no speech, richer shot/shell/rocket/missile/explode) |
| `04_sim_core.js` | state `S`, A* pathfinding, entities (incl. aircraft fields), power, placement, production, smooth fog of war (240×180 bilinear texture) |
| `05_sim_update.js` | economy, combat, projectiles (incl. falling bombs), abilities, AI bots, match setup (spawn indices), LAN snapshot/apply |
| `05b_air.js` | aircraft sortie loop: takeoff → outbound → attack run (fighter guns+rockets / bomber bomb stick / drone loiter+missiles) → RTB → land → rearm → relaunch; helicopters hover + RTB rearm; aircraft only targetable by AA |
| `06a_models.js` | detailed low-poly models for every unit/building (merged vertex-colored geometry, animated turret/dish/rotor/prop groups, faction variants for tanks and the bank/economy building) |
| `06b_world.js` | renderer + quality caps, sky dome, 1024×768 painted terrain texture (smooth roads, urban, oil stains, shore foam, mottling), animated water, instanced trees/rocks/urban blocks, ore, derricks, decal pool, terrain-hugging fog mesh, camera |
| `06c_render.js` | entity mesh sync (bank/pitch, blobs, HP bars, building smoke), projectile meshes + trails, particle systems (fire/smoke/sparks), render frame |
| `07_net.js` | LAN WebSocket transport, lobby (bots, hostSpawn), host-authoritative commands/snapshots (Android bridge preserved) |
| `08_ui.js` | menus, setup (faction/map/bot slots/start-point picker), HUD, cards/tabs/queue, ability bar, minimap, robust pointer/touch gestures, box-select, double-tap select, transfer dialog, LAN lobby |
| `09_boot.js` | loading progress, main loop (portrait pauses the sim), `window.__RF` test hooks |
| `build.py` | concatenates parts + embeds artwork into `files/rust-front.html` |
| `relay-server.mjs` | dependency-free Node WebSocket broadcast relay (port 8765) |
| `t_*.mjs`, `test2/3/4.mjs` | active Playwright tests (see below) |

Rebuild: `python3 build.py`
Tests: `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node t_smoke.mjs` (etc.) from `work/game/`.

## v2.1 feature summary

- **Landscape-only**: layout tuned for 915×412 / 844×390 (no overflow, panels never overlap); portrait shows a «گوشی را بچرخانید» overlay and pauses the sim.
- **Camera gestures**: all input goes through pointer events; gesture baselines (centroid, pinch distance, twist angle, tilt) are re-baselined on every pointerdown/up/cancel, so lifting one finger never jumps the camera. Pan / pinch zoom / twist rotate (clamped ±1.15 rad) / two-finger vertical tilt (clamped 0.5–1.36 rad). No touch handlers → no double handling.
- **Selection**: quick bar under the minimap with «گروهی» (touch marquee box-select toggle), «همه» (select all combat units), stop. Double-tap / double-click on an own unit selects all own units of the same type and toasts «N واحد انتخاب شد». Keyboard: F (all combat), G (box mode), T (tilt preset), M (mute).
- **Aircraft**: fixed-wing sorties (fighter, bomber, drone) and helicopter RTB/rearm; altitude, banking/pitch, ground shadow blobs, contrails, bomb drop + craters; AA-only targeting (SAM building/vehicles and fighters can hit air; turrets/ground units cannot).
- **Graphics**: rebuilt models (tracks/road wheels/ERA/turrets, MLRS pods, angled SAM canisters, radar lattice masts, aircraft fuselages/swept wings/fins/canopies/nozzles, heli rotors/tail rotor/stub wings, faction bank variants), painted terrain texture with smooth roads, animated water, sky dome, crater decals, sparks/tracers/muzzle sprites, quality setting کم/متوسط/بالا (high enables 2048 shadow map, DPR caps 1.0/1.5/2.0).
- **UI**: no emoji anywhere — inline SVG icons for resources, tabs, orders, abilities, warnings and controls; loading screen with artwork + progress bar; menu with artwork hero, app icon, animated title, faction flags.
- **Setup**: separate enemy-bot and ally-bot steppers (enemy 0–5, ally 0–4, total ≤ min(10, map capacity)), per-bot rows (faction / team / difficulty / auto spawn point), map preview rendered from real map data with numbered spawn pins — click a pin or use the dropdown to pick your start point; bots take the remaining points; the match spawns everyone at the chosen points.
- **LAN**: lobby host options include map, difficulty, bots, host spawn point; clients pick faction/team/color/ready; host-authoritative snapshots include aircraft state/altitude and explosion fx.

## LAN / Android wrapper contract

See `RF_CONFIG` in the HTML comment at the top of `files/rust-front.html` and in `01_data.js`.

- Transport: plain WebSocket, UTF-8 JSON text frames; relay broadcasts every text frame from one client to all other clients.
- Default relay: `ws://<host>:8765` (`relay-server.mjs` is the reference implementation).
- Host-authoritative: host simulates, broadcasts `{t:'snap'}` at 10 Hz; clients send `{t:'cmd', cid, c:{k:'move'|'attack'|'stop'|'harvest'|'build'|'train'|'cancel'|'ability'|'transfer', ...}}`.
- `start` message cfg includes `spawns:[baseIndex,...]`; `lobby` includes `bots` and `hostSpawn` (-1 = auto).
- Android hooks (optional): `window.RF_NET = {relayUrl, lanIp, port}`; `window.AndroidBridge` **or** `window.Android` with `startRelay(port)` and `getLanIp()` / `getLocalIp()`.

## Tests (all run headless Chromium, zero console errors)

- `t_smoke.mjs` — loading→menu, 915×412 setup/game start.
- `t_camera.mjs` — CDP multi-touch: pan release, pinch + single-finger lift (delta 0 on target/yaw/el/dist), twist + lift, tilt both clamps, yaw clamp, tap select, repeated pinch cycles.
- `t_mobile.mjs` — 915×412 touch: layout/overlap/sizes, bot steppers + slot edits + spawn picker + preview click, spawned at chosen points, select-all, box-select marquee, double-tap, single tap, minimap tap, touch build placement, portrait overlay.
- `t_air.mjs`, `t_air2.mjs` — fighter/heli/bomber/drone sortie loops, bomb damage, AA-only targeting.
- `t_ui.mjs` — help, sound/quality toggles, audio running, emoji scan, 5 factions via UI, ally/enemy bots + transfer, warnings, pause/help/quality, win/lose/restart, WebGL-fail screen.
- `t_lan.mjs` — 3 browser clients over `relay-server.mjs`: lobby, host spawn point, bots, chat, start, snapshots, aircraft state sync, client build command, credit transfer.
- `test2.mjs` — all 5 factions build 9 buildings / train 53 units / fire abilities; power deficit; fuel zero; harvester income; transfer.
- `test3.mjs` — all 10 maps with AI, 10-player AI battle to completion, sim perf (~1.6–2 ms/step at 160 units).
- `t_show.mjs`, `t_show2.mjs`, `t_battle.mjs` — screenshot/visual checks.

## v2.2 changes

- **Camera**: two-finger drag now pans both axes with the same sign rule as one-finger pan (content follows fingers); tilt moved off the two-finger vertical axis to a **three-finger vertical drag** plus a quick-bar tilt button (and `T`). Gesture state re-baselines on every pointerdown/up/cancel, so lifting one finger from pinch/rotate/tilt never moves the camera. `t_camera.mjs` asserts two-finger pan direction (content follows fingers up/down/right), tilt clamps, and zero delta on finger lift.
- **Accurate flags**: `emblemSVG()` draws real national flags (Iran tricolour + emblem + takbir band, USA 13 stripes + 50-star canton, Israel stripes + Star of David, China 5 stars, Russia tricolour); `paintFlagCanvas()` paints the same flags for 3D cloth textures, minimap pins and the HUD flag. Shown on faction cards, setup, menu, LAN lobby rows, HUD topbar, minimap base pins, and as **waving cloth flags on poles on every building** (vertex sine animation, per-faction CanvasTexture).
- **Colouring**: units/buildings use realistic faction palettes (Iran olive/sand, USA grey-olive, Israel desert tan, China dark green, Russia green/black) with the faction colour only as accent stripes/trim/panels/markings + coloured selection ring and base plate (≈3 % of vertices).
- **Textures**: merged geometry gets box-projected UVs onto a shared procedural detail texture (panel lines, rivets, scratches); terrain painter, water, sky, decals unchanged.
- **Death & damage**: `killEntity` emits a `death` fx — vehicles leave burning wrecks (pool of 10) + flying debris, aircraft spiral down trailing smoke then crash/explode, infantry dust/blood puff + small decal, ships sink with spray, buildings collapse with 12 debris pieces, dust ring, crater decal. Low-HP units smoke/fire/spark by severity; buildings burn and smoke when damaged.
- **Movement feel**: wheeled vehicles get spinning hub assemblies, tanks scrolling tread strips, boats leave wakes, infantry bob when marching, rotors/props spin; `Engine` (in 03_audio.js) plays up to 6 low-volume loop voices (4 ground, boat, air) faded by distance, respects mute/pause.
- **Adaptive music**: three crossfaded buses (calm pad/harp, tension tremolo/heartbeat, battle drums/brass/driving strings) driven by `AudioSys.intensity` (battle) and `AudioSys.tension` (enemy near own base); tempo rises with intensity; 4 chord-progression sets rotating per map theme and 3 sections (calm/tension/battle) rotating every 8 bars.
- **Smarter AI**: scouting parties, retreat of badly damaged units (not during base defence), composition-aware training (AT vs armour, AA vs enemy air, tanks/APC/artillery mix), builds a SAM in response to enemy aircraft, allied wave coordination, focus fire on wounded targets. Difficulty scaling unchanged.
- **Maps**: every map has forest clusters and a designed landmark set piece (Gulf port with docks/cranes/containers, Oil-war refinery complex, Desert airbase with hangars/tower, Zagros bunkers at the pass, City ruins/houses, Siberia outpost, Archipelago village, Hormuz ports on both islands, Red Plains ruins, Grand Arena central complex); rendered with instanced boxes/cylinders, non-blocking so pathfinding is unaffected.
- **HUD**: resource labels (پول/برق/سوخت), HUD flag, 5-button quick bar (box-select, select-all, attack-move, stop, tilt), contextual hint line, collapsible build panel; verified no overflow/overlap at 915×412 and 844×390.
- **Bug fixes**: units pushed out of newly placed building footprints; movement cannot enter blocked cells (reverts + repaths); harvester skip-list resets on new harvest orders; fuel-starved units keep orders and resume when refuelled (earlier fix retained).
- New tests: `t_flags.mjs` (flags structure + HUD/building flags + colouring + motion), `t_features.mjs` (death/damage fx, engine, music layers, HUD hint/collapse, map/unit fixes, AI behaviour). `t_camera.mjs` extended with two-finger pan direction assertions.

## v2.3 changelog (latest round)

- **Music/audio unlock**: `AudioSys.bindUnlock()` attaches capture-phase listeners for `pointerdown`, `touchstart`, `click`, `keydown`, `mousedown` on `document`; `AudioSys.unlock()` creates/resumes the `AudioContext` (incl. `webkitAudioContext`), plays a silent buffer to unlock iOS/Android WebView output, and (re)starts the music scheduler. Retries on every gesture until `ctx.state === 'running'`, resumes on `visibilitychange`/`focus`/`pageshow`; the scheduler itself also tries `resume()` when suspended. Music runs in menu and in match; `AudioSys.noteCount` is used by `t_audio.mjs` to verify notes are actually scheduled. Mute fades the master bus.
- **Aiming & projectiles**: units track `turretYaw` toward the target (turrets rotate independently of the hull), hulls face movement direction, vehicles fire on the move with the turret swinging onto the target, buildings gate fire on turret alignment. `fireFrom()` spawns every projectile at the archetype muzzle (in front of the barrel, correct height) along the barrel/turret direction; non-homing shots follow a quadratic path that leaves along the barrel and curves to the target (arc for shells/MLRS), homing missiles steer velocity toward the target. Renderer orients every projectile from its velocity vector (nose follows flight path; bombs fall along their arc).
- **Weapon classes**: bullet tracer (rifle), MG stream (APC), autocannon (turret), AP/naval shells, MLRS rockets, flak/AA missiles, SAM, air-to-ground rockets, drone warheads, EW laser pulse (instant beam), bombs, superweapon missiles/beams — each with its own mesh, trail particles, muzzle sprite/blast, impact effect (armour sparks, dust, flak burst, smoke) and sound (`shot`, `mg`, `autocannon`, `shell`, `mlrs`, `flak`, `missile`, `rocket`, `laser`, `superweapon`).
- **Balance**: building HP raised ~3x (HQ 12.5k, factory 7.5k, airfield/refinery 6.5k, turret 5.2k, power 4.2k, radar/SAM 4.5k, super 11k); anti-building bonuses moderated; construction times lengthened (power 28s, barracks 30s, factory 40s, airfield 46s, radar 34s, super 60s) and scale with player level; unit costs/production slightly tuned. Verified: equal-cost tank fights are mixed across factions, 6 tanks kill a power plant in ~19s and an HQ in ~70s, AI-vs-AI resolves in ~7–10 min with varied winners.
- **Terrain**: `terrainY()` samples the rendered terrain mesh (bilinear over the 96×72 grid) for units, buildings, decals and effects, so nothing sinks on hills; slopes slow movement and movement into blocked cells is reverted with a repath.
- **Bot spawns**: every bot slot in skirmish setup has its own start-point dropdown (auto or numbered point); conflicts auto-reset the other slot to auto; player picker resets conflicting bots; the match spawns everyone at the chosen points.
- **Helicopters**: always airborne (`alt ≥ 13`, hover at 17) with banking/pitch, no ground pathfinding, unlimited/slowly regenerating ammo, never return to base; they spawn hovering next to the airfield and don't occupy its 4 parking slots.
- **Kamikaze drones**: Iran's «شاهد-۱۳۶ انتحاری» flies to its target, dives and explodes on impact for heavy building damage; it never returns. Other factions keep loiter/recon drones.
- **Airfield**: larger model with 4 numbered parking pads, aircraft park/land on their own pad, max 4 fixed-wing aircraft per airfield (queue blocked with a message).
- **Levels & superweapons**: XP from time, kills and construction; levels 1–3 shown with a progress bar in the HUD. Level 2 unlocks radar, SAM, bombers, helicopters, heavy drones and EW; level 3 unlocks the one-per-player `super` building (60 s build, charges 50–60 s) and the faction superweapon ability (long cooldown): Iran ICBM «شهاب», USA B-2 bunker-buster run, Israel sky laser, China hypersonic storm, Russia tactical «سارمات». AI saves for and uses superweapons; LAN snapshots carry level/XP and ability cooldowns.
- **Destruction**: buildings sag/tilt at 66 % and 33 % HP, burn and smoke; on death they collapse with debris, dust, shockwave rings, crater decal, secondary explosions and (for the superweapon) a large blast. Wrecks, crash spirals and unit damage states as before.
- **City & set pieces**: urban blocks are detailed instanced buildings (tower, midrise, house, ruined; windows, roofs, water tanks, antennas, rubble) and all set pieces (docks, cranes, tanks, hangars, bunkers, ruins, containers) are solid obstacles in pathfinding.
- **Models**: extra detail pass on every unit and building (optics, smoke launchers, spare tracks, nav lights, landing gear, rooftop vents/antennas) plus faction-specific architecture accents (Iranian dome/minaret, Israeli solar panels, Russian onion dome, Chinese banners, US satellite/roof units).
- **UI**: quick bar now only holds the box-select button («انتخاب کادری»), which is one-shot (auto-disables after a successful marquee); select-all/stop/attack-move/tilt remain as keyboard shortcuts (F, S, A, T). Build cards show rendered 3D portraits (cached data URLs). Buildings show role badge sprites above them. Two-finger drag pans horizontally and tilts vertically (drag down = higher/top-down view), pinch zooms, twist rotates, three-finger vertical drag also tilts; zoom jitter threshold prevents drift; no jump on finger lift.
- **Contact developer**: «ارتباط با سازنده» link with Telegram paper-plane SVG to `https://t.me/Arshia_La` in the main menu, help and pause screens (opens via `AndroidBridge/Android.openUrl/openExternalUrl/openTelegram` when available, otherwise `window.open`/`_blank`).
- **Tests added**: `t_audio.mjs` (gesture unlock, note count, mute, resume), `t_aim.mjs` (turret aim, fire-on-move, muzzle direction, MLRS arc, SAM homing), `t_v4.mjs` (bot spawns, quick bar, one-shot marquee, levels/superweapons, kamikaze/heli/airfield capacity/pads, badges/portraits/city/terrain), `t_heli.mjs` (contact links, helicopter altitude/banking/no-RTB/slots), `t_balance.mjs` (scripted fights, building TTK, AI round-robin), `t_ailong.mjs` (long AI-vs-AI resolution), plus updated `t_camera.mjs` for two-finger tilt semantics.
