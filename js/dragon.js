// The Dragon's fire, and its lava. A Fireball's crater fills with a pool of lava, and so does each of Dragonfire's fireballs (one big,
// with a pool twice as wide, and six small ones fanned round it: volleyOf in combat.js). Lava runs downhill (pouring into any opening it reaches: a crater, a tunnel),
// faster the steeper the ground, until it settles in a hollow as wide as about half of it; a crater dug under it later lets it run on. It stays for the other side's next LAVA_TURNS/2 turns
// (counted at the weather's turn changes, as the stink clouds are) and hurts a vehicle that starts its turn in it, or drives into it,
// hovering ones too (the heat rises), teammates too. A Dragon's own lava never hurts it, another Dragon's less (VEH lavaK).
// Flame Breath is a cone of fire from the jaws (breathStep, breathFire): it reaches out as far as the charge sets, hurting every
// vehicle in it that it can see, hardest up close
'use strict';

// lava: ticks it lasts (two of the other side's turns in a one-on-one), the damage for starting a turn in it and for driving into it
// (once a turn per pool), how far a pool runs at most (it settles long before, unless a slope goes on and on), how fast on the flat and
// how much faster for each unit of slope under it (up to LAVA_STEEP), the widest a pool gets as pools run together
const LAVA_TURNS=4, LAVA_DMG=10, LAVA_IN=5, LAVA_FLOW=2400, LAVA_V=1.4, LAVA_VS=3, LAVA_STEEP=1.5, LAVA_WMAX=420;
const LAVA_BULGE=5; // (drawing: how far a pool's surface may stand above its lower end)
const LAVA_TXT='#ffb15a';
// Flame Breath: how fast its front reaches out, the cone's half angle (radians), its damage at the far end of its full reach
const BREATH_V=16, BREATH_CONE=0.24, BREATH_FAR=12;
let lavas=[], lavaN=0; // live pools: {id,x,y,w,left,owner,flow,a,dying}

