// Wifi play's match (lobby.js links the two devices, net.js carries the messages). Both devices run the whole match from one seed on
// one fixed clock (core.js: lockOn), and each vehicle is played on the device that owns it: the host's team and the computer's teams on
// the host, the guest's team (its AI slots too) on the guest. The other device mirrors it (q.remote). With a server (Host only), the
// server plays only the computer's teams and mirrors both players', and each player's device mirrors all but its own team: what an
// owner sends reaches every other device, and the server alone decides turn changes, as a host does.
// While a vehicle has its turn, its owner sends what it does as it does it (a message a frame at most), in order ('cmd'): each drive step that did anything, with
// the exact frame's worth it drove (so the mirror drives the very same path through the same lava, storms, crates and heaps of soil),
// a lightning column entered or left, a Snowmobile's glide, the aim, weapon and charge as they change (for the picture), the shot
// (fired from exactly where the owner's vehicle stood, as it aimed: any drift is mended there), or the turn lost (time's up, nobody to
// shoot at). Each carries the fixed clock's step it happened at (at: simN in core.js), and every message how far the owner's clock
// has got (and that alone every CMD_MS while nothing else happens): the mirror plays them back at those very steps, its clock stepped
// only as far as the owner's had (mirrorStep), so the lava, mines, glides and falls the owner drove among stand the same on the
// mirror. What comes in is taken in as it arrives (syncPump), not at the next frame; the mirror's dial eases toward the owner's aim
// (MIRROR_AIM) rather than jumping to each report of it, and the shot itself carries the exact aim.
// Turn changes are the host's alone ('act'): once the host's turn has settled it sends a snapshot of the match (every vehicle, the
// weather, clouds, lava, mines, ice, crates, diamonds, the clock and the turn order, and the ground's columns changed since the last
// one), and the guest takes it on and runs the very same turn change (settleEnd in match.js). A checksum of the whole ground comes with
// it: should the guest's still differ, the host sends all of it with the next one. Messages wait in order (sync.inbox) until the
// device has caught up: loaded, and on the same turn.
'use strict';

const CMD_MS=50, MIRROR_STEPS=30, RESUME_TURN_S=8, MIRROR_AIM=16; // how often the owner's clock mark goes with nothing else to send; the most clock steps a mirror catches up a frame; least time left on a turn picked back up after a dropout; how fast (a second) the mirror's dial eases toward the owner's aim
const sync={out:[], sent:0, sentN:-1, tickTo:0, last:'', inQ:[], inbox:[], colsHit:null, fullNext:false, start:null, away:false, resync:false, held:false, waitReady:false, resume:null};
const devOf=teamDev; // (the seat that plays a team: lobby.js)
const linkedMatch=()=>lockOn&&lobby.linked;
net.busy=()=>linkedMatch()&&playing()&&phase!=='over'&&!paused; // (a match on: the connection's keepalive runs fast, net.js)
// a new match (newMatch): who plays which vehicle here, and nothing left over from the last one
// (R: its roster, kept with its seed and map height, to make it again on a device that comes back: syncResyncNow)
function syncStart(R){
  for(const q of players) q.remote=linkedMatch()&&devOf(q.team)!==net.role;
  Object.assign(sync,{out:[], sent:0, sentN:-1, tickTo:0, last:'', inQ:[], inbox:[], colsHit:linkedMatch()&&net.role==='host'?new Set():null, fullNext:false,
    start:{roster:R, seed:matchSeed, viewH:terra.H0}, away:false, resync:false, held:false, waitReady:false, resume:null});
}

/* ---------- the owner's side ---------- */
// p driving one step (driveStep in match.js), noted for the mirror when it did anything: moved, turned, ended a glide, or plowed (a
// Bulldozer's plow can cut the ground on a step that then goes nowhere: dozer.js). With where it ended up: the mirror lands there
function netDrive(p,dir,k){ const f0=p.facing, s0=p.shove, w0=plowN, ok=driveStep(p,dir,k);
  if(ok||p.facing!==f0||p.shove!==s0||plowN!==w0) cmdPush({k:'d',d:dir,s:k,x:p.x,y:p.y,m:p.moves,f:p.facing}); return ok; }
