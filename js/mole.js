// The Drill Mole's shots. A Drill Charge that meets the ground drills a U under it (startDig, digStep): in at the angle it landed at,
// round the bottom and back up at the same angle, a faster landing making the U wider and deeper; it bursts where it breaks out of the
// ground, or into any hollow under it (a cave, an older tunnel, the air under floating ground), and leaves its tunnel behind as real
// ground. A Rivet Burst bursts at the top of its arc into a fan of rivets (rivetsOf). A Cave-In drills a long, shallow U just under the
// surface (caveStep), then its roof falls in, on every map, and everything standing on it drops into the trench (caveIn)
'use strict';

// Drill Charge: its speed underground, a frame, taken DIG_STEP at a time (so its tunnel stays smooth and it never skips over a thin
// hollow); the tunnel's radius; how wide the U is for each unit of landing speed, and its least and most width; the steepest and
// flattest it goes in (radians below level); how near the world's floor and sides it may go
const DIG_V=15, DIG_STEP=5, DIG_R=8, DIG_K=12, DIG_W=[100,340], DIG_TH=[0.35,1.4], DIG_FLOOR=14, DIG_EDGE=4;
// Cave-In: its speed, the deepest the middle of its tunnel runs under the surface, and the tunnel's radius
const CAVE_V=7, CAVE_D=34, CAVE_R=11;
const TOSS_UP=36; // how high a vehicle over a Drill Charge's exit is thrown (no fall damage for it)

/* ---------- Drill Charge ---------- */
// it meets the ground at (pr.x, pr.y): the U it will drill, a circle's arc from -th to th round (cx, cy), R round. Free of effects
function startDig(pr){
  const s=Math.hypot(pr.vx,pr.vy), d=Math.sign(pr.vx)||pr.owner.facing, th=clamp(Math.atan2(pr.vy,Math.abs(pr.vx)),DIG_TH[0],DIG_TH[1]);
  const W=clamp(s*DIG_K,DIG_W[0],DIG_W[1]), R=W/(2*Math.sin(th));
  pr.dig={d,R,th,ph:-th,cx:pr.x+d*R*Math.sin(th),cy:pr.y-R*Math.cos(th),n:0};
  pr.landed=true; pr.vx=pr.vy=0;
}
// one step along the U; 'hit' only where it breaks out into open air: out of the ground, or into any hollow under it (a cave, an
// older tunnel, the air under floating ground, the sea or lava under it). Nothing underground stops it: past the end of the U, still
// in a hill, it carries on up the way it was going; at the world's floor it runs level until the U brings it back up; at the
// world's side it climbs straight up; and it drills on through ground it can't dig (King of the Hill) and past buried
// diamonds. Its own tunnel (pr.bored, as digWork has bored it) isn't a hollow it can break into: climbing a world's side, it goes up
// through it. A frame is DIG_V/DIG_STEP steps, each one's point kept in D.pts for digWork to bore
function digStep(pr){
  const D=pr.dig; pr.px=pr.x; pr.py=pr.y; D.pts=[]; let r='fly';
  for(let k=0;k<DIG_V/DIG_STEP&&r==='fly';k++){ D.n++;
    if(D.wall) pr.y-=DIG_STEP;
    else if(D.ph<D.th){ D.ph=Math.min(D.th,D.ph+DIG_STEP/D.R); pr.x=D.cx+D.d*D.R*Math.sin(D.ph); pr.y=Math.min(D.cy+D.R*Math.cos(D.ph),worldH-DIG_FLOOR); }
    else { pr.x+=D.d*Math.cos(D.th)*DIG_STEP; pr.y-=Math.sin(D.th)*DIG_STEP; } // past the U, still in a hill: on up the way it was going
    if(pr.x<DIG_EDGE||pr.x>WORLD_W-1-DIG_EDGE){ pr.x=clamp(pr.x,DIG_EDGE,WORLD_W-1-DIG_EDGE); D.wall=true; }
    D.pts.push([pr.x,pr.y]);
    if(D.n>3&&!solidAt(pr.x,pr.y)&&!ownTunnel(pr)) r='hit';
  }
  pr.vx=pr.x-pr.px; pr.vy=pr.y-pr.py;
  return r;
}
function ownTunnel(pr){
  const B=pr.bored; if(B) for(let i=0;i<B.length;i+=2) if(Math.hypot(pr.x-B[i],pr.y-B[i+1])<DIG_R+1) return true;
  return false;
}
// the tunnel behind it: a round bore, its roof left standing however thin (the computer's simulation never digs)
function bore(x,y,R){
  cutGround(Math.floor(x-R),Math.ceil(x+R),c=>{ const dx=c-x, d=Math.sqrt(Math.max(0,R*R-dx*dx)); return [y-d,y+d]; },2);
  markTerrain(x-R-TILE_M,x+R+TILE_M);
}
// drilling on (stepProjectiles): the tunnel a few steps behind the bit, so the bit itself is always in solid ground; soil cracking
// on the surface over it. done: it has broken out, so the rest of the tunnel up to it. (A Drill Charge's every step this frame: digStep)
function digWork(pr,R,done){
  const P=pr.digPts||(pr.digPts=[]); if(pr.dig?.pts) P.push(...pr.dig.pts); else P.push([pr.x,pr.y]);
  while(P.length>(done?0:3)){ const [x,y]=P.shift(); bore(x,y,R); (pr.bored||(pr.bored=[])).push(x,y); } // (pr.bored: digStep)
  if(!done&&pr.age%3===0){ const g=surfAt(pr.x,pr.y); if(g<Infinity) groundPuff(pr.x,g,2); }
}
// it breaks out under a vehicle: that one is hit from below, and thrown a little way up
function digVictim(pr){
  for(const q of players){ if(q.hp<=0||q.sunk||q.air) continue; const b=VEH_BOX[q.type];
    if(Math.abs(q.x-pr.x)<b.rx*0.8&&pr.y>q.y-b.cy-b.ry&&pr.y<q.y+30) return q; }
  return null;
}
function tossUp(q,pr){
  q.air=true; q.shove=null;
  return {x:q.x,y:q.y,px:q.x,py:q.y,owner:pr.owner,arm:pr.arm,look:'throw',dmg:0,splash:0,crater:0,windF:0,splits:0,r:1,age:OWN_AGE,air:0,trail:[],
    bounces:0,chute:false,burn:0,pierce:0,wait:2,gun:false,vx:0,vy:0,toss:{q,vy:-Math.sqrt(2*G*TOSS_UP),soft:true}};
}

