// Destructible 2D ground: generation, solid runs per column and the lookups on them, crater carving, debris heaps and the tiled terrain cache (with sunlit slopes)
'use strict';

let terrainDirty=true, terrainSeed=12345, gTop=0; // gTop: no ground is higher (smaller y) than this
// Changed ground only repaints the cache tiles it touches: markTerrain(a,b) adds world x a..b to the dirty range, no arguments = all
let dirtyA=Infinity, dirtyB=-Infinity, terrainVer=0; // terrainVer counts changes (the minimap resamples on it)
function markTerrain(a=-Infinity,b=Infinity){ dirtyA=Math.min(dirtyA,a); dirtyB=Math.max(dirtyB,b); terrainDirty=true; terrainVer++; }
let ground0=null, base0=null, craters=[]; // the top and bottom of the ground as generated (the top layer survives where ground still matches it), and hits so far
let pile=null, lastDug=0; // loose debris heaped on each column's top surface, and the area the latest crater dug out (its chunks share part of it)
// The ground is two-dimensional: cols[x] lists column x's solid runs from the top down, RS numbers each: top, bottom, the loose
// debris heaped on its top, and its top as generated (NaN for a surface a blast opened up) (y grows downward). A grounded
// map's lowest run reaches down forever (bottom Infinity). ground[x] and pile[x] cache the topmost run's top and debris, the
// surface seen from the sky
let cols=null;
const RS=4, PILE_MAX=13, SPOIL=0.24; // numbers per run; tallest heap of loose debris, and the share of a crater's area its chunks put back
// terra.float: the ground floats over a hazard (hazard.js) instead of reaching down to the world's bottom. xa..xb: where land starts and ends
const terra={float:false, xa:0, xb:0};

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
// Floating ground: lifts and squashes the surface g (from hillProfile, a world H tall) in place into one landmass, and returns its
// bottom (NaN where there's no land) and where it starts and ends. It is thick in the middle and thinner toward its tips, where
// a heavy shell or two breaks through (a hole through the middle takes three or four), with a rough, rocky underside, and it
// stays clear of the hazard below
const FLOAT_EDGE=40, FLOAT_MID=118, FLOAT_TIP=70; // thickness near the tips and in the middle; how far in from a tip it rounds off
function floatShape(g,H,n,rnd){
  const xa=Math.round(n*(0.03+rnd()*0.03)), xb=n-1-Math.round(n*(0.03+rnd()*0.03)), span=xb-xa, b=new Float32Array(n).fill(NaN);
  const low=H-HAZ_D-28, ph=[rnd()*6,rnd()*6,rnd()*6];
  for(let x=0;x<n;x++){
    if(x<xa||x>xb){ g[x]=NaN; continue; }
    const u=Math.min(x-xa,xb-x), m=Math.min(1,u/(span*0.3)), e=Math.min(1,u/FLOAT_TIP);
    let t=H*0.5+(g[x]-H*0.66)*0.7+(1-e)*(1-e)*14; // the tips round down a little
    const th=(FLOAT_EDGE+(FLOAT_MID-FLOAT_EDGE)*m*m*(3-2*m)+Math.sin(x/37+ph[0])*7+Math.sin(x/13+ph[1])*4+Math.max(0,Math.sin(x/61+ph[2]))*10)*Math.sqrt(e);
    const bt=Math.min(t+Math.max(2,th),low); if(bt-t<16&&e>=1) t=bt-16;
    g[x]=t; b[x]=bt;
  }
  return {b,xa,xb};
}
function genTerrain(){
  const r=$('#stage').getBoundingClientRect(); worldH=r.height/scale;
  const lv=setup.map.hills==='random'?Math.floor(Math.random()*HILLS.length):setup.map.hills, sk=Object.keys(MAP_SIZES);
  setMapSize(setup.map.size in MAP_SIZES?setup.map.size:sk[Math.floor(Math.random()*sk.length)]);
  terra.float=setup.map.base==='random'?Math.random()<0.5:setup.map.base==='float';
  ground=hillProfile(lv,worldH,WORLD_W,Math.random);
  if(terra.float){ const F=floatShape(ground,worldH,WORLD_W,Math.random); base0=F.b; terra.xa=F.xa; terra.xb=F.xb;
    cols=Array.from(ground,(g,x)=>g===g?[g,base0[x],0,g]:[]); }
  else { base0=new Float32Array(WORLD_W).fill(Infinity); terra.xa=0; terra.xb=WORLD_W-1; cols=Array.from(ground,g=>[g,Infinity,0,g]); }
  pile=new Float32Array(WORLD_W); for(let x=0;x<WORLD_W;x++) syncCol(x);
  ground0=ground.slice(); craters=[]; gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
  terrainSeed=Math.floor(Math.random()*2e9)+1;
  buildScene();
}
// the topmost surface at x, as seen from the sky (Infinity over open air)
function gAt(x){ return ground[clamp(Math.round(x),0,WORLD_W-1)]; }
// the same, but never below the floor of the world: the hazard's surface, or the world's bottom (for weather, storm clouds, the minimap)
function gSky(x){ return Math.min(gAt(x),hazardOn()?hazardY():worldH); }
// Where in column x something at height y stands: the index in cols of the first run whose bottom is below y (the run y is
// inside, or the next one under it), or -1 over nothing
function runAt(x,y){ const c=cols[clamp(Math.round(x),0,WORLD_W-1)]; for(let k=0;k<c.length;k+=RS) if(c[k+1]>y) return k; return -1; }
// the surface under (x,y): the top of the run y is inside, or of the next run below it (Infinity over nothing). With no y, the topmost
function surfAt(x,y=-Infinity){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k<0?Infinity:cols[xi][k]; }
function solidAt(x,y){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k>=0&&cols[xi][k]<=y; }
// the height difference per unit of x across x-d..x+d, on the surfaces under height y (0 where either side has nothing under it)
function slopeAt(x,y,d=3){ const s=(surfAt(x+d,y)-surfAt(x-d,y))/(2*d); return Math.abs(s)<Infinity?s:0; }
// after column x's runs change: refresh the top surface cache
function syncCol(x){ const c=cols[x]; ground[x]=c.length?c[0]:Infinity; pile[x]=c.length?c[2]:0; }
// a vehicle's y at x: on the ground under it, or for a hovering one (the Drifter), clear of the highest ground under its
// gondola and propeller (out to HOVER_W either side), so a slope never cuts into it. It finds the ground from where its
// wheels (or gondola) are now, so ground above it never catches it; one not placed yet goes on the topmost. Infinity over nothing
const HOVER_W=44;
function restY(q,x=q.x){ const y=q.y===undefined?-Infinity:q.y+8; let g=surfAt(x,y); if(VEH[q.type].hover) for(let d=11;d<=HOVER_W;d+=11) g=Math.min(g,surfAt(x-d,y),surfAt(x+d,y)); return g-8; }
// A blast takes its circle out of the ground. Ground left above the circle in a column stays only if it's at least roofMin
// thick; a thinner roof falls in with it, so a hit from above opens its crater to the sky as it always has, while a hit into a
// cliff face or the underside of floating ground leaves an overhang. Ground reaching down forever is never dug below the
// bedrock floor 12 up from the world's bottom. Slivers thinner than 1.5 go too
const ROOF_MIN=16;
function carve(cx,cy,R){
  const x0=Math.max(0,Math.floor(cx-R)), x1=Math.min(WORLD_W-1,Math.ceil(cx+R)), bed=worldH-12, roofMin=Math.max(ROOF_MIN,R*0.5);
  lastDug=0;
  for(let x=x0;x<=x1;x++){
    const dx=x-cx; const d=Math.sqrt(Math.max(0,R*R-dx*dx)), lo=cy-d, c=cols[x], out=[];
    for(let k=0;k<c.length;k+=RS){ const t=c[k], b=c[k+1], p=c[k+2], t0=c[k+3], hi=b===Infinity?Math.min(bed,cy+d):cy+d;
      if(t>=hi||b<=lo||hi-Math.max(t,lo)<1.5){ out.push(t,b,p,t0); continue; } // (a graze at the circle's edge cuts nothing)
      const roof=lo-t>=roofMin; // otherwise nothing above the circle, or too little to hold
      if(roof) out.push(t,lo,p,t0);
      lastDug+=Math.min(b,hi)-(roof?lo:t);
      if(b>hi) out.push(hi,b,roof?0:Math.max(0,p-(hi-t)),roof?NaN:t0); } // loose debris goes first
    for(let k=out.length-RS;k>=0;k-=RS) if(out[k+1]-out[k]<1.5) out.splice(k,RS);
    cols[x]=out; syncCol(x);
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
// vehicle on it. Each column heaps it on the surface at that height (the run y is in, or the next one under it); a heap that
// grows up to the run above joins the two
function deposit(x,y,a,s){
  const w=4+s*0.9, h=a/w, top=worldH*0.2, x0=Math.max(0,Math.ceil(x-w)), x1=Math.min(WORLD_W-1,Math.floor(x+w));
  for(let i=x0;i<=x1;i++){ const c=cols[i], k=runAt(i,y); if(k<0) continue;
    const add=Math.min((PILE_MAX-c[k+2])*(1-Math.exp(-h*0.5*(1+Math.cos(Math.PI*(i-x)/w))/PILE_MAX)), c[k]-top); if(add<=0) continue;
    c[k]-=add; c[k+2]+=add;
    if(k&&c[k]<=c[k-RS+1]) c.splice(k-RS,2*RS,c[k-RS],c[k+1],c[k-RS+2],c[k-RS+3]); // up against the run above: one run now, keeping the upper top
    syncCol(i); if(ground[i]<gTop) gTop=ground[i]; }
  for(const q of players){ if(q.sunk) continue; const ny=restY(q); if(Math.abs(q.x-x)<=w+30 && ny<q.y) q.y=ny; }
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
  // the top and bottom as generated, open air counting as bare ground at the world's bottom (nothing there shows anyway)
  const g0=x=>{ const v=ground0[clamp(x|0,0,WORLD_W-1)]; return v<Infinity?v:worldH; }, b0=x=>Math.min(worldH,base0[clamp(x|0,0,WORLD_W-1)]||worldH);
  let area=0; for(let x=0;x<WORLD_W;x+=8) area+=(b0(x)-g0(x))*8;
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
    for(let i=0;i<nClusters;i++){ const cx=rnd()*WORLD_W, cy=g0(cx)+14+rnd()*(b0(cx)-g0(cx)), show=on(cx,32);
      for(let j=0;j<14;j++){ const x=cx+(rnd()*2-1)*26, y=cy+(rnd()*2-1)*14; if(y<g0(x)+10) continue;
        const lt=rnd()<0.28, rx=0.9+rnd()*1.6, ry=0.7+rnd()*1.1, ro=rnd()*3;
        if(show){ c.fillStyle=lt?P.speckLight:P.speck; c.beginPath(); c.ellipse(x,y,rx,ry,ro,0,7); c.fill(); } } }
    if(B.rocks){
      c.lineJoin='round';
      for(let i=0;i<Math.round(area/2600);i++){ const x=rnd()*WORLD_W, y=g0(x)+18+rnd()*(b0(x)-g0(x)-10), rad=2.6+rnd()*4.2, pts=[];
        for(let k=0;k<6;k++){ const a=k/6*6.283+rnd()*0.5; pts.push([x+Math.cos(a)*rad*(0.8+rnd()*0.35),y+Math.sin(a)*rad*0.72*(0.8+rnd()*0.35)]); }
        if(!on(x,12)) continue;
        const pp=new Path2D(); pts.forEach((p,k)=>k?pp.lineTo(p[0],p[1]):pp.moveTo(p[0],p[1])); pp.closePath();
        c.strokeStyle=ink; c.lineWidth=1.4; c.stroke(pp); c.fillStyle=P.mid; c.fill(pp);
        c.save(); c.clip(pp); c.fillStyle=P.speckLight; c.beginPath(); c.ellipse(x-rad*0.25,y-rad*0.45,rad*0.8,rad*0.45,0,0,7); c.fill(); c.restore(); }
      for(let i=0;i<Math.max(3,Math.round(area/20000));i++){ const x=60+rnd()*(WORLD_W-120), y=g0(x)+45+rnd()*Math.max(10,b0(x)-g0(x)-60), show=on(x,40);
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
  buildGeo();
  for(let i=0;i<MAP_K;i++){ const T=terrainTile(terrainTiles,i,cw,ch,px); if(T.x0<=b&&T.x0+T.w>=a) paintTile(T,soilTiles[i]); }
  dirtyA=Infinity; dirtyB=-Infinity; terrainDirty=false;
}

/* ---------- outline ---------- */
// The ground's outline, rebuilt before each repaint. A run's top joins the top of a run in the next column when they overlap
// and each is the other's highest such neighbour; chains of joined tops are the surfaces (geo.tops). The same with the lowest
// neighbours gives the undersides (geo.bots, of runs with a bottom). Where a surface stops short of the world's edge, a side
// closes the outline (geo.sides, x, y0, y1 flat): down the run's whole height at a tip, or across to the run above where a
// cave or a hole starts or ends. Each chain: a..b (its first and last x), y[x-a], and for surfaces the debris p, the top as
// generated t0, the sun steps L and the stretches of each kind of surface (runs, as surfaceRuns gave them)
let geo={tops:[],bots:[],sides:[]};
function overUp(c,t,b){ for(let k=0;k<c.length;k+=RS) if(c[k]<b&&t<c[k+1]) return k; return -1; } // highest run in c overlapping t..b
function overDn(c,t,b){ for(let k=c.length-RS;k>=0;k-=RS) if(c[k]<b&&t<c[k+1]) return k; return -1; } // lowest
function buildGeo(){
  const tops=[], bots=[], sides=[], deep=worldH+10;
  let pT=[], pB=[];
  for(let x=0;x<WORLD_W;x++){
    const c=cols[x], p=x?cols[x-1]:null, cT=[], cB=[];
    for(let k=0;k<c.length;k+=RS){
      const t=c[k], b=c[k+1];
      let it=-1, ib=-1;
      if(p){ it=overUp(p,t,b); if(it>=0&&overUp(c,p[it],p[it+1])!==k) it=-1;
        ib=overDn(p,t,b); if(ib>=0&&overDn(c,p[ib],p[ib+1])!==k) ib=-1; }
      let T=it>=0?pT[it/RS]:null;
      if(!T){ T={a:x,y:[],p:[],t0:[]}; tops.push(T);
        if(p){ if(overUp(p,t,b)<0) sides.push(x,t,Math.min(b,deep)); else if(k) sides.push(x,c[k-RS+1],t); } }
      T.y.push(t); T.p.push(c[k+2]); T.t0.push(c[k+3]); cT[k/RS]=T;
      if(b<Infinity){ let B=ib>=0?pB[ib/RS]:null; if(!B){ B={a:x,y:[]}; bots.push(B); } B.y.push(b); cB[k/RS]=B; }
    }
    // surfaces in the last column that went no further end there
    if(p) for(let i=0;i<p.length;i+=RS){ const T=pT[i/RS]; if(T.a+T.y.length-1===x) continue;
      if(overUp(c,p[i],p[i+1])<0) sides.push(x-1,p[i],Math.min(p[i+1],deep)); else if(i) sides.push(x-1,p[i-RS+1],p[i]); }
    pT=cT; pB=cB;
  }
  for(const C of tops){ C.b=C.a+C.y.length-1; C.y=Float32Array.from(C.y); C.p=Float32Array.from(C.p); C.t0=Float32Array.from(C.t0); C.L=chainSun(C); C.runs=[0,1,2].map(k=>surfaceRuns(C,k)); }
  for(const C of bots){ C.b=C.a+C.y.length-1; C.y=Float32Array.from(C.y); }
  geo={tops,bots,sides};
}
// the ground's solid shape over columns a..b, for filling or clipping. Where neighbouring columns each hold one run and the two
// overlap (nearly everywhere), one strip follows the top along and the bottom back; elsewhere a quad joins each pair of
// overlapping runs (they overlap each other where runs fork or join, which a nonzero fill doesn't mind). Ground reaching
// down forever stops just below the world
function fillPath(a,b){
  const P=new Path2D(), deep=worldH+10; let top=null, bot=null;
  const flush=()=>{ if(!top) return; P.moveTo(top[0],top[1]); for(let i=2;i<top.length;i+=2) P.lineTo(top[i],top[i+1]); for(let i=bot.length-2;i>=0;i-=2) P.lineTo(bot[i],bot[i+1]); P.closePath(); top=bot=null; };
  for(let x=a;x<=b;x++){ const c=cols[x], d=x<WORLD_W-1?cols[x+1]:null;
    if(d&&c.length===RS&&d.length===RS&&d[0]<c[1]&&c[0]<d[1]){ if(!top){ top=[x,c[0]]; bot=[x,Math.min(c[1],deep)]; } top.push(x+1,d[0]); bot.push(x+1,Math.min(d[1],deep)); continue; }
    flush();
    for(let i=0;i<c.length;i+=RS){ const t=c[i], bt=Math.min(c[i+1],deep);
      if(!d){ P.rect(x,t,1,bt-t); continue; } // the last column: out to the world's edge
      for(let j=0;j<d.length;j+=RS) if(d[j]<c[i+1]&&c[i]<d[j+1]){ P.moveTo(x,t); P.lineTo(x+1,d[j]); P.lineTo(x+1,Math.min(d[j+1],deep)); P.lineTo(x,bt); P.closePath(); } } }
  flush();
  return P;
}
// the surfaces over a..b as one path, dy below them (the blast light's lip)
function topsPath(a,b,dy=0){
  const P=new Path2D();
  for(const C of geo.tops){ const s=Math.max(a,C.a), e=Math.min(b,C.b); if(s>e) continue;
    P.moveTo(s,C.y[s-C.a]+dy); for(let x=s+1;x<=e;x++) P.lineTo(x,C.y[x-C.a]+dy); }
  return P;
}
// the chain being painted, and its height, debris and sun step at x (held to its ends)
let CH=null;
const cy=x=>CH.y[clamp(x,CH.a,CH.b)-CH.a], cp=x=>CH.p[clamp(x,CH.a,CH.b)-CH.a], cL=x=>CH.L[clamp(x,CH.a,CH.b)-CH.a];

// points along x at irregular steps, fixed for the whole world so repainting part of it never shifts them
function xLattice(x0,step){ const a=[]; for(let x=x0;x<WORLD_W;x+=step(x)) a.push(x); return a; }
const DRIP_X=xLattice(6,x=>17+((x*7)%11)), CLOD_X=xLattice(5,x=>9+(x*13)%9), FLECK_X=xLattice(1,x=>3+(x*7)%4), TOOTH_X=xLattice(9,x=>19+((x*7)%17)), ROOT_X=xLattice(13,x=>31+((x*11)%23));
function firstAt(A,v){ let l=0,h=A.length; while(l<h){ const m=(l+h)>>1; if(A[m]<v) l=m+1; else h=m; } return l; } // first index with A[i]>=v
// what hangs under floating ground in each biome: rock teeth in the soil's colours, icicles, crystals
function toothTones(B){ return B===BIOMES.snow?{hi:'#ffffff',mid:'#d7eaf8',lo:'#9dbcdc'}:B.crystal?B.crystal:{hi:B.soil.mid,mid:B.soil.deep,lo:mixHex(B.soil.deep,'#10121e',0.35)}; }
function paintTile(T,S){
  const c=T.cv.getContext('2d'), px=T.px, lo=Math.max(0,Math.ceil(T.x0/2)*2), hi=Math.min(WORLD_W-2,Math.floor((T.x0+T.w)/2)*2);
  c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,T.cv.width,T.cv.height); c.setTransform(px,0,0,px,-T.x0*px,0);
  const cut=R=>R.filter(([a,b])=>b>=lo&&a<=hi).map(([a,b])=>[Math.max(a,lo),Math.min(b,hi)]); // this tile's share of each run
  const B=SCENE.biome, T0=SCENE.time, ink=inkColor();
  const tops=geo.tops.filter(C=>C.b>=lo-2&&C.a<=hi+2), bots=geo.bots.filter(C=>C.b>=lo-2&&C.a<=hi+2);
  c.save(); c.clip(fillPath(Math.max(0,Math.floor(T.x0)-1),Math.min(WORLD_W-1,Math.ceil(T.x0+T.w)+1)));
  c.drawImage(S.cv,S.x0,0,S.w,S.h);
  c.lineJoin='round'; c.lineCap='round';
  // sunlit and shaded slopes: cel steps along the surface (L), a cool band under slopes turned from the sun, faint by moonlight
  const nt=T0.moon?0.4:1, P=B.soil, shade=mixHex(P.deep,'#1c2350',0.4), lit=(a,k)=>mixHex(a,'#fff4d6',k);
  const band=(a,b)=>{ c.fillStyle=shade; c.globalAlpha=0.36*nt; shadeSteps(c,a,b,-1,22); shadeSteps(c,a,b,-2,12); c.globalAlpha=1; };
  // undersides: a band of deep soil going darker toward the edge, in the shade whatever the sun does
  for(const C of bots){ CH=C; const a=Math.max(C.a,lo-2), b=Math.min(C.b,hi+2); if(a>b) continue;
    c.strokeStyle=P.deep; c.lineWidth=26; strokeSurface(c,a,b); c.globalAlpha=0.55; c.strokeStyle=shade; c.lineWidth=12; strokeSurface(c,a,b); c.globalAlpha=1; }
  // freshly dug ground gets a dark rim; untouched ground keeps its top layer, in flat bands, with drips
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[1])){ band(a,b); c.strokeStyle=P.deep; c.lineWidth=7; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.strokeStyle=mixHex(P.base,P.speckLight,0.5); c.lineWidth=4; strokeSteps(c,a,b,1);
    c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.8),0.2); c.lineWidth=2; strokeSteps(c,a,b,2); c.globalAlpha=1; c.lineCap='round'; } }
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[0])){
    c.globalAlpha=0.45; c.strokeStyle=P.deep; c.lineWidth=24; strokeSurface(c,a,b); c.globalAlpha=1;
    band(a,b);
    c.strokeStyle=B.cap.lo; c.lineWidth=16; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.mid; c.lineWidth=11; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.hi; c.lineWidth=4; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt;
    c.lineWidth=11; c.strokeStyle=mixHex(B.cap.mid,B.cap.lo,0.45); strokeSteps(c,a,b,-2);
    c.lineWidth=4; c.strokeStyle=mixHex(B.cap.hi,B.cap.mid,0.65); strokeSteps(c,a,b,-1);
    c.lineWidth=10; c.strokeStyle=lit(B.cap.hi,0.15); strokeSteps(c,a,b,1);
    c.lineWidth=4; c.strokeStyle=lit(B.cap.hi,0.5); strokeSteps(c,a,b,2);
    c.globalAlpha=1; c.lineCap='round';
    c.fillStyle=B.cap.lo;
    for(let j=firstAt(DRIP_X,a+6);DRIP_X[j]<b-6;j++){ const x=DRIP_X[j], r=2+((x*13)%3); c.beginPath(); c.arc(x,cy(x)+7,r,0,Math.PI); c.fill(); }
  } }
  // loose debris: turned soil down to the old surface it sits on, lit along the top, flecked lighter. The top layer it
  // buried is wiped back to bare soil, deeper where the heap is thicker, so it dives under the heap instead of riding over it.
  const loose=[];
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[2])){ loose.push([C,a,b]);
    c.save(); c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)-2); for(let x=b;x>=a;x-=2) c.lineTo(x,cy(x)+cp(x)+Math.min(14,cp(x)*4)); c.closePath();
    c.clip(); c.drawImage(S.cv,S.x0,0,S.w,S.h); c.restore();
    c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)-2); for(let x=b;x>=a;x-=2) c.lineTo(x,cy(x)+cp(x)); c.closePath();
    c.fillStyle=mixHex(P.base,P.mid,0.4); c.fill();
    c.strokeStyle=P.deep; c.lineWidth=2.2; c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)+cp(x)); c.stroke();
    band(a,b);
    c.strokeStyle=mixHex(P.base,P.speckLight,0.45); c.lineWidth=5; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.lineWidth=5; c.strokeStyle=mixHex(P.base,P.mid,0.4); strokeSteps(c,a,b,-1);
    c.lineWidth=8; c.strokeStyle=mixHex(P.base,P.speckLight,0.45); strokeSteps(c,a,b,1);
    c.lineWidth=4; c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.75),0.2); strokeSteps(c,a,b,2); c.globalAlpha=1; c.lineCap='round';
    for(let j=firstAt(FLECK_X,a+1);FLECK_X[j]<b;j++){ const x=FLECK_X[j], p=cp(x); if(p<3) continue;
      c.fillStyle=(x*5)%3?P.speckLight:P.deep; c.beginPath(); c.arc(x,cy(x)+2.5+(p-3.5)*(((x*37)%10)/10),0.7+((x*11)%5)*0.2,0,7); c.fill(); }
  } }
  // time-of-day wash so the ground sits in the backdrop's light
  if(T0.fg){ c.globalCompositeOperation='multiply'; c.fillStyle=T0.fg; c.fillRect(T.x0,0,T.w,worldH); c.globalCompositeOperation='source-over'; }
  c.restore();
  // what hangs under floating ground: rock teeth (icicles on snow, crystals in slate), and roots under grassland. Placed by x,
  // on the flatter stretches of an underside, away from its ends
  const TT=toothTones(B), tw=T0.fg?(h=>fgColor(h)):(h=>h);
  for(const C of bots){ CH=C; const a=Math.max(C.a+8,lo-24), b=Math.min(C.b-8,hi+24);
    if(B===BIOMES.grass){ c.strokeStyle=tw('#6b4a2e'); c.lineCap='round';
      for(let j=firstAt(ROOT_X,a);ROOT_X[j]<=b;j++){ const x=ROOT_X[j], y=cy(x)-1, h=12+((x*7)%15), s=((x*3)%2)?1:-1;
        c.lineWidth=OW*1.6; c.strokeStyle=ink; c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x+s*5,y+h*0.35,x-s*4,y+h*0.65,x+s*3,y+h); c.stroke();
        c.lineWidth=1.3; c.strokeStyle=tw('#8a6440'); c.stroke(); } }
    for(let j=firstAt(TOOTH_X,a);TOOTH_X[j]<=b;j++){ const x=TOOTH_X[j], w=3+((x*5)%3), l=cy(x-w), r=cy(x+w);
      if(Math.abs(l-r)>7) continue; // too steep a stretch to hang from
      const len=(B.crystal?7:5)+((x*13)%9)*(B===BIOMES.snow?1.3:1), tip=[x+((x%3)-1)*1.5,Math.max(l,r)+len];
      c.beginPath(); c.moveTo(x-w,l-1); c.lineTo(tip[0],tip[1]); c.lineTo(x+w,r-1); c.closePath();
      c.lineJoin='round'; c.lineWidth=OW*1.4; c.strokeStyle=ink; c.stroke(); c.fillStyle=tw(TT.mid); c.fill();
      c.fillStyle=tw(TT.hi); c.beginPath(); c.moveTo(x-w*0.6,Math.min(l,r)); c.lineTo(tip[0]-0.3,tip[1]-len*0.35); c.lineTo(x-w*0.1,Math.min(l,r)); c.closePath(); c.fill(); }
  }
  // the ink outline: surfaces, undersides and the sides between them
  c.strokeStyle=ink; c.lineWidth=OW*2; c.lineJoin='round';
  for(const C of tops){ CH=C; const a=Math.max(C.a,lo-2), b=Math.min(C.b,hi+2); if(a<=b) strokeSurface(c,a,b,true); }
  for(const C of bots){ CH=C; const a=Math.max(C.a,lo-2), b=Math.min(C.b,hi+2); if(a<=b) strokeSurface(c,a,b,true); }
  c.beginPath(); for(let i=0;i<geo.sides.length;i+=3){ const x=geo.sides[i]; if(x<lo-4||x>hi+4) continue; c.moveTo(x,geo.sides[i+1]); c.lineTo(x,geo.sides[i+2]); } c.stroke();
  // clods resting on the loose heaps, placed by x so repaints don't shuffle them
  c.lineWidth=OW*1.2; const cc=B.chunks.map(fgColor);
  for(const [C,a,b] of loose){ CH=C; for(let j=firstAt(CLOD_X,a+5);CLOD_X[j]<b-4;j++){ const x=CLOD_X[j]; if(cp(x)<3||Math.abs(cy(x+3)-cy(x-3))>7) continue; // none on steep walls
    const k=2+((x*11)%5)*0.4, r=x*2.3, ux=Math.cos(r)*k, uy=Math.sin(r)*k, y=cy(x)-k*0.35;
    const A=[x-ux+uy*0.6,y-uy-ux*0.6], Bq=[x+ux*0.8+uy*0.8,y+uy*0.8-ux*0.8];
    c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x+ux-uy*0.5,y+uy+ux*0.5); c.lineTo(x-ux*0.5-uy*0.7,y-uy*0.5+ux*0.7); c.closePath();
    c.fillStyle=cc[(x*7)%3]; c.stroke(); c.fill();
    c.fillStyle='rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x,y); c.fill(); } }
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
// the x ranges (even x) along surface C of one kind of surface: 0 as generated, 1 dug below it (or opened up by a blast), 2 covered in loose debris
function surfaceRuns(C,kind){
  const out=[]; let s=-1, a=Math.ceil(C.a/2)*2, b=Math.min(WORLD_W-2,Math.floor(C.b/2)*2);
  for(let x=a;x<=b;x+=2){ const i=x-C.a, ok=(C.p[i]>0.8?2:!(C.y[i]-C.t0[i]<1.5)?1:0)===kind; if(ok&&s<0) s=x; if(!ok&&s>=0){ out.push([s,x]); s=-1; } }
  if(s>=0) out.push([s,b]); return out;
}
// how squarely each point of surface C faces the sun, in cel steps -2..2. The light comes from the sun's side (as on the
// vehicles), flatter the lower the sun sits; steep faces run a little darker.
function chainSun(C){
  const n=C.y.length, L=new Int8Array(n), hk=clamp(SUN.y/worldH*2.4,0.4,0.9), vk=-Math.sqrt(1-hk*hk);
  for(let i=0;i<n;i++){ const a=Math.max(0,i-6), b=Math.min(n-1,i+6), dy=C.y[b]-C.y[a], ln=Math.hypot(b-a,dy)||1, x=C.a+i;
    const d=dy/ln*clamp((SUN.x-x)/90,-1,1)*hk+(1-(b-a)/ln)*vk*0.3;
    L[i]=d>0.32?2:d>0.1?1:d<-0.32?-2:d<-0.1?-1:0; }
  return L;
}
// strokes the stretches of the chain's a..b whose step is at least k (at most k if k<0)
function strokeSteps(c,a,b,k){
  c.beginPath(); let on=false;
  for(let x=a;x<=b;x+=2){ const ok=k>0?cL(x)>=k:cL(x)<=k;
    if(ok){ if(on) c.lineTo(x,cy(x)); else { const x0=Math.max(a,x-1); c.moveTo(x0,cy(x0)); c.lineTo(x,cy(x)); on=true; } }
    else if(on){ c.lineTo(x-1,cy(x-1)); on=false; } }
  c.stroke();
}
// fills a band d deep under the stretches of the chain's a..b whose step is at most k (k<0), tapering off at their ends
function shadeSteps(c,a,b,k,d){
  for(let x=a;x<=b;x+=2){ if(cL(x)>k) continue; let e=x; while(e+2<=b&&cL(e+2)<=k) e+=2;
    if(e-x<8){ x=e; continue; } // too short to read as a shadow
    c.beginPath(); for(let i=x;i<=e;i+=2) c.lineTo(i,cy(i)-2); for(let i=e;i>=x;i-=2) c.lineTo(i,cy(i)+d*Math.min(1,(i-x+2)/14,(e-i+2)/14)); c.fill(); x=e; }
}
// strokes the chain from a to b every 2 (every 1 for the outline, whole, so its ends meet the sides)
function strokeSurface(c,a,b,whole){ c.beginPath(); const st=whole?1:2; for(let x=a;x<=b;x+=st){ if(x===a) c.moveTo(x,cy(x)); else c.lineTo(x,cy(x)); } if(whole&&(b-a)%st) c.lineTo(b,cy(b)); c.stroke(); }
