import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE = 'file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport:{width:915, height:412}, hasTouch:true, isMobile:true });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type()==='error') { errors.push(m.text()); console.log('ERR', m.text()); } });
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(FILE); await page.waitForTimeout(1700);
await page.tap('#mSkirmish'); await page.waitForTimeout(300);
await page.tap('#setupStart'); await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
const cam = () => page.evaluate(() => { const c = __RF.R3.cam; return { ttx:+c.ttx.toFixed(2), ttz:+c.ttz.toFixed(2), tdist:+c.tdist.toFixed(2), tyaw:+c.tyaw.toFixed(4), tel:+c.tel.toFixed(4), tx:+c.tx.toFixed(2), tz:+c.tz.toFixed(2), yaw:+c.yaw.toFixed(4), el:+c.el.toFixed(4), dist:+c.dist.toFixed(2), ptrs: __RF.Input.pointers.size, mode: __RF.Input.mode }; });
const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x:p[0], y:p[1], id:p[2] ?? 0, radiusX:2, radiusY:2, force:1 })) }); await page.evaluate(() => window.__settle()); };
const results = {};
await page.evaluate(() => { __RF.S.paused = true; __RF.R3.renderer.render = () => {}; window.__settle = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });

// --- 1) one-finger pan, then release: no jump ---
let c0 = await cam();
await touch('touchStart', [[450, 200, 10]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[450 + i*12, 200 + i*5, 10]]); await page.waitForTimeout(16); }
await page.waitForTimeout(60);
const cPanned = await cam();
await touch('touchEnd', [[450 + 96, 240, 10]]);
await page.waitForTimeout(60);
const cAfterRelease = await cam();
await page.waitForTimeout(450);
const cAfterPan = await cam();
results.pan = { moved: +(Math.abs(cPanned.ttx - c0.ttx) + Math.abs(cPanned.ttz - c0.ttz)).toFixed(1), jumpOnRelease: +(Math.abs(cAfterRelease.ttx - cPanned.ttx) + Math.abs(cAfterRelease.ttz - cPanned.ttz)).toFixed(3), driftAfter: +(Math.abs(cAfterPan.ttx - cPanned.ttx) + Math.abs(cAfterPan.ttz - cPanned.ttz)).toFixed(3), ptrs: cAfterPan.ptrs, mode: cAfterPan.mode };

// --- 2) pinch zoom (fingers spread), lift ONE finger by id, verify state unchanged ---
c0 = await cam();
await touch('touchStart', [[400, 200, 11], [500, 200, 12]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[400 - i*10, 200, 11], [500 + i*10, 200, 12]]); await page.waitForTimeout(16); }
await page.waitForTimeout(60);
const cPinched = await cam();
await touch('touchEnd', [[500 + 80, 200, 12]]); // lift finger 12 only; finger 11 remains at (320,200)
await page.waitForTimeout(60);
const cAfterLift = await cam();
await page.waitForTimeout(350);
const cAfterLiftWait = await cam();
results.pinch = { zoomedIn: cPinched.tdist < c0.tdist - 20, distBefore: cPinched.tdist, distAfterLift: cAfterLift.tdist, ptrsAfterLift: cAfterLift.ptrs, modeAfterLift: cAfterLift.mode,
  targetDeltaOnLift: +(Math.abs(cAfterLift.ttx - cPinched.ttx) + Math.abs(cAfterLift.ttz - cPinched.ttz)).toFixed(3), yawDelta: +(Math.abs(cAfterLift.tyaw - cPinched.tyaw)).toFixed(5), elDelta: +(Math.abs(cAfterLift.tel - cPinched.tel)).toFixed(5), distDelta: +(Math.abs(cAfterLift.tdist - cPinched.tdist)).toFixed(3), targetDeltaAfterWait: +(Math.abs(cAfterLiftWait.ttx - cPinched.ttx) + Math.abs(cAfterLiftWait.ttz - cPinched.ttz)).toFixed(3) };