/* ---------- Rivet Burst ---------- */
// its rivets, fanned out from the way it was going at the top of its arc
function rivetsOf(pr){
  const A=pr.arm, n=A.rivets;
  return Array.from({length:n},(_,i)=>{ const a=(i-(n-1)/2)*A.fan*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    return {...pr,piece:true,rivet:true,px:pr.x,py:pr.y,vx:(pr.vx*c-pr.vy*s)*1.1,vy:(pr.vx*s+pr.vy*c)*1.1,look:'rivet',splits:0,r:2.6,trail:[]}; });
}

/* ---------- Cave-In ---------- */
// it meets the ground: a tunnel along the surface the way it was going, sinking to CAVE_D at its middle and back up at its end
function startCave(pr){
  const g=surfAt(pr.x,pr.y-24);
  pr.cave={dir:Math.sign(pr.vx)||pr.owner.facing,len:pr.arm.cave,d:0,top:g<Infinity?g:pr.y,pts:[]};
  pr.landed=true; pr.vx=pr.vy=0;
}
// one step on; 'hit' when it's done, at the middle of the tunnel (where the computer aims it), or where the ground ran out
function caveStep(pr){
  const C=pr.cave; pr.px=pr.x; pr.py=pr.y;
  const step=Math.min(CAVE_V,C.len-C.d), nx=pr.x+C.dir*step, top=surfAt(nx,C.top-30);
  if(step<=0||nx<4||nx>WORLD_W-4||!(top<Infinity)||top>C.top+60||hazardOn()&&top>=hazardY()-6) return caveDone(pr);
  C.d+=step; C.top=top; pr.x=nx; pr.y=top+4+CAVE_D*Math.sin(Math.PI*C.d/C.len); C.pts.push([pr.x,pr.y,top]);
  pr.vx=C.dir*step; pr.vy=pr.y-pr.py;
  return 'fly';
}
function caveDone(pr){
  const P=pr.cave.pts; if(P.length){ const m=P[P.length>>1]; pr.x=m[0]; pr.y=m[2]; }
  return 'hit';
}
// the roof falls in: from the surface down to the tunnel's floor along all of it, its soil crumbling into the trench; every vehicle
// standing on it (or hovering just over it) takes the hit, then falls with it (settle, after impact)
function caveIn(pr){
  const P=pr.cave.pts; if(!P.length) return;
  const xs=P.map(p=>p[0]), xa=Math.floor(Math.min(...xs)), xb=Math.ceil(Math.max(...xs));
  const at=x=>{ let b=P[0], d=Infinity; for(const p of P){ const e=Math.abs(p[0]-x); if(e<d){ d=e; b=p; } } return b; };
  cutGround(xa,xb,x=>{ const p=at(x); return [p[2]-0.5,p[1]+CAVE_R]; },9999);
  markTerrain(xa-TILE_M,xb+TILE_M);
  const ch=SCENE.biome.chunks;
  for(let x=xa;x<=xb;x+=6){ const p=at(x);
    particles.push({x,y:p[2]+gRand()*(p[1]-p[2]),vx:(gRand()*2-1)*0.8,vy:gRand()*0.6,life:1.2,s:2+gRand()*3, // (they carry soil: core.js)
     kind:'dirt',rot:Math.random()*6,
      spin:(Math.random()*2-1)*0.3,c:ch[Math.floor(Math.random()*3)],dep:(p[1]-p[2])*6*0.25,did:++depN});
    if(x%24<6) effects.push({kind:'smoke',x,y:p[2]-4,r:6+Math.random()*5,vx:0,vy:-0.4,life:1.2,max:1.4}); }
  const f=Math.min(1,pr.air*AIR_RATE/T_MAX), mult=(doubleOn?2:1)*(1+f);
  for(const q of players){ if(q.hp<=0||q.sunk) continue; const b=VEH_BOX[q.type];
    if(q.x<xa-b.rx*0.5||q.x>xb+b.rx*0.5) continue; const p=at(clamp(q.x,xa,xb));
    if(q.y+8<p[2]-60||q.y+8>p[2]+20) continue;
    damage(q,Math.round(pr.dmg*mult*affK(pr.owner,q)),'#ffe08a',undefined,undefined,pr.owner); }
  scrubProps((xa+xb)/2,(xb-xa)/2+6); tufts=tufts.filter(tf=>tf.x<xa-4||tf.x>xb+4);
  blastPuffs((xa+xb)/2,P[P.length>>1][2],(xb-xa)/2,8,{col:dustCol(),r:14,life:1.6});
  shake=Math.max(shake,reduceMotion?0:9); cam.hitX=(xa+xb)/2;
}

/* ---------- looks ---------- */
// a rivet striking: a little white pop and a puff of dust, no fire
function rivetHit(x,y,R){
  blastPop(x,y,clamp(R*1.2,8,14),{n:6,pal:['#ffffff','#c9d3e3','#ffffff'],sharp:0.4});
  blastPuffs(x,y,R,1,{col:dustCol(),r:R*0.6,life:0.7});
  blastDebris(x,y,R,{n:0.5});
}
// a Drill Charge bursting out of the ground: a jet of soil and rock thrown up, then the blast
function drillHit(x,y,R){
  explode(x,y,R,false,{flash:0.8,sparks:0.6,smoke:0.6});
  hitBits('shard',x,y,10,{cs:['#c9c3b9','#9a948b','#76716a'],sp:9,spread:0.5,s:[2.5,5],life:1.2,hard:true});
}
