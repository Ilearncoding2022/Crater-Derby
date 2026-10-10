// Host only: a server that runs the match and shows it, and two players' devices that play each other through it. The relay's
// seats with a server (raw sockets), then three tabs: a laptop as the server, two phones. Their shared setup (either player sets the
// rules, each picks its own team, the server only shows it), Ready on both starting the match, whole matches played on all three
// and compared at every turn change, a player's page reloaded mid-match, Rematch asked by both, a player leaving mid-match, and the
// server stopping. Screenshots go to the system's temp folder
import {PORT,startRelay,browser,check,sleep,finish,noErrors,relayURL,relayBase,LAPTOP,PHONE,PORTRAIT,steppedInit,DRIVER,QUICK} from './harness.mjs';
import os from 'node:os'; import path from 'node:path';
await startRelay({SEAT_HOLD_MS:'60000'});
const OUT=os.tmpdir();

/* ---------- the relay's seats with a server ---------- */
function page(id,o={}){
  const ws=new WebSocket('ws://127.0.0.1:'+PORT+'/ws'), q=[], waiters=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); const w=waiters.findIndex(w=>w.t===m.t); if(w>=0) waiters.splice(w,1)[0].res(m); else q.push(m); };
  const P={ws, closed:null, q,
    next:(t,ms=2000)=>new Promise((res,rej)=>{ const i=q.findIndex(m=>m.t===t); if(i>=0) return res(q.splice(i,1)[0]);
      const w={t,res}; waiters.push(w); setTimeout(()=>{ const k=waiters.indexOf(w); if(k>=0){ waiters.splice(k,1); rej(new Error('timed out waiting for '+t)); } },ms); }),
    send:o=>ws.send(JSON.stringify(o))};
  ws.onclose=e=>{ P.closed=e.code; };
  ws.onopen=()=>P.send({t:'hello',id,v:1,...o});
  return P;
}
const A=page('1'.repeat(32)); let m=await A.next('seat'); check(m.role==='host'&&!m.serve,'a page alone hosts, as ever');
const Sx=page('2'.repeat(32),{serve:true}); m=await Sx.next('full'); check(m.why==='hosted','a server is turned away while another device hosts');
A.send({t:'leave'}); await sleep(100);
const S=page('3'.repeat(32),{serve:true}); m=await S.next('seat'); check(m.role==='host'&&m.serve===true&&m.peer===false,'a server takes the host\'s seat');
const P1=page('4'.repeat(32)); m=await P1.next('seat'); check(m.role==='guest'&&m.serve&&m.peers.join()==='host','the first player is the guest, told there\'s a server');
m=await S.next('peer'); check(m.role==='guest'&&m.on,'the server hears it');
const P2=page('5'.repeat(32)); m=await P2.next('seat'); check(m.role==='guest2'&&m.peers.sort().join()==='guest,host','the second player is guest2, and sees both');
m=await P1.next('peer'); check(m.role==='guest2'&&m.on,'the first player hears it');
m=await S.next('peer'); check(m.role==='guest2'&&m.on,'and the server');
const P3=page('6'.repeat(32)); m=await P3.next('full'); check(m.why==='full','a third player is turned away');
P1.send({t:'hi',n:1}); const [a,b]=await Promise.all([S.next('hi'),P2.next('hi')]); check(a.n===1&&b.n===1&&a.from==='guest'&&b.from==='guest','a player\'s message reaches the server and the other player, saying whose');
S.send({t:'hi',n:2,from:'guest'}); const [c,d]=await Promise.all([P1.next('hi'),P2.next('hi')]); check(c.from==='host'&&d.from==='host','the server\'s reaches both, and nobody can say it\'s someone else');
P2.send({t:'seat',role:'host'}); await sleep(150); check(!S.q.some(x=>x.t==='seat')&&!P1.q.some(x=>x.t==='seat'),'a page can\'t pass on the relay\'s own messages');
P1.ws.close(); m=await S.next('peer'); check(m.role==='guest'&&!m.on,'a player gone: the server hears which');
await P2.next('peer');
const P1b=page('4'.repeat(32)); m=await P1b.next('seat'); check(m.role==='guest','it gets its own seat back');
await S.next('peer'); await P2.next('peer');
const H2=page('7'.repeat(32)); m=await H2.next('full'); check(!!m,'a stranger never gets the server\'s seat');
S.send({t:'leave'}); await sleep(200);
check(P1b.closed===4001&&P2.closed===4001,'the server leaving lets both players go');
const N=page('8'.repeat(32)); m=await N.next('seat'); check(m.role==='host'&&!m.serve,'the next page hosts as ever');
const N2=page('9'.repeat(32)); m=await N2.next('seat'); check(m.role==='guest','and the next is its guest');
const N3=page('a'.repeat(32)); m=await N3.next('full'); check(!!m,'and there\'s no third seat without a server');
N.send({t:'leave'}); N2.send({t:'leave'}); await sleep(150);
for(const P of [A,Sx,S,P1,P2,P3,P1b,H2,N,N2,N3]) try{ P.ws.close(); }catch(e){}

