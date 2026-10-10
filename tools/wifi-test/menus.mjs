// A linked match's menus: pausing on either device pauses both, only the host restarts or rematches (both start again), the guest
// dropping out pauses the host until it's back in the match, and New game takes both back to the setup
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,LAPTOP,PHONE,steppedInit,DRIVER} from './harness.mjs';
await startRelay({SEAT_HOLD_MS:'60000'});
const br=await browser();
const H=await br.tab(relayURL,LAPTOP,steppedInit(1)), G=await br.tab(relayURL,PHONE,steppedInit(2));
await H.ev(DRIVER); await G.ev(DRIVER);
check(await H.until('lobby.peerLinked'),'linked');
const going=async()=>{ for(let i=0;i<60;i++){ await H.ev('__drive(1/60,10)'); await G.ev('__drive(1/60,10)'); if(await H.ev("phase==='aim'||phase==='banner'")&&await G.ev("phase==='aim'||phase==='banner'")) return true; } return false; };
await H.ev("$('#start').click(); true");
check(await G.until('playing()')&&await going(),'a match under way on both');
const seed1=await H.ev('matchSeed');
await H.ev('setPaused(true); true');
check(await G.until("paused&&!$('#pauseMenu').classList.contains('hidden')"),'the host pauses: the guest is paused too');
check(await G.ev("$('#pauseRestart').hidden")&&!await H.ev("$('#pauseRestart').hidden"),'only the host has Restart');
await G.ev("$('#resume').click(); true");
check(await H.until('!paused')&&await G.ev('!paused'),'the guest resumes: both carry on');
await H.ev("setPaused(true); $('#pauseRestart').click(); true");
check(await H.until(`matchSeed!==${seed1}`)&&await G.until(`matchSeed===${await H.ev('matchSeed')}&&!paused`),'the host restarts: a new match on both');
check(await going(),'under way');
await H.ev('showResults(); true'); await G.ev('showResults(); true');
check(await G.ev("$('#rematch').hidden")&&!await H.ev("$('#rematch').hidden"),'on the results only the host has Rematch');
const seed2=await H.ev('matchSeed'); await H.ev("$('#rematch').click(); true");
check(await G.until(`playing()&&matchSeed!==${seed2}`)&&await H.ev(`matchSeed!==${seed2}`),'Rematch: a new match on both');
check(await going(),'under way');
await G.ev('location.reload(); true'); await sleep(150);
check(await H.until("paused&&!$('#pauseNote').hidden&&$('#resume').disabled"),'the guest drops out: the host waits, paused, Resume off');
console.log('      the host reads:',await H.ev("$('#pauseNote').textContent"));
await G.go(relayURL); await G.ev(DRIVER);
let back=false; for(let i=0;i<600&&!back;i++){ await H.ev('__drive(1/60,5)'); await G.ev('__drive(1/60,5)'); back=await H.ev("!paused&&$('#pauseNote').hidden")&&await G.ev("playing()&&!paused&&phase!=='loading'"); if(i%10===9) await sleep(30); }
check(back,'back: the guest is in the match again, and both carry on');
await H.ev("setPaused(true); $('#pauseQuit').click(); true");
check(await H.until('onMenu()&&lobby.linked'),'New game from the pause menu: the host is back on the setup');
check(await G.until('onMenu()&&lobby.linked'),'and the guest with it, still linked');
noErrors(br); finish();
