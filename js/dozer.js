// The Bulldozer's ways. Its blade pushes through a heap or a step of ground up to DOZE_H high instead of stopping at it, flattening
// what's ahead of it down to the ground it drives on, at DOZE_COST times the moves (plow, from driveStep in match.js); it's heavy, so
// knockback, drags, throws and twisters carry it half as far (VEH slide). Berm Shot heaps up a mound where it lands (heapUp in
// terrain.js) in place of a crater. Deep Dig: the bulldozer itself dives into the ground along its aim (down, DIVE_V a frame, as far
// as the charge sets), boring a tunnel that stays open behind it, then blasts a cave round itself that hurts everything near but
// itself, and drops onto the cave's floor
'use strict';

const DOZE_H=30, DOZE_COST=2, DOZE_REACH=44; // the highest heap it plows through (world units), what plowing costs, how far ahead of its middle it clears
const DIVE_V=3.2, DIVE_R=17, DIVE_CY=12, DIVE_AHEAD=DIVE_R+8; // Deep Dig: its speed, the tunnel's radius, the bulldozer's middle over its feet, where it feels for ground ahead (past what it has dug)
const BERM_TXT='#d8b88a';

/* ---------- the blade ---------- */
// p is stopped by a step `rise` high driving in dir: if it's low enough, the blade clears everything ahead standing above the ground
// it drives on (up to DOZE_H plus a little over it) and it drives on. Soil flies off the blade. true if it plowed
let plowN=0; // plows made: a plow can cut the ground on a step that then goes nowhere (a cave's roof, the world's edge), and the
// device mirroring it has to make that step too (netDrive in sync.js)
function plow(p,dir,rise){
  if(rise>DOZE_H) return false;
  plowN++;
  const gy=p.y+8, x0=Math.round(p.x+dir*2), x1=Math.round(p.x+dir*DOZE_REACH), xa=Math.min(x0,x1), xb=Math.max(x0,x1);
  cutGround(xa,xb,()=>[gy-DOZE_H-8,gy-0.6],2);
  markTerrain(xa-TILE_M,xb+TILE_M);
  if(Math.random()<0.5){ const fx=p.x+dir*DOZE_REACH*0.7, ch=SCENE.biome.chunks; // soil thrown off the blade
    for(let i=0;i<3;i++){ const a=-Math.PI/2+dir*(0.4+Math.random()*0.6); particles.push({x:fx,y:gy-6-Math.random()*10,vx:Math.cos(a)*(1.5+Math.random()*2),vy:Math.sin(a)*(1.5+Math.random()*2),life:0.6,s:1.6+Math.random()*2,kind:'dirt',rot:Math.random()*6,spin:0.2,c:ch[i%3]}); } }
  return true;
}

/* ---------- Deep Dig ---------- */
// the dive's start (spawn in combat.js): from the bulldozer's middle, down along its aim, reach set by the charge
function startDive(pr,p,A,f,a){
  const ux=p.facing*Math.cos(a), uy=-Math.sin(a);
  pr.x=pr.px=p.x; pr.y=pr.py=p.y-DIVE_CY; pr.r=DIVE_R; pr.vx=pr.vy=0;
  pr.dive={left:A.dive*clamp(f,0.15,1),ux,uy};
}
// a frame of the dive: on along its line until its reach runs out, the world's edge, the bedrock under everything (or, in King of
// the Hill, the ground as made: it can't dig into it at all) or a diamond stops it ('hit': the cave), or the ground ahead of its blade runs out once it's clear of where it
// started (it digs, it doesn't fly: out into the air over a gap, or into a hollow, it stops there). Free of effects: the computer's
// simulation runs it too
function diveStep(pr){
  const D=pr.dive, s=Math.min(DIVE_V,D.left); pr.px=pr.x; pr.py=pr.y;
  const nx=pr.x+D.ux*s, ny=pr.y+D.uy*s;
  if(nx<24||nx>WORLD_W-24||ny>worldH-12-DIVE_R||ny>kothFloorAt(Math.round(nx))-DIVE_R||hazardOn()&&ny>hazardY()-DIVE_R||diamondAt(nx,ny+D.uy*DIVE_R)) return 'hit';
  pr.x=nx; pr.y=ny; D.left-=s; D.d=(D.d||0)+s;
  const fx=nx+D.ux*DIVE_AHEAD, fy=ny+D.uy*DIVE_AHEAD; if(D.d>DIVE_R*2&&!(fx>=0&&fx<WORLD_W&&solidAt(fx,fy))) return 'hit';
  return D.left<=0?'hit':'fly';
}
// what it does (stepProjectiles): bores its tunnel, the bulldozer going with it nose first, soil spitting up behind
function diveWork(pr,end){
  const o=pr.owner, D=pr.dive;
  if(pr.age%2===0||end) carve(pr.x+D.ux*4,pr.y+D.uy*4,DIVE_R);
  o.x=pr.x; o.y=pr.y+DIVE_CY; o.diveA=Math.atan(D.uy/(D.ux||1e-6)); o.odo=(o.odo||0)+D.ux*DIVE_V; o.drv=1;
  if(pr.age%4===0) groundPuff(pr.x-D.ux*20,surfAt(pr.x-D.ux*20,pr.y-60),2);
  if(end){ o.towed=false; o.diveA=undefined; o.drv=0; if(kothOn()){ const ny=restY(o); if(ny<o.y) o.y=ny; } } // (King of the Hill: no cave dug, so back up onto the ground)
}

