// Setup menu: the teams' frames and the vehicle gallery they are filled from by dragging, the map options and their preview, plus the results screen's picture of the teams
'use strict';

/* ---------- menu previews ---------- */
// a vehicle drawn into canvas cv as the menu shows it: the real in-game model on a strip of ground, facing into the arena (facing).
// 'random' is the tank's shadow with a question mark on it. Drawn at the size it was first made (1/VEH_SIZE of the battlefield's).
// move: a gallery card's drive on the spot (tickGallery), at time t: its wheels roll, legs walk and wings beat as they do driving in
// the match, and the floor's line slides back under it
let shadowCv=null, vehCv=null, floorCv=null; // (spare canvases: the shadow is cut from one, the model and its reflection drawn on the others)
const FLOOR_A=0.34, FLOOR_FADE=0.16; // the reflection's strength at the wheels, and how far down it fades out, as a share of the picture's height
// src (a canvas the size of c's) mirrored about device row gy onto c, below that row only, fading out over fade px
function mirrorUnder(c,src,gy,fade){
  const W=c.canvas.width, H=c.canvas.height; floorCv=scratchCv(floorCv,W,H); const m=floorCv.getContext('2d');
  m.setTransform(1,0,0,1,0,0); m.clearRect(0,0,floorCv.width,floorCv.height);
  m.save(); m.translate(0,2*gy); m.scale(1,-1); m.drawImage(src,0,0,W,H,0,0,W,H); m.restore();
  m.globalCompositeOperation='destination-in'; const f=m.createLinearGradient(0,gy,0,gy+fade); f.addColorStop(0,`rgba(0,0,0,${FLOOR_A})`); f.addColorStop(1,'rgba(0,0,0,0)');
  m.fillStyle=f; m.fillRect(0,0,W,H); m.globalCompositeOperation='source-over'; m.clearRect(0,0,W,gy);
  c.save(); c.setTransform(1,0,0,1,0,0); c.drawImage(floorCv,0,0,W,H,0,0,W,H); c.restore();
}
// how far each vehicle's picture reaches from where it stands (q.x, q.y), in menu units, facing right: {l, r, up} (l negative).
// Found once per type by drawing it still on a scratch canvas and finding its solid pixels (its soft shadows don't count)
const vehReach={};
function vehExtent(type){
  if(vehReach[type]) return vehReach[type];
  const K=2, X=150, Y=200, W=300*K, H=240*K, cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const g=cv.getContext('2d',{willReadFrequently:true}), q={preview:true,id:0,type,hp:VEH[type].hp,x:X,y:Y,facing:1,angle:startAim(type)}, main=ctx;
  g.setTransform(K,0,0,K,0,0); g.translate(X,Y+VEH_A); g.scale(1/VEH_SIZE,1/VEH_SIZE); g.translate(-X,-Y-VEH_A);
  ctx=g; try{ drawVehicle(q,0); } finally{ ctx=main; }
  const D=g.getImageData(0,0,W,H).data; let x0=W, x1=0, y0=H;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) if(D[(y*W+x)*4+3]>160){ if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; }
  return vehReach[type]=x1<x0?{l:-60,r:60,up:80}:{l:x0/K-X,r:(x1+1)/K-X,up:Y-y0/K};
}
// a vehicle's picture sits centred across its canvas, standing on the floor ROOM_DOWN from the bottom, and is drawn smaller where it
// wouldn't otherwise fit with ROOM_PAD to spare (room for its bounce, wingbeats and waves while it drives)
const ROOM_DOWN=17, ROOM_PAD=6;
function paintVeh(cv,veh,facing=1,floor=true,move=null,t=0){
  const r={width:cv.clientWidth,height:cv.clientHeight}; if(r.width<1) return; // hidden
  const d=window.devicePixelRatio||1, W=Math.round(r.width*d), H=Math.round(r.height*d);
  if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; } // (only when it changes: a card's drive repaints it every frame)
  const rnd=veh==='random', type=rnd?'tank':veh, E=vehExtent(type);
  const s=Math.min(r.width/150,r.height/118,r.width/(E.r-E.l+2*ROOM_PAD),r.height/(E.up+ROOM_DOWN+ROOM_PAD)); // world units shown: the tallest vehicle plus the ground strip, or more
  const c=cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,W,H); c.setTransform(d*s,0,0,d*s,0,0);
  const w=r.width/s, h=r.height/s, muted=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
  const q={preview:true,id:0,type,hp:VEH[type].hp,x:w/2-facing*(E.l+E.r)/2,y:h-ROOM_DOWN,facing,angle:startAim(type)};
  if(move) Object.assign(q,{roam:true,odo:move.odo,drv:move.drv,flap:move.flap,ant:move.ant});
  c.globalAlpha=0.3; c.strokeStyle=muted; c.lineWidth=2; c.lineCap='round';
  if(move){ c.setLineDash([14,9]); c.lineDashOffset=move.odo*facing*VEH_S/VEH_SIZE; } // (at the wheels' speed as drawn)
  c.beginPath(); c.moveTo(w/2-58,q.y+13); c.lineTo(w/2+58,q.y+13); c.stroke(); c.globalAlpha=1; c.setLineDash([]);
  const main=ctx, big=g=>{ g.translate(q.x,q.y+VEH_A); g.scale(1/VEH_SIZE,1/VEH_SIZE); g.translate(-q.x,-q.y-VEH_A); };
  if(!rnd){ // the model on a polished floor (unless floor is off): drawn on its own, mirrored under its wheels fading out, then itself on top
    if(!floor){ c.save(); big(c); ctx=c; try{ drawVehicle(q,t); } finally{ ctx=main; c.restore(); } return; }
    vehCv=scratchCv(vehCv,cv.width,cv.height); const g=vehCv.getContext('2d'); g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,cv.width,cv.height);
    g.setTransform(d*s,0,0,d*s,0,0); big(g); ctx=g; try{ drawVehicle(q,t); } finally{ ctx=main; }
    mirrorUnder(c,vehCv,Math.round(d*s*(q.y+VEH_A+(9-VEH_A)*VEH_S/VEH_SIZE)),cv.height*FLOOR_FADE);
    c.save(); c.setTransform(1,0,0,1,0,0); c.drawImage(vehCv,0,0,cv.width,cv.height,0,0,cv.width,cv.height); c.restore(); return; }
  if(!shadowCv) shadowCv=document.createElement('canvas');
  shadowCv.width=cv.width; shadowCv.height=cv.height; const g=shadowCv.getContext('2d'); g.setTransform(d*s,0,0,d*s,0,0); big(g);
  ctx=g; try{ drawVehicle(q,0); } finally{ ctx=main; }
  g.setTransform(1,0,0,1,0,0); g.globalCompositeOperation='source-in'; g.fillStyle=muted; g.fillRect(0,0,cv.width,cv.height); g.globalCompositeOperation='source-over';
  c.save(); c.setTransform(1,0,0,1,0,0); c.globalAlpha=0.4; c.drawImage(shadowCv,0,0); c.restore();
  c.font='700 58px Fredoka, sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round'; c.lineWidth=7; c.strokeStyle=VEH_INK; c.fillStyle='#fff';
  c.strokeText('?',q.x,q.y-30); c.fillText('?',q.x,q.y-30);
}
// a small still picture of a vehicle, THUMB_W by THUMB_H css px, as an image URL (the HUD's roster chips: updateHud), made once
// per kind, facing and screen density
const THUMB_W=40, THUMB_H=24, thumbs={};
function vehThumb(type,facing){
  const d=Math.max(2,window.devicePixelRatio||1), key=type+facing+'@'+d; if(thumbs[key]) return thumbs[key];
  const E=vehExtent(type), down=12, s=Math.min(THUMB_W/(E.r-E.l+4),THUMB_H/(E.up+down+2)), w=THUMB_W/s, h=THUMB_H/s;
  const cv=document.createElement('canvas'); cv.width=Math.round(THUMB_W*d); cv.height=Math.round(THUMB_H*d);
  const c=cv.getContext('2d'), q={preview:true,id:0,type,hp:VEH[type].hp,x:w/2-facing*(E.l+E.r)/2,y:h-down-1,facing,angle:startAim(type)}, main=ctx;
  c.setTransform(d*s,0,0,d*s,0,0); c.translate(q.x,q.y+VEH_A); c.scale(1/VEH_SIZE,1/VEH_SIZE); c.translate(-q.x,-q.y-VEH_A);
  ctx=c; try{ drawVehicle(q,0); } finally{ ctx=main; }
  const url=cv.toDataURL(); cv.width=cv.height=0; return thumbs[key]=url;
}
// every menu canvas: the gallery's cards, and the frames that have a vehicle
function drawPreviews(){
  $$('.cards .card').forEach(card=>{
    let cv=card.querySelector('canvas.veh');
    if(!cv){ cv=document.createElement('canvas'); cv.className='veh'; cv.setAttribute('aria-hidden','true'); card.prepend(cv); }
    paintVeh(cv,card.dataset.veh,1,true,roams[card.dataset.veh],roamT);
  });
  paintFrames();
}
// The gallery's vehicles drive on the spot while the menu is up, at half the match's driving speed. A die-cast vehicle costs about as much
// to draw as the rest of the menu, so the cards are repainted in turn, as many a frame as fit in ROAM_MS (the motion itself keeps
// time, each card showing it as of its own repaint); cards scrolled out of view are passed over. With reduced motion they stand still
const ROAM_V=30*MOVE_SPEED, ROAM_MS=2.5, roams={}; let roamT=0, roamNext=0;
function tickGallery(dt){
  if(reduceMotion||$('#menu').classList.contains('hidden')) return;
  roamT+=dt;
  const cards=$$('.cards .card').filter(c=>VEH[c.dataset.veh]), t0=performance.now();
  for(const c of cards){ const v=c.dataset.veh, m=roams[v]??={type:v,facing:1,odo:0}; m.odo+=ROAM_V*dt; driveTick(m,ROAM_V*dt,dt); } // (bounce, wingbeats and antennas: vehicles.js)
  for(let n=0;n<cards.length&&performance.now()-t0<ROAM_MS;n++){ const c=cards[roamNext%cards.length], cv=c.querySelector('canvas.veh'); roamNext=(roamNext+1)%cards.length;
    const b=cv?.getBoundingClientRect(); if(!b||b.bottom<0||b.top>innerHeight) continue;
    paintVeh(cv,c.dataset.veh,1,true,roams[c.dataset.veh],roamT); }
}
window.addEventListener('resize',drawPreviews);
// results screen: each team on its own floating chunk of the battlefield's ground, cel-shaded and outlined like the terrain. With two,
// team 0's on the left as they started and the winners' a step up; with more, a podium: the winners in the middle-left, highest, the
// runners-up to their left, then the rest to the right in the order they placed, each place a step lower (shared places level).
// Survivors stand under their tags; wrecks stand grey, untagged and smoking as in the match.
// The picture runs on the main loop (tickResult) for the smoke and the tags' bob; with reduced motion it is drawn once, the smoke held still.
const RES_STEP=112, RES_GAP=72, RES_EDGE=10, RES_LIFT=26, RES_PODIUM=20, RES_K=1.6, RES_MAX=960, RES_SMOKE=3.5; // spacing (clear of the tags), gap between chunks, room at each end, the winners' step up (a podium's steps with more teams), px per unit wanted, widest px, puffs a second per wreck
let resView=null; // the picture: its vehicles, smoke (puffs placed from their wreck, so a resize keeps them) and, once laid out, its canvas and scale
function openResult(){
  const wt=overWin?overWin[0].team:null, N=setup.teams, pl=overPlace.slice();
  // left to right: with two teams, as they started; with more, runners-up, winners, then the rest by place
  const byPlace=teamIds().sort((a,b)=>pl[a]-pl[b]), order=N<3?teamIds():[byPlace[1],byPlace[0],...byPlace.slice(2)];
  const at=[]; order.forEach((t,i)=>{ at[t]=i; });
  const qs=players.map(p=>{ const q={preview:true,id:p.id,team:p.team,slot:p.slot,type:p.type,facing:at[p.team]<(N-1)/2?1:-1,smokeAcc:Math.random()};
    return p.hp>0?Object.assign(q,{hp:p.hp,angle:startAim(p.type)}):Object.assign(q,{hp:0,dead:true,deathT:9,deathSpin:0,angle:45}); });
  resView={wt,qs,puffs:[],t:0,N,at,pl};
  for(let i=0;i<90;i++) resSmoke(1/30); // open on columns of smoke already up
  drawResult();
}
function drawResult(){
  const R=resView; if(!R) return;
  const hero=$('#over .hero'), cv=$('#overVeh'), N=R.N, n=Math.max(...R.qs.map(q=>R.qs.filter(o=>o.team===q.team).length));
  // pw: a chunk's half width; lift(t): how far team t's chunk stands up (the winners' step, or its podium step)
  const pw=62+(n-1)*RES_STEP/2, W0=N*2*pw+(N-1)*RES_GAP+2*RES_EDGE, liftOf=t=>N<3?(t===R.wt?RES_LIFT:0):(N-R.pl[t])*RES_PODIUM, lift=Math.max(...R.at.map((_,t)=>liftOf(t)));
  const H0=Math.max(110,...R.qs.map(q=>q.dead?VEH_BOX[q.type].top+20:tagFloorNow(q)+102))+lift+30; // world units tall: the tags, wrecks and smoke over the lower chunk, the step, the chunks' depth
  const ar=Math.max(2,W0/H0); hero.style.aspectRatio=ar; hero.style.width=Math.min(W0*RES_K,RES_MAX,innerWidth-36,Math.max(180,innerHeight*0.34)*ar)+'px'; // (a third of the screen tall at most, so the table and buttons fit)
  const r={width:cv.clientWidth,height:cv.clientHeight}; if(r.width<1) return; // results hidden (its layout size: the opening pop scales it)
  const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
  const s=Math.min(r.height/H0,r.width/W0), W=r.width/s, H=r.height/s, gy=(H+H0)/2-28, x0=(W-W0)/2+RES_EDGE+pw;
  R.chunks=R.at.map((i,t)=>({cx:x0+i*(2*pw+RES_GAP),gy:gy-liftOf(t),pw})); // (indexed by team)
  R.chunks.forEach((C,k)=>{ const T=R.qs.filter(q=>q.team===k); T.forEach((q,i)=>{ q.x=C.cx+(i-(T.length-1)/2)*RES_STEP; q.y=C.gy-8; }); });
  Object.assign(R,{cv,c:cv.getContext('2d'),d,s});
  // the sunburst sits behind the winners' chunk
  if(R.wt!==null){ const C=R.chunks[R.wt], O=$('#over'), X=$('#over .rays').style;
    let hx=0, hy=0; for(let e=hero;e&&e!==O;e=e.offsetParent){ hx+=e.offsetLeft; hy+=e.offsetTop; } // the hero's place in #over (through .res; offsets, so the opening pop's scale doesn't count)
    X.setProperty('--wx',hx+C.cx*s+'px'); X.setProperty('--wy',Math.min(hy+(C.gy-40)*s,O.clientHeight-hero.offsetHeight*0.3)+'px'); X.setProperty('--wr',(2*pw+20)*s*2.6+'px'); }
  paintResult();
}
// a floating chunk of the scene's ground, pw half wide, its top at gy
function groundChunk(c,cx,gy,pw,ink){
  const B=SCENE.biome, P=new Path2D(); P.moveTo(cx-pw-2,gy); P.lineTo(cx+pw+2,gy); P.quadraticCurveTo(cx+pw+5,gy+4,cx+pw-5,gy+9); P.lineTo(cx+pw*0.35,gy+16);
  P.quadraticCurveTo(cx,gy+20,cx-pw*0.35,gy+16); P.lineTo(cx-pw+5,gy+9); P.quadraticCurveTo(cx-pw-5,gy+4,cx-pw-2,gy); P.closePath();
  c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=OW*2; c.stroke(P);
  // cap bands (lit, base, shade), then soil lit on the left and shaded on the right, over a deeper stratum
  c.save(); c.clip(P); const x0=cx-pw-9, W=pw*2+18, band=(col,x,y,w)=>{ c.fillStyle=fgColor(col); c.fillRect(x,gy+y,w,40); };
  band(B.cap.hi,x0,-1,W); band(B.cap.mid,x0,1.2,W); band(B.cap.lo,x0,3.6,W); band(B.soil.base,x0,5.2,W); band(B.soil.mid,cx+pw*0.2,5.2,pw); band(B.soil.deep,x0,13,W);
  c.restore();
}
function paintResult(){
  const R=resView, c=R.c, ink=inkColor(); if(!c) return;
  c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,R.cv.width,R.cv.height); c.setTransform(R.d*R.s,0,0,R.d*R.s,0,0);
  for(const k of R.chunks) groundChunk(c,k.cx,k.gy,k.pw,ink);
  // the wrecks' smoke as the match draws it (drawEffects): dark cartoon puffs that shrink away at the end of their life
  const puffs=R.puffs.map(u=>{ const q=R.qs[u.q], f=1-clamp(u.life/u.max,0,1);
    return {x:q.x+u.dx,y:q.y+u.dy,r:u.r*(f>0.75?1-(f-0.75)*3.2:1),col:['#6e6a7a','#46424f'],a:Math.min(1,u.life*2)*0.9}; }).filter(u=>u.r>0.3);
  const main=ctx; ctx=c; try{ for(const q of R.qs) drawVehicle(q,0); drawPuffs(c,puffs,ink); for(const q of R.qs) if(!q.dead) drawTag(q,R.t); } finally{ ctx=main; }
}
// the wrecks' smoke over dt seconds, as vehicleSmoke and tickEffects make and move it in the match
function resSmoke(dt){
  const R=resView, k=dt*60;
  R.qs.forEach((q,i)=>{ if(!q.dead) return; q.smokeAcc+=dt*RES_SMOKE*WRECK_PUFFS;
    while(q.smokeAcc>=1){ q.smokeAcc-=1; R.puffs.push({q:i,dx:(Math.random()*2-1)*6,dy:-WRECK_SMOKE_Y,r:7+Math.random()*7,vx:(Math.random()*2-1)*0.25,vy:-0.9-Math.random()*0.5,life:2.4+Math.random(),max:3.2}); } });
  for(const u of R.puffs){ u.life-=dt; u.dx+=(u.vx+wind*0.03)*k; u.dy+=u.vy*k; u.vy*=Math.pow(0.985,k); u.r+=6*dt; }
  R.puffs=R.puffs.filter(u=>u.life>0);
}
function tickResult(dt){ if(!resView||!resView.c||reduceMotion) return; resView.t+=dt; resSmoke(dt); paintResult(); }
function resultShown(){ return !$('#over').classList.contains('hidden'); }
window.addEventListener('resize',()=>{ if(resultShown()) drawResult(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',drawPreviews);

/* ---------- teams and vehicle picks ---------- */
// Each team (setup.teams of them) has a panel beside the gallery, teams 0 and 2 on the left and 1 and 3 on the right, with
// setup.teamSize frames, one per vehicle. Drag a card (or Random) from the gallery into a frame to pick it, a frame's vehicle onto
// another frame to swap the two, or off the frames to empty its frame. A team's Player / CPU switch says who drives it, and in a
// player team each frame has its own player / CPU switch too. Random all fills every frame of its team with a real vehicle, all
// different (pressing it again picks again), and Random all for every team (#rndBoth, over the gallery) does that for each. The
// match can start any time: a frame still empty then gets a random vehicle (roster in match.js).
// Dragging runs on pointer events, so touch works too. Hovering over a card or focusing it shows its details (#vehInfo); tapping it
// (or Enter) opens its shots under its row (demo.js).
const slotTag=t=>t===soloTeam()||lobby.linked&&t===myTeam()?'You':'P'+(t+1); // a player team's frame's driver
const vehName=v=>v==='random'?'Random':VEH[v].name;
function buildTeams(){
  for(let t=0;t<TEAMS_MAX;t++) $('#team'+t).innerHTML='<h3><b></b><button class="tname" title="Tap to rename"></button><button class="drv"></button><button class="rndAll">Random all</button></h3>'+Array.from({length:TEAM_MAX},(_,s)=>
    `<div class="frame" data-s="${s}"><i>${s+1}</i><canvas class="veh" aria-hidden="true"></canvas><span class="what"></span><button class="who"></button></div>`).join('');
  $$('.team .frame').forEach(f=>{ const t=+f.closest('.team').dataset.team, s=+f.dataset.s, S=setup.slots[t][s];
    f.querySelector('.who').addEventListener('click',()=>{ if(!setup.cpu[t]&&ownsTeam(t)){ S.cpu=!S.cpu; showPicks(); } });
    f.addEventListener('pointerdown',e=>{ if(S.veh&&!e.target.closest('.who')&&ownsTeam(t)) dragStart(e,S.veh,{t,s}); }); }); // (linked over wifi, only this device's own teams: lobby.js)
  for(let t=0;t<TEAMS_MAX;t++){ const T=$('#team'+t);
    T.querySelector('.tname').addEventListener('click',()=>renameTeam(t));
    T.querySelector('.drv').addEventListener('click',()=>{ if(lobby.linked) return; setup.cpu[t]=!setup.cpu[t]; showPicks(); });
    T.querySelector('.rndAll').addEventListener('click',()=>{ if(!ownsTeam(t)) return; randomTeam(t); showPicks(); }); }
}
function randomTeam(t){
  const k=PICKS.filter(vehOK); for(let i=k.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [k[i],k[j]]=[k[j],k[i]]; } // shuffled, so no two alike
  setup.slots[t].slice(0,setup.teamSize).forEach((S,s)=>{ S.veh=k[s]; });
}
$('#rndBoth').addEventListener('click',()=>{ for(const t of teamIds()) if(ownsTeam(t)) randomTeam(t); showPicks(); });
function showPicks(){
  const n=setup.teamSize; showSetupRow();
  for(let t=0;t<TEAMS_MAX;t++){ const T=$('#team'+t), nb=T.querySelector('button.tname'), cpuTeam=setup.cpu[t]; T.classList.toggle('solo',n===1);
    T.classList.toggle('hidden',t>=setup.teams);
    const own=ownsTeam(t); T.classList.toggle('mine',lobby.linked&&t===myTeam()); T.classList.toggle('theirs',!own); // (linked over wifi: lobby.js)
    if(nb){ nb.textContent=teamName(t); nb.setAttribute('aria-label',teamName(t)+(own?': rename':'')); nb.classList.toggle('ro',!own); } // (being renamed, it's an input for now)
    const devName=serving()?seatName(teamDev(t)):'the other device'; // (with a server: Player 1's or Player 2's)
    const d=T.querySelector('.drv'); d.textContent=cpuTeam?'AI':!lobby.linked?'Player':t===myTeam()?'This device':serving()?devName:'Other device'; d.classList.toggle('cpu',cpuTeam); d.disabled=lobby.linked;
    d.setAttribute('aria-label',teamName(t)+(cpuTeam?': the AI drives it':': players drive it')); d.title=lobby.linked?(cpuTeam?'The AI drives it':t===myTeam()?'Played on this device':'Played on '+devName+(serving()?'’s device':'')):'Who drives this team: tap to switch';
    T.querySelector('.rndAll').disabled=!own; T.querySelector('.rndAll').setAttribute('aria-label','Random vehicles for '+teamName(t)+(n>1?"'s whole team":''));
    T.querySelectorAll('.frame').forEach(f=>{ const s=+f.dataset.s, S=setup.slots[t][s], cpu=slotCPU(t,s), what=S.veh?vehName(S.veh):'';
      f.classList.toggle('hidden',s>=n); f.classList.toggle('empty',!S.veh);
      const wh=f.querySelector('.what'), e=VEH[S.veh]?.el; // its name, its element just before it (on the picture's side)
      if(what){ wh.innerHTML=(e?`<span class="el" title="${ELEMS[e].name}">${elemSvg(e,20)}</span>`:'')+'<span class="nm"></span>'; wh.querySelector('.nm').textContent=what; }
      else wh.innerHTML='Drag a vehicle here<small>Left empty: a random one</small>';
      f.setAttribute('aria-label',teamName(t)+(n>1?' vehicle '+(s+1):'')+': '+(what||'empty'));
      const w=f.querySelector('.who'); w.textContent=cpu?'AI':slotTag(t); w.classList.toggle('cpu',cpu); w.disabled=cpuTeam||!own;
      w.setAttribute('aria-label',cpu?'The AI drives it':'A player drives it'); w.title=cpuTeam?'The AI drives its whole team':'Who drives it: tap to switch'; }); }
  $('#rndBoth').textContent=lobby.linked?(teamIds().filter(ownsTeam).length>1?'Random all for my teams':'Random all for my team'):setup.teams>2?'Random all for every team':'Random all for both teams';
  $('#rndBoth').hidden=lobby.linked&&!teamIds().some(ownsTeam); // (a server's: it has no team)
  paintFrames(); lobbySync(); // (linked over wifi, this device's part to the other: lobby.js)
}
function paintFrames(){
  $$('.team:not(.hidden) .frame:not(.hidden)').forEach(f=>{ const t=+f.closest('.team').dataset.team, S=setup.slots[t][+f.dataset.s], cv=f.querySelector('canvas');
    if(S.veh) paintVeh(cv,S.veh,t%2?-1:1); else cv.width=cv.width; }); // (the right-hand teams' face left, into the arena; an empty frame is cleared)
}
// the setup row: the game mode, the presets (all players on one device, or you against the rest; lit while the teams' switches match
// one), the number of teams (King of the Hill is two: the rest greyed), and vehicles per team: a row of four tanks, as many lit as a
// team has, the rest shadows (sizes over this many teams' cap greyed);
// under them, the game's name and what wins it, then the preset's name (from their titles), if one is lit
function showSetupRow(){
  const N=setup.teams, cap=teamCap(N), allP=teamIds().every(t=>!setup.cpu[t]), vs=!setup.cpu[0]&&teamIds().every(t=>!t||setup.cpu[t]), kh=setup.mode==='koth';
  $$('#gameSeg button').forEach(b=>{ const on=b.dataset.game===setup.mode; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  $('#mapOpts').classList.toggle('koth',kh);
  $('#modeSeg').classList.toggle('hidden',lobby.linked); // (linked over wifi the teams' drivers are set: lobby.js)
  $$('#modeSeg button').forEach(b=>{ const on=b.dataset.mode==='hotseat'?allP:vs; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  $$('#teamsSeg button').forEach(b=>{ const on=+b.dataset.n===N; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on);
    b.disabled=kh&&+b.dataset.n>2; b.title=b.disabled?'King of the Hill is two teams':''; });
  $$('#sizeSeg button').forEach(b=>{ const k=+b.dataset.n; b.classList.toggle('on',k<=setup.teamSize); b.setAttribute('aria-pressed',k===setup.teamSize);
    b.disabled=k>cap; b.title=k>cap?'Up to '+cap+' a team with '+N+' teams':''; });
  const g=$('#gameSeg button.on'), p=lobby.linked?null:$('#modeSeg button.on');
  $('#setupCap').textContent=g.textContent+': '+g.title.toLowerCase()+'.'+(p?' '+p.title+'.':'');
}
// A team's name: tap it to type a new one. Enter or tapping away keeps it, Esc drops it, and left empty (or as the default) it goes
// back to the default. Kept for the kind of driver it was given under, players or the computer (setup.names), and remembered in this
// browser (names saved by older versions, one pair per mode, come in as players' names, and the computer's from the one against it)
const TEAM_NAME_MAX=16, NAMES_KEY='craterDerby.teamNames';
try{ const s=JSON.parse(localStorage.getItem(NAMES_KEY)), get=(a,t)=>Array.isArray(a)?String(a[t]||'').slice(0,TEAM_NAME_MAX):'';
  if(s?.player||s?.cpu) for(const k of ['player','cpu']) setup.names[k]=setup.names[k].map((_,t)=>get(s[k],t));
  else if(s){ setup.names.player=setup.names.player.map((_,t)=>get(s.hotseat,t)||(t?'':get(s.ai,0))); setup.names.cpu[1]=get(s.ai,1); } } catch(e){}
function renameTeam(t){
  const H=$(`#team${t} h3`), btn=H.querySelector('button.tname'); if(!btn||!ownsTeam(t)) return;
  const inp=document.createElement('input'); inp.className='tname'; inp.maxLength=TEAM_NAME_MAX; inp.value=teamName(t);
  inp.setAttribute('aria-label','Name for '+teamName(t)); inp.setAttribute('enterkeyhint','done'); inp.autocomplete='off'; inp.spellcheck=false;
  btn.replaceWith(inp); inp.focus(); inp.select();
  let done=false;
  const end=(keep,refocus)=>{ if(done) return; done=true;
    if(keep){ const v=inp.value.trim().replace(/\s+/g,' '); setup.names[setup.cpu[t]?'cpu':'player'][t]=v===defaultTeamName(t)?'':v;
      if(!lobby.linked) try{ localStorage.setItem(NAMES_KEY,JSON.stringify(setup.names)); } catch(e){} } // (linked, the names are the match's: lobby.js)
    inp.replaceWith(btn); showPicks(); if(refocus) btn.focus(); };
  inp.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); end(true,true); } else if(e.key==='Escape'){ e.preventDefault(); end(false,true); } });
  inp.addEventListener('blur',()=>end(true,false));
}
// back from a match to a fresh setup: every frame empty, every vehicle the players'
function newGame(){ for(const T of setup.slots) for(const S of T){ S.veh=null; S.cpu=false; } showScreen('menu'); showPicks(); }

// Dragging: from a card (from null) or a frame (from {t,s}). It only counts as a drag, with a floating copy of the model under the
// pointer, once it has moved a few pixels. Near the menu's top or bottom edge it scrolls the menu along. A press on a card that lifts
// without moving is a tap: it opens (or closes) the vehicle's shots under the card's row (demo.js); on Random, a touch shows its
// details instead (card: the card it started on).
let drag=null;
function dragStart(e,veh,from,card){ if(e.button>0||drag) return; drag={veh,from,card,id:e.pointerId,x0:e.clientX,y0:e.clientY,ghost:null}; }
function frameAt(x,y){ const f=document.elementFromPoint(x,y)?.closest('.frame'); return f&&!f.classList.contains('hidden')?{el:f,t:+f.closest('.team').dataset.team,s:+f.dataset.s}:null; }
window.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id) return;
  if(!drag.ghost){ if(Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<6) return;
    if(!drag.from&&!vehOK(drag.veh)){ drag=null; return; } // a card the mode leaves out can't be picked (koth.js)
    const g=drag.ghost=document.createElement('canvas'); g.className='ghost'; document.body.appendChild(g); paintVeh(g,drag.veh,drag.from?.t?-1:1,false);
    hideInfo(); document.body.classList.add('dragging'); if(drag.from) $(`#team${drag.from.t} .frame[data-s="${drag.from.s}"]`).classList.add('lifted'); }
  drag.ghost.style.transform=`translate(${e.clientX}px,${e.clientY}px)`;
  const at=frameAt(e.clientX,e.clientY); $$('.frame.over').forEach(f=>{ if(f!==at?.el) f.classList.remove('over'); }); if(at) at.el.classList.add('over');
  const M=$('#menu'), r=M.getBoundingClientRect(); if(e.clientY<r.top+48) M.scrollTop-=12; else if(e.clientY>r.bottom-48) M.scrollTop+=12;
});
function dragEnd(e,drop){
  if(!drag||e.pointerId!==drag.id) return;
  const D=drag; drag=null;
  if(!D.ghost){ if(drop&&D.card) tapCard(D.card,e.pointerType); return; } // a tap, not a drag
  D.ghost.remove(); document.body.classList.remove('dragging'); $$('.frame.over,.frame.lifted').forEach(f=>f.classList.remove('over','lifted'));
  if(!drop) return;
  const at=frameAt(e.clientX,e.clientY), A=D.from&&setup.slots[D.from.t][D.from.s];
  if(at&&!ownsTeam(at.t)){ showPicks(); return; } // (the other device's team, linked over wifi: lobby.js)
  if(at){ const B=setup.slots[at.t][at.s]; if(A&&A!==B) A.veh=B.veh; B.veh=D.veh; } // from a frame onto another: the two swap
  else if(A) A.veh=null; // off the frames: emptied
  showPicks();
}
window.addEventListener('pointerup',e=>dragEnd(e,true)); window.addEventListener('pointercancel',e=>dragEnd(e,false));

