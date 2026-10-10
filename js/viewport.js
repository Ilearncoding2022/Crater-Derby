// Canvas sizing, rotation handling and the scrolling camera (turn framing, shell follow, manual pan and look-up, victory close-up) with its view spans
'use strict';

/* ---------- sizing ---------- */
// Every frame repaints the whole canvas several times (sky, bloom, grading, grain), so cost grows with its pixel count.
// Past this budget the canvas renders smaller and the browser scales it up, which blurs the ink outlines.
// The default covers a 1280x900 stage at 2x; main.js lowers it on machines that can't keep up (and raises it back when they can).
const MAX_CANVAS_PX=5e6;
let maxCanvasPx=MAX_CANVAS_PX;
function resize(){
  const r=$('#stage').getBoundingClientRect();
  if(r.width<1||r.height<1) return; // stage hidden (menu/results): keep the last good size
  dpr=Math.min(window.devicePixelRatio||1, Math.sqrt(maxCanvasPx/(r.width*r.height)));
  const w=Math.round(r.width*dpr), h0=Math.round(r.height*dpr); // (set only when changed: setting a size, even the same, is new pixels)
  if(canvas.width!==w) canvas.width=w; if(canvas.height!==h0) canvas.height=h0;
  scale=r.width/VIEW_W; // css px per world unit: the stage shows VIEW_W units across, and the camera scrolls the rest
  const h=r.height/scale;
  if(!ground) worldH=viewH=h; else if(Math.abs(h-viewH)>0.5){ const k=h/viewH; viewH=h; if(!lockOn) remapHeight(worldH*k); } // a world grown taller than the view keeps its share (linked over wifi it stays as made, the same on both devices: the camera shows more or less of it)
  terrainDirty=true; markGeo(); terrainVer++; // paintTerrain sees what changed: the world's height (all of it, now) or only the density (a tile a frame)
}
// the stage changed shape mid-match (rotation, address bar): stretch the world vertically to h, as much as the view changed
function remapHeight(h){
  const k=h/worldH; worldH=h; hazD*=k; // (the hazard's surface keeps its place against the ground: hazard.js)
  for(let x=0;x<WORLD_W;x++){ const c=cols[x]; for(let j=0;j<c.length;j+=RS){ c[j]*=k; c[j+1]*=k; c[j+2]*=k; c[j+3]*=k; if(c[j+1]===Infinity) c[j]=Math.min(h-12,c[j]); }
    syncCol(x); base0[x]*=k; if(base0[x]===Infinity) ground0[x]=Math.min(h-12,ground0[x]*k); else ground0[x]*=k; }
  for(const p of terra.pieces){ for(let i=0;i<p.top.length;i++){ p.top[i]*=k; p.bot[i]*=k; } if(p.bot[0]===Infinity) for(let i=0;i<p.top.length;i++) p.top[i]=Math.min(h-12,p.top[i]); }
  for(const v of terra.caves) for(const gs of v.g) for(let i=0;i<gs.length;i++) gs[i]*=k;
  for(const cr of craters) cr.y*=k;
  kothRemap(k); // King of the Hill's summit, zone, bedrock and undiggable ground (koth.js)
  for(const d of diamonds){ d.y*=k; gemFit(d); } keepDiamonds(0,WORLD_W-1);
  const sy=o=>{ if(o.y!==undefined) o.y*=k; };
  // what stands on the ground or hangs over it: crates (falling ones keep their share of the way down), walls of ice, lava, stink
  // clouds and Frost Mines
  for(const c of crates){ c.y*=k; c.y0*=k; c.land*=k; if(c.fall) c.fall.y*=k; }
  for(const W of iceWalls){ W.cap*=k; for(let i=0;i<W.base.length;i++) W.base[i]*=k; }
  for(const c of stinks){ c.y*=k; c.dy*=k; }
  [lavas,mines].forEach(a=>a.forEach(sy));
  for(const pr of projectiles){ pr.y*=k; if(pr.py!==undefined) pr.py*=k; pr.trail.forEach(sy); }
  [particles,effects,texts,motes,clouds,SCENE.stars].forEach(a=>a.forEach(sy));
  remapSkyline(k); remapWeather(k);
  SUN.y*=k; cam.y*=k;
  for(const q of players){ q.y*=k; if(q.air||q.fall||q.sunk) continue; const ny=restY(q); if(ny<Infinity) q.y=ny; }
  gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
}
window.addEventListener('resize',resize);

