// Match flow: setup, turn order, firing, pause, the phase state machine, game over and the victory ending
'use strict';

/* ---------- match ---------- */
// the vehicles a match starts with, team 0's, then team 1's and so on, each in slot order: {team, slot, type, human}, from the menu's
// slots (setup.slots; a random vehicle for 'random' or an empty frame). A computer team (setup.cpu) is computer-driven throughout
const slotCPU=(t,s)=>setup.cpu[t]||setup.slots[t][s].cpu; // who drives it
function roster(){
  const vk=PICKS.filter(vehOK), any=()=>vk[Math.floor(Math.random()*vk.length)], n=clamp(setup.teamSize|0,1,teamCap(setup.teams)), R=[]; // (vehOK: none the mode leaves out, koth.js)
  for(const t of teamIds()) for(let s=0;s<n;s++){ const S=setup.slots[t][s];
    R.push({team:t, slot:s, type:PICKS.includes(S.veh)&&vehOK(S.veh)?S.veh:any(), human:!slotCPU(t,s)}); }
  return R;
}
// o (linked over wifi: lobby.js): roster, the vehicles as the host picked them (else from the menu's slots); seed, the match's (else a
// new one); viewH, the view height the host's map was made for (else this stage's); lock, the match runs on the fixed clock (lockOn)
function newMatch(o){
  unpause(); showScreen('play');
  // the HUD filled in (as it will be in a moment) before the stage is measured: empty on the first match, it was shorter, and that
  // match's picture was drawn for a stage taller than the one it shows in, squashed until the window next resized. The last map is
  // dropped first (ground null), so a HUD taller or shorter than last match's never stretches it, with these unplaced vehicles on it
  matchSeed=o&&Number.isInteger(o.seed)?o.seed>>>0:newSeed(); turnNo=0; simT=0; simN=0; depN=0; lockOn=!!(o&&o.lock);
  const R=o&&Array.isArray(o.roster)?o.roster:roster(); players=R.map((r,i)=>({id:i, team:r.team, slot:r.slot, type:r.type, hp:VEH[r.type].hp, wpn:0, turns:0, ults:0})); cur=0;
  updateArms(); updateHud(); ground=null; resize();
  withSeed(matchSeed,()=>genTerrain(R.length,o&&o.viewH)); gSeed(seedMix(matchSeed,0xFFFF)); // (the same map for the same seed and height)
  if(lockOn) resize(); // this stage's own view of that world, not stretched to it (viewport.js)
  const xs=terra.spawns; // one start point per vehicle (pickSpawns in terrain.js); with one each, team 0 starts on the left
  players=R.map((r,i)=>{
    const V=VEH[r.type], x=xs[i];
    return {id:i, team:r.team, slot:r.slot, type:r.type, hp:V.hp, x, y:restY({type:r.type},x), facing:r.team?-1:1, angle:startAim(r.type), moves:V.move,
            isAI:!r.human, aiShots:0, shots:0, dealt:0, kos:0, wpn:0, turns:0, ults:0, name:teamName(r.team), home:x, pts:0, wait:0}; // (home, pts, wait: King of the Hill's base, points and turns to sit out: koth.js)
  });
  prepArtTops(players.flatMap(q=>VEH[q.type].form?[q.type,VEH[q.type].form]:[q.type])); // how high each one's art reaches at every aim, for its tag, in either form (vehicles.js)
  projectiles=[]; particles=[]; texts=[]; effects=[]; shake=0; slowT=0; hitStopT=0; killCam=null; cam.bump=0; cam.y=worldH-viewH/2; cam.z=1; setZoom(cam.zu); overWin=null; overT=0; acc=0; matchT=0; doubleOn=false; sdZapped=false; charging=false; power=0; ai=null;
  clearHolds(); resetPerfWatch(); clearProps(players); resetStorms(); resetStinks(); resetLava(); resetSnow(); resetCrates(); caveCrates(); kothReset(); // no prop stands where a vehicle starts
  for(const q of players) faceFoe(q); // every vehicle starts facing its nearest enemy, then keeps whichever way it last faced
  turnTeam=Math.floor(gRand()*setup.teams); teamAt.fill(0); teamFell.fill(null); fallN=0; // (nextTurn hands the turn to the next team, so any may open)
  $('#dbl').classList.remove('on','near'); setControls(false); updateHud();
  // the map's ground, its skies and the tags' art are built behind a progress bar first (loading.js); the first turn starts once
  // they are (update), opening on whoever moves first
  syncStart(R); // (linked over wifi: which vehicles this device plays: sync.js)
  phase='loading'; snapCamera(); startLoading();
}
// a vehicle as the banner names it: with teams, its kind and slot number (as on its tag), and (AI) when the computer drives it for a player
function vehLabel(p){
  if(setup.teamSize<=1) return VEH[p.type].name;
  return VEH[p.type].name+' '+(p.slot+1)+(p.isAI&&players.some(q=>q.team===p.team&&!q.isAI)?' (AI)':'');
}
function nextTurn(){
  // the next team still in it moves (the match is over before fewer than two are left), with its next living vehicle in slot order
  // (King of the Hill: no team is ever out, and a vehicle destroyed sits out a turn, then comes back at its base: kothNext)
  let p; syncTurn();
  if(kothOn()) p=kothNext();
  else { for(let k=1;k<=setup.teams;k++){ const t=(turnTeam+k)%setup.teams; if(teamAlive(t)){ turnTeam=t; break; } }
    const T=players.filter(q=>q.team===turnTeam);
    p=T[0]; for(let k=0;k<T.length;k++){ const q=T[(teamAt[turnTeam]+k)%T.length]; if(q.hp>0){ p=q; break; } }
    teamAt[turnTeam]=(p.slot+1)%T.length; }
  cur=p.id;
  turnNo++; gSeed(seedMix(matchSeed,turnNo)); // every turn's random numbers start afresh (core.js)
  wind=Math.round((gRand()*2-1)*10); sdZapped=false; koth.scored=false;
  for(const q of players) q.climb=false; // a crate's boost lasts the turn it was used in
  p.moves=VEH[p.type].move; if(p.boostNext){ p.boostNext=false; boost(p); } p.turns++; // (a boost picked up off its turn: crates.js)
  p.snaredNow=!!p.snared; p.snared=false; if(p.snaredNow) p.moves=0; // frozen by a Frost Mine: no driving (or leaping) this turn
  p.frozeNow=!!p.frozen; p.frozen=false; // (snowmobile.js)
  p.drove=false; // (the computer drives toward an enemy it can't reach once a turn)
  p.mudNow=!!p.mud; p.mud=false; p.mudT=0; // Mud Flick: its aim swings by itself this turn (croc.js)
  p.tucked=false; // a Turtle's Withdraw lasts until its own next turn (turtle.js)
  const earned=!VEH[p.type].form&&(doubleOn||p.turns%ULT_EVERY===0)&&p.ults<ULT_MAX; if(earned) p.ults++; // every ULT_EVERY-th turn, or every turn in Sudden Death (the Turtle's switch needs none: turtle.js)
  if(!armOK(p,p.wpn)) switchArm(p,ARMS[p.type].findIndex((_,i)=>armOK(p,i))); // it keeps last turn's shot, the ultimate too while a charge is left; else the first it can use (hud.js)
  charging=false; power=0; ai=null; clearHolds();
  const stink=[stinkTurn(p),lavaTurn(p),emberTurn(p)].filter(Boolean).join(' · '); // stink clouds age and drift, and they and the reek act on p (stink.js); lava ages and burns (dragon.js); an ember stuck in it burns (salamander.js)
  for(const q of players) q.knockBy=null; // a knock into the hazard counts as a KO only in the turn it came (combat.js), and these burns at a turn's start are no knock
  mineTurn(); // Frost Mines wait out their time (snowmobile.js)
  const storm=stormsTurn(p); // weather events age, drift and form, and act on p (storms.js)
  const drop=cratesTurn(); // a supply crate parachutes in when one is due (crates.js)
  phase='banner'; bannerT=1.1;
  const sceneTag=matchT<0.5?(kothOn()?'King of the Hill · ':'')+SCENE.time.label+' '+SCENE.biome.label.toLowerCase()+' · ':'';
  const back=p.backIn?'Back in from its base · ':''; p.backIn=false; // (respawned: koth.js)
  const ult=ARMS[p.type][2], who=setup.teamSize>1?vehLabel(p)+' · ':'';
  const news=who+(stink?stink+' · ':'')+(earned?'Ultimate charged: '+ult.name+' ('+p.ults+'/'+ULT_MAX+')':formNews(p)?formNews(p):p.snaredNow?(p.frozeNow?'Frozen: no driving this turn':'Snared: no driving this turn'):p.mudNow?'Muddied: the aim swings by itself':(who?'':VEH[p.type].name+' · ')+'aim and fire');
  const mine=linkedMatch()?p.team===myTeam():p.team===soloTeam(); // one player against the computer: your vehicle, or one of your team's the computer drives
  banner(mine?(p.isAI?'Your team':'Your turn'):p.name+"'s turn", sceneTag+back+(storm?storm+' · ':'')+(drop?drop+' · ':'')+news);
  setControls(!p.isAI&&!p.remote); updateArms();
  startAI(p); // starts thinking during the banner
  lastShotTick(p); // its last shot's power, and the wind it was fired in, on the Fire gauge (hud.js)
  updateHud();
}
// one frame of driving p in dir (-1, 1), k frames' worth at 60 a second: false when it can't (no moves left, too steep, the
// world's end, or it's falling or being knocked back). Going over a drop starts a fall. It turns to face dir first, even where it
// can't move, so a vehicle can aim either way (it keeps that facing into its next turn; only the match's start faces the nearest enemy: newMatch)
// A Snowmobile ends a glide by driving again (snowmobile.js); a Windsurfer's moves cost less with the wind and more against it
// (sailCost: yacht.js); a Bulldozer plows through a step too steep to climb, if it's low enough, at a higher cost (plow: dozer.js)
function driveStep(p,dir,k){
  if(p.fall||p.shove&&!p.shove.glide) return false;
  p.shove=null;
  p.facing=dir; if(p.moves<=0) return false;
  const V=VEH[p.type], cost=V.sail?sailCost(dir):1;
  const step=Math.min(MOVE_SPEED*k,p.moves/cost), nx=clamp(p.x+dir*step,20,WORLD_W-20);
  const wy=p.y+8, uphill=surfAt(p.x,wy)-surfAt(nx+dir*3,wy); let plowed=false; // too steep to drive up, unless it floats or clings
  if(!(uphill<5*(V.climb||1)||V.hover||V.cling||p.climb||kothOn())&&!(V.plow&&(plowed=plow(p,dir,uphill)))||nx===p.x) return false; // (a crate's boost climbs anything, like a balloon; so does everything in King of the Hill, where a crater or a heap of soil on the way up would otherwise shut a vehicle out of the zone)
  const ny=restY(p,nx); if(!clearOver(p,ny)) return false; // not up through the roof over it: a cave's end wall stops even a climber (terrain.js)
  p.x=nx; if(ny-p.y>FALL_STEP) startFall(p); else p.y=ny; p.moves=Math.max(0,p.moves-step*cost*(plowed?DOZE_COST:1)); p.odo=(p.odo||0)+dir*step; p.droveNow=true;
  if(lavas.length) lavaDrive(p); // driving into lava burns (dragon.js)
  if(lockOn){ crateTouch(); tickMines(0); } // (linked over wifi, a crate or a mine it drives onto counts at this very step, as the other device plays the steps back several to a frame: sync.js)
  return true;
}
function faceFoe(q){ const o=nearestFoe(q); if(o) q.facing=Math.sign(o.x-q.x)||q.facing; }
function clearHolds(){ for(const k in holds) holds[k]=false; for(const k in holdPtr) delete holdPtr[k]; }
function showScreen(id){ ['menu','play','over'].forEach(s=>$('#'+s).classList.toggle('hidden',s!==id)); if(id!=='menu') closeChangelog(); if(id==='play') resize(); if(id==='menu'){ lockOn=false; drawPreviews(); drawMapView(); placeShots(); demoKick(); lobbyShown(); } } // (a shot film a match interrupted starts over: demo.js; what's new closes if a wifi match starts under it)
function playing(){ return !$('#play').classList.contains('hidden'); }
function canAct(){ return phase==='aim' && !players[cur].isAI && !players[cur].remote && !paused && !players[cur].fall; } // (remote: played on the other device, sync.js)

