// The game on one device, as ever (opened from disk): a deathmatch and a King of the Hill, the computer against itself, to the end
import {browser,check,finish,noErrors,fileURL,steppedInit} from './harness.mjs';
const br=await browser(); const A=await br.tab(fileURL,[1280,800,1],steppedInit(9));
for(const mode of ['dm','koth']){
  const o=JSON.parse(await A.ev(`(()=>{ setup.mode='${mode}'; setup.teams=2; setup.teamSize=2; setup.cpu=[true,true,true,true]; newMatch(); loadJob=null; loadWait=null;
    for(let i=0;i<4e5&&phase!=='over';i++){ if(charging&&ai&&ai.charging) chargeStart-=1000/60; update(1/60); }
    return JSON.stringify({phase,turns:turnNo,lock:lockOn}); })()`));
  check(o.phase==='over'&&!o.lock,`${mode==='dm'?'Deathmatch':'King of the Hill'}, the computer against itself: played to the end in ${o.turns} turns`);
}
noErrors(br); finish();
