// Canvas sizing, rotation handling and the flight-following camera
'use strict';

/* ---------- sizing ---------- */
// Every frame repaints the whole canvas several times (sky, bloom, grading, grain), so cost grows with its pixel count.
// Past this budget the canvas renders smaller and the browser scales it up; the soft art hides the difference.
// main.js lowers it further on machines that can't keep up.
let maxCanvasPx=1.1e6;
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
  for(let x=0;x<WORLD_W;x++){ ground[x]=Math.min(h-12,ground[x]*k); ground0[x]=Math.min(h-12,ground0[x]*k); }
  for(const cr of craters) cr.y*=k;
  const sy=o=>{ o.y*=k; };
  for(const pr of projectiles){ pr.y*=k; if(pr.py!==undefined) pr.py*=k; pr.trail.forEach(sy); }
  [particles,effects,texts,motes,clouds,SCENE.stars].forEach(a=>a.forEach(sy));
  hills=hills.map(pts=>pts.map(y=>y*k));
  SUN.y*=k; cam.y*=k;
  for(const q of players) q.y=gAt(q.x)-8;
}
window.addEventListener('resize',resize);

/* ---------- camera ---------- */
const cam={x:480,y:260,z:1,bump:0};
function camTransform(c,k){ // k = extra scale factor (bloom canvas uses 0.25)
  const z=cam.z*(1+cam.bump); const a=dpr*scale*z*k;
  let ex=dpr*scale*k*(WORLD_W/2-cam.x*z), ey=dpr*scale*k*(worldH/2-cam.y*z);
  if(shake>0.2){ ex+=(Math.random()*2-1)*shake*dpr*scale*k; ey+=(Math.random()*2-1)*shake*dpr*scale*k; }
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
  }
  const hw=WORLD_W/(2*tz), hh=worldH/(2*tz);
  tx=clamp(tx,hw,WORLD_W-hw); ty=clamp(ty,hh,worldH-hh);
  const k=1-Math.exp(-dt*4);
  cam.x+=(tx-cam.x)*k; cam.y+=(ty-cam.y)*k; cam.z+=(tz-cam.z)*k;
  cam.bump*=Math.exp(-dt*6);
}