/* ---------- three tabs ---------- */
const br=await browser();
const T=await br.tab(relayBase+'?serve',LAPTOP,steppedInit(111));
check(await T.until("net.state==='open'&&net.role==='host'&&net.serve&&lobby.linked"),'the laptop opened with ?serve is the server, linked on its setup at once');
check(await T.until("$('#netTitle').textContent==='Waiting for the players'&&!$('#netQR').hidden"),'it waits for the players, with the QR code');
check(await T.ev("location.search===''"),'and its address loses the ?serve');
check(await T.ev("$('#start').disabled&&$('#gameSeg').inert"),'its Start is off and the rules greyed: the players set the game');
const G1=await br.tab(relayURL,PHONE,steppedInit(222));
check(await G1.until("lobby.linked&&net.role==='guest'&&myTeam()===0"),'the first phone links as Player 1, team 1');
check(await T.until("$('#netTitle').textContent.startsWith('Player 1 is linked')"),'the server says so, and waits for Player 2');
const G2=await br.tab(relayURL,PORTRAIT,steppedInit(333));
check(await G2.until("lobby.linked&&net.role==='guest2'&&myTeam()===1"),'the second links as Player 2, team 2');
check(await T.until("$('#netTitle').textContent==='Both players linked'&&$('#netQR').hidden"),'the server: both linked, the code gone');
check(await G1.until("$('#netTitle').textContent==='Linked: you\\'re Player 1'")&&await G2.until("$('#netTitle').textContent==='Linked: you\\'re Player 2'"),'each phone says which player it is');
check(await G1.ev("!$('#gameSeg').inert&&$('#team0').classList.contains('mine')&&$('#team1').classList.contains('theirs')")&&await G2.ev("!$('#gameSeg').inert&&$('#team1').classList.contains('mine')&&$('#team0').classList.contains('theirs')"),'both phones may set the rules, each its own team');
check(await T.ev("$('#team0').classList.contains('theirs')&&$('#team1').classList.contains('theirs')&&$('#team0 .drv').textContent==='Player 1'"),'the server owns no team; its frames name the players');

await G1.ev("$$('#teamsSeg button')[1].click(); true");
check(await T.until("setup.teams===3")&&await G2.until("setup.teams===3&&setup.cpu[2]"),'Player 1 makes it three teams: the server and Player 2 follow');
await G2.ev("$('#mapOpts .seg[data-key=biome] button[data-v=snow]').click(); true");
check(await T.until("setup.map.biome==='snow'")&&await G1.until("setup.map.biome==='snow'")&&await G1.ev("setup.teams===3"),'Player 2 picks Snow: both follow, the three teams kept');
await G2.ev("setup.slots[2][0].veh='skunk'; showPicks(); true");
check(await G1.until("setup.slots[2][0].veh==='skunk'")&&await T.until("setup.slots[2][0].veh==='skunk'"),'Player 2 picks the computer\'s vehicle: it\'s part of the rules');
await G1.ev("setup.slots[0][0].veh='tank'; setup.names.player[0]='Rex'; showPicks(); true");
await G2.ev("setup.slots[1][0].veh='frog'; setup.names.player[1]='Kim'; showPicks(); true");
check(await T.until("setup.slots[0][0].veh==='tank'&&setup.slots[1][0].veh==='frog'&&teamName(0)==='Rex'&&teamName(1)==='Kim'"),'each player\'s team and name reach the server');
check(await G1.until("setup.slots[1][0].veh==='frog'&&teamName(1)==='Kim'")&&await G2.until("setup.slots[0][0].veh==='tank'&&teamName(0)==='Rex'"),'and the other player');
await G2.ev("renameTeam(0); $('#team0 .rndAll').click(); true"); await sleep(300);
check(await G2.ev("setup.slots[0][0].veh==='tank'&&!$('#team0 input.tname')"),'a player can\'t touch the other\'s team');
await T.ev("$$('#teamsSeg button')[2].click(); true"); await sleep(300);
check(await T.ev("setup.teams===3")&&await G1.ev("setup.teams===3"),'nor the server the rules');

