// The Windsurfer's wind (its id is still 'yacht'). It floats like the Drifter, and its sail sets what its moves cost: with the wind behind it SAIL_K less a
// unit of wind (half at most, in a gale), against it that much more (driveStep in match.js). Box Kite Bomb rides the wind up, hangs
// at the top of its arc for KITE_HANG frames drifting with the wind, then dives straight down. Gust Ball loops round and round as it
// lobs, and its burst blows vehicles away. Twister lands as a tornado that travels along the ground with the wind (the way the
// Windsurfer faced, in a calm) for TWIST_F frames, throwing each vehicle it reaches
'use strict';

const SAIL_K=0.05;
// a unit of the yacht's moves driven in dir costs this much of its movement
const sailCost=dir=>1-SAIL_K*Math.abs(wind)*(wind?(Math.sign(wind)===dir?1:-1):0);
const KITE_HANG=36, KITE_DRIFT=0.06, KITE_DIVE=24*SHOT_K; // frames it hangs, how fast it drifts per unit of wind meanwhile, its dive's speed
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

/* ---------- Gust Ball ---------- */
// it loops as it flies, from the moment it leaves the tube: a point on the rim of a wheel WHIRL_R round (as wide as the hull is
// long) that rides along the arc it would fly without looping, going round WHIRL_K times as fast as the wheel travels, so it loops
// back on itself each turn. It turns as a wheel rolling the way the ball goes does: out of the tube it eases back and up, sweeps
// forward over the top and down, and loops back at the bottom. The wheel rides over the arc, not under it as one on a road would,
// with the ball starting at its bottom, so it never dips into the ground under its arc
const WHIRL_R=VEH.yacht.w*VEH_S/2, WHIRL_K=2, WHIRL_N=64, WHIRL_TRAIL=240; // the wheel's radius, how much faster the ball goes round, the most points a frame of its path is sampled at, the points its trail keeps
const BLOW_TXT='#e6ecff';
function whirlOf(p){ return {a:0,ox:0,oy:0,tx:0,ty:0,dir:p.facing,n:0,lo:0,xs:new Float32Array(WHIRL_N+1),ys:new Float32Array(WHIRL_N+1)}; }
// a frame of its loop (advance in combat.js, after the arc's own step moved it on): round to where it goes next, its path there
// sampled no more than about 4 apart (xs, ys: n+1 points from where it was; lo: the lowest of them) for advance's check on the ground
// and nearOnPath's on vehicles. Turned sharply (off a diamond, out of a cyclone), it starts a new wheel where it is. (ox, oy: how far
// it is off the arc; the wheel turns with the arc's way.) Free of effects: the computer's simulation runs it too
function whirlStep(pr){
  const W=pr.whirl, v=Math.hypot(pr.vx,pr.vy)||1, tx=pr.vx/v, ty=pr.vy/v, nx=ty*W.dir, ny=-tx*W.dir; // its way, and square to it toward the wheel's middle (above the arc)
  if(tx*W.tx+ty*W.ty<0.7){ W.a=0; W.ox=W.oy=0; } W.tx=tx; W.ty=ty;
  const bx=pr.x-W.ox, by=pr.y-W.oy, cx=bx-pr.vx, cy=by-pr.vy, a0=W.a, a1=a0+WHIRL_K*v/WHIRL_R; // (bx, by: the arc now; cx, cy: a frame ago)
  const n=Math.min(WHIRL_N,Math.ceil(v*(1+WHIRL_K)/4)); let lo=pr.py;
  W.xs[0]=pr.px; W.ys[0]=pr.py;
  for(let i=1;i<=n;i++){ const u=i/n, a=a0+(a1-a0)*u, s=-Math.sin(a)*WHIRL_R, c=(1-Math.cos(a))*WHIRL_R; // (s: back, then forward over the top)
    W.xs[i]=cx+(bx-cx)*u+tx*s+nx*c; W.ys[i]=cy+(by-cy)*u+ty*s+ny*c; if(W.ys[i]>lo) lo=W.ys[i]; }
  W.n=n; W.lo=lo; W.a=a1%(Math.PI*2);
  pr.x=W.xs[n]; pr.y=W.ys[n]; W.ox=pr.x-bx; W.oy=pr.y-by;
}
// the point of this frame's loop nearest (qx, qy) (nearOnPath in combat.js)
function nearOnLoop(W,qx,qy){
  let bx=W.xs[0], by=W.ys[0], bd=Infinity;
  for(let i=1;i<=W.n;i++){ const x0=W.xs[i-1], y0=W.ys[i-1], dx=W.xs[i]-x0, dy=W.ys[i]-y0, L=dx*dx+dy*dy, t=L?clamp(((qx-x0)*dx+(qy-y0)*dy)/L,0,1):1;
    const x=x0+dx*t, y=y0+dy*t, d=(x-qx)**2+(y-qy)**2; if(d<bd){ bd=d; bx=x; by=y; } }
  return {x:bx,y:by};
}
// its burst blows q away from it (impact in combat.js; dir: away, or for the vehicle it struck, on the way it was going), f of the way from 35% to all of L (f: 1 for a direct hit, falling
// off to 0 at the edge of the splash), along the ground as a blast's knockback goes. Deep Roots holds the Treebuchet where it stands
function blowAway(q,f,L,dir){
  if(f<=0.05||q.sunk||q.air) return;
  if(VEH[q.type].rooted){ tagText(q,'Rooted','#c8ffb0',1.2); return; }
  q.shove={left:L*(0.35+0.65*f)*(VEH[q.type].slide??1),dir};
  if(f>0.3) tagText(q,'Blown!',BLOW_TXT,1.2);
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
// a Gust Ball bursting: a pale pop, whirls of wind tearing off to either side, and the dust it kicks up
function gustHit(x,y,R,splash){
  blastFlash(x,y,R*1.4,'235,240,255',0.14);
  blastPop(x,y,clamp(R*1.4,12,22),{n:8,pal:['#ffffff','#d8dcff','#ffffff'],sharp:0.3});
  for(const d of [-1,1]) tfx('gust',x,y-6,{life:0.7,d,L:splash*1.3,r:splash*0.45});
  blastPuffs(x,y,R,5,{col:dustCol(),r:R*0.6,life:1.1,up:0.2,vx:1.4});
}
// a Gust Ball: a see-through ball of air, streaks of wind spinning round it, and the coil of its loops fading out behind it
function drawGust(pr,ink){
  const tr=pr.trail, n=tr.length, k=8, r=pr.r, x=pr.x, y=pr.y, sp=(pr.whirl?.dir||1)*0.45; // (it spins the way it loops)
  ctx.lineCap='round'; ctx.lineJoin='round';
  for(let j=0;j<n-1;j+=k){ const e=Math.min(n-1,j+k), u=e/(n-1); // the coil in runs of k points, fainter and thinner toward its tail
    ctx.strokeStyle=`rgba(238,242,255,${(0.65*u).toFixed(3)})`; ctx.lineWidth=0.8+3.2*u;
    ctx.beginPath(); ctx.moveTo(tr[j].x,tr[j].y); for(let i=j+1;i<=e;i++) ctx.lineTo(tr[i].x,tr[i].y); ctx.stroke(); }
  ctx.fillStyle='rgba(226,232,255,.4)'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
  ctx.strokeStyle=ink; ctx.globalAlpha=0.35; ctx.lineWidth=OW; ctx.stroke(); ctx.globalAlpha=1;
  for(let i=0;i<3;i++){ const b=pr.age*sp+i*2.09, rr=r*(0.4+0.28*i);
    ctx.strokeStyle=i===2?TONES.lilac.hi:'#ffffff'; ctx.lineWidth=1.6-i*0.3; ctx.beginPath(); ctx.arc(x,y,rr,b,b+2.3); ctx.stroke(); }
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
