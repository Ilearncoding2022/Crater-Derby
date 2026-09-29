// Destructible 2D ground: generation, solid runs per column and the lookups on them, crater carving, debris heaps and the tiled terrain cache (with sunlit slopes)
'use strict';

let terrainDirty=true, terrainSeed=12345, gTop=0; // gTop: no ground is higher (smaller y) than this
// Changed ground only repaints the cache tiles it touches: markTerrain(a,b) adds world x a..b to the dirty range, no arguments = all
let dirtyA=Infinity, dirtyB=-Infinity, terrainVer=0; // terrainVer counts changes (the minimap resamples on it)
function markTerrain(a=-Infinity,b=Infinity){ dirtyA=Math.min(dirtyA,a); dirtyB=Math.max(dirtyB,b); terrainDirty=true; terrainVer++; }
let ground0=null, craters=[]; // the surface as generated (the top layer survives where ground still matches it), and hits so far
let pile=null, lastDug=0; // loose debris heaped on each column's top surface, and the area the latest crater dug out (its chunks share part of it)
// The ground is two-dimensional: cols[x] lists column x's solid runs from the top down, three numbers each: top, bottom and the
// loose debris heaped on its top (y grows downward). A grounded map's lowest run reaches down forever (bottom Infinity).
// ground[x] and pile[x] cache the topmost run's top and debris, the surface seen from the sky, which the painting follows.
let cols=null;
const PILE_MAX=13, SPOIL=0.24; // tallest heap of loose debris, and the share of a crater's area its chunks put back

