// Canvas sizing, rotation handling and the scrolling camera (turn framing, shell follow, manual pan, victory close-up) with its view spans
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
  canvas.width=Math.round(r.width*dpr); canvas.height=Math.round(r.height*dpr);
  scale=r.width/VIEW_W; // css px per world unit: the stage shows VIEW_W units across, and the camera scrolls the rest
  const h=r.height/scale;
  if(!ground) worldH=h; else if(Math.abs(h-worldH)>0.5) remapHeight(h);
  markTerrain();
}
// the stage changed shape mid-match (rotation, address bar): stretch the world vertically so it still fills the view
function remapHeight(h){
  const k=h/worldH; worldH=h;
  for(let x=0;x<WORLD_W;x++){ ground[x]=Math.min(h-12,ground[x]*k); ground0[x]=Math.min(h-12,ground0[x]*k); pile[x]*=k; }
  for(const cr of craters) cr.y*=k;
  const sy=o=>{ if(o.y!==undefined) o.y*=k; }; // ember groups have no y of their own (they read the ground)
  for(const pr of projectiles){ pr.y*=k; if(pr.py!==undefined) pr.py*=k; pr.trail.forEach(sy); }
  [particles,effects,texts,motes,clouds,SCENE.stars].forEach(a=>a.forEach(sy));
  remapSkyline(k); remapWeather(k);
  SUN.y*=k; cam.y*=k;
  for(const q of players) q.y=gAt(q.x)-8;
  gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
}
window.addEventListener('resize',resize);

/* ---------- camera ---------- */
// x,y,z: where it looks and its zoom. man: a spot the player dragged or scrolled to, which overrides the automatic framing
// until the phase changes (firing included). hitX: the latest impact, held on while the dust settles.
const cam={x:VIEW_W/2,y:260,z:1,bump:0,sx:0,sy:0,man:null,ph:'',hitX:null};
const END_Z=1.3; // victory close-up zoom; the terrain cache is canvas-sized, so more than this softens its outlines
const BACK_PAD=20; // world units the backdrop layers reach past their span, so shake can't open a gap (max shake is 15)
function rollShake(){ // one shake offset per frame, shared by every depth layer and the bloom pass
  cam.sx=cam.sy=0; if(shake>0.2){ cam.sx=(Math.random()*2-1)*shake; cam.sy=(Math.random()*2-1)*shake; }
}
// The world x range a layer at depth d can ever show. A deeper layer pans less (see camTransform), so it needs less than
// the full world: at d=1 it is 0..WORLD_W, at d=0 just the one view in the middle. The camera clamp makes zoom 1 the widest case.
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
  let ex=dpr*scale*k*(VIEW_W/2-cx*z)+cam.sx*d*dpr*scale*k, ey=dpr*scale*k*(worldH/2-cy*z)+cam.sy*d*dpr*scale*k;
  if(d===1){ ex=Math.round(ex); ey=Math.round(ey); } // whole device pixels: at zoom 1 the terrain tiles copy across unfiltered, and stay crisp
  // backdrop layers: never let the padded layer rect uncover a view edge
  if(d<1){ const [x0,x1]=layerSpan(d), p=BACK_PAD*a; ex=clamp(ex,c.canvas.width-a*x1-p,p-a*x0); ey=clamp(ey,c.canvas.height-a*worldH-p,p); }
  c.setTransform(a,0,0,a,ex,ey);
}
// where the camera wants to be this frame: {x,y,z,r}, r = how fast it eases there (per second)
function camTarget(){
  let tx=cam.x, ty=worldH/2, tz=1, r=4;
  const p=players[cur], o=players[1-cur];
  if(phase==='over'){ // the ending (match.js): close in a little above the winner, or settle between both wrecks for a draw
    const [a,b]=players; r=reduceMotion?Infinity:2.2; // reduced motion: the ending cuts to its framing
    if(overWin){ tz=END_Z; tx=overWin.x; ty=overWin.y-40; }
    else { tz=1.08; ty=(a.y+b.y)/2-30; tx=Math.abs(a.x-b.x)<VIEW_W*0.7||cam.hitX===null?(a.x+b.x)/2:cam.hitX; } // too far apart for both: the last blast
  } else if(cam.man!==null){ tx=cam.man; r=14; }
  else if(phase==='flight'&&projectiles.length){
    // the shells' mean position, led along their flight so the view runs ahead of them (firmly held on screen by updateCamera)
    let sx=0,vx=0; for(const pr of projectiles){ sx+=pr.x; vx+=pr.vx; } sx/=projectiles.length; vx/=projectiles.length;
    tx=sx+clamp(vx*14,-VIEW_W*0.3,VIEW_W*0.3); r=6;
  } else if(phase==='settle'){ if(cam.hitX!==null) tx=cam.hitX; }
  else if(p&&o){ // banner and aim: the active vehicle, shifted toward its enemy (both in view when they're close)
    tx=p.x+clamp((o.x-p.x)/2,-VIEW_W*0.25,VIEW_W*0.25); r=3.5; }
  return {x:tx,y:ty,z:tz,r};
}
function updateCamera(dt){
  if(phase!==cam.ph){ cam.ph=phase; cam.man=null; if(phase==='flight'||phase==='aim') cam.hitX=null; } // a new phase (or a shot) ends any manual pan
  const T=camTarget(), k=1-Math.exp(-dt*T.r);
  cam.z+=(T.z-cam.z)*k;
  const hw=VIEW_W/(2*cam.z), hh=worldH/(2*cam.z);
  cam.x+=(clamp(T.x,hw,WORLD_W-hw)-cam.x)*k; cam.y+=(clamp(T.y,hh,worldH-hh)-cam.y)*k;
  // a fast shell outruns any easing: keep the live ones within the middle 76% of the view
  if(phase==='flight'&&cam.man===null&&projectiles.length){ let sx=0; for(const pr of projectiles) sx+=pr.x; sx/=projectiles.length; cam.x=clamp(cam.x,sx-hw*0.76,sx+hw*0.76); }
  cam.x=clamp(cam.x,hw,WORLD_W-hw); cam.y=clamp(cam.y,hh,worldH-hh);
  cam.bump*=Math.exp(-dt*6);
}
// jump straight to the automatic framing (match start)
function snapCamera(){ cam.man=null; cam.ph=phase; const T=camTarget(); cam.z=T.z; const hw=VIEW_W/(2*cam.z); cam.x=clamp(T.x,hw,WORLD_W-hw); cam.y=worldH/2; }
// manual pan to world x (drag, wheel, minimap), clamped to the world
function panTo(x){ const hw=VIEW_W/(2*cam.z); cam.man=clamp(x,hw,WORLD_W-hw); }
