// Supply crates: parachuted in on a fixed beat, each holding what its badge shows (repair, shield, an ultimate charge or a boost),
// claimed by the first vehicle to touch one; plus the shield a crate gives and the computer's trips to them
'use strict';

// From the CRATE_T0-th turn on, one drops every CRATE_EVERY turns (counted like the weather: two a round of play, stormRound),
// unless CRATE_MAX already lie on the field. It drifts down on the wind (CRATE_DRIFT world units per unit of wind over the drop) under
// a parachute at CRATE_FALL world units a second, onto safe ground. Shells pass through crates and they never expire, but one whose
// ground is blown away falls, and is lost to the hazard. CRATE_S: half its size.
const CRATE_T0=3, CRATE_EVERY=4, CRATE_MAX=3, CRATE_S=15, CRATE_FALL=150, CRATE_DRIFT=14, CRATE_TOP=-60;
// what they hold: HP a repair gives back; a boost's extra movement (of the vehicle's own) for the turn, climbing any slope; the
// seconds after a shield breaks that it still soaks the rest of the same hit (a volley, a blast's bolt, a grind: SHIELD_HOLD more per tick)
const CRATE_HEAL=25, CRATE_MOVE=0.5, SHIELD_GRACE=0.5, SHIELD_HOLD=0.15;
const CRATE_KINDS={
  repair:{name:'Repair', c:'#4fd17e', hi:'#c9f7d6', glow:'110,230,150'},
  shield:{name:'Shield', c:'#45b8f5', hi:'#c8ecff', glow:'120,200,255'},
  ult:{name:'Ultimate', c:'#f4b52c', hi:'#fff0bf', glow:'255,210,110'},
  boost:{name:'Boost', c:'#ff6f4f', hi:'#ffd0c2', glow:'255,150,110'}
};
let crates=[], crateN=0; // {id,kind,x,y,x0,x1,y0,land,chute,vy,ph,gone}

function resetCrates(){ crates=[]; }
// the crates sealed in caves (makeCaves in terrain.js), waiting on the floor for whoever blasts in to them. They aren't among the
// CRATE_MAX dropped ones
function caveCrates(){ const ks=Object.keys(CRATE_KINDS);
  for(const v of terra.caves) if(v.crate){ const {x,y}=v.crate;
    crates.push({id:++crateN, kind:ks[Math.floor(gRand()*ks.length)], x, y, x0:x, x1:x, y0:y, land:y, chute:false, vy:0, ph:Math.random()*6, gone:false, cave:true}); } }
