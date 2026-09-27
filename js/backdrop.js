// Backdrop: sky, stars, sun or moon, clouds, parallax hills, horizon haze and wind streaks (the soft, painterly layer)
'use strict';

// Depths for the parallax (see camTransform): 1 moves with the ground, smaller moves and zooms less.
const SKY_D=0.08, CLOUD_D=0.18, STREAK_D=0.8;
function skylineDepth(i){ return SKYLINE_COUNT>1?0.3+0.3*i/(SKYLINE_COUNT-1):0.6; } // farthest 0.3 .. nearest 0.6
// What holds still for a whole match is painted once into offscreen layers: the sky gradient, the sun or moon with its halo,
// and each hill layer (the horizon haze baked into the nearest). Rebuilt when the scene, canvas size or world height changes.
const CAM_ZMAX=1.15*1.08; // flight zoom times the biggest hit bump
let backScene=null, backKey='', skyStrip=null, sunLayer=null, hillLayers=[];
// L: {cv,x,y,w,h}, reused. Paints world rect x,y,w,h at a density that is never upscaled at depth d's deepest zoom. cw: fixed pixel width.
function backLayer(L,x,y,w,h,d,paint,cw){
  let px=dpr*scale*(1+(CAM_ZMAX-1)*d); px=Math.min(px,Math.sqrt(8e6/(w*h))); // pixels per world unit, capped at 8 Mpx a layer
  L=L||{cv:document.createElement('canvas')}; Object.assign(L,{x,y,w,h});
  cw=cw||Math.max(1,Math.ceil(w*px)); const ch=Math.max(1,Math.ceil(h*px));
  if(L.cv.width!==cw||L.cv.height!==ch){ L.cv.width=cw; L.cv.height=ch; }
  const c=L.cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch);
  c.save(); c.setTransform(cw/w,0,0,ch/h,-x*cw/w,-y*ch/h); paint(c); c.restore();
  return L;
}
function buildBackdrop(){
  const T=SCENE.time, P=BACK_PAD, sx=SUN.x, sy=SUN.y;
  // sky gradient: it only varies with height, so a thin strip stretched across
  skyStrip=backLayer(skyStrip,-P,-P,WORLD_W+2*P,worldH+2*P,SKY_D,c=>{
    const sky=c.createLinearGradient(0,0,0,worldH);
    sky.addColorStop(0,T.sky[0]); sky.addColorStop(0.35,T.sky[1]); sky.addColorStop(0.62,T.sky[2]); sky.addColorStop(0.85,T.sky[3]); sky.addColorStop(1,T.sky[4]);
    c.fillStyle=sky; c.fillRect(-P,-P,WORLD_W+2*P,worldH+2*P); },4);
  // sun or moon, then its halo slid in behind (destination-over); the moon is a real crescent, its dark side cut away
  sunLayer=backLayer(sunLayer,sx-172,sy-172,344,344,SKY_D,c=>{
    c.fillStyle=T.sun; c.beginPath(); c.arc(sx,sy,T.moon?20:24,0,7); c.fill();
    if(T.moon){ c.globalCompositeOperation='destination-out'; c.beginPath(); c.arc(sx+8,sy-5,16,0,7); c.fill(); }
    const halo=c.createRadialGradient(sx,sy,10,sx,sy,170);
    halo.addColorStop(0,`rgba(${T.sunGlow},${T.moon?0.45:0.75})`); halo.addColorStop(0.3,`rgba(${T.sunGlow},${T.moon?0.15:0.28})`); halo.addColorStop(1,`rgba(${T.sunGlow},0)`);
    c.globalCompositeOperation='destination-over'; c.fillStyle=halo; c.fillRect(sx-172,sy-172,344,344); c.globalCompositeOperation='source-over'; });
  // hill layers, cropped to where they have paint
  hillLayers.length=Math.min(hillLayers.length,SKYLINE_COUNT);
  for(let i=0;i<SKYLINE_COUNT;i++){
    const near=i===SKYLINE_COUNT-1;
    const paint=c=>{ paintSkylineLayer(c,i);
      if(near){ const haze=c.createLinearGradient(0,worldH*0.45,0,worldH*0.75); // haze at horizon, held to the bottom so deep valleys show no edge
        haze.addColorStop(0,`rgba(${T.haze},0)`); haze.addColorStop(1,`rgba(${T.haze},.28)`);
        c.fillStyle=haze; c.fillRect(-P,worldH*0.45,WORLD_W+2*P,worldH*0.55+P); } };
    const top=paintedTop(paint);
    hillLayers[i]=backLayer(hillLayers[i],-P,top,WORLD_W+2*P,worldH+P-top,skylineDepth(i),c=>{ paint(c); extendEdges(c,P); });
  }
}
// topmost world y a layer paints at, found on a coarse probe (8 world units a pixel)
let probeCv=null;
function paintedTop(paint){
  const w=Math.ceil(WORLD_W/8), h=Math.ceil(worldH/8);
  if(!probeCv) probeCv=document.createElement('canvas');
  probeCv.width=w; probeCv.height=h; const c=probeCv.getContext('2d',{willReadFrequently:true});
  c.setTransform(1/8,0,0,1/8,0,0); paint(c);
  const a=c.getImageData(0,0,w,h).data;
  for(let i=3;i<a.length;i+=4) if(a[i]){ const row=Math.floor(i/4/w); return row?row*8-16:-BACK_PAD; }
  return worldH-8;
}
// the skyline is painted over the world rect only: smear its edge columns and bottom row out into the padding
function extendEdges(c,P){
  const cv=c.canvas, T=c.getTransform(), left=Math.ceil(P*T.a)+1, right=Math.floor(cv.width-P*T.a)-2, bot=Math.floor(T.f+worldH*T.d)-2;
  c.save(); c.setTransform(1,0,0,1,0,0);
  c.drawImage(cv,left,0,1,cv.height,0,0,left,cv.height);
  c.drawImage(cv,right,0,1,cv.height,right+1,0,cv.width-right-1,cv.height);
  if(bot>0&&bot<cv.height-1) c.drawImage(cv,0,bot,cv.width,1,0,bot+1,cv.width,cv.height-bot-1);
  c.restore();
}
function drawBackdrop(t,glows){
  const W=canvas.width, H=canvas.height, T=SCENE.time;
  const key=[canvas.width,canvas.height,dpr*scale,worldH,SKYLINE_COUNT].join();
  if(SCENE!==backScene||key!==backKey){ buildBackdrop(); backScene=SCENE; backKey=key; }
  // backstop: the layers below already cover the view; this is the colour anything unexpected falls through to
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle=T.sky[0]; ctx.fillRect(0,0,W,H); ctx.restore();
  // sky, stars (twinkling, so live, and hidden behind the moon's dark side), then the sun or moon over them
  camTransform(ctx,1,SKY_D);
  ctx.drawImage(skyStrip.cv,skyStrip.x,skyStrip.y,skyStrip.w,skyStrip.h);
  const sx=SUN.x, sy=SUN.y;
  for(const st of SCENE.stars){ if(T.moon&&Math.hypot(st.x-sx,st.y-sy)<21) continue;
    ctx.globalAlpha=0.5+Math.sin(t*1.5+st.ph)*0.4; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(st.x,st.y,st.s,0,7); ctx.fill(); } ctx.globalAlpha=1;
  ctx.drawImage(sunLayer.cv,sunLayer.x,sunLayer.y,sunLayer.w,sunLayer.h);
  glows.push({x:sx,y:sy,r:T.moon?45:70,c:T.sunGlow,a:T.moon?0.6:0.9,d:SKY_D});
  drawWeatherBack(t,glows); // distant lightning, behind the clouds and hills (weather.js)
  // clouds (drift with wind)
  camTransform(ctx,1,CLOUD_D);
  for(const cl of clouds){
    drawCloud(cl.x,cl.y+Math.sin(t*0.4+cl.x)*2,cl.s);
  }
  // parallax hills, horizon haze baked into the nearest
  hillLayers.forEach((L,i)=>{ camTransform(ctx,1,skylineDepth(i)); ctx.drawImage(L.cv,L.x,L.y,L.w,L.h); });
  // wind streaks
  camTransform(ctx,1,STREAK_D);
  ctx.strokeStyle='rgba(255,255,255,.3)'; ctx.lineWidth=1.5;
  for(let i=0;i<6;i++){ const len=6+Math.abs(wind)*5; let x=((t*wind*18+i*173)%WORLD_W+WORLD_W)%WORLD_W; const y=30+i*22+Math.sin(t+i)*4;
    if(wind!==0){ ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-Math.sign(wind)*len,y); ctx.stroke(); } }
}
function drawCloud(x,y,s){
  const parts=[[0,0,26],[22,4,20],[-24,6,18],[8,-10,18],[-8,8,16]];
  for(const [dx,dy,r] of parts){
    const cg=ctx.createRadialGradient(x+dx*s-r*s*0.3,y+dy*s-r*s*0.4,0,x+dx*s,y+dy*s,r*s);
    const T=SCENE.time; cg.addColorStop(0,`rgba(${T.cloud[0]},.85)`); cg.addColorStop(0.7,`rgba(${T.cloud[1]},.45)`); cg.addColorStop(1,`rgba(${T.cloud[1]},0)`);
    ctx.fillStyle=cg; ctx.beginPath(); ctx.arc(x+dx*s,y+dy*s,r*s,0,7); ctx.fill();
  }
}
