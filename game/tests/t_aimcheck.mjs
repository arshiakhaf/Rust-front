import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE='file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1000,height:600}});
p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto(FILE); await p.waitForTimeout(1800);
await p.click('#mSkirmish'); await p.waitForTimeout(300); await p.click('#setupStart'); await p.waitForTimeout(1600);
const r=await p.evaluate(async()=>{
  const R=__RF,S=R.S,pl=S.players[0]; const out={};
  const tank=R.addUnit(0,'ir_zolfaghar',pl.startX+120,pl.startZ-120,{free:true}) || S.units[S.units.length-1];
  out.tankType=tank.def.key; out.tankArch=tank.def.arch; out.defName=tank.def.name;
  const e=R.addUnit(1,'us_abrams',tank.x+220,tank.z,{free:true}) || S.units[S.units.length-1];
  e.state='idle'; tank.state='idle';
  // move tank east and order attack
  R.issueCommand?null:null;
  tank.state='attack'; tank.targetId=e.id; tank.am=false;
  // run sim steps
  for(let i=0;i<120;i++){ S.time+=0.05; R.stepSim?R.stepSim(0.05):null; }
  out.tankYaw=tank.yaw; out.turretYaw=tank.turretYaw; out.enemyYaw=Math.atan2(e.x-tank.x,e.z-tank.z);
  // read mesh
  await R.renderOnce?null:null;
  return out;
});
console.log(JSON.stringify(r));
await b.close();
