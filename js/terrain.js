// Destructible ground: generation, height lookup, crater carving, debris heaps and the cached terrain painting (with sunlit slopes)
'use strict';

let terrainCv=null, terrainDirty=true, terrainSeed=12345;
let ground0=null, craters=[]; // the surface as generated (the top layer survives where ground still matches it), and hits so far
let pile=null, lastDug=0; // loose debris heaped on each column, and the area the latest crater dug out (its chunks share part of it)
const PILE_MAX=13, SPOIL=0.24; // tallest heap of loose debris, and the share of a crater's area its chunks put back

/* ---------- terrain ---------- */
function genTerrain(){
  const r=$('#stage').getBoundingClientRect(); worldH=r.height/scale;
  ground=new Float32Array(WORLD_W);
  const base=worldH*0.66;
  const waves=[];
  for(let i=0;i<4;i++) waves.push({a:worldH*(0.04+Math.random()*0.07)/(i*0.5+1), k:Math.PI*2/(160+Math.random()*420), p:Math.random()*Math.PI*2});
  for(let x=0;x<WORLD_W;x++){
    let y=base; for(const w of waves) y+=Math.sin(x*w.k+w.p)*w.a;
    ground[x]=clamp(y, worldH*0.34, worldH-24);
  }
  ground0=ground.slice(); pile=new Float32Array(WORLD_W); craters=[];
  terrainSeed=Math.floor(Math.random()*2e9)+1;
  buildScene();
}
function gAt(x){ return ground[clamp(Math.round(x),0,WORLD_W-1)]; }
function carve(cx,cy,R){
  const x0=Math.max(0,Math.floor(cx-R)), x1=Math.min(WORLD_W-1,Math.ceil(cx+R));
  lastDug=0;
  for(let x=x0;x<=x1;x++){
    const dx=x-cx; const d=Math.sqrt(Math.max(0,R*R-dx*dx));
    if(ground[x]<cy+d){ const g=ground[x]; ground[x]=Math.min(worldH-12, cy+d); const dd=Math.max(0,ground[x]-g); lastDug+=dd; pile[x]=Math.max(0,pile[x]-dd); } // loose debris goes first
  }
  craters.push({x:cx,y:cy,r:R}); if(soilCv&&soilKey) scorch(soilCv.getContext('2d'),cx,cy,R);
  terrainDirty=true;
}
// Shares the latest crater's spoil among its flying chunks, by size and by how near the rim each should land (a ballistic
// guess on flat ground), so most of it heaps just outside the rim. Far-flung ones get too little to count and fade as before.
function spreadDebris(list,R){
  if(!pile||!lastDug||!list.length) return;
  const wt=list.map(q=>{ const t=Math.max(0,-q.vy)/0.16, d=Math.abs(q.vx*t+wind*0.001*t*t)/R; return q.s*Math.exp(-(((d-1.4)/0.9)**2)); }), sum=wt.reduce((a,b)=>a+b,0)||1;
  list.forEach((q,i)=>{ const a=lastDug*SPOIL*wt[i]/sum; if(a>=1.5) q.dep=a; });
  lastDug=0;
}
// a chunk landed at x: heap about area a on the ground in a smooth mound that levels off at PILE_MAX, and lift any vehicle on it
function deposit(x,a,s){
  const w=4+s*0.9, h=a/w, top=worldH*0.2, x0=Math.max(0,Math.ceil(x-w)), x1=Math.min(WORLD_W-1,Math.floor(x+w));
  for(let i=x0;i<=x1;i++){ const add=Math.min((PILE_MAX-pile[i])*(1-Math.exp(-h*0.5*(1+Math.cos(Math.PI*(i-x)/w))/PILE_MAX)), ground[i]-top); if(add>0){ ground[i]-=add; pile[i]+=add; } }
  for(const q of players){ const ny=gAt(q.x)-8; if(Math.abs(q.x-x)<=w+1 && ny<q.y) q.y=ny; }
  pileDirty=true;
}
function debrisAirborne(){ return particles.some(q=>q.dep); }
// heaps repaint the terrain at most every 4th frame while chunks rain down (the heightmap itself is always current), and at once after the last lands
let pileDirty=false, pileHold=0;
function flushPile(){ if(pileHold>0) pileHold--; if(pileDirty&&(!pileHold||!debrisAirborne())){ pileDirty=false; pileHold=4; terrainDirty=true; } }
// Flat soil strata, speckles (plus pebbles and crystals in Slate crater) and crater scorch marks, painted once per map
// and size. Craters only reshape the clip, so repainting after a hit is one image copy plus the top-layer strokes.
let soilCv=null, soilKey='';
function paintSoil(w,h){
  if(!soilCv) soilCv=document.createElement('canvas');
  soilCv.width=w; soilCv.height=h;
  const c=soilCv.getContext('2d'); c.setTransform(dpr*scale,0,0,dpr*scale,0,0);
  const B=SCENE.biome, P=B.soil, ink=inkColor();
  let r=terrainSeed;
  const rnd=()=>{ r=(r*16807)%2147483647; return r/2147483647; };
  const g0=x=>ground0[clamp(x|0,0,WORLD_W-1)];
  c.fillStyle=P.base; c.fillRect(0,0,WORLD_W,worldH);
  // strata follow the surface as generated, in hard-edged bands
  [[34,P.mid,0.03],[92,P.deep,0.018],[190,mixHex(P.deep,'#10121e',0.25),0.012]].forEach(([off,col,k])=>{
    c.fillStyle=col; c.beginPath(); c.moveTo(0,worldH);
    for(let x=0;x<=WORLD_W;x+=4) c.lineTo(x,g0(x)+off+Math.sin(x*k)*9+Math.sin(x*k*2.7)*4);
    c.lineTo(WORLD_W,worldH); c.fill();
  });
  // speckle clusters, as many as the soil area needs
  let area=0; for(let x=0;x<WORLD_W;x+=8) area+=(worldH-g0(x))*8;
  const nClusters=Math.round(area/2000);
  for(let i=0;i<nClusters;i++){ const cx=rnd()*WORLD_W, cy=g0(cx)+14+rnd()*(worldH-g0(cx));
    for(let j=0;j<14;j++){ const x=cx+(rnd()*2-1)*26, y=cy+(rnd()*2-1)*14; if(y<g0(x)+10) continue;
      c.fillStyle=rnd()<0.28?P.speckLight:P.speck; c.beginPath(); c.ellipse(x,y,0.9+rnd()*1.6,0.7+rnd()*1.1,rnd()*3,0,7); c.fill(); } }
  if(B.rocks){
    c.lineJoin='round';
    for(let i=0;i<Math.round(area/2600);i++){ const x=rnd()*WORLD_W, y=g0(x)+18+rnd()*(worldH-g0(x)-10), rad=2.6+rnd()*4.2, pts=[];
      for(let k=0;k<6;k++){ const a=k/6*6.283+rnd()*0.5; pts.push([x+Math.cos(a)*rad*(0.8+rnd()*0.35),y+Math.sin(a)*rad*0.72*(0.8+rnd()*0.35)]); }
      const pp=new Path2D(); pts.forEach((p,k)=>k?pp.lineTo(p[0],p[1]):pp.moveTo(p[0],p[1])); pp.closePath();
      c.strokeStyle=ink; c.lineWidth=1.4; c.stroke(pp); c.fillStyle=P.mid; c.fill(pp);
      c.save(); c.clip(pp); c.fillStyle=P.speckLight; c.beginPath(); c.ellipse(x-rad*0.25,y-rad*0.45,rad*0.8,rad*0.45,0,0,7); c.fill(); c.restore(); }
    for(let i=0;i<Math.max(3,Math.round(area/20000));i++){ const x=60+rnd()*(WORLD_W-120), y=g0(x)+45+rnd()*Math.max(10,worldH-g0(x)-60);
      for(let k=0;k<4;k++) shard(c,x+(k-1.5)*6,y,8+rnd()*12,3+rnd()*2.4,-1.57+(k-1.5)*0.38+(rnd()-0.5)*0.2,B.crystal,ink); }
  }
  for(const cr of craters) scorch(c,cr.x,cr.y,cr.r);
}
function shard(c,x,y,len,w,a,C,ink){ // one faceted crystal
  const ux=Math.cos(a), uy=Math.sin(a), P=(s,t)=>[x+ux*s-uy*t,y+uy*s+ux*t];
  const path=new Path2D(); [P(0,-w),P(len*0.75,-w),P(len,0),P(len*0.75,w),P(0,w)].forEach((p,k)=>k?path.lineTo(p[0],p[1]):path.moveTo(p[0],p[1])); path.closePath();
  c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=1.6; c.stroke(path); c.fillStyle=C.mid; c.fill(path);
  const face=(pts,col)=>{ c.fillStyle=col; c.beginPath(); pts.forEach((p,k)=>k?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.fill(); };
  face([P(0,-w),P(len*0.75,-w),P(len,0),P(0,0)],C.hi); face([P(0,w*0.2),P(len*0.3,w),P(0,w)],C.lo);
  const gl=P(len*0.55,-w*0.45); c.fillStyle='#fff'; c.beginPath(); c.ellipse(gl[0],gl[1],1.1,0.6,a,0,7); c.fill();
}
function scorch(c,x,y,R){ // burnt soil around a crater; the carved part hides the middle
  c.fillStyle=SCENE.biome.scorch; c.globalAlpha=0.55; c.beginPath(); c.arc(x,y,R+9,0,7); c.fill();
  c.globalAlpha=0.6; c.beginPath(); c.arc(x,y,R+4,0,7); c.fill(); c.globalAlpha=1;
  for(let i=0;i<14;i++){ const a=i*2.4+x, d=R+6+((i*37+x)%10); c.beginPath(); c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,1+(i%3)*0.8,0,7); c.fill(); }
}
function paintTerrain(){
  if(!terrainCv){ terrainCv=document.createElement('canvas'); }
  const w=Math.round(WORLD_W*dpr*scale), h=Math.round(worldH*dpr*scale);
  if(terrainCv.width!==w||terrainCv.height!==h){ terrainCv.width=w; terrainCv.height=h; } // resizing reallocates, so only when needed
  const c=terrainCv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,w,h); c.setTransform(dpr*scale,0,0,dpr*scale,0,0);
  const key=terrainSeed+':'+w+'x'+h+':'+worldH.toFixed(1);
  if(key!==soilKey){ paintSoil(w,h); soilKey=key; }
  const B=SCENE.biome, T=SCENE.time;
  c.beginPath(); c.moveTo(0,worldH+10);
  for(let x=0;x<WORLD_W;x+=2) c.lineTo(x,ground[x]); c.lineTo(WORLD_W-1,ground[WORLD_W-1]); c.lineTo(WORLD_W,worldH+10); c.closePath();
  c.save(); c.clip();
  c.drawImage(soilCv,0,0,WORLD_W,worldH);
  c.lineJoin='round'; c.lineCap='round';
  // sunlit and shaded slopes: cel steps along the surface (L), a cool band under slopes turned from the sun, faint by moonlight
  const L=sunSteps(), nt=T.moon?0.4:1, P=B.soil, shade=mixHex(P.deep,'#1c2350',0.4), lit=(a,k)=>mixHex(a,'#fff4d6',k);
  const band=(a,b)=>{ c.fillStyle=shade; c.globalAlpha=0.36*nt; shadeSteps(c,a,b,L,-1,22); shadeSteps(c,a,b,L,-2,12); c.globalAlpha=1; };
  // freshly dug ground gets a dark rim; untouched ground keeps its top layer, in flat bands, with drips
  for(const [a,b] of surfaceRuns(1)){ band(a,b); c.strokeStyle=P.deep; c.lineWidth=7; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.strokeStyle=mixHex(P.base,P.speckLight,0.5); c.lineWidth=4; strokeSteps(c,a,b,L,1);
    c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.8),0.2); c.lineWidth=2; strokeSteps(c,a,b,L,2); c.globalAlpha=1; c.lineCap='round'; }
  for(const [a,b] of surfaceRuns(0)){
    c.globalAlpha=0.45; c.strokeStyle=P.deep; c.lineWidth=24; strokeSurface(c,a,b); c.globalAlpha=1;
    band(a,b);
    c.strokeStyle=B.cap.lo; c.lineWidth=16; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.mid; c.lineWidth=11; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.hi; c.lineWidth=4; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt;
    c.lineWidth=11; c.strokeStyle=mixHex(B.cap.mid,B.cap.lo,0.45); strokeSteps(c,a,b,L,-2);
    c.lineWidth=4; c.strokeStyle=mixHex(B.cap.hi,B.cap.mid,0.65); strokeSteps(c,a,b,L,-1);
    c.lineWidth=10; c.strokeStyle=lit(B.cap.hi,0.15); strokeSteps(c,a,b,L,1);
    c.lineWidth=4; c.strokeStyle=lit(B.cap.hi,0.5); strokeSteps(c,a,b,L,2);
    c.globalAlpha=1; c.lineCap='round';
    c.fillStyle=B.cap.lo;
    for(let x=a+6;x<b-6;x+=17+((x*7)%11)){ const r=2+((x*13)%3); c.beginPath(); c.arc(x,ground[x]+7,r,0,Math.PI); c.fill(); }
  }
  // loose debris: turned soil down to the old surface it sits on, lit along the top, flecked lighter. The top layer it
  // buried is wiped back to bare soil, deeper where the heap is thicker, so it dives under the heap instead of riding over it.
  const loose=surfaceRuns(2);
  for(const [a,b] of loose){
    c.save(); c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]-2); for(let x=b;x>=a;x-=2) c.lineTo(x,ground[x]+pile[x]+Math.min(14,pile[x]*4)); c.closePath();
    c.clip(); c.drawImage(soilCv,0,0,WORLD_W,worldH); c.restore();
    c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]-2); for(let x=b;x>=a;x-=2) c.lineTo(x,ground[x]+pile[x]); c.closePath();
    c.fillStyle=mixHex(P.base,P.mid,0.4); c.fill();
    c.strokeStyle=P.deep; c.lineWidth=2.2; c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]+pile[x]); c.stroke();
    band(a,b);
    c.strokeStyle=mixHex(P.base,P.speckLight,0.45); c.lineWidth=5; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.lineWidth=5; c.strokeStyle=mixHex(P.base,P.mid,0.4); strokeSteps(c,a,b,L,-1);
    c.lineWidth=8; c.strokeStyle=mixHex(P.base,P.speckLight,0.45); strokeSteps(c,a,b,L,1);
    c.lineWidth=4; c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.75),0.2); strokeSteps(c,a,b,L,2); c.globalAlpha=1; c.lineCap='round';
    for(let x=a+1;x<b;x+=3+(x*7)%4){ const p=pile[x]; if(p<3) continue;
      c.fillStyle=(x*5)%3?P.speckLight:P.deep; c.beginPath(); c.arc(x,ground[x]+2.5+(p-3.5)*(((x*37)%10)/10),0.7+((x*11)%5)*0.2,0,7); c.fill(); }
  }
  // time-of-day wash so the ground sits in the backdrop's light
  if(T.fg){ c.globalCompositeOperation='multiply'; c.fillStyle=T.fg; c.fillRect(0,0,WORLD_W,worldH); c.globalCompositeOperation='source-over'; }
  c.restore();
  c.strokeStyle=inkColor(); c.lineWidth=OW*2; c.lineJoin='round'; strokeSurface(c,0,WORLD_W-2);
  // clods resting on the loose heaps, placed by x so repaints don't shuffle them
  c.lineWidth=OW*1.2; const cc=B.chunks.map(fgColor);
  for(const [a,b] of loose) for(let x=a+5;x<b-4;x+=9+(x*13)%9){ if(pile[x]<3||Math.abs(ground[x+3]-ground[x-3])>7) continue; // none on steep walls
    const k=2+((x*11)%5)*0.4, r=x*2.3, ux=Math.cos(r)*k, uy=Math.sin(r)*k, y=ground[x]-k*0.35;
    const A=[x-ux+uy*0.6,y-uy-ux*0.6], Bq=[x+ux*0.8+uy*0.8,y+uy*0.8-ux*0.8];
    c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x+ux-uy*0.5,y+uy+ux*0.5); c.lineTo(x-ux*0.5-uy*0.7,y-uy*0.5+ux*0.7); c.closePath();
    c.fillStyle=cc[(x*7)%3]; c.stroke(); c.fill();
    c.fillStyle='rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x,y); c.fill(); }
  terrainDirty=false;
}
// x ranges (even x) of one kind of surface: 0 as generated, 1 dug below it, 2 covered in loose debris
function surfaceRuns(kind){
  const out=[]; let s=-1;
  for(let x=0;x<WORLD_W;x+=2){ const ok=(pile[x]>0.8?2:ground[x]-ground0[x]>=1.5?1:0)===kind; if(ok&&s<0) s=x; if(!ok&&s>=0){ out.push([s,x]); s=-1; } }
  if(s>=0) out.push([s,WORLD_W-2]); return out;
}
// how squarely each even column's surface faces the sun, in cel steps -2..2. The light comes from the sun's side (as on the
// vehicles), flatter the lower the sun sits; steep faces run a little darker.
function sunSteps(){
  const L=new Int8Array(WORLD_W), hk=clamp(SUN.y/worldH*2.4,0.4,0.9), vk=-Math.sqrt(1-hk*hk);
  for(let x=0;x<WORLD_W;x+=2){ const a=Math.max(0,x-6), b=Math.min(WORLD_W-1,x+6), dy=ground[b]-ground[a], ln=Math.hypot(b-a,dy);
    const d=dy/ln*clamp((SUN.x-x)/90,-1,1)*hk+(1-(b-a)/ln)*vk*0.3;
    L[x]=d>0.32?2:d>0.1?1:d<-0.32?-2:d<-0.1?-1:0; }
  return L;
}
// strokes the stretches of the surface in a..b whose step is at least k (at most k if k<0)
function strokeSteps(c,a,b,L,k){
  c.beginPath(); let on=false;
  for(let x=a;x<=b;x+=2){ const ok=k>0?L[x]>=k:L[x]<=k;
    if(ok){ if(on) c.lineTo(x,ground[x]); else { const x0=Math.max(a,x-1); c.moveTo(x0,gAt(x0)); c.lineTo(x,ground[x]); on=true; } }
    else if(on){ c.lineTo(x-1,gAt(x-1)); on=false; } }
  c.stroke();
}
// fills a band d deep under the stretches of a..b whose step is at most k (k<0), tapering off at their ends
function shadeSteps(c,a,b,L,k,d){
  for(let x=a;x<=b;x+=2){ if(L[x]>k) continue; let e=x; while(e+2<=b&&L[e+2]<=k) e+=2;
    if(e-x<8){ x=e; continue; } // too short to read as a shadow
    c.beginPath(); for(let i=x;i<=e;i+=2) c.lineTo(i,ground[i]-2); for(let i=e;i>=x;i-=2) c.lineTo(i,ground[i]+d*Math.min(1,(i-x+2)/14,(e-i+2)/14)); c.fill(); x=e; }
}
function strokeSurface(c,a=0,b=WORLD_W-2){ c.beginPath(); for(let x=a;x<=b;x+=2){ if(x===a) c.moveTo(x,ground[x]); else c.lineTo(x,ground[x]); } c.stroke(); }