// remaining finger (11) continues to pan smoothly from its position (320,200)
const beforePan = await cam();
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[320 + i*10, 200 + i*3, 11]]); await page.waitForTimeout(16); }
await page.waitForTimeout(50);
const cPan2 = await cam();
await touch('touchEnd', [[380, 218, 11]]);
await page.waitForTimeout(60);
results.afterPinchPan = { moved: +(Math.abs(cPan2.ttx - beforePan.ttx) + Math.abs(cPan2.ttz - beforePan.ttz)).toFixed(1), ptrs: (await cam()).ptrs };

// --- 3) twist rotate then lift one finger ---
c0 = await cam();
await touch('touchStart', [[400, 200, 21], [500, 200, 22]]);
for (let i = 1; i <= 10; i++) { const a = i * 0.05; const dx = Math.cos(a)*50, dy = Math.sin(a)*50; await touch('touchMove', [[450 - dx, 200 - dy, 21], [450 + dx, 200 + dy, 22]]); await page.waitForTimeout(16); }
await page.waitForTimeout(60);
const cRot = await cam();
await touch('touchEnd', [[450 + Math.cos(0.5)*50, 200 + Math.sin(0.5)*50, 22]]);
await page.waitForTimeout(60);
const cRotLift = await cam();
await touch('touchEnd', [[450 - Math.cos(0.5)*50, 200 - Math.sin(0.5)*50, 21]]);
await page.waitForTimeout(60);
results.rotate = { yawBefore: c0.tyaw, yawAfter: cRot.tyaw, yawAfterLift: cRotLift.tyaw, changed: Math.abs(cRot.tyaw - c0.tyaw) > 0.1, jumpOnLift: +(Math.abs(cRotLift.tyaw - cRot.tyaw) + Math.abs(cRotLift.ttx - cRot.ttx) + Math.abs(cRotLift.ttz - cRot.ttz)).toFixed(4) };

// --- 3b) two-finger gestures: horizontal pan (content follows fingers) + vertical drag tilts the view ---
const groundScreen = () => page.evaluate(() => {
  const R = __RF; R.updateCamera(1, true); R.R3.camera.updateMatrixWorld(true); R.R3.camera.matrixWorldInverse.copy(R.R3.camera.matrixWorld).invert();
  const v = new THREE.Vector3(1200, 2, 960).project(R.R3.camera);
  return { y: (-v.y * 0.5 + 0.5) * innerHeight, x: (v.x * 0.5 + 0.5) * innerWidth };
});
const resetCam = () => page.evaluate(() => { const c = __RF.R3.cam; c.tel = 0.9; c.tyaw = 0; c.tdist = 600; c.ttx = 1200; c.ttz = 900; c.tx = 1200; c.tz = 900; c.el = 0.9; c.yaw = 0; c.dist = 600; });
// horizontal two-finger drag right 80px -> content follows fingers
await resetCam();
let g0 = await groundScreen(); let cc0 = await cam();
await touch('touchStart', [[380, 200, 105], [520, 200, 106]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[380 + i*10, 200, 105], [520 + i*10, 200, 106]]); await page.waitForTimeout(10); }
await touch('touchEnd', [[460, 200, 105], [600, 200, 106]]); await page.waitForTimeout(60);
let g1 = await groundScreen(); let cc1 = await cam();
const twoFingerRight = { contentDx: +(g1.x - g0.x).toFixed(1), ttx: +(cc1.ttx - cc0.ttx).toFixed(1), elDelta: +(cc1.tel - cc0.tel).toFixed(4), distDelta: +(cc1.tdist - cc0.tdist).toFixed(2) };
// two-finger drag DOWN 80px -> higher / more top-down view (elevation angle increases), no zoom, no pan
await resetCam();
cc0 = await cam();
await touch('touchStart', [[380, 160, 107], [520, 160, 108]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[380, 160 + i*10, 107], [520, 160 + i*10, 108]]); await page.waitForTimeout(10); }
await page.waitForTimeout(50);
const cDownMid = await cam();
await touch('touchEnd', [[380, 240, 107], [520, 240, 108]]); await page.waitForTimeout(60);
const cDownEnd = await cam();
const twoFingerDown = { elBefore: cc0.tel, elAfter: cDownMid.tel, elAfterLift: cDownEnd.tel, raised: cDownMid.tel > cc0.tel + 0.15, ttz: +(cDownMid.ttz - cc0.ttz).toFixed(1), distDelta: +(cDownMid.tdist - cc0.tdist).toFixed(2), jumpOnLift: +(Math.abs(cDownEnd.tel - cDownMid.tel) + Math.abs(cDownEnd.ttx - cDownMid.ttx) + Math.abs(cDownEnd.ttz - cDownMid.ttz)).toFixed(4) };
// two-finger drag UP 80px -> lower / more oblique view
await resetCam();
cc0 = await cam();
await touch('touchStart', [[380, 240, 109], [520, 240, 110]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[380, 240 - i*10, 109], [520, 240 - i*10, 110]]); await page.waitForTimeout(10); }
await page.waitForTimeout(50);
const cUpMid = await cam();
await touch('touchEnd', [[380, 160, 109], [520, 160, 110]]); await page.waitForTimeout(60);
const twoFingerUp = { elBefore: cc0.tel, elAfter: cUpMid.tel, lowered: cUpMid.tel < cc0.tel - 0.15, ttz: +(cUpMid.ttz - cc0.ttz).toFixed(1) };
// drag far down clamps at max elevation (top-down) and never inverts
await resetCam();
await touch('touchStart', [[380, 100, 111], [520, 100, 112]]);
for (let i = 1; i <= 20; i++) { await touch('touchMove', [[380, Math.min(400, 100 + i*16), 111], [520, Math.min(400, 100 + i*16), 112]]); await page.waitForTimeout(6); }
const cFarDown = await cam();
await touch('touchEnd', [[380, 400, 111], [520, 400, 112]]);
results.twoFingerPan = { twoFingerRight, twoFingerDown, twoFingerUp,
  rightContentFollows: twoFingerRight.contentDx > 10, rightNoTilt: Math.abs(twoFingerRight.elDelta) < 1e-4,
  downRaisesView: twoFingerDown.raised, downNoPan: Math.abs(twoFingerDown.ttz) < 30, downNoZoom: Math.abs(twoFingerDown.distDelta) < 1,
  upLowersView: twoFingerUp.lowered, upNoPan: Math.abs(twoFingerUp.ttz) < 30,
  liftNoJump: twoFingerDown.jumpOnLift < 0.01, farDownClamp: cFarDown.tel, farDownWithin: cFarDown.tel <= 1.36 + 1e-6 && cFarDown.tel >= 0.5 };