/* ---------- full screen ---------- */
// Mostly for phones, where the browser's bars eat the battlefield: the button in the stage's top-right corner toggles it,
// and on a touch screen Start match enters it (a tap is the gesture the browser needs). Hidden where the device can't do it, and in the app.
const fsDoc=document, fsEl=fsDoc.documentElement, fsOK=!inApp&&!!(fsDoc.fullscreenEnabled||fsDoc.webkitFullscreenEnabled);
const isFull=()=>!!(fsDoc.fullscreenElement||fsDoc.webkitFullscreenElement);
function setFull(on){
  if(!fsOK||on===isFull()) return;
  try{ const r=on?(fsEl.requestFullscreen||fsEl.webkitRequestFullscreen).call(fsEl,{navigationUI:'hide'}):(fsDoc.exitFullscreen||fsDoc.webkitExitFullscreen).call(fsDoc);
    if(r&&r.catch) r.catch(()=>{}); } catch(e){}
}
const fsBtn=$('#fsBtn'), fsSync=()=>{ fsBtn.classList.toggle('on',isFull()); fsBtn.setAttribute('aria-label',isFull()?'Leave full screen':'Full screen'); fsBtn.title=fsBtn.getAttribute('aria-label'); };
if(fsOK){ fsBtn.classList.remove('hidden'); fsBtn.addEventListener('click',()=>setFull(!isFull())); ['fullscreenchange','webkitfullscreenchange'].forEach(ev=>fsDoc.addEventListener(ev,fsSync)); }
$('#start').addEventListener('click',()=>{ if(matchMedia('(pointer:coarse)').matches) setFull(true); });