// p checked against the lightning columns (stormVehicle in storms.js), noted when it went into one or out: the mirror checks then too
function netStorm(p){ const b=p.inBolt; stormVehicle(p); if(p.inBolt!==b) cmdPush({k:'z'}); }
// a command, at this step of the fixed clock (only this device's own vehicles make them)
function cmdPush(c){ if(linkedMatch()&&!players[cur].remote){ c.at=simN; sync.out.push(c); } }
// the shot, from where it stands as it is now (fire in match.js, before it changes anything)
function cmdFire(p,pw){ cmdPush({k:'f',pw,a:p.angle,w:p.wpn,x:p.x,y:p.y,fa:p.facing,mv:p.moves,u:p.ults}); cmdFlush(true); }
function cmdSkip(why){ cmdPush({k:'x',why}); cmdFlush(true); }
// sends what's waiting, at once (a frame behind at most) with the aim, weapon and charge if they changed since last time; with
// nothing waiting, the clock's mark alone every CMD_MS (or now)
function cmdFlush(now){
  if(!linkedMatch()) return;
  const t=performance.now(), p=players[cur];
  if(p&&!p.remote&&phase==='aim'){ const st=[p.angle.toFixed(2),p.wpn,charging?1:0,Math.round(power)].join(); if(st!==sync.last){ sync.last=st; cmdPush({k:'s',a:p.angle,w:p.wpn,c:charging?1:0,p:power}); } }
  const tick=p&&!p.remote&&(phase==='banner'||phase==='aim')&&simN!==sync.sentN; // (how far this clock has got, for the mirror to step to)
  if(!sync.out.length&&(!tick||!now&&t-sync.sent<CMD_MS)) return;
  netSend('cmd',{n:turnNo,c:sync.out,at:simN}); sync.out=[]; sync.sent=t; sync.sentN=simN;
}

// a new turn (nextTurn): nothing of the last one's left waiting, and the new one's aim goes out from the start
function syncTurn(){ sync.inQ=[]; sync.last=''; sync.tickTo=0; for(const q of players) delete q.aimTo; }

/* ---------- the mirror's side ---------- */
// plays back what the owner did, in order, each at the step of the fixed clock it was done at, stepping the clock (simStep) up to it
// first and then on to as far as the owner's has got, MIRROR_STEPS a frame at most (the rest the next frame). Called every frame
// while the owner's vehicle has its turn (update in match.js), in place of this device's own clock
// The aim reported (s) is where the dial eases to (p.aimTo, MIRROR_AIM a second, over this frame's dt), so a report every frame or
// two reads as the owner's sweep and not as steps; the dial stands exactly where the owner's did before a weapon switch (its aim is
// kept per weapon: switchArm), at the shot (f, which carries the aim) and at the turn's end (x). Reduced motion: no easing
function mirrorStep(p,dt){
  const Q=sync.inQ; let left=MIRROR_STEPS;
  const upTo=n=>{ while(simN<n&&left>0){ simStep(); left--; } return simN>=n; };
  const settle=()=>{ if(p.aimTo!==undefined){ p.angle=p.aimTo; delete p.aimTo; } };
  if(phase==='banner'&&Q.length){ phase='aim'; turnT=TURN_S; } // the owner is aiming already
  while(Q.length){ const c=Q[0];
    if(phase!=='aim') return; // (the shot or the turn's end played: the rest is the host's turn change)
    if(!upTo(c.at)) return;
    Q.shift();
    if(c.k==='d'){ driveStep(p,c.d,c.s); Object.assign(p,{x:c.x,y:c.y,moves:c.m,facing:c.f}); continue; }
    if(c.k==='z'){ stormVehicle(p); continue; }
    if(c.k==='g'){ startGlide(p,c.d); continue; }
    if(c.k==='s'){ if(p.wpn!==c.w&&armOK(p,c.w)){ settle(); switchArm(p,c.w); } p.aimTo=c.a; if(reduceMotion) settle(); charging=!!c.c; power=c.p; updateArms(); continue; }
    if(c.k==='f'){ delete p.aimTo; Object.assign(p,{ults:c.u,wpn:c.w,angle:c.a,x:c.x,y:c.y,facing:c.fa,moves:c.mv}); fire(p,c.pw); continue; }
    if(c.k==='x'){ settle(); charging=false; power=0; setControls(false);
      if(c.why==='pass'){ banner('Turn passed',p.name+' has nobody to shoot at',1100); phase='settle'; endT=0.6; }
      else { banner("Time's up",p.name+' loses the turn',1300); phase='settle'; endT=1.2; } }
  }
  if(phase==='banner'||phase==='aim') upTo(sync.tickTo);
  if(phase==='aim'&&p.aimTo!==undefined){ const d=p.aimTo-p.angle; if(Math.abs(d)<0.02) settle(); else p.angle+=d*Math.min(1,(dt||0)*MIRROR_AIM); }
}