/* ---------- looks ---------- */
// Deep Dig's aim: dots from the bulldozer's middle down along the aim, as far as the charge would carry it (the least a charge gives
// while it isn't charging), and a ring for the cave it would blow there (render.js, in place of the usual aim line)
function drawDiveReach(p,ink){
  const A=armOf(p), a=worldAim(p)*Math.PI/180, ux=p.facing*Math.cos(a), uy=-Math.sin(a), x0=p.x, y0=p.y-DIVE_CY;
  const reach=A.dive*clamp((charging?power:0)/100,0.15,1), n=Math.max(2,Math.round(reach/18));
  for(let i=1;i<=n;i++){ const d=reach*i/n, x=x0+ux*d, y=y0+uy*d, r=2.6-i/n;
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); }
  const ex=x0+ux*reach, ey=y0+uy*reach, R=(A.crater??VEH[p.type].crater)*BLAST_K;
  ctx.save(); ctx.setLineDash([5,5]); ctx.lineWidth=1.6; ctx.strokeStyle='rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(ex,ey,R,0,7); ctx.stroke(); ctx.restore();
}
// a Rock Lob landing: a heavy thud, the rock breaking into chips, a fat cloud of dust
function rockHit(x,y,R){
  blastFlash(x,y,R,'255,246,230',0.14);
  blastPop(x,y,clamp(R*0.6,14,26),{n:9,pal:['#ffffff','#d6cfc2','#ffffff'],sharp:0.42});
  blastRing(x,y,R*2.4,'235,228,215'); blastWave(x,y,R*1.2);
  hitBits('shard',x,y,16,{cs:[TONES.stone.hi,TONES.stone.mid,TONES.stone.lo],sp:7,s:[2.5,5.5],life:1.3,hard:true});
  blastDebris(x,y,R,{n:0.9});
  blastPuffs(x,y,R,7,{col:dustCol(),r:R*0.42,life:1.7,up:0.35});
}
// a Berm Shot landing: a load of earth thumping down, clods bouncing off it, dust
function bermHit(x,y,R){
  const cl=SCENE.biome.chunks;
  blastPop(x,y,16,{n:7,pal:['#f4e4c8','#b98d5a','#f4e4c8'],sharp:0.5});
  hitBits('goo',x,y,10,{cs:[cl[0],cl[1],cl[2]],sp:5,spread:1.2,s:[2.5,4.5],life:1.1,hard:true});
  blastPuffs(x,y,24,6,{col:dustCol(),r:12,life:1.5,up:0.3,vx:0.8});
  shake=Math.max(shake,reduceMotion?0:5);
}
// Deep Dig's cave blowing out round the bulldozer: a deep thump, a flash under the ground, soil bursting up out of the tunnel's mouth
function caveBlast(x,y,R){
  blastFlash(x,y,R*1.2,'255,236,200',0.25);
  blastPop(x,y,clamp(R*0.6,16,28),{n:9,pal:['#fff1d6','#b8844f','#ffe0b0'],sharp:0.45});
  blastWave(x,y,R*1.4); blastDebris(x,y,R,{n:1});
  blastPuffs(x,y,R,8,{col:dustCol(),r:R*0.4,life:1.8,up:0.3});
  shake=Math.max(shake,reduceMotion?0:9);
}