/* ---------- camera ---------- */
// x,y,z: where it looks and its zoom. man, manY: a spot the player dragged or scrolled to (each axis on its own), which overrides
// the automatic framing until the phase changes (firing included). hitX: the latest impact, held on while the dust settles.
// fy: where it stood up and down as the shot left (the flight holds there while it can). zu: the player's own zoom (the − + buttons, keys, pinch, wheel), 1 down to zoomMin(), kept until they change it.
const cam={x:VIEW_W/2,y:260,fy:260,z:1,zu:1,bump:0,sx:0,sy:0,man:null,manY:null,ph:'',hitX:null};
// how far above the ground's own framing a drag can look, in world units: past the top of the highest arc any shell can fly
const LOOK_UP=2400;
const ZOOM_MIN=0.25, ZOOM_STEP=Math.SQRT2; // zoomed all the way out the view is four times as wide and tall; the buttons get there in 4 steps
const zoomMin=()=>Math.max(ZOOM_MIN,VIEW_W/WORLD_W); // but never wider than the world (a tiny map)
// the y range the camera's centre can take at zoom z: the world's top to its bottom, where it's taller than the view. The world's
// bottom never lifts off the screen's bottom, so zoomed out past the world's height the ground sits on the bottom edge and the
// extra is sky. Taller, it can also look up to a whole view over the world's top (twice as much as the world overflows the view,
// so it sets in smoothly), so a vehicle on the highest ground gets the same framing as any other, not pinned near the view's top
// edge. look: a drag can go LOOK_UP higher
function camYRange(z,look){ const hh=viewH/(2*z), hi=worldH-hh; return [Math.min(hh,hi)-(look?LOOK_UP:clamp(2*(hi-hh),0,2*hh)),hi]; }
// the player zooms: now = at once (pinch, wheel), else the camera eases there
function setZoom(z,now){
  cam.zu=clamp(z,zoomMin(),1); updateZoomBtns();
  if(now&&phase!=='over'){ cam.z=cam.zu; const hw=VIEW_W/(2*cam.z), [y0,y1]=camYRange(cam.z,true); cam.x=clamp(cam.x,hw,WORLD_W-hw); cam.y=clamp(cam.y,y0,y1); }
}
function updateZoomBtns(){ $('#zoomOut').classList.toggle('off',cam.zu<=zoomMin()+1e-3); $('#zoomIn').classList.toggle('off',cam.zu>=1-1e-3); }
const END_Z=1.3; // victory close-up zoom; the terrain cache is canvas-sized, so more than this softens its outlines
// Hit-stop: a hard hit (HIT_STOP_DMG or more damage, or a long-flight bonus of HIT_STOP_FLIGHT or more) freezes the game for
// HIT_STOP_S with a camera punch. Kill cam: a vehicle knocked out slows the game to KILL_SLOW for KILL_S (wall clock) while the
// camera closes in on the wreck at KILL_Z, between letterbox bars; any tap or key cuts it short. Reduced motion has neither.
const HIT_STOP_DMG=50, HIT_STOP_FLIGHT=1.8, HIT_STOP_S=0.12, KILL_S=1.5, KILL_SLOW=0.25, KILL_Z=1.2;
let hitStopT=0, killCam=null; // seconds of freeze left; {q, t: seconds left}
function hitStop(){ if(reduceMotion||phase==='over') return; hitStopT=Math.max(hitStopT,HIT_STOP_S); cam.bump=Math.max(cam.bump,0.16); shake=Math.max(shake,8); }
function startKillCam(q){ if(reduceMotion||phase==='over') return; killCam={q,t:KILL_S}; tagText(q,'K.O.','#ffd23f',1.6); }
// eased 0..1 for the letterbox bars: in over the first 0.2 s, out over the last 0.25
const killCamK=()=>killCam?clamp(Math.min((KILL_S-killCam.t)/0.2,killCam.t/0.25),0,1):0;
function skipKillCam(){ killCam=null; }
window.addEventListener('pointerdown',skipKillCam); window.addEventListener('keydown',skipKillCam);
// the letterbox bars, in screen space over everything but the minimap
function drawKillBars(){
  const k=killCamK(); if(k<=0) return;
  const W=canvas.width, H=canvas.height, h=Math.round(H*0.075*k);
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle='rgba(8,6,16,.88)'; ctx.fillRect(0,0,W,h); ctx.fillRect(0,H-h,W,h); ctx.restore();
}
const BACK_PAD=20; // world units the backdrop layers reach past their span, so shake can't open a gap (max shake is 15)
function rollShake(){ // one shake offset per frame, shared by every depth layer and the bloom pass
  cam.sx=cam.sy=0; if(shake>0.2){ cam.sx=(Math.random()*2-1)*shake; cam.sy=(Math.random()*2-1)*shake; }
}
// The world x range a layer at depth d can ever show. A deeper layer pans less (see camTransform), so it needs less than
// the full world: at d=1 it is 0..WORLD_W, at d=0 just the one view in the middle. Zoom 1 is the widest case: zoomed out, the
// camera can't pan as close to the world's ends, which more than makes up for a deep layer's (barely) wider view.
function layerSpan(d){ const m=(WORLD_W-VIEW_W)*(1-d)/2; return [m,WORLD_W-m]; }
// the world x range visible right now at depth d, shake included
function viewSpan(d=1){
  const z0=cam.z*(1+cam.bump), z=1+(z0-1)*d, cx=d===1?cam.x:WORLD_W/2+(cam.x-WORLD_W/2)*d, h=VIEW_W/(2*z)+Math.abs(cam.sx)*d;
  return [cx-h,cx+h];
}
// k = extra scale factor (bloom canvas uses 0.25). d = depth: 1 is the ground, smaller follows the camera's zoom, pan and shake less.
function camTransform(c,k,d=1){
  const z0=cam.z*(1+cam.bump), z=d===1?z0:1+(z0-1)*d, cx=d===1?cam.x:WORLD_W/2+(cam.x-WORLD_W/2)*d, cy=d===1?cam.y:worldH/2+(cam.y-worldH/2)*d;
  const a=dpr*scale*z*k; // same operation order as before, so the ground (d=1) gets bit-identical transforms
  let ex=dpr*scale*k*(VIEW_W/2-cx*z)+cam.sx*d*dpr*scale*k, ey=dpr*scale*k*(viewH/2-cy*z)+cam.sy*d*dpr*scale*k;
  if(d===1){ ex=Math.round(ex); ey=Math.round(ey); } // whole device pixels: at zoom 1 the terrain tiles copy across unfiltered, and stay crisp
  // backdrop layers: never let the padded layer rect uncover a view edge. Looking up slides them down by d times the lift
  // (the sky strip reaches that far above the world's top; the hill layers are clear above their ridges anyway)
  if(d<1){ const [x0,x1]=layerSpan(d), p=BACK_PAD*a; ex=clamp(ex,c.canvas.width-a*x1-p,p-a*x0); ey=clamp(ey,c.canvas.height-a*worldH-p,p+a*d*LOOK_UP); }
  c.setTransform(a,0,0,a,ex,ey);
}
// a point on the page (clientX/Y) in world units: camTransform at the ground's depth, undone (in css pixels)
function toWorld(px,py){
  const r=canvas.getBoundingClientRect(), z=cam.z*(1+cam.bump), a=scale*z;
  return {x:(px-r.left-scale*(VIEW_W/2-cam.x*z)-cam.sx*scale)/a, y:(py-r.top-scale*(viewH/2-cam.y*z)-cam.sy*scale)/a};
}
// where the camera wants to be this frame: {x,y,z,r}, r = how fast it eases there (per second). CAM_LOW: in the banner and aim the
// view's centre sits this share of its height over the active vehicle (so the vehicle is that far below the middle)
const CAM_LOW=0.22;
function camTarget(){
  let tx=cam.x, ty=cam.y, tz=cam.zu, r=4; // (y only moves where the world is taller than the view: camYRange)
  const vw=VIEW_W/cam.zu; // the view's width at the player's zoom
  const p=players[cur], o=p&&targetOf(p);
  if(phase==='over'){ // the ending (match.js): close in a little above the winners, or settle between the wrecks for a draw
    const qs=overWin||players, x0=Math.min(...qs.map(q=>q.x)), x1=Math.max(...qs.map(q=>q.x)), my=qs.reduce((s,q)=>s+q.y,0)/qs.length;
    r=reduceMotion?Infinity:2.2; // reduced motion: the ending cuts to its framing
    if(overWin){ tz=clamp(VIEW_W*0.8/Math.max(1,x1-x0),zoomMin(),END_Z); tx=(x0+x1)/2; ty=my-40; } // widening to take in every winner
    else { tz=1.08; ty=my-30; tx=x1-x0<VIEW_W*0.7||cam.hitX===null?(x0+x1)/2:cam.hitX; } // too far apart for all: the last blast
  } else if(killCam){ const q=killCam.q; tx=q.x; ty=q.y-40; tz=KILL_Z; r=5; } // a knockout: in on the wreck, whatever the player had panned to
  else if(cam.man!==null){ tx=cam.man; r=14; }
  else if(phase==='flight'&&projectiles.length){
    // the shells' mean position, led along their flight so the view runs ahead of them (firmly held on screen by updateCamera)
    let sx=0,vx=0; for(const pr of projectiles){ sx+=pr.x; vx+=pr.vx; } sx/=projectiles.length; vx/=projectiles.length;
    // up and down it holds where the shot left from (cam.fy) while the shells already launched are inside the view's middle 60%,
    // and rises and falls only to keep them there: up past the world's top too (updateCamera), at any zoom
    const sy=launchedY(), hh=viewH/(2*cam.z); ty=sy===null?cam.fy:clamp(cam.fy,sy-hh*0.6,sy+hh*0.6);
    tx=sx+clamp(vx*14,-vw*0.3,vw*0.3); r=6;
  } else if(phase==='settle'){ if(cam.hitX!==null) tx=cam.hitX; } // (and y stays where the shell's flight left it)
  else if(p){ // banner and aim: the active vehicle, shifted toward its enemy (both in view when they're close), low in the view (sky over it)
    const vh=viewH/cam.zu, e=o||p; tx=p.x+clamp((e.x-p.x)/2,-vw*0.25,vw*0.25); ty=p.y+clamp((e.y-p.y)/2,-vh*0.2,vh*0.2)-vh*CAM_LOW; r=3.5; } // (no enemy up, King of the Hill's respawning: just it)
  return {x:tx,y:ty,z:tz,r};
}
// the mean height of the shells in flight that have left the gun (a salvo's later ones wait at it), or null while none has
function launchedY(){ let s=0, n=0; for(const pr of projectiles) if(!(pr.wait>0)){ s+=pr.y; n++; } return n?s/n:null; }
function updateCamera(dt){
  if(phase!==cam.ph){ cam.ph=phase; cam.man=cam.manY=null; if(phase==='flight'||phase==='aim') cam.hitX=null; if(phase==='flight') cam.fy=cam.y; } // a new phase (or a shot) ends any manual pan
  const T=camTarget(), k=1-Math.exp(-dt*T.r);
  cam.z+=(T.z-cam.z)*k;
  // following a shell, the camera can rise as high as a drag can look, so a lob stays in view even with the whole world on screen
  const follow=phase==='flight'&&cam.man===null&&projectiles.length>0;
  const hw=VIEW_W/(2*cam.z), hh=viewH/(2*cam.z), [ya,yb]=camYRange(cam.z,cam.manY!==null||follow), [yl]=camYRange(cam.z,true);
  if(cam.manY!==null) T.y=cam.manY; // a vertical drag holds on its own, even while the shell follow runs x
  cam.x+=(clamp(T.x,hw,WORLD_W-hw)-cam.x)*k; cam.y+=(clamp(T.y,ya,yb)-cam.y)*k;
  // a fast shell outruns any easing: keep the live ones within the middle 76% of the view (and the launched ones' height within 80%)
  if(follow){ let sx=0; for(const pr of projectiles) sx+=pr.x; sx/=projectiles.length; cam.x=clamp(cam.x,sx-hw*0.76,sx+hw*0.76);
    const sy=launchedY(); if(sy!==null&&cam.manY===null) cam.y=clamp(cam.y,sy-hh*0.8,Math.max(sy-hh*0.8,Math.min(sy+hh*0.8,yb))); }
  cam.x=clamp(cam.x,hw,WORLD_W-hw); cam.y=clamp(cam.y,yl,yb); // once a drag lets go, the ease above brings it back down
  cam.bump*=Math.exp(-dt*6);
}
// jump straight to the automatic framing (match start)
function snapCamera(){ cam.man=cam.manY=null; cam.ph=phase; const T=camTarget(); cam.z=T.z; const hw=VIEW_W/(2*cam.z); cam.x=clamp(T.x,hw,WORLD_W-hw); const [y0,y1]=camYRange(cam.z); cam.y=clamp(T.y,y0,y1); }
// manual pan to world x (drag, wheel, minimap), clamped to the world
function panTo(x){ const hw=VIEW_W/(2*cam.z); cam.man=clamp(x,hw,WORLD_W-hw); }
// manual look to world y (drag): up to LOOK_UP above the automatic framing, down to the bottom of the world
function panToY(y){ const [y0,y1]=camYRange(cam.z,true); cam.manY=clamp(y,y0,y1); }
