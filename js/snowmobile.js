// The Snowmobile's ways. Its skis rest across narrow dips instead of dropping into them (SKI_D: restY in terrain.js), and once it
// stops driving it glides on a little, further downhill and hardly at all uphill (startGlide: a gentle shove that eases out, so
// stepShoves in combat.js runs it; driving again ends it). Icicle Lance shatters where it hits into SHARDS ice shards sprayed on
// ahead. Frost Mines wait on the ground: the first vehicle (other than the Snowmobile that laid it) to drive over one, land on it or
// be pushed onto it takes MINE_DMG and is frozen: no driving on its next turn, and none for the rest of this one. A shot from the other
// side whose blast reaches one shatters it, harmlessly (blastMines). Glacier Drop's flare
// brings one huge block of ice down from the sky, which stays where it lands as a wall of ice (ground heaped up, iceWalls drawn over it)
'use strict';

const SKI_D=[8,16,24]; // how far either side its skis reach to rest on rims (world units): it bridges a dip up to about twice the last
const GLIDE_D=34, GLIDE_SLOPE=6; // the glide on flat ground, and how much a slope stretches or shortens it (slope × this, either way)
const MINE_DMG=14, MINE_TICKS=8, MINE_R=10; // a mine's sting, weather ticks it waits (four of the other side's turns), its reach past a hull's middle
const SHARD_K=0.45, SHARD_A=[0.18,0.42,0.68]; // the shards: their speed against the lance's, and the climbs they leave at (radians)
const GLACIER_V=9*SHOT_K, GLACIER_W=156, GLACIER_H=78; // the block: how fast it falls, and the wall it leaves
const ICE_BRITTLE=2; // a blast breaks a wall of ice out to this many times its own radius (iceCarve)
const ICE_TXT='#bfe8f8';
let mines=[], mineN=0, iceWalls=[];
function resetSnow(){ mines=[]; iceWalls=[]; }

/* ---------- skis ---------- */
// p let go of the drive (match.js): it glides on its way, downhill further
function startGlide(p,dir){
  if(p.fall||p.air||p.towed||p.sunk) return;
  const s=slopeAt(p.x,p.y+8,6); // (positive: the ground falls away to the right)
  p.shove={left:GLIDE_D*clamp(1+s*dir*GLIDE_SLOPE,0.25,2.4),dir,glide:true};
}
// a gliding vehicle's speed this frame: easing out as it runs out of glide
const glideV=s=>clamp(s.left*0.09,0.35,MOVE_SPEED);

/* ---------- Icicle Lance ---------- */
// the shards: sprayed on ahead the way the lance was going, climbing a little so they carry, clear of the hull it struck (safe)
function shardsOf(pr){
  const dir=Math.sign(pr.vx)||pr.owner.facing, sp=Math.max(3*SHOT_K,Math.hypot(pr.vx,pr.vy)*SHARD_K), {x,y}=outAt(pr); // (outAt: under a cave's roof it broke on, combat.js)
  return SHARD_A.map(a=>({...pr,shard:true,piece:true,bolted:false,look:'shard',roof:null,x,y,px:x,py:y,vx:dir*Math.cos(a)*sp,vy:-Math.sin(a)*sp,
    dmg:SHARD_DMG,splash:14,crater:4,windF:0.3,r:2.6,age:OWN_AGE,air:0,rose:false,bounces:0,trail:[],direct:null,safe:8}));
}
const SHARD_DMG=10;