// each vehicle's ratings, 1 to 5 and spread from the gallery's worst to its best: health (hp), mobility (a hoverer 5, as it climbs
// any hill; the rest 1 to 4 by how far they drive a turn), aim (how little its main shot drifts: wind over speed, an engine's flat
// flight drifting less and a parachute's sail more, a snap not at all) and damage (its main shot's hit, n shells counting √n of one, a
// wider blast more, a burst's small bombs half, a growing ball halfway grown, a stink cloud one turn of it, a Water Bomb's hops half of theirs, lava one turn of it). RATE_LEAST lifts a rating
// the numbers undersell to at least a level, for a vehicle with any weapon that has the trait. Worked out the first time asked
const RATE_KEYS=[['hp','Health'],['mob','Mobility'],['aim','Aim'],['dmg','Damage']];
const RATE_LEAST=[
  ['mob',A=>A.leap,4],         // a leap carries the vehicle along with its shot
  ['aim',A=>A.arc||A.chain,3], // lightning arcs or jumps to vehicles it only passes near
  ['aim',A=>A.stink,4],        // a stink cloud spreads and drifts over whoever's near
  ['dmg',A=>A.stink,3],        // and goes on hurting, turn after turn
  ['dmg',A=>A.quills,3]];      // quills stick, and each adds to the next blast that hits