// Ready: both, under the same rules; a change to them takes both back
check(await G1.ev("$('#start').textContent==='Ready'&&!$('#start').disabled"),'a player\'s Start reads Ready');
await G1.ev("$('#start').click(); true");
check(await T.until("lobby.readyOf[0]&&!lobby.readyOf[1]")&&await G2.until("$('#start').textContent==='Ready (Player 1 is)'"),'Player 1 ready: the server has it, and Player 2 sees it');
check(await G1.ev("$('#start').textContent.startsWith('Ready ✓')"),'Player 1\'s button says it waits');
await G2.ev("$$('#sizeSeg button')[1].click(); true");
check(await G1.until("setup.teamSize===2&&!lobby.ready")&&await T.until("!lobby.readyOf[0]"),'Player 2 changes the rules: Player 1 isn\'t ready any more');
await G1.ev("$$('#sizeSeg button')[0].click(); true"); await T.until("setup.teamSize===1"); await sleep(200);
await T.shot(path.join(OUT,'crater-derby-server-lobby.png')); await G1.shot(path.join(OUT,'crater-derby-player1-lobby.png'));
await G1.ev("$('#start').click(); true"); await G2.ev("$('#start').click(); true");
check(await T.until("playing()&&players.length===3")&&await G1.until("playing()&&players.length===3")&&await G2.until("playing()&&players.length===3"),'both ready: the match starts on all three');
const sig="JSON.stringify({p:players.map(q=>[q.team,q.type,Math.round(q.x*1000)]), g:colsSum(), H:worldH, tt:turnTeam, seed:matchSeed})";
const s0=await T.ev(sig); check(s0===await G1.ev(sig)&&s0===await G2.ev(sig),'the same match on all three, made at the server\'s height');
check(await T.ev("players.filter(q=>q.team<2).every(q=>q.remote&&!q.isAI)&&players.filter(q=>q.team===2).every(q=>q.isAI&&!q.remote)"),'the server mirrors both players and runs the computer\'s team');
check(await G1.ev("players.filter(q=>q.team!==0).every(q=>q.remote)&&!players.find(q=>q.team===0).remote")&&await G2.ev("players.filter(q=>q.team!==1).every(q=>q.remote)"),'each phone plays its own team, mirrors the rest');

