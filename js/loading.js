// Match loading: what a match would otherwise build in its first frames, or later at the moment it is first needed, is built
// before the first turn, behind a progress bar: the whole map's ground, the sky for every stage of the day (where there is the
// memory to keep all four: SKY_ALL), the tags' art at every aim, and two warm-up frames, one with the whole map in view and one
// with a blast, smoke and the post pass, so every scratch canvas is made at its full size and the GPU has rasterised every tile and
// met every blend mode, with nothing left to stall on once play starts. A generator stepped by update (loadStep) for LOAD_SLICE_MS
// a frame: the bar moves between slices, and the frames themselves don't matter (the quality watch is reset after: main.js)
'use strict';
const LOAD_SLICE_MS=100;
// The browser keeps its canvases on the GPU only up to a point: past it, each new one is drawn by the CPU and copied up every
// frame, and the whole match stalls (a 6-tile map with two full-size skies, some 500 MB, did on an RTX laptop; a 4-tile one at
// 420 MB did not). So the canvases a match keeps are held under CANVAS_BUDGET: the ground's (measured once painted), the skies'
// (backSetBytes) and SCRATCH_BYTES for the rest. Where two full-size skies won't fit, the hill layers get half their pixels;
// all four skies are kept at once only where they fit at that, and on a machine with 8 GB or more (Chrome reports no more
// than 8; a browser that doesn't say is taken to have it) that isn't a phone or tablet (SKY_ALL). Otherwise only the stage the
// match starts at is built ahead, and the rest a little a frame before each blend as before (backdrop.js)
const CANVAS_BUDGET=448e6, SCRATCH_BYTES=80e6;
let SKY_ALL=(navigator.deviceMemory??8)>=8&&!/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent), skyAll=false; // this machine; this match
let loadJob=null, loadMs=0; // the match being loaded; how long the last one took
function startLoading(){ loadJob=loadMatch(); loadMs=-performance.now(); $('#loading').hidden=false; loadShow(0,'Laying the ground'); if(document.fonts) document.fonts.load('700 18px Fredoka').catch(()=>{}); }
function loadShow(k,what){ const L=$('#loading'); L.querySelector('i').style.width=Math.round(k*100)+'%'; L.querySelector('span').textContent=what; }
// steps the job for a slice; true once it is done (and the bar is gone). A step may hand back a promise to wait on (the GPU's
// work: below), and the job stands still until it settles
let loadWait=null;
function loadStep(){
  if(!loadJob) return true;
  if(loadWait) return false;
  const end=performance.now()+LOAD_SLICE_MS; let r; do{ r=loadJob.next(); }while(!r.done&&performance.now()<end&&!(r.value instanceof Promise));
  if(r.done){ loadJob=null; loadMs+=performance.now(); $('#loading').hidden=true; return true; }
  if(r.value instanceof Promise){ const J=loadJob; loadWait=r.value.catch(()=>{}).then(()=>{ if(loadJob===J) loadWait=null; }); return false; }
  loadShow(r.value[0],r.value[1]); return false;
}
// Everything painted so far has only been recorded: the GPU rasterises a canvas when something first needs its pixels, and that
// wait would land on the first frames of play (0.7 to 1 s after a loading that looked done). Asking for the stage as a bitmap
// needs every pixel of it, and of each tile and layer drawn into it, so it makes the GPU finish them all; asynchronously, so the
// loading screen goes on being drawn meanwhile
function gpuDone(){ try{ return createImageBitmap(canvas).then(b=>{ if(b.close) b.close(); }); } catch(e){ return Promise.resolve(); } }
function* loadMatch(){
  // the ground: every tile, with its soil, a tile a step (paintTerrain does the nearest unpainted one each call)
  let n=0; while(terrainDirty){ paintTerrain(); yield [0.3*Math.min(1,++n/MAP_K),'Laying the ground']; }
  // the skies: the match starts at dawn; the other three stages too where they can all be kept under the budget
  const tb=terrainBytes(), fits=(sets,cap)=>tb+sets*backSetBytes(cap)+SCRATCH_BYTES<=CANVAS_BUDGET;
  backLayerPx=fits(2,BACK_LAYER_PX)?BACK_LAYER_PX:BACK_LAYER_PX/2; skyAll=SKY_ALL&&fits(4,backLayerPx);
  backKeys(); const ks=skyAll?DAY:[dayAt(0).a];
  for(let i=0;i<ks.length;i++){ const J=backJob(ks[i]); while(J.job){ backStep(J); yield [0.3+0.45*(i+Math.min(1,J.hillsDone/SKYLINE_COUNT))/ks.length,'Painting the '+TIMES[ks[i]].label.toLowerCase()+' sky']; } }
  // the tags' art at every aim each kind can take (vehicles.js), a step a call
  const todo=()=>artNeed.length+(artWant?[...artWant].reduce((s,t)=>s+artTodo(t,!reduceMotion).length,0):0), all=Math.max(1,todo());
  while(artWant||artNeed.length){ artTick(); yield [0.75+0.15*(1-todo()/all),'Measuring the vehicles']; }
  yield [0.9,'Warming up']; warmUp(); render(); yield gpuDone();
  yield [1,'Ready'];
}
// Two frames drawn and thrown away: the whole map in view (every tile, prop and diamond rasterised, and the minimap), then the
// start of play with a blast's light over everything, fiery and faint smoke, a flash and the post pass: the light, albedo, rim,
// faint-smoke, bloom, vignette and grain canvases are all made at their full size, every vehicle's sprite is drawn, and the
// GPU meets every blend mode. None of it is seen: the loading screen covers the stage
function warmUp(){
  const keepE=effects, keepP=particles, keepT=texts, keepZ=cam.zu, p=players[cur];
  try{
    setZoom(zoomMin(),true); effects=[]; particles=[]; texts=[]; render();
    setZoom(1,true); const y=p.y-VEH_BOX[p.type].cy;
    effects=[{kind:'light',x:p.x,y,r:WORLD_W*2,life:0.5,max:0.5}, {kind:'flash',x:p.x,y,r:40,c:'255,200,100',life:0.3,max:0.3,lit:true},
      {kind:'smoke',fire:true,x:p.x,y:y-10,r:18,vx:0,vy:0,life:2,max:2.2}, {kind:'smoke',faint:true,x:p.x+30,y:y-10,r:6,vx:0,vy:0,life:1,max:2}];
    render();
    if(players.some(q=>q.type==='skunk')) stinkCv=scratchCv(stinkCv,canvas.width,canvas.height); // (a stink cloud's layer: stink.js)
  } finally{ effects=keepE; particles=keepP; texts=keepT; setZoom(keepZ,true); }
}
