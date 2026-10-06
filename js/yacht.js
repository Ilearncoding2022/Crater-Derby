// The Land Yacht's wind. It floats like the Drifter, and its sail sets what its moves cost: with the wind behind it SAIL_K less a
// unit of wind (half at most, in a gale), against it that much more (driveStep in match.js). Box Kite Bomb rides the wind up, hangs
// at the top of its arc for KITE_HANG frames drifting with the wind, then dives straight down. Twister lands as a tornado that
// travels along the ground with the wind (the way the yacht faced, in a calm) for TWIST_F frames, throwing each vehicle it reaches
'use strict';

const SAIL_K=0.05;
// a unit of the yacht's moves driven in dir costs this much of its movement
const sailCost=dir=>1-SAIL_K*Math.abs(wind)*(wind?(Math.sign(wind)===dir?1:-1):0);
const KITE_HANG=36, KITE_DRIFT=0.06, KITE_DIVE=8*SHOT_K; // frames it hangs, how fast it drifts per unit of wind meanwhile, its dive's speed
const TWIST_F=300, TWIST_V=1.3, TWIST_VW=0.14, TWIST_W=56, TWIST_CLIMB=36, TWIST_FLING=95; // a twister's life, speed (and more per unit of wind), width, the most it climbs a step, how far it throws
const TWIST_TXT='#d8d0ff';

/* ---------- Box Kite Bomb ---------- */
// the kite's flight this frame (advance in combat.js): climbing on the wind as a shell does, then at the top of its arc it hangs,
// drifting with the wind, then dives. Returns [gravity, wind factor] for advance to fly it with
function kiteFlight(pr,w,apex){
  if(pr.hang===undefined){ if(apex){ pr.hang=KITE_HANG; pr.vy=0; } else return null; }
  if(pr.hang>0){ pr.hang--; pr.vx+=(w*KITE_DRIFT-pr.vx)*0.12; pr.vy=(pr.hang%12<6?-1:1)*0.15;
    if(pr.hang===0){ pr.vx=0; pr.vy=KITE_DIVE; } return [0,0]; }
  pr.vx=0; pr.vy=KITE_DIVE; return [0,0]; // diving straight down
}

/* ---------- Twister ---------- */
// it lands (on the ground, or a vehicle: then on the ground under it): a tornado starts there, heading downwind (or the yacht's way)
function startTwister(pr,w){
  const g=surfAt(pr.x,pr.y-4); pr.y=g<Infinity?g:pr.y; pr.vx=pr.vy=0;
  pr.tw={dir:Math.sign(w)||pr.owner.facing,v:TWIST_V+Math.abs(w)*TWIST_VW,left:TWIST_F,hit:new Set(),t:0};
}
// a frame of it: along the ground (up and down slopes, but not up a wall), gone at the end of its life, a wall, a drop into nothing
// or the world's edge. Free of effects: the computer's simulation runs it too
function twisterStep(pr){
  const T=pr.tw; pr.px=pr.x; pr.py=pr.y; T.t++;
  const nx=pr.x+T.dir*T.v; if(nx<10||nx>WORLD_W-10) return 'gone';
  const g=surfAt(nx,pr.y-TWIST_CLIMB);
  if(!(g<Infinity)||hazardOn()&&g>=hazardY()-4) return 'gone';
  if(g>pr.y+TWIST_CLIMB*2) return 'gone'; // (off a cliff: it breaks up)
  pr.x=nx; pr.y=g;
  return --T.left<=0?'gone':'fly';
}
// does it have q in it (a vehicle on the ground, within its width)?
function twisterCatches(pr,q){ return !q.air&&!q.sunk&&!q.towed&&Math.abs(q.x-pr.x)<TWIST_W/2+VEH_BOX[q.type].rx*0.4&&Math.abs(q.y+8-pr.y)<60; }
// what it does (stepProjectiles): each vehicle it reaches, once, other than the yacht that made it, is hit and thrown on its way
function twisterHits(pr){
  const T=pr.tw;
  for(const q of players){ if(q===pr.owner||q.hp<=0||T.hit.has(q)||!twisterCatches(pr,q)) continue;
    T.hit.add(q); damage(q,Math.round(pr.dmg*(doubleOn?2:1)*affK(pr.owner,q)),TWIST_TXT,undefined,undefined,pr.owner);
    if(VEH[q.type].rooted){ tagText(q,'Rooted','#c8ffb0',1.2); continue; }
    q.shove={left:TWIST_FLING*(VEH[q.type].slide??1),dir:T.dir}; q.towed=false; tagText(q,'Twisted!',TWIST_TXT,1.2);
    puff(q.x,q.y+4,SCENE.biome.chunks[0],8); }
  if(pr.age%5===0) groundPuff(pr.x+(Math.random()*2-1)*12,pr.y,1);
}

