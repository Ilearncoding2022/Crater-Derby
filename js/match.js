// Match flow: setup, turn order, firing, the phase state machine and game over
'use strict';

/* ---------- match ---------- */
function newMatch(){
  showScreen('play'); resize(); genTerrain();
  const isAI=setup.mode==='ai';
  players=[0,1].map(i=>{
    const V=VEH[setup.pick[i]];
    const x= i===0 ? 80+Math.random()*150 : WORLD_W-80-Math.random()*150;
    return {id:i, type:setup.pick[i], hp:V.hp, x, y:gAt(x)-8, facing:i===0?1:-1, angle:Math.max(45,V.minAngle||0), moves:V.move,
            isAI:isAI&&i===1, aiShots:0, name: isAI?(i===0?'You':'Computer'):('Player '+(i+1)), color:COLORS[i]};
  });
  projectiles=[]; particles=[]; texts=[]; effects=[]; shake=0; slowT=0; cam.bump=0; acc=0; matchT=0; doubleOn=false; charging=false; power=0; ai=null;
  clearHolds(); resetPerfWatch();
  cur=Math.random()<0.5?0:1; nextTurn(); // nextTurn flips cur, so either side may open
  $('#dbl').classList.add('hidden');
  updateHud();
}
function nextTurn(){
  cur=1-cur; const p=players[cur];
  wind=Math.round((Math.random()*2-1)*10);
  p.moves=VEH[p.type].move;
  charging=false; power=0; ai=null; clearHolds();
  for(const q of players) faceFoe(q);
  phase='banner'; bannerT=1.1;
  const sceneTag=matchT<0.5?SCENE.time.label+' '+SCENE.biome.label.toLowerCase()+' · ':'';
  banner(p.name==='You'?'Your turn':p.name+"'s turn", sceneTag+VEH[p.type].name+' · aim and fire');
  setControls(!p.isAI);
  startAI(p); // starts thinking during the banner
  const lt=$('#lastTick'); if(p.lastPower!==undefined){ lt.style.left=p.lastPower+'%'; lt.classList.remove('hidden'); } else lt.classList.add('hidden');
  updateHud();
}
function faceFoe(q){ const o=players[1-q.id]; if(o) q.facing=Math.sign(o.x-q.x)||q.facing; }
function clearHolds(){ for(const k in holds) holds[k]=false; for(const k in holdPtr) delete holdPtr[k]; }
function showScreen(id){ ['menu','play','over'].forEach(s=>$('#'+s).classList.toggle('hidden',s!==id)); if(id==='play') resize(); if(id==='menu') drawPreviews(); }
function playing(){ return !$('#play').classList.contains('hidden'); }
function canAct(){ return phase==='aim' && !players[cur].isAI; }

function fire(p,pw){
  p.lastPower=pw;
  projectiles.push(spawn(p,pw));
  muzzleBlast(p); p.recoil=6; charging=false; power=0; phase='flight'; acc=0;
  setControls(false); clearHolds();
}

function update(dt){
  const p=players[cur];
  if(phase!=='over'){
    matchT+=dt;
    if(!doubleOn && matchT>=DOUBLE_AT){ doubleOn=true; $('#dbl').classList.remove('hidden'); banner('Double damage','Every hit now counts twice',1600); }
  }
  if(p.isAI && (phase==='banner'||phase==='aim')) thinkAI();
  if(phase==='banner'){
    bannerT-=dt;
    if(bannerT<=0){ phase='aim'; turnT=TURN_S; }
  } else if(phase==='aim'){
    if(p.isAI){
      if(ai){ // null while still thinking (finishes within a frame or two of the banner)
      ai.t+=dt;
      if(ai.t>0.5){ p.angle+= Math.sign(ai.ang-p.angle)*Math.min(Math.abs(ai.ang-p.angle), 60*dt); }
      if(ai.t>1.2 && !ai.charging && Math.abs(ai.ang-p.angle)<0.5){ ai.charging=true; charging=true; chargeStart=performance.now(); }
      if(ai.charging){ power=((performance.now()-chargeStart)%CHARGE_MS)/CHARGE_MS*100; if(power>=ai.pw){ p.aiShots++; fire(p,ai.pw); } }
      }
    } else {
      turnT-=dt;
      const k=dt*60;
      const mn=VEH[p.type].minAngle||0;
      if(holds.up) p.angle=clamp(p.angle+0.9*k,mn,90);
      if(holds.down) p.angle=clamp(p.angle-0.9*k,mn,90);
      if((holds.left||holds.right) && p.moves>0 && !charging){
        const dir=holds.left?-1:1; const step=Math.min(MOVE_SPEED*k,p.moves);
        const nx=clamp(p.x+dir*step,20,WORLD_W-20);
        const uphill=gAt(p.x)-gAt(nx+dir*3);
        if(uphill<5 && nx!==p.x){ p.x=nx; p.y=gAt(p.x)-8; p.moves=Math.max(0,p.moves-step); p.odo=(p.odo||0)+dir*step; faceFoe(p); }
      }
      if(charging) power=((performance.now()-chargeStart)%CHARGE_MS)/CHARGE_MS*100;
      if(turnT<=0){ charging=false; setControls(false); clearHolds(); banner("Time's up",p.name+' loses the turn',1300); phase='settle'; endT=1.2; }
    }
  } else if(phase==='flight'){
    acc+=dt; let n=0;
    while(acc>=1/60 && n<8){ acc-=1/60; stepProjectiles(); n++; }
    if(projectiles.length===0){ phase='settle'; endT=0.7; }
  } else if(phase==='settle'){
    endT-=dt;
    if(endT<=0 && (endT<-1.5 || !debrisAirborne())){ // the next shot aims on the final ground
      const dead=players.filter(q=>q.hp<=0);
      if(dead.length){ gameOver(); } else nextTurn();
    }
  }
  tickEffects(dt);
  tickHud(p);
}
function gameOver(){
  phase='over';
  const alive=players.filter(q=>q.hp>0);
  let title, sub;
  if(alive.length===1){ const w=alive[0]; title= setup.mode==='ai'?(w.id===0?'You win':'Computer wins'):w.name+' wins'; sub=VEH[w.type].name+' survives with '+w.hp+' HP'; }
  else { title='Both destroyed'; sub='Nobody left standing. Call it a draw.'; }
  $('#winner').textContent=title; $('#overSub').textContent=sub;
  setTimeout(()=>showScreen('over'),1700);
}