// at each turn change (nextTurn, after the weather): one drops when due. Returns the banner's news ('' for none)
function cratesTurn(){
  if(!stormTick()) return '';
  const n=stormRound();
  if(n<CRATE_T0||(n-CRATE_T0)%CRATE_EVERY||crates.filter(c=>!c.cave).length>=CRATE_MAX) return '';
  return dropCrate()?'Supply drop incoming':'';
}
// safe ground to land on: the topmost surface at x, clear of the hazard and the map's ends, fairly flat, and apart from other crates
// and from the vehicles (so nobody gets one for nothing)
function crateSpot(){
  for(let i=0;i<40;i++){ const x=80+gRand()*(WORLD_W-160), g=gAt(x);
    if(!(g<Infinity)||hazardOn()&&g>hazardY()-30||!(Math.abs(gAt(x-CRATE_S)-gAt(x+CRATE_S))<14)) continue;
    if(crates.some(c=>Math.abs(c.x1-x)<90)||players.some(q=>q.hp>0&&Math.abs(q.x-x)<120)) continue;
    return {x,g}; }
  return null;
}
// a crate of kind (random by default) starts down from above the world; null if there's nowhere to land it
function dropCrate(kind){
  const s=crateSpot(); if(!s) return null; const ks=Object.keys(CRATE_KINDS);
  const x0=clamp(s.x-wind*CRATE_DRIFT,CRATE_S,WORLD_W-CRATE_S);
  const c={id:++crateN, kind:kind||ks[Math.floor(gRand()*ks.length)], x:x0, y:CRATE_TOP, x0, x1:s.x, y0:CRATE_TOP, land:s.g, chute:true, vy:0, ph:Math.random()*6, gone:false};
  // linked over wifi (core.js: lockOn) it's down at once, where it was aimed, and only the picture floats down (c.fall): how far a crate
  // had fallen when someone reached it would be each device's own timing, and they could disagree on who got it
  if(lockOn) Object.assign(c,{x:s.x, y:s.g, chute:false, fall:{x:x0, y:CRATE_TOP}});
  crates.push(c); return c;
}
// the top of the ground under a crate standing (or falling) at y; Infinity over open air
const crateFloor=c=>surfAt(c.x,c.y-2);
function tickCrates(dt){
  for(const c of crates){
    const f=crateFloor(c);
    if(c.chute){ // floating down, eased along its drift toward the spot it was aimed at
      c.y+=CRATE_FALL*dt; c.x=c.x0+(c.x1-c.x0)*clamp((c.y-c.y0)/Math.max(1,c.land-c.y0),0,1);
      if(c.y>=f){ c.y=f; c.chute=false; groundPuff(c.x,f,6); } }
    else if(f>c.y+0.5){ c.vy+=900*dt; c.y=Math.min(f,c.y+c.vy*dt); if(c.y>=f){ c.vy=0; groundPuff(c.x,f,5); } } // its ground blown away: it drops
    else if(f<c.y){ c.y=f; c.vy=0; } // soil heaped over it: it sits on the heap
    if(c.fall){ const F=c.fall; F.y=Math.min(c.y,F.y+CRATE_FALL*dt); F.x=c.x0+(c.x-c.x0)*clamp((F.y-c.y0)/Math.max(1,c.y-c.y0),0,1); if(F.y>=c.y){ c.fall=null; groundPuff(c.x,c.y,6); } } // (only the picture)
    if(hazardOn()&&c.y>=hazardY()-4){ hazardSplash(c.x,0.8); c.gone=true; } // lost to the hazard
    else if(c.y>worldH+60) c.gone=true;
  }
  crateTouch();
  if(crates.some(c=>c.gone)) crates=crates.filter(c=>!c.gone);
}
// any living vehicle touching a crate (driving, shoved, falling, leaping or with one landing on it) claims it
function crateTouch(){
  for(const c of crates){ if(c.gone) continue;
    for(const q of players) if(q.hp>0&&!q.sunk&&touchesCrate(q,c)){ claimCrate(c,q); break; } }
}
// q (standing at x,y) touches crate c. A hovering vehicle rides over the highest ground near it, so a crate in a dip under it sits
// below its body: it reaches down HOVER_REACH under where it stands (talons, a gondola's ropes) and takes anything there
const HOVER_REACH=40;
function touchesCrate(q,c,x=q.x,y=q.y){
  const b=VEH_BOX[q.type];
  if(VEH[q.type].hover&&Math.abs(c.x-x)<b.rx+CRATE_S&&c.y-2*CRATE_S<y+HOVER_REACH&&c.y>y-b.top) return true;
  return vehHitR({type:q.type,x,y},c.x,c.y-CRATE_S,CRATE_S);
}
function claimCrate(c,q){
  c.gone=true; const K=CRATE_KINDS[c.kind], y=c.y-CRATE_S;
  effects.push({kind:'flash',x:c.x,y,r:44,life:0.3,max:0.3,lit:true}); // (lit: no light on the ground from it, a pass a frame: fx.js)
  for(let i=0;i<16;i++){ const a=Math.random()*6.283, sp=2+Math.random()*4; particles.push({x:c.x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-2,life:0.5+Math.random()*0.5,s:2+Math.random()*2.5,kind:'spark',c:i%2?K.c:K.hi}); }
  for(let i=0;i<8;i++){ const a=-Math.PI/2+(Math.random()*2-1)*1.2, sp=2+Math.random()*3; particles.push({x:c.x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.8+Math.random()*0.5,s:2.5+Math.random()*3,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.4,c:TONES.wood.mid}); }
  if(c.kind==='repair'){ if(q.hp<VEH[q.type].hp) heal(q,CRATE_HEAL); else tagText(q,'Full health','#c9f7d6',1.2,0); }
  else if(c.kind==='shield'){ q.shield=true; q.shieldT=0; tagText(q,'Shield','#c8ecff',1.3,0); }
  else if(c.kind==='ult'&&VEH[q.type].form){ if(!formReady(q)){ q.formAt=undefined; tagText(q,'Switch ready','#ffe08a',1.3,0); } else tagText(q,'Switch ready already','#fff0bf',1.2,0); if(q===players[cur]) updateArms(); } // (the Turtle: its switch is ready at once, turtle.js)
  else if(c.kind==='ult'){ if(q.ults<ULT_MAX){ q.ults++; tagText(q,'Ultimate +1','#ffe08a',1.3,0); } else tagText(q,'Ultimate full','#fff0bf',1.2,0); if(q===players[cur]) updateArms(); }
  else if(c.kind==='boost'){ const now=q===players[cur]&&(phase==='banner'||phase==='aim');
    if(now) boost(q); else q.boostNext=true; tagText(q,now?'Boost!':'Boost next turn','#ffd0c2',1.3,0); }
}
// a boost: CRATE_MOVE more of the vehicle's own movement this turn, and it climbs any slope (driveStep in match.js)
function boost(q){ q.moves+=VEH[q.type].move*CRATE_MOVE; q.climb=true; }

