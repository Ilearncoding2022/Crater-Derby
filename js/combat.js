// Shells: launch, flight physics and each weapon's tricks (piercing, pellets, salvos, small bombs, rolling and grinding, burrowing, airstrikes, storm clouds, anchor drags, the frog's leap, tongue and froglets, the oak's roots, the skunk's gas, the shrimp's straight snaps, the thunderbird's gust and lightning, the porcupine's quills, the dung beetle's growing balls and boulder, the crocodile's hops and roll, the drill mole's tunnels, the dragon's breath and Dragonfire's fan of fireballs), hit detection, blast damage, healing and fall damage
'use strict';

/* ---------- shooting ---------- */
// shells leave the tip of the drawn gun (the front of the rocket's launcher). A gun, beak or snout reaching through ground (a cave's
// wall or roof) doesn't shoot from the far side: the shell starts where ground first meets the line out from the body's middle, and
// goes off against it
function muzzle(p){
  const m=muzzleTip(p,true), x0=p.x, y0=p.y-VEH_BOX[p.type].cy, L=Math.hypot(m.x-x0,m.y-y0), n=Math.ceil(L/2);
  const solid=(x,y)=>x>=0&&x<WORLD_W&&solidAt(x,y);
  if(solid(x0,y0)) return {x:m.x,y:m.y}; // (its middle buried: nothing to measure from)
  for(let i=1;i<=n;i++){ const u=i/n; if(solid(x0+(m.x-x0)*u,y0+(m.y-y0)*u)){ const v=(i-1)/n; return {x:x0+(m.x-x0)*v,y:y0+(m.y-y0)*v}; } }
  return {x:m.x,y:m.y};
}
// one shell of weapon A leaving p's gun at power pw. o: da = extra angle (degrees), pk = power factor,
// wait = frames it sits in the gun first (a salvo's later shells), wob = a swarm pod's wander phase, weave = a Twin Jet's side
function spawn(p,pw,A=armOf(p),o={}){
  const V=VEH[p.type], a=(worldAim(p)+(o.da||0))*Math.PI/180, m=muzzle(p), P=clamp(pw*(o.pk||1),0,100);
  // reach shrinks the whole path: launch speed and engine burn by its square root (gravity, thrust and wind stay), so the
  // shot keeps its shape and lands reach times as far, at every power and angle
  const k=Math.sqrt(A.reach??V.reach??1), f=P/100; // f: how far along the bar (POW_MIN in core.js sets its weakest end)
  let spd=(5*POW_MIN+f*(18*POW_MAX-5*POW_MIN))*(A.speed||V.speed)*SHOT_K*k;
  const pr={x:m.x,y:m.y,px:m.x,py:m.y,owner:p,arm:A,look:A.look,dmg:A.dmg??V.dmg,splash:A.splash??V.splash,crater:A.crater??V.crater,windF:A.wind??V.wind,
            splits:A.split||0,r:A.split?4:A.pierce?4.5:6,age:0,air:0,trail:[],bounces:A.bounce||0,chute:false,burn:0,pierce:A.pierce||0,wait:o.wait||0,gun:!!o.wait};
  if(A.thrust){ spd=5*(POW_MIN+f*(POW_MAX-POW_MIN))*SHOT_K*k; pr.burn=BURN*k; pr.thrust=(0.2*POW_MIN+f*(0.56*POW_MAX-0.2*POW_MIN))*A.thrust; pr.r=A.swarm?3.4:5; pr.wob=o.wob; }
  if(A.pellets){ pr.r=2.6; pr.x0=m.x; pr.y0=m.y; }
  if(A.arc) pr.r=8; // Ball Lightning: a big glowing ball
  if(A.twin){ pr.r=4.8; pr.weave=o.weave||0; pr.ox=pr.oy=0; } // a Twin Jet, weaving to one side first (weave: 1 or -1; 0 flies the arc they share)
  if(A.quills){ pr.r=2.4; pr.quill=true; } // a quill: thin, and it sticks where it hits (quills.js)
  if(A.boulder) pr.r=22; // the Boulder, as tall as a vehicle
  if(A.leap){ pr.x=pr.px=p.x; pr.y=pr.py=p.y-4; pr.r=9; } // the frog itself leaps, from where it sits
  if(A.tongue){ spd=TONGUE_V; pr.reach=A.tongue*Math.max(0.15,f*POW_MAX); pr.dist=0; pr.r=2.4; } // charge sets how far it reaches
  if(A.snap){ spd=SNAP_V; pr.reach=A.snap*Math.max(0.12,f*POW_MAX); pr.dist=0; pr.bore=A.bore||0; pr.r=A.bore?7:A.bounce?3.6:4.6; } // so does a snap's
  if(A.hops){ pr.hopsLeft=A.hops; pr.r=6.5; } // a Water Bomb (croc.js)
  if(A.dig) pr.r=5; // a Drill Charge's bit (mole.js)
  if(A.spray) pr.r=7.5; // Dragonfire's big fireball (its small ones: volleyOf)
  if(A.mg) pr.r=2.2; // an MG Burst's bullet
  if(A.mine) pr.r=5; // a Frost Mine (snowmobile.js)
  if(A.whirl){ pr.r=9; pr.whirl=whirlOf(p); } // a Gust Ball, looping as it goes (yacht.js)
  pr.vx=p.facing*Math.cos(a)*spd; pr.vy=-Math.sin(a)*spd;
  if(A.lunge){ pr.x=pr.px=p.x; pr.y=pr.py=p.y-(A.curl?CURL_CY:LUNGE_CY); pr.r=10; pr.vx=pr.vy=0; pr.lunge={left:LUNGE_MIN+(A.lunge-LUNGE_MIN)*f,dir:p.facing,hit:new Set()}; // the crocodile itself rolls (croc.js)
    if(A.curl) Object.assign(pr.lunge,{curl:true,path:[],back:false}); } // or the Dung Beetle, and back (dung.js)
  if(A.dive) startDive(pr,p,A,f,a); // the Bulldozer itself dives into the ground (dozer.js)
  if(A.breath){ const ux=p.facing*Math.cos(a), uy=-Math.sin(a); pr.r=3; pr.vx=ux*BREATH_V; pr.vy=uy*BREATH_V; pr.breath={reach:A.breath*clamp(f,0.15,1),x0:m.x,y0:m.y,ux,uy,d:0,hit:new Set()}; } // a cone of fire (dragon.js)
  if(A.musk) muskOf(pr,p,f); // a burst of musk all round the Skunk (stink.js)
  if(A.tunnel){ const x=clamp(p.x+p.facing*30,4,WORLD_W-4); pr.x=pr.px=x; pr.y=pr.py=surfAt(x,p.y+8)+TUN_D; pr.vx=pr.vy=0; pr.tun={left:Math.max(80,A.tunnel*f*POW_MAX),dir:p.facing}; }
  return pr;
}
// is there ground over (x, y) below height top? A shell that meets ground carries on (hops, bounces, rolls, burrows, hatches) from
// the top of the ground it met; where that top is above a roof over the shell (it hit a cave's wall or roof), it would come out
// through the rock, so it goes off where it hit instead. Out in the open (a cliff face with sky over it) it carries on from the top
const roofed=(x,y,top)=>{ if(!(top<y-3)) return false; for(let yy=y-2;yy>top+1;yy-=2) if(solidAt(x,yy)) return true; return false; };
// a Twin Jet swings across the arc the two share (where it'd be without its offset ox,oy), out JET_W to either side square to the
// way it's going and back, the two always opposite, so they part, cross, part the other way and cross again
function weaveStep(pr){
  const l=Math.hypot(pr.vx,pr.vy)||1, o=pr.weave*JET_W*Math.min(1,pr.age/JET_RAMP)*Math.sin(pr.age*2*Math.PI/JET_T), ox=-pr.vy/l*o, oy=pr.vx/l*o;
  pr.x+=ox-pr.ox; pr.y+=oy-pr.oy; pr.ox=ox; pr.oy=oy;
}
// everything one trigger pull puts in the air: a fan of pellets, a salvo or a swarm leaving one after another, or a single shell
function volleyOf(p,pw){
  const A=armOf(p), piece=v=>{ for(const pr of v) pr.piece=true; return v; }; // pieces: a charged one's bolt is smaller (storms.js)
  if(A.pellets) return piece([-2,-1,0,1,2].map(i=>spawn(p,pw,A,{da:i*(A.fan||4)})));
  if(A.quills) return piece(Array.from({length:A.quills},(_,i)=>spawn(p,pw,A,{da:(i-(A.quills-1)/2)*A.fan})));
  if(A.salvo) return piece([0.94,1,1.06].map((pk,i)=>spawn(p,pw,A,{pk,wait:i*16})));
  if(A.swarm) return piece([0,1,2].map(i=>spawn(p,pw,A,{da:(1-i)*0.8,wait:i*5,wob:i?i*2.1:undefined})));
  if(A.twin) return piece([1,-1].map(weave=>spawn(p,pw,A,{weave})));
  if(A.spray){ const S=A.spray; // Dragonfire: the big fireball down the aim, then the small ones S.gap frames apart, fanning out to either side of it
    return [spawn(p,pw,A),...piece(Array.from({length:S.n},(_,i)=>Object.assign(spawn(p,pw,A,{da:(i%2?-1:1)*(1+(i>>1))*S.fan,wait:(i+1)*S.gap}),{dmg:S.dmg,splash:S.splash,crater:S.crater,r:4,lavaW:S.lava})))]; }
  if(A.mg) return piece(Array.from({length:A.mg},(_,i)=>spawn(p,pw,A,{da:((i*3)%5-2)*0.6,wait:i*4}))); // an MG Burst: bullets one after another, a hair apart
  if(A.rack) return piece(Array.from({length:A.rack},(_,i)=>spawn(p,pw,A,{da:((i*5)%8-3.5)*0.7,pk:0.97+((i*3)%4)*0.02,wait:i*6,wob:i*1.7}))); // a Rocket Rack's rockets, spreading
  return [spawn(p,pw,A)];
}
// scattergun: air drag per frame, frames before a pellet fizzles out, and the distance over which its damage fades. Every pellet
// path is the one drag 0.96 over 55 frames gave, scaled up 2x: launch speed x sqrt 2 (ARMS), drag rate / sqrt 2, life x sqrt 2
const PELLET_DRAG=Math.pow(0.96,Math.SQRT1_2), PELLET_LIFE=55*Math.SQRT2*SHOT_K, PELLET_FADE=1200;
const ROLL_MAX=240, BURROW_F=24, BURROW_D=22; // roller: frames it may roll; bunker buster: frames spent digging, and how deep
const ROLL_DPS=14, GRIND_T=0.06; // roller: damage a second to an enemy it rolls through, paid out every GRIND_T seconds of contact
// Boulder: its top speed, the least it keeps up for its first BOULDER_F frames (on ground it can climb), and its grind's damage a second
const BOULDER_V=2.6, BOULDER_MIN=1.1, BOULDER_F=200, BOULDER_DPS=20;
const BURST_DMG=0.5, BURST_SPLASH=0.6, BURST_CRATER=0.55, BURST_SPREAD=0.4; // bouncer's small bombs: their share of its blast, and their fan (radians)
const FLARE_SMOKE=['#ffd6cc','#ee8a7c']; // an airstrike flare's red marker smoke: lit, base
const FLARE_F=60, STORM_H=200, STORM_W=0.12, STORM_T0=50, STORM_DT=50; // airstrike delay; thunderhead height over the ground, drift per unit of wind, strike timing
const TOW_D=130, TOW_V=2.2*SHOT_K; // grapple anchor: how far it drags a vehicle it hooks (before the long-flight bonus), and how fast
const TONGUE_V=9*SHOT_K; // tongue lash: its speed, whatever the charge
const HOP_VX=1.9, HOP_VY=5.2, HOP_REST=6, HOPS=8; // froglets: each hop's speed out and up (about 60 along, 40 high), the pause between hops, hops before they pop
const TUN_V=11, TUN_D=14; // root snare: how fast it tunnels along the ground, and how deep under it
const SNARE_W=0.8; // root snare: it snares a vehicle whose hull (VEH_BOX rx) is within this share of the burst
// Twin Jets: how far each stream swings out from the arc they share (world units), the frames of one weave (out, back across
// the other, out the other side and back), and the frames they take to open out from the claw
const JET_W=68, JET_T=48, JET_RAMP=14;
// Pistol Shrimp's snaps: their speed, whatever the charge; a Snap Shot's damage popping at the start of its reach against the end
// (it rises with the square of how far along it is); the radius of the trench a Boiling Bubble leaves
const SNAP_V=15*SHOT_K, SNAP_MIN=0.35, BOIL_R=13;
// muzzle smoke drifting out along the barrel and a small glow for the bloom (the starburst itself is drawn by drawVehicle).
// The spread is fixed, not random, so firing doesn't shift the seeded sequence the rest of the match draws from.
function muzzleBlast(p){
  const M=MUZ[p.type], m=muzzleTip(p);
  p.muzT=M.t;
  // the glow sits just ahead of the starburst and dies fast, so the cel flash still reads through it
  if(!reduceMotion&&M.glow) effects.push({kind:'flash',x:m.x+m.dx*7,y:m.y+m.dy*7,r:M.glow,life:0.06,max:0.06,lit:true}); // (lit: too small and brief to light the ground, which costs a pass a frame: fx.js)
  // backblast smoke skims back along the ground instead of burrowing into it
  const dx=m.dx, dy=M.back?-Math.abs(m.dy)*0.3:m.dy;
  for(let i=0;i<M.smoke;i++){ const j=Math.sin(i*2.4+p.id), sp=0.5+i*0.9/M.smoke, ox=-dy*j*0.35, oy=dx*j*0.35;
    effects.push({kind:'smoke',fire:!M.gas&&!M.dust&&i<2,gas:M.gas,x:m.x+dx*(3+i*3),y:m.y+dy*(3+i*3),r:M.sr*(1-i*0.12),vx:(dx+ox)*sp,vy:(dy+oy)*sp-0.15-M.rise*(1+i*0.3),life:0.5+i*0.1,max:0.8}); }
  if(p.type==='porcupine') p.bare=Math.min(1,(p.bare||0)+0.3); // quills gone from its back (they grow back while it waits: driveTick)
  // the Phoenix's downbeat throws gold sparks off its wings (hashed, not random, like the smoke above)
  if(M.sparks&&!reduceMotion) for(let i=0;i<M.sparks;i++){ const h=k=>sHash(p.shots*M.sparks+i,k)*2-1, a=-Math.PI/2+h(1)*1.6, sp=3+h(2)*1.5;
    particles.push({x:p.x-p.facing*10+h(3)*30,y:p.y-34+h(4)*16,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.45+h(5)*0.15,s:1.6,kind:'spark',c:'#ffd84a'}); }
}
// advances one projectile one frame; returns 'fly' | 'out' | 'hit' | 'split', or for the ultimates 'call' (the airstrike's
// flare burnt down), 'zap' (a thunderhead strikes the ground under it), 'gone' (the thunderhead has spent itself) and
// 'towed' (a grapple anchor has finished dragging). w: the wind to fly in (the AI passes its own misjudged reading)
function advance(pr,w=wind){
  pr.age++;
  if(pr.whirl) pr.whirl.n=0; // (a Gust Ball's loop this frame: none, till whirlStep samples one)
  // after touching down: rolling, digging in, a planted flare, a storm cloud, an anchor dragging. None of that counts as flight
  if(pr.cloud) return stormStep(pr,w);
  if(pr.tow) return towStep(pr);
  if(pr.toss) return tossStep(pr);
  if(pr.tun) return tunnelStep(pr);
  if(pr.hop) return hopStep(pr);
  if(pr.lunge) return lungeStep(pr); // a Death Roll (croc.js)
  if(pr.breath) return breathStep(pr); // Flame Breath (dragon.js)
  if(pr.dig) return digStep(pr); // a Drill Charge drilling its U (mole.js)
  if(pr.cave) return caveStep(pr); // a Cave-In's tunnel (mole.js)
  if(pr.dive) return diveStep(pr); // Deep Dig (dozer.js)
  if(pr.tw) return twisterStep(pr); // a Twister on the ground (yacht.js)
  if(pr.rolling) return rollStep(pr);
  if(pr.burrow>0){ pr.px=pr.x; pr.py=pr.y; pr.y+=BURROW_D/BURROW_F; return --pr.burrow>0?'fly':'hit'; }
  if(pr.stuck>0) return --pr.stuck>0?'fly':'call';
  if(pr.spin) return spinStep(pr); // caught in a cyclone (storms.js)
  if(pr.arm.snap) return snapStep(pr);
  // long-flight bonus: builds from launch; parachute time counts half, and a Water Bomb's hops not at all
  if(!pr.landed) pr.air+=pr.chute?0.5:pr.arm.airK||1;
  let g=G*(pr.arm.float||1), wf=pr.windF; // (Ball Lightning floats)
  if(pr.burn>0){ pr.burn--; const h=Math.atan2(pr.vy,pr.vx); pr.vx+=Math.cos(h)*pr.thrust; pr.vy+=Math.sin(h)*pr.thrust; g=G*0.3;
    if(pr.wob!==undefined){ const t=Math.sin(pr.age*0.25+pr.wob)*0.006, c=Math.cos(t), s=Math.sin(t), vx=pr.vx; pr.vx=vx*c-pr.vy*s; pr.vy=vx*s+pr.vy*c; } } // a swarm pod wanders
  if(pr.chute){ g=G*0.3; wf=3.0; }
  if(pr.arm.kite){ const k=kiteFlight(pr,w,pr.vy>0&&(pr.rose||pr.age>=15*SHOT_K)); if(k){ g=k[0]; wf=k[1]; } } // a Box Kite Bomb hangs at the top, then dives (yacht.js)
  if(pr.arm.tongue){ g=G*0.05; wf=0; pr.dist+=Math.hypot(pr.vx,pr.vy); if(pr.dist>pr.reach) return 'out'; } // near-straight, then it snaps back
  pr.px=pr.x; pr.py=pr.y;
  pr.vy+=g; pr.vx+=w*WIND_K*wf;
  if(pr.arm.pellets){ pr.vx*=PELLET_DRAG; pr.vy*=PELLET_DRAG; if(pr.age>PELLET_LIFE) return 'out'; }
  pr.x+=pr.vx; pr.y+=pr.vy;
  if(pr.weave) weaveStep(pr);
  if(pr.whirl) whirlStep(pr); // a Gust Ball loops round the arc (yacht.js)
  if(storms.length&&stormFlight(pr)) return 'fly'; // lightning charges it, a cyclone catches it (storms.js)
  if(pr.vy<0) pr.rose=true;
  if(pr.chute && pr.vy>2.6*SHOT_K) pr.vy=2.6*SHOT_K;
  if(pr.arm.chute && !pr.chute && pr.vy>0){ pr.chute=true; pr.vy*=0.4; }
  const apex=pr.vy>0&&(pr.rose||pr.age>=15*SHOT_K); // flat shots never rise, so their apex is a little way out
  if(pr.splits && apex && pr.age>=(pr.splitAge||0)) return 'split';
  if(pr.arm.cloud && apex){ pr.cloud={t:0,n:0,flash:0}; pr.vx*=0.3; pr.vy=0; return 'fly'; }
  if(pr.x<-60||pr.x>WORLD_W+60||pr.y>worldH+40||hazardOn()&&pr.y>hazardY()) return 'out';
  // sample the path so fast shells can't skip through thin ridges (no need while the whole step is above the highest ground)
  pr.inGround=false;
  const W=pr.whirl&&pr.whirl.n?pr.whirl:null; // a Gust Ball's path this frame loops round: its samples, not the straight step (yacht.js)
  if((W?W.lo:Math.max(pr.y,pr.py))<gTop) return 'fly';
  const n=W?W.n:Math.max(1,Math.ceil(Math.hypot(pr.x-pr.px,pr.y-pr.py)/4));
  if(pr.pierce>0){ // a sabot bores on through the ground it meets, slowing, until its reach runs out
    let dug=0; const step=Math.hypot(pr.x-pr.px,pr.y-pr.py)/n;
    for(let i=1;i<=n;i++){ const sx=pr.px+(pr.x-pr.px)*i/n, sy=pr.py+(pr.y-pr.py)*i/n; if(!(sx>=0&&sx<WORLD_W&&solidAt(sx,sy))) continue;
      const gm=gemBounce(pr,diamondAt(sx,sy),pr.px+(pr.x-pr.px)*(i-1)/n,pr.py+(pr.y-pr.py)*(i-1)/n); // off a diamond, still boring, or it goes off on it (diamonds.js)
      if(gm==='fly') return 'fly'; if(gm==='hit'){ pr.x=sx; pr.y=sy; return 'hit'; }
      dug+=step; }
    if(!dug) return 'fly';
    pr.inGround=pr.x>=0&&pr.x<WORLD_W&&solidAt(pr.x,pr.y); pr.pierce-=dug; pr.vx*=0.97; pr.vy*=0.97;
    if(pr.pierce>0) return 'fly';
    pr.y=Math.min(pr.y,surfAt(pr.x,pr.y)); return 'hit'; // spent inside the hill: it goes off at the surface above
  }
  let under=false, qx=pr.px, qy=pr.py; // (qx, qy: the last clear point before it met the ground)
  for(let i=1;i<=n;i++){ const sx=W?W.xs[i]:pr.px+(pr.x-pr.px)*i/n, sy=W?W.ys[i]:pr.py+(pr.y-pr.py)*i/n;
    if(sx>=0&&sx<WORLD_W&&solidAt(sx,sy)){ qx=W?W.xs[i-1]:pr.px+(pr.x-pr.px)*(i-1)/n; qy=W?W.ys[i-1]:pr.py+(pr.y-pr.py)*(i-1)/n;
      const gm=gemBounce(pr,diamondAt(sx,sy),qx,qy); // a diamond: it bounces off, whatever it is, or goes off on it (diamonds.js)
      if(gm==='fly') return 'fly'; if(gm==='hit'){ pr.x=sx; pr.y=sy; return 'hit'; }
      pr.x=sx; pr.y=sy; under=true; break; } }
  if(under){
    if(!pr.arm.dig&&!pr.arm.cave&&roofed(qx,qy,surfAt(pr.x,pr.y))){ pr.roof={x:qx,y:qy}; return 'hit'; } // into a cave's wall or roof: it goes off there (roof: the air it came from, outAt)
    if(pr.hopsLeft>0){ hopOff(pr); return 'fly'; } // a Water Bomb hops on (croc.js)
    if(pr.arm.dig&&!pr.rivet){ startDig(pr); return 'fly'; } // a Drill Charge starts its U (mole.js)
    if(pr.arm.cave){ startCave(pr); return 'fly'; } // a Cave-In starts its tunnel (mole.js)
    if(pr.arm.twister&&!pr.tw){ startTwister(pr,w); return 'fly'; } // a Twister touches down (yacht.js)
    if(pr.bounces>0&&pr.arm.bounceK&&nearFoe(pr)) return 'hit'; // a Ricochet Round landing beside a vehicle goes off there
    if(pr.bounces>0){
      pr.bounces--;
      const v=reflect(pr,pr.arm.bounceK||0.5); pr.vx=v.vx; pr.vy=v.vy; pr.y=surfAt(pr.x,pr.y)-2; pr.bounced=true; // (a Ricochet Round keeps more of its speed)
      return 'fly';
    }
    if(pr.arm.burst&&!pr.small) pr.kick=reflect(pr,0.55); // the way its small bombs fly off (stepProjectiles)
    if(pr.arm.roll){ const A=pr.arm; pr.rolling=true; pr.rv=pr.vx*(A.boulder?0.5:0.35);
      pr.r0=pr.r0||pr.r; pr.rolled=pr.rolled||0; pr.dir=Math.sign(pr.vx)||pr.owner.facing; pr.y=surfAt(pr.x,pr.y)-pr.r; pr.still=0; pr.rollT=pr.rollT||0; pr.rollA=pr.rollA||0; return 'fly'; } // (rollT runs on over drops: a ball hopping ledge to ledge still stops)
    if(pr.arm.burrow){ pr.burrow=BURROW_F; pr.y=surfAt(pr.x,pr.y); pr.vx=pr.vy=0; pr.trail.length=0; return 'fly'; }
    if(pr.arm.flare&&!pr.missile){ pr.stuck=FLARE_F; pr.h=Math.atan2(pr.vy,pr.vx); pr.y=plantY(pr); pr.vx=pr.vy=0; pr.burn=0; return 'fly'; }
    if(pr.arm.spawn&&!pr.froglet){ pr.y=surfAt(pr.x,pr.y)-2; return 'hatch'; }
    return 'hit';
  }
  return 'fly';
}
// a Pistol Shrimp's snap: dead straight, with no gravity, no wind and no long-flight bonus, until its charged reach runs out (it
// pops there, in the air if need be) or it meets the ground. A snap with bounces left bounces off it from the last clear point (pr.bounces),
// a Boiling Bubble boils on through pr.bore units of it (pr.dug: it did this step, and stepProjectiles cuts the trench), anything
// else pops on it. Free of effects, like advance: the computer's aim simulation flies it too
function snapStep(pr){
  pr.px=pr.x; pr.py=pr.y; pr.dug=false;
  const sp=Math.hypot(pr.vx,pr.vy), f=clamp((pr.reach-pr.dist)/sp,0,1);
  pr.x+=pr.vx*f; pr.y+=pr.vy*f; pr.dist+=sp*f;
  if(storms.length&&stormFlight(pr)) return 'fly'; // lightning charges it, a cyclone catches it (storms.js)
  if(pr.x<-60||pr.x>WORLD_W+60||pr.y>worldH+40||hazardOn()&&pr.y>hazardY()) return 'out';
  pr.inGround=false;
  if(!(pr.y<gTop&&pr.py<gTop)){
    const n=Math.max(1,Math.ceil(sp*f/4)), st=sp*f/n; let fx=pr.px, fy=pr.py;
    for(let i=1;i<=n;i++){ const sx=pr.px+(pr.x-pr.px)*i/n, sy=pr.py+(pr.y-pr.py)*i/n;
      if(!(sx>=0&&sx<WORLD_W&&solidAt(sx,sy))){ fx=sx; fy=sy; continue; }
      const gm=gemBounce(pr,diamondAt(sx,sy),fx,fy); if(gm==='fly') return 'fly'; if(gm==='hit'){ pr.x=sx; pr.y=sy; return 'hit'; } // off a diamond, or it pops on it (diamonds.js)
      if(pr.bore>0){ pr.bore-=st; pr.dug=true; if(pr.bore>0) continue; pr.x=sx; pr.y=sy; return 'hit'; } // spent inside the hill: it bursts there
      if(pr.bounces>0){ pr.bounces--; pr.x=fx; pr.y=fy; const v=reflect(pr,1); pr.vx=v.vx; pr.vy=v.vy; pr.bounced=true; return 'fly'; }
      pr.x=sx; pr.y=sy; return 'hit'; }
    pr.inGround=pr.dug&&pr.x>=0&&pr.x<WORLD_W&&solidAt(pr.x,pr.y);
  }
  return pr.dist>=pr.reach-0.01?'hit':'fly';
}
// is a vehicle other than pr's own within RICO_NEAR of its blast's reach of it? (free of effects: the computer's simulation asks too)
const RICO_NEAR=0.6;
const nearFoe=pr=>players.some(q=>q.hp>0&&!q.sunk&&q!==pr.owner&&Math.hypot(q.x-pr.x,q.y-VEH_BOX[q.type].cy-pr.y)<pr.splash*BLAST_K*RICO_NEAR);
// a shell's velocity bounced off the ground under it, keeping k of its speed
function reflect(pr,k){
  const xi=clamp(Math.round(pr.x),3,WORLD_W-4); const sl=Math.atan2(slopeAt(xi,pr.y)*6,6);
  const nx=Math.sin(sl), ny=-Math.cos(sl); const d=pr.vx*nx+pr.vy*ny;
  return {vx:(pr.vx-2*d*nx)*k, vy:(pr.vy-2*d*ny)*k};
}
// the Bouncer's small bombs, thrown out of its blast in a fan along its bounce (or up and back off a vehicle it struck).
// a splitting shell's three bomblets (at the top of its arc); a Cluster Storm's split once more a moment later, a little tighter.
// Free of effects and randomness: the computer's aim simulation runs it too (simulateAll in ai.js), as it does burstOf
// where an airstrike flare plants: the ground under where it came down, or right there with no ground under it (it struck a
// vehicle hovering over a gap)
function plantY(pr){ const g=surfAt(pr.x,pr.y); return g<Infinity?g-2:pr.y; }
// where what a shell throws out as it goes off starts (small bombs, quills, shards, froglets): just over the ground it went off on.
// One that went off in a cave's roof or wall (advance: pr.roof) starts from the air it came out of, not from the top of the rock it's
// in, which may be a hill's top far above. Free of effects: the computer's simulation asks too
function outAt(pr){ return pr.roof?{x:pr.roof.x,y:pr.roof.y}:{x:pr.x,y:Math.min(pr.y,surfAt(pr.x,pr.y))-4}; }
function splitOf(pr){
  if(pr.arm.rivets) return rivetsOf(pr); // a Rivet Burst's fan of rivets (mole.js)
  if(pr.arm.rain) return rainOf(pr); // Ember Rain's embers (salamander.js)
  const dv=(pr.splitAge?0.75:1.3)*SHOT_K, age=Math.max(20*SHOT_K,pr.age);
  return [-dv,0,dv].map(d=>({...pr,piece:true,px:pr.x,py:pr.y,vx:pr.vx+d,look:'bomblet',splits:pr.splits-1,splitAge:age+22*SHOT_K,r:pr.splits>1?3.6:3,age,trail:[]}));
}
// Each carries a share of its blast, starts a fresh flight, and blows where it lands
function burstOf(pr){
  const k=pr.kick||{vx:-pr.vx*0.3,vy:-Math.abs(pr.vy)*0.4}, sp=Math.max(3*SHOT_K,Math.hypot(k.vx,k.vy)), h=Math.atan2(Math.min(k.vy,-1.5*SHOT_K),k.vx);
  const {x,y}=outAt(pr), out=[];
  for(let i=0;i<pr.arm.burst;i++){ const a=h+(i-(pr.arm.burst-1)/2)*2*BURST_SPREAD/Math.max(1,pr.arm.burst-1);
    out.push({...pr,small:true,piece:true,bolted:false,roof:null,x,y,px:x,py:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,dmg:pr.dmg*BURST_DMG,splash:pr.splash*BURST_SPLASH,crater:pr.crater*BURST_CRATER,
      r:3.6,age:OWN_AGE,air:0,rose:false,bounces:0,trail:[],direct:null,kick:null,safe:8}); }
  return out;
}
// a Roller rolling through an enemy grinds it: dps (ROLL_DPS) a second while they touch (double once double damage is on, and with its
// owner's affinity: affinity.js), paid out
// in whole points every GRIND_T seconds with sparks, and whatever is left over once they part. The ticks add up in one
// running total over the target. A Boulder grinds what it shoves (dung.js) the same way
function grind(pr,dps=ROLL_DPS){
  const g=pr.grind||(pr.grind={});
  for(const q of players){
    if(q.hp<=0||q===pr.owner) continue;
    const s=g[q.id]||(g[q.id]={owed:0,t:0,tx:null});
    if(pr.arm.boulder?vehHitR(q,pr.x,pr.y,pr.r):vehHit(q,pr.x,pr.y)){
      s.owed+=dps/60*(doubleOn?2:1)*affK(pr.owner,q); s.t+=1/60;
      if(pr.age%3===0) particles.push({x:pr.x,y:pr.y-pr.r*0.5,vx:(Math.random()*2-1)*2.5-pr.rv,vy:-1-Math.random()*2.5,life:0.3,s:1.6,kind:'spark',c:'#ffd166'});
      if(s.t<GRIND_T) continue;
      s.t-=GRIND_T;
    } else if(!(s.owed>=1)) continue;
    const n=Math.floor(s.owed); if(!n) continue;
    s.owed-=n; s.tx=damage(q,n,'#ffb07a',undefined,s.tx,pr.owner);
  }
}
// a ball on the ground: gravity along the slope, rolling friction; it goes off once it has sat still a moment. A Roller or a Dung Ball
// rolls on from a little of its landing speed; a Boulder trundles along no faster than BOULDER_V. Ground rising more than the ball's height in one step is a wall it bounces back off.
// A growing ball counts how far it has rolled (pr.rolled) and grows with it (growK in dung.js)
function rollStep(pr){
  const A=pr.arm, cy=pr.y+pr.r, s=slopeAt(pr.x,cy); // dy/dx under where it touches: positive falls away to the right
  pr.rv=(pr.rv+G*0.9*s/Math.sqrt(1+s*s))*(A.boulder?0.995:0.98);
  if(A.boulder){ const d=Math.sign(pr.rv)||pr.dir; pr.rv=clamp(pr.rv,-BOULDER_V,BOULDER_V);
    if(pr.rollT<BOULDER_F&&Math.abs(pr.rv)<BOULDER_MIN&&s*d>-0.35) pr.rv=d*BOULDER_MIN; } // (until it slows on a hill it can't climb)
  pr.px=pr.x; pr.py=pr.y; pr.x+=pr.rv; pr.rollA+=pr.rv/pr.r; // (its turn, for drawing: pr.spin is a cyclone's hold on it)
  if(pr.x<0||pr.x>=WORLD_W) return 'out';
  let g=surfAt(pr.x,cy);
  if(g<cy-Math.max(pr.r*1.2,Math.abs(pr.rv)*1.5)){ pr.x=pr.px; pr.rv*=-0.4; g=surfAt(pr.x,cy); } // a wall: it bounces back off it
  if(g-cy>pr.r*3){ pr.rolling=false; pr.vx=pr.rv; pr.vy=0; return 'fly'; } // off an edge: it drops until it lands again
  if(A.grow){ pr.rolled+=Math.abs(pr.x-pr.px); pr.r=pr.r0*growK(pr); }
  pr.y=g-pr.r;
  if(Math.abs(pr.rv)<0.08){ if(++pr.still>20) return 'hit'; } else pr.still=0;
  return ++pr.rollT>(A.boulder?ROLL_MAX*1.5:ROLL_MAX)?'hit':'fly';
}
// a Thunderhead: sinks or climbs to STORM_H over the ground below, drifts downwind, strikes cloud.n times, then clears
function stormStep(pr,w){
  const c=pr.cloud; c.t++;
  pr.px=pr.x; pr.py=pr.y;
  pr.vx+=(w*STORM_W-pr.vx)*0.03; if(storms.length) stormCloud(pr,w); pr.x=clamp(pr.x+pr.vx,20,WORLD_W-20);
  pr.y+=(gSky(pr.x)-STORM_H-pr.y)*0.04;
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
      if(!V.hover&&!t.vy&&pr.age%4===0){ const fx=q.x+t.dir*V.w*0.45*VEH_S; groundPuff(fx,surfAt(fx,q.y+8),2); } } // soil ploughed up ahead
  }
  const gy=restY(q);
  if(V.hover){ q.y=gy<q.y?gy:q.y+Math.min(3,(gy-q.y)*0.25); // sinking no faster than a balloon falls, so over nothing (gy Infinity) it never goes to Infinity
    if(hazardOn()&&q.y+8>=hazardY()){ sinkVehicle(q); return 'towed'; } }
  else if(!t.vy&&gy-q.y<=TOW_V*1.2) q.y=gy;
  else { t.vy+=G; q.y=Math.min(gy,q.y+t.vy); // off a ledge
    if(q.y>=gy){ t.vy=0; groundPuff(q.x,gy,8); shake=Math.max(shake,reduceMotion?0:4); }
    else if(hazardOn()&&q.y+8>=hazardY()){ sinkVehicle(q); return 'towed'; } }
  pr.x=q.x+t.ox; pr.y=q.y+t.oy; pr.vx=t.left>0?t.dir*TOW_V:0; pr.vy=0;
  const done=q.hp<=0||t.left<=0&&!t.vy&&Math.abs(gy-q.y)<1||++t.n>600;
  if(done) q.towed=false;
  return done?'towed':'fly';
}
// Uproot's throw: the vehicle flies straight up and drops back where it stood, slamming down for UPROOT_SLAM (a balloon just sinks;
// a Drill Mole's toss lands soft). Under a roof (a cave's, a floating island's) it goes up only until it bangs into it (cap: its q.y
// then, from the lowest underside over its middle and either side), then drops
const UPROOT_SLAM=24;
function tossStep(pr){
  const t=pr.toss, q=t.q; pr.px=pr.x; pr.py=pr.y;
  if(t.cap===undefined){ const w=VEH_BOX[q.type].rx*0.6; t.cap=Math.max(ceilAt(q.x-w,q.y+8),ceilAt(q.x,q.y+8),ceilAt(q.x+w,q.y+8))+VEH_BOX[q.type].top; }
  t.vy+=G; q.y+=t.vy;
  if(t.vy<0&&q.y<t.cap){ q.y=Math.min(t.cap,q.y-t.vy); t.vy=0; groundPuff(q.x,q.y-VEH_BOX[q.type].top,6); shake=Math.max(shake,reduceMotion?0:3); } // (never pushed down by a roof it already reached)
  pr.x=q.x; pr.y=q.y;
  const gy=restY(q);
  if(t.vy>0&&q.y>=gy){ q.y=gy; q.air=false; if(!t.soft&&q.hp>0&&!VEH[q.type].hover) damage(q,Math.round(UPROOT_SLAM*(doubleOn?2:1)*affK(pr.owner,q)),'#ffe08a',undefined,undefined,pr.owner); groundPuff(q.x,surfAt(q.x,q.y+8),8); shake=Math.max(shake,reduceMotion?0:5); return 'towed'; }
  if(hazardOn()&&q.y+8>=hazardY()){ sinkVehicle(q); return 'towed'; } // its ground was blasted away under it
  return 'fly';
}
// Root Snare underground: it follows the surface at TUN_D deep, measuring its reach along the ground, and bursts up where it runs out
function tunnelStep(pr){
  const t=pr.tun, s=slopeAt(pr.x,pr.y), step=Math.min(TUN_V,t.left); // it follows the surface of the ground it's in
  pr.px=pr.x; pr.py=pr.y; pr.x+=t.dir*step/Math.sqrt(1+s*s); t.left-=step;
  if(pr.x<4||pr.x>WORLD_W-4){ pr.x=clamp(pr.x,4,WORLD_W-4); t.left=0; }
  const g=surfAt(pr.x,pr.y); if(!(g<Infinity)){ pr.x=pr.px; pr.y=pr.py-TUN_D; pr.tun=null; return 'hit'; } // the ground ends: it bursts at the edge
  pr.y=g+TUN_D;
  if(t.left<=0||diamondAt(pr.x,pr.y)){ pr.y=g; pr.tun=null; return 'hit'; } // (a diamond stops it: it bursts over it)
  return 'fly';
}
// a froglet: short hops along the ground toward the enemy, a pause on each landing. Ground too steep to hop onto turns it back.
// It pops on the enemy (the hit test in stepProjectiles), or where its last hop lands
function hopStep(pr){
  const h=pr.hop; pr.px=pr.x; pr.py=pr.y;
  if(h.rest>0){ h.rest--; return 'fly'; }
  if(!h.air){ if(h.left--<=0) return 'hit';
    const tg=nearestFoe({team:pr.owner.team,x:pr.x,y:pr.y}), dir=h.dir||Math.sign((tg?tg.x:pr.x+pr.owner.facing)-pr.x)||pr.owner.facing; // toward the enemy nearest it; once turned back, it keeps going
    pr.vx=dir*HOP_VX*(0.9+0.1*(h.left%3)); pr.vy=-HOP_VY; h.air=true; }
  pr.vy+=G; pr.x+=pr.vx; pr.y+=pr.vy;
  if(pr.x<0||pr.x>=WORLD_W||hazardOn()&&pr.y>hazardY()) return 'out';
  const gy=surfAt(pr.x,pr.y+2)-2;
  if(pr.y>=gy){
    if(pr.vy>0&&pr.y-gy<pr.vy+6){ pr.y=gy; h.air=false; h.rest=HOP_REST; pr.vx=pr.vy=0; } // lands
    else { h.dir=-Math.sign(pr.vx); pr.x=pr.px; pr.y=Math.min(pr.y,surfAt(pr.x,pr.y+2)-2); pr.vx*=-0.3; } // into a wall: bounces back off it and turns round
  }
  return 'fly';
}
// the clutch's froglets, hatching one after another where it landed. On or against a vehicle they hatch just clear of it,
// on the side the clutch came down, so they hop into it one by one instead of all popping at once
function hatch(pr){
  puff(pr.x,pr.y,'#e8f7c8',8); const out=[], y0=pr.roof?pr.roof.y:pr.y; // (one that broke on a cave's roof hatches in the cave, under it: outAt)
  let cx=pr.roof?pr.roof.x:pr.x;
  for(const q of players){ if(q===pr.owner||q.hp<=0) continue; const clear=VEH_BOX[q.type].rx+14;
    if(Math.abs(cx-q.x)<clear) cx=q.x+(Math.sign(cx-q.x)||-(Math.sign(pr.vx)||pr.owner.facing))*clear; }
  for(let i=0;i<pr.arm.spawn;i++){ let x=clamp(cx+(i-1.5)*7,1,WORLD_W-2); if(pr.roof&&solidAt(x,y0)) x=cx; // (at a cave's edge, not in its wall)
    const g=surfAt(x,y0+2), y=g<Infinity?g-2:y0; // (one hatched over open air just drops)
    out.push({x,y,px:x,py:y,owner:pr.owner,arm:pr.arm,look:'froglet',froglet:true,piece:true,dmg:pr.dmg,splash:pr.splash,crater:pr.crater,windF:0,splits:0,r:3.4,age:OWN_AGE,
      air:pr.air,trail:[],bounces:0,chute:false,burn:0,pierce:0,wait:0,gun:false,vx:0,vy:0,hop:{left:HOPS,rest:6+i*7,air:false}}); }
  return out;
}
// Uproot: roots throw every other vehicle within reach up k times UPROOT high (rooted or not)
function heave(pr,reach,k){
  const out=[];
  for(const q of players){ if(q===pr.owner||q.hp<=0||q.air) continue;
    if(Math.max(0,Math.abs(q.x-pr.x)-12)>reach) continue;
    q.air=true; q.shove=null; knockedBy(q,pr.owner); out.push({x:q.x,y:q.y,px:q.x,py:q.y,owner:pr.owner,arm:pr.arm,look:'throw',dmg:0,splash:0,crater:0,windF:0,splits:0,r:1,age:OWN_AGE,air:0,trail:[],
      bounces:0,chute:false,burn:0,pierce:0,wait:4,gun:false,vx:0,vy:0,toss:{q,vy:-Math.sqrt(2*G*pr.arm.uproot*k*(VEH[q.type].slide??1))}}); }
  return out;
}
// the frog comes down from its leap: where the shell landed, or beside the vehicle it flopped onto
function land(pr){
  const o=pr.owner, q=pr.direct; let x=pr.x;
  if(q){ const dir=Math.sign(pr.vx)||o.facing; x=q.x-dir*(VEH_BOX[q.type].rx+VEH_BOX[o.type].rx*0.6); }
  o.x=clamp(x,20,WORLD_W-20); const gy=restY(o); if(gy<Infinity) o.y=gy; o.air=false; // over open air it falls from where it is (settle)
}
// closest point on the projectile's last step to (qx,qy)
function nearOnPath(pr,qx,qy){
  if(pr.whirl&&pr.whirl.n) return nearOnLoop(pr.whirl,qx,qy); // a Gust Ball's path this frame loops round (yacht.js)
  const dx=pr.x-pr.px, dy=pr.y-pr.py, L=dx*dx+dy*dy;
  const t=L?clamp(((qx-pr.px)*dx+(qy-pr.py)*dy)/L,0,1):1;
  return {x:pr.px+dx*t, y:pr.py+dy*t};
}
function stepProjectiles(){
  const next=[];
  for(const q of players) if(q.windT>0) q.windT--; // a trebuchet arm whipping up, in step with its shell's wait (fire, match.js)
  for(const pr of projectiles){
    if(pr.skyBolt&&pr.wait<=0){ skyStrike(pr); continue; } // a charged shell's bolt comes down (storms.js)
    if(pr.chain){ if(chainStep(pr)) next.push(pr); continue; } // Chain Lightning jumping on downwind (thunder.js)
    if(pr.musk){ if(muskStep(pr)) next.push(pr); continue; } // Musk Spray spreading round the Skunk (stink.js)
    if(pr.wait>0){ // a salvo's or swarm's later shell, still in the gun (it leaves from wherever the gun is now), or a missile not yet called in
      if(--pr.wait===0&&pr.gun){ const m=muzzle(pr.owner); pr.x=pr.px=m.x; pr.y=pr.py=m.y; muzzleBlast(pr.owner);
        if(MUZ[pr.owner.type].windup) pr.owner.throwS=-1; else pr.owner.recoil=6; } // a trebuchet doesn't kick (that would shift the spoon off the shell it just let go): its arm swings on instead (oakArm)
      next.push(pr); continue; }
    const r=advance(pr);
    if(pr.skipT>0) pr.skipT--; // a Water Bomb just bounced off a hull, clearing it
    if(pr.hopNow){ pr.hopNow=false; waterHop(pr,null); } // a Water Bomb's hop splashes (croc.js)
    if(pr.lunge) lungeHits(pr); // the Death Roll rolls into what's in its way (croc.js)
    if(pr.breath) breathFire(pr); // Flame Breath burns what it reaches (dragon.js)
    if(pr.dig) digWork(pr,DIG_R,r==='hit'); // a Drill Charge bores its tunnel (mole.js)
    if(pr.cave) digWork(pr,CAVE_R,r==='hit'); // and a Cave-In
    if(pr.dive) diveWork(pr,r==='hit'); // Deep Dig bores its tunnel, the bulldozer going with it (dozer.js)
    if(pr.tw&&r==='fly') twisterHits(pr); // a Twister throws what it reaches (yacht.js)
    if(pr.arm.arc&&r==='fly'&&!pr.spin) ballArcs(pr); // Ball Lightning arcs to vehicles it passes (thunder.js)
    if(pr.rolling&&(pr.arm.grow||pr.arm.boulder)&&r==='fly') dungGroove(pr); // a Dung Beetle's ball carves its groove (dung.js)
    if(pr.chargedNow){ pr.chargedNow=false; puff(pr.x,pr.y,'#dfe8ff',6); } // lightning charges it: it crackles blue from now on
    if(pr.charged&&pr.age%3===0) particles.push({x:pr.x+(Math.random()*2-1)*5,y:pr.y+(Math.random()*2-1)*5,vx:(Math.random()*2-1)*1.5,vy:(Math.random()*2-1)*1.5,life:0.2,s:1.6,kind:'spark',c:'#a9c4ff'});
    if(pr.charged&&!pr.bolted&&pr.stuck>0){ pr.bolted=true; next.push(chargeBolt(pr)); } // a charged flare brings its bolt down where it plants
    if(pr.arm.leap){ const o=pr.owner; o.x=clamp(pr.x,20,WORLD_W-20); o.y=pr.y; o.air=true; } // the frog rides its own leap
    if(pr.tun&&pr.age%3===0) groundPuff(pr.x,surfAt(pr.x,pr.y),2); // soil cracks over the root as it tunnels
    kothRockTrail(pr); // its glowing path through King of the Hill's ground (koth.js)
    if(pr.rolling||pr.burrow>0||pr.stuck>0||pr.cloud||pr.tow||pr.toss||pr.tun||pr.hop||pr.lunge||pr.breath||pr.dig||pr.cave||pr.dive||pr.tw){ if(pr.trail.length) pr.trail.shift(); } // off the ground's air: the trail fades
    else if(pr.whirl&&pr.whirl.n){ const W=pr.whirl; for(let i=1;i<=W.n;i++) pr.trail.push({x:W.xs[i],y:W.ys[i]}); if(pr.trail.length>WHIRL_TRAIL) pr.trail.splice(0,pr.trail.length-WHIRL_TRAIL); } // a Gust Ball's coil, every point of its loops
    else { pr.trail.push({x:pr.x,y:pr.y}); if(pr.trail.length>14) pr.trail.shift(); }
    if(pr.bounced){ pr.bounced=false; puff(pr.x,pr.y,'#c9a97a',6); }
    if(pr.gemHit){ pr.gemHit=false; gemSpark(pr.x,pr.y); } // off a diamond (diamonds.js)
    if(!!pr.inGround!==!!pr.wasIn){ pr.wasIn=pr.inGround; groundPuff(pr.x,surfAt(pr.x,pr.y),5); } // a sabot going into, or out of, a hill
    if(pr.dug){ const n=Math.max(1,Math.ceil(Math.hypot(pr.x-pr.px,pr.y-pr.py)/BOIL_R)); // a Boiling Bubble cuts its trench, steaming
      for(let i=1;i<=n;i++) carve(pr.px+(pr.x-pr.px)*i/n,pr.py+(pr.y-pr.py)*i/n,BOIL_R);
      if(pr.age%2===0) effects.push({kind:'smoke',steam:true,x:pr.x,y:pr.y-4,r:4+Math.random()*3,vx:(Math.random()*2-1)*0.4,vy:-1-Math.random()*0.5,life:0.45,max:0.6}); }
    if((pr.look==='fuse'||pr.look==='drill')&&!pr.burrow&&pr.age%3===0) particles.push({x:pr.x+Math.cos(pr.age*0.3)*4,y:pr.y-6,vx:(Math.random()*2-1)*1.5,vy:-Math.random()*1.5,life:0.25,s:1.5,kind:'spark',c:'#ffcc66'});
    if((pr.look==='feather'||pr.look==='ball'||pr.look==='thunder')&&pr.age%5===0) particles.push({x:pr.x,y:pr.y,vx:(Math.random()*2-1)*0.6,vy:(Math.random()*2-1)*0.6,life:0.3,s:1.4,kind:'spark',c:'#ffd84a'}); // the Phoenix's shots shed gold glitter
    if(pr.burrow>0&&pr.burrow%3===0) groundPuff(pr.x,surfAt(pr.x,pr.y),3); // the bunker buster spits soil as it digs
    if(pr.stuck>0&&pr.age%2===0){ // the airstrike flare: red sparks and smoke going up
      particles.push({x:pr.x,y:pr.y-4,vx:(Math.random()*2-1)*1.2,vy:-1.5-Math.random()*2.5,life:0.4+Math.random()*0.3,s:1.6+Math.random()*1.4,kind:'spark',c:'#ff4a3a'});
      if(pr.age%6===0) effects.push({kind:'smoke',col:FLARE_SMOKE,x:pr.x,y:pr.y-8,r:3.5+Math.random()*2.5,vx:(Math.random()*2-1)*0.3,vy:-1.1-Math.random()*0.5,life:1.6,max:2}); }
    if(r==='split'){ next.push(...splitOf(pr)); puff(pr.x,pr.y,'#ffffff',8);
      continue;
    }
    if(r==='call'&&pr.arm.glacier){ blastPuffs(pr.x,pr.y-14,16,3,{col:['#eef8ff','#a8d4ee'],r:5,up:0.7,vx:0.5,life:2.2,stagger:0.3}); next.push(glacierOf(pr)); continue; } // Glacier Drop's block comes down on it (snowmobile.js)
    if(r==='call'){ // the flare burns down: missiles drop in from above the view, spread round it, one after another
      const top=lockOn?Infinity:cam.y-viewH/(2*cam.z), A=pr.arm; // (linked over wifi, never the camera's: core.js)
      blastPuffs(pr.x,pr.y-14,16,3,{col:FLARE_SMOKE,r:5,up:0.7,vx:0.5,life:2.2,stagger:0.3}); // its red marker smoke drifts on up over the spot
      for(let i=0;i<A.flare;i++){ const x=pr.x+(i-(A.flare-1)/2)*60+(gRand()*2-1)*12, y=Math.min(top,gSky(x)-400)-60-i*25;
        next.push({x,y,px:x,py:y,owner:pr.owner,arm:A,look:'missile',missile:true,piece:true,dmg:pr.dmg,splash:pr.splash,crater:pr.crater,windF:0,splits:0,r:5,age:OWN_AGE,air:pr.air,trail:[],
          bounces:0,chute:false,burn:9999,thrust:0.12,pierce:0,wait:1+i*7,gun:false,vx:(gRand()*2-1)*0.6,vy:7*SHOT_K}); }
      continue;
    }
    if(r==='zap'){ stormStrike(pr); next.push(pr); continue; }
    if(r==='gone'){ for(let i=0;i<6;i++) effects.push({kind:'smoke',dark:true,x:pr.x+(i-2.5)*9,y:pr.y+(Math.random()*2-1)*6,r:9+Math.random()*6,vx:(i-2.5)*0.15,vy:-0.2,life:0.9,max:1.2}); continue; }
    if(r==='towed'){ cam.hitX=pr.x; settle(); continue; } // the settle camera holds where the drag ended
    if(r==='out'){ if(pr.owner.isAI&&!pr.owner.lastLand) pr.owner.lastLand={x:pr.x,y:pr.y};
      if(pr.lunge){ lungeEnd(pr); continue; } // the Death Roll is over (croc.js)
      if(pr.arm.pellets) puff(pr.x,pr.y,'#ffe6a0',3);
      const wet=hazardOn()&&pr.y>=hazardY()-6; if(wet) hazardSplash(pr.x,pr.froglet?0.5:1); // into the hazard
      if(pr.arm.leap&&wet){ const o=pr.owner; o.x=clamp(pr.x,20,WORLD_W-20); o.y=hazardY()-8; o.air=false; sinkVehicle(o); cam.hitX=o.x; }
      else if(pr.arm.leap){ land(pr); cam.hitX=pr.owner.x; settle(); } // leapt off the map: it stops at the edge
      continue; }
    let hit=r==='hit';
    if(pr.safe>0) pr.safe--; // a small bomb clearing the vehicle its parent struck
    if(pr.rolling&&!hit&&!pr.arm.grow){ grind(pr,pr.arm.boulder?BOULDER_DPS:ROLL_DPS); if(pr.arm.boulder) boulderPush(pr); } // a Roller rolls on through vehicles; a Boulder shoves them
    else if(!hit&&!pr.stuck&&!pr.cloud&&!pr.tow&&!pr.toss&&!pr.tun&&!pr.lunge&&!pr.breath&&!pr.dig&&!pr.cave&&!pr.dive&&!pr.tw&&!(pr.safe>0)) for(const q of players){ if(q.hp<=0||q===pr.skipQ&&pr.skipT>0) continue; if(q===pr.owner&&(pr.age<OWN_AGE||pr.arm.leap||pr.froglet)) continue;
      const c=pr.rolling?{x:pr.x+Math.sign(pr.rv)*pr.r*0.8,y:pr.y}:nearOnPath(pr,q.x,q.y-VEH_BOX[q.type].cy); // (a growing ball bursts on what it rolls into, its front first)
      if(vehHit(q,c.x,c.y)){ if(!pr.rolling){ pr.x=c.x; pr.y=c.y; } pr.direct=q; hit=true; break; } }
    // a Water Bomb with hops left bounces off a hull it meets, splashing it, and hops on (croc.js)
    if(hit&&r!=='hit'&&pr.hopsLeft>0&&pr.direct){ const q=pr.direct, b=VEH_BOX[q.type]; pr.direct=null; hopOff(pr,q.y-b.cy-b.ry); pr.hopNow=false; pr.skipQ=q; pr.skipT=24; waterHop(pr,q); next.push(pr); continue; }
    // a Cave-In that strikes a vehicle starts its tunnel in the ground under it (mole.js)
    if(hit&&r!=='hit'&&pr.arm.cave&&!pr.cave){ const g=surfAt(pr.x,pr.y); if(g<Infinity){ pr.direct=null; pr.y=g+2; startCave(pr); next.push(pr); continue; } }
    // a Twister that strikes a vehicle touches down under it, and has it at once (yacht.js)
    if(hit&&r!=='hit'&&pr.arm.twister&&!pr.tw){ pr.direct=null; startTwister(pr,wind); next.push(pr); continue; }
    // a Drill Charge breaking out under a vehicle hits it from below and throws it up a little (mole.js)
    if(hit&&pr.dig){ const q=digVictim(pr); if(q){ pr.direct=q; if(!VEH[q.type].rooted) next.push(tossUp(q,pr)); } }
    // a flare that finds a vehicle plants at its feet: the missiles do the damage
    if(hit&&pr.arm.flare&&!pr.missile){ pr.stuck=FLARE_F; pr.h=Math.atan2(pr.vy,pr.vx); pr.y=plantY(pr); pr.vx=pr.vy=0; pr.burn=0; next.push(pr); continue; }
    if(pr.charged&&!pr.bolted&&(hit||r==='hatch')){ pr.bolted=true; next.push(chargeBolt(pr)); } // it lands charged: its bolt follows
    if(r==='hatch'||hit&&pr.arm.spawn&&!pr.froglet){ cam.hitX=pr.x; next.push(...hatch(pr)); continue; } // the clutch hatches, even on a vehicle
    if(hit&&pr.arm.leap) land(pr);
    if(hit){ impact(pr); if(pr.arm.burst&&!pr.small) next.push(...burstOf(pr)); if(pr.tow) next.push(pr); if(pr.heave) next.push(...pr.heave); // a hooked anchor stays to drag
      if(pr.chainNext) next.push(pr.chainNext); // Chain Lightning's jumps follow its strike
      if(pr.arm.burr&&!pr.quill) next.push(...burrOf(pr)); // a Burr Bomb throws out its ring of quills (quills.js)
      if(pr.arm.shards&&!pr.shard) next.push(...shardsOf(pr)); // an Icicle Lance shatters into shards (snowmobile.js)
      if(pr.arm.leap){ const o=pr.owner; if(!o.fall){ const gy=restY(o); if(gy<Infinity) o.y=gy; } } continue; }
    next.push(pr);
  }
  projectiles=next;
}
function impact(pr){
  if(pr.owner.isAI&&!pr.owner.lastLand){ pr.owner.lastLand={x:pr.x,y:pr.y}; }
  if(pr.cave){ caveIn(pr); settle(); return; } // a Cave-In's roof falls in (mole.js)
  if(pr.arm.mine){ plantMine(pr); settle(); return; } // a Frost Mine waits where it lands (snowmobile.js)
  const f=Math.min(1,pr.air*AIR_RATE/T_MAX), gk=pr.arm.grow?growK(pr):1; // gk: how much a Dung Beetle's ball has grown (dung.js)
  const dmgM=(1+f)*(1+0.75*(gk-1)), radM=BLAST_K*(1+0.5*f)*(0.6+0.4*gk);
  const small=pr.arm.dig&&!pr.dig&&pr.direct?0.65:1; // a Drill Charge striking a vehicle before it can drill: a smaller blast
  const crater=pr.crater*radM*small, splash=pr.splash*radM*small;
  // a Splitter's bomblets and a Twin Jet bore a slim shaft this long, not a crater, on the way it was going (a Twin Jet's own way, weave and all: terrain.js)
  const shaft=(pr.arm.shaft||0)*(1+0.5*f), mvx=pr.x-pr.px, mvy=pr.y-pr.py, heading=mvx||mvy?Math.atan2(mvy,mvx):Math.atan2(pr.vy||1,pr.vx||0);
  cam.hitX=pr.x; // the settle camera holds here
  if(pr.arm.anchor){ groundPuff(pr.x,surfAt(pr.x,pr.y),10); if(pr.direct) puff(pr.x,pr.y,'#dfe6f0',6); shake=Math.max(shake,reduceMotion?0:4); } // an anchor thumps in (clanging off a hull): no blast
  else if(pr.arm.tongue){ tongueHit(pr.x,pr.y,!!pr.direct); if(pr.direct) shake=Math.max(shake,reduceMotion?0:3); } // a slap, no blast (hits.js)
  else if(pr.quill) quillThunk(pr); // a quill thuds in: no fire, a puff, and the quill left standing if it found ground (quills.js)
  else if(pr.arm.gust||pr.arm.arc||pr.arm.chain){ carve(pr.x,pr.y,crater); explode(pr.x,pr.y,crater,true); shake=Math.max(shake,reduceMotion?0:crater/4); thunderImpact(pr,splash); } // the Phoenix's: lightning, not fire (thunder.js)
  else if(pr.arm.twin){ carveShaft(pr.x,pr.y,shaft,heading); jetHit(pr.x,pr.y); shake=Math.max(shake,reduceMotion?0:shaft/16); } // a splash of water, no fire (hits.js)
  else if(pr.arm.mud) mudHit(pr.x,pr.y,splash); // a splat of mud, no hole (croc.js)
  else if(pr.arm.gas){ gasBurst(pr.x,pr.y,pr.arm.stink?(pr.arm.ult?16:10):3); if(crater>0){ carve(pr.x,pr.y,crater); shake=Math.max(shake,reduceMotion?0:crater/5); } } // a soft burst (stink.js)
  else { if(shaft) carveShaft(pr.x,pr.y,shaft,heading,true); else if(!pr.skyBolt&&crater>0) carve(pr.x,pr.y,crater*(pr.arm.craterK??1)); if(!signatureHit(pr,crater,splash)) explode(pr.x,pr.y,crater); shake=Math.max(shake, reduceMotion?0:crater/4); } // the animals' own hits, or fire (hits.js); a lightning column's bolt digs nothing (storms.js)
  // a Snap Shot hits hardest at the very end of its reach: SNAP_MIN of its damage at the start, rising with the square of how far along it is
  const u=pr.arm.peak?clamp(pr.dist/pr.reach,0,1):0, snapK=SNAP_MIN+(1-SNAP_MIN)*u*u;
  const mult=(doubleOn?2:1)*dmgM;
  // a Gale Feather's gust reaches farther downwind and less far upwind, the more the wind blows, and pushes what it catches downwind
  const gw=pr.arm.gust?wind:0, reachTo=q=>!gw?splash:Math.sign(q.x-pr.x)===Math.sign(gw)?splash*(1+Math.abs(gw)*GUST_DOWN):splash*(1-Math.abs(gw)*GUST_UP);
  // a scattergun pellet hits hardest close to the gun, down to 30% far off
  const base=pr.arm.pellets&&!pr.missile?pr.dmg*clamp(1.25-Math.hypot(pr.x-pr.x0,pr.y-pr.y0)/PELLET_FADE,0.3,1):pr.arm.peak?pr.dmg*snapK:pr.dmg;
  let hurt=null, most=0; // the vehicle it hurt most, if any: its multiplier labels only show if it hurt something, and over that one
  for(const q of players){
    if(q.hp<=0||(pr.arm.leap||pr.arm.dive)&&q===pr.owner) continue; // the frog's stomp never hurts the frog, nor Deep Dig's cave the bulldozer
    // from the hull, not the origin; a shell that struck the body itself does full damage to it, even high on a tall vehicle
    const d=q===pr.direct?0:Math.max(0,Math.hypot(pr.x-q.x,pr.y-q.y)-12);
    const sp=reachTo(q); let raw=pr.arm.mud?(d<sp?base:0):base*Math.max(0,1-d/sp); // (mud: the same to all it splashes)
    const warded=q.shield||q.ward>wardNow(); // (a shield soaks the mud too)
    if(d<sp&&q!==pr.owner) knockedBy(q,pr.owner); // (in its reach: shoved, or the ground under it blown away, a sinking is its owner's KO)
    if(raw>0.5&&!pr.quill&&q.quills>0) raw+=cashQuills(q); // a blast drives the quills stuck in it home (quills.js)
    if(raw>0.5){ if(raw>most){ hurt=q; most=raw; } damage(q,Math.round(raw*mult*affK(pr.owner,q)),'#ffe08a',pr.x,undefined,pr.owner); if(pr.quill&&(q===pr.direct||d<sp*0.5)) stickQuill(q); if(!reduceMotion){ slowT=Math.max(slowT,0.25); cam.bump=Math.max(cam.bump,0.08); } // a quill sticks in
      if(pr.arm.mud&&!warded) muddy(q); // muddied (croc.js)
      if(pr.arm.sticky&&!warded&&(q===pr.direct||d<sp*0.5)) stickEmber(q,pr.owner); } // an ember stuck in it (salamander.js)
    if(gw) shove(q,q===pr.direct?1:1-d/sp,GUST_SHOVE*(1+Math.abs(gw)/10),Math.sign(gw)); // blown downwind
    else if(pr.arm.blow) blowAway(q,q===pr.direct?1:1-d/sp,pr.arm.blow,q===pr.direct?Math.sign(pr.vx)||pr.owner.facing:Math.sign(q.x-pr.x)||Math.sign(pr.vx)||1); // a Gust Ball's burst blows it away, one it struck on the way the ball was going (yacht.js)
    else if(!pr.arm.anchor&&!pr.arm.tongue&&!pr.quill&&(crater||shaft)>0) shove(q,q===pr.direct?1:1-d/splash,crater||shaft/2,Math.sign(q.x-pr.x)||Math.sign(pr.vx)||1); // knocked back (by half its shaft, for a shot with no blast)
  }
  if(hurt&&1+f>=HIT_STOP_FLIGHT) hitStop(); // a long flight's hit lands hard (viewport.js)
  if(hurt&&(f>0.15||gk>1.15)) tagText(hurt,(gk>1.15?'Rolled ':'')+'x'+dmgM.toFixed(1),'#c8ffb0',1.2); // over the vehicle it hurt most
  if(hurt&&pr.arm.peak) tagText(hurt,u>0.95?'Full snap!':'x'+snapK.toFixed(1),u>0.95?'#ffe08a':'#bfe9ff',1.2);
  if(pr.arm.anchor) hook(pr,splash,1+0.5*f);
  if(pr.arm.tunnel) snare(pr);
  if(pr.arm.stink) addStink(pr); // the cloud stays on the field (stink.js)
  if(pr.arm.lava) addLava(pr.x,pr.y,(pr.lavaW??pr.arm.lava.w)*(1+0.3*f),pr.owner); // the crater fills with lava (dragon.js; lavaW: a small Dragonfire fireball's)
  if(pr.arm.fire) addLava(pr.x,pr.y,pr.arm.fire.w*(1+0.3*f),pr.owner,true); // the ground burns (salamander.js)
  if(pr.arm.berm) heapUp(pr.x,pr.y,pr.arm.berm.w*(1+0.3*f),pr.arm.berm.h*(1+0.3*f)); // a mound of earth (dozer.js)
  if(pr.block) iceWall(pr.x,pr.y); // Glacier Drop's block stays, a wall of ice (snowmobile.js)
  if(pr.arm.chain&&!pr.chain) pr.chainNext=chainOf(pr); // Chain Lightning: its jumps come next (thunder.js)
  if(pr.arm.uproot&&!pr.toss){ pr.heave=heave(pr,splash,1+0.5*f); for(const dx of [-16,0,16]) groundPuff(pr.x+dx,surfAt(pr.x+dx,pr.y),5); } // soil bursting round the roots
  if(mines.length) blastMines(pr,splash); // the other side's Frost Mines it reaches shatter (snowmobile.js)
  settle();
}
// Root Snare bursting up: the vehicle right over it can't drive (or leap) on its next turn
function snare(pr){
  for(const q of players){ if(q===pr.owner||q.hp<=0) continue;
    if(Math.abs(q.x-pr.x)>VEH_BOX[q.type].rx*SNARE_W) continue;
    q.snared=true; tagText(q,'Snared','#c8ffb0',1.4); }
}
// a grapple anchor catches the enemy it struck, or the nearest one its blast reaches, to drag it k times TOW_D along its flight
function hook(pr,reach,k){
  let q=null, qd=reach;
  for(const o of players){ if(o===pr.owner||o.hp<=0) continue;
    const d=o===pr.direct?0:Math.max(0,Math.hypot(pr.x-o.x,pr.y-o.y)-12); if(d<qd){ q=o; qd=d; } }
  if(!q) return;
  if(VEH[q.type].rooted){ tagText(q,'Rooted','#c8ffb0',1.2); return; } // Deep Roots: the anchor only hurts
  const b=VEH_BOX[q.type], ox=clamp(pr.x-q.x,-b.rx,b.rx), oy=clamp(pr.y-q.y,-b.cy-b.ry*0.5,-b.cy*0.7); // held on the hull, clear of the ground
  pr.tow={q,dir:Math.sign(pr.vx)||pr.owner.facing,left:TOW_D*k*(VEH[q.type].slide??1),ox,oy,h:Math.atan2(pr.vy,pr.vx),vy:0,n:0}; q.shove=null; knockedBy(q,pr.owner);
  pr.x=q.x+ox; pr.y=q.y+oy; q.towed=true;
}
// a thunderhead's strike: a jagged bolt from the cloud to the ground under it (drawn by fx.js), then an ordinary blast there
function stormStrike(pr){
  const gx=clamp(pr.x+(gRand()*2-1)*10,0,WORLD_W-1), gy=gSky(gx), y0=pr.y+12, pts=[[pr.x,y0]];
  for(let y=y0;;){ y=Math.min(gy,y+10+Math.random()*12); const u=(y-y0)/Math.max(1,gy-y0); pts.push([pr.x+(gx-pr.x)*u+(y<gy?(Math.random()*2-1)*9:0),y]); if(y>=gy) break; }
  effects.push({kind:'zap',pts,life:0.28,max:0.28}); pr.cloud.flash=1;
  if(!(gAt(gx)<Infinity)) hazardSplash(gx,1.5); // it strikes the hazard
  impact({...pr,x:gx,y:gy});
}
// soil kicked up where something digs into, bores out of, or heaps onto the ground
function groundPuff(x,y,n){
  if(!(y<Infinity)) return; // over open air
  for(let i=0;i<n;i++){ const a=-Math.PI/2+(Math.random()*2-1)*0.9, sp=1.5+Math.random()*3.5;
    particles.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.5+Math.random()*0.5,s:1.5+Math.random()*2.5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:SCENE.biome.chunks[Math.floor(Math.random()*3)]}); }
  effects.push({kind:'smoke',x,y:y-4,r:4+n*0.5,vx:0,vy:-0.4,life:0.7,max:1});
}
// bx: blast x, for the knockback shove (fall damage has none). tx: a running total from an earlier call (a Roller's grind
// ticks) to add amt to, held over the target without the white flash, which rapid ticks would keep lit. Returns the text
// by: the vehicle whose shot did it, if any: what an enemy loses counts as its damage dealt (dealt), and finishing one as a KO (kos).
// amt already carries by's affinity (affK in affinity.js); damage() only shows its word
// q hit, shoved, thrown or dragged by enemy by's shot this turn (knockBy, cleared at every turn change: nextTurn in match.js): should
// it end up in the hazard before the turn is over, that's by's KO (sinkVehicle)
function knockedBy(q,by){ if(by&&by.team!==q.team&&q.hp>0) q.knockBy=by; }
function damage(q,amt,color,bx,tx,by){
  if(q.curl) return; // curled up in a Shell Roll, nothing touches it (dung.js)
  knockedBy(q,by);
  if(shieldBlocks(q)) return; // a crate's shield soaks it, and whatever else lands in the same moment (crates.js)
  if(amt>=HIT_STOP_DMG) hitStop(); // a big hit lands hard (viewport.js)
  if(by&&by.team!==q.team&&q.hp>0){ by.dealt+=Math.min(q.hp,amt); if(q.hp<=amt) by.kos++; }
  q.hp=Math.max(0,q.hp-amt);
  if(bx!==undefined){ q.kick=(Math.sign(q.x-bx)||q.facing*-1)*clamp(amt/35,0.4,1.5); q.kickT=0.4; }
  if(tx&&texts.includes(tx)){ tx.n+=amt; tx.t='-'+tx.n; tx.x=q.x; tx.y=tagTextY(q,tx.slot); if(tx.max) tx.life=Math.max(tx.life,tx.max-0.2); } // past its pop, it stays up
  else { if(!tx) q.hitAt=performance.now()/1000; // white hit flash
    tx=tagText(q,'-'+amt,color||'#ffffff',1.1,0); tx.n=amt; if(by) affTag(q,by); } // (what the attacker's element did, if anything: affinity.js)
  if(q.hp<=0 && !q.dead) killVehicle(q);
  updateHud();
  return tx;
}
function killVehicle(q){
  q.dead=true; q.deathT=0; q.deathSpin=(Math.random()<0.5?-1:1);
  if(kothOn()) q.wait=KOTH_WAIT; // King of the Hill: it sits out its next KOTH_WAIT turns, then comes back at its base (koth.js)
  startKillCam(q); // slow motion in on the wreck (viewport.js)
  effects.push({kind:'flash',x:q.x,y:q.y-8,r:60,life:0.4,max:0.4});
  const V=VEH[q.type];
  for(let i=0;i<14;i++){ const ang=-Math.PI/2+(Math.random()*2-1)*1.2, sp=3+Math.random()*7;
    particles.push({x:q.x,y:q.y-6,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,life:1+Math.random()*1,s:2.5+Math.random()*3.5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.4,c:i%3===0?TONES[PAINT[q.type]].mid:'#3a3a40'}); }
  for(let i=0;i<10;i++) particles.push({x:q.x,y:q.y-6,vx:(Math.random()*2-1)*5,vy:-Math.random()*6,life:0.4+Math.random()*0.4,s:2+Math.random()*3,kind:'spark',c:'#ffd166'});
  shake=Math.max(shake,reduceMotion?0:9);
}
// the Treebuchet's Regrowth, at the start of its turn
function heal(q,amt){
  const n=Math.min(amt,VEH[q.type].hp-q.hp); if(n<=0||q.hp<=0) return;
  q.hp+=n; tagText(q,'+'+n,'#9dffb0',1.1,0); updateHud();
}
// After a hit: a vehicle whose ground dropped a little settles straight down onto it; one with a long way to go (or nothing
// under it at all) falls (stepFalls)
function settle(){
  for(const q of players){
    if(q.air||q.fall||q.sunk||q.towed) continue; // mid-leap, mid-throw or mid-drag: it comes down on its own
    const ny=restY(q); const drop=ny-q.y;
    if(drop>FALL_SNAP) startFall(q);
    else if(drop>0) q.y=ny;
  }
}
// Falling: under gravity (a balloon sinks slowly), then it lands unhurt (falls do no damage), or reaches the hazard under
// floating ground and is lost. It runs every frame, so a vehicle left over nothing drops at once
const FALL_SNAP=30, FALL_STEP=10; // drops longer than these fall instead of settling: after a hit, and while driving
function startFall(q){ if(!q.fall&&!q.sunk&&!q.air) q.fall={vy:0}; }
function stepFalls(dt){
  const k=Math.min(3,dt*60);
  for(const q of players){
    if(q.sunk){ q.sinkT+=dt; if(q.sinkT<4) q.y+=0.3*k; continue; }
    if(q.air||q.towed) continue;
    if(q.hp>0&&hazardOn()&&q.y+8>=hazardY()){ sinkVehicle(q); continue; } // however it got down there (a crater at the shore, driving, a shove), wheels under the hazard's surface are in it
    const gy=restY(q);
    if(!q.fall){ if(gy-q.y>FALL_SNAP) startFall(q); else continue; }
    const f=q.fall, hv=VEH[q.type].hover; f.vy=Math.min(f.vy+G*k*(hv?0.35:1),hv?3:16);
    if(q.y+f.vy*k>=gy){ q.y=gy; q.fall=null; groundPuff(q.x,gy+8,8); shake=Math.max(shake,reduceMotion?0:4); continue; }
    q.y+=f.vy*k;
    if(hazardOn()&&q.y+8>=hazardY()) sinkVehicle(q);
  }
}
// Blast knockback: a shove away from the blast, f of the way from 10 to 30 world units (f: 1 for a direct hit, falling off to 0 at
// the edge of the splash), scaled by the blast's size and never past 45. It slides the vehicle along the ground at SHOVE_V a
// frame, stopped by the world's edge or ground too steep to be pushed up, and carries it on over any edge it reaches (it falls,
// drifting on as it goes). Deep Roots holds the Treebuchet where it stands
const SHOVE_V=2.4;
function shove(q,f,R,dir){
  if(f<=0.05||q.sunk||q.air||VEH[q.type].rooted) return;
  q.shove={left:Math.min(45,(10+20*f)*clamp(R/34,0.5,1.6))*(VEH[q.type].slide??1),dir}; // (skis slide further, a bulldozer less: VEH slide)
}
// one step of the fixed clock in a match linked over wifi (update in match.js), a 60th of a second: shoves, falls, the soil in the
// air, running lava, mines going off, crates coming down and King of the Hill's zone closing in
function simStep(){ const s=1/60; simT+=s; simN++; stepShoves(s); stepFalls(s); stepDebris(); tickLava(s); tickMines(s); tickCrates(s); tickKoth(s); }
function stepShoves(dt){
  const k=Math.min(3,dt*60);
  for(const q of players){ const s=q.shove; if(!s) continue;
    if(q.air||q.towed||q.sunk){ q.shove=null; continue; }
    const step=Math.min((s.glide?glideV(s):SHOVE_V)*k,s.left), nx=clamp(q.x+s.dir*step,20,WORLD_W-20); s.left-=step; // (a ski glide eases out: snowmobile.js)
    if(nx===q.x||restY(q,nx)<q.y-step*1.5-2){ q.shove=null; continue; } // against the world's edge, or a slope too steep (or, falling, a wall: it drops on down beside it, not onto its top)
    q.odo=(q.odo||0)+nx-q.x; q.x=nx;
    if(!q.fall){ const gy=restY(q); if(gy-q.y<=FALL_STEP) q.y=gy; else startFall(q); }
    if(s.glide&&lavas.length) lavaDrive(q); // gliding into lava (or fire) burns, as driving in does
    if(s.left<=0) q.shove=null; }
}
// into the hazard: a splash, and it's lost whatever its health
function sinkVehicle(q){
  if(q.sunk) return;
  q.sunk=true; q.sinkT=0; q.fall=null; q.air=false; q.towed=false; q.shove=null;
  hazardSplash(q.x,3); shake=Math.max(shake,reduceMotion?0:6);
  texts.push({x:q.x,y:hazardY()-46,t:'Lost to '+hazardKind().name,life:1.8,c:'#ffffff'});
  if(q.hp>0){ const by=q.knockBy; if(by&&by.team!==q.team) by.kos++; // knocked in by an enemy's shot this turn: its KO (knockedBy)
    q.hp=0; killVehicle(q); updateHud(); }
}