/* ---------- whole matches ---------- */
const watch=`(()=>{ const r=v=>Math.round(v*100)/100;
  window.__sum=()=>JSON.stringify({p:players.map(q=>[r(q.x),q.sunk?'sunk':r(q.y),r(q.hp),q.dead?1:0,q.sunk?1:0,r(q.moves),q.ults,q.turns,q.facing]), g:colsSum(), w:wind, t:turnNo, cur,
    st:storms.filter(c=>!c.dying).map(c=>[c.kind,r(c.x),c.left]), cr:crates.filter(c=>!c.gone&&!(c.vy>0)).map(c=>[c.kind,r(c.x1)]), sk:stinks.filter(c=>!c.dying).length,
    lv:lavas.filter(c=>!c.dying&&!(c.flow>0)).map(c=>[r(c.x),r(c.y)]), mn:mines.length});
  const key=()=>[turnNo,cur,koth.scored,doubleOn,sdZapped].join(':');
  window.__acts=[]; window.__own={}; window.__needs=0; window.__fires={};
  window.__drawErrs=[]; window.__draws=0; window.__draw=()=>{ try{ setZoom(zoomMin(),true); render(); render(); __draws++; }catch(e){ __drawErrs.push(String(e)); } return true; };
  const fr=fire; fire=function(p,pw){ if(!(turnNo in __fires)) __fires[turnNo]=__sum(); return fr.apply(this,arguments); };
  if(net.role==='host'){ const sa=syncAct; syncAct=function(){ __acts.push(debrisAirborne()?'busy':__sum()); return sa.apply(this,arguments); }; netOn('need',()=>__needs++); }
  else { const aa=applyAct; applyAct=function(m){ const S=m.snap; __acts.push(__own[[S.turnNo,S.cur,S.koth.scored,S.doubleOn,S.sdZapped].join(':')]||'late'); return aa.apply(this,arguments); };
    window.__afterStep=()=>{ if(phase==='settle'&&endT<=0&&!players.some(q=>q.fall||q.shove)&&!debrisAirborne()&&!__own[key()]) __own[key()]=__sum(); }; }
})(); true`;
const ALL=[[T,'server'],[G1,'Player 1'],[G2,'Player 2']];
for(const [X] of ALL){ await X.ev(DRIVER); await X.ev(watch); }
const step=async()=>{ await T.ev('__drive(1/60,30)'); await G1.ev('__drive(1/144,72)'); await G2.ev('__drive(1/90,45)'); };
const phases=async()=>[await T.ev('phase'),await G1.ev('phase'),await G2.ev('phase')];
const reset='__acts=[]; __own={}; __fires={}; __needs=0; true';
// plays the match on to the end on all three, then sets each player's turn changes and shots against the server's
async function playAndCompare(label){
  let rounds=0, ph=[];
  for(;rounds<5000;rounds++){ await step(); if(rounds%5===0) for(const [X] of ALL) await X.ev('__draw()'); if(rounds%20===19) await sleep(10);
    ph=await phases(); if(ph.every(p=>p==='over')) break; }
  check(ph.every(p=>p==='over'),`${label}: played to the end on all three (${ph.join(', ')})`);
  const ta=await T.ev('__acts'), tf=await T.ev('__fires');
  for(const [X,who] of ALL.slice(1)){
    const ga=await X.ev('__acts'), gf=await X.ev('__fires'); let same=0, late=0; const diff=[];
    for(let i=0;i<Math.min(ta.length,ga.length);i++){ if(ga[i]==='late'||ta[i]==='busy') late++; else if(ta[i]===ga[i]) same++; else diff.push(i); }
    check(ta.length===ga.length&&ta.length>3&&diff.length===0,`  ${who}: ${ga.length} of the server's ${ta.length} turn changes taken on, nothing drifted (${same} compared, ${late} a moment behind)`+(diff.length?' -- differed at '+diff.slice(0,8).join(','):''));
    const both=Object.keys(tf).filter(k=>k in gf), fd=both.filter(k=>tf[k]!==gf[k]);
    check(both.length>3&&fd.length===0,`  ${who}: the same as the server at every shot (${both.length} compared)`+(fd.length?' -- differed at turns '+fd.slice(0,8).join(','):''));
  }
  for(const [X,who] of ALL){ const [n,errs]=await X.ev('[__draws,__drawErrs.splice(0)]'); check(n>3&&errs.length===0,`  the ${who} drew the match without an error (${n} times)`+(errs.length?' -- '+errs[0]:'')); }
  check(await T.ev('__needs')===0,'  the ground never had to be sent again in full');
  const fin=`JSON.stringify(players.map(q=>[Math.round(q.hp),q.dead?1:0]))`, f=await T.ev(fin);
  check(f===await G1.ev(fin)&&f===await G2.ev(fin),`  the same ending on all three: the server reads "${await T.ev("$('#winner').textContent")}", Player 1 "${await G1.ev("$('#winner').textContent")}"`);
}
await playAndCompare('match 1, three teams');

// Rematch: both players ask (the server has none of its own)
for(const [X] of ALL) await X.ev("if(!resultShown()) showResults(); true");
check(await T.ev("$('#rematch').hidden")&&!await G1.ev("$('#rematch').hidden"),'the results: no Rematch on the server, one on each phone');
await G1.ev("$('#rematch').click(); true");
check(await G1.until("$('#rematch').disabled&&$('#rematch').textContent.startsWith('Waiting for Player 2')")&&await G2.until("$('#rematch').textContent==='Rematch (Player 1 wants one)'"),'Player 1 asks: it waits, and Player 2 sees it');
await sleep(300); check(await T.ev("resultShown()"),'one ask isn\'t enough');
for(const [X] of ALL) await X.ev(reset);
await G2.ev("$('#rematch').click(); true");
check(await T.until("playing()&&phase!=='over'")&&await G1.until("playing()&&phase!=='over'")&&await G2.until("playing()&&phase!=='over'"),'both asked: the rematch starts on all three');
check(await G1.ev("$('#rematch').textContent==='Rematch'&&!$('#rematch').disabled"),'and the button is back as it was');

