// Match loading: what a match would otherwise build in its first frames, or later at the moment it is first needed, is built
// before the first turn, behind a progress bar: the whole map's ground, the sky for the match's time of day, the tags' art at
// every aim, the glows every match meets, and two warm-up frames, one with the whole map in view and one with a blast, smoke and
// the post pass, so every scratch canvas is made at its full size and the GPU has met every blend mode. And the GPU is made to
// finish each piece as it is painted (gpuSync): painting only records the drawing, and the GPU rasterises a canvas when something
// first needs its pixels, which would be the first frames of play. A generator stepped by update (loadStep) for LOAD_SLICE_MS
// a frame: the bar moves between slices, and the frames themselves don't matter (the quality watch is reset after: main.js)
'use strict';
const LOAD_SLICE_MS=100;
// The browser keeps its canvases on the GPU only up to a point: past it, each new one is drawn by the CPU and copied up every
// frame, and the whole match stalls (a 6-tile map with two full-size skies, some 500 MB, did on an RTX laptop; a 4-tile one at
// 420 MB did not). So the canvases a match keeps are held under CANVAS_BUDGET: the ground's (measured once painted), the sky's
// (backSetBytes) and SCRATCH_BYTES for the rest. Where a full-size sky won't fit, the hill layers get half their pixels
const CANVAS_BUDGET=448e6, SCRATCH_BYTES=80e6;
let loadJob=null, loadMs=0; // the match being loaded; how long the last one took
function startLoading(){ loadJob=loadMatch(); loadWait=null; loadMs=-performance.now(); $('#loading').hidden=false; loadShow(0,'Laying the ground');
  if(document.fonts) for(const f of ['500 16px','600 13px','700 18px']) document.fonts.load(f+' Fredoka').catch(()=>{}); } // (the HUD's, the tags' and the floating text's weights, in case the menu never showed one)
