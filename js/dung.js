// The Dung Beetle's balls. A Dung Ball grows as it rolls (growK): it carves a shallow groove under it and takes up the soil, so the
// farther it rolls the bigger and heavier it gets and the harder it bursts (impact in combat.js). The Boulder flattens a track as it
// trundles on, and shoves what it rolls into ahead of it while it grinds it (off a ledge, it falls). Rolling itself is rollStep in combat.js.
// The Shell Roll is the beetle itself, curled up into a ball (curlStep): out along the ground as far as the charge sets, then home again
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
// edge), slowing it a little; Deep Roots holds the Treebuchet, and the Boulder stalls against it. Its own Beetle it rolls past
function boulderPush(pr){
  const dir=Math.sign(pr.rv)||pr.dir;
  for(const q of players){ if(q.hp<=0||q===pr.owner||q.sunk||q.air||q.towed||!vehHitR(q,pr.x,pr.y,pr.r)) continue;
    if(Math.sign(q.x-pr.x)!==dir) continue; // only what's ahead of it
    if(VEH[q.type].rooted){ pr.rv*=0.6; if(!pr.saidRooted){ pr.saidRooted=true; tagText(q,'Rooted','#c8ffb0',1.2); } continue; }
    if(!q.shove||q.shove.left<3) q.shove={left:(Math.abs(pr.rv)*4+4)*(VEH[q.type].slide??1),dir}; knockedBy(q,pr.owner); // (into the hazard: its KO, combat.js)
    pr.rv*=0.985; }
}

/* ---------- Shell Roll ---------- */
// It rides the Death Roll's machinery (a lunge: no aim, the charge sets how far, its owner carried along: croc.js) with rules of its own.
// Out the way it faces, it climbs anything, straight up a wall too (each step up counts against its distance), but turns back at the
// edge of a drop, at the hazard's edge, at rock over it (a cave's roof or end wall, the underside of a floating island) or where the
// gap under rock ahead is too low for the ball, and at the world's end. Then it rolls home along the way it came, every step of it,
// to stop where it started. Each enemy it touches, out or back, takes its hit once; it shoves nothing, passes its own side by, takes
// any crate it touches (crates.js), and while it rolls nothing hurts it (damage in combat.js: q.curl) nor sets off a mine under it
// CURL_V: its speed a frame; CURL_CY: the ball's middle over the beetle's rest y; CURL_R: its radius
const CURL_V=7, CURL_CY=9, CURL_R=19;
// one step: 'fly' while it rolls, 'out' once home. Free of effects, so the reach shown while charging (render.js) and the computer use it
function curlStep(pr){
  const L=pr.lunge; pr.px=pr.x; pr.py=pr.y;
  if(L.back){ const pt=L.path.pop(); if(!pt) return 'out'; pr.x=pt[0]; pr.y=pt[1]; pr.vx=pr.x-pr.px; pr.vy=pr.y-pr.py; return 'fly'; }
  const o={type:pr.owner.type,y:pr.y+CURL_CY}, step=Math.min(CURL_V,L.left), nx=clamp(pr.x+L.dir*step,20,WORLD_W-20), ny=restY(o,nx);
  if(L.left<=0||nx===pr.x||!(ny<Infinity)||ny-o.y>FALL_STEP||hazardOn()&&ny+8>=hazardY()-4||ny+8<=ceilAt(pr.x,o.y+8)||ny+8-ceilAt(nx,ny+8)<CURL_R*1.6){
    L.back=true; return curlStep(pr); } // (turning, it is already on its way home)
  L.path.push([pr.x,pr.y]);
  if(ny<o.y-step){ pr.y-=step; L.left-=step; } // a wall: straight up it
  else { L.left-=Math.hypot(step,ny-o.y); pr.x=nx; pr.y=ny-CURL_CY; }
  pr.vx=pr.x-pr.px; pr.vy=pr.y-pr.py;
  return 'fly';
}
// does the ball at pr touch q
function curlTouch(pr,q){ const b=VEH_BOX[q.type]; return Math.abs(q.x-pr.x)<=b.rx+CURL_R*0.6&&Math.abs(q.y-b.cy-pr.y)<=b.ry+CURL_R; }
// what the roll does as it goes: the beetle rides along, turning over and over (curlA: vehicles.js draws it curled up), and each
// enemy it reaches takes its hit once
function curlHits(pr){
  const L=pr.lunge, o=pr.owner, d=Math.hypot(pr.x-pr.px,pr.y-pr.py);
  o.odo=(o.odo||0)+(pr.x-o.x); o.x=pr.x; o.y=pr.y+CURL_CY; o.curlA=(o.curlA||0)+(L.back?-1:1)*L.dir*d/CURL_R;
  if(pr.age%3===0&&d>0) groundPuff(o.x-(L.back?-1:1)*L.dir*CURL_R*0.5,surfAt(o.x,o.y+4),2);
  for(const q of players){ if(q.team===o.team||q.hp<=0||q.sunk||L.hit.has(q)||!curlTouch(pr,q)) continue;
    L.hit.add(q);
    damage(q,Math.round(pr.dmg*(doubleOn?2:1)*affK(o,q)),'#ffe08a',pr.x,undefined,o);
    shellHit((q.x+pr.x)/2,q.y-VEH_BOX[q.type].cy*0.6); shake=Math.max(shake,reduceMotion?0:5); cam.hitX=q.x; }
}
// home: it uncurls where it started
function curlEnd(pr){
  const o=pr.owner; o.towed=false; o.curl=false; o.curlA=0; cam.hitX=o.x;
  const gy=restY(o); if(gy<Infinity&&Math.abs(gy-o.y)<FALL_STEP) o.y=gy;
  groundPuff(o.x,o.y+8,6); settle();
}
// the thump on a vehicle it rolls into: a pop, a ring and a puff of dust
function shellHit(x,y){
  blastPop(x,y,13,{n:7,pal:['#ffffff','#e6d2a4','#ffffff'],sharp:0.5});
  blastRing(x,y,36,'236,222,190');
  blastPuffs(x,y,14,3,{col:dustCol(),r:6,life:0.8});
}
// the computer: would a Shell Roll from p reach tgt, rolling toward it: the charge it needs, as a power, or null
function curlFor(p,tgt){
  const A=ARMS[p.type].find(a=>a.curl); if(!A||!tgt) return null;
  const pr={x:p.x,y:p.y-CURL_CY,px:p.x,py:p.y-CURL_CY,owner:p,lunge:{left:A.lunge,dir:Math.sign(tgt.x-p.x)||p.facing,curl:true,path:[],back:false}};
  for(let n=0;n<600;n++){ if(curlStep(pr)!=='fly'||pr.lunge.back) return null;
    if(curlTouch(pr,tgt)) return clamp(Math.ceil((A.lunge-pr.lunge.left+CURL_R-LUNGE_MIN)/(A.lunge-LUNGE_MIN)*100),3,100); }
  return null;
}