/* ---------- snapshots ---------- */
// a vehicle's own picture and motion, never sent: each device animates it its own way. Its cached sprite (spr: vehicles.js) and
// its tag's animation (tag*) too: sent, the sprite's record came without its canvas, and the guest's drawing threw at it every frame
const LOCAL_KEYS=new Set(['remote','odo0','drv','rc0','kt0','antV','ant','muzT','recoil','kick','kickT','hitAt','odo','dustAcc','smokeAcc','deathT','deathSpin',
  'swing','tuckA','morphT','flap','bare','curlA','spinA','diveA','droveNow','skiDir','aimTo','spr','tagT','tagHp','tagG','tagHold','tagLift']);
// JSON for the match's state: a vehicle or crate as a reference ({$p}, {$c}), a Set as {$s}, numbers JSON can't hold as {$n}; anything
// else that isn't plain data (a canvas, a function) left out
function enc(v){
  if(typeof v==='number') return Number.isFinite(v)?v:{$n:String(v)};
  if(v===null||typeof v!=='object') return typeof v==='function'?undefined:v;
  if(players.includes(v)) return {$p:v.id};
  if(crates.includes(v)) return {$c:v.id};
  if(v instanceof Set) return {$s:[...v].map(enc)};
  if(Array.isArray(v)||ArrayBuffer.isView(v)) return Array.from(v,x=>{ const e=enc(x); return e===undefined?null:e; });
  if(Object.getPrototypeOf(v)!==Object.prototype) return undefined;
  const o={}; for(const k in v){ const e=enc(v[k]); if(e!==undefined) o[k]=e; } return o;
}
// an object's own fields, encoded (a crate itself, not a reference to it)
const encOwn=o=>{ const r={}; for(const k in o){ const e=enc(o[k]); if(e!==undefined) r[k]=e; } return r; };
function dec(v){
  if(v===null||typeof v!=='object') return v;
  if(Array.isArray(v)) return v.map(dec);
  if('$n' in v) return Number(v.$n);
  if('$p' in v) return players[v.$p];
  if('$c' in v) return crates.find(c=>c.id===v.$c)||null;
  if('$s' in v) return new Set(v.$s.map(dec));
  const o={}; for(const k in v) o[k]=dec(v[k]); return o;
}
const encRun=v=>Number.isFinite(v)?v:v===Infinity?'I':v===-Infinity?'-I':'N';
const decRun=v=>typeof v==='number'?v:v==='I'?Infinity:v==='-I'?-Infinity:NaN;
// a checksum of the whole ground, every run of every column
function colsSum(){ let h=2166136261; for(const c of cols){ h=Math.imul(h^c.length,16777619); for(const v of c){ const n=Number.isFinite(v)?Math.round(v*64):v===Infinity?2e9:-3; h=Math.imul(h^n,16777619); } } return h>>>0; }
function makeSnap(){
  const xs=sync.fullNext?cols.map((_,x)=>x):[...(sync.colsHit||[])].sort((a,b)=>a-b); sync.fullNext=false; if(sync.colsHit) sync.colsHit.clear();
  const P=players.map(q=>{ const o={}; for(const k in q){ if(LOCAL_KEYS.has(k)) continue; const e=enc(q[k]); if(e!==undefined) o[k]=e; } return o; });
  return {turnNo, matchT, simT, simN, depN, air:particles.filter(q=>q.dep).map(q=>q.did), cur, wind, turnTeam, teamAt:[...teamAt], teamFell:[...teamFell], fallN, doubleOn, sdZapped, gState,
    koth:{zw:koth.zw, zwTo:koth.zwTo, pts:[...koth.pts], scored:koth.scored, final:koth.final, tie:koth.tie},
    ns:[stormN,stinkN,lavaN,mineN,crateN], players:P, crates:crates.map(encOwn), storms:enc(storms.map(c=>({...c,strike:null}))), stinks:enc(stinks), lavas:enc(lavas),
    mines:enc(mines), iceWalls:enc(iceWalls), diamonds:enc(diamonds), cols:xs.map(x=>[x,...cols[x].map(encRun)]), cs:colsSum()};
}
function applySnap(S){
  turnNo=S.turnNo; matchT=S.matchT; simT=S.simT; simN=S.simN; cur=S.cur;
  // soil still in the air on the host lands here too, once; any other this device has in the air the host's ground already has
  const air=new Set(S.air); for(const q of particles) if(q.dep&&!air.has(q.did)) q.dep=0; depN=Math.max(depN,S.depN);
  wind=S.wind; turnTeam=S.turnTeam; S.teamAt.forEach((v,i)=>{ teamAt[i]=v; }); S.teamFell.forEach((v,i)=>{ teamFell[i]=v; });
  fallN=S.fallN; doubleOn=S.doubleOn; sdZapped=S.sdZapped; gState=S.gState; Object.assign(koth,S.koth);
  [stormN,stinkN,lavaN,mineN,crateN]=S.ns;
  crates=dec(S.crates); // (first: the vehicles may refer to one)
  S.players.forEach((h,i)=>{ const q=players[i]; for(const k of Object.keys(q)) if(!(k in h)&&!LOCAL_KEYS.has(k)) delete q[k]; for(const k in h) q[k]=dec(h[k]); });
  storms=dec(S.storms); stinks=dec(S.stinks); lavas=dec(S.lavas); mines=dec(S.mines); iceWalls=dec(S.iceWalls); diamonds=dec(S.diamonds);
  // the columns the host's turn touched: only those that differ here are taken (and the ground repainted over them); with the match
  // in step they all match already, and the guest's turn change costs no repaint
  let a=Infinity, b=-Infinity;
  for(const [x,...runs] of S.cols){ const c=cols[x], r=runs.map(decRun);
    if(c&&c.length===r.length&&c.every((v,i)=>v===r[i]||v!==v&&r[i]!==r[i])) continue;
    cols[x]=r; syncCol(x); a=Math.min(a,x); b=Math.max(b,x); }
  if(a<=b){ markTerrain(a-TILE_M,b+TILE_M); gTop=ground.reduce((m,v)=>Math.min(m,v),worldH); }
  $('#dbl').classList.toggle('on',doubleOn); updateStormHud(); updateHud(); updateArms();
  if(colsSum()!==S.cs){ netSend('need',{what:'cols'}); console.warn('wifi play: the ground differs from the host\'s; asking for all of it'); }
}
// the host: its turn has settled (update in match.js): the match as it stands, for the guest to take on before the same turn change
function syncAct(){ netSend('act',{snap:makeSnap()}); }
function applyAct(m){
  if(phase==='flight') projectiles=[]; // (still flying here: the host has seen it land)
  applySnap(m.snap); phase='settle'; endT=0; settleEnd();
}