/* ---------- pause ---------- */
// Freezes the game clock and the picture (main.js skips update and render) under the pause menu. Not during the ending.
// A charge the player was holding is dropped; the computer's carries on where it was. Esc or P toggles it (input.js),
// and hiding the tab pauses too.
let paused=false, pausedAt=0, pauseRedraw=false;
// linked over wifi, pausing pauses both devices (fromNet: the other one did), and the match won't go on while the other is away (sync.js)
function setPaused(on,fromNet){
  if(on===paused||on&&(!playing()||phase==='over')) return;
  if(!on&&linkedMatch()&&!(peerOK()&&!sync.away&&!sync.waitReady)) return;
  paused=on; $('#pauseMenu').classList.toggle('hidden',!on);
  if(!fromNet&&linkedMatch()) netSend('pause',{on});
  $('#pauseRestart').hidden=linkedMatch()&&(net.serve?isServer():net.role!=='host'); // (the host restarts both; with a server, both players ask: lobby.js)
  if(on){
    pausedAt=performance.now(); clearHolds();
    if(charging&&!players[cur].isAI){ charging=false; power=0; }
    $('#resume').focus({preventScroll:true});
  } else {
    const d=performance.now()-pausedAt; chargeStart+=d; // the charge meter runs on the wall clock
    for(const q of players) if(q.hitAt) q.hitAt+=d/1000;
    if(document.activeElement) document.activeElement.blur(); // Space goes back to charging, not to a focused button
  }
}
function unpause(){ paused=false; $('#pauseMenu').classList.add('hidden'); } // leaving the match: nothing to shift
$('#pauseBtn').addEventListener('click',()=>setPaused(true));
$('#resume').addEventListener('click',()=>setPaused(false));
$('#pauseRestart').addEventListener('click',()=>{ if(linkedMatch()){ if(net.serve) lobbyAgain(); else if(net.role==='host') lobbyStart(); return; } unpause(); newMatch(); });
$('#pauseQuit').addEventListener('click',()=>{ if(linkedMatch()) netSend('quit'); unpause(); newGame(); }); // (linked: both go back to the setup)
document.addEventListener('visibilitychange',()=>{ if(document.hidden) setPaused(true); });
window.addEventListener('resize',()=>{ pauseRedraw=true; }); // a resize clears the canvas: draw the frozen frame again