// --- 4) tilt with THREE-finger vertical drag ---
await page.evaluate(() => { const c = __RF.R3.cam; c.tel = 0.96; c.tyaw = 0; c.ttx = 1200; c.ttz = 900; });
c0 = await cam();
await touch('touchStart', [[330, 260, 31], [450, 260, 32], [570, 260, 33]]);
for (let i = 1; i <= 10; i++) { await touch('touchMove', [[330, 260 - i*16, 31], [450, 260 - i*16, 32], [570, 260 - i*16, 33]]); await page.waitForTimeout(10); }
await page.waitForTimeout(60);
const cTilt = await cam();
// lift one finger: no jump
await touch('touchEnd', [[330, 140, 31], [450, 140, 32]]);
await page.waitForTimeout(60);
const cTiltLift = await cam();
await touch('touchEnd', []);
results.tilt = { before: c0.tel, after: cTilt.tel, changed: Math.abs(cTilt.tel - c0.tel) > 0.1, clamped: cTilt.tel >= 0.5 - 1e-6 && cTilt.tel <= 1.36 + 1e-6,
  jumpOnLift: +(Math.abs(cTiltLift.tel - cTilt.tel) + Math.abs(cTiltLift.ttx - cTilt.ttx) + Math.abs(cTiltLift.ttz - cTilt.ttz)).toFixed(4) };