/* ---------- messages, in order ---------- */
// what has come in, taken in order as far as this device has got: a turn's commands once it's on that turn, a turn change once its
// own turn has got that far (loaded, on the same turn). Called every frame of a match (update)
function syncPump(){
  const B=sync.inbox;
  while(B.length){ const m=B[0];
    if(m.t==='cmd'){ if(m.n<turnNo){ B.shift(); continue; } if(m.n>turnNo||phase==='loading') return; B.shift(); const p=players[cur]; if(p&&p.remote){ sync.inQ.push(...m.c); if(m.at>sync.tickTo) sync.tickTo=m.at; } continue; }
    if(m.t==='act'){ if(phase==='loading'||m.snap.turnNo>turnNo) return; B.shift(); if(m.snap.turnNo===turnNo) applyAct(m); continue; }
    B.shift();
  }
}
for(const t of ['cmd','act']) netOn(t,m=>{ if(!linkedMatch()) return; sync.inbox.push(m); if(playing()&&!paused&&phase!=='loading') syncPump(); }); // (taken in as it arrives, a frame sooner than the next update; paused or loading, it waits there)
netOn('need',()=>{ if(linkedMatch()&&net.role==='host') sync.fullNext=true; });
// pausing pauses both; leaving the match takes both back to the setup
netOn('pause',m=>{ if(linkedMatch()&&playing()) setPaused(!!m.on,true); });
netOn('quit',()=>{ if(!lobby.linked) return; unpause(); if(playing()||resultShown()) newGame(); });
/* ---------- dropping out and coming back ---------- */
// Another device gone (or this one cut off) mid-match (sync.away). A guest stops where it is: it will be put back in step. The
// host plays on to a point where nothing is moving (aiming, or the end of a turn: syncHold) and waits there, on the pause menu.
// Once all are connected again the host sends everything ('resync', syncResyncNow): the match's setup, how it was started (seed,
// roster, map height) and the match as it stands with all its ground, and where it stands ('aim': a turn under way, which starts
// over for that vehicle from where it is; 'act': a turn's end, which all then run; 'over': the result). With a server it goes to
// both players, the one that stayed too. A guest still in that match takes it on at once; if not (its page was reloaded), it makes
// the match again from the seed behind the loading screen first (syncResume runs once it's loaded). Each says 'ready', and the host
// carries on once all have. A host whose page was reloaded has lost the match: it's back on the setup, and the guests, hearing its
// setup, leave the match too (lobby.js)
const peerOK=()=>net.state==='open'&&net.peer;
const inMatch=()=>linkedMatch()&&(playing()||resultShown());
function peerWait(){
  const host=net.role==='host', ok=peerOK();
  if(!inMatch()){ $('#pauseNote').hidden=true; $('#pauseRelink').hidden=true; $('#resume').disabled=false; return; }
  if(!ok){ sync.away=true; sync.asked=false; sync.waitReady=false;
    if(playing()&&phase!=='over'&&(!host||phase==='banner'||phase==='aim'||sync.held)&&!paused) setPaused(true,true); }
  else if(sync.away&&host){ sync.away=false; syncResyncSoon(); }
  else if(sync.away&&!sync.asked){ sync.asked=true; netSend('rejoin'); } // (the guest asks too: a dropout too short for the relay to notice never tells the host)
  const wait=!ok||sync.away||sync.waitReady, relink=net.via==='rtc'&&!net.peer; // (relink: the direct link dropped, and only new codes bring it back)
  $('#pauseNote').hidden=!wait; $('#resume').disabled=wait; $('#pauseRelink').hidden=!(wait&&relink);
  $('#pauseNote').textContent=net.why==='replaced'?'This match carries on in another tab of this browser.':relink?'The link with '+otherName()+'\u2019s device dropped. Press Link again here and on that device, and scan the codes again.':net.state!=='open'?'Lost the connection. Trying again\u2026':!net.peer?'Waiting for '+otherName()+'\u2019s device to come back\u2026':'Getting back in step with '+otherName()+'\u2026';
}
netOn('peer',peerWait); netOn('state',peerWait); netOn('seat',peerWait);
// the host, at a turn's end with the guest away: it waits there
function syncHold(){ if(sync.held) return; sync.held=true; setPaused(true,true); peerWait(); }
function fullSetup(){ return {rules:{mode:setup.mode, teams:setup.teams, teamSize:setup.teamSize, map:Object.assign({},setup.map)},
  teams:[0,1,2,3].map(t=>({t, slots:slotsOf(t), name:t<2?setup.names.player[t]:setup.names.cpu[t]}))}; }