function resetLava(){ lavas=[]; }
// a pool w wide where (x, y) meets the ground under it
// (fire: a Fire Salamander's burning patch instead: it doesn't run, and burns with flames: salamander.js)
function addLava(x,y,w,owner,fire){
  const g=surfAt(x,y-12); if(!(g<Infinity)||hazardOn()&&g>=hazardY()-4) return;
  lavas.push({id:++lavaN,x,y:g,w,left:LAVA_TURNS,owner,flow:fire?0:LAVA_FLOW,fire:!!fire,a:0,dying:false,ph:Math.random()*6});
}
// the pool q stands in (at x, y), if any, never its own owner's. pad widens every pool (the computer steers clear by it)
function lavaAt(q,x=q.x,y=q.y,pad=0){
  if(lavaK(q)===0) return null; // (no lava or fire hurts the Fire Salamander)
  const g=surfAt(x,y); if(!(g<Infinity)) return null;
  for(const c of lavas){ if(c.dying||c.owner===q) continue;
    if(Math.abs(x-c.x)>=c.w/2+VEH_BOX[q.type].rx*0.4+pad) continue;
    const s=surfAt(x,c.y-24); if(Math.abs(s-g)<3&&Math.abs(s-c.y)<34) return c; }
  return null;
}
const lavaK=q=>VEH[q.type].lavaK??1;
const lavaDmg=(c,q,n)=>Math.round(n*lavaK(q)*(doubleOn?2:1)*affK(c.owner,q));
// at each turn change (nextTurn, after the stink): pools age, then the lava acts on the vehicle about to move. The banner's news
function lavaTurn(p){
  if(stormTick()) for(const c of lavas){ if(!c.dying&&--c.left<=0) c.dying=true; }
  p.lavaHit=new Set(); // (the pools it has driven into this turn)
  if(p.hp>0){ const c=lavaAt(p); if(c){ p.lavaHit.add(c.id); damage(p,lavaDmg(c,p,LAVA_DMG),LAVA_TXT,undefined,undefined,c.owner); lavaHiss(p.x,c.y); return c.fire?'In the fire':'In the lava'; } }
  return '';
}
// p has driven a step (driveStep): into a pool it wasn't in this turn, it burns
function lavaDrive(p){
  const c=lavaAt(p); if(!c) return;
  const h=p.lavaHit||(p.lavaHit=new Set()); if(h.has(c.id)) return;
  h.add(c.id); damage(p,lavaDmg(c,p,LAVA_IN),LAVA_TXT,undefined,undefined,c.owner); lavaHiss(p.x,c.y);
}
// every frame: pools run downhill along the ground (into any hole they reach), settle, and run together; a pool whose ground is
// blasted away under it drops onto what's below and may run on
function tickLava(dt){
  if(!lavas.length) return;
  const k=Math.min(3,dt*60);
  for(const c of lavas){
    c.a=clamp(c.a+(c.dying?-dt:dt)*1.5,0,1); if(c.dying) continue;
    const g=surfAt(c.x,c.y-6);
    if(!(g<Infinity)||hazardOn()&&g>=hazardY()-4){ c.dying=true; lavaHiss(c.x,c.y); continue; } // nothing under it any more
    if(g>c.y+2){ c.y=g; if(!c.fire) c.flow=Math.max(c.flow,LAVA_FLOW); } // its ground blasted away: it drops, and lava may run on
    else c.y=g;
    if(c.flow<=0) continue;
    // the ground a quarter of its width (4 to 30) to either side: no lower on either than under it, and it's in a hollow that holds it
    const hw=clamp(c.w*0.25,4,30), yl=surfAt(c.x-hw,c.y-6), yr=surfAt(c.x+hw,c.y-6), lo=Math.max(yl<Infinity?yl:-1,yr<Infinity?yr:-1);
    if(lo<=c.y+0.3){ c.flow=0; continue; } // it settles
    const d=(yl<Infinity?yl:-1)>(yr<Infinity?yr:-1)?-1:1, step=(LAVA_V+LAVA_VS*Math.min(LAVA_STEEP,(lo-c.y)/hw))*k, nx=clamp(c.x+d*step,2,WORLD_W-3), ny=surfAt(nx,c.y-6);
    if(!(ny<Infinity)){ c.dying=true; lavaHiss(c.x,c.y); continue; }
    c.x=nx; c.y=ny; c.flow-=step;
  }
  // pools that have settled next to each other run together into one
  for(let i=0;i<lavas.length;i++){ const a=lavas[i]; if(a.dying||a.flow>0) continue;
    for(let j=i+1;j<lavas.length;j++){ const b=lavas[j]; if(b.dying||b.flow>0||a.fire!==b.fire||Math.abs(a.y-b.y)>16||Math.abs(a.x-b.x)>(a.w+b.w)*0.35) continue;
      const w=a.w+b.w; a.x=(a.x*a.w+b.x*b.w)/w; a.w=Math.min(LAVA_WMAX,w*0.85); a.left=Math.max(a.left,b.left); if(a.owner!==b.owner) a.owner=a.left>=b.left?a.owner:b.owner;
      a.y=surfAt(a.x,a.y-12); if(!(a.y<Infinity)) a.dying=true; b.dying=true; b.a=0; } }
  if(lavas.some(c=>c.dying&&c.a<=0)) lavas=lavas.filter(c=>!(c.dying&&c.a<=0));
}