/* ---------- looks ---------- */
// a Sandblaster bursting: a scouring puff of grit and dust, sand flung out
function sandHit(x,y,R){
  blastFlash(x,y,R*1.1,'255,240,210',0.12);
  blastPop(x,y,clamp(R,10,18),{n:7,pal:['#fff4dc','#d9b98a','#fff4dc'],sharp:0.5});
  hitBits('shard',x,y,10,{cs:['#e6cf9e','#c9a86c','#9c7f4f'],sp:5,s:[1.4,2.8],life:0.9,hard:true});
  blastPuffs(x,y,R,5,{col:dustCol(),r:R*0.5,life:1.3,up:0.3,vx:0.6});
}
// a Box Kite Bomb: a lilac-and-white box kite with a bomb slung under it, a tail of bows fluttering behind
function drawKite(pr,ink,lx,ly){
  const x=pr.x, y=pr.y, rock=Math.sin(pr.age*0.18)*0.18, dive=pr.hang===0;
  ctx.save(); ctx.translate(x,y); ctx.rotate(dive?Math.PI/2:rock);
  const tail=[]; for(let i=1;i<=4;i++) tail.push([-6-i*4.5,Math.sin(pr.age*0.3+i)*2.4*i/2]);
  ctx.strokeStyle=ink; ctx.lineWidth=0.9; ctx.beginPath(); ctx.moveTo(-5,0); tail.forEach(([tx,ty])=>ctx.lineTo(tx,ty)); ctx.stroke();
  for(const [tx,ty] of tail){ ctx.fillStyle=TONES.lilac.mid; ctx.beginPath(); ctx.moveTo(tx-1.6,ty-1.4); ctx.lineTo(tx+1.6,ty+1.4); ctx.lineTo(tx+1.6,ty-1.4); ctx.lineTo(tx-1.6,ty+1.4); ctx.closePath(); ctx.fill(); }
  const cell=(x0,c)=>{ ctx.beginPath(); ctx.rect(x0,-5,3.6,10); ctx.strokeStyle=ink; ctx.lineWidth=OW; ctx.stroke(); ctx.fillStyle=c; ctx.fill(); };
  cell(-5,TONES.lilac.mid); cell(1.4,TONES.ivory.hi);
  ctx.strokeStyle=ink; ctx.lineWidth=0.7; ctx.beginPath(); ctx.moveTo(-1.4,-5); ctx.lineTo(1.4,-5); ctx.moveTo(-1.4,5); ctx.lineTo(1.4,5); ctx.stroke(); // its struts
  ctx.restore();
  ctx.strokeStyle=ink; ctx.lineWidth=0.6; ctx.beginPath(); ctx.moveTo(x,y+3); ctx.lineTo(x,y+8); ctx.stroke();
  celBall(x,y+10,3.2,SHELL_T.iron,ink,lx,ly);
}
// a twister: a narrow funnel of streaks in the ground's colour, swaying, standing on the ground where it is, debris riding up it
// (in flight, a small spinning whirl)
function drawTwister(pr,t){
  if(!pr.tw){ const col=hexRGB(SCENE.biome.chunks[0]); ctx.strokeStyle=`rgba(${col},.9)`; ctx.lineWidth=1.6;
    for(let i=0;i<3;i++){ ctx.beginPath(); ctx.ellipse(pr.x,pr.y-2+i*2,6-i*1.5,2.2,0,pr.age*0.4+i,pr.age*0.4+i+4.2); ctx.stroke(); } return; }
  const T=pr.tw, fade=Math.min(1,T.left/40,T.t/12), H=130, col=hexRGB(SCENE.biome.chunks[0]), dk=hexRGB(SCENE.biome.chunks[1]), sp=reduceMotion?1:5;
  ctx.save(); ctx.globalAlpha=fade; ctx.lineCap='round';
  for(let k=0;k<=12;k++){ const u=k/12, y=pr.y-u*H, r=6+u*u*TWIST_W*0.75, x=pr.x+Math.sin(t*2+u*3+pr.age*0.02)*u*8, a0=t*sp+u*4;
    ctx.strokeStyle=`rgba(${dk},.55)`; ctx.lineWidth=2; ctx.beginPath(); ctx.ellipse(x,y,r,r*0.2,0,a0+Math.PI,a0+Math.PI+2); ctx.stroke();
    ctx.strokeStyle=`rgba(${dk},.8)`; ctx.lineWidth=3.6; ctx.beginPath(); ctx.ellipse(x,y,r,r*0.2,0,a0,a0+2.4); ctx.stroke();
    ctx.strokeStyle=`rgba(${col},.95)`; ctx.lineWidth=1.8; ctx.beginPath(); ctx.ellipse(x,y,r,r*0.2,0,a0,a0+2.4); ctx.stroke(); }
  ctx.fillStyle=`rgba(${dk},.85)`;
  for(let i=0;i<10;i++){ const u=((t*0.8+sHash(i,1))%1), y=pr.y-u*H, th=t*sp*0.7+i*2.1, r=6+u*u*TWIST_W*0.7, x=pr.x+Math.cos(th)*r, s=1.4+sHash(i,4)*2;
    ctx.save(); ctx.translate(x,y); ctx.rotate(th); ctx.fillRect(-s,-s*0.6,s*2,s*1.2); ctx.restore(); }
  ctx.restore();
}
