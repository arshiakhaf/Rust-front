import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE='file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx=await b.newContext({viewport:{width:915,height:412},hasTouch:true,isMobile:true});
const p=await ctx.newPage(); const errs=[];
p.on('console',m=>{if(m.type()==='error'){errs.push(m.text());console.log('ERR',m.text());}});
p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERR',e.message);});
await p.goto(FILE); await p.waitForTimeout(1900);
await p.tap('#mSkirmish'); await p.waitForTimeout(400);
await p.tap('#botAllyPlus'); await p.waitForTimeout(200);
await p.tap('#setupStart'); await p.waitForTimeout(1800);
console.log('players', await p.evaluate(()=>__RF.S.players.map(q=>({id:q.id,team:q.team,ai:q.isAI,alive:q.alive}))));
// --- two-finger tap deselect ---
await p.evaluate(()=>{ const R=__RF,S=R.S,pl=S.players[0]; R.R3.renderer.render=()=>{}; for(let i=0;i<3;i++) R.addUnit(0,'ir_tank',pl.startX+80+i*26,pl.startZ-90,{free:true}); S.selection=[S.units[S.units.length-1].id]; });
const cdp=await ctx.newCDPSession(p);
const touch=async(type,pts)=>{ await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(q=>({x:q[0],y:q[1],id:q[2],radiusX:2,radiusY:2,force:1}))}); await p.waitForTimeout(40); };
await touch('touchStart',[[400,200,11],[480,200,12]]);
await touch('touchEnd',[[400,200,11]]);
await touch('touchEnd',[]);
await p.waitForTimeout(200);
console.log('after two-finger tap selection:', await p.evaluate(()=>__RF.S.selection.length));
// --- lose own buildings with ally alive ---
await p.evaluate(()=>{ const S=__RF.S; for(const bd of S.buildings){ if(bd.team===0){ bd.hp=0; bd.dead=true; } } for(const u of S.units){ if(u.team===0){ u.hp=0; u.dead=true; } } __RF.S.checkT=0; });
await p.waitForTimeout(2500);
console.log('after own buildings destroyed:', await p.evaluate(()=>({banner:document.getElementById('defeatBanner').classList.contains('show'),title:document.getElementById('defeatTitle').textContent,sub:document.getElementById('defeatSub').textContent,over:__RF.S.over,overShown:__RF.UI.overShown,spect:document.getElementById('spectateTag').classList.contains('show'),alive:__RF.S.players.map(q=>q.alive)})));
await p.screenshot({path:'s_defeat_banner.png'});
// --- ally also loses buildings -> game over ---
await p.evaluate(()=>{ const S=__RF.S; for(const bd of S.buildings){ if(bd.team!==1){ bd.hp=0; bd.dead=true; } } for(const u of S.units){ if(u.team!==1){ u.hp=0; u.dead=true; } } S.checkT=0; });
await p.waitForTimeout(3000);
console.log('after team destroyed:', await p.evaluate(()=>({over:__RF.S.over,winner:__RF.S.winnerTeam,overShown:__RF.UI.overShown,title:document.getElementById('overTitle').textContent.trim(),sub:document.getElementById('overSub').textContent})));
await p.screenshot({path:'s_defeat_over.png'});
console.log('errors',errs.length);
await b.close();
