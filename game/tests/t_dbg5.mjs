import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE='file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1000,height:600}});
p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto(FILE); await p.waitForSelector('#loading',{state:'hidden',timeout:20000}); await p.waitForTimeout(300);
const r=await p.evaluate(()=>{
  const R=__RF,out={};
  R.startMatch({mapId:'redplains',startCredits:9000,speed:1,netMode:null,localPlayer:0,players:[{name:'A',faction:'us',color:'#a05cff',team:1,isAI:false},{name:'B',faction:'ru',color:'#f2c230',team:2,isAI:false}]});
  const S=R.S,p=S.players[0];
  S.units=S.units.filter(u=>u.team===0);
  const cc=S.buildings.find(b=>b.team===0&&b.type==='cc');
  const eb=R.addBuilding(1,'power',cc.x+300,cc.z-60,true,true);
  const tank=R.addUnit(0,'us_tank',cc.x+80,cc.z-60,{free:true});
  tank.yaw=Math.PI; tank.turretYaw=Math.PI;
  R.orderAttack([tank],eb);
  const log=[];
  for(let i=0;i<90;i++){ R.updateSim(1/30); if(i%15===0) log.push({i,st:tank.state,cd:+tank.cd.toFixed(2),ty:+tank.turretYaw.toFixed(2),y:+tank.yaw.toFixed(2),fuel:+p.fuel.toFixed(0),ammo:tank.ammo,tgt:tank.targetId,hp:Math.round(tank.hp),proj:S.projectiles.length}); }
  out.log=log; out.eb={hp:eb.hp,dead:!!eb.dead,built:eb.built};
  out.tankDef=Object.keys(tank.def).join(','); out.defR=tank.def.range; out.defArch=tank.def.arch; out.defCd=tank.def.cd;
  return out;
});
console.log(JSON.stringify(r,null,0));
await b.close();
