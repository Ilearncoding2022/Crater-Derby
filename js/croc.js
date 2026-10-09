// The Crocodile's shots. Its Water Bomb hops on where it lands (hopOff), a splash and a little damage each hop, and bursts at the end
// of the last. Its Mud Flick muddies what it splashes (muddy): on that vehicle's next turn its aim swings back and forth by itself, and
// it fires at whatever angle the swing is at. Its Death Roll is the crocodile itself, rolling straight ahead along the ground as far as
// the charge sets (lungeStep), hurting and shoving everything it passes, stopping at the edge of a drop, a wall or a Treebuchet.
'use strict';

// Water Bomb: each hop's speed off the ground, a share of the speed it came down at (so a faster landing hops farther, and each hop is
// lower and shorter than the last) up to HOP_VMAX, the angle it leaves at, the damage of a hop's splash and how far past a hull it reaches
const HOP_K=[0.3,0.24,0.18], HOP_VMAX=9.5, HOP_A=55*Math.PI/180, HOP_DMG=6, HOP_R=30;
// Death Roll: how fast it rolls, how high its middle rides over its rest y, the least distance it rolls, and how far it shoves
const LUNGE_V=6, LUNGE_CY=10, LUNGE_MIN=50, LUNGE_SHOVE=40;
// Mud: the muddied aim's sweep, one way across the vehicle's whole aim range, in seconds; and how far off the computer's aim goes
const MUD_SWEEP=0.8, MUD_AI=12;
const MUD_TXT='#d9b58a';

/* ---------- Water Bomb ---------- */
// bounced back up off the ground (or a hull: top, the y it leaves from) on along the way it was going. Free of effects, so the computer's
// simulation runs it too; pr.hopNow tells stepProjectiles to splash
function hopOff(pr,top){
  const s=Math.hypot(pr.vx,pr.vy), i=pr.arm.hops-pr.hopsLeft, v=Math.min(HOP_VMAX,s*HOP_K[Math.min(i,HOP_K.length-1)]), d=Math.sign(pr.vx)||pr.owner.facing;
  pr.hopsLeft--; pr.landed=true; pr.vx=d*v*Math.cos(HOP_A); pr.vy=-v*Math.sin(HOP_A);
  pr.y=(top??surfAt(pr.x,pr.y))-3; pr.hopNow=true;
}
// a hop's splash: HOP_DMG to every vehicle within HOP_R of it (direct: the one it bounced off), double once double damage is on
function waterHop(pr,direct){
  for(const q of players){ if(q.hp<=0) continue;
    const d=q===direct?0:Math.max(0,Math.hypot(pr.x-q.x,pr.y-q.y)-12); if(d>HOP_R) continue;
    damage(q,Math.round(HOP_DMG*(doubleOn?2:1)*affK(pr.owner,q)),'#bfe9ff',pr.x,undefined,pr.owner); }
  hopSplash(pr.x,pr.y);
}

/* ---------- Mud Flick ---------- */
// soaked by mud (not through a shield): its next turn it aims muddied
function muddy(q){
  if(q.hp<=0) return;
  if(!q.mud) tagText(q,'Muddied',MUD_TXT,1.4);
  q.mud=true;
}
// the muddied aim at time t (seconds into the turn): back and forth across the whole range, MUD_SWEEP a way
function mudAim(p,t){
  const [mn,mx]=aimRange(p.type,armOf(p)), u=(t/MUD_SWEEP)%2;
  return mn+(mx-mn)*(u<1?u:2-u);
}

/* ---------- Death Roll ---------- */
// the crocodile rolling on: pr is where its middle is (its owner follows it: stepProjectiles), along the ground the way it faces, until
// the charge's distance runs out, or ahead of it the ground drops away, rises like a wall, or the world ends. Free of effects, so the
// computer's simulation runs it too ('out' when it stops; it hits whatever it touches on the way)
function lungeStep(pr){
  if(pr.lunge.curl) return curlStep(pr); // the Dung Beetle's Shell Roll (dung.js)
  const L=pr.lunge; pr.px=pr.x; pr.py=pr.y;
  if(L.left<=0) return 'out';
  const o={type:pr.owner.type,y:pr.y+LUNGE_CY}, step=Math.min(LUNGE_V,L.left), nx=clamp(pr.x+L.dir*step,20,WORLD_W-20), ny=restY(o,nx);
  if(nx===pr.x||!(ny<Infinity)||ny-o.y>FALL_STEP||ny<o.y-step*1.5-2||hazardOn()&&ny+8>=hazardY()-4){ L.left=0; return 'out'; }
  pr.x=nx; pr.y=ny-LUNGE_CY; L.left-=step; pr.vx=L.dir*step; pr.vy=0;
  return 'fly';
}
// what the roll does as it goes: its owner rides along, rolling over and over, and each vehicle it reaches takes its hit once and is
// shoved on ahead of it (Deep Roots holds the Treebuchet, and the roll stops there)
function lungeHits(pr){
  if(pr.lunge.curl){ curlHits(pr); return; }
  const L=pr.lunge, o=pr.owner, ob=VEH_BOX[o.type];
  o.odo=(o.odo||0)+(pr.x-o.x); o.x=pr.x; o.y=pr.y+LUNGE_CY; o.spinA=(o.spinA||0)+Math.abs(pr.x-pr.px)*0.09;
  if(pr.age%3===0){ const bx=o.x-L.dir*ob.rx*0.6; groundPuff(bx,surfAt(bx,o.y+4),2); }
  for(const q of players){ if(q===o||q.hp<=0||q.sunk||L.hit.has(q)) continue;
    const b=VEH_BOX[q.type]; if(Math.abs(q.x-pr.x)>b.rx+ob.rx*0.55||Math.abs(q.y-b.cy-pr.y)>b.ry+20) continue;
    L.hit.add(q);
    damage(q,Math.round(pr.dmg*(doubleOn?2:1)*affK(o,q)),'#ffe08a',pr.x,undefined,o);
    rollHit((q.x+pr.x)/2,q.y-b.cy*0.6); shake=Math.max(shake,reduceMotion?0:6); cam.hitX=q.x;
    if(VEH[q.type].rooted){ tagText(q,'Rooted','#c8ffb0',1.2); L.left=0; }
    else if(!q.air) q.shove={left:LUNGE_SHOVE*(VEH[q.type].slide??1),dir:L.dir}; }
}
// the roll is over: the crocodile settles where it stopped
function lungeEnd(pr){
  if(pr.lunge.curl){ curlEnd(pr); return; }
  const o=pr.owner; o.towed=false; o.spinA=0; cam.hitX=o.x;
  const gy=restY(o); if(gy<Infinity&&Math.abs(gy-o.y)<FALL_STEP) o.y=gy;
  settle();
}

