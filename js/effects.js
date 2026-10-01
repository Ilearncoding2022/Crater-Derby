// Particles, smoke, explosions, wheel dust and the per-frame tick for effects (landing debris also heaps real ground)
'use strict';

function vehicleSmoke(q,dt){
  if(q.sunk) return; // under the hazard
  const frac=q.hp/VEH[q.type].hp;
  let rate=0;
  if(q.dead) rate=q.deathT<4?10:2.5; else if(frac<0.3) rate=3; else if(frac<0.6) rate=0.8;
  if(rate<=0) return;
  q.smokeAcc=(q.smokeAcc||0)+dt*rate;
  while(q.smokeAcc>=1){ q.smokeAcc-=1;
    effects.push({kind:'smoke',dark:q.dead,faint:!q.dead,x:q.x+(Math.random()*2-1)*6,y:q.y-14,r:q.dead?7+Math.random()*7:4+Math.random()*4,vx:(Math.random()*2-1)*0.25,vy:-(q.dead?0.9:0.6)-Math.random()*0.5,life:q.dead?2.4+Math.random():1.2+Math.random()*0.8,max:q.dead?3.2:2}); }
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
// gold: the Thunderbird's lightning (thunder.js brings its own flash and rings): no fireball, gold sparks and a little pale smoke
function explode(x,y,R,gold){
  const k=R/30, n0=particles.length;
  if(!gold) effects.push({kind:'flash',x,y,r:R*1.6,life:0.35,max:0.35,lit:true});
  blastLight(x,y,R); // light on the ground and vehicles, embers in the fresh crater (fx.js)
  if(!gold) effects.push({kind:'ring',x,y,r:R*2.6,life:0.55,max:0.55});
  for(let i=0;i<Math.round(14*k)+6;i++){
    const ang=-Math.PI/2+(Math.random()*2-1)*1.1, sp=4+Math.random()*7*k;
    particles.push({x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,life:0.7+Math.random()*0.8,s:3+Math.random()*5*k,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,
      c:SCENE.biome.chunks[Math.floor(Math.random()*3)]});
  }
  spreadDebris(particles.slice(n0),R); // chunks tagged dep land as loose soil
  for(let i=0;i<Math.round(6*k)+3;i++){
    const ang=-Math.PI/2+(Math.random()*2-1)*0.9, sp=2+Math.random()*4;
    particles.push({x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,life:0.3+Math.random()*0.4,s:2+Math.random()*3,kind:'spark',c:gold?'#ffe066':'#ffd166'});
  }
  for(let i=0;i<Math.round(5*k)+3;i++){
    effects.push({kind:'smoke',fire:!gold,faint:gold&&i%2===1,x:x+(Math.random()*2-1)*R*0.5,y:y-Math.random()*R*0.3,r:R*0.35+Math.random()*R*0.3,vx:(Math.random()*2-1)*0.4,vy:-0.5-Math.random()*0.8,life:1.4+Math.random()*1.2,max:2.2});
  }
  // scrub grass tufts that lost their ground
  tufts=tufts.filter(tf=>Math.abs(tf.x-x)>R*1.05);
  scrubProps(x,R); // and ground props (props.js)
}

// confetti (match.js ending): tumbles and flutters down under strong air drag, drifts with the wind, then lies where it lands and fades
function flutter(q,dt,k){
  if(q.landed){ q.life-=dt; return; }
  q.vx=(q.vx+wind*0.003*k)*Math.pow(0.95,k); q.vy=(q.vy+0.1*k)*Math.pow(0.92-0.03*Math.abs(Math.cos(q.fp)),k); // falls slower while it lies flat
  q.fp+=q.fsp*k; q.ph+=q.fsp*0.6*k; q.rot+=q.spin*k; q.x+=(q.vx+Math.sin(q.ph)*q.fsp*4)*k; q.y+=q.vy*k;
  if(q.x<0||q.x>=WORLD_W||q.y>worldH+10||hazardOn()&&q.y>hazardY()) q.life=0;
  else if(q.vy>0&&solidAt(q.x,q.y+1)){ q.y=surfAt(q.x,q.y+1)-1; q.landed=1; q.life=1+Math.random()*0.8; }
}
// advances everything that is only for looks; runs every frame regardless of phase
function tickEffects(dt){
  const t0=performance.now()/1000;
  const k=dt*60;
  for(const q of particles){ if(q.kind==='confetti'||q.kind==='plume'){ flutter(q,dt,k); continue; } // (plume: the Thunderbird's loose feathers) q.vy+=(q.kind==='dirt'?0.32:0.25)*k; q.vx+=wind*0.002*k; q.x+=q.vx*k; q.y+=q.vy*k; q.life-=q.dep?0:dt; if(q.rot!==undefined) q.rot+=q.spin*k;
    if(q.dep && (q.x<0||q.x>=WORLD_W)) q.dep=0; // soil-carrying chunks stay whole until they land (or leave the world)
    if(q.vy>0&&hazardOn()&&q.y>hazardY()+2){ q.dep=0; q.life=0; continue; } // swallowed by the hazard
    if(q.kind==='dirt' && q.vy>0 && q.x>=0 && q.x<WORLD_W && solidAt(q.x,q.y)){ const gy=surfAt(q.x,q.y); if(q.dep){ deposit(q.x,gy,q.dep,q.s); q.dep=0; q.life=Math.min(q.life,0.6); } q.y=surfAt(q.x,gy); q.vy*=-0.25; q.vx*=0.6; q.life-=0.25; } }
  particles=particles.filter(q=>q.life>0);
  for(const e of effects){ e.life-=dt; if(e.kind==='smoke'){ e.x+=(e.vx+wind*0.03)*k; e.y+=e.vy*k; e.vy*=0.985; e.r+=6*dt; } }
  effects=effects.filter(e=>e.life>0);
  for(const m of motes){ m.x+=(wind*0.12+m.vx)*k; m.y+=(Math.sin(t0*m.f+m.ph)*0.15+SCENE.biome.mote.fall)*k; if(m.x>MOTE_W-10) m.x-=MOTE_W; if(m.x<-10) m.x+=MOTE_W; if(m.y>worldH) m.y=-5; }
  for(const t of texts){ t.y-=18*dt; t.life-=dt; } texts=texts.filter(t=>t.life>0);
  const [c0,c1]=layerSpan(CLOUD_D); // clouds wrap round the span their layer can show
  for(const cl of clouds){ cl.x+=wind*cl.sp*0.03*k; if(cl.x>c1+120) cl.x=c0-120; if(cl.x<c0-120) cl.x=c1+120; }
  for(const q of players){ if(q.recoil) q.recoil*=Math.pow(0.85,k); if(q.muzT>0) q.muzT-=dt; if(q.kickT>0) q.kickT-=dt; }
  shake*=Math.pow(0.05,dt);
  for(const q of players){ vehicleSmoke(q,dt); wheelDust(q,dt); if(q.dead) q.deathT+=dt; }
  tickWeather(dt);
}