/* ---------- shield ---------- */
// called first thing by damage (combat.js): true when a shield soaks it. The first hit breaks the shield; for SHIELD_GRACE after,
// the rest of that hit is soaked too, and each piece of it holds that on a little longer, so a grinding roller is soaked whole
function shieldBlocks(q){
  if(q.ward>wardNow()){ q.ward=Math.max(q.ward,wardNow()+SHIELD_HOLD); return true; } // (wardNow: the match's time, linked over wifi its fixed clock's: core.js)
  if(!q.shield) return false;
  q.shield=false; q.ward=wardNow()+SHIELD_GRACE;
  const y=q.y-VEH_BOX[q.type].cy; tagText(q,'Blocked','#c8ecff',1.2,0);
  effects.push({kind:'flash',x:q.x,y,r:shieldR(q)+12,life:0.3,max:0.3,lit:true});
  for(let i=0;i<18;i++){ const a=i/18*6.283, r=shieldR(q); particles.push({x:q.x+Math.cos(a)*r,y:y+Math.sin(a)*r,vx:Math.cos(a)*3,vy:Math.sin(a)*3-1,life:0.4+Math.random()*0.3,s:2+Math.random()*2,kind:'spark',c:i%2?'#c8ecff':'#45b8f5'}); }
  shake=Math.max(shake,reduceMotion?0:4);
  return true;
}
// the shield bubble's radius: a circle round the body's hit box with room to spare, SHIELD_K over its wider half
const SHIELD_K=1.15;
function shieldR(q){ const b=VEH_BOX[q.type]; return Math.max(b.rx+7,b.ry+9)*SHIELD_K; }
// a see-through bubble round the body, a rim, and a glint sliding round it; it swells in as it's picked up
function drawShield(q,t,ink){
  if(!q.shield||q.hp<=0||q.sunk) return;
  q.shieldT=Math.min(1,(q.shieldT||0)+1/30); const b=VEH_BOX[q.type], e=1-Math.pow(1-q.shieldT,3), pulse=reduceMotion?0:Math.sin(t*3+q.id)*1.2;
  const x=q.x, y=q.y-b.cy, r=(shieldR(q)+pulse)*e; if(r<1) return;
  ctx.save();
  const g=ctx.createRadialGradient(x,y,r*0.3,x,y,r);
  g.addColorStop(0,'rgba(120,200,255,0)'); g.addColorStop(0.75,'rgba(120,200,255,.14)'); g.addColorStop(1,'rgba(160,220,255,.38)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
  ctx.lineWidth=OW*1.6; ctx.strokeStyle=ink; ctx.globalAlpha=0.35; ctx.stroke();
  ctx.globalAlpha=0.85; ctx.lineWidth=OW; ctx.strokeStyle='#bfe8ff'; ctx.stroke();
  const a0=reduceMotion?-2.2:t*1.4+q.id; ctx.globalAlpha=0.9; ctx.lineWidth=2.4; ctx.lineCap='round'; ctx.strokeStyle='#ffffff';
  ctx.beginPath(); ctx.arc(x,y,r*0.86,a0,a0+0.7); ctx.stroke();
  ctx.restore();
}

/* ---------- the computer ---------- */
// a crate p can drive to this turn and would use, the nearest first: on its own ground (no drop it would fall down, no slope it
// can't climb, clear of the hazard), within its movement. {c, dir} or null
function crateFor(p){
  const V=VEH[p.type], useful=c=>c.kind==='repair'?p.hp<V.hp-8:c.kind==='shield'?!p.shield:c.kind==='ult'?(V.form?!formReady(p):p.ults<ULT_MAX):true;
  let best=null;
  for(const c of crates){ if(c.gone||c.chute||c.fall||c===p.crateSkip||!useful(c)) continue; // (c.fall: seen still floating down, linked over wifi)
    const dist=Math.abs(c.x-p.x), dir=Math.sign(c.x-p.x)||p.facing; if(dist>p.moves-4||best&&dist>=best.dist) continue;
    let y=p.y, ok=true; const climb=V.hover||p.climb;
    for(let d=8;d<dist+8&&ok;d+=8){ const x=p.x+dir*Math.min(d,dist), g=restY({type:p.type,y},x);
      if(!(g<Infinity)||hazardOn()&&g>hazardY()-30||g-y>FALL_STEP||!climb&&y-g>7) ok=false; else y=g; }
    if(ok&&(Math.abs(y+8-c.y)<24||touchesCrate(p,c,c.x,y))) best={c,dir,dist}; }
  return best;
}

/* ---------- drawing ---------- */
// a planked wooden crate with a round badge on its face (the kind's colour and icon); falling, a striped parachute over it swaying in
// the wind; landed, a soft glow to find it by. Drawn behind the vehicles
function drawCrates(t,glows,ink){
  const [v0,v1]=viewSpan();
  for(const c of crates){ const x=c.fall?c.fall.x:c.x, y=c.fall?c.fall.y:c.y; if(x<v0-120||x>v1+120) continue; // (c.fall: the picture of one still floating down, linked over wifi)
    const K=CRATE_KINDS[c.kind], S=CRATE_S, cy=y-S;
    ctx.save(); ctx.translate(x,cy);
    if(c.chute||c.fall){ const sw=reduceMotion?0:Math.sin(t*1.7+c.ph)*0.12; ctx.translate(0,-S); ctx.rotate(sw-wind*0.015); ctx.translate(0,S); drawChute(K,ink); }
    else if(!reduceMotion){ const k=0.5+0.5*Math.sin(t*2.4+c.ph); glows.push({x,y:cy,r:34+k*10,c:K.glow,a:0.35+0.25*k}); }
    drawCrateBox(K,c.kind,ink);
    ctx.restore(); }
}
function drawChute(K,ink){
  const S=CRATE_S, top=-S*5.6, w=S*2.8, h=S*1.5;
  ctx.lineCap='round'; ctx.lineWidth=1; ctx.strokeStyle=ink; ctx.beginPath();
  for(const f of [-1,-0.35,0.35,1]){ ctx.moveTo(f*S*0.85,-S); ctx.lineTo(f*w*0.92,top); } ctx.stroke();
  const dome=()=>{ ctx.beginPath(); ctx.moveTo(-w,top); ctx.bezierCurveTo(-w,top-h*1.35,w,top-h*1.35,w,top); ctx.quadraticCurveTo(w*0.5,top-h*0.22,0,top); ctx.quadraticCurveTo(-w*0.5,top-h*0.22,-w,top); ctx.closePath(); };
  dome(); ctx.lineJoin='round'; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle='#fff6ea'; ctx.fill();
  ctx.save(); dome(); ctx.clip(); ctx.fillStyle=K.c; for(const x of [-w*0.6,w*0.2]) ctx.fillRect(x,top-h*1.4,w*0.4,h*1.6);
  ctx.fillStyle='rgba(0,0,0,.16)'; ctx.fillRect(-w,top-h*0.3,w*2,h*0.4); ctx.restore();
}
function drawCrateBox(K,kind,ink){
  const S=CRATE_S, W=TONES.wood;
  ctx.lineJoin='round';
  ctx.beginPath(); ctx.rect(-S,-S,2*S,2*S); ctx.lineWidth=OW*2; ctx.strokeStyle=ink; ctx.stroke(); ctx.fillStyle=W.mid; ctx.fill();
  ctx.fillStyle=W.hi; ctx.fillRect(-S,-S,2*S,3); ctx.fillStyle=W.lo; ctx.fillRect(-S,S-3,2*S,3); // lit top, shaded foot
  ctx.strokeStyle=W.lo; ctx.lineWidth=1.2; ctx.beginPath(); for(const y of [-S/3,S/3]){ ctx.moveTo(-S,y); ctx.lineTo(S,y); } ctx.stroke(); // planks
  ctx.fillStyle=W.lo; for(const [x,y] of [[-S,-S],[S-4,-S],[-S,S-4],[S-4,S-4]]) ctx.fillRect(x,y,4,4); // corner braces
  // the badge
  ctx.beginPath(); ctx.arc(0,0,S*0.62,0,7); ctx.lineWidth=OW*1.4; ctx.strokeStyle=ink; ctx.stroke(); ctx.fillStyle=K.c; ctx.fill();
  ctx.beginPath(); ctx.arc(-S*0.15,-S*0.18,S*0.36,0,7); ctx.fillStyle='rgba(255,255,255,.18)'; ctx.fill();
  ctx.fillStyle='#ffffff'; ctx.strokeStyle=ink; ctx.lineWidth=1.3; ctx.beginPath(); const u=S*0.12;
  if(kind==='repair'){ ctx.rect(-u,-3*u,2*u,6*u); ctx.rect(-3*u,-u,6*u,2*u); }
  else if(kind==='shield'){ ctx.moveTo(0,-3.4*u); ctx.lineTo(2.8*u,-2.3*u); ctx.quadraticCurveTo(2.8*u,2*u,0,3.6*u); ctx.quadraticCurveTo(-2.8*u,2*u,-2.8*u,-2.3*u); ctx.closePath(); }
  else if(kind==='ult'){ for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, r=i%2?1.5*u:3.6*u; ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r); } ctx.closePath(); }
  else { for(const y of [0.2,-2.2]){ ctx.moveTo(-3*u,y*u+2*u); ctx.lineTo(0,y*u-0.6*u); ctx.lineTo(3*u,y*u+2*u); ctx.lineTo(3*u,y*u+3.4*u); ctx.lineTo(0,y*u+0.8*u); ctx.lineTo(-3*u,y*u+3.4*u); ctx.closePath(); } } // climbing chevrons
  ctx.stroke(); ctx.fill();
}
// on the minimap: a small square in the crate's colour
function drawCratesMini(mx,my,ink){
  for(const c of crates){ const x=mx(c.x), y=my(c.y-CRATE_S); ctx.fillStyle=ink; ctx.fillRect(x-3,y-3,6,6); ctx.fillStyle=CRATE_KINDS[c.kind].c; ctx.fillRect(x-2,y-2,4,4); }
}
// test hook for screenshot scripts: a crate of that kind landed at x (default: just ahead of the vehicle to move)
function crateForce(kind,x){
  const p=players[cur]; x=x??clamp(p.x+p.facing*120,40,WORLD_W-40); const g=surfAt(x,p.y-40);
  const c={id:++crateN, kind:kind||'shield', x, y:g, x0:x, x1:x, y0:g, land:g, chute:false, vy:0, ph:0, gone:false}; crates.push(c); return c;
}
