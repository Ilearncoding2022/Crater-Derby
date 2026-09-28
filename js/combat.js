// Shells: launch, flight physics, hit detection, blast damage and fall damage
'use strict';

/* ---------- shooting ---------- */
// shells leave the tip of the drawn gun (the front of the rocket's launcher)
function muzzle(p){ const m=muzzleTip(p,true); return {x:m.x,y:m.y}; }
function spawn(p,pw){
  const V=VEH[p.type]; const a=p.angle*Math.PI/180; const m=muzzle(p);
  let spd=(5+pw/100*13)*V.speed*SHOT_K;
  const pr={x:m.x,y:m.y,px:m.x,py:m.y,owner:p,type:p.type,dmg:V.dmg,splash:V.splash,crater:V.crater,windF:V.wind,split:!!V.split,r:V.split?4:6,age:0,air:0,trail:[],
            bounces:V.bounce||0, chute:false, burn:0};
  if(V.thrust){ spd=5*SHOT_K; pr.burn=BURN; pr.thrust=0.2+pw/100*0.36; pr.r=5; }
  if(V.chute){ pr.r=6; }
  if(V.bounce){ pr.r=6; }
  pr.vx=p.facing*Math.cos(a)*spd; pr.vy=-Math.sin(a)*spd;
  return pr;
}
// muzzle smoke drifting out along the barrel and a small glow for the bloom (the starburst itself is drawn by drawVehicle).
// The spread is fixed, not random, so firing doesn't shift the seeded sequence the rest of the match draws from.
function muzzleBlast(p){
  const M=MUZ[p.type], m=muzzleTip(p);
  p.muzT=M.t;
  // the glow sits just ahead of the starburst and dies fast, so the cel flash still reads through it
  if(!reduceMotion) effects.push({kind:'flash',x:m.x+m.dx*7,y:m.y+m.dy*7,r:M.glow,life:0.06,max:0.06});
  // backblast smoke skims back along the ground instead of burrowing into it
  const dx=m.dx, dy=M.back?-Math.abs(m.dy)*0.3:m.dy;
  for(let i=0;i<M.smoke;i++){ const j=Math.sin(i*2.4+p.id), sp=0.5+i*0.9/M.smoke, ox=-dy*j*0.35, oy=dx*j*0.35;
    effects.push({kind:'smoke',fire:i<2,x:m.x+dx*(3+i*3),y:m.y+dy*(3+i*3),r:M.sr*(1-i*0.12),vx:(dx+ox)*sp,vy:(dy+oy)*sp-0.15-M.rise*(1+i*0.3),life:0.5+i*0.1,max:0.8}); }
}
// advances one projectile one frame; returns 'fly' | 'out' | 'hit' | 'split'
// w: the wind to fly in (the AI passes its own misjudged reading)
function advance(pr,w=wind){
  pr.age++;
  // long-flight bonus: builds after the first second, or straight away once a shell has bounced; parachute time counts half
  if(pr.age>AIR_GRACE||pr.hasBounced) pr.air+=pr.chute?0.5:1;
  let g=G, wf=pr.windF;
  if(pr.burn>0){ pr.burn--; const h=Math.atan2(pr.vy,pr.vx); pr.vx+=Math.cos(h)*pr.thrust; pr.vy+=Math.sin(h)*pr.thrust; g=G*0.3; }
  if(pr.chute){ g=G*0.3; wf=3.0; }
  pr.px=pr.x; pr.py=pr.y;
  pr.vy+=g; pr.vx+=w*WIND_K*wf; pr.x+=pr.vx; pr.y+=pr.vy;
  if(pr.vy<0) pr.rose=true;
  if(pr.chute && pr.vy>2.6*SHOT_K) pr.vy=2.6*SHOT_K;
  if(pr.type==='drifter' && !pr.chute && pr.vy>0){ pr.chute=true; pr.vy*=0.4; }
  if(pr.split && pr.vy>0 && (pr.rose||pr.age>=15*SHOT_K)) return 'split'; // flat shots never rise, so split a little way out
  if(pr.x<-60||pr.x>WORLD_W+60||pr.y>worldH+40) return 'out';
  // sample the path so fast shells can't skip through thin ridges (no need while the whole step is above the highest ground)
  if(pr.y<gTop&&pr.py<gTop) return 'fly';
  const n=Math.max(1,Math.ceil(Math.hypot(pr.x-pr.px,pr.y-pr.py)/4));
  let under=false;
  for(let i=1;i<=n;i++){ const sx=pr.px+(pr.x-pr.px)*i/n, sy=pr.py+(pr.y-pr.py)*i/n;
    if(sx>=0&&sx<WORLD_W&&sy>=gAt(sx)){ pr.x=sx; pr.y=sy; under=true; break; } }
  if(under){
    if(pr.bounces>0){
      pr.bounces--;
      const xi=clamp(Math.round(pr.x),3,WORLD_W-4); const sl=Math.atan2(ground[xi+3]-ground[xi-3],6);
      const nx=Math.sin(sl), ny=-Math.cos(sl); const d=pr.vx*nx+pr.vy*ny;
      pr.vx=(pr.vx-2*d*nx)*0.5; pr.vy=(pr.vy-2*d*ny)*0.5; pr.y=gAt(pr.x)-2; pr.bounced=true; pr.hasBounced=true;
      return 'fly';
    }
    return 'hit';
  }
  return 'fly';
}
// closest point on the projectile's last step to (qx,qy)
function nearOnPath(pr,qx,qy){
  const dx=pr.x-pr.px, dy=pr.y-pr.py, L=dx*dx+dy*dy;
  const t=L?clamp(((qx-pr.px)*dx+(qy-pr.py)*dy)/L,0,1):1;
  return {x:pr.px+dx*t, y:pr.py+dy*t};
}
function stepProjectiles(){
  const next=[];
  for(const pr of projectiles){
    const r=advance(pr);
    pr.trail.push({x:pr.x,y:pr.y}); if(pr.trail.length>14) pr.trail.shift();
    if(pr.bounced){ pr.bounced=false; puff(pr.x,pr.y,'#c9a97a',6); }
    if(pr.type==='mortar' && pr.age%3===0) particles.push({x:pr.x+Math.cos(pr.age*0.3)*4,y:pr.y-6,vx:(Math.random()*2-1)*1.5,vy:-Math.random()*1.5,life:0.25,s:1.5,kind:'spark',c:'#ffcc66'});
    if(r==='split'){
      for(const dv of [-1.3*SHOT_K,0,1.3*SHOT_K]) next.push({x:pr.x,y:pr.y,px:pr.x,py:pr.y,vx:pr.vx+dv,vy:pr.vy,owner:pr.owner,type:'bomblet',dmg:pr.dmg,splash:pr.splash,crater:pr.crater,windF:pr.windF,split:false,r:3,age:Math.max(20*SHOT_K,pr.age),air:pr.air,trail:[],bounces:0,chute:false,burn:0});
      puff(pr.x,pr.y,'#ffffff',8);
      continue;
    }
    if(r==='out'){ if(pr.owner.isAI&&!pr.owner.lastLand) pr.owner.lastLand={x:pr.x,y:pr.y}; continue; }
    let hit=r==='hit';
    if(!hit) for(const q of players){ if(q.hp<=0) continue; if(q===pr.owner&&pr.age<OWN_AGE) continue;
      const c=nearOnPath(pr,q.x,q.y-VEH_BOX[q.type].cy); if(vehHit(q,c.x,c.y)){ pr.x=c.x; pr.y=c.y; hit=true; break; } }
    if(hit){ impact(pr); continue; }
    next.push(pr);
  }
  projectiles=next;
}
function impact(pr){
  if(pr.owner.isAI&&!pr.owner.lastLand){ pr.owner.lastLand={x:pr.x,y:pr.y}; }
  const f=Math.min(1,pr.air/T_MAX);
  const dmgM=1+f, radM=1+0.5*f;
  const crater=pr.crater*radM, splash=pr.splash*radM;
  carve(pr.x,pr.y,crater); cam.hitX=pr.x; // the settle camera holds here
  explode(pr.x,pr.y,crater);
  shake=Math.max(shake, reduceMotion?0:crater/4);
  if(f>0.15) texts.push({x:pr.x,y:pr.y-crater-10,t:'x'+dmgM.toFixed(1),life:1.2,c:'#c8ffb0'});
  const mult=(doubleOn?2:1)*dmgM;
  for(const q of players){
    if(q.hp<=0) continue;
    const d=Math.max(0,Math.hypot(pr.x-q.x,pr.y-q.y)-12); // from the hull, not the origin, so a direct hit on the big body keeps full damage
    const raw=pr.dmg*Math.max(0,1-d/splash);
    if(raw>0.5){ damage(q,Math.round(raw*mult),'#ffe08a',pr.x); if(!reduceMotion){ slowT=Math.max(slowT,0.25); cam.bump=Math.max(cam.bump,0.08); } }
  }
  settle();
}
// bx: blast x, for the knockback shove (fall damage has none)
function damage(q,amt,color,bx){
  q.hp=Math.max(0,q.hp-amt);
  q.hitAt=performance.now()/1000; // white hit flash
  if(bx!==undefined){ q.kick=(Math.sign(q.x-bx)||q.facing*-1)*clamp(amt/35,0.4,1.5); q.kickT=0.4; }
  texts.push({x:q.x,y:q.y-VEH_BOX[q.type].top-6,t:'-'+amt,life:1.1,c:color||'#ffffff'});
  if(q.hp<=0 && !q.dead) killVehicle(q);
  updateHud();
}
function killVehicle(q){
  q.dead=true; q.deathT=0; q.deathSpin=(Math.random()<0.5?-1:1);
  effects.push({kind:'flash',x:q.x,y:q.y-8,r:60,life:0.4,max:0.4});
  const V=VEH[q.type];
  for(let i=0;i<14;i++){ const ang=-Math.PI/2+(Math.random()*2-1)*1.2, sp=3+Math.random()*7;
    particles.push({x:q.x,y:q.y-6,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,life:1+Math.random()*1,s:2.5+Math.random()*3.5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.4,c:i%3===0?TONES[PAINT[q.type]].mid:'#3a3a40'}); }
  for(let i=0;i<10;i++) particles.push({x:q.x,y:q.y-6,vx:(Math.random()*2-1)*5,vy:-Math.random()*6,life:0.4+Math.random()*0.4,s:2+Math.random()*3,kind:'spark',c:'#ffd166'});
  shake=Math.max(shake,reduceMotion?0:9);
}
function settle(){
  for(const q of players){
    const ny=gAt(q.x)-8; const drop=ny-q.y;
    if(drop>0){ q.y=ny; if(drop>25 && q.hp>0) damage(q,Math.round((drop-25)/6)+3,'#ff9b9b'); }
  }
}
