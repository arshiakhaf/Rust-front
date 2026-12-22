import { chromium } from '/home/user/.npm-global/lib/node_modules/playwright/index.mjs';
const FILE='file:///home/user/workspaces/06962c9d-0aff-4f05-8c7f-282bb58a6dc9/files/rust-front.html';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1000,height:600}});
p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,300));});
p.on('pageerror',e=>console.log('PAGEERR',e.message,e.stack.split('\n').slice(0,3).join(' | ')));
await p.goto(FILE); await p.waitForTimeout(1800);
console.log(await p.evaluate(()=>{const R=__RF; R.startMatch({mapId:'redplains',startCredits:1200,speed:1,netMode:null,localPlayer:0,players:[{name:'A',faction:'ir',color:'#37c871',team:1,isAI:false},{name:'B',faction:'us',color:'#a05cff',team:2,isAI:true,diff:'normal'}]}); const p=R.S.players[0]; return {keys:Object.keys(p).join(','), ac: p.abilCd?Object.keys(p.abilCd).join(','):String(p.abilCd)};}));
await b.close();
