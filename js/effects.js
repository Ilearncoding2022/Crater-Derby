// Particles, smoke, explosions, wheel dust and the per-frame tick for effects (landing debris also heaps real ground)
'use strict';

// A wreck that has burned WRECK_SMOKE_T seconds thins to a slower column of bigger puffs (about half as many in the air: a team battle
// piles wrecks up and each one smokes until the end). WRECK_PUFFS scales how many puffs a wreck gives off, WRECK_SMOKE_Y is how far above
// the wreck's base they start (shared with the results picture, menu.js)
const WRECK_SMOKE_T=8, WRECK_SMOKE_K=1.4, WRECK_PUFFS=0.65, WRECK_SMOKE_Y=20;
function vehicleSmoke(q,dt){
  if(q.sunk) return; // under the hazard
  const frac=q.hp/VEH[q.type].hp, old=q.dead&&q.deathT>=WRECK_SMOKE_T;
  let rate=0;
  if(q.dead) rate=(q.deathT<4?10:old?2.5/(WRECK_SMOKE_K*1.4):2.5)*WRECK_PUFFS; else if(frac<0.3) rate=3; else if(frac<0.6) rate=0.8;
  if(rate<=0) return;
  q.smokeAcc=(q.smokeAcc||0)+dt*rate;
  while(q.smokeAcc>=1){ q.smokeAcc-=1; const k=old?WRECK_SMOKE_K:1;
    effects.push({kind:'smoke',dark:q.dead,faint:!q.dead,x:q.x+(Math.random()*2-1)*6,y:q.y-(q.dead?WRECK_SMOKE_Y:14),r:(q.dead?7+Math.random()*7:4+Math.random()*4)*k,vx:(Math.random()*2-1)*0.25,vy:-(q.dead?0.9:0.6)-Math.random()*0.5,life:q.dead?2.4+Math.random():1.2+Math.random()*0.8,max:q.dead?3.2:2}); }
}
// driving (q.odo moved since last frame): suspension and antenna state (vehicles.js), and dust kicked up behind the rear wheel in the ground's own colours
function wheelDust(q,dt){
  const o=q.odo||0, d=o-(q.odo0===undefined?o:q.odo0); q.odo0=o; driveTick(q,d,dt);
  if(!d) return;
  q.dustAcc=(q.dustAcc||0)+Math.abs(d)*0.13;
  while(q.dustAcc>=1){ q.dustAcc-=1; const s=Math.sign(d), x=q.x-s*VEH[q.type].w*0.42*VEH_S+(Math.random()*2-1)*2, y=surfAt(x,q.y+8)-0.5; if(!(y<Infinity)) continue;
    particles.push({x,y,vx:-s*(0.4+Math.random()*0.9),vy:-0.6-Math.random()*1.1,life:0.5+Math.random()*0.3,s:1.2+Math.random()*0.9,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,
      c:SCENE.biome.chunks[Math.floor(Math.random()*3)]});
    if(Math.random()<0.5) effects.push({kind:'smoke',faint:true,x:x-s*2,y:y-2,r:2+Math.random()*1.5,vx:-s*0.25,vy:-0.25-Math.random()*0.2,life:0.6+Math.random()*0.3,max:0.9}); }
}
function puff(x,y,c,n){
  for(let i=0;i<n;i++) particles.push({x,y,vx:(Math.random()*2-1)*5,vy:-Math.random()*7-1,life:0.5+Math.random()*0.6,c,s:2+Math.random()*4,kind:'spark'});
}
// a grass blade torn loose: it tumbles and flutters down like confetti (flutter) and lies a moment where it lands
function blade(x,y,vx,vy,c){
  particles.push({kind:'blade',x,y,vx,vy,life:1.4+Math.random()*0.6,s:4+Math.random()*2.5,c,rot:Math.random()*6,spin:reduceMotion?0:(Math.random()*2-1)*0.25,
    fp:Math.random()*6,fsp:reduceMotion?0:0.12+Math.random()*0.16,ph:Math.random()*6});
}
// The pieces every blast is made of; explode (fire) and the animals' own hits (hits.js) each put together their own set.
// Blasts landing together (a cluster's bomblets, a salvo, a lightning bolt on top of its shell) would stack a flash, a ring and a
// light each on the same spot. One already made this frame (not delayed, close enough) takes the new one in: it grows to the larger.
// Only looks merge: damage, craters and debris are each blast's own
const MERGE_K=0.5, MERGE_LOOK=40; // how near (a share of the larger reach); how many of the newest effects to look through
function mergeLook(kind,x,y,r,c,life){ // c, life: its colour and length, which must match (a tinted flash stays its own)
  for(let i=effects.length-1,n=0;i>=0&&n<MERGE_LOOK;i--,n++){ const e=effects[i];
    if(e.kind!==kind||e.delay>0||e.life!==e.max||(e.c??e.col)!==c||life!==undefined&&e.max!==life) continue;
    if(Math.hypot(e.x-x,e.y-y)<Math.max(e.r,r)*MERGE_K){ e.r=Math.max(e.r,r); return true; } }
  return false;
}
// Cosmetic bits (sparks, grass blades) are halved while the field is already full of them; soil chunks never are (they heap ground)
const PARTICLE_BUSY=400, busyK=()=>particles.length>PARTICLE_BUSY?0.5:1;
// A pop: the blast's first instant, an ink-edged star burst with rays, r across; o: {n points, pal [rays, body, core], sharp: the
// inner points' reach (0.48), sy: squashed flat, delay: seconds before it goes}
function blastPop(x,y,r,o={}){ effects.push({kind:'pop',x,y,r,rot:Math.random()*6,n:o.n||9,pal:o.pal,sharp:o.sharp,sy:o.sy,life:0.1,max:0.1,delay:o.delay}); }
// a shock ring racing out flat over the blast, r at its widest; col: its colour ('r,g,b'), cream by default
function blastRing(x,y,r,col,delay){ if(!(delay>0)&&mergeLook('ring',x,y,r,col)) return; effects.push({kind:'ring',x,y,r,col,life:0.5,max:0.5,delay}); }
// a flash of light over the blast, r across; c: its colour ('r,g,b'), the warm fire flash by default
function blastFlash(x,y,r,c,life=0.35,delay){ if(!(delay>0)&&mergeLook('flash',x,y,r,c,life)) return; effects.push({kind:'flash',x,y,r,c,life,max:life,lit:true,delay}); }
// a dust wave racing out along the ground both ways, if the blast is on the ground; col: its puffs' [lit, base] colours (the ground's
// dust by default). Carve has already dug the crater, so its floor is about R under the blast
function blastWave(x,y,R,col){ const gy=surfAt(x,y-4); if(gy<Infinity&&gy-y<R*1.3) effects.push({kind:'gwave',x,y,R,col,life:0.6,max:0.6}); }
// n cartoon puffs (drawn as the smoke is) over the blast, about o.r across, rising slowly (o.up), drifting o.dx one way and up to
// o.vx either way; o.col: their [lit, base] colours, or a smoke look (o.steam, o.dark, o.fire); o.stagger: seconds between them
function blastPuffs(x,y,R,n,o={}){
  for(let i=0;i<n;i++) effects.push({kind:'smoke',col:o.col,steam:o.steam,dark:o.dark,fire:o.fire,x:x+(Math.random()*2-1)*R*0.5,y:y-Math.random()*R*0.3,r:(o.r||R*0.3)*(0.8+Math.random()*0.6),
    vx:(o.dx||0)+(Math.random()*2-1)*(o.vx||0.4),vy:-(o.up??0.5)-Math.random()*0.6,life:(o.life||1.2)*(0.8+Math.random()*0.5),max:(o.life||1.2)*1.3,delay:o.stagger?i*o.stagger:undefined});
}
// What the ground throws: soil clods (o.n times as many as a blast of this size throws; o.sp: how hard), sharing the crater's soil
// (spreadDebris), and where the top layer is plant cover (vegCap) grass blades, not chunks of it, unless the blast is deep in the
// ground (a tunnel). It also scrubs the grass tufts and props it blew away. o.clods: their colours, the ground's own by default
function blastDebris(x,y,R,o={}){
  const k=R/30, n0=particles.length, B=SCENE.biome, clods=o.clods||(B.vegCap?[B.soil.base,B.soil.mid,B.soil.deep]:B.chunks), sp=o.sp||1;
  for(let i=0;i<Math.round((Math.round(14*k)+6)*(o.n??1));i++){
    const ang=-Math.PI/2+(gRand()*2-1)*1.1, v=(4+gRand()*7*k)*sp, s=3+gRand()*5*k; // (some carry soil, so where they go is the match's: core.js)
    particles.push({x,y,vx:Math.cos(ang)*v,vy:Math.sin(ang)*v,life:0.7+Math.random()*0.8,s,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,
      c:clods[Math.floor(Math.random()*clods.length)]});
  }
  spreadDebris(particles.slice(n0),R); // chunks tagged dep land as loose soil
  const gy=surfAt(x,y-4), top=surfAt(x,y-R*1.5); // top: the surface over it, far above when the blast is deep in the ground
  if(gy<Infinity&&gy-y<R*1.3&&Math.abs(top-y)<R*1.2) for(let i=0,n=Math.round((5*k+3)*B.tuftH*(o.blades??1)*busyK());i<n;i++){
    const ang=-Math.PI/2+(Math.random()*2-1)*1.2, v=(4+Math.random()*6*Math.sqrt(k))*sp;
    blade(x+(Math.random()*2-1)*R*0.5,y,Math.cos(ang)*v,Math.sin(ang)*v,B.tuft[i%2]); }
  tufts=tufts.filter(tf=>Math.abs(tf.x-x)>R*1.05); // grass tufts that lost their ground
  scrubProps(x,R); // and ground props (props.js)
}
// gold: the Phoenix's lightning (thunder.js brings its own flash and rings): no fireball, gold sparks and a little pale smoke.
// Fire opens with a pop (bigger for its size on a small blast) and sends a dust wave along the ground both ways. o tunes it for the
// guns' own hits (hits.js): flash and popK scale the flash and the pop, pop: the pop's options, sparks and smoke: how many of each
function explode(x,y,R,gold,o={}){
  const k=R/30;
  if(!gold){ blastFlash(x,y,R*1.6*(o.flash??1)); blastPop(x,y,clamp(R*0.7,11,26)*(o.popK??1),Object.assign({n:R<22?7:9},o.pop)); }
  blastLight(x,y,R); // light on the ground and vehicles, embers in the fresh crater (fx.js)
  if(!gold){ blastRing(x,y,R*2.6); blastWave(x,y,R); }
  blastDebris(x,y,R);
  for(let i=0,n=Math.round((6*k+3)*(o.sparks??1)*busyK());i<n;i++){
    const ang=-Math.PI/2+(Math.random()*2-1)*0.9, sp=2+Math.random()*4;
    particles.push({x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,life:0.3+Math.random()*0.4,s:2+Math.random()*3,kind:'spark',c:gold?'#ffe066':'#ffd166'});
  }
  for(let i=0;i<Math.round((5*k+3)*(o.smoke??1));i++){
    effects.push({kind:'smoke',fire:!gold,faint:gold&&i%2===1,x:x+(Math.random()*2-1)*R*0.5,y:y-Math.random()*R*0.3,r:R*0.35+Math.random()*R*0.3,vx:(Math.random()*2-1)*0.4,vy:-0.5-Math.random()*0.8,life:1.4+Math.random()*1.2,max:2.2});
  }
}

