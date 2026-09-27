// Destructible ground: generation, height lookup, crater carving and the cached terrain painting
'use strict';

let terrainCv=null, terrainDirty=true, terrainSeed=12345;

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
  terrainSeed=Math.floor(Math.random()*2e9)+1;
  buildScene();
}
function gAt(x){ return ground[clamp(Math.round(x),0,WORLD_W-1)]; }
function carve(cx,cy,R){
  const x0=Math.max(0,Math.floor(cx-R)), x1=Math.min(WORLD_W-1,Math.ceil(cx+R));
  for(let x=x0;x<=x1;x++){
    const dx=x-cx; const d=Math.sqrt(Math.max(0,R*R-dx*dx));
    if(ground[x]<cy+d) ground[x]=Math.min(worldH-12, cy+d);
  }
  terrainDirty=true;
}
// Soil gradient + ~90 soft blobs, painted once per map and size. Craters only reshape the clip,
// so repainting after a hit is one image copy instead of 90 radial gradients.
let soilCv=null, soilKey='';
function paintSoil(w,h,top){
  if(!soilCv) soilCv=document.createElement('canvas');
  soilCv.width=w; soilCv.height=h;
  const c=soilCv.getContext('2d'); c.setTransform(dpr*scale,0,0,dpr*scale,0,0);
  const B=SCENE.biome;
  const g=c.createLinearGradient(0,top,0,worldH);
  g.addColorStop(0,B.soil[0]); g.addColorStop(0.35,B.soil[1]); g.addColorStop(1,B.soil[2]);
  c.fillStyle=g; c.fillRect(0,0,WORLD_W,worldH);
  let r=terrainSeed;
  const rnd=()=>{ r=(r*16807)%2147483647; return r/2147483647; };
  for(let i=0;i<90;i++){
    const x=rnd()*WORLD_W, y=ground[x|0]+rnd()*(worldH-ground[x|0]); const rad=14+rnd()*40;
    const bg=c.createRadialGradient(x,y,0,x,y,rad);
    const dark=rnd()>0.5; bg.addColorStop(0,dark?B.blobs[0]:B.blobs[1]); bg.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=bg; c.beginPath(); c.arc(x,y,rad,0,7); c.fill();
  }
}
function paintTerrain(){
  if(!terrainCv){ terrainCv=document.createElement('canvas'); }
  const w=Math.round(WORLD_W*dpr*scale), h=Math.round(worldH*dpr*scale);
  if(terrainCv.width!==w||terrainCv.height!==h){ terrainCv.width=w; terrainCv.height=h; } // resizing reallocates, so only when needed
  const c=terrainCv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,w,h); c.setTransform(dpr*scale,0,0,dpr*scale,0,0);
  const top=Math.min(...ground);
  const key=terrainSeed+':'+w+'x'+h;
  if(key!==soilKey){ paintSoil(w,h,top); soilKey=key; }
  const B=SCENE.biome;
  c.beginPath(); c.moveTo(0,worldH+10);
  for(let x=0;x<WORLD_W;x+=2) c.lineTo(x,ground[x]); c.lineTo(WORLD_W-1,ground[WORLD_W-1]); c.lineTo(WORLD_W,worldH+10); c.closePath();
  // soil texture, clipped to the current ground shape
  c.save(); c.clip();
  c.drawImage(soilCv,0,0,WORLD_W,worldH);
  // grass band: thick soft top edge
  c.lineCap='round'; c.lineJoin='round';
  const grassG=c.createLinearGradient(0,top-6,0,top+18);
  grassG.addColorStop(0,B.top[0]); grassG.addColorStop(1,B.top[1]);
  c.strokeStyle=B.band; c.lineWidth=14; strokeSurface(c);
  c.strokeStyle=grassG; c.lineWidth=7; strokeSurface(c);
  c.strokeStyle=B.edge; c.lineWidth=2; c.translate(0,-2); strokeSurface(c); c.translate(0,2);
  // slope lighting: warm where the ground faces the sun, cool where it faces away
  c.lineWidth=4;
  for(let x=2;x<WORLD_W-2;x+=4){
    const sl=(ground[x+2]-ground[x-2])/4; const nl=Math.hypot(sl,1); const nx=sl/nl, ny=-1/nl;
    const lx=SUN.x-x, ly=SUN.y-ground[x]; const ll=Math.hypot(lx,ly); const dot=(nx*lx+ny*ly)/ll;
    if(dot>0.3){ c.strokeStyle=`rgba(255,205,130,${(dot-0.3)*0.55})`; }
    else if(dot<0){ c.strokeStyle=`rgba(50,50,110,${-dot*0.4})`; } else continue;
    c.beginPath(); c.moveTo(x,ground[x]+4); c.lineTo(x,ground[x]+26); c.stroke();
  }
  c.restore();
  terrainDirty=false;
}
function strokeSurface(c){ c.beginPath(); for(let x=0;x<WORLD_W;x+=2){ if(x===0) c.moveTo(x,ground[x]); else c.lineTo(x,ground[x]); } c.stroke(); }
