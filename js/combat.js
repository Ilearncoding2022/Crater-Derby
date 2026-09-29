// Shells: launch, flight physics and each weapon's tricks (piercing, pellets, salvos, small bombs, rolling and grinding, burrowing, airstrikes, storm clouds, anchor drags), hit detection, blast damage and fall damage
'use strict';

/* ---------- shooting ---------- */
// shells leave the tip of the drawn gun (the front of the rocket's launcher)
function muzzle(p){ const m=muzzleTip(p,true); return {x:m.x,y:m.y}; }
// one shell of weapon A leaving p's gun at power pw. o: da = extra angle (degrees), pk = power factor,
// wait = frames it sits in the gun first (a salvo's later shells), wob = a swarm pod's wander phase
function spawn(p,pw,A=armOf(p),o={}){
  const V=VEH[p.type], a=(p.angle+(o.da||0))*Math.PI/180, m=muzzle(p), P=clamp(pw*(o.pk||1),0,100);
  // reach shrinks the whole path: launch speed and engine burn by its square root (gravity, thrust and wind stay), so the
  // shot keeps its shape and lands reach times as far, at every power and angle
  const k=Math.sqrt(V.reach??1);
  let spd=(5+P/100*13)*(A.speed||V.speed)*SHOT_K*k;
  const pr={x:m.x,y:m.y,px:m.x,py:m.y,owner:p,arm:A,look:A.look,dmg:A.dmg??V.dmg,splash:A.splash??V.splash,crater:A.crater??V.crater,windF:A.wind??V.wind,
            splits:A.split||0,r:A.split?4:A.pierce?4.5:6,age:0,air:0,trail:[],bounces:A.bounce||0,chute:false,burn:0,pierce:A.pierce||0,wait:o.wait||0,gun:!!o.wait};
  if(A.thrust){ spd=5*SHOT_K*k; pr.burn=BURN*k; pr.thrust=(0.2+P/100*0.36)*A.thrust; pr.r=A.swarm?3.4:5; pr.wob=o.wob; }
  if(A.pellets){ pr.r=2.6; pr.x0=m.x; pr.y0=m.y; }
  pr.vx=p.facing*Math.cos(a)*spd; pr.vy=-Math.sin(a)*spd;
  return pr;
}
// everything one trigger pull puts in the air: a fan of pellets, a salvo or a swarm leaving one after another, or a single shell
function volleyOf(p,pw){
  const A=armOf(p);
  if(A.pellets) return [-8,-4,0,4,8].map(da=>spawn(p,pw,A,{da}));
  if(A.salvo) return [0.94,1,1.06].map((pk,i)=>spawn(p,pw,A,{pk,wait:i*16}));
  if(A.swarm) return [0,1,2].map(i=>spawn(p,pw,A,{da:(1-i)*0.8,wait:i*5,wob:i?i*2.1:undefined}));
  return [spawn(p,pw,A)];
}
// scattergun: air drag per frame, frames before a pellet fizzles out, and the distance over which its damage fades. Every pellet
// path is the one drag 0.96 over 55 frames gave, scaled up 2x: launch speed x sqrt 2 (ARMS), drag rate / sqrt 2, life x sqrt 2
const PELLET_DRAG=Math.pow(0.96,Math.SQRT1_2), PELLET_LIFE=55*Math.SQRT2*SHOT_K, PELLET_FADE=1200;
const ROLL_MAX=240, BURROW_F=24, BURROW_D=22; // roller: frames it may roll; bunker buster: frames spent digging, and how deep
const ROLL_DPS=14, GRIND_T=0.06; // roller: damage a second to an enemy it rolls through, paid out every GRIND_T seconds of contact
const BURST_DMG=0.5, BURST_SPLASH=0.6, BURST_CRATER=0.55, BURST_SPREAD=0.4; // bouncer's small bombs: their share of its blast, and their fan (radians)
const FLARE_F=60, STORM_H=200, STORM_W=0.12, STORM_T0=50, STORM_DT=50; // airstrike delay; thunderhead height over the ground, drift per unit of wind, strike timing
const TOW_D=130, TOW_V=2.2*SHOT_K; // grapple anchor: how far it drags a vehicle it hooks (before the long-flight bonus), and how fast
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
// advances one projectile one frame; returns 'fly' | 'out' | 'hit' | 'split', or for the ultimates 'call' (the airstrike's
// flare burnt down), 'zap' (a thunderhead strikes the ground under it), 'gone' (the thunderhead has spent itself) and
// 'towed' (a grapple anchor has finished dragging). w: the wind to fly in (the AI passes its own misjudged reading)
function advance(pr,w=wind){
  pr.age++;
  // after touching down: rolling, digging in, a planted flare, a storm cloud, an anchor dragging. None of that counts as flight
  if(pr.cloud) return stormStep(pr,w);
  if(pr.tow) return towStep(pr);
  if(pr.rolling) return rollStep(pr);
  if(pr.burrow>0){ pr.px=pr.x; pr.py=pr.y; pr.y+=BURROW_D/BURROW_F; return --pr.burrow>0?'fly':'hit'; }
  if(pr.stuck>0) return --pr.stuck>0?'fly':'call';
  // long-flight bonus: builds from launch; parachute time counts half
  pr.air+=pr.chute?0.5:1;
  let g=G, wf=pr.windF;
  if(pr.burn>0){ pr.burn--; const h=Math.atan2(pr.vy,pr.vx); pr.vx+=Math.cos(h)*pr.thrust; pr.vy+=Math.sin(h)*pr.thrust; g=G*0.3;
    if(pr.wob!==undefined){ const t=Math.sin(pr.age*0.25+pr.wob)*0.006, c=Math.cos(t), s=Math.sin(t), vx=pr.vx; pr.vx=vx*c-pr.vy*s; pr.vy=vx*s+pr.vy*c; } } // a swarm pod wanders
  if(pr.chute){ g=G*0.3; wf=3.0; }
  pr.px=pr.x; pr.py=pr.y;
  pr.vy+=g; pr.vx+=w*WIND_K*wf;
  if(pr.arm.pellets){ pr.vx*=PELLET_DRAG; pr.vy*=PELLET_DRAG; if(pr.age>PELLET_LIFE) return 'out'; }
  pr.x+=pr.vx; pr.y+=pr.vy;
  if(pr.vy<0) pr.rose=true;
  if(pr.chute && pr.vy>2.6*SHOT_K) pr.vy=2.6*SHOT_K;
  if(pr.arm.chute && !pr.chute && pr.vy>0){ pr.chute=true; pr.vy*=0.4; }
  const apex=pr.vy>0&&(pr.rose||pr.age>=15*SHOT_K); // flat shots never rise, so their apex is a little way out
  if(pr.splits && apex && pr.age>=(pr.splitAge||0)) return 'split';
  if(pr.arm.cloud && apex){ pr.cloud={t:0,n:0,flash:0}; pr.vx*=0.3; pr.vy=0; return 'fly'; }
  if(pr.x<-60||pr.x>WORLD_W+60||pr.y>worldH+40) return 'out';
  // sample the path so fast shells can't skip through thin ridges (no need while the whole step is above the highest ground)
  pr.inGround=false;
  if(pr.y<gTop&&pr.py<gTop) return 'fly';
  const n=Math.max(1,Math.ceil(Math.hypot(pr.x-pr.px,pr.y-pr.py)/4));
  if(pr.pierce>0){ // a sabot bores on through the ground it meets, slowing, until its reach runs out
    let dug=0; const step=Math.hypot(pr.x-pr.px,pr.y-pr.py)/n;
    for(let i=1;i<=n;i++){ const sx=pr.px+(pr.x-pr.px)*i/n, sy=pr.py+(pr.y-pr.py)*i/n; if(sx>=0&&sx<WORLD_W&&sy>=gAt(sx)) dug+=step; }
    if(!dug) return 'fly';
    pr.inGround=pr.x>=0&&pr.x<WORLD_W&&pr.y>=gAt(pr.x); pr.pierce-=dug; pr.vx*=0.97; pr.vy*=0.97;
    if(pr.pierce>0) return 'fly';
    pr.y=Math.min(pr.y,gAt(pr.x)); return 'hit'; // spent inside the hill: it goes off at the surface above
  }
  let under=false;
  for(let i=1;i<=n;i++){ const sx=pr.px+(pr.x-pr.px)*i/n, sy=pr.py+(pr.y-pr.py)*i/n;
    if(sx>=0&&sx<WORLD_W&&sy>=gAt(sx)){ pr.x=sx; pr.y=sy; under=true; break; } }
  if(under){
    if(pr.bounces>0){
      pr.bounces--;
      const v=reflect(pr,0.5); pr.vx=v.vx; pr.vy=v.vy; pr.y=gAt(pr.x)-2; pr.bounced=true;
      return 'fly';
    }
    if(pr.arm.burst&&!pr.small) pr.kick=reflect(pr,0.55); // the way its small bombs fly off (stepProjectiles)
    if(pr.arm.roll){ pr.rolling=true; pr.rv=pr.vx*0.35; pr.y=gAt(pr.x)-pr.r; pr.still=0; pr.rollT=0; pr.spin=0; return 'fly'; }
    if(pr.arm.burrow){ pr.burrow=BURROW_F; pr.y=gAt(pr.x); pr.vx=pr.vy=0; pr.trail.length=0; return 'fly'; }
    if(pr.arm.flare&&!pr.missile){ pr.stuck=FLARE_F; pr.h=Math.atan2(pr.vy,pr.vx); pr.y=gAt(pr.x)-2; pr.vx=pr.vy=0; pr.burn=0; return 'fly'; }
    return 'hit';
  }
  return 'fly';
}
// a shell's velocity bounced off the ground under it, keeping k of its speed
function reflect(pr,k){
  const xi=clamp(Math.round(pr.x),3,WORLD_W-4); const sl=Math.atan2(ground[xi+3]-ground[xi-3],6);
  const nx=Math.sin(sl), ny=-Math.cos(sl); const d=pr.vx*nx+pr.vy*ny;
  return {vx:(pr.vx-2*d*nx)*k, vy:(pr.vy-2*d*ny)*k};
}
// the Bouncer's small bombs, thrown out of its blast in a fan along its bounce (or up and back off a vehicle it struck).
// Each carries a share of its blast, starts a fresh flight, and blows where it lands
function burstOf(pr){
  const k=pr.kick||{vx:-pr.vx*0.3,vy:-Math.abs(pr.vy)*0.4}, sp=Math.max(3*SHOT_K,Math.hypot(k.vx,k.vy)), h=Math.atan2(Math.min(k.vy,-1.5*SHOT_K),k.vx);
  const y=Math.min(pr.y,gAt(pr.x))-4, out=[];
  for(let i=0;i<pr.arm.burst;i++){ const a=h+(i-(pr.arm.burst-1)/2)*2*BURST_SPREAD/Math.max(1,pr.arm.burst-1);
    out.push({...pr,small:true,x:pr.x,y,px:pr.x,py:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,dmg:pr.dmg*BURST_DMG,splash:pr.splash*BURST_SPLASH,crater:pr.crater*BURST_CRATER,
      r:3.6,age:OWN_AGE,air:0,rose:false,bounces:0,trail:[],direct:null,kick:null,safe:8}); }
  return out;
}
// a Roller rolling through an enemy grinds it: ROLL_DPS a second while they touch (double once double damage is on), paid out
// in whole points every GRIND_T seconds with sparks, and whatever is left over once they part. The ticks add up in one
// running total over the target
function grind(pr){
  const g=pr.grind||(pr.grind={});
  for(const q of players){
    if(q.hp<=0||q===pr.owner) continue;
    const s=g[q.id]||(g[q.id]={owed:0,t:0,tx:null});
    if(vehHit(q,pr.x,pr.y)){
      s.owed+=ROLL_DPS/60*(doubleOn?2:1); s.t+=1/60;
      if(pr.age%3===0) particles.push({x:pr.x,y:pr.y-pr.r*0.5,vx:(Math.random()*2-1)*2.5-pr.rv,vy:-1-Math.random()*2.5,life:0.3,s:1.6,kind:'spark',c:'#ffd166'});
      if(s.t<GRIND_T) continue;
      s.t-=GRIND_T;
    } else if(!(s.owed>=1)) continue;
    const n=Math.floor(s.owed); if(!n) continue;
    s.owed-=n; s.tx=damage(q,n,'#ffb07a',undefined,s.tx);
  }
}
// a Roller on the ground: gravity along the slope, rolling friction; it goes off once it has sat still a moment
function rollStep(pr){
  const s=(gAt(pr.x+3)-gAt(pr.x-3))/6; // dy/dx: positive falls away to the right
  pr.rv=(pr.rv+G*0.9*s/Math.sqrt(1+s*s))*0.98;
  pr.px=pr.x; pr.py=pr.y; pr.x+=pr.rv; pr.spin+=pr.rv/pr.r;
  if(pr.x<0||pr.x>=WORLD_W) return 'out';
  pr.y=gAt(pr.x)-pr.r;
  if(Math.abs(pr.rv)<0.08){ if(++pr.still>20) return 'hit'; } else pr.still=0;
  return ++pr.rollT>ROLL_MAX?'hit':'fly';
}
// a Thunderhead: sinks or climbs to STORM_H over the ground below, drifts downwind, strikes cloud.n times, then clears
function stormStep(pr,w){
  const c=pr.cloud; c.t++;
  pr.px=pr.x; pr.py=pr.y;
  pr.vx+=(w*STORM_W-pr.vx)*0.03; pr.x=clamp(pr.x+pr.vx,20,WORLD_W-20);
  pr.y+=(gAt(pr.x)-STORM_H-pr.y)*0.04;
  if(c.n<pr.arm.cloud&&c.t>=STORM_T0+c.n*STORM_DT){ c.n++; return 'zap'; }
  return c.t>STORM_T0+(pr.arm.cloud-1)*STORM_DT+40?'gone':'fly';
}
// a Grapple Anchor hooked into a vehicle: drags it t.left further the way the anchor flew, up slopes and down gentle ones.
// Where the ground drops away faster than that, the vehicle falls and lands with the usual fall damage (a balloon just
// sinks). Ground too steep to be dragged up, or the world's edge, stops the drag early
function towStep(pr){
  const t=pr.tow, q=t.q, V=VEH[q.type];
  pr.px=pr.x; pr.py=pr.y;
  if(t.left>0&&q.hp>0){
    const step=Math.min(TOW_V,t.left), nx=clamp(q.x+t.dir*step,20,WORLD_W-20);
    if(nx===q.x||!V.hover&&restY(q,nx)<q.y-step*1.5) t.left=0;
    else { q.odo=(q.odo||0)+nx-q.x; q.x=nx; t.left-=step;
      if(!V.hover&&!t.vy&&pr.age%4===0){ const fx=q.x+t.dir*V.w*0.45*VEH_S; groundPuff(fx,gAt(fx),2); } } // soil ploughed up ahead
  }
  const gy=restY(q);
  if(V.hover) q.y=gy<q.y?gy:q.y+(gy-q.y)*0.25;
  else if(!t.vy&&gy-q.y<=TOW_V*1.2) q.y=gy;
  else { if(!t.vy) t.y0=q.y; t.vy+=G; q.y=Math.min(gy,q.y+t.vy); // off a ledge
    if(q.y>=gy){ t.vy=0; fallHurt(q,gy-t.y0); groundPuff(q.x,gy,8); shake=Math.max(shake,reduceMotion?0:4); } }
  pr.x=q.x+t.ox; pr.y=q.y+t.oy; pr.vx=t.left>0?t.dir*TOW_V:0; pr.vy=0;
  const done=q.hp<=0||t.left<=0&&!t.vy&&Math.abs(gy-q.y)<1;
  return done||++t.n>600?'towed':'fly';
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
    if(pr.wait>0){ // a salvo's or swarm's later shell, still in the gun (it leaves from wherever the gun is now), or a missile not yet called in
      if(--pr.wait===0&&pr.gun){ const m=muzzle(pr.owner); pr.x=pr.px=m.x; pr.y=pr.py=m.y; muzzleBlast(pr.owner); pr.owner.recoil=6; }
      next.push(pr); continue; }
    const r=advance(pr);
    if(pr.rolling||pr.burrow>0||pr.stuck>0||pr.cloud||pr.tow){ if(pr.trail.length) pr.trail.shift(); } // off the ground's air: the trail fades
    else { pr.trail.push({x:pr.x,y:pr.y}); if(pr.trail.length>14) pr.trail.shift(); }
    if(pr.bounced){ pr.bounced=false; puff(pr.x,pr.y,'#c9a97a',6); }
    if(pr.inGround!==!!pr.wasIn){ pr.wasIn=pr.inGround; groundPuff(pr.x,gAt(pr.x),5); } // a sabot going into, or out of, a hill
    if((pr.look==='fuse'||pr.look==='drill')&&!pr.burrow&&pr.age%3===0) particles.push({x:pr.x+Math.cos(pr.age*0.3)*4,y:pr.y-6,vx:(Math.random()*2-1)*1.5,vy:-Math.random()*1.5,life:0.25,s:1.5,kind:'spark',c:'#ffcc66'});
    if(pr.burrow>0&&pr.burrow%3===0) groundPuff(pr.x,gAt(pr.x),3); // the bunker buster spits soil as it digs
    if(pr.stuck>0&&pr.age%2===0){ // the airstrike flare: red sparks and smoke going up
      particles.push({x:pr.x,y:pr.y-4,vx:(Math.random()*2-1)*1.2,vy:-1.5-Math.random()*2.5,life:0.4+Math.random()*0.3,s:1.6+Math.random()*1.4,kind:'spark',c:'#ff4a3a'});
      if(pr.age%6===0) effects.push({kind:'smoke',x:pr.x,y:pr.y-8,r:4+Math.random()*3,vx:(Math.random()*2-1)*0.2,vy:-0.9-Math.random()*0.5,life:1.2,max:1.6}); }
    if(r==='split'){ // each split three ways; a Cluster Storm's bomblets split once more a moment later, a little tighter
      const dv=(pr.splitAge?0.75:1.3)*SHOT_K, age=Math.max(20*SHOT_K,pr.age);
      for(const d of [-dv,0,dv]) next.push({...pr,px:pr.x,py:pr.y,vx:pr.vx+d,look:'bomblet',splits:pr.splits-1,splitAge:age+22*SHOT_K,r:pr.splits>1?3.6:3,age,trail:[]});
      puff(pr.x,pr.y,'#ffffff',8);
      continue;
    }
    if(r==='call'){ // the flare burns down: missiles drop in from above the view, spread round it, one after another
      const top=cam.y-worldH/(2*cam.z), A=pr.arm;
      for(let i=0;i<A.flare;i++){ const x=pr.x+(i-(A.flare-1)/2)*60+(Math.random()*2-1)*12, y=Math.min(top,gAt(x)-400)-60-i*25;
        next.push({x,y,px:x,py:y,owner:pr.owner,arm:A,look:'missile',missile:true,dmg:pr.dmg,splash:pr.splash,crater:pr.crater,windF:0,splits:0,r:5,age:OWN_AGE,air:pr.air,trail:[],
          bounces:0,chute:false,burn:9999,thrust:0.12,pierce:0,wait:1+i*7,gun:false,vx:(Math.random()*2-1)*0.6,vy:7*SHOT_K}); }
      continue;
    }
    if(r==='zap'){ stormStrike(pr); next.push(pr); continue; }
    if(r==='gone'){ for(let i=0;i<6;i++) effects.push({kind:'smoke',dark:true,x:pr.x+(i-2.5)*9,y:pr.y+(Math.random()*2-1)*6,r:9+Math.random()*6,vx:(i-2.5)*0.15,vy:-0.2,life:0.9,max:1.2}); continue; }
    if(r==='towed'){ cam.hitX=pr.x; settle(); continue; } // the settle camera holds where the drag ended
    if(r==='out'){ if(pr.owner.isAI&&!pr.owner.lastLand) pr.owner.lastLand={x:pr.x,y:pr.y}; if(pr.arm.pellets) puff(pr.x,pr.y,'#ffe6a0',3); continue; }
    let hit=r==='hit';
    if(pr.safe>0) pr.safe--; // a small bomb clearing the vehicle its parent struck
    if(pr.rolling&&!hit) grind(pr); // a Roller rolls on through vehicles
    else if(!hit&&!pr.stuck&&!pr.cloud&&!pr.tow&&!(pr.safe>0)) for(const q of players){ if(q.hp<=0) continue; if(q===pr.owner&&pr.age<OWN_AGE) continue;
      const c=nearOnPath(pr,q.x,q.y-VEH_BOX[q.type].cy); if(vehHit(q,c.x,c.y)){ pr.x=c.x; pr.y=c.y; pr.direct=q; hit=true; break; } }
    // a flare that finds a vehicle plants at its feet: the missiles do the damage
    if(hit&&pr.arm.flare&&!pr.missile){ pr.stuck=FLARE_F; pr.h=Math.atan2(pr.vy,pr.vx); pr.y=gAt(pr.x)-2; pr.vx=pr.vy=0; pr.burn=0; next.push(pr); continue; }
    if(hit){ impact(pr); if(pr.arm.burst&&!pr.small) next.push(...burstOf(pr)); if(pr.tow) next.push(pr); continue; } // a hooked anchor stays to drag
    next.push(pr);
  }
  projectiles=next;
}
function impact(pr){
  if(pr.owner.isAI&&!pr.owner.lastLand){ pr.owner.lastLand={x:pr.x,y:pr.y}; }
  const f=Math.min(1,pr.air*AIR_RATE/T_MAX);
  const dmgM=1+f, radM=BLAST_K*(1+0.5*f);
  const crater=pr.crater*radM, splash=pr.splash*radM;
  cam.hitX=pr.x; // the settle camera holds here
  if(pr.arm.anchor){ groundPuff(pr.x,gAt(pr.x),10); if(pr.direct) puff(pr.x,pr.y,'#dfe6f0',6); shake=Math.max(shake,reduceMotion?0:4); } // an anchor thumps in (clanging off a hull): no blast
  else { carve(pr.x,pr.y,crater); explode(pr.x,pr.y,crater); shake=Math.max(shake, reduceMotion?0:crater/4); }
  if(f>0.15) texts.push({x:pr.x,y:pr.y-crater-10,t:'x'+dmgM.toFixed(1),life:1.2,c:'#c8ffb0'});
  const mult=(doubleOn?2:1)*dmgM;
  // a scattergun pellet hits hardest close to the gun, down to 30% far off
  const base=pr.arm.pellets&&!pr.missile?pr.dmg*clamp(1.25-Math.hypot(pr.x-pr.x0,pr.y-pr.y0)/PELLET_FADE,0.3,1):pr.dmg;
  for(const q of players){
    if(q.hp<=0) continue;
    // from the hull, not the origin; a shell that struck the body itself does full damage to it, even high on a tall vehicle
    const d=q===pr.direct?0:Math.max(0,Math.hypot(pr.x-q.x,pr.y-q.y)-12);
    const raw=base*Math.max(0,1-d/splash);
    if(raw>0.5){ damage(q,Math.round(raw*mult),'#ffe08a',pr.x); if(!reduceMotion){ slowT=Math.max(slowT,0.25); cam.bump=Math.max(cam.bump,0.08); } }
  }
  if(pr.arm.anchor) hook(pr,splash,1+0.5*f);
  settle();
}
// a grapple anchor catches the enemy it struck, or the nearest one its blast reaches, to drag it k times TOW_D along its flight
function hook(pr,reach,k){
  let q=null, qd=reach;
  for(const o of players){ if(o===pr.owner||o.hp<=0) continue;
    const d=o===pr.direct?0:Math.max(0,Math.hypot(pr.x-o.x,pr.y-o.y)-12); if(d<qd){ q=o; qd=d; } }
  if(!q) return;
  const b=VEH_BOX[q.type], ox=clamp(pr.x-q.x,-b.rx,b.rx), oy=clamp(pr.y-q.y,-b.cy-b.ry*0.5,-b.cy*0.7); // held on the hull, clear of the ground
  pr.tow={q,dir:Math.sign(pr.vx)||pr.owner.facing,left:TOW_D*k,ox,oy,h:Math.atan2(pr.vy,pr.vx),vy:0,n:0};
  pr.x=q.x+ox; pr.y=q.y+oy;
}
// a thunderhead's strike: a jagged bolt from the cloud to the ground under it (drawn by fx.js), then an ordinary blast there
function stormStrike(pr){
  const gx=clamp(pr.x+(Math.random()*2-1)*10,0,WORLD_W-1), gy=gAt(gx), y0=pr.y+12, pts=[[pr.x,y0]];
  for(let y=y0;;){ y=Math.min(gy,y+10+Math.random()*12); const u=(y-y0)/Math.max(1,gy-y0); pts.push([pr.x+(gx-pr.x)*u+(y<gy?(Math.random()*2-1)*9:0),y]); if(y>=gy) break; }
  effects.push({kind:'zap',pts,life:0.28,max:0.28}); pr.cloud.flash=1;
  impact({...pr,x:gx,y:gy});
}
// soil kicked up where something digs into, bores out of, or heaps onto the ground
function groundPuff(x,y,n){
  for(let i=0;i<n;i++){ const a=-Math.PI/2+(Math.random()*2-1)*0.9, sp=1.5+Math.random()*3.5;
    particles.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.5+Math.random()*0.5,s:1.5+Math.random()*2.5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:SCENE.biome.chunks[Math.floor(Math.random()*3)]}); }
  effects.push({kind:'smoke',x,y:y-4,r:4+n*0.5,vx:0,vy:-0.4,life:0.7,max:1});
}
// bx: blast x, for the knockback shove (fall damage has none). tx: a running total from an earlier call (a Roller's grind
// ticks) to add amt to, held over the target without the white flash, which rapid ticks would keep lit. Returns the text
function damage(q,amt,color,bx,tx){
  q.hp=Math.max(0,q.hp-amt);
  const y=q.y-VEH_BOX[q.type].top-6;
  if(bx!==undefined){ q.kick=(Math.sign(q.x-bx)||q.facing*-1)*clamp(amt/35,0.4,1.5); q.kickT=0.4; }
  if(tx&&texts.includes(tx)){ tx.n+=amt; tx.t='-'+tx.n; tx.x=q.x; tx.y=y; if(tx.max) tx.life=Math.max(tx.life,tx.max-0.2); } // past its pop, it stays up
  else { if(!tx) q.hitAt=performance.now()/1000; // white hit flash
    tx={x:q.x,y,t:'-'+amt,n:amt,life:1.1,c:color||'#ffffff'}; texts.push(tx); }
  if(q.hp<=0 && !q.dead) killVehicle(q);
  updateHud();
  return tx;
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
// a fall of drop world units: the first 25 are free; a balloon just sinks
function fallHurt(q,drop){ if(drop>25 && q.hp>0 && !VEH[q.type].hover) damage(q,Math.round((drop-25)/6)+3,'#ff9b9b'); }
function settle(){
  for(const q of players){
    const ny=restY(q); const drop=ny-q.y;
    if(drop>0){ q.y=ny; fallHurt(q,drop); }
  }
}
