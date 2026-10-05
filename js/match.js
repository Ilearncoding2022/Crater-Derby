// Match flow: setup, turn order, firing, pause, the phase state machine, game over and the victory ending
'use strict';

/* ---------- match ---------- */
// the vehicles a match starts with, team 0's, then team 1's and so on, each in slot order: {team, slot, type, human}, from the menu's
// slots (setup.slots; a random vehicle for 'random' or an empty frame). A computer team (setup.cpu) is computer-driven throughout
const slotCPU=(t,s)=>setup.cpu[t]||setup.slots[t][s].cpu; // who drives it
function roster(){
  const vk=Object.keys(VEH), any=()=>vk[Math.floor(Math.random()*vk.length)], n=clamp(setup.teamSize|0,1,teamCap(setup.teams)), R=[];
  for(const t of teamIds()) for(let s=0;s<n;s++){ const S=setup.slots[t][s];
    R.push({team:t, slot:s, type:VEH[S.veh]?S.veh:any(), human:!slotCPU(t,s)}); }
  return R;
}
function newMatch(){
  unpause(); showScreen('play');
  // the HUD filled in (as it will be in a moment) before the stage is measured: empty on the first match, it was shorter, and that
  // match's picture was drawn for a stage taller than the one it shows in, squashed until the window next resized. The last map is
  // dropped first (ground null), so a HUD taller or shorter than last match's never stretches it, with these unplaced vehicles on it
  const R=roster(); players=R.map((r,i)=>({id:i, team:r.team, slot:r.slot, type:r.type, hp:VEH[r.type].hp, wpn:0, turns:0, ults:0})); cur=0;
  updateArms(); updateHud(); ground=null; resize();
  genTerrain(R.length);
  const xs=terra.spawns; // one start point per vehicle (pickSpawns in terrain.js); with one each, team 0 starts on the left
  players=R.map((r,i)=>{
    const V=VEH[r.type], x=xs[i];
    return {id:i, team:r.team, slot:r.slot, type:r.type, hp:V.hp, x, y:restY({type:r.type},x), facing:r.team?-1:1, angle:startAim(r.type), moves:V.move,
            isAI:!r.human, aiShots:0, shots:0, dealt:0, kos:0, wpn:0, turns:0, ults:0, name:teamName(r.team)};
  });
  prepArtTops(players.map(q=>q.type)); // how high each one's art reaches at every aim, for its tag (vehicles.js)
  projectiles=[]; particles=[]; texts=[]; effects=[]; shake=0; slowT=0; hitStopT=0; killCam=null; cam.bump=0; cam.y=worldH-viewH/2; cam.z=1; setZoom(cam.zu); overWin=null; overT=0; acc=0; matchT=0; doubleOn=false; sdZapped=false; charging=false; power=0; ai=null;
  clearHolds(); resetPerfWatch(); clearProps(players); resetStorms(); resetStinks(); resetLava(); resetCrates(); caveCrates(); // no prop stands where a vehicle starts
  for(const q of players) faceFoe(q); // every vehicle starts facing its nearest enemy, then keeps whichever way it last faced
  turnTeam=Math.floor(Math.random()*setup.teams); teamAt.fill(0); teamFell.fill(null); fallN=0; // (nextTurn hands the turn to the next team, so any may open)
  $('#dbl').classList.remove('on','near'); setControls(false); updateHud();
  // the map's ground, its skies and the tags' art are built behind a progress bar first (loading.js); the first turn starts once
  // they are (update), opening on whoever moves first
  phase='loading'; snapCamera(); startLoading();
}
// a vehicle as the banner names it: with teams, its kind and slot number (as on its tag), and (AI) when the computer drives it for a player
function vehLabel(p){
  if(setup.teamSize<=1) return VEH[p.type].name;
  return VEH[p.type].name+' '+(p.slot+1)+(p.isAI&&players.some(q=>q.team===p.team&&!q.isAI)?' (AI)':'');
}
function nextTurn(){
  // the next team still in it moves (the match is over before fewer than two are left), with its next living vehicle in slot order
  for(let k=1;k<=setup.teams;k++){ const t=(turnTeam+k)%setup.teams; if(teamAlive(t)){ turnTeam=t; break; } }
  const T=players.filter(q=>q.team===turnTeam);
  let p=T[0]; for(let k=0;k<T.length;k++){ const q=T[(teamAt[turnTeam]+k)%T.length]; if(q.hp>0){ p=q; break; } }
  teamAt[turnTeam]=(p.slot+1)%T.length; cur=p.id;
  wind=Math.round((Math.random()*2-1)*10); sdZapped=false;
  for(const q of players) q.climb=false; // a crate's boost lasts the turn it was used in
  p.moves=VEH[p.type].move; if(p.boostNext){ p.boostNext=false; boost(p); } p.turns++; // (a boost picked up off its turn: crates.js)
  p.snaredNow=!!p.snared; p.snared=false; if(p.snaredNow) p.moves=0; // Root Snare: no driving (or leaping) this turn
  p.drove=false; // (the computer drives toward an enemy it can't reach once a turn)
  p.mudNow=!!p.mud; p.mud=false; p.mudT=0; // Mud Flick: its aim swings by itself this turn (croc.js)
  if(VEH[p.type].regrow) heal(p,VEH[p.type].regrow); // the Oak's Regrowth
  const earned=(doubleOn||p.turns%ULT_EVERY===0)&&p.ults<ULT_MAX; if(earned) p.ults++; // every ULT_EVERY-th turn, or every turn in Sudden Death
  if(!armOK(p,p.wpn)) p.wpn=ARMS[p.type].findIndex((_,i)=>armOK(p,i)); // it keeps last turn's shot, the ultimate too while a charge is left; else the first it can use
  charging=false; power=0; ai=null; clearHolds();
  const stink=[stinkTurn(p),lavaTurn(p)].filter(Boolean).join(' · '); // stink clouds age and drift, and they and the reek act on p (stink.js); lava ages and burns (dragon.js)
  const storm=stormsTurn(p); // weather events age, drift and form, and act on p (storms.js)
  const drop=cratesTurn(); // a supply crate parachutes in when one is due (crates.js)
  phase='banner'; bannerT=1.1;
  const sceneTag=matchT<0.5?SCENE.time.label+' '+SCENE.biome.label.toLowerCase()+' · ':'';
  const ult=ARMS[p.type][2], who=setup.teamSize>1?vehLabel(p)+' · ':'';
  const news=who+(stink?stink+' · ':'')+(earned?'Ultimate charged: '+ult.name+' ('+p.ults+'/'+ULT_MAX+')':p.snaredNow?'Snared: no driving this turn':p.mudNow?'Muddied: the aim swings by itself':(who?'':VEH[p.type].name+' · ')+'aim and fire');
  const mine=p.team===soloTeam(); // one player against the computer: your vehicle, or one of your team's the computer drives
  banner(mine?(p.isAI?'Your team':'Your turn'):p.name+"'s turn", sceneTag+(storm?storm+' · ':'')+(drop?drop+' · ':'')+news);
  setControls(!p.isAI); updateArms();
  startAI(p); // starts thinking during the banner
  lastShotTick(p); // its last shot's power, and the wind it was fired in, on the Fire gauge (hud.js)
  updateHud();
}
// one frame of driving p in dir (-1, 1), k frames' worth at 60 a second: false when it can't (no moves left, too steep, the
// world's end, or it's falling or being knocked back). Going over a drop starts a fall. It turns to face dir first, even where it
// can't move, so a vehicle can aim either way (it keeps that facing into its next turn; only the match's start faces the nearest enemy: newMatch)
function driveStep(p,dir,k){
  if(p.fall||p.shove) return false;
  p.facing=dir; if(p.moves<=0) return false;
  const step=Math.min(MOVE_SPEED*k,p.moves), nx=clamp(p.x+dir*step,20,WORLD_W-20);
  const wy=p.y+8, uphill=surfAt(p.x,wy)-surfAt(nx+dir*3,wy); // too steep to drive up, unless it floats
  if(!(uphill<5||VEH[p.type].hover||p.climb)||nx===p.x) return false; // (a crate's boost climbs anything, like a balloon)
  p.x=nx; const ny=restY(p); if(ny-p.y>FALL_STEP) startFall(p); else p.y=ny; p.moves=Math.max(0,p.moves-step); p.odo=(p.odo||0)+dir*step;
  if(lavas.length) lavaDrive(p); // driving into lava burns (dragon.js)
  return true;
}
function faceFoe(q){ const o=nearestFoe(q); if(o) q.facing=Math.sign(o.x-q.x)||q.facing; }
function clearHolds(){ for(const k in holds) holds[k]=false; for(const k in holdPtr) delete holdPtr[k]; }
function showScreen(id){ ['menu','play','over'].forEach(s=>$('#'+s).classList.toggle('hidden',s!==id)); if(id==='play') resize(); if(id==='menu'){ drawPreviews(); drawMapView(); placeShots(); demoKick(); } } // (a shot film a match interrupted starts over: demo.js)
function playing(){ return !$('#play').classList.contains('hidden'); }
function canAct(){ return phase==='aim' && !players[cur].isAI && !paused && !players[cur].fall; }