let rates=null;
function vehRates(){
  if(rates) return rates;
  const raw={}; rates={};
  for(const v of PICKS){ const V=VEH[v], A={...V,...ARMS[v][0]}, n=A.pellets||A.quills||A.salvo||A.swarm||3**(A.split||0);
    const drift=A.snap?0:A.wind*(A.chute?2:1)*(A.thrust?0.7:1)/A.speed;
    raw[v]={hp:V.hp, mob:V.move, aim:-Math.sqrt(drift),
      dmg:(A.dmg*Math.sqrt(n)*(1+A.splash/200)+(A.burst||0)*A.dmg*BURST_DMG/2)*(A.grow?1+(GROW_MAX-1)*0.375:1)+(A.stink?.dmg||0)+(A.hops||0)*HOP_DMG/2+(A.lava?LAVA_DMG:0)}; }
  for(const [k] of RATE_KEYS){ const mob=k==='mob', top=mob?3:4, xs=Object.keys(raw).filter(v=>!mob||!VEH[v].hover).map(v=>raw[v][k]),
      mn=Math.min(...xs), mx=Math.max(...xs);
    for(const v in raw){ const least=Math.max(1,...RATE_LEAST.filter(([rk,f])=>rk===k&&ARMS[v].some(f)).map(r=>r[2]));
      (rates[v]??={})[k]=mob&&VEH[v].hover?5:Math.max(least,1+Math.round(top*(raw[v][k]-mn)/(mx-mn))); } }
  return rates;
}
// a card's details, beside it: what it does, its element (between the one that beats it and the one it beats) and its four ratings, five pips each in the
// level's colour (the shots open on a tap)
function showInfo(card){
  const v=card.dataset.veh, I=$('#vehInfo'), R=VEH[v]&&vehRates()[v];
  const e=VEH[v]?.el, elOne=x=>`<span class="affEl">${elemSvg(x,16)}${x===e?`<b>${ELEMS[x].name}</b>`:ELEMS[x].name}</span>`, // (affinity.js)
    el=e?`<span class="aff" title="${ELEMS[elemBeatenBy(e)].name} beats ${ELEMS[e].name}, which beats ${ELEMS[elemBeats(e)].name}">`+
      [elemBeatenBy(e),e,elemBeats(e)].map(elOne).join('<i aria-hidden="true">&gt;</i>')+'</span>':''; // what beats it > its own > what it beats
  I.innerHTML=`<strong>${vehName(v)}</strong><span>${card.querySelector('small').textContent}</span>`+(vehOK(v)?'':'<span class="off">Not in King of the Hill</span>')+el+
    (R?'<div class="rates">'+RATE_KEYS.map(([k,name])=>`<span>${name}</span><i class="lv${R[k]}" role="img" aria-label="${R[k]} of 5">`+
      '<u class="on"></u>'.repeat(R[k])+'<u></u>'.repeat(5-R[k])+'</i>').join('')+'</div>':'');
  I.classList.remove('hidden');
  const r=card.getBoundingClientRect(), w=I.offsetWidth, h=I.offsetHeight; let x=r.right+10, y=r.top+r.height/2-h/2;
  if(x+w>innerWidth-8) x=r.left-10-w;
  if(x<8){ x=clamp(r.left+r.width/2-w/2,8,innerWidth-8-w); y=r.bottom+8+h>innerHeight-8?r.top-8-h:r.bottom+8; } // no room either side: under it, or over it
  I.style.left=x+'px'; I.style.top=clamp(y,8,innerHeight-8-h)+'px';
}
function hideInfo(){ $('#vehInfo').classList.add('hidden'); }
function tapCard(card,how){
  if(VEH[card.dataset.veh]){ if(how!=='mouse') hideInfo(); toggleShots(card); }
  else if(how!=='mouse') showInfo(card);
}
// each card's element badge in its corner, and the ring of elements under the gallery and in the pause menu (affinity.js)
$$('.card').forEach(c=>{ const e=VEH[c.dataset.veh]?.el; if(e) c.insertAdjacentHTML('beforeend',`<span class="el" title="${ELEMS[e].name}">${elemSvg(e,20)}</span>`); });
$$('.elRing').forEach(r=>{ r.innerHTML=elemRingHtml(); });
// the gallery's order: A to Z (by name), or by element. By element, five across, each element has a column of four, in
// the ring's order (water, fire, steel, sky, earth), A to Z down it, with Random alone under them; fewer across, the elements follow one
// another in that order, A to Z within each. The cards themselves move, so the keys step through them as they're seen. Remembered
const SORT_KEY='craterDerby.gallerySort', fiveAcross=matchMedia('(min-width:1600px)');
const rndCard=$('.cards .card[data-veh="random"]'), azCards=$$('.cards .card').filter(c=>c!==rndCard).sort((a,b)=>VEH[a.dataset.veh].name.localeCompare(VEH[b.dataset.veh].name)); // (A to Z by name, whatever order the page lists them in)
let gallerySort='az'; try{ if(localStorage.getItem(SORT_KEY)==='el') gallerySort='el'; } catch(e){}
function arrangeCards(){
  let order=azCards;
  if(gallerySort==='el'){
    const cols=ELEM_RING.map(e=>order.filter(c=>VEH[c.dataset.veh].el===e)); // (each already A to Z)
    order=fiveAcross.matches?cols[0].flatMap((_,r)=>cols.map(col=>col[r])):cols.flat();
  }
  $('.cards').append(...order,rndCard);
  $$('#sortSeg button').forEach(b=>{ const on=b.dataset.sort===gallerySort; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
}
$$('#sortSeg button').forEach(b=>b.addEventListener('click',()=>{ gallerySort=b.dataset.sort; try{ localStorage.setItem(SORT_KEY,gallerySort); } catch(e){} arrangeCards(); }));
fiveAcross.addEventListener('change',()=>{ if(gallerySort==='el') arrangeCards(); });
arrangeCards();
$$('.card').forEach(c=>{
  if(VEH[c.dataset.veh]) c.setAttribute('aria-expanded','false');
  c.addEventListener('pointerdown',e=>dragStart(e,c.dataset.veh,null,c));
  c.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&VEH[c.dataset.veh]){ e.preventDefault(); toggleShots(c); } });
  c.addEventListener('pointerenter',e=>{ if(e.pointerType==='mouse'&&!drag) showInfo(c); });
  c.addEventListener('pointerleave',e=>{ if(e.pointerType==='mouse') hideInfo(); });
  c.addEventListener('focus',()=>showInfo(c)); c.addEventListener('blur',hideInfo);
});
window.addEventListener('pointerdown',e=>{ if(!e.target.closest('.card')) hideInfo(); });
// the cards the game mode leaves out, greyed out (they still show their shots), and any of them already on a team taken off it
function markOut(){
  for(const c of $$('.card')){ const out=!vehOK(c.dataset.veh); c.classList.toggle('out',out); if(out) c.setAttribute('aria-disabled','true'); else c.removeAttribute('aria-disabled'); }
  for(const T of setup.slots) for(const S of T) if(S.veh&&!vehOK(S.veh)) S.veh=null;
}
$('#menu').addEventListener('scroll',hideInfo);

