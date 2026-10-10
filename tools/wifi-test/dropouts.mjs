// Dropping out of a linked match and coming back (sync.js): the guest's page reloaded while the host aims and during its own turn,
// the guest's connection cut while a shot is in the air, the host's connection cut, the host's page reloaded (the match ends, the
// guest is told), and the guest's page reloaded on the results. Each match after a dropout is played on to the end: it must end the
// same on both
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,LAPTOP,PHONE,steppedInit,DRIVER} from './harness.mjs';
await startRelay({SEAT_HOLD_MS:'60000'});
const br=await browser();
const H=await br.tab(relayURL,LAPTOP,steppedInit(111)), G=await br.tab(relayURL,PHONE,steppedInit(222));
const drive=async T=>{ await T.until('typeof newMatch==="function"'); await T.ev(DRIVER); };
await drive(H); await drive(G);
const step=async(n=1)=>{ for(let i=0;i<n;i++){ await H.ev('__drive(1/60,30)'); await G.ev('__drive(1/144,72)'); } };
// steps until f holds: at least max rounds and 15 s (paused, a round takes no time at all, and reconnecting takes real time)
const until=async(f,max=600)=>{ const t0=Date.now(); for(let i=0;i<max||Date.now()-t0<15000;i++){ if(await f()) return true; await step(); if(i%20===19) await sleep(20); } return false; };
const state=`JSON.stringify({phase,turnNo,paused,note:$('#pauseNote').hidden?'':$('#pauseNote').textContent,menu:onMenu(),net:net.state,peer:net.peer,away:sync.away,waitReady:sync.waitReady,held:sync.held})`;
const ending=`JSON.stringify(players.map(q=>[Math.round(q.hp),q.dead?1:0,Math.round(q.x)]))`;
const now=`JSON.stringify({p:players.map(q=>[Math.round(q.x*10),Math.round(q.y*10),Math.round(q.hp)]),g:colsSum(),t:turnNo,cur})`;
async function linkedMatch(n,kh){
  await H.until('onMenu()&&lobby.peerLinked'); await G.until('onMenu()&&lobby.linked');
  const V=['tank','skunk','mortar','frog','drifter','buggy','rocket','croc'];
  await H.ev(`$('#gameSeg button[data-game=${kh?'koth':'dm'}]').click(); $$('#teamsSeg button')[0].click(); $$('#sizeSeg button')[1].click(); setup.slots[0][0].veh='${V[n%8]}'; setup.slots[0][1].veh='${V[(n+3)%8]}'; setup.slots[0][1].cpu=true; showPicks(); true`);
  await G.until('setup.teamSize===2');
  await G.ev(`setup.slots[1][0].veh='${V[(n+5)%8]}'; setup.slots[1][1].veh='${V[(n+6)%8]}'; setup.slots[1][1].cpu=true; showPicks(); true`);
  await H.until('setup.slots[1][1].cpu'); await sleep(150);
  await H.ev("$('#start').click(); true"); await G.until('playing()'); await step(3);
}
async function playOut(label){
  const ok=await until(async()=>await H.ev("phase==='over'")&&await G.ev("phase==='over'"),3000);
  const fh=await H.ev(ending), fg=await G.ev(ending);
  check(ok&&fh===fg,`${label}: played on to the end, the same on both`+(ok?'':' -- host '+await H.ev(state)+', guest '+await G.ev(state))+(fh===fg?'':` -- ${fh} against ${fg}`));
  await H.ev("unpause(); if(!resultShown()) showResults(); $('#menuBtn').click(); true"); await G.until('onMenu()');
}
const carryingOn=async()=>await H.ev('!paused&&!sync.waitReady')&&await G.ev("playing()&&!paused&&!sync.away&&phase!=='loading'");

await linkedMatch(0);
check(await until(async()=>await H.ev("phase==='aim'&&!players[cur].remote")),'1: the host\'s turn');
await G.ev('location.reload(); true'); await sleep(100);
check(await until(async()=>await H.ev('paused&&sync.away')),'1: the guest\'s page reloads: the host waits, paused');
console.log('      the host reads:',await H.ev("$('#pauseNote').textContent"));
await drive(G);
check(await until(carryingOn,400),'1: the guest makes the match again, and both carry on');
check(await H.ev(now)===await G.ev(now),'1: the same match on both');
await playOut('1');

await linkedMatch(1);
check(await until(async()=>await G.ev("phase==='aim'&&!players[cur].remote")),'2: the guest\'s turn');
await G.ev('location.reload(); true'); await sleep(100); await drive(G);
check(await until(carryingOn,400),'2: its page reloads: back, carrying on with its turn');
await playOut('2');

await linkedMatch(2);
check(await until(async()=>await H.ev("phase==='flight'")),'3: a shot in the air');
await G.ev('net.ws.close(); true');
check(await until(carryingOn,400),'3: the guest\'s connection cut: the host plays the shot out, puts the guest back in step, and both carry on');
await playOut('3');

await linkedMatch(3);
await step(20);
await H.front(); await H.ev('net.ws.close(); true');
check(await until(async()=>await G.ev('paused')||await carryingOn(),100),'4: the host\'s connection cut: the guest waits');
check(await until(carryingOn,400),'4: the host back: both carry on');
await playOut('4');

await linkedMatch(4);
await step(15);
await H.ev('location.reload(); true'); await sleep(100); await drive(H);
check(await G.until("onMenu()&&lobby.linked",15000),'5: the host\'s page reloads: the guest is back on the setup with it');
console.log('      the guest reads:',await G.ev("$('#netSub').textContent"));
check(await G.ev("$('#netSub').textContent.includes('ended on the host')"),'5: and is told why');
check(await H.until('lobby.peerLinked'),'5: the host is linked again, ready for another');

await linkedMatch(5,true);
await until(async()=>await H.ev("phase==='over'")&&await G.ev("phase==='over'"),3000);
await H.ev('showResults(); true'); const res=await H.ev(ending);
await G.ev('location.reload(); true'); await sleep(100); await drive(G);
check(await until(async()=>await G.ev("phase==='over'"),400),'6: the guest\'s page reloads on the results: it\'s shown the result again');
check(await G.ev(ending)===res,'6: the same result');
await H.ev("$('#menuBtn').click(); true"); check(await G.until('onMenu()&&lobby.linked'),'6: New game: both back on the setup');
noErrors(br); finish();