// whether the host is at a point to put the guest back in step: aiming (or its banner), held or settled at a turn's end, or out of
// the match's play. A shot in the air or a turn still settling is played out first (the guest, paused, waits), and the guest gets it
// as that turn's end (update in match.js calls syncResyncNow there): sent at once, it would start the turn that just fired over
const resyncPoint=()=>!playing()||phase==='over'||sync.held||phase==='banner'||phase==='aim';
function syncResyncSoon(){
  sync.resync=true;
  if(resyncPoint()) syncResyncNow();
  else if(paused) setPaused(false,true); // (paused by the guest as it went: the host plays the shot out, the guest waits for it)
}
function syncResyncNow(){
  const at=sync.held||playing()&&phase==='settle'?'act':!playing()||phase==='over'?'over':'aim'; // (settle: at its end, from update)
  sync.held=false; sync.resync=false; sync.fullNext=true; sync.inQ=[]; sync.inbox=[]; sync.out=[]; sync.last=''; sync.tickTo=0; sync.sentN=-1; // (out: this device's own steps are in the snapshot)
  netSend('resync',{at, start:sync.start, setup:fullSetup(), snap:makeSnap(), turnT:phase==='aim'?turnT:TURN_S}); // (turnT: the time left on a turn under way)
  if(playing()&&phase!=='over'){ sync.waitReady=new Set(net.serve?['guest','guest2']:['guest']); if(!paused) setPaused(true,true); } // (every guest's ready, the server's two players' both)
  if(at==='act'){ phase='settle'; endT=0; settleEnd(); } // (the guest runs the same turn's end)
  peerWait();
}
netOn('rejoin',()=>{ if(net.role!=='host'||!inMatch()||sync.waitReady) return; sync.away=false; syncResyncSoon(); });
netOn('ready',m=>{ if(net.role!=='host'||!sync.waitReady) return; sync.waitReady.delete(m.from); if(sync.waitReady.size){ peerWait(); return; }
  sync.waitReady=false; peerWait(); setPaused(false); });