// extreme tilt: 3 fingers drag up far -> clamps at max
await touch('touchStart', [[330, 280, 41], [450, 280, 42], [570, 280, 43]]);
for (let i = 1; i <= 18; i++) { await touch('touchMove', [[330, Math.max(60, 280 - i*14), 41], [450, Math.max(60, 280 - i*14), 42], [570, Math.max(60, 280 - i*14), 43]]); await page.waitForTimeout(6); }
await page.waitForTimeout(60);
const cTilt2 = await cam();
await touch('touchEnd', []);
results.tiltExtreme = { tel: cTilt2.tel, within: cTilt2.tel >= 0.5 - 1e-6 && cTilt2.tel <= 1.36 + 1e-6 };
// extreme tilt down
await page.evaluate(() => { __RF.R3.cam.tel = 0.96; });
await touch('touchStart', [[330, 60, 51], [450, 60, 52], [570, 60, 53]]);
for (let i = 1; i <= 26; i++) { await touch('touchMove', [[330, Math.min(400, 60 + i*14), 51], [450, Math.min(400, 60 + i*14), 52], [570, Math.min(400, 60 + i*14), 53]]); await page.waitForTimeout(6); }
await page.waitForTimeout(60);
const cTilt3 = await cam();
await touch('touchEnd', []);
results.tiltExtremeDown = { tel: cTilt3.tel, within: cTilt3.tel >= 0.5 - 1e-6 && cTilt3.tel <= 1.36 + 1e-6 };
// tilt preset button cycles and stays clamped
const tBefore = (await cam()).tel;
await page.evaluate(() => { __RF.cycleTilt(); });
const tAfterBtn = (await cam()).tel;
results.tiltButton = { before: tBefore, after: tAfterBtn, changed: Math.abs(tAfterBtn - tBefore) > 0.1 };
await page.evaluate(() => { __RF.camRotateBy(99); });
results.yawClamp = await page.evaluate(() => __RF.R3.cam.tyaw);
await page.evaluate(() => { __RF.camRotateBy(-99); __RF.R3.cam.tel = 0.98; });

// --- 5) tap on own CC selects and does not move camera ---
const cc = await page.evaluate(() => { const R=__RF,S=R.S; const cc=S.buildings.find(b=>b.team===0&&b.type==='cc'); R.R3.cam.tel = 0.98; R.R3.cam.tyaw = 0; R.R3.cam.tdist = 520; R.R3.cam.ttx = cc.x; R.R3.cam.ttz = cc.z; R.updateCamera(1, true); R.R3.camera.updateMatrixWorld(true); const v=new THREE.Vector3(cc.x,8,cc.z).project(R.R3.camera); return { x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight }; });
c0 = await cam();
await touch('touchStart', [[cc.x, cc.y, 61]]); await page.waitForTimeout(40); await touch('touchEnd', [[cc.x, cc.y, 61]]);
await page.waitForTimeout(200);
const cAfterTap = await cam();
results.tapSelect = { selected: await page.evaluate(() => __RF.S.selection.length), camJump: +(Math.abs(cAfterTap.ttx-c0.ttx)+Math.abs(cAfterTap.ttz-c0.ttz)+Math.abs(cAfterTap.tdist-c0.tdist)).toFixed(3), ptrs: cAfterTap.ptrs };

// --- 6) three pinch in/out cycles with single-finger lift: net drift small ---
c0 = await cam();
for (let k = 0; k < 3; k++) {
  await touch('touchStart', [[430, 200, 70+k*2], [490, 200, 71+k*2]]);
  for (let i = 1; i <= 4; i++) { await touch('touchMove', [[430 - i*8, 200, 70+k*2], [490 + i*8, 200, 71+k*2]]); await page.waitForTimeout(14); }
  await touch('touchEnd', [[490 + 32, 200, 71+k*2]]);   // lift right finger
  await page.waitForTimeout(30);
  await touch('touchEnd', [[430 - 32, 200, 70+k*2]]);  // lift left finger
  await page.waitForTimeout(30);
}
await page.waitForTimeout(80);
const cAfterCycle = await cam();
results.pinchCycles = { distDelta: +(cAfterCycle.tdist - c0.tdist).toFixed(2), yawDelta: +(cAfterCycle.tyaw - c0.tyaw).toFixed(4), elDelta: +(cAfterCycle.tel - c0.tel).toFixed(4), targetDrift: +(Math.abs(cAfterCycle.ttx - c0.ttx) + Math.abs(cAfterCycle.ttz - c0.ttz)).toFixed(1), ptrs: cAfterCycle.ptrs };
console.log(JSON.stringify(results, null, 1));
console.log('errors', errors.length);
await browser.close();