/* ---------- Flame Breath ---------- */
// the flame's front reaching out along the aim, no drop and no wind, until its reach runs out or the ground stops it. Free of effects
// (the computer's simulation flies it too): the front is the shell
function breathStep(pr){
  const B=pr.breath; pr.px=pr.x; pr.py=pr.y;
  B.d=Math.min(B.reach,B.d+BREATH_V); pr.x=B.x0+B.ux*B.d; pr.y=B.y0+B.uy*B.d;
  if(pr.x<0||pr.x>=WORLD_W||pr.y>worldH) return 'out';
  if(solidAt(pr.x,pr.y)){ B.d=Math.max(0,B.d-BREATH_V*0.5); return 'out'; }
  return B.d>=B.reach?'out':'fly';
}
// the fire itself (stepProjectiles): flames pouring out along the cone, and every vehicle the front has reached, inside the cone and
// with a clear line from the jaws, burnt once: from the full damage up close to BREATH_FAR at the end of a full reach
function breathFire(pr){
  const B=pr.breath, o=pr.owner, full=pr.arm.breath;
  for(const q of players){ if(q===o||q.hp<=0||B.hit.has(q)) continue;
    const along=breathReaches(pr,q); if(along<0) continue;
    B.hit.add(q);
    const u=clamp(along/full,0,1), n=pr.dmg+(BREATH_FAR-pr.dmg)*u;
    damage(q,Math.round(n*(doubleOn?2:1)*affK(o,q)),'#ffb15a',B.x0,undefined,o); }
  if(reduceMotion&&pr.age%2) return;
  for(let i=0;i<5;i++){ const a=(Math.random()*2-1)*BREATH_CONE, c=Math.cos(a), s=Math.sin(a), ux=B.ux*c-B.uy*s, uy=B.ux*s+B.uy*c, sp=BREATH_V*(0.55+Math.random()*0.35), d0=Math.random()*14;
    particles.push({x:B.x0+ux*d0,y:B.y0+uy*d0,vx:ux*sp,vy:uy*sp-0.4,life:0.12+B.reach/BREATH_V/60*(0.75+Math.random()*0.4),s:7+Math.random()*6,kind:'flame',c:Math.random()<0.35?'#fff1a0':Math.random()<0.5?'#ffb13a':'#ff6a1a'}); }
  if(pr.age%4===0) effects.push({kind:'smoke',fire:true,x:pr.x,y:pr.y-4,r:5+Math.random()*4,vx:B.ux*0.8,vy:-0.7,life:0.45,max:0.6});
  if(pr.age%3===0) effects.push({kind:'flash',x:pr.x,y:pr.y,r:22,c:'255,150,60',life:0.12,max:0.12});
}
// has the flame's front reached q, inside the cone and with a clear line from the jaws? How far along the cone it is, or -1. Free of
// effects: the computer's simulation asks too, for every vehicle the breath would burn (flySim in ai.js)
function breathReaches(pr,q){
  const B=pr.breath, b=VEH_BOX[q.type], cx=q.x-B.x0, cy=q.y-b.cy-B.y0, along=cx*B.ux+cy*B.uy; if(along<0||along>B.d+b.rx*0.5) return -1;
  const off=Math.abs(cx*B.uy-cy*B.ux); if(off>along*Math.tan(BREATH_CONE)+b.ry*0.8+4) return -1;
  return lineClear(B.x0,B.y0,q.x,q.y-b.cy,b.rx*0.7)?along:-1;
}
// no ground between (x0, y0) and (x1, y1), but for the last skip units (inside the target)
function lineClear(x0,y0,x1,y1,skip){
  const L=Math.hypot(x1-x0,y1-y0), n=Math.ceil(L/5);
  for(let i=1;i<n;i++){ const u=i/n; if(L*(1-u)<skip) break; const x=x0+(x1-x0)*u, y=y0+(y1-y0)*u; if(x>=0&&x<WORLD_W&&solidAt(x,y)) return false; }
  return true;
}

