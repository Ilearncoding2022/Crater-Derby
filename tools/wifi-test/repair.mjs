// The guest's ground knocked out of step on purpose mid-match: at the next turn change it finds its ground differs from the host's
// (the snapshot's checksum) and asks, and the one after brings it all
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,LAPTOP,PHONE,steppedInit,DRIVER} from './harness.mjs';
await startRelay();
const br=await browser();
const H=await br.tab(relayURL,LAPTOP,steppedInit(5)), G=await br.tab(relayURL,PHONE,steppedInit(6));
await H.ev(DRIVER); await G.ev(DRIVER); await H.until('lobby.peerLinked');
await H.ev("for(const S of setup.slots[0]) S.cpu=true; showPicks(); true"); await G.ev("for(const S of setup.slots[1]) S.cpu=true; showPicks(); true"); await sleep(300);
await H.ev("$('#start').click(); true"); await G.until('playing()');
const step=async n=>{ for(let i=0;i<n;i++){ await H.ev('__drive(1/60,20)'); await G.ev('__drive(1/60,20)'); } };
await step(10);
await G.ev("window.__need=0; const ns=netSend; netSend=function(t,o){ if(t==='need') __need++; return ns.apply(this,arguments); }; for(let x=500;x<700;x++){ cols[x]=cols[x].slice(); cols[x][0]-=37; syncCol(x); } true");
check(await G.ev('colsSum()')!==await H.ev('colsSum()'),'the guest\'s ground knocked out of step');
const t0=await H.ev('turnNo');
for(let i=0;i<800&&await H.ev('turnNo')<t0+3;i++) await step(1);
await step(20);
check(await G.ev('__need')>=1,'the guest noticed, and asked');
check(await G.ev('colsSum()')===await H.ev('colsSum()'),'its ground matches the host\'s again');
noErrors(br); finish();