// confetti (match.js ending): tumbles and flutters down under strong air drag, drifts with the wind, then lies where it lands and fades
function flutter(q,dt,k){
  if(q.landed){ q.life-=dt; return; }
  q.vx=(q.vx+wind*0.003*k)*Math.pow(0.95,k); q.vy=(q.vy+0.1*k)*Math.pow(0.92-0.03*Math.abs(Math.cos(q.fp)),k); // falls slower while it lies flat
  q.fp+=q.fsp*k; q.ph+=q.fsp*0.6*k; q.rot+=q.spin*k; q.x+=(q.vx+Math.sin(q.ph)*q.fsp*4)*k; q.y+=q.vy*k;
  if(q.x<0||q.x>=WORLD_W||q.y>worldH+10||hazardOn()&&q.y>hazardY()) q.life=0;
  else if(q.vy>0&&solidAt(q.x,q.y+1)){ q.y=surfAt(q.x,q.y+1)-1; q.landed=1; q.life=1+Math.random()*0.8; }
}
// a bit falling under gravity and the wind, k frames' worth: one carrying soil heaps it where it lands (deposit), any other bounces and
// fades, or sticks (hard: splinters, shards; stick: goo, hits.js)
function fallBit(q,k,dt){
  q.vy+=(q.kind==='dirt'?0.32:0.25)*k; q.vx+=wind*0.002*k; q.x+=q.vx*k; q.y+=q.vy*k; q.life-=q.dep?0:dt; if(q.rot!==undefined) q.rot+=q.spin*k;
  if(q.dep && (q.x<0||q.x>=WORLD_W)) q.dep=0; // soil-carrying chunks stay whole until they land (or leave the world)
  if(q.vy>0&&hazardOn()&&q.y>hazardY()+2){ q.dep=0; q.life=0; return; } // swallowed by the hazard
  if((q.kind==='dirt'||q.hard) && q.vy>0 && q.x>=0 && q.x<WORLD_W && solidAt(q.x,q.y)){ const gy=surfAt(q.x,q.y); if(q.dep){ deposit(q.x,gy,q.dep,q.s); q.dep=0; q.life=Math.min(q.life,0.6); } q.y=surfAt(q.x,gy);
    if(q.stick){ q.stuck=true; q.life=Math.max(q.life,1.2+Math.random()*0.8); return; }
    q.vy*=-0.25; q.vx*=0.6; q.life-=0.25; }
}
// linked over wifi: one fixed step of the chunks carrying soil (simStep in combat.js; tickEffects leaves them be)
function stepDebris(){ for(const q of particles) if(q.dep) fallBit(q,1,1/60); }
// linked over wifi, the host at a turn's end (sync.js): soil still in the air lands at once, so the next turn starts from the ground
// as it will be. Left falling, it would land during the next turn's aiming, which takes a different number of steps on each device,
// and so before the next shot's crater on one and after it on the other
function landDebris(){ for(let i=0;i<1200&&particles.some(q=>q.dep);i++) stepDebris(); for(const q of particles) q.dep=0; }
// advances everything that is only for looks; runs every frame regardless of phase
function tickEffects(dt){
  const t0=performance.now()/1000;
  const k=dt*60;
  for(const q of particles){ if(q.stuck){ q.life-=dt; continue; } // goo lying where it splatted (hits.js)
    if(q.dep&&lockOn) continue; // (linked over wifi, chunks carrying soil step on the match's fixed clock: stepDebris)
    if(q.kind==='confetti'||q.kind==='plume'||q.kind==='blade'||q.fl){ flutter(q,dt,k); continue; }
    if(q.kind==='flame'){ q.vx*=Math.pow(0.93,k); q.vy=q.vy*Math.pow(0.93,k)-0.06*k; q.x+=q.vx*k; q.y+=q.vy*k; q.s*=Math.pow(1.025,k); q.life-=dt; // a lick of the Dragon's breath (dragon.js)
      if(q.x>=0&&q.x<WORLD_W&&solidAt(q.x,q.y)) q.life=Math.min(q.life,0.05); continue; }
    if(q.rise){ q.vy=Math.max(-1.4,q.vy-0.05*k); q.vx*=Math.pow(0.92,k); q.x+=(q.vx+Math.sin(t0*7+q.ph)*0.3)*k; q.y+=q.vy*k; q.life-=dt; continue; } // a bubble wobbling up (hits.js)
    fallBit(q,k,dt); } // (plume: the Phoenix's loose feathers; blade: grass from a blast; fl: leaves and fur, hits.js)
  particles=particles.filter(q=>q.life>0);
  for(const e of effects){ if(e.delay>0){ e.delay-=dt; continue; } e.life-=dt; if(e.kind==='smoke'){ e.x+=(e.vx+wind*0.03)*k; e.y+=e.vy*k; e.vy*=0.985; e.r+=6*dt; } }
  effects=effects.filter(e=>e.life>0);
  for(const m of motes){ m.x+=(wind*0.12+m.vx)*k; m.y+=(Math.sin(t0*m.f+m.ph)*0.15+SCENE.biome.mote.fall)*k; if(m.x>MOTE_W-10) m.x-=MOTE_W; if(m.x<-10) m.x+=MOTE_W; if(m.y>worldH) m.y=-5; }
  for(const t of texts){ t.y-=18*dt; t.life-=dt; } texts=texts.filter(t=>t.life>0);
  const [c0,c1]=layerSpan(CLOUD_D); // clouds wrap round the span their layer can show
  for(const cl of clouds){ cl.x+=wind*cl.sp*0.03*k; if(cl.x>c1+120) cl.x=c0-120; if(cl.x<c0-120) cl.x=c1+120; }
  for(const q of players){ if(q.recoil) q.recoil*=Math.pow(0.85,k); if(q.muzT>0) q.muzT-=dt; if(q.kickT>0) q.kickT-=dt;
    if(q.throwS!==undefined) q.throwS=q.throwS<0?0:q.throwS+dt; } // seconds since a trebuchet arm let go: -1 on that frame, so it is drawn right at the release
  shake*=Math.pow(0.05,dt);
  for(const q of players){ vehicleSmoke(q,dt); wheelDust(q,dt); if(q.dead) q.deathT+=dt; }
  tickWeather(dt);
}