// the presets set every team's Player / AI switch: all players (Human versus Human), or the first team's players against the AI's other teams (Human versus AI)
$$('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{
  if(lobby.linked) return;
  setup.cpu=setup.cpu.map((_,t)=>b.dataset.mode==='ai'&&t>0); showPicks();
}));
// The game mode: Deathmatch or King of the Hill (koth.js), remembered in this browser. King of the Hill is two teams, so it drops
// to two, and Deathmatch goes back to however many there were
const GAME_KEY='craterDerby.gameMode'; let dmTeams=setup.teams;
function setGame(m){
  if(m===setup.mode||!setsRules()) return;
  if(m==='koth'){ dmTeams=setup.teams; setup.teams=2; } else setup.teams=dmTeams;
  setup.mode=m; setup.teamSize=Math.min(setup.teamSize,teamCap(setup.teams));
  try{ localStorage.setItem(GAME_KEY,m); } catch(e){}
  markOut(); showPicks(); showMapView();
}
$$('#gameSeg button').forEach(b=>b.addEventListener('click',()=>setGame(b.dataset.game)));
try{ if(localStorage.getItem(GAME_KEY)==='koth'){ setup.mode='koth'; setup.teams=2; } } catch(e){}
markOut();
// more teams cap the team size (TEAM_CAP), so a bigger one drops to it; either can grow the map (MAP_CROWD vehicles in all)
$$('#teamsSeg button').forEach(b=>b.addEventListener('click',()=>{
  if(b.disabled||!setsRules()) return; setup.teams=+b.dataset.n; setup.teamSize=Math.min(setup.teamSize,teamCap(setup.teams)); showPicks(); showMapView();
}));
// a tank picked: that many a team. Pointing at one shows how many it would light
$$('#sizeSeg img').forEach(i=>{ i.src=vehThumb('tank',1); });
$$('#sizeSeg button').forEach(b=>{
  b.addEventListener('click',()=>{ if(b.disabled||!setsRules()) return; setup.teamSize=+b.dataset.n; showPicks(); showMapView(); });
  b.addEventListener('pointerenter',()=>{ if(!b.disabled) $$('#sizeSeg button').forEach(o=>o.classList.toggle('pre',+o.dataset.n<=+b.dataset.n)); }); });
