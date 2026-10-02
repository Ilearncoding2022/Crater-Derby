// Diamonds: gems set into the ground when a map is made (placeDiamonds, from genTerrain), a few to a map (more on wider ones), most
// buried where only a blast will uncover them, some poking out of the surface, none near a start point. Each is part of the ground
// (its columns' runs), so vehicles drive and sit on it and shells meet it as ground, but nothing breaks it: carve() puts it back
// after every blast (keepDiamonds), and ground left hanging from it doesn't fall (collapse). A shell that meets one bounces off it
// DIAMOND_KICK times as fast as it came, even one that goes off on ground, DIAMOND_MAX times; the next time it touches a diamond
// it goes off there, whatever it is (even one that bounces off ground). One shows once anything round it is open air (shown)
'use strict';

const DIAMOND_KICK=0.75, DIAMOND_MAX=1, DIAMOND_CLEAR=150; // the bounce's speed against the speed it came in; bounces off diamonds per shell; how far its edge keeps from a start point
const DIAMOND_R=14.5, DIAMOND_K=[3,6]; // a diamond's half width: DIAMOND_R times anything in DIAMOND_K
let diamonds=[];
// the stone side on, r its half width: a flat table on top, the crown sloping out to the girdle, the pavilion down to a point
const GEM=[[-0.55,-0.62],[0.55,-0.62],[1,-0.18],[0,1],[-1,-0.18]];
function gemFit(d){ // its outline in the world, and how far across it reaches
  const c=Math.cos(d.rot), s=Math.sin(d.rot);
  d.pts=GEM.map(([u,v])=>[d.x+(u*c-v*s)*d.r,d.y+(u*s+v*c)*d.r]);
  d.x0=Math.min(...d.pts.map(p=>p[0])); d.x1=Math.max(...d.pts.map(p=>p[0]));
}
// where column x crosses it: [top, bottom], or null
function gemSpan(d,x){
  const P=d.pts; let lo=Infinity, hi=-Infinity;
  for(let i=0;i<P.length;i++){ const [x1,y1]=P[i], [x2,y2]=P[(i+1)%P.length]; if(x<Math.min(x1,x2)||x>Math.max(x1,x2)) continue;
    if(x1===x2){ lo=Math.min(lo,y1,y2); hi=Math.max(hi,y1,y2); continue; }
    const y=y1+(y2-y1)*(x-x1)/(x2-x1); lo=Math.min(lo,y); hi=Math.max(hi,y); }
  return lo<hi?[lo,hi]:null;
}
// makes a..b in column x solid, joining any runs it meets (the joined run keeps the top, and the heap and generated top, of the
// highest run in it; the diamond's own top has neither)
function fillSpan(x,a,b){
  const c=cols[x], rs=[]; let t=a, bt=b, p=0, t0=NaN;
  for(let k=0;k<c.length;k+=RS){ const rt=c[k], rb=c[k+1];
    if(rt<=a&&rb>=b) return; // already solid all through
    if(rb<t||rt>bt){ rs.push(c.slice(k,k+RS)); continue; }
    if(rt<t){ t=rt; p=c[k+2]; t0=c[k+3]; } bt=Math.max(bt,rb); }
  rs.push([t,bt,p,t0]); rs.sort((u,v)=>u[0]-v[0]); c.length=0; for(const r of rs) c.push(...r); syncCol(x);
}
// puts every diamond back into columns x0..x1 (after a blast, or once the map's ground is laid)
function keepDiamonds(x0,x1){
  for(const d of diamonds){ if(d.x1<x0||d.x0>x1) continue;
    for(let x=Math.max(x0,Math.ceil(d.x0));x<=Math.min(x1,Math.floor(d.x1));x++){ const s=gemSpan(d,x); if(s) fillSpan(x,s[0],s[1]); } }
}
// does run t..b in column x hold a diamond (so it never falls)
function gemInRun(x,t,b){ for(const d of diamonds){ if(x<d.x0||x>d.x1) continue; const s=gemSpan(d,x); if(s&&s[0]<b&&s[1]>t) return true; } return false; }
// the diamond at (x,y), within a little, or null
function diamondAt(x,y){
  for(const d of diamonds){ if(x<d.x0-2||x>d.x1+2) continue; const s=gemSpan(d,clamp(x,d.x0,d.x1)); if(s&&y>=s[0]-2&&y<=s[1]+2) return d; }
  return null;
}
// the outward normal of d's side nearest (x,y)
function gemNormal(d,x,y){
  const P=d.pts; let best=Infinity, n=[0,-1];
  for(let i=0;i<P.length;i++){ const [x1,y1]=P[i], [x2,y2]=P[(i+1)%P.length], ex=x2-x1, ey=y2-y1, L=Math.hypot(ex,ey);
    const u=clamp(((x-x1)*ex+(y-y1)*ey)/(L*L),0,1), dd=Math.hypot(x-x1-ex*u,y-y1-ey*u);
    if(dd<best){ best=dd; let nx=ey/L, ny=-ex/L; if(nx*(x1+ex/2-d.x)+ny*(y1+ey/2-d.y)<0){ nx=-nx; ny=-ny; } n=[nx,ny]; } }
  return n;
}
// shell pr met diamond d coming from (fx,fy), its last clear point: if it has bounces off diamonds left, it bounces off the side it
// met, DIAMOND_KICK times as fast ('fly'); with none left it goes off there ('hit'). '' for no diamond, the frog leaping (it's the
// vehicle, not a shell) or a tongue (it only lashes): those meet it as ground
function gemBounce(pr,d,fx,fy){
  if(!d||pr.arm.leap&&!pr.froglet||pr.arm.tongue) return '';
  if((pr.gems||0)>=DIAMOND_MAX) return 'hit';
  const [nx,ny]=gemNormal(d,fx,fy), dot=pr.vx*nx+pr.vy*ny; let vx=pr.vx, vy=pr.vy;
  if(dot<0){ vx-=2*dot*nx; vy-=2*dot*ny; }
  pr.vx=vx*DIAMOND_KICK; pr.vy=vy*DIAMOND_KICK; pr.x=fx; pr.y=fy; pr.gems=(pr.gems||0)+1; pr.gemHit=true;
  return 'fly';
}
// is it out in the open anywhere: a little way out from any point of its outline is open air
function gemOpen(d){
  const P=d.pts;
  for(let i=0;i<P.length;i++){ const [x1,y1]=P[i], [x2,y2]=P[(i+1)%P.length];
    for(let f=0;f<1;f+=0.125){ const x=x1+(x2-x1)*f, y=y1+(y2-y1)*f, ox=x-d.x, oy=y-d.y, l=Math.hypot(ox,oy)||1, sx=x+ox/l*3, sy=y+oy/l*3;
      if(sx<0||sx>=WORLD_W||!solidAt(sx,sy)) return true; } }
  return false;
}
function revealDiamonds(cx,R){ for(const d of diamonds) if(!d.shown&&d.x1>cx-R-8&&d.x0<cx+R+8) d.shown=gemOpen(d); }
// A new map's diamonds (once its ground is in the columns): spots across it away from the start points xs, each in the topmost
// ground there, and clear of each other. Buried: its top 14 or more under the surface, its bottom clear of the ground's underside;
// poking out: about a third of it above the surface, and on ground too thin to hold it (a floating island) out of the underside too
function placeDiamonds(xs){
  diamonds=[]; const want=clamp(Math.round(WORLD_W/700),4,8), floor=terra.hazard?worldH-HAZ_D-4:worldH-14;
  for(let tries=0;diamonds.length<want&&tries<300;tries++){
    const r=DIAMOND_R*(DIAMOND_K[0]+Math.random()*(DIAMOND_K[1]-DIAMOND_K[0])), x=Math.round(r+60+Math.random()*(WORLD_W-2*r-120));
    if(xs.some(s=>Math.abs(s-x)<DIAMOND_CLEAR+r)) continue;
    const c=cols[x]; if(!c.length) continue;
    const t=c[0], b=Math.min(c[1],floor), poke=Math.random()<0.3;
    let y;
    if(poke){ y=t+r*0.25; if(b-t<r*0.8) continue; }
    else { const lo=t+r*0.62+14, room=b-8-r-lo; if(room<0) continue; y=lo+Math.random()*Math.min(70,room); }
    if(y+r>floor||diamonds.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r+40)) continue;
    const d={x,y,r,rot:(Math.random()-0.5)*(poke?0.4:0.8),ph:Math.random()*6,shown:false}; gemFit(d); diamonds.push(d);
  }
  keepDiamonds(0,WORLD_W-1);
  for(const d of diamonds) d.shown=gemOpen(d);
}
// a shell bouncing off one: a glint of sparks and a ring
function gemSpark(x,y){
  for(let i=0;i<10;i++){ const a=Math.random()*6.283, s=1+Math.random()*2.5; particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.3+Math.random()*0.2,s:1.8,kind:'spark',c:i%2?'#ffffff':'#bfefff'}); }
  effects.push({kind:'ring',x,y,r:16,col:'#dff6ff',life:0.35,max:0.35});
}
// Drawn like the vehicles: a brilliant cut seen side on (a crown of seven facets over a thin girdle band, a pavilion of four long ones
// down to the point), each facet in its own tone for the way it faces the sun (mirrored when the sun is on the other side, so the side
// toward it is lit and the far side shaded), with a lit band along its top and a shadow along its bottom, thin ink lines between the
// facets, white glints, sparkles and faint streaks of light inside, and a glint that comes and goes. In the stone's own frame:
// x across its half width, y down, the girdle at GIRDLE
const GIRDLE=-0.18, TABLE=-0.62, GEM_TONE={hi:'#f4fdff',mid:'#a9e3f6',lo:'#5aaad6',dk:'#3a7fb8'};
const GEM_CROWN=[[[-1,GIRDLE],[-0.55,TABLE],[-0.5,GIRDLE]],[[-0.55,TABLE],[-0.5,GIRDLE],[-0.18,TABLE]],[[-0.5,GIRDLE],[-0.18,TABLE],[0,GIRDLE]],
  [[-0.18,TABLE],[0,GIRDLE],[0.18,TABLE]],[[0,GIRDLE],[0.18,TABLE],[0.5,GIRDLE]],[[0.18,TABLE],[0.5,GIRDLE],[0.55,TABLE]],[[0.5,GIRDLE],[0.55,TABLE],[1,GIRDLE]]];