/* ---------- Frost Mine ---------- */
// it lands: a mine waits on the ground there (one that struck a vehicle sits at its feet, and goes off on it at once: tickMines)
function plantMine(pr){
  const g=surfAt(pr.x,pr.y-6), y=g<Infinity?g:pr.y; if(hazardOn()&&y>=hazardY()-4){ hazardSplash(pr.x,0.6); return; }
  mines.push({id:++mineN,x:pr.x,y,owner:pr.owner,left:MINE_TICKS,a:0,ph:Math.random()*6});
  groundPuff(pr.x,y,4); puff(pr.x,y-3,'#eaf8ff',6);
}
// the mine q is on (at x, y), if any: pad widens each (the computer steers clear by it). Never its own Snowmobile's
function mineAt(q,x=q.x,y=q.y,pad=0){
  for(const m of mines){ if(m.owner===q) continue;
    if(Math.abs(x-m.x)<VEH_BOX[q.type].rx*0.5+MINE_R+pad&&Math.abs(y+8-m.y)<24) return m; }
  return null;
}
// every frame: a mine goes off under the first vehicle on it (one on the ground: not mid-leap, mid-throw or falling past it);
// the ground blasted away under one drops it onto what's below
function tickMines(dt){
  if(!mines.length) return;
  for(const m of mines){ m.a=Math.min(1,m.a+dt*3);
    const g=surfAt(m.x,m.y-6); if(!(g<Infinity)||hazardOn()&&g>=hazardY()-4){ m.gone=true; continue; } m.y=g;
    for(const q of players){ if(q.hp<=0||q.sunk||q.air||q.fall||q.towed) continue; if(mineAt(q)!==m) continue;
      m.gone=true; damage(q,Math.round(MINE_DMG*(doubleOn?2:1)*affK(m.owner,q)),ICE_TXT,undefined,undefined,m.owner); freeze(q); frostBurst(m.x,m.y); break; } }
  if(mines.some(m=>m.gone)) mines=mines.filter(m=>!m.gone);
}
// a shot going off (impact in combat.js) with a blast reaching splash: every mine of the other side's it reaches shatters, hurting and
// freezing nothing. A mine's own side's shots leave it be
function blastMines(pr,splash){
  const t=pr.owner.team;
  for(const m of mines) if(m.owner.team!==t&&Math.hypot(m.x-pr.x,m.y-pr.y)<=splash+MINE_R){ m.gone=true; frostBurst(m.x,m.y); }
  if(mines.some(m=>m.gone)) mines=mines.filter(m=>!m.gone);
}
// at each turn change (nextTurn): mines wait out their time
function mineTurn(){ if(stormTick()) for(const m of mines) if(--m.left<=0){ m.gone=true; puff(m.x,m.y-3,'#eaf8ff',5); } mines=mines.filter(m=>!m.gone); }
// frozen: no driving on its next turn (a snare, nextTurn), nor any more this turn if it's the one moving. A shield keeps the frost off
function freeze(q){
  if(q.shield||q.ward>wardNow()||q.hp<=0) return;
  q.snared=true; q.frozen=true; if(q===players[cur]){ q.moves=0; q.shove=null; }
  tagText(q,'Frozen',ICE_TXT,1.4);
}

/* ---------- Glacier Drop ---------- */
// the flare has burnt down (stepProjectiles): the block comes down from above the view, straight onto it
function glacierOf(pr){
  const top=lockOn?Infinity:cam.y-viewH/(2*cam.z), y=Math.min(top,gSky(pr.x)-400)-60; // (linked over wifi, never the camera's: core.js)
  return {x:pr.x,y,px:pr.x,py:y,owner:pr.owner,arm:pr.arm,look:'glacier',block:true,missile:true,piece:true, // (missile: it never plants as a flare does)
    dmg:pr.dmg,splash:pr.splash,crater:0,windF:0,splits:0,r:14,age:OWN_AGE,air:pr.air,
    trail:[],bounces:0,chute:false,burn:0,pierce:0,wait:1,gun:false,vx:0,vy:GLACIER_V};
}
// where the block lands, a wall of ice: the ground heaped up into a block (heapUp in terrain.js), drawn over as ice while any of it stands
function iceWall(x,y){
  const g=surfAt(x,y-6), h=heapUp(x,y,GLACIER_W,GLACIER_H,'block'); if(!h) return;
  iceWalls.push({x0:h.x0,base:h.base,cap:g-GLACIER_H-2,ph:Math.random()*6}); // (cap: the wall's top, where a heap that met an overhang joins the rock over it)
}

// a blast of radius R at (cx, cy) (carve in terrain.js): ice being brittle, it breaks every wall of ice it reaches out to ICE_BRITTLE
// times R, down to the ground the wall was heaped on and no further, ice shards flying where it did. True if it broke any
function iceCarve(cx,cy,R){
  if(!iceWalls.length) return false;
  const R2=R*ICE_BRITTLE; let broke=0, xa=Infinity, xb=-Infinity;
  for(const W of iceWalls){ const a=Math.max(W.x0,Math.floor(cx-R2)), b=Math.min(W.x0+W.base.length-1,Math.ceil(cx+R2)); if(a>b) continue;
    cutGround(a,b,x=>{ const base=W.base[x-W.x0]; if(!(base===base)) return []; const dx=x-cx, d=Math.sqrt(Math.max(0,R2*R2-dx*dx)), t=Math.max(cy-d,W.cap), u=Math.min(cy+d,base);
      return u>t?[t,u]:[]; },Math.max(ROOF_MIN,R2*0.5));
    if(lastDug>0){ broke+=lastDug; xa=Math.min(xa,a); xb=Math.max(xb,b); } }
  if(!broke) return false;
  markTerrain(xa-TILE_M,xb+TILE_M);
  hitBits('shard',cx,cy-4,14,{cs:[TONES.ice.hi,TONES.ice.mid,TONES.ice.lo],sp:7,spread:Math.PI,s:[2,5],life:1.2,hard:true});
  blastPuffs(cx,cy,R2*0.6,4,{col:['#ffffff','#e6f5ff'],r:R2*0.25,life:1.2,up:0.3});
  return true;
}

