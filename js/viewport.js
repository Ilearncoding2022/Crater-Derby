// Canvas sizing, rotation handling and the camera (flight follow, victory close-up)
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
  scale=r.width/WORLD_W;
  const h=r.height/scale;
  if(!ground) worldH=h; else if(Math.abs(h-worldH)>0.5) remapHeight(h);
  terrainDirty=true;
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
}
window.addEventListener('resize',resize);

/* ---------- camera ---------- */
const cam={x:480,y:260,z:1,bump:0,sx:0,sy:0};
const END_Z=1.3; // victory close-up zoom; the terrain cache is canvas-sized, so more than this softens its outlines
const BACK_PAD=20; // world units the backdrop layers reach past each world edge, so shake can't open a gap (max shake is 15)
function rollShake(){ // one shake offset per frame, shared by every depth layer and the bloom pass
  cam.sx=cam.sy=0; if(shake>0.2){ cam.sx=(Math.random()*2-1)*shake; cam.sy=(Math.random()*2-1)*shake; }
}
// k = extra scale factor (bloom canvas uses 0.25). d = depth: 1 is the ground, smaller follows the camera's zoom, pan and shake less.
function camTransform(c,k,d=1){
  const z0=cam.z*(1+cam.bump), z=d===1?z0:1+(z0-1)*d, cx=d===1?cam.x:WORLD_W/2+(cam.x-WORLD_W/2)*d, cy=d===1?cam.y:worldH/2+(cam.y-worldH/2)*d;
  const a=dpr*scale*z*k; // same operation order as before, so the ground (d=1) gets bit-identical transforms
  let ex=dpr*scale*k*(WORLD_W/2-cx*z)+cam.sx*d*dpr*scale*k, ey=dpr*scale*k*(worldH/2-cy*z)+cam.sy*d*dpr*scale*k;
  // backdrop layers: never let the padded world rect uncover a view edge
  if(d<1){ const p=BACK_PAD*a; ex=clamp(ex,c.canvas.width-a*WORLD_W-p,p); ey=clamp(ey,c.canvas.height-a*worldH-p,p); }
  c.setTransform(a,0,0,a,ex,ey);
}
function updateCamera(dt){
  let tx=WORLD_W/2, ty=worldH/2, tz=1;
  if(phase==='flight' && projectiles.length){
    let sx=0,sy=0; for(const pr of projectiles){ sx+=pr.x; sy+=pr.y; } sx/=projectiles.length; sy/=projectiles.length;
    // keep both vehicles in view: zoom only as far as their spread allows
    const xs=players.map(q=>q.x).concat([sx]); const spread=Math.max(...xs)-Math.min(...xs)+240;
    tz=clamp(Math.min(1.15, WORLD_W/spread),1,1.15);
    tx=(sx+ (Math.min(...xs)+Math.max(...xs))/2)/2; ty=Math.min(sy+40, worldH/2+40);
  } else if(phase==='over'){ // the ending (match.js): close in a little above the winner, or settle between both wrecks for a draw
    const [a,b]=players; if(overWin){ tz=END_Z; tx=overWin.x; ty=overWin.y-40; } else { tz=1.08; tx=(a.x+b.x)/2; ty=(a.y+b.y)/2-30; }
  }
  const hw=WORLD_W/(2*tz), hh=worldH/(2*tz);
  tx=clamp(tx,hw,WORLD_W-hw); ty=clamp(ty,hh,worldH-hh);
  const k=phase!=='over'?1-Math.exp(-dt*4):reduceMotion?1:1-Math.exp(-dt*2.2); // reduced motion: the ending cuts to its framing
  cam.x+=(tx-cam.x)*k; cam.y+=(ty-cam.y)*k; cam.z+=(tz-cam.z)*k;
  cam.bump*=Math.exp(-dt*6);
}
