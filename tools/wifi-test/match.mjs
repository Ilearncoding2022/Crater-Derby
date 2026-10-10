// Whole linked matches between two tabs over the relay. The host plays team 1 (a scripted player and an AI slot) and, in the
// deathmatches, a computer team; the guest plays team 2 (a scripted player and an AI slot), the Bulldozer in the second match. Each
// tab steps its own frames at its own rate, the messages flowing between. At each turn change the guest's own state, from when its
// turn settled (before it takes the host's snapshot), is set against the host's when it made the snapshot: nothing should have
// drifted (the guest may still be busy, a moment behind, when the host moves on: those aren't compared). Both must end the same
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,LAPTOP,PHONE,steppedInit,DRIVER,QUICK} from './harness.mjs';
await startRelay();
const br=await browser();
const H=await br.tab(relayURL,LAPTOP,steppedInit(111)), G=await br.tab(relayURL,PHONE,steppedInit(222));
check(await H.until("lobby.peerLinked")&&await G.until("lobby.linked"),'linked');
const watch=`(()=>{ window.__dbg=${!!process.env.DEBUG_DRIFT};
  const r=v=>Math.round(v*100)/100;
  window.__sum=()=>JSON.stringify({p:players.map(q=>[r(q.x),q.sunk?'sunk':r(q.y),r(q.hp),q.dead?1:0,q.sunk?1:0,r(q.moves),q.ults,q.turns,q.facing]), g:colsSum(), w:wind, t:turnNo, cur, ...(window.__dbg?{chunks:(()=>{ const o=[]; for(let x0=0;x0<WORLD_W;x0+=64){ let h=0; for(let x=x0;x<Math.min(WORLD_W,x0+64);x++) for(const v of cols[x]) h=(h*31+(Number.isFinite(v)?Math.round(v*64):7))|0; o.push(h); } return o; })(), busy:[endT.toFixed(1),debrisAirborne()?'soil in the air':'',players.some(q=>q.fall||q.shove)?'something falling':''].join(' ')}:{}),
    st:storms.filter(c=>!c.dying).map(c=>[c.kind,r(c.x),c.left]), cr:crates.filter(c=>!c.gone&&!(c.vy>0)).map(c=>[c.kind,r(c.x1)]), sk:stinks.filter(c=>!c.dying).length,
    lv:lavas.filter(c=>!c.dying&&!(c.flow>0)).map(c=>[r(c.x),r(c.y)]), mn:mines.length}); // (the host moving on with soil still in the air isn't compared: where it lands is the next snapshot's; a wreck still sinking, a crate dropping where its ground was blown away and lava still running are the turn change's timing: the snapshot's to settle)
  const key=()=>[turnNo,cur,koth.scored,doubleOn,sdZapped].join(':');
  window.__acts=[]; window.__own={}; window.__needs=0; window.__bytes=[];
  if(window.__dbg){ const dm=damage; damage=function(q,n){ __info.push('hurt '+q.id+' by '+n+' in '+phase+' at turn '+turnNo+(paused?' (paused)':'')); return dm.apply(this,arguments); }; }
  // the picture too: zoomed out on the whole map, two frames (the second draws a still vehicle from its cached sprite), any error kept
  window.__drawErrs=[]; window.__draws=0; window.__draw=()=>{ try{ setZoom(zoomMin(),true); render(); render(); __draws++; }catch(e){ __drawErrs.push(String(e)); } return true; };
  window.__info=[]; window.__fires={}; const fr=fire; fire=function(p,pw){ if(!(turnNo in __fires)) __fires[turnNo]=__sum(); __info.push(VEH[p.type].name+' fires '+armOf(p).name+(p.remote?' (mirrored)':'')+' at turn '+turnNo); return fr.apply(this,arguments); };
  if(net.role==='host'){ const sa=syncAct; syncAct=function(){ __acts.push(debrisAirborne()?'busy':__sum()); __info.push('-- turn change '+(__acts.length-1)+' (turn '+turnNo+', sudden death '+doubleOn+'/'+sdZapped+')'); return sa.apply(this,arguments); };
    const ns=netSend; netSend=function(t,o){ if(t==='act') __bytes.push(JSON.stringify(o).length); return ns.apply(this,arguments); }; netOn('need',()=>__needs++); }
  else { const aa=applyAct; applyAct=function(m){ const S=m.snap; __acts.push(__own[[S.turnNo,S.cur,S.koth.scored,S.doubleOn,S.sdZapped].join(':')]||'late'); return aa.apply(this,arguments); };
    window.__afterStep=()=>{ if(phase==='settle'&&endT<=0&&!players.some(q=>q.fall||q.shove)&&!debrisAirborne()&&!__own[key()]) __own[key()]=__sum(); }; }
})(); true`;
for(const T of [H,G]){ await T.ev(DRIVER); await T.ev(watch); }
const V=Object.keys(await H.ev('VEH')).filter(v=>v!=='dozer');
const GAMES=QUICK?1:3;
const DRAW_EVERY=5; // rounds between drawing a frame on each device
for(let g=0;g<GAMES;g++){
  const pick=i=>V[(g*6+i*7)%V.length], kh=g===2;
  await H.ev(`$('#gameSeg button[data-game=${kh?'koth':'dm'}]').click(); if(!${kh}) $$('#teamsSeg button')[1].click(); $$('#sizeSeg button')[1].click();
    setup.slots[0][0].veh='${pick(0)}'; setup.slots[0][1].veh='${pick(1)}'; setup.slots[0][1].cpu=true; setup.slots[2][0].veh='${pick(2)}'; setup.slots[2][1].veh='${pick(3)}'; showPicks(); true`);
  await G.until(`setup.teams===${kh?2:3}&&setup.teamSize===2&&setup.mode==='${kh?'koth':'dm'}'`);
  await G.ev(`setup.slots[1][0].veh='${g===1?'dozer':pick(4)}'; setup.slots[1][1].veh='${pick(5)}'; setup.slots[1][1].cpu=true; showPicks(); true`);
  await H.until(`setup.slots[1][1].cpu&&setup.slots[1][0].veh`); await sleep(200);
  await H.ev("$('#start').click(); true");
  check(await G.until("playing()&&players.length==="+(kh?4:6)),`match ${g+1}: started on both`);
  await H.ev('__acts=[]; __own={}; __info=[]; __fires={}; true'); await G.ev('__acts=[]; __own={}; __info=[]; __fires={}; true');
  let hp='', gp='', rounds=0;
  for(;rounds<5000&&!(hp==='over'&&gp==='over');rounds++){ hp=await H.ev('__drive(1/60,30)'); gp=await G.ev('__drive(1/144,72)');
    if(rounds%DRAW_EVERY===0){ await H.ev('__draw()'); await G.ev('__draw()'); } }
  const roster=await H.ev("players.map(q=>VEH[q.type].name+(q.isAI?' (AI)':'')).join(', ')");
  check(hp==='over'&&gp==='over',`  ${roster}: played to the end on both`);
  const ha=await H.ev('__acts'), ga=await G.ev('__acts');
  let same=0, late=0; const diff=[];
  const strip=v=>v.replace(/,"chunks":\[[^\]]*\],"busy":"[^"]*"/,''); // (the debugging extras: DEBUG_DRIFT)
  for(let i=0;i<Math.min(ha.length,ga.length);i++){ if(ga[i]==='late'||ha[i]==='busy') late++; else if(strip(ha[i])===strip(ga[i])) same++; else diff.push(i); }
  check(ha.length===ga.length&&ha.length>5,`  ${ha.length} turn changes made by the host, ${ga.length} taken on by the guest`);
  check(diff.length===0,`  nothing drifted: the guest's own state matched the host's at all ${same} compared (${late} with the guest still a moment behind)`+(diff.length?' -- differed at '+diff.slice(0,8).join(','):''));
  if(diff.length){ const info=await H.ev('__info'), k=info.findIndex(l=>l.startsWith('-- turn change '+diff[0]+' ')); console.log('      what came before it: '+info.slice(Math.max(0,k-6),k+1).join(' | ')); }
  // mid-turn: the match as it stood at each shot, on the device that fired it and on the one that mirrored it (core.js: while a
  // vehicle aims, the mirror steps the fixed clock as far as its owner had when it did each thing)
  const hf=await H.ev('__fires'), gf=await G.ev('__fires'), both=Object.keys(hf).filter(k=>k in gf), fd=both.filter(k=>strip(hf[k])!==strip(gf[k]));
  check(both.length>5&&fd.length===0,`  the same on both at every shot (${both.length} compared)`+(fd.length?' -- differed at turns '+fd.slice(0,8).join(','):''));
  if(fd.length){ const x=JSON.parse(hf[fd[0]]), y=JSON.parse(gf[fd[0]]); for(const k in x) if(k!=='chunks'&&k!=='busy'&&JSON.stringify(x[k])!==JSON.stringify(y[k])) console.log('      at the shot, turn '+fd[0]+': '+k+' '+JSON.stringify(x[k])+'\n       vs '+JSON.stringify(y[k]));
    if(process.env.DEBUG_DRIFT){ const t=+fd[0], near=l=>{ const m=l.match(/turn (\d+)/); return m&&Math.abs(+m[1]-t)<=2; };
      console.log('      host: '+(await H.ev('__info')).filter(near).join(' | ')+'\n      guest: '+(await G.ev('__info')).filter(near).join(' | ')); } }
  // drawn now and then on both, the host's sprites made before its snapshots: the guest must draw every vehicle as well as the host
  for(const [T,who] of [[H,'host'],[G,'guest']]){ const [n,errs]=await T.ev('[__draws,__drawErrs.splice(0)]');
    check(n>5&&errs.length===0,`  the ${who} drew the match without an error (${n} times)`+(errs.length?' -- '+errs.length+' failed: '+errs[0]:'')); }
  const needs=await H.ev('__needs'); check(needs===0,'  the ground never had to be sent again in full'+(needs?' (it was, '+needs+' times)':''));
  if(diff.length){ const x=JSON.parse(ha[diff[0]]), y=JSON.parse(ga[diff[0]]); if(x.chunks){ console.log('      host when it moved on: '+x.busy+'; map chunks (64 wide) that differ: '+x.chunks.map((v,i)=>v!==y.chunks[i]?i:-1).filter(i=>i>=0).join(',')); delete x.chunks; delete y.chunks; delete x.busy; delete y.busy; } for(const k in x) if(JSON.stringify(x[k])!==JSON.stringify(y[k])) console.log('     ',k,JSON.stringify(x[k]).slice(0,240),'\n       vs',JSON.stringify(y[k]).slice(0,240)); }
  const fin=`JSON.stringify({p:players.map(q=>[Math.round(q.hp),q.dead?1:0]),w:$('#winner').textContent})`;
  const fh=JSON.parse(await H.ev(fin)), fg=JSON.parse(await G.ev(fin));
  check(JSON.stringify(fh.p)===JSON.stringify(fg.p),`  the same ending on both; the host reads "${fh.w}", the guest "${fg.w}"`);
  const by=await H.ev('__bytes'); console.log(`      snapshots ${Math.min(...by)} to ${Math.max(...by)} bytes`);
  await H.ev('__bytes=[]; __needs=0; true');
  await sleep(300); await H.ev("unpause(); if(!resultShown()) showResults(); $('#menuBtn').click(); true");
  check(await G.until("onMenu()&&lobby.linked")&&await H.until("onMenu()&&lobby.linked"),'  New game: both back on the setup, still linked');
}
noErrors(br); finish();