function fire(p,pw){
  if(linkedMatch()&&!p.remote) cmdFire(p,pw); // (to the other device, first: sync.js)
  if(armOf(p).morph){ morph(p); return; } // the Turtle switches form, and its turn goes on: no shot (turtle.js)
  p.lastPower=pw; p.lastWind=wind; p.lastAngle=worldAim(p); p.shots++;
  if(armOf(p).withdraw) withdraw(p); // the Turtle pulls into its shell: no shot (turtle.js)
  projectiles.push(...volleyOf(p,pw));
  if(armOf(p).lunge||armOf(p).dive) p.towed=true; // the crocodile rolls itself, the bulldozer dives: nothing else moves it meanwhile (croc.js, dozer.js)
  if(armOf(p).curl) p.curl=true; // curled up in a Shell Roll, nothing hurts it till it's home (dung.js)
  if(armOf(p).ult) p.ults--; // (it stays picked: nextTurn keeps it if a charge is left)
  if(!armOf(p).dive&&!armOf(p).withdraw){ muzzleBlast(p); p.recoil=6; }
  charging=false; power=0; phase='flight'; acc=0;
  setControls(false); clearHolds(); updateArms();
}

function update(dt){
  if(phase==='loading'){ if(loadStep()){ if(sync.resume) syncResume(sync.resume); else nextTurn(); snapCamera(); resetPerfWatch(); } tickHud(players[cur]); return; } // loaded: the first turn (loading.js; the slow loading frames never count as slow: main.js)
  if(linkedMatch()){ syncPump(); if(net.role==='host'&&sync.resync&&peerOK()&&(phase==='banner'||phase==='aim')) syncResyncNow(); } // (linked over wifi: what the other device sent, in order, and a device back after dropping out put back in step: sync.js)
  const p=players[cur];
  if(p.remote) mirrorStep(p,dt); // (played on the other device: what it did, played back)
  if(phase!=='over') matchT+=dt;
  if(!lockOn){ stepShoves(dt); stepFalls(dt); } // vehicles knocked back, falling or sinking (combat.js)
  else if(p.remote&&(phase==='banner'||phase==='aim')) acc=0; // (mirrored: stepped as far as its owner had, mirrorStep in sync.js)
  else { acc+=dt; for(let n=0;acc>=1/60&&n<8;n++){ acc-=1/60; if(phase==='flight') stepProjectiles(); simStep(); } } // linked over wifi: one fixed clock for all of it (core.js)
  if(p.isAI && !p.remote && (phase==='banner'||phase==='aim')) thinkAI();
  if(phase==='banner'){
    bannerT-=dt;
    if(bannerT<=0){ phase='aim'; turnT=TURN_S; }
  } else if(phase==='aim'){
    if(p.hp<=0){ charging=false; setControls(false); clearHolds(); phase='settle'; endT=1.2; } // it drove into the hazard: the turn, and likely the match, is over
    else if(p.remote) turnT-=dt; // (its owner says when its time is up)
    else if(p.isAI){
      if(ai&&ai.pass){ ai.t+=dt; if(ai.t>0.8){ ai=null; cmdSkip('pass'); setControls(false); banner('Turn passed',p.name+' has nobody to shoot at',1100); phase='settle'; endT=0.6; } } // (planAI)
      else if(ai&&ai.drive){ // out of reach (or too close, or in a stink cloud): it drives toward its target (or away, or out), then thinks again from there (planAI)
        ai.t+=dt; if(ai.t>0.4){
          const go=ai.crate?!ai.crate.gone&&aiCanDrive(p,ai.drive,false,true):ai.hill?Math.abs(p.x-koth.cx)>ai.stop&&aiCanDrive(p,ai.drive,false,false,true):(!ai.escape||stinkAt(p,p.x,p.y,AI_STINK_PAD)||lavaAt(p,p.x,p.y,AI_STINK_PAD))&&aiCanDrive(p,ai.drive,ai.away,ai.escape);
          if(go&&ai.hill&&(p.fall||p.shove)){} // (dropped into a crater on the way up the hill: it drives on once it lands)
          else if(go&&netDrive(p,ai.drive,dt*60)) netStorm(p);
          else { if(ai.crate) p.crateSkip=ai.crate; if(!ai.crate||!ai.crate.gone) p.drove=true; ai=null; startAI(p); } } // (with the crate claimed, it may still drive on)
      } else if(ai){ // null while still thinking (finishes within a frame or two of the banner)
      ai.t+=dt;
      if(ai.t>0.5){ p.angle+= Math.sign(ai.ang-p.angle)*Math.min(Math.abs(ai.ang-p.angle), 60*dt); }
      if(ai.t>1.2 && !ai.charging && Math.abs(ai.ang-p.angle)<0.5){ ai.charging=true; charging=true; chargeStart=performance.now(); }
      if(ai.charging){ power=((performance.now()-chargeStart)%CHARGE_MS)/CHARGE_MS*100; if(power>=ai.pw){ p.aiShots++; fire(p,ai.pw); } }
      }
    } else {
      turnT-=dt;
      const k=dt*60;
      const ad=p.mudNow||aimless(armOf(p))?0:(holds.up?1:0)-(holds.down?1:0); // a tap turns the gun one whole degree; held, it turns on smoothly after AIM_WAIT, speeding up
      if(p.mudNow){ p.mudT+=dt; p.angle=mudAim(p,p.mudT); } // muddied: the aim swings by itself (croc.js)
      if(!ad) aimHeld=-1;
      else if(aimHeld<0){ aimHeld=0; p.angle=aimClamp(p.type,Math.round(p.angle)+ad,armOf(p)); }
      else { aimHeld+=dt; if(aimHeld>AIM_WAIT) p.angle=aimClamp(p.type,p.angle+ad*Math.min(60,20+(aimHeld-AIM_WAIT)*80)*dt,armOf(p)); }
      if((holds.left||holds.right) && !charging) netDrive(p,holds.left?-1:1,k);
      if(charging&&dragPtr===null) power=((performance.now()-chargeStart)%CHARGE_MS)/CHARGE_MS*100; // (a drag sets it: input.js)
      netStorm(p); // driving into a lightning column or a cyclone (storms.js; netStorm: noted for the mirror, sync.js)
      if(turnT<=0){ cmdSkip('time'); charging=false; setControls(false); clearHolds(); banner("Time's up",p.name+' loses the turn',1300); phase='settle'; endT=1.2; }
    }
  } else if(phase==='flight'){
    if(!lockOn){ acc+=dt; let n=0;
    while(acc>=1/60 && n<8){ acc-=1/60; stepProjectiles(); n++; } }
    if(projectiles.length===0){ phase='settle'; endT=0.7; }
  } else if(phase==='settle'){
    endT-=dt;
    const falling=players.some(q=>q.fall||q.shove); // the next shot aims on the final ground, once everything has landed
    if(endT<=0 && (endT<-1.5&&!falling || !debrisAirborne()&&!falling || endT<-8)){
      // linked over wifi only the host decides, sending the match as it stands; the guest takes that on and does the same (sync.js)
      // (the guest away, the host waits here for it; back, it gets everything first: sync.js)
      if(!linkedMatch()) settleEnd();
      else if(net.role==='host'){ if(!peerOK()) syncHold(); else { landDebris(); if(sync.resync) syncResyncNow(); else { syncAct(); settleEnd(); } } }
    }
  } else if(phase==='over') tickEnding(dt);
  // a Snowmobile that stops driving glides on (snowmobile.js)
  if(VEH[p.type].skis&&!p.remote){ if(p.droveNow) p.skiDir=p.facing; else if(p.skiDir){ startGlide(p,p.skiDir); cmdPush({k:'g',d:p.skiDir}); p.skiDir=0; } p.droveNow=false; }
  tickEffects(dt); tickStorms(dt); tickStinks(dt); if(!lockOn){ tickLava(dt); tickMines(dt); tickCrates(dt); tickKoth(dt); } // (linked over wifi, the ones that change the match step on its fixed clock: simStep)
  tickHud(p); artTick(); // (one step of the tags' art measured a frame: vehicles.js)
  cmdFlush(false); // (linked over wifi: what this device's vehicle did, to the other: sync.js)
}
// the turn has settled: what comes next. King of the Hill: no team is ever out; the zone closing in if a minute has passed, points
// for it at every turn change (a moment to read them, if any), then the final whistle once KOTH_T has passed, its bonus, and the
// result (koth.js). Each step that waits (endT) comes back here once it's done
function settleEnd(){
  noteFalls(); const kh=kothOn();
  if(kh&&koth.final) gameOver();
  else if(kh&&!koth.scored&&kothClose()) endT=KOTH_SHRINK+0.3; // (a minute gone: the zone closes in, then the points: koth.js)
  else if(kh&&!koth.scored){ koth.scored=true; const any=kothScore(); if(matchT>=KOTH_T){ kothFinal(); endT=2.4; } else endT=any?0.6:0; }
  else if(!kh&&aliveTeams().length<2) gameOver(); // all but one team wiped out (or every one: a draw)
  else if(!doubleOn && sdLeft().due){ // every vehicle still in it has had its DOUBLE_TURNS turns, or the clock has passed SD_T: Sudden Death
    doubleOn=true; $('#dbl').classList.add('on'); updateStormHud(); // (rain sweeps in: storms.js)
    if(kh) banner('Sudden Death','Lightning strikes everyone outside the zone at every turn · every hit counts twice · an ultimate charge every turn',2600);
    else banner('Sudden Death','Every hit counts twice · an ultimate charge every turn · lightning strikes everyone at every turn',2600);
    endT=2.6; } // (then its first lightning, once it's read)
  else if(doubleOn && !sdZapped){ sdZapped=true; sdStrike(); endT=0.9; } // Sudden Death's lightning hits every vehicle, then the turn passes (or the match ends) once it's done
  else nextTurn();
}
// how far off Sudden Death is: seconds left on the clock, and the most turns any vehicle still in it has to start (due: either has run out;
// in King of the Hill only the clock, as vehicles come back)
function sdLeft(){
  const s=Math.max(0,SD_T-matchT), n=Math.max(0,...players.map(q=>q.hp>0?DOUBLE_TURNS-q.turns:0));
  return {s,n,due:s<=0||n<=0&&!kothOn()};
}
// the order the teams fell in: teamFell[t] counts up as teams are found wiped out at the end of a turn (null while still in it), so
// teams gone in the same turn share a place. overPlace[t]: the team's place, 1 for the winners (or those sharing a draw), counting the
// teams that did better
const teamFell=Array(TEAMS_MAX).fill(null); let fallN=0, overPlace=[];
function noteFalls(){ let any=false; for(const t of teamIds()) if(teamFell[t]===null&&!teamAlive(t)){ teamFell[t]=fallN; any=true; } if(any) fallN++; }
const fellRank=t=>teamFell[t]===null?Infinity:teamFell[t]; // higher lasted longer
function gameOver(){
  phase='over'; overT=0; noteFalls();
  // the winning team, or null for a draw: the last one standing, or in King of the Hill the one with more points (kothWinner)
  const kh=kothOn(), alive=aliveTeams(), wt=kh?kothWinner():alive.length===1?alive[0]:null;
  overPlace=kh?teamIds().map(t=>wt===null||t===wt?1:2):teamIds().map(t=>1+teamIds().filter(u=>fellRank(u)>fellRank(t)).length);
  const mine=wt===null?[]:players.filter(q=>q.team===wt), up=mine.filter(q=>q.hp>0), w=overWin=wt===null?null:up.length?up:mine; // (a winner on points may have nobody up at the whistle)
  const c=wt===null?'#c7ccd9':COLORS[wt], o=$('#over'), m=Math.floor(matchT/60), s=Math.floor(matchT%60);
  const title=wt===null?(kh||setup.teams>2||setup.teamSize>1?'Draw':'Both destroyed'):(linkedMatch()?wt===myTeam():teamName(wt)==='You')?'You win':teamName(wt)+' wins';
  $('#winner').textContent=$('#winner').dataset.t=title; // (a draw in King of the Hill is level on points: nobody was destroyed)
  const scene=SCENE.time.label+' '+SCENE.biome.label.toLowerCase();
  if(kh){ const P=koth.pts, lead=wt===null?P[0]:P[wt], other=wt===null?P[1]:P[1-wt];
    $('#overSub').textContent=(wt===null?'Level on points and on health. Call it a draw.':koth.tie?'Level on points at '+lead+', won on health left':lead+' points to '+other)+' · '+scene;
    $('#overStats').innerHTML=`<span><b>${P[0]} · ${P[1]}</b>Points</span><span><b>${m}:${s<10?'0':''}${s}</b>Match time</span>`; }
  else { $('#overSub').textContent=!w?'Nobody left standing. Call it a draw.':(mine.length>1?w.length+' of '+mine.length+' still standing':VEH[w[0].type].name)+' · '+scene;
    $('#overStats').innerHTML=`<span><b>${m}:${s<10?'0':''}${s}</b>Match time</span>`; } // (the table has the rest)
  // a column per team: with two, team 0's on the left as in the picture; with more, in the order they placed, each with its place. Its
  // name (and the winners' badge), then a line per vehicle: its number (as on its tag) and kind, HP left, shots, damage it dealt to
  // the enemy, KOs
  const order=setup.teams>2?teamIds().sort((a,b)=>overPlace[a]-overPlace[b]):teamIds(), PLACE=['1st','2nd','3rd','4th'];
  $('#overRoll').innerHTML=order.map(t=>{ const T=players.filter(q=>q.team===t);
    const badge=t===wt?(T.length>1?'Winners':'Winner'):setup.teams<3?'':wt===null&&overPlace[t]===1?'Draw':PLACE[overPlace[t]-1];
    return `<div class="side" style="--tc:${COLORS[t]};--tct:${TEAM_TXT[t]}"><h3><b></b>${escHtml(teamName(t))}${kh?'<i class="pts">'+koth.pts[t]+'</i>':''}${badge?'<em>'+badge+'</em>':''}</h3>`+
      '<table><thead><tr><th>Vehicle</th><th>HP</th>'+(kh?'<th>Points</th>':'')+'<th>Shots</th><th>Damage</th><th>KOs</th></tr></thead><tbody>'+T.map(q=>{ const cpu=q.isAI&&!setup.cpu[t];
      return `<tr class="${q.hp>0?'':'gone'}"><td><b>${setup.teamSize>1?q.slot+1:t+1}</b>${VEH[q.type].name}${cpu?'<small>AI</small>':''}</td>`+
        `<td>${q.hp>0?Math.ceil(q.hp):'–'}</td>${kh?'<td>'+q.pts+'</td>':''}<td>${q.shots}</td><td>${Math.round(q.dealt)}</td><td>${q.kos}</td></tr>`; }).join('')+'</tbody></table></div>'; }).join('');
  // the results take the match's time-of-day HUD colours and the winner's team colour (the title gets the floating-text two-tone)
  [['--hud1',SCENE.time.hud[0]],['--hud2',SCENE.time.hud[1]],['--team',c],['--t1',mixHex(c,'#ffffff',0.7)],['--t2',c],['--ink',inkColor()]].forEach(([k,v])=>o.style.setProperty(k,v));
  o.classList.toggle('draw',!w);
}