/* ---------- the computer ---------- */
// would a Death Roll from p reach tgt (nothing in the way to stop it first): the roll it needs, as a power, or null
function lungeFor(p,tgt){
  const A=ARMS[p.type].find(a=>a.lunge&&!a.curl); if(!A||!tgt) return null;
  const d=Math.abs(tgt.x-p.x)-VEH_BOX[tgt.type].rx*0.5; if(d>A.lunge) return null;
  return clamp(Math.ceil((d+20-LUNGE_MIN)/(A.lunge-LUNGE_MIN)*100),3,100);
}

/* ---------- looks ---------- */
// a hop: a small splash of water and spray, no hole
function hopSplash(x,y){
  blastFlash(x,y,20,'170,225,255',0.18,0.02);
  blastRing(x,y,26,'200,240,255',0.02);
  hitSpray(x,y,12,[TONES.water.hi,TONES.water.mid,'#ffffff'],6,0.8,-Math.PI/2,[1.3,2.8]);
}
// a ball of mud splatting: brown splash, clods that stick, a splat on the ground
function mudHit(x,y,R){
  const g=surfAt(x,y-8), on=g<Infinity&&g-y<R*1.5+8;
  if(on) hfx('splat',x,g,{life:4,mud:true,blobs:Array.from({length:6},(_,i)=>({dx:(i?(Math.random()*2-1)*R*0.9:0),r:R*(i?0.22+Math.random()*0.18:0.45)}))});
  blastPop(x,y,clamp(R*0.7,10,20),{n:7,pal:['#e9d6b4','#7a5a37','#f3e6cc'],sharp:0.6});
  blastRing(x,y,R*1.8,'214,190,150');
  hitBits('goo',x,y,12,{cs:[TONES.mud.mid,TONES.mud.lo,TONES.mud.hi],sp:5,spread:1.2,s:[2,4],life:1.1,hard:true,stick:true});
  blastPuffs(x,y,R,2,{col:['#cdb38c','#8a6a46'],r:R*0.4,life:1});
}
// the Death Roll's thump on a vehicle it rolls into
function rollHit(x,y){
  blastPop(x,y,14,{n:7,pal:['#ffffff','#d6e2b0','#ffffff'],sharp:0.5});
  blastRing(x,y,40,'230,236,210');
  hitSpray(x,y,10,[TONES.water.hi,TONES.water.mid,'#ffffff'],5,1,-Math.PI/2,[1.4,3]);
  blastPuffs(x,y,14,3,{col:dustCol(),r:6,life:0.8});
}
// a muddied vehicle: brown splats over it, and drips
function drawMud(q,t,ink){
  const b=VEH_BOX[q.type], y=q.y-b.cy;
  for(let i=0;i<4;i++){ const x=q.x+(sHash(q.id,i)*2-1)*b.rx*0.6, yy=y+(sHash(q.id,i+5)*2-1)*b.ry*0.4, r=2.4+sHash(q.id,i+9)*2.2;
    ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(x,yy,r+OW*0.7,r*0.8+OW*0.7,i,0,7); ctx.fill();
    ctx.fillStyle=TONES.mud.mid; ctx.beginPath(); ctx.ellipse(x,yy,r,r*0.8,i,0,7); ctx.fill();
    ctx.fillStyle=TONES.mud.hi; ctx.beginPath(); ctx.ellipse(x-r*0.3,yy-r*0.3,r*0.35,r*0.25,i,0,7); ctx.fill();
    const ph=reduceMotion?0.5:((t*0.7+sHash(q.id,i+20))%1); if(ph<0.8){ const dy=yy+r*0.6+ph*10;
      ctx.fillStyle=TONES.mud.lo; ctx.beginPath(); ctx.arc(x,dy,1.1*(1-ph*0.5),0,7); ctx.fill(); } }
}