/* ---------- full screen ---------- */
// Mostly for phones, where the browser's bars eat the battlefield: the button in the stage's top-right corner toggles it,
// and on a touch screen Start match enters it (a tap is the gesture the browser needs). Hidden where the device can't do it.
const fsDoc=document, fsEl=fsDoc.documentElement, fsOK=!!(fsDoc.fullscreenEnabled||fsDoc.webkitFullscreenEnabled);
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
function setPaused(on){
  if(on===paused||on&&(!playing()||phase==='over')) return;
  paused=on; $('#pauseMenu').classList.toggle('hidden',!on);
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
$('#pauseRestart').addEventListener('click',()=>{ unpause(); newMatch(); });
$('#pauseQuit').addEventListener('click',()=>{ unpause(); newGame(); });
document.addEventListener('visibilitychange',()=>{ if(document.hidden) setPaused(true); });
window.addEventListener('resize',()=>{ pauseRedraw=true; }); // a resize clears the canvas: draw the frozen frame again

function fire(p,pw){
  p.lastPower=pw; p.lastWind=wind; p.lastAngle=worldAim(p); p.shots++;
  const vol=volleyOf(p,pw), W=MUZ[p.type].windup||0;
  // a wind-up (the Oak's trebuchet): every shell waits in the spoon while the arm whips up, and leaves it, in a puff of dust,
  // the frame the arm lets go (stepProjectiles; oakArm in vehicles.js counts the same frames down in windT)
  if(W){ for(const pr of vol){ pr.wait+=W; pr.gun=true; } p.windT=p.windN=W; p.throwS=undefined; }
  projectiles.push(...vol);
  if(armOf(p).lunge) p.towed=true; // the crocodile rolls itself: nothing else moves it meanwhile (croc.js)
  if(armOf(p).ult) p.ults--; // (it stays picked: nextTurn keeps it if a charge is left)
  if(!W){ muzzleBlast(p); p.recoil=6; }
  charging=false; power=0; phase='flight'; acc=0;
  setControls(false); clearHolds(); updateArms();
}

function update(dt){
  if(phase==='loading'){ if(loadStep()){ nextTurn(); snapCamera(); resetPerfWatch(); } tickHud(players[cur]); return; } // loaded: the first turn (loading.js; the slow loading frames never count as slow: main.js)
  const p=players[cur];
  if(phase!=='over') matchT+=dt;
  stepShoves(dt); stepFalls(dt); // vehicles knocked back, falling or sinking (combat.js)
  if(p.isAI && (phase==='banner'||phase==='aim')) thinkAI();
  if(phase==='banner'){
    bannerT-=dt;
    if(bannerT<=0){ phase='aim'; turnT=TURN_S; }
  } else if(phase==='aim'){
    if(p.hp<=0){ charging=false; setControls(false); clearHolds(); phase='settle'; endT=1.2; } // it drove into the hazard: the turn, and likely the match, is over
    else if(p.isAI){
      if(ai&&ai.drive){ // out of reach (or too close, or in a stink cloud): it drives toward its target (or away, or out), then thinks again from there (planAI)
        ai.t+=dt; if(ai.t>0.4){
          const go=ai.crate?!ai.crate.gone&&aiCanDrive(p,ai.drive,false,true):(!ai.escape||stinkAt(p,p.x,p.y,AI_STINK_PAD)||lavaAt(p,p.x,p.y,AI_STINK_PAD))&&aiCanDrive(p,ai.drive,ai.away,ai.escape);
          if(go&&driveStep(p,ai.drive,dt*60)) stormVehicle(p);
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
      const ad=p.mudNow||armOf(p).lunge?0:(holds.up?1:0)-(holds.down?1:0); // a tap turns the gun one whole degree; held, it turns on smoothly after AIM_WAIT, speeding up
      if(p.mudNow){ p.mudT+=dt; p.angle=mudAim(p,p.mudT); } // muddied: the aim swings by itself (croc.js)
      if(!ad) aimHeld=-1;
      else if(aimHeld<0){ aimHeld=0; p.angle=aimClamp(p.type,Math.round(p.angle)+ad); }
      else { aimHeld+=dt; if(aimHeld>AIM_WAIT) p.angle=aimClamp(p.type,p.angle+ad*Math.min(60,20+(aimHeld-AIM_WAIT)*80)*dt); }
      if((holds.left||holds.right) && !charging) driveStep(p,holds.left?-1:1,k);
      if(charging&&dragPtr===null) power=((performance.now()-chargeStart)%CHARGE_MS)/CHARGE_MS*100; // (a drag sets it: input.js)
      stormVehicle(p); // driving into a lightning column or a cyclone (storms.js)
      if(turnT<=0){ charging=false; setControls(false); clearHolds(); banner("Time's up",p.name+' loses the turn',1300); phase='settle'; endT=1.2; }
    }
  } else if(phase==='flight'){
    acc+=dt; let n=0;
    while(acc>=1/60 && n<8){ acc-=1/60; stepProjectiles(); n++; }
    if(projectiles.length===0){ phase='settle'; endT=0.7; }
  } else if(phase==='settle'){
    endT-=dt;
    const falling=players.some(q=>q.fall||q.shove); // the next shot aims on the final ground, once everything has landed
    if(endT<=0 && (endT<-1.5&&!falling || !debrisAirborne()&&!falling || endT<-8)){
      noteFalls(); if(aliveTeams().length<2) gameOver(); // all but one team wiped out (or every one: a draw)
      else if(!doubleOn && sdLeft().due){ // every vehicle still in it has had its DOUBLE_TURNS turns, or the clock has passed SD_T: Sudden Death
        doubleOn=true; $('#dbl').classList.add('on'); updateStormHud(); // (rain sweeps in: storms.js)
        banner('Sudden Death','Every hit counts twice · an ultimate charge every turn · lightning strikes everyone at every turn',2600); endT=2.6; } // (then its first lightning, once it's read)
      else if(doubleOn && !sdZapped){ sdZapped=true; sdStrike(); endT=0.9; } // Sudden Death's lightning hits every vehicle, then the turn passes (or the match ends) once it's done
      else nextTurn();
    }
  } else if(phase==='over') tickEnding(dt);
  tickEffects(dt); tickStorms(dt); tickStinks(dt); tickLava(dt); tickCrates(dt);
  tickHud(p); artTick(); // (one step of the tags' art measured a frame: vehicles.js)
}
// how far off Sudden Death is: seconds left on the clock, and the most turns any vehicle still in it has to start (due: either has run out)
function sdLeft(){
  const s=Math.max(0,SD_T-matchT), n=Math.max(0,...players.map(q=>q.hp>0?DOUBLE_TURNS-q.turns:0));
  return {s,n,due:s<=0||n<=0};
}
// the order the teams fell in: teamFell[t] counts up as teams are found wiped out at the end of a turn (null while still in it), so
// teams gone in the same turn share a place. overPlace[t]: the team's place, 1 for the winners (or those sharing a draw), counting the
// teams that did better
const teamFell=Array(TEAMS_MAX).fill(null); let fallN=0, overPlace=[];
function noteFalls(){ let any=false; for(const t of teamIds()) if(teamFell[t]===null&&!teamAlive(t)){ teamFell[t]=fallN; any=true; } if(any) fallN++; }
const fellRank=t=>teamFell[t]===null?Infinity:teamFell[t]; // higher lasted longer
function gameOver(){
  phase='over'; overT=0; noteFalls();
  const alive=aliveTeams(), wt=alive.length===1?alive[0]:null; // the winning team, or null for a draw
  overPlace=teamIds().map(t=>1+teamIds().filter(u=>fellRank(u)>fellRank(t)).length);
  const w=overWin=wt===null?null:players.filter(q=>q.team===wt&&q.hp>0), mine=wt===null?[]:players.filter(q=>q.team===wt);
  const c=wt===null?'#c7ccd9':COLORS[wt], o=$('#over'), m=Math.floor(matchT/60), s=Math.floor(matchT%60);
  const title=wt===null?(setup.teams>2||setup.teamSize>1?'Draw':'Both destroyed'):teamName(wt)==='You'?'You win':teamName(wt)+' wins';
  $('#winner').textContent=$('#winner').dataset.t=title;
  const scene=SCENE.time.label+' '+SCENE.biome.label.toLowerCase();
  $('#overSub').textContent=!w?'Nobody left standing. Call it a draw.':(mine.length>1?w.length+' of '+mine.length+' still standing':VEH[w[0].type].name)+' · '+scene;
  $('#overStats').innerHTML=`<span><b>${m}:${s<10?'0':''}${s}</b>Match time</span>`; // (the table has the rest)
  // a column per team: with two, team 0's on the left as in the picture; with more, in the order they placed, each with its place. Its
  // name (and the winners' badge), then a line per vehicle: its number (as on its tag) and kind, HP left, shots, damage it dealt to
  // the enemy, KOs
  const order=setup.teams>2?teamIds().sort((a,b)=>overPlace[a]-overPlace[b]):teamIds(), PLACE=['1st','2nd','3rd','4th'];
  $('#overRoll').innerHTML=order.map(t=>{ const T=players.filter(q=>q.team===t);
    const badge=t===wt?(T.length>1?'Winners':'Winner'):setup.teams<3?'':wt===null&&overPlace[t]===1?'Draw':PLACE[overPlace[t]-1];
    return `<div class="side" style="--tc:${COLORS[t]};--tct:${TEAM_TXT[t]}"><h3><b></b>${escHtml(teamName(t))}${badge?'<em>'+badge+'</em>':''}</h3>`+
      '<table><thead><tr><th>Vehicle</th><th>HP</th><th>Shots</th><th>Damage</th><th>KOs</th></tr></thead><tbody>'+T.map(q=>{ const cpu=q.isAI&&!setup.cpu[t];
      return `<tr class="${q.hp>0?'':'gone'}"><td><b>${setup.teamSize>1?q.slot+1:t+1}</b>${VEH[q.type].name}${cpu?'<small>AI</small>':''}</td>`+
        `<td>${q.hp>0?Math.ceil(q.hp):'–'}</td><td>${q.shots}</td><td>${Math.round(q.dealt)}</td><td>${q.kos}</td></tr>`; }).join('')+'</tbody></table></div>'; }).join('');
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
function showResults(){ showScreen('over'); openResult(); }
function skipEnding(e){ if(phase==='over'&&playing()&&!e.repeat) showResults(); }
window.addEventListener('pointerdown',skipEnding); window.addEventListener('keydown',skipEnding);