$('#sizeSeg').addEventListener('pointerleave',()=>$$('#sizeSeg button.pre').forEach(o=>o.classList.remove('pre')));
buildTeams(); showPicks();

/* ---------- map options ---------- */
// a ground (or Random) and the rest, and the hills slider, whose own Random button it switches off when moved
$$('#mapOpts .seg[data-key]').forEach(s=>s.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
  if(!setsRules()) return;
  setup.map[s.dataset.key]=b.dataset.v; s.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); showMapView();
})));
function setHills(v){
  setup.map.hills=v; const rnd=v==='random', name=rnd?'Random':HILL_NAMES[v];
  $('#hillsRnd').classList.toggle('on',rnd); $('.slider').classList.toggle('rand',rnd);
  $('#hillsName').textContent=name; $('#hills').setAttribute('aria-valuetext',name); showMapView();
}
['click','input'].forEach(e=>$('#hills').addEventListener(e,()=>{ if(setsRules()) setHills(+$('#hills').value); else syncMapUI(); }));
$('#hillsRnd').addEventListener('click',()=>{ if(setsRules()) setHills('random'); });

/* ---------- map preview ---------- */
// A small painting of the battlefield the options make: sky, sun or moon, clouds, far hills, then the ground in the chosen
// colours, shaped by the game's own recipe (makeLayout: the hills, grounded or floating, one piece, islands or tiers, over its
// hazard) on a seeded sequence, so only those settings reshape it.
// Options left on Random shuffle through examples every MAPV_SHUFFLE seconds (held still under reduced motion). The time of day
// isn't an option (every match picks its own), so the preview shows a random one, picked again with each shuffle.
const MAPV_H=600, MAPV_SHUFFLE=1.8, mapSeed=Math.floor(Math.random()*2e9)+1;
const MAP_OPTS={biome:Object.keys(BIOMES), size:Object.keys(MAP_SIZES), hills:HILLS.map((_,i)=>i), base:['ground','float'], layout:Object.keys(LAYOUT_NAMES)};
const BASE_NAMES={ground:'Grounded', float:'Floating'};
const mapShown={time:DAY[Math.floor(Math.random()*DAY.length)], biome:'grass', size:'medium', hills:2, base:'ground', layout:'one', rnd:[]}; // what the preview paints: the picks, with an example for each Random (listed in rnd)
const seeded=seed=>{ let r=seed%2147483647||1; return ()=>(r=r*16807%2147483647)/2147483647; };
const fieldSize=()=>setup.teams*setup.teamSize; // vehicles on the field: MAP_CROWD or more grow the map
function showMapView(shuffle){
  const was=mapShown.rnd; mapShown.rnd=[];
  if(shuffle){ const o=DAY.filter(x=>x!==mapShown.time); mapShown.time=o[Math.floor(Math.random()*o.length)]; } // (no option: always random)
  for(const k in MAP_OPTS){
    if(setup.map[k]!=='random'){ mapShown[k]=setup.map[k]; continue; }
    mapShown.rnd.push(k);
    if(shuffle||!was.includes(k)){ const o=MAP_OPTS[k].filter(x=>x!==mapShown[k]); mapShown[k]=o[Math.floor(Math.random()*o.length)]; } // a new example, never the same twice running
  }
  // (King of the Hill's map has only its ground to pick: the rest is its own)
  const nv=fieldSize(), kh=setup.mode==='koth', rnd=kh?setup.map.biome==='random':mapShown.rnd.length>0;
  const names=kh?BIOMES[mapShown.biome].label+' · King of the Hill':[BIOMES[mapShown.biome].label,BASE_NAMES[mapShown.base],LAYOUT_NAMES[mapShown.layout],MAP_SIZE_NAMES[mapShown.size]+(nv>=MAP_CROWD?' ('+mapGrownName(mapShown.size)+' for '+nv+' vehicles)':''),HILL_NAMES[mapShown.hills]].join(' · ');
  $('#mapTag').textContent=(rnd?'Random, e.g. ':'')+names;
  $('#mapSum').textContent=mapSummary();
  $('#mapView').setAttribute('aria-label','Map preview: '+(rnd?'random, for example ':'')+names);
  drawMapView(); lobbySync();
}
// the Battlefield dropdown's one line, closed: what's been picked, and whether the rest is random
function mapSummary(){
  const m=setup.map, big=fieldSize()>=MAP_CROWD, set=v=>v!=='random';
  if(setup.mode==='koth') return 'King of the Hill · '+(set(m.biome)?BIOMES[m.biome].label:'random ground');
  const parts=[set(m.biome)&&BIOMES[m.biome].label, set(m.base)&&BASE_NAMES[m.base], set(m.layout)&&LAYOUT_NAMES[m.layout],
    set(m.size)&&(big?MAP_SIZE_NAMES[m.size]+' → '+mapGrownName(m.size):MAP_SIZE_NAMES[m.size]), set(m.hills)&&HILL_NAMES[m.hills]].filter(Boolean);
  return !parts.length?'Everything random':parts.join(' · ')+(parts.length<5?' · the rest random':'');
}
$('#mapOpts').addEventListener('toggle',()=>{ if($('#mapOpts').open) drawMapView(); });
function drawMapView(){
  const cv=$('#mapView'), r=cv.getBoundingClientRect(); if(r.width<1) return; // menu hidden
  const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
  // the layout made for a view MAPV_H tall, shown as tall as it grew (L.H) and as wide as the canvas makes that; past the whole
  // map's width, the top is cropped instead
  // (King of the Hill: its own map, always the small size: koth.js)
  const kh=setup.mode==='koth', wk=kh?MAP_SIZES[KOTH_SIZE]:mapWidthK(mapShown.size,fieldSize()), WW=Math.round(TILE_W*4*wk);
  const L=kh?kothLayout(MAPV_H,WW,seeded(mapSeed+1)):makeLayout(mapShown.hills,MAPV_H,WW,seeded(mapSeed+1),mapShown.base==='float',mapShown.layout);
  const H=L.H, s=Math.max(r.height/H,r.width/WW), W=r.width/s, y0=H-r.height/s, c=cv.getContext('2d');
  c.setTransform(d*s,0,0,d*s,0,-y0*d*s);
  const T=TIMES[mapShown.time], B=BIOMES[mapShown.biome], rnd=seeded(mapSeed);
  const keep=SCENE; SCENE={time:T,biome:B,stars:[]}; // the colour helpers (fgColor, inkColor, skPal) read the scene
  try{
    // sky, stars, sun or moon (the moon's dark side is a disc of sky)
    const sky=c.createLinearGradient(0,0,0,H); [0,0.35,0.62,0.85,1].forEach((p,i)=>sky.addColorStop(p,T.sky[i]));
    c.fillStyle=sky; c.fillRect(0,y0,W,H-y0);
    if(T.moon||T===TIMES.dawn){ const sr=seeded(mapSeed+7); c.fillStyle='#fff';
      for(let i=0;i<W/14;i++){ const x=sr()*W, y=sr()*H*0.45, a=sr(); c.globalAlpha=(T.moon?0.4:0.2)+a*0.5; c.fillRect(x,y,2+a*2,2+a*2); } c.globalAlpha=1; }
    const sx=W*0.72, sy=H*(T===TIMES.noon?0.16:T.moon?0.24:0.36), gl=c.createRadialGradient(sx,sy,0,sx,sy,130);
    gl.addColorStop(0,`rgba(${T.sunGlow},.55)`); gl.addColorStop(1,`rgba(${T.sunGlow},0)`); c.fillStyle=gl; c.fillRect(sx-130,sy-130,260,260);
    c.fillStyle=T.sun; c.beginPath(); c.arc(sx,sy,24,0,7); c.fill();
    if(T.moon){ c.fillStyle=T.sky[1]; c.beginPath(); c.arc(sx+10,sy-7,21,0,7); c.fill(); }
    // clouds
    for(let i=0;i<Math.max(2,W/500);i++){ const x=rnd()*W, y=H*(0.08+rnd()*0.18), k=0.7+rnd()*0.6;
      c.fillStyle=`rgba(${T.cloud[1]},.7)`; c.beginPath(); c.ellipse(x,y+6*k,62*k,14*k,0,0,7); c.fill();
      c.fillStyle=`rgba(${T.cloud[0]},.85)`; c.beginPath(); c.ellipse(x-18*k,y,30*k,16*k,0,0,7); c.ellipse(x+14*k,y-6*k,34*k,22*k,0,0,7); c.fill(); }
    // far hills: two soft layers in the skyline's far and near colours
    for(const [i,base,amp] of [[0,0.5,0.07],[2,0.6,0.05]]){ const P=skPal(i), ph=[rnd()*6,rnd()*6,rnd()*6], g=c.createLinearGradient(0,H*(base-amp*2),0,H);
      g.addColorStop(0,skCss(P.top)); g.addColorStop(0.35,skCss(P.mist)); g.addColorStop(1,skCss(P.bot));
      c.fillStyle=g; c.beginPath(); c.moveTo(0,H);
      for(let x=0;x<=W+8;x+=8) c.lineTo(x,H*(base-amp*(Math.sin(x/260+ph[0])*0.6+Math.sin(x/97+ph[1])*0.3+Math.sin(x/41+ph[2])*0.1)));
      c.lineTo(W+8,H); c.closePath(); c.fill(); }
    // the ground: soil with flat strata and speckles, the top layer in three bands, then the ink outline
    const P=B.soil, cap=B.cap, Ps=L.pieces;
    for(const v of L.caves){ const p=Ps[v.p]; for(let x=v.xa;x<=v.xb;x++){ const gs=v.g[x-v.xa]; if(gs[0]===-Infinity) p.top[x-p.xa]=gs[1]; } } // the caves' openings cut down
    // islands and tiers: the view slides along the map to the first channel, or to the highest island, so it shows what the layout is
    // King of the Hill: centred on the hill
    let ox=0;
    if(kh){ if(WW>W) ox=clamp(Math.round(L.cx-W/2),0,WW-Math.ceil(W)); }
    else if(mapShown.layout!=='one'&&WW>W){ let cx=W/2;
      if(mapShown.layout==='tiers'){ let best=H; for(const p of Ps){ const t=p.top[(p.xb-p.xa)>>1]; if(p.bot[0]<Infinity&&t<best){ best=t; cx=(p.xa+p.xb)/2; } } }
      else { const i=Ps.findIndex((p,i)=>i<Ps.length-1&&Ps[i+1].xa>p.xb+1); if(i>=0) cx=(Ps[i].xb+Ps[i+1].xa)/2; }
      ox=clamp(Math.round(cx-W/2),0,WW-Math.ceil(W)); }
    const xv=ox+Math.ceil(W)+4;
    let top=H; for(const p of Ps) for(const t of p.top) if(t<top) top=t;
    c.save(); c.translate(-ox,0);
    // each piece in view: its surface (the edge), and its body, over its underside or down past the bottom
    const edge=new Path2D(), body=new Path2D();
    for(const p of Ps){ const a=Math.max(p.xa,Math.floor((ox-8)/4)*4), e=Math.min(p.xb,xv); if(a>e) continue; const y=i=>p.top[i-p.xa];
      edge.moveTo(p.wallL&&a===p.xa?-4:a,y(a)); body.moveTo(p.wallL&&a===p.xa?-4:a,y(a)); for(let x=a;x<=e;x+=4){ edge.lineTo(x,y(x)); body.lineTo(x,y(x)); } edge.lineTo(e,y(e)); body.lineTo(e,y(e));
      if(p.bot[0]===Infinity){ body.lineTo(e,H+4); body.lineTo(p.wallL&&a===p.xa?-4:a,H+4); }
      else { for(let x=e;x>=a;x-=4) body.lineTo(x,p.bot[x-p.xa]); body.lineTo(a,p.bot[a-p.xa]); }
      body.closePath(); }
    c.save(); c.clip(body);
    c.fillStyle=fgColor(P.base); c.fillRect(ox,top,W,H-top);
    c.fillStyle=fgColor(P.mid); c.fillRect(ox,top+(H-top)*0.38,W,H);
    c.fillStyle=fgColor(P.deep); c.fillRect(ox,top+(H-top)*0.72,W,H);
    for(let i=0;i<W/6;i++){ c.fillStyle=fgColor(rnd()<0.5?P.speck:P.speckLight); c.fillRect(ox+rnd()*W,top+rnd()*(H-top),4,4); }
    c.lineJoin='round'; c.lineCap='round';
    for(const [col,w] of [[cap.lo,34],[cap.mid,24],[cap.hi,7]]){ c.strokeStyle=fgColor(col); c.lineWidth=w; c.stroke(edge); } // clipped: only the half below the surface shows
    c.restore();
    // the caves: their dark hollows, outlined with the ground
    // (column by column, every 2: a cave can have hollows stacked over each other; rim: the roof and floor of each, where the next column has it too)
    const cave=new Path2D(), rim=new Path2D();
    for(const v of L.caves){ if(v.xb<ox-8||v.xa>xv) continue;
      for(let x=v.xa;x<=v.xb;x+=2){ const gs=v.g[x-v.xa], ns=x+2<=v.xb?v.g[x+2-v.xa]:null;
        for(let j=0;j<gs.length;j+=2){ const r=gs[j], f=gs[j+1]; if(r===-Infinity) continue; cave.rect(x-1,r,2.2,f-r);
          if(ns&&ns.length===gs.length&&ns[j]!==-Infinity){ rim.moveTo(x,r); rim.lineTo(x+2,ns[j]); rim.moveTo(x,f); rim.lineTo(x+2,ns[j+1]); } } } }
    c.fillStyle=fgColor(mixHex(P.deep,'#10121e',0.5)); c.fill(cave);
    c.strokeStyle=inkColor(); c.lineWidth=2/s; c.stroke(body); c.stroke(rim);
    if(kh){ const zw=KOTH_ZW, zt=L.top-KOTH_CEIL*0.8, zg=c.createLinearGradient(0,L.top+50,0,zt); zg.addColorStop(0,KOTH_GOLD+'55'); zg.addColorStop(1,KOTH_GOLD+'00'); // the zone, and the summit's flag
      const g0=Ps[0].top, zp=new Path2D(); zp.moveTo(L.cx-zw,zt); for(let x=L.cx-zw;x<=L.cx+zw;x+=8) zp.lineTo(x,g0[x]); zp.lineTo(L.cx+zw,zt); zp.closePath();
      c.fillStyle=zg; c.fill(zp);
      c.lineCap='round'; c.strokeStyle=inkColor(); c.lineWidth=5; c.beginPath(); c.moveTo(L.cx,L.top); c.lineTo(L.cx,L.top-60); c.stroke();
      c.strokeStyle='#fff'; c.lineWidth=2.4; c.stroke(); c.fillStyle=KOTH_GOLD; c.beginPath(); c.moveTo(L.cx,L.top-60); c.lineTo(L.cx+30,L.top-51); c.lineTo(L.cx,L.top-42); c.closePath(); c.fill(); c.lineWidth=2; c.strokeStyle=inkColor(); c.stroke(); }
    if(L.hazard){ const Z=HAZARDS[mapShown.biome], hy=H-HAZ_D, sea=new Path2D(); sea.moveTo(ox-4,hy); for(let x=ox;x<=ox+W+8;x+=8) sea.lineTo(x,hy+Math.sin(x*0.021)*2.4+Math.sin(x*0.047)*1.3); // the hazard below
      const hg=c.createLinearGradient(0,hy,0,H); hg.addColorStop(0,fgColor(Z.top)); hg.addColorStop(0.4,fgColor(Z.mid)); hg.addColorStop(1,fgColor(Z.deep));
      const hb=new Path2D(sea); hb.lineTo(ox+W+8,H+4); hb.lineTo(ox-4,H+4); hb.closePath(); c.fillStyle=hg; c.fill(hb); c.stroke(sea); }
    c.restore();
    // the time of day's grade over it all
    const gr=c.createLinearGradient(0,0,0,H); T.grade.forEach((col,i)=>gr.addColorStop(i/2,col)); c.fillStyle=gr; c.fillRect(0,y0,W,H-y0);
    // the size: a minimap like the game's, as wide against the preview as this map is against a large one (wider when big teams grow it), with the part shown above boxed
    c.setTransform(d,0,0,d,0,0);
    const mw=r.width*0.4*wk/MAP_SIZES.large, mh=Math.min(26,r.height*0.14), mx=(r.width-mw)/2, my=8;
    c.fillStyle='rgba(10,14,30,.55)'; c.beginPath(); c.roundRect(mx-3,my-3,mw+6,mh+6,6); c.fill();
    const m=Math.ceil(mw), gi=i=>Math.min(WW-1,Math.round(i/m*(WW-1)));
    c.beginPath(); for(const p of Ps) for(let i=Math.ceil(p.xa/(WW-1)*m);i<=Math.floor(p.xb/(WW-1)*m);i++){ const k=gi(i)-p.xa; if(k<0||k>p.xb-p.xa) continue; c.rect(mx+i/m*mw,my+p.top[k]/H*mh,mw/m+0.4,(Math.min(p.bot[k],H)-p.top[k])/H*mh); }
    c.fillStyle=fgColor(cap.mid); c.fill();
    if(L.hazard){ c.fillStyle=fgColor(HAZARDS[mapShown.biome].mid); c.fillRect(mx,my+(H-HAZ_D)/H*mh,mw,HAZ_D/H*mh); }
    c.strokeStyle='rgba(255,255,255,.85)'; c.lineWidth=1.5; c.strokeRect(mx+ox/WW*mw+0.75,my+0.75,Math.min(1,W/WW)*mw-1.5,mh-1.5);
  } finally{ SCENE=keep; }
}
window.addEventListener('resize',drawMapView);
setInterval(()=>{ if(!reduceMotion&&mapShown.rnd.length&&!$('#menu').classList.contains('hidden')) showMapView(true); },MAPV_SHUFFLE*1000);
showMapView();

