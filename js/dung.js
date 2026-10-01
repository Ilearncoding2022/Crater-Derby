// The Dung Beetle's balls. A Dung Ball or a Kick Ball grows as it rolls (growK): it carves a shallow groove under it and takes up the soil,
// so the farther it rolls the bigger and heavier it gets and the harder it bursts (impact in combat.js). The Boulder flattens a track as it
// trundles on, and shoves what it rolls into ahead of it while it grinds it (off a ledge, it falls). Rolling itself is rollStep in combat.js
'use strict';

// a ball grows by one size for every GROW_D units it rolls, to GROW_MAX times its size at most; it carves a groove every GROOVE_STEP units
const GROW_D=220, GROW_MAX=2.5, GROOVE_STEP=10;
function growK(pr){ return 1+Math.min(GROW_MAX-1,(pr.rolled||0)/GROW_D); }

// the groove under a rolling ball (a Boulder's is shallower but wider: it's bigger) and soil spat out behind it. Each stretch of
// GROOVE_STEP is cut once, however often the ball rocks back over it in a dip, so it never drills itself a pit. Not in rollStep, so
// the computer's simulation leaves the ground as it is
function dungGroove(pr){
  const cut=pr.cut||(pr.cut=new Set()), k=Math.round(pr.x/GROOVE_STEP);
  if(!cut.has(k)){ cut.add(k); carve(k*GROOVE_STEP,pr.y+pr.r*1.05,pr.r*(pr.arm.boulder?0.32:0.42)); }
  if(pr.age%3===0){ const s=Math.sign(pr.rv)||1;
    particles.push({x:pr.x-s*pr.r*0.6,y:pr.y+pr.r-2,vx:-s*(0.5+Math.random()*1.2),vy:-1-Math.random()*1.6,life:0.4+Math.random()*0.3,s:1.2+Math.random()*1.2,kind:'dirt',
      rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:SCENE.biome.chunks[Math.floor(Math.random()*3)]}); }
}
// the Boulder against the vehicles in its way: what's ahead of it is shoved on at its pace (stepShoves in combat.js carries it over any
// edge), slowing it a little; Deep Roots holds the Oak, and the Boulder stalls against it. Its own Beetle it rolls past
function boulderPush(pr){
  const dir=Math.sign(pr.rv)||pr.dir;
  for(const q of players){ if(q.hp<=0||q===pr.owner||q.sunk||q.air||q.towed||!vehHitR(q,pr.x,pr.y,pr.r)) continue;
    if(Math.sign(q.x-pr.x)!==dir) continue; // only what's ahead of it
    if(VEH[q.type].rooted){ pr.rv*=0.6; if(!pr.saidRooted){ pr.saidRooted=true; texts.push({x:q.x,y:q.y-VEH_BOX[q.type].top-22,t:'Rooted',life:1.2,c:'#c8ffb0'}); } continue; }
    if(!q.shove||q.shove.left<3) q.shove={left:Math.abs(pr.rv)*4+4,dir};
    pr.rv*=0.985; }
}