/* ---------- ending ---------- */
// A few seconds on the battlefield before the results: the camera eases in on the winners (viewport.js) while the wrecks
// smoke, then confetti bursts over each winner. A draw gets no confetti. Runs on the game clock; any tap or key skips it.
const END_S=3, END_POPS=[[0.45,64],[1.1,44]]; // confetti bursts: [seconds in, pieces, shared among the winners]
let overWin=null, overT=0; // the winning team's survivors, or null for a draw
function tickEnding(dt){
  const t0=overT; overT+=dt;
  if(overWin) for(const [t,n] of END_POPS) if(t0<t&&overT>=t) for(const q of overWin) confetti(q,Math.round(n/Math.sqrt(overWin.length)));
  if(overT>=END_S) showResults();
}
// flat paper quads and ribbons in the team's tones plus white, each with a darker back (flutter() in effects.js moves them)
function confetti(w,n){
  const T=TEAM[w.team], cols=[[T.hi,T.mid],[T.mid,T.lo],[T.lo,mixHex(T.lo,'#1c1c24',0.3)],['#ffffff','#d3d8e6']];
  const z=Math.sqrt(Math.max(1,1.2/scale)); // a little bigger where the world is drawn small (phones), so the bits still read
  for(let i=0;i<n;i++){ const a=-Math.PI/2+(Math.random()*2-1)*1.0, sp=reduceMotion?0:3+Math.random()*5, c=cols[i%4]; // reduced motion: no burst, a gentle shower
    particles.push({kind:'confetti',x:w.x+(Math.random()*2-1)*(reduceMotion?70:8),y:w.y-(reduceMotion?80+Math.random()*60:60),vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:9,s:(2.4+Math.random()*1.4)*z,rib:Math.random()<0.3,c:c[0],b:c[1],
      rot:Math.random()*6,spin:reduceMotion?0:(Math.random()*2-1)*0.2,fp:Math.random()*6,fsp:reduceMotion?0:0.1+Math.random()*0.16,ph:Math.random()*6}); }
}
function showResults(){ showScreen('over'); openResult(); $('#rematch').hidden=lobby.linked&&(net.serve?isServer():net.role!=='host'); } // (linked over wifi, the host's Rematch starts both; with a server, both players' do: lobby.js)
function skipEnding(e){ if(phase==='over'&&playing()&&!e.repeat) showResults(); }
window.addEventListener('pointerdown',skipEnding); window.addEventListener('keydown',skipEnding);