/* ---------- terrain ---------- */
// the menu's hills slider, very mountainous (0) to very flat (4): how tall the waves are, against the middle setting
const HILLS=[1.9,1.4,1,0.6,0.3], HILL_NAMES=['Very mountainous','Mountainous','Hilly','Flat','Very flat'];
// the ground's surface at hills level lv for a world H tall, n columns wide, drawing its shape from rnd (the map preview passes a seeded one)
function hillProfile(lv,H,n,rnd){
  const h=HILLS[lv], base=H*0.66, waves=[], g=new Float32Array(n);
  const wide=1+0.5*Math.max(0,h-1); // mountainous hills are wider as well as taller, so fewer slopes get too steep to drive up
  for(let i=0;i<4;i++) waves.push({a:h*H*(0.04+rnd()*0.07)/(i*0.5+1), k:Math.PI*2/(160+rnd()*420)/wide, p:rnd()*Math.PI*2});
  waves.push({a:h*H*(0.05+rnd()*0.04), k:Math.PI*2/(1400+rnd()*1000), p:rnd()*Math.PI*2}); // big hills and valleys across the map
  // peaks level off softly towards the top limit (higher when mountainous) and valleys towards the bottom, instead of being cut flat
  const top=H*(0.34-0.1*Math.max(0,h-1)), bot=H-24, m=H*0.06;
  for(let x=0;x<n;x++){
    let y=base; for(const w of waves) y+=Math.sin(x*w.k+w.p)*w.a;
    if(y<top+m) y=top+m*Math.exp((y-top-m)/m); else if(y>bot-m) y=bot-m*Math.exp((bot-m-y)/m);
    g[x]=y;
  }
  return g;
}
function genTerrain(){
  const r=$('#stage').getBoundingClientRect(); worldH=r.height/scale;
  const lv=setup.map.hills==='random'?Math.floor(Math.random()*HILLS.length):setup.map.hills, sk=Object.keys(MAP_SIZES);
  setMapSize(setup.map.size in MAP_SIZES?setup.map.size:sk[Math.floor(Math.random()*sk.length)]);
  ground=hillProfile(lv,worldH,WORLD_W,Math.random);
  ground0=ground.slice(); pile=new Float32Array(WORLD_W); craters=[]; gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
  cols=Array.from(ground,g=>[g,Infinity,0]);
  terrainSeed=Math.floor(Math.random()*2e9)+1;
  buildScene();
}
// the topmost surface at x, as seen from the sky
function gAt(x){ return ground[clamp(Math.round(x),0,WORLD_W-1)]; }
// Where in column x something at height y stands: the index in cols of the first run whose bottom is below y (the run y is
// inside, or the next one under it), or -1 over nothing
function runAt(x,y){ const c=cols[clamp(Math.round(x),0,WORLD_W-1)]; for(let k=0;k<c.length;k+=3) if(c[k+1]>y) return k; return -1; }
// the surface under (x,y): the top of the run y is inside, or of the next run below it (Infinity over nothing). With no y, the topmost
function surfAt(x,y=-Infinity){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k<0?Infinity:cols[xi][k]; }
function solidAt(x,y){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k>=0&&cols[xi][k]<=y; }
// the height difference per unit of x across x-d..x+d, on the surfaces under height y
function slopeAt(x,y,d=3){ return (surfAt(x+d,y)-surfAt(x-d,y))/(2*d); }
// after column x's runs change: refresh the top surface cache
function syncCol(x){ const c=cols[x]; ground[x]=c.length?c[0]:Infinity; pile[x]=c.length?c[2]:0; }
// a vehicle's y at x: on the ground under it, or for a hovering one (the Drifter), clear of the highest ground under its
// gondola and propeller (out to HOVER_W either side), so a slope never cuts into it. It finds the ground from where its
// wheels (or gondola) are now, so ground above it never catches it; one not placed yet goes on the topmost
const HOVER_W=44;
function restY(q,x=q.x){ const y=q.y===undefined?-Infinity:q.y+8; let g=surfAt(x,y); if(VEH[q.type].hover) for(let d=11;d<=HOVER_W;d+=11) g=Math.min(g,surfAt(x-d,y),surfAt(x+d,y)); return g-8; }
// A blast opens its crater to the sky: every run the circle reaches loses everything from its top down to the circle's floor
// (and a run whose bottom is above the floor goes entirely), but never below the bedrock floor 12 up from the world's bottom
function carve(cx,cy,R){
  const x0=Math.max(0,Math.floor(cx-R)), x1=Math.min(WORLD_W-1,Math.ceil(cx+R)), bed=worldH-12;
  lastDug=0;
  for(let x=x0;x<=x1;x++){
    const dx=x-cx; const d=Math.sqrt(Math.max(0,R*R-dx*dx)), lo=cy-d, hi=Math.min(bed,cy+d), c=cols[x];
    for(let k=0;k<c.length;k+=3){ const t=c[k], b=c[k+1]; if(t>=hi||b<=lo) continue;
      if(b<=hi){ lastDug+=b-t; c.splice(k,3); k-=3; continue; }
      const dd=hi-t; c[k]=hi; lastDug+=dd; c[k+2]=Math.max(0,c[k+2]-dd); } // loose debris goes first
    syncCol(x);
  }
  craters.push({x:cx,y:cy,r:R}); if(soilKey) for(const T of soilTiles) if(cx+R+20>T.x0&&cx-R-20<T.x0+T.w) scorch(T.cv.getContext('2d'),cx,cy,R);
  markTerrain(cx-R-TILE_M,cx+R+TILE_M);
}
// Shares the latest crater's spoil among its flying chunks, by size and by how near the rim each should land (a ballistic
// guess on flat ground), so most of it heaps just outside the rim. Far-flung ones get too little to count and fade as before.
function spreadDebris(list,R){
  if(!pile||!lastDug||!list.length) return;
  const wt=list.map(q=>{ const t=Math.max(0,-q.vy)/0.16, d=Math.abs(q.vx*t+wind*0.001*t*t)/R; return q.s*Math.exp(-(((d-1.4)/0.9)**2)); }), sum=wt.reduce((a,b)=>a+b,0)||1;
  list.forEach((q,i)=>{ const a=lastDug*SPOIL*wt[i]/sum; if(a>=1.5) q.dep=a; });
  lastDug=0;
}
// a chunk landed at (x,y): heap about area a on the ground there in a smooth mound that levels off at PILE_MAX, and lift any
// vehicle on it. Each column heaps it on the surface at that height (the run y is in, or the next one under it); a heap that grows up to
// the run above joins the two
function deposit(x,y,a,s){
  const w=4+s*0.9, h=a/w, top=worldH*0.2, x0=Math.max(0,Math.ceil(x-w)), x1=Math.min(WORLD_W-1,Math.floor(x+w));
  for(let i=x0;i<=x1;i++){ const c=cols[i], k=runAt(i,y); if(k<0) continue;
    const add=Math.min((PILE_MAX-c[k+2])*(1-Math.exp(-h*0.5*(1+Math.cos(Math.PI*(i-x)/w))/PILE_MAX)), c[k]-top); if(add<=0) continue;
    c[k]-=add; c[k+2]+=add;
    if(k&&c[k]<=c[k-2]) c.splice(k-2,5,c[k+1],c[k-1]); // up against the run above: one run now, keeping the upper top and debris
    syncCol(i); if(ground[i]<gTop) gTop=ground[i]; }
  for(const q of players){ const ny=restY(q); if(Math.abs(q.x-x)<=w+30 && ny<q.y) q.y=ny; }
  pileDirty=true; pileA=Math.min(pileA,x0); pileB=Math.max(pileB,x1);
}
function debrisAirborne(){ return particles.some(q=>q.dep); }
// heaps repaint the terrain at most every 4th frame while chunks rain down (the heightmap itself is always current), and at once after the last lands
let pileDirty=false, pileHold=0, pileA=Infinity, pileB=-Infinity; // pileA..pileB: where heaps grew since the last repaint
function flushPile(){ if(pileHold>0) pileHold--; if(pileDirty&&(!pileHold||!debrisAirborne())){ pileDirty=false; pileHold=4; markTerrain(pileA-TILE_M,pileB+TILE_M); pileA=Infinity; pileB=-Infinity; } }
// The cache is MAP_K tiles, TILE_W wide each (the last may run past the world's end): a single canvas the width of the world would pass the 16.7 Mpx a canvas
// may have on iOS, and every hit would repaint all of it. Each tile paints TILE_M past its own edges so strokes, bands
// and their ends are whole where they cross a seam, then only its own core is drawn (drawTerrain).
const TILE_M=24;
let terrainTiles=[], soilTiles=[];
function terrainTile(list,i,cw,ch,px){
  const T=list[i]=list[i]||{cv:document.createElement('canvas')};
  if(T.cv.width!==cw||T.cv.height!==ch){ T.cv.width=cw; T.cv.height=ch; } // resizing reallocates, so only when needed
  // x0 on a whole pixel of the world at this density, so at zoom 1 a tile lands 1:1 on the canvas
  T.x0=Math.round((i*TILE_W-TILE_M)*px)/px; T.w=cw/px; T.h=ch/px; T.px=px; return T;
}
// Flat soil strata, speckles (plus pebbles and crystals in Slate crater) and crater scorch marks, painted once per map
// and size. Craters only reshape the clip, so repainting after a hit is one image copy plus the top-layer strokes.
// Every tile runs the whole world's random sequence and draws only what lands on it, so the tiles agree at the seams.
let soilKey='';
function paintSoil(cw,ch,px){
  const B=SCENE.biome, P=B.soil, ink=inkColor();
  const g0=x=>ground0[clamp(x|0,0,WORLD_W-1)];
  let area=0; for(let x=0;x<WORLD_W;x+=8) area+=(worldH-g0(x))*8;
  for(let t=0;t<MAP_K;t++){
    const T=terrainTile(soilTiles,t,cw,ch,px), c=T.cv.getContext('2d'), lo=T.x0, hi=T.x0+T.w, on=(x,m)=>x>lo-m&&x<hi+m;
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch); c.setTransform(px,0,0,px,-lo*px,0); // kept: carve() scorches straight onto it
    let r=terrainSeed;
    const rnd=()=>{ r=(r*16807)%2147483647; return r/2147483647; };
    c.fillStyle=P.base; c.fillRect(lo,0,T.w,worldH);
    // strata follow the surface as generated, in hard-edged bands (vertices on the same x lattice in every tile)
    const s0=Math.floor(lo/4)*4-4, s1=Math.ceil(hi/4)*4+4;
    [[34,P.mid,0.03],[92,P.deep,0.018],[190,mixHex(P.deep,'#10121e',0.25),0.012]].forEach(([off,col,k])=>{
      c.fillStyle=col; c.beginPath(); c.moveTo(s0,worldH);
      for(let x=s0;x<=s1;x+=4) c.lineTo(x,g0(x)+off+Math.sin(x*k)*9+Math.sin(x*k*2.7)*4);
      c.lineTo(s1,worldH); c.fill();
    });
    // speckle clusters, as many as the soil area needs
    const nClusters=Math.round(area/2000);
    for(let i=0;i<nClusters;i++){ const cx=rnd()*WORLD_W, cy=g0(cx)+14+rnd()*(worldH-g0(cx)), show=on(cx,32);
      for(let j=0;j<14;j++){ const x=cx+(rnd()*2-1)*26, y=cy+(rnd()*2-1)*14; if(y<g0(x)+10) continue;
        const lt=rnd()<0.28, rx=0.9+rnd()*1.6, ry=0.7+rnd()*1.1, ro=rnd()*3;
        if(show){ c.fillStyle=lt?P.speckLight:P.speck; c.beginPath(); c.ellipse(x,y,rx,ry,ro,0,7); c.fill(); } } }
    if(B.rocks){
      c.lineJoin='round';
      for(let i=0;i<Math.round(area/2600);i++){ const x=rnd()*WORLD_W, y=g0(x)+18+rnd()*(worldH-g0(x)-10), rad=2.6+rnd()*4.2, pts=[];
        for(let k=0;k<6;k++){ const a=k/6*6.283+rnd()*0.5; pts.push([x+Math.cos(a)*rad*(0.8+rnd()*0.35),y+Math.sin(a)*rad*0.72*(0.8+rnd()*0.35)]); }
        if(!on(x,12)) continue;
        const pp=new Path2D(); pts.forEach((p,k)=>k?pp.lineTo(p[0],p[1]):pp.moveTo(p[0],p[1])); pp.closePath();
        c.strokeStyle=ink; c.lineWidth=1.4; c.stroke(pp); c.fillStyle=P.mid; c.fill(pp);
        c.save(); c.clip(pp); c.fillStyle=P.speckLight; c.beginPath(); c.ellipse(x-rad*0.25,y-rad*0.45,rad*0.8,rad*0.45,0,0,7); c.fill(); c.restore(); }
      for(let i=0;i<Math.max(3,Math.round(area/20000));i++){ const x=60+rnd()*(WORLD_W-120), y=g0(x)+45+rnd()*Math.max(10,worldH-g0(x)-60), show=on(x,40);
        for(let k=0;k<4;k++){ const len=8+rnd()*12, w=3+rnd()*2.4, a=-1.57+(k-1.5)*0.38+(rnd()-0.5)*0.2; if(show) shard(c,x+(k-1.5)*6,y,len,w,a,B.crystal,ink); } }
    }
    for(const cr of craters) if(on(cr.x,cr.r+20)) scorch(c,cr.x,cr.y,cr.r);
  }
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
// Repaints the tiles the dirty range touches (all of them after a resize or a new map), then clears the range
function paintTerrain(){
  const px=dpr*scale, cw=Math.round((TILE_W+2*TILE_M)*px), ch=Math.round(worldH*px);
  const key=terrainSeed+':'+cw+'x'+ch+':'+worldH.toFixed(1);
  let a=dirtyA, b=dirtyB; if(!(a<=b)||key!==soilKey){ a=-Infinity; b=Infinity; } // a bare terrainDirty=true means everything
  terrainTiles.length=Math.min(terrainTiles.length,MAP_K); soilTiles.length=Math.min(soilTiles.length,MAP_K); // a smaller map than the last
  if(key!==soilKey){ paintSoil(cw,ch,px); soilKey=key; }
  const L=sunSteps(), runs=[0,1,2].map(surfaceRuns);
  for(let i=0;i<MAP_K;i++){ const T=terrainTile(terrainTiles,i,cw,ch,px); if(T.x0<=b&&T.x0+T.w>=a) paintTile(T,soilTiles[i],L,runs); }
  dirtyA=Infinity; dirtyB=-Infinity; terrainDirty=false;
}
// points along x at irregular steps, fixed for the whole world so repainting part of it never shifts them
function xLattice(x0,step){ const a=[]; for(let x=x0;x<WORLD_W;x+=step(x)) a.push(x); return a; }
const DRIP_X=xLattice(6,x=>17+((x*7)%11)), CLOD_X=xLattice(5,x=>9+(x*13)%9), FLECK_X=xLattice(1,x=>3+(x*7)%4);
function firstAt(A,v){ let l=0,h=A.length; while(l<h){ const m=(l+h)>>1; if(A[m]<v) l=m+1; else h=m; } return l; } // first index with A[i]>=v
function paintTile(T,S,L,runs){
  const c=T.cv.getContext('2d'), px=T.px, lo=Math.max(0,Math.ceil(T.x0/2)*2), hi=Math.min(WORLD_W-2,Math.floor((T.x0+T.w)/2)*2);
  c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,T.cv.width,T.cv.height); c.setTransform(px,0,0,px,-T.x0*px,0);
  const cut=R=>R.filter(([a,b])=>b>=lo&&a<=hi).map(([a,b])=>[Math.max(a,lo),Math.min(b,hi)]); // this tile's share of each run
  const B=SCENE.biome, T0=SCENE.time;
  c.beginPath(); c.moveTo(lo,worldH+10);
  for(let x=lo;x<=hi;x+=2) c.lineTo(x,ground[x]);
  if(hi>=WORLD_W-2){ c.lineTo(WORLD_W-1,ground[WORLD_W-1]); c.lineTo(WORLD_W,worldH+10); } else c.lineTo(hi,worldH+10);
  c.closePath();
  c.save(); c.clip();
  c.drawImage(S.cv,S.x0,0,S.w,S.h);
  c.lineJoin='round'; c.lineCap='round';
  // sunlit and shaded slopes: cel steps along the surface (L), a cool band under slopes turned from the sun, faint by moonlight
  const nt=T0.moon?0.4:1, P=B.soil, shade=mixHex(P.deep,'#1c2350',0.4), lit=(a,k)=>mixHex(a,'#fff4d6',k);
  const band=(a,b)=>{ c.fillStyle=shade; c.globalAlpha=0.36*nt; shadeSteps(c,a,b,L,-1,22); shadeSteps(c,a,b,L,-2,12); c.globalAlpha=1; };
  // freshly dug ground gets a dark rim; untouched ground keeps its top layer, in flat bands, with drips
  for(const [a,b] of cut(runs[1])){ band(a,b); c.strokeStyle=P.deep; c.lineWidth=7; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.strokeStyle=mixHex(P.base,P.speckLight,0.5); c.lineWidth=4; strokeSteps(c,a,b,L,1);
    c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.8),0.2); c.lineWidth=2; strokeSteps(c,a,b,L,2); c.globalAlpha=1; c.lineCap='round'; }
  for(const [a,b] of cut(runs[0])){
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
    for(let j=firstAt(DRIP_X,a+6);DRIP_X[j]<b-6;j++){ const x=DRIP_X[j], r=2+((x*13)%3); c.beginPath(); c.arc(x,ground[x]+7,r,0,Math.PI); c.fill(); }
  }
  // loose debris: turned soil down to the old surface it sits on, lit along the top, flecked lighter. The top layer it
  // buried is wiped back to bare soil, deeper where the heap is thicker, so it dives under the heap instead of riding over it.
  const loose=cut(runs[2]);
  for(const [a,b] of loose){
    c.save(); c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]-2); for(let x=b;x>=a;x-=2) c.lineTo(x,ground[x]+pile[x]+Math.min(14,pile[x]*4)); c.closePath();
    c.clip(); c.drawImage(S.cv,S.x0,0,S.w,S.h); c.restore();
    c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]-2); for(let x=b;x>=a;x-=2) c.lineTo(x,ground[x]+pile[x]); c.closePath();
    c.fillStyle=mixHex(P.base,P.mid,0.4); c.fill();
    c.strokeStyle=P.deep; c.lineWidth=2.2; c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,ground[x]+pile[x]); c.stroke();
    band(a,b);
    c.strokeStyle=mixHex(P.base,P.speckLight,0.45); c.lineWidth=5; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.lineWidth=5; c.strokeStyle=mixHex(P.base,P.mid,0.4); strokeSteps(c,a,b,L,-1);
    c.lineWidth=8; c.strokeStyle=mixHex(P.base,P.speckLight,0.45); strokeSteps(c,a,b,L,1);
    c.lineWidth=4; c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.75),0.2); strokeSteps(c,a,b,L,2); c.globalAlpha=1; c.lineCap='round';
    for(let j=firstAt(FLECK_X,a+1);FLECK_X[j]<b;j++){ const x=FLECK_X[j], p=pile[x]; if(p<3) continue;
      c.fillStyle=(x*5)%3?P.speckLight:P.deep; c.beginPath(); c.arc(x,ground[x]+2.5+(p-3.5)*(((x*37)%10)/10),0.7+((x*11)%5)*0.2,0,7); c.fill(); }
  }
  // time-of-day wash so the ground sits in the backdrop's light
  if(T0.fg){ c.globalCompositeOperation='multiply'; c.fillStyle=T0.fg; c.fillRect(T.x0,0,T.w,worldH); c.globalCompositeOperation='source-over'; }
  c.restore();
  c.strokeStyle=inkColor(); c.lineWidth=OW*2; c.lineJoin='round'; strokeSurface(c,lo,hi);
  // clods resting on the loose heaps, placed by x so repaints don't shuffle them
  c.lineWidth=OW*1.2; const cc=B.chunks.map(fgColor);
  for(const [a,b] of loose) for(let j=firstAt(CLOD_X,a+5);CLOD_X[j]<b-4;j++){ const x=CLOD_X[j]; if(pile[x]<3||Math.abs(ground[x+3]-ground[x-3])>7) continue; // none on steep walls
    const k=2+((x*11)%5)*0.4, r=x*2.3, ux=Math.cos(r)*k, uy=Math.sin(r)*k, y=ground[x]-k*0.35;
    const A=[x-ux+uy*0.6,y-uy-ux*0.6], Bq=[x+ux*0.8+uy*0.8,y+uy*0.8-ux*0.8];
    c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x+ux-uy*0.5,y+uy+ux*0.5); c.lineTo(x-ux*0.5-uy*0.7,y-uy*0.5+ux*0.7); c.closePath();
    c.fillStyle=cc[(x*7)%3]; c.stroke(); c.fill();
    c.fillStyle='rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x,y); c.fill(); }
}
// draws the cached terrain for world x xa..xb onto c (already in world space). Each tile gives only its own core, clipped
// at seams snapped to whole device pixels so no background shows through a half-covered column. (A clip, not a source
// rect: some browsers copy the source rect out of the tile every frame.)
function drawTerrain(c,xa=0,xb=WORLD_W){
  const M=c.getTransform(), snap=x=>(Math.round(M.a*x+M.e)-M.e)/M.a, n=terrainTiles.length;
  terrainTiles.forEach((T,i)=>{ const c0=i*TILE_W, c1=c0+TILE_W; if(c1<xa||c0>xb) return;
    const a=i?snap(c0):T.x0, b=i<n-1?snap(c1):T.x0+T.w; c.save(); c.beginPath(); c.rect(a,-1,b-a,T.h+2); c.clip();
    c.drawImage(T.cv,T.x0,0,T.w,T.h); c.restore(); });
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