$('#fxToggle').addEventListener('change',e=>{ FX.post=e.target.checked; });
$('#start').addEventListener('click',()=>{ if(!lobby.linked) newMatch(); else if(serving()) lobbyReady(); else if(net.role==='host') lobbyStart(); }); // (linked over wifi, the host starts both; with a server, it's a player's Ready: lobby.js)
// Start match: up in the top-right corner over the second team on a wide screen (where the teams sit beside the gallery: menu.css),
// at the foot under everything else on a narrower one, where it comes after the picks. The elements' ring likewise: up in the
// top-left corner over the first team when wide, under the gallery's cards when not
const wideMenu=matchMedia('(min-width:1280px)');
function placeStart(){ const b=$('#startBox'), r=$('#elRing'); // (Start match with Play over wifi under it)
  if(wideMenu.matches){ $('#menu .top').append(b); $('#menu .top').prepend(r); } else { $('#menu .foot').prepend(b); $('#menu .cards').after(r); } }
wideMenu.addEventListener('change',placeStart); placeStart();
$('#rematch').addEventListener('click',()=>{ if(!lobby.linked) newMatch(); else if(serving()) lobbyAgain(); else if(net.role==='host') lobbyStart(); }); // (linked over wifi: lobby.js)
$('#menuBtn').addEventListener('click',()=>{ if(lobby.linked) netSend('quit'); newGame(); }); // (linked: both back to the setup)