netOn('resync',m=>{
  if(!isGuest(net.role)||!m.start||!Number.isInteger(m.start.seed)) return;
  const R=Array.isArray(m.start.roster)?m.start.roster:null; if(!R) return;
  if(!lobby.linked) linkLobby(); lobbyApplyAll(m.setup); // (the match's setup: this device's own picks come back with its team)
  const same=lockOn&&playing()&&phase!=='loading'&&matchSeed===m.start.seed;
  if(same){ sync.inbox=[]; syncResume(m); return; }
  unpause(); newMatch({roster:R, seed:m.start.seed, viewH:m.start.viewH, lock:true}); sync.resume=m; // (made again: then syncResume, once it's loaded)
});
function syncResume(m){
  sync.resume=null; sync.inQ=[]; sync.out=[]; sync.last=''; sync.tickTo=0; sync.sentN=-1; sync.away=false; sync.asked=false; sync.held=false;
  projectiles=[];
  applySnap(m.snap);
  if(m.at==='act'){ phase='settle'; endT=0; settleEnd(); }
  else if(m.at==='over'){ projectiles=[]; gameOver(); }
  else { const p=players[cur]; phase='aim'; turnT=clamp(Number.isFinite(m.turnT)?m.turnT:TURN_S,RESUME_TURN_S,TURN_S); bannerT=0; // (the time it had left, a few seconds at least to take it back up)
    charging=false; power=0; ai=null; clearHolds();
    setControls(!p.isAI&&!p.remote); startAI(p); updateArms(); lastShotTick(p);
    banner('Back in step',(p.team===myTeam()?(p.isAI?'Your team':'Your turn'):p.name+"'s turn")+' \u00b7 carrying on',1200); }
  updateHud(); snapCamera(); unpause(); peerWait(); netSend('ready');
}