// a player's page reloaded mid-match: everyone waits, it's made again, all carry on, and still end the same
let ok=false; for(let i=0;i<400&&!ok;i++){ await step(); ok=await T.ev("phase==='aim'"); }
await G2.ev('location.reload(); true'); await sleep(100);
let waited=false; for(let i=0;i<200&&!waited;i++){ await T.ev('__drive(1/60,30)'); await G1.ev('__drive(1/144,72)'); waited=await T.ev('paused&&sync.away')&&await G1.ev('paused'); if(!waited) await sleep(20); }
check(waited,'Player 2\'s page reloads: the server and Player 1 wait, paused');
console.log('      Player 1 reads:',await G1.ev("$('#pauseNote').textContent"));
await G2.until('typeof newMatch==="function"'); await G2.ev(DRIVER); await G2.ev(watch);
const going=async()=>await T.ev('!paused&&!sync.waitReady')&&await G1.ev("!paused&&!sync.away")&&await G2.ev("playing()&&!paused&&!sync.away&&phase!=='loading'");
ok=false; const t0=Date.now(); for(let i=0;!ok&&(i<400||Date.now()-t0<15000);i++){ await step(); ok=await going(); if(i%20===19) await sleep(20); }
check(ok,'it makes the match again, and all three carry on');
const now="JSON.stringify({p:players.map(q=>[Math.round(q.x*10),Math.round(q.hp)]),g:colsSum(),t:turnNo,cur})", n0=await T.ev(now);
check(n0===await G1.ev(now)&&n0===await G2.ev(now),'the same match on all three');
for(const [X] of ALL) await X.ev(reset);
await playAndCompare('match 2, after the dropout');

// a player leaves mid-match: everyone back on the setup, the rest still linked
for(const [X] of ALL) await X.ev("if(!resultShown()) showResults(); true");
await G1.ev("$('#rematch').click(); true"); await G2.ev("$('#rematch').click(); true");
await T.until("playing()&&phase!=='over'"); await G1.until("playing()&&phase!=='over'"); for(let i=0;i<10;i++) await step();
await G2.ev("playAlone(); unpause(); newGame(); true"); // (as after a reload mid-match, Play on this device only before it's back in)
check(await T.until("onMenu()&&lobby.linked")&&await G1.until("onMenu()&&lobby.linked"),'Player 2 leaves mid-match: the server and Player 1 are back on the setup, still linked');
check(await G1.ev("$('#netSub').textContent.includes('Player 2 left the match')"),'Player 1 is told why');
check(await T.until("$('#netTitle').textContent.startsWith('Player 1 is linked')&&!$('#netQR').hidden"),'the server waits for a Player 2 again, with the code');
await G2.ev("$('#wifiBtn').click(); $('#wifiServer').click(); true");
check(await G2.until("lobby.linked&&net.role==='guest2'")&&await T.until("$('#netTitle').textContent==='Both players linked'"),'it links again');

// the server stops: both players are let go
await T.ev("$('#netOff').click(); true");
check(await G1.until("!lobby.linked&&net.state==='idle'&&net.why==='kicked'")&&await G2.until("!lobby.linked&&net.state==='idle'"),'Stop hosting: both players let go, and told');
check(await T.until("!lobby.linked&&net.state==='idle'&&!$('#gameSeg').inert"),'the laptop has its own setup back');
check(await T.ev("(()=>{ try{ return sessionStorage.getItem('craterDerby.netStay'); }catch(e){ return 'x'; } })()")===null,'and won\'t link as a server on a reload');
// Host only from the Play over wifi box
await T.ev("$('#wifiBtn').click(); true");
check(await T.until("!$('#wifiServe').hidden"),'Play over wifi offers Host only on a page the relay served');
await T.ev("$('#wifiServe').click(); true");
check(await T.until("net.state==='open'&&net.serve&&lobby.linked"),'Host only: it serves again');
await T.go(relayBase); check(await T.until("net.serve&&lobby.linked&&net.role==='host'"),'and a reload keeps it serving');
noErrors(br); finish();