/* ---------- looks ---------- */
// a mine going off: a burst of frost and ice shards
function frostBurst(x,y){
  blastFlash(x,y-4,30,'210,240,255',0.18);
  blastPop(x,y-4,16,{n:7,pal:['#ffffff','#bfe8f8','#ffffff'],sharp:0.3});
  hitBits('shard',x,y-4,12,{cs:[TONES.ice.hi,TONES.ice.mid,TONES.ice.lo],sp:6,s:[2,4],life:1,hard:true});
  blastPuffs(x,y,18,4,{col:['#ffffff','#dcefff'],r:8,life:1.2,up:0.4});
}
// the Icicle Lance (and its shards) going off: a crack of ice, shards flying on along its flight, a little frost
function icicleHit(x,y,R,a){
  blastFlash(x,y,R*1.2,'215,240,255',0.15);
  blastPop(x,y,clamp(R,10,20),{n:6,pal:['#ffffff','#cdeefc','#ffffff'],sharp:0.28});
  hitBits('shard',x,y,R<10?4:10,{cs:[TONES.ice.hi,TONES.ice.mid,TONES.ice.lo],sp:6,a0:a,spread:0.8,s:[2,4.5],life:1.1,hard:true});
  blastRing(x,y,R*2,'220,242,255');
  blastPuffs(x,y,R,3,{col:['#ffffff','#e4f4ff'],r:R*0.45,life:1,up:0.3});
}
// the block landing: a great crack of ice, chunks and powder thrown out both ways
function glacierHit(x,y,R){
  blastFlash(x,y,R*1.4,'225,245,255',0.25);
  blastPop(x,y,clamp(R*0.8,18,30),{n:10,pal:['#ffffff','#bfe8f8','#ffffff'],sharp:0.35});
  blastRing(x,y,R*3,'220,240,255'); blastWave(x,y,R*1.4,['#ffffff','#dff3ff']);
  hitBits('shard',x,y,26,{cs:[TONES.ice.hi,TONES.ice.mid,TONES.ice.lo],sp:9,spread:1.4,s:[3,7],life:1.5,hard:true});
  for(const s of [-1,1]) blastPuffs(x+s*R*0.6,y,R,5,{col:['#ffffff','#e6f5ff'],r:R*0.45,life:1.6,vx:1.3*s,up:0.25});
  shake=Math.max(shake,reduceMotion?0:10);
}
// the mines on the ground: a flat white disc with a frosted cap, a blue light blinking, rime round it
function drawMines(t,glows,ink){
  if(!mines.length) return;
  for(const m of mines){ const x=m.x, y=m.y-2.6, on=reduceMotion||Math.sin(t*4+m.ph)>0;
    ctx.globalAlpha=m.a;
    ctx.fillStyle='rgba(225,245,255,.55)'; ctx.beginPath(); ctx.ellipse(x,m.y,15,3,0,0,7); ctx.fill(); // rime on the ground
    ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(x,y,10+OW,3.6+OW,0,0,7); ctx.fill();
    ctx.fillStyle=TONES.ice.lo; ctx.beginPath(); ctx.ellipse(x,y,10,3.6,0,0,7); ctx.fill();
    ctx.fillStyle=TONES.ivory.mid; ctx.beginPath(); ctx.ellipse(x,y-1.2,9,2.8,0,0,7); ctx.fill();
    ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(x,y-2.6,4.6+OW*0.6,2.2+OW*0.6,0,0,7); ctx.fill();
    ctx.fillStyle=TONES.ice.mid; ctx.beginPath(); ctx.ellipse(x,y-2.6,4.6,2.2,0,0,7); ctx.fill();
    ctx.fillStyle=on?'#7fe0ff':'#2a5a7a'; ctx.beginPath(); ctx.arc(x,y-3.4,1.4,0,7); ctx.fill();
    if(on) glows.push({x,y:y-3,r:12,c:'130,220,255',a:0.55*m.a});
    ctx.globalAlpha=1; }
}
// the walls of ice: over each column of the heap still standing above the ground it was heaped on, pale see-through ice with a
// bright rim along its top, facet lines and a cold glint
function drawIceWalls(t,ink){
  if(!iceWalls.length) return;
  const [v0,v1]=viewSpan();
  for(const W of iceWalls){ const n=W.base.length; if(W.x0+n<v0-10||W.x0>v1+10) continue;
    const runs=[]; let r=null;
    for(let i=0;i<n;i+=2){ const x=W.x0+i, b=W.base[i]; if(!(b===b)){ r=null; continue; } const s=Math.max(W.cap,surfAt(x,b-1));
      if(s<b-1.5){ if(!r) runs.push(r=[]); r.push([x,s,b]); } else r=null; }
    if(!runs.length){ W.gone=true; continue; }
    for(const R of runs){ if(R.length<2) continue;
      const band=()=>{ ctx.beginPath(); R.forEach(([x,s],k)=>k?ctx.lineTo(x,s):ctx.moveTo(x,s)); for(let k=R.length-1;k>=0;k--) ctx.lineTo(R[k][0],R[k][2]); ctx.closePath(); };
      band(); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.2; ctx.lineJoin='round'; ctx.stroke();
      ctx.fillStyle='rgba(176,224,248,.92)'; ctx.fill();
      ctx.save(); band(); ctx.clip();
      ctx.fillStyle='rgba(120,180,225,.55)'; ctx.beginPath(); R.forEach(([x,s,b],k)=>{ const y=s+(b-s)*0.55; k?ctx.lineTo(x,y):ctx.moveTo(x,y); }); for(let k=R.length-1;k>=0;k--) ctx.lineTo(R[k][0],R[k][2]+2); ctx.fill(); // the deep blue lower half
      ctx.strokeStyle='rgba(255,255,255,.8)'; ctx.lineWidth=1.4; ctx.beginPath(); R.forEach(([x,s],k)=>k?ctx.lineTo(x,s+1.2):ctx.moveTo(x,s+1.2)); ctx.stroke(); // the lit rim
      ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=0.9; ctx.beginPath(); // facets
      for(let k=0;k<R.length;k+=5){ const [x,s,b]=R[k], h=b-s; ctx.moveTo(x,s+h*0.15); ctx.lineTo(x+4+sHash(k,W.ph)*4,s+h*(0.5+0.3*sHash(k+3,W.ph))); }
      ctx.stroke(); ctx.restore();
      if(!reduceMotion){ const k=Math.floor(((t*0.25+W.ph)%1)*R.length), [x,s]=R[Math.min(k,R.length-1)]; dcStar(x,s+4,3,0.7); } } }
  if(iceWalls.some(W=>W.gone)) iceWalls=iceWalls.filter(W=>!W.gone);
}
// a frozen vehicle: ice crusted round its base, shards sticking up, rime glinting
function drawFrost(q,t,ink){
  const b=VEH_BOX[q.type], gy=restY(q)+8, w=b.rx*0.95; if(!(gy<Infinity)) return;
  const crust=()=>{ ctx.beginPath(); ctx.moveTo(q.x-w,gy+2); for(let k=0;k<=8;k++){ const x=q.x-w+k*w/4, h=9+((k*5)%3)*4+(k%2?5:0); ctx.lineTo(x,gy-h); } ctx.lineTo(q.x+w,gy+2); ctx.closePath(); };
  crust(); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.4; ctx.lineJoin='miter'; ctx.stroke(); ctx.lineJoin='round';
  ctx.fillStyle='rgba(190,232,250,.78)'; ctx.fill();
  ctx.save(); crust(); ctx.clip(); ctx.strokeStyle='rgba(255,255,255,.7)'; ctx.lineWidth=1.2; ctx.beginPath();
  for(let k=0;k<6;k++){ const x=q.x-w*0.8+k*w*0.32; ctx.moveTo(x,gy-2); ctx.lineTo(x+3,gy-10); } ctx.stroke(); ctx.restore();
  if(!reduceMotion) dcStar(q.x-w*0.4+((t*0.3+q.id*0.2)%1)*w*0.8,gy-9,2.4,0.8);
}