/* ---------- looks ---------- */
// lava meeting something cool: a hiss of steam and a few sparks
function lavaHiss(x,y){
  blastPuffs(x,y-4,8,2,{steam:true,r:5,up:0.8,life:0.9});
  for(let i=0;i<5;i++) particles.push({x:x+(Math.random()*2-1)*6,y:y-2,vx:(Math.random()*2-1)*1.5,vy:-1-Math.random()*2.5,life:0.4+Math.random()*0.3,s:1.5+Math.random()*1.5,kind:'spark',c:'#ffb347'});
}
// the Fireball's blast: fire as the guns' is, but hotter, and a splash of molten rock
function fireballHit(x,y,R){
  explode(x,y,R,false,{flash:1.2,sparks:1.4});
  hitBits('goo',x,y,10,{cs:[TONES.lava.mid,TONES.lava.hi,TONES.lava.lo],sp:6,spread:1,s:[2,4],life:0.9,hard:true,stick:true});
}
// The pools: a glowing skin of lava over the ground, filling the dips it lies in to a level, a dark crust drifting on it in plates,
// bright cracks and bubbles popping. Drawn on the ground, under the vehicles (render.js)
function drawLava(t,glows,ink){
  if(!lavas.length) return;
  const [v0,v1]=viewSpan();
  for(const c of lavas){ if(c.a<=0.01||c.x+c.w/2<v0-20||c.x-c.w/2>v1+20) continue;
    if(c.fire){ drawFirePatch(c,t,glows,ink); continue; } // (salamander.js)
    // its surface: level, a little over its floor, but never more than LAVA_BULGE above the lower of its two ends (lava can't stand much
    // higher than its rim), so on a slope it lies along the ground in a thin skin, deeper only where the ground dips
    const x0=c.x-c.w/2, n=Math.max(4,Math.round(c.w/4)), ss=[], top=[];
    for(let i=0;i<=n;i++){ const s=surfAt(x0+c.w*i/n,c.y-24); ss.push(s<Infinity&&Math.abs(s-c.y)<=34?s:null); }
    const ends=ss.filter(s=>s!==null), lvl=Math.max(c.y-Math.min(14,c.w*0.1),ends.length?Math.max(ends[0],ends[ends.length-1])-LAVA_BULGE:c.y);
    for(let i=0;i<=n;i++){ const x=x0+c.w*i/n, s=ss[i]; if(s===null){ top.push(null); continue; }
      const e=Math.sin(Math.PI*i/n); top.push([x,Math.min(s,lvl+(s-lvl)*(1-e))-2.8*e,s]); }
    ctx.globalAlpha=c.a;
    // runs of columns it covers: a band from its top down past the ground, so it reads as lying in it
    for(let i=0;i<=n;){ if(!top[i]){ i++; continue; } let j=i; while(j+1<=n&&top[j+1]) j++;
      const R=top.slice(i,j+1), band=(dy)=>{ ctx.beginPath(); R.forEach(([x,y],k)=>k?ctx.lineTo(x,y+dy):ctx.moveTo(x,y+dy)); for(let k=R.length-1;k>=0;k--) ctx.lineTo(R[k][0],R[k][2]+3.5); ctx.closePath(); };
      band(-OW); ctx.fillStyle=ink; ctx.fill();
      band(0); ctx.fillStyle=TONES.lava.lo; ctx.fill();
      ctx.save(); band(0); ctx.clip();
      ctx.fillStyle=TONES.lava.mid; ctx.beginPath(); R.forEach(([x,y],k)=>k?ctx.lineTo(x,y+0.6):ctx.moveTo(x,y+0.6)); for(let k=R.length-1;k>=0;k--) ctx.lineTo(R[k][0],Math.min(R[k][2],R[k][1]+5)); ctx.fill();
      ctx.strokeStyle=TONES.lava.hi; ctx.lineWidth=1.2; ctx.beginPath(); R.forEach(([x,y],k)=>k?ctx.lineTo(x,y+0.8):ctx.moveTo(x,y+0.8)); ctx.stroke();
      // crust plates drifting over it
      ctx.fillStyle='rgba(60,22,20,.75)';
      for(let p=0;p<Math.max(1,Math.round(R.length/4));p++){ const u=((sHash(c.id,p)+(reduceMotion?0:t*0.02*(p%2?1:-1)))%1+1)%1, m=Math.floor(u*(R.length-1)), pt=R[m];
        ctx.beginPath(); ctx.ellipse(pt[0],pt[1]+2.2,3+sHash(c.id,p+7)*4,1.3,0,0,7); ctx.fill(); }
      ctx.restore();
      if(!reduceMotion) for(let p=0;p<Math.max(1,Math.round(R.length/6));p++){ const ph=(t*0.6+sHash(c.id,p+30))%1, m=Math.floor(sHash(c.id,p+40)*(R.length-1)), pt=R[m];
        if(ph<0.5){ ctx.fillStyle=TONES.lava.hi; ctx.beginPath(); ctx.arc(pt[0],pt[1]-ph*3,1.2+ph*2.4,0,7); ctx.fill(); } }
      const mid=R[R.length>>1]; glows.push({x:mid[0],y:mid[1],r:Math.max(18,(R[R.length-1][0]-R[0][0])*0.6),c:'255,130,40',a:0.45*c.a*(0.85+0.15*Math.sin(t*2+c.ph))});
      i=j+1; }
    ctx.globalAlpha=1; }
}