const GEM_PAV=[[[-1,GIRDLE],[-0.5,GIRDLE],[0,1]],[[-0.5,GIRDLE],[0,GIRDLE],[0,1]],[[0,GIRDLE],[0.5,GIRDLE],[0,1]],[[0.5,GIRDLE],[1,GIRDLE],[0,1]]];
// tones with the sun on the left (left to right)
const GEM_CROWN_T=['hi','mid','hi','mid','lo','mid','lo'], GEM_PAV_T=['mid','lo','hi','dk'];
function drawDiamonds(t,ink,v0,v1){
  for(const d of diamonds){ if(!d.shown||d.x1<v0-4||d.x0>v1+4) continue;
    const sun=Math.sign(SUN.x-d.x)||1, w=1/d.r; // w: one world unit in the stone's frame
    ctx.save(); ctx.translate(d.x,d.y); ctx.rotate(d.rot); ctx.scale(d.r,d.r); ctx.lineJoin='round'; ctx.lineCap='round';
    const path=pts=>{ const P=new Path2D(); pts.forEach((p,k)=>k?P.lineTo(p[0],p[1]):P.moveTo(p[0],p[1])); P.closePath(); return P; };
    const out=path(GEM);
    ctx.strokeStyle=ink; ctx.lineWidth=OW*2*w; ctx.stroke(out); // outline: the fills cover its inner half
    ctx.save(); ctx.clip(out);
    // each facet: its tone, a lit band along its top, a shadow along its bottom
    const facet=(pts,tone)=>{ const P=path(pts), ys=pts.map(p=>p[1]), y0=Math.min(...ys), h=Math.max(...ys)-y0;
      ctx.fillStyle=GEM_TONE[tone]; ctx.fill(P);
      ctx.save(); ctx.clip(P); ctx.globalAlpha=0.45; ctx.fillStyle=GEM_TONE.hi; ctx.fillRect(-1.2,y0-0.05,2.4,h*0.26+0.05);
      ctx.globalAlpha=0.3; ctx.fillStyle=tone==='dk'?'#24507e':GEM_TONE.lo; ctx.fillRect(-1.2,y0+h*0.62,2.4,h); ctx.restore(); ctx.globalAlpha=1; return P; };
    const mirror=pts=>sun<0?pts:pts.map(([x,y])=>[-x,y]); // (the facets are symmetric: mirroring swaps which gets which tone)
    const faces=[];
    GEM_CROWN.forEach((f,i)=>faces.push(facet(mirror(f),GEM_CROWN_T[i])));
    GEM_PAV.forEach((f,i)=>faces.push(facet(mirror(f),GEM_PAV_T[i])));
    ctx.fillStyle=GEM_TONE.lo; ctx.globalAlpha=0.55; ctx.fillRect(-1.1,GIRDLE,2.2,0.08); ctx.globalAlpha=1; // the girdle
    // light caught inside: faint streaks, and sparkles strewn through it (the same for each stone, from its ph)
    let r=Math.floor(d.ph*1e5)+7; const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
    ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.2*w; ctx.globalAlpha=0.35; ctx.beginPath();
    for(let k=0;k<3;k++){ const x=-0.6+rnd()*1.0, y=-0.05+rnd()*0.3; ctx.moveTo(x,y); ctx.lineTo(x+0.18+rnd()*0.12,y+0.35+rnd()*0.2); } ctx.stroke();
    ctx.fillStyle='#ffffff';
    for(let k=0;k<14;k++){ const x=-0.85+rnd()*1.7, y=TABLE+0.05+rnd()*1.3, rr=(0.9+rnd()*1.3)*w; ctx.globalAlpha=0.45+rnd()*0.45; ctx.beginPath(); ctx.ellipse(x,y,rr*1.4,rr,rnd()*3,0,7); ctx.fill(); }
    ctx.globalAlpha=1;
    // thin ink lines between the facets
    ctx.strokeStyle=ink; ctx.lineWidth=OW*0.7*w; for(const P of faces) ctx.stroke(P);
    ctx.beginPath(); ctx.moveTo(-1,GIRDLE+0.08); ctx.lineTo(1,GIRDLE+0.08); ctx.stroke();
    // white glints on the crown, toward the sun
    ctx.fillStyle='rgba(255,255,255,.9)';
    for(const [x,y,l,a] of [[-0.72,-0.36,0.2,-0.75],[-0.36,-0.5,0.12,-0.75]]){ ctx.save(); ctx.translate(sun>0?-x:x,y); ctx.rotate(sun>0?-a:a); ctx.beginPath(); ctx.roundRect(-l/2,-2*w,l,4*w,2*w); ctx.fill(); ctx.restore(); }
    ctx.restore(); // (the clip)
    // the glint that comes and goes, over the outline
    const k=reduceMotion?0.6:Math.max(0,Math.sin(t*1.7+d.ph)); if(k>0.05){ const x=sun>0?0.32:-0.32, y=-0.42, L=0.42*k;
      ctx.fillStyle='#ffffff'; ctx.globalAlpha=k; ctx.beginPath(); ctx.moveTo(x,y-L); ctx.lineTo(x+L*0.16,y-L*0.16); ctx.lineTo(x+L,y); ctx.lineTo(x+L*0.16,y+L*0.16);
      ctx.lineTo(x,y+L); ctx.lineTo(x-L*0.16,y+L*0.16); ctx.lineTo(x-L,y); ctx.lineTo(x-L*0.16,y-L*0.16); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1; }
    ctx.restore();
  }
}