function loadShow(k,what){ const L=$('#loading'); L.querySelector('i').style.width=Math.round(k*100)+'%'; L.querySelector('span').textContent=what; }
// steps the job for a slice; true once it is done (and the bar is gone). A step may hand back a promise to wait on (the GPU's
// work: gpuSync), and the job stands still until it settles. A new match dropped the old job's wait (startLoading): settling, it
// leaves the new job's alone, and a restart during the wait would otherwise hold every later match on the loading screen
let loadWait=null;
function loadStep(){
  if(!loadJob) return true;
  if(loadWait) return false;
  const end=performance.now()+LOAD_SLICE_MS; let r; do{ r=loadJob.next(); }while(!r.done&&performance.now()<end&&!(r.value instanceof Promise));
  if(r.done){ loadJob=null; loadMs+=performance.now(); $('#loading').hidden=true; return true; }
  if(r.value instanceof Promise){ const J=loadJob; loadWait=r.value.catch(()=>{}).then(()=>{ if(loadJob===J) loadWait=null; }); return false; }
  loadShow(r.value[0],r.value[1]); return false;
}
// The GPU made to finish canvas cv (a promise that settles once it has). Painting only records the drawing: the GPU rasterises a
// canvas when something first needs its pixels. A bitmap of one pixel of it needs them (its making is queued behind the painting),
// and reading that pixel back, from a canvas the GPU never holds, waits until they are there: the wait blocks the page, so the
// pieces are synced one by one as they are painted, each wait at most one piece's raster. cv itself is never read back (a canvas
// read back is soon drawn without the GPU). The bitmap alone, without the read, settles at once with the pixels still to come: a
// match loaded that way opened on a frozen first banner, up to a second while the GPU caught up with the whole map
let gpuProbe=null;
function gpuSync(cv){
  try{ return createImageBitmap(cv,0,0,1,1).then(b=>{ const p=gpuProbe||(gpuProbe=document.createElement('canvas')); if(p.width!==1||p.height!==1) p.width=p.height=1;
    const g=p.getContext('2d',{willReadFrequently:true}); g.drawImage(b,0,0); g.getImageData(0,0,1,1); if(b.close) b.close(); }).catch(()=>{}); }
  catch(e){ return Promise.resolve(); }
}
// the pieces painted since the last look, each made ready in turn (gpuSync): a ground tile once painted at this size (its key),
// a hill layer of the set being built (J) once finished at this resolution
function* gpuTiles(){ for(const T of terrainTiles) if(T&&T.ckey===terrainCKey&&T.key===soilKey&&T.gpu!==T.key){ T.gpu=T.key; yield gpuSync(T.cv); } }
function* gpuHills(J){ for(let i=0;i<J.hillsDone;i++){ const L=J.hills[i]; if(L&&L.gpu!==J.key){ L.gpu=J.key; yield gpuSync(L.cv); } } }
function* loadMatch(){
  // the ground, every tile with its soil (paintTerrain does the nearest unpainted one each call), then the sky at the match's time
  // of day; both again should the stage change shape or size meanwhile (a phone going full screen on Start match: viewport.js), so
  // the first turn never opens on a map still being repainted, a tile a frame, under a sky being rebuilt
  for(let pass=0;;pass++){
    let n=0; while(terrainDirty){ paintTerrain(); yield [0.3*Math.min(1,++n/MAP_K),'Laying the ground']; yield* gpuTiles(); }
    backLayerPx=terrainBytes()+backSetBytes(BACK_LAYER_PX)+SCRATCH_BYTES<=CANVAS_BUDGET?BACK_LAYER_PX:BACK_LAYER_PX/2;
    backKeys(); const J=backJob(dayKey);
    while(J.job){ backStep(J); yield [0.3+0.45*Math.min(1,J.hillsDone/SKYLINE_COUNT),'Painting the '+SCENE.time.label.toLowerCase()+' sky']; yield* gpuHills(J); }
    backPrep(dayKey,0); backKeys(); const S=backSets[dayKey]; // (a replacement set built beside an old one is swapped in: backdrop.js)
    if(pass>=3||!terrainDirty&&S&&S.key===backKey&&!S.job) break;
  }
  // the tags' art at every aim each kind can take (vehicles.js), a step a call
  const todo=()=>artNeed.length+(artWant?[...artWant].reduce((s,t)=>s+artTodo(t,!reduceMotion).length,0):0), all=Math.max(1,todo());
  while(artWant||artNeed.length){ artTick(); yield [0.75+0.15*(1-todo()/all),'Measuring the vehicles']; }
  yield [0.9,'Warming up']; warmUp(); render(); yield gpuSync(canvas);
  yield [1,'Ready'];
}
// Two frames drawn and thrown away: the whole map in view (every tile, prop and diamond rasterised, and the minimap), then the
// start of play with a blast's light over everything, its flash, fiery and faint smoke, a spark and the post pass: the light, albedo,
// rim, faint-smoke, bloom, vignette and grain canvases are all made at their full size, every vehicle's sprite is drawn, and the
// GPU meets every blend mode. None of it is seen: the loading screen covers the stage
function warmUp(){
  const keepE=effects, keepP=particles, keepT=texts, keepZ=cam.zu, p=players[cur];
  try{
    setZoom(zoomMin(),true); effects=[]; particles=[]; texts=[]; render();
    setZoom(1,true); const y=p.y-VEH_BOX[p.type].cy;
    effects=[{kind:'light',x:p.x,y,r:WORLD_W*2,life:0.5,max:0.5}, {kind:'flash',x:p.x,y,r:40,life:0.3,max:0.3,lit:true},
      {kind:'smoke',fire:true,x:p.x,y:y-10,r:18,vx:0,vy:0,life:2,max:2.2}, {kind:'smoke',faint:true,x:p.x+30,y:y-10,r:6,vx:0,vy:0,life:1,max:2}];
    particles=[{kind:'spark',x:p.x+10,y:y-20,vx:0,vy:0,life:0.3,s:1.6,c:'#ffd84a'}];
    warmGlows(); render();
    if(players.some(q=>q.type==='skunk')) stinkCv=scratchCv(stinkCv,canvas.width,canvas.height); // (a stink cloud's layer: stink.js)
  } finally{ effects=keepE; particles=keepP; texts=keepT; setZoom(keepZ,true); }
}
// The glows every match meets, so their sprites (fx.js) are made now and not at the first shot or blast: the blast flash at this
// time of day and the bloom's light in the blast's and fire's colours, the muzzle sparks, the shells' halos, the crates' glows, and
// the stink cloud's lobes and the Phoenix's plasma where one plays. A weapon's own tint is still made at its first use (there are dozens)
function warmGlows(){
  flashGlow(null,nightK()); for(const c of ['255,210,140','255,170,80',...Object.values(CRATE_KINDS).map(K=>K.glow)]) bloomGlow(c);
  for(const c of ['#ffd84a','#ffd166']) sparkGlow(c); haloGlow(true); haloGlow(false);
  if(players.some(q=>q.type==='skunk')) stinkLooks();
  if(players.some(q=>q.type==='thunderbird')) for(const P of Object.values(TPAL)) orbGlow(P.orb);
}
