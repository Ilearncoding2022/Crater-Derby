// Backdrop: sky, stars, sun or moon, clouds, parallax hills, horizon haze and wind streaks (the soft, painterly layer)
'use strict';

// Depths for the parallax (see camTransform): 1 moves with the ground, smaller moves and zooms less.
const SKY_D=0.08, CLOUD_D=0.18, STREAK_D=0.8;
function skylineDepth(i){ return SKYLINE_COUNT>1?0.3+0.3*i/(SKYLINE_COUNT-1):0.6; } // farthest 0.3 .. nearest 0.6
// What holds still for a whole match is painted once into offscreen layers: the sky gradient, the sun or moon with its halo,
// and each hill layer (the horizon haze baked into the nearest). Rebuilt when the scene, canvas size or world height changes.
// Each covers only its depth's span (layerSpan in viewport.js), padded by BACK_PAD: a far layer needs little more than a view.
const CAM_ZMAX=Math.max(1.08,END_Z); // the biggest hit bump at zoom 1, or the victory close-up (viewport.js)
let backScene=null, backKey='', skyStrip=null, sunLayer=null, hillLayers=[], cloudSprites=[], cloudTmp=null;
// L: {cv,x,y,w,h}, reused. Paints world rect x,y,w,h at a density that is never upscaled at depth d's deepest zoom. cw: fixed pixel width.
function backLayer(L,x,y,w,h,d,paint,cw){
  // pixels per world unit, capped at 8 Mpx a layer and 8192 px across (wider than a GPU texture, it would be drawn without the GPU)
  let px=dpr*scale*(1+(CAM_ZMAX-1)*d); px=Math.min(px,Math.sqrt(8e6/(w*h)),8192/w);
  L=L||{cv:document.createElement('canvas')}; Object.assign(L,{x,y,w,h});
  cw=cw||Math.max(1,Math.ceil(w*px)); const ch=Math.max(1,Math.ceil(h*px));
  if(L.cv.width!==cw||L.cv.height!==ch){ L.cv.width=cw; L.cv.height=ch; }
  const c=L.cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch);
  c.save(); c.setTransform(cw/w,0,0,ch/h,-x*cw/w,-y*ch/h); paint(c); c.restore();
  return L;
}
function buildBackdrop(){
  const T=SCENE.time, P=BACK_PAD, sx=SUN.x, sy=SUN.y, [k0,k1]=layerSpan(SKY_D);
  // sky gradient: it only varies with height, so a thin strip stretched across. It reaches up as far as a drag can look
  // (LOOK_UP, slid by this depth), holding the top colour above the world
  const up=P+SKY_D*LOOK_UP;
  skyStrip=backLayer(skyStrip,k0-P,-up,k1-k0+2*P,worldH+P+up,SKY_D,c=>{
    const sky=c.createLinearGradient(0,0,0,worldH);
    sky.addColorStop(0,T.sky[0]); sky.addColorStop(0.35,T.sky[1]); sky.addColorStop(0.62,T.sky[2]); sky.addColorStop(0.85,T.sky[3]); sky.addColorStop(1,T.sky[4]);
    c.fillStyle=sky; c.fillRect(k0-P,-up,k1-k0+2*P,worldH+P+up); },4);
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
    const near=i===SKYLINE_COUNT-1, [x0,x1]=layerSpan(skylineDepth(i));
    const paint=c=>{ paintSkylineLayer(c,i);
      if(near){ const haze=c.createLinearGradient(0,worldH*0.45,0,worldH*0.75); // haze at horizon, held to the bottom so deep valleys show no edge
        haze.addColorStop(0,`rgba(${T.haze},0)`); haze.addColorStop(1,`rgba(${T.haze},.28)`);
        c.fillStyle=haze; c.fillRect(x0-P,worldH*0.45,x1-x0+2*P,worldH*0.55+P); } };
    const top=paintedTop(paint,x0-P,x1+P);
    hillLayers[i]=backLayer(hillLayers[i],x0-P,top,x1-x0+2*P,worldH+P-top,skylineDepth(i),c=>{ paint(c); extendEdges(c,P); });
  }
  cloudSprites.length=Math.min(cloudSprites.length,clouds.length);
  clouds.forEach((cl,i)=>{ cloudSprites[i]=buildCloudSprite(cloudSprites[i],i,cl); });
}
// topmost world y a layer paints at within world x x0..x1, found on a coarse probe (8 world units a pixel)
let probeCv=null;
function paintedTop(paint,x0,x1){
  const w=Math.ceil((x1-x0)/8), h=Math.ceil(worldH/8);
  if(!probeCv) probeCv=document.createElement('canvas');
  probeCv.width=w; probeCv.height=h; const c=probeCv.getContext('2d',{willReadFrequently:true});
  c.setTransform(1/8,0,0,1/8,-x0/8,0); paint(c);
  const a=c.getImageData(0,0,w,h).data;
  for(let i=3;i<a.length;i+=4) if(a[i]){ const row=Math.floor(i/4/w); return row?row*8-16:-BACK_PAD; }
  return worldH-8;
}
// the skyline is painted down to worldH only (and at the world's ends, not past them): smear its edge columns and bottom row out into the padding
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
  const sx=SUN.x, sy=SUN.y, [s0,s1]=viewSpan(SKY_D);
  for(const st of SCENE.stars){ if(st.x<s0-3||st.x>s1+3||T.moon&&Math.hypot(st.x-sx,st.y-sy)<21) continue;
    ctx.globalAlpha=0.5+Math.sin(t*1.5+st.ph)*0.4; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(st.x,st.y,st.s,0,7); ctx.fill(); } ctx.globalAlpha=1;
  ctx.drawImage(sunLayer.cv,sunLayer.x,sunLayer.y,sunLayer.w,sunLayer.h);
  glows.push({x:sx,y:sy,r:T.moon?45:70,c:T.sunGlow,a:T.moon?0.6:0.9,d:SKY_D});
  drawWeatherBack(t,glows); // distant lightning, behind the clouds and hills (weather.js)
  // clouds (drift with wind)
  camTransform(ctx,1,CLOUD_D);
  ctx.globalAlpha=T.moon?0.85:0.95; // each a cached sprite (buildCloudSprite)
  const [q0,q1]=viewSpan(CLOUD_D);
  clouds.forEach((cl,i)=>{ const S=cloudSprites[i]; if(S&&cl.x+(S.x+S.w)*cl.s>q0&&cl.x+S.x*cl.s<q1) ctx.drawImage(S.cv,cl.x+S.x*cl.s,cl.y+Math.sin(t*0.4+cl.x)*2+(S.y+16)*cl.s,S.w*cl.s,S.h*cl.s); });
  ctx.globalAlpha=1;
  // parallax hills, horizon haze baked into the nearest
  hillLayers.forEach((L,i)=>{ camTransform(ctx,1,skylineDepth(i)); ctx.drawImage(L.cv,L.x,L.y,L.w,L.h); });
  // wind streaks
  camTransform(ctx,1,STREAK_D);
  drawStreaks(t);
}
// stable 0..1 from an integer (cloud shapes and streaks must not draw on Math.random, which lays out the match)
function hash01(n){ n=Math.imul(n^n>>>16,0x45d9f3b); n=Math.imul(n^n>>>16,0x45d9f3b); return ((n^n>>>16)>>>0)/4294967296; }
// Clouds: a flat-bottomed cumulus of overlapping lobes, in cloud units (x centred, base at y 0; the cloud's s scales it)
function cloudShape(i,s){
  const r=k=>hash01(i*7919+k*104729+Math.round(s*1e4)), w=60+r(0)*60, n=Math.round(w/22)+1, L=[];
  for(let k=0;k<n;k++){ const u=k/(n-1), e=1-Math.pow(2*u-1,2); L.push({x:(u-0.5)*w+(r(k+1)-0.5)*8, y:-(4+e*10+r(k+11)*9), r:9+e*13+r(k+21)*9}); }
  // one or two towering crowns, off centre
  for(let k=0;k<(w>95?2:1);k++){ const cr=13+r(34+k)*10; L.push({x:(r(31+k)-0.5)*w*0.55, y:-(22+r(32+k)*12)*(k?0.8:1), r:k?cr*0.8:cr}); }
  return L;
}
// painted once per scene and scale: soft halo, lit colour, base colour offset down and away from the light (leaving a lit band
// along the top), shaded underside, then everything below the base erased on a soft edge so the bottom is flat
function buildCloudSprite(S,i,cl){
  const T=SCENE.time, L=cloudShape(i,cl.s), P=6, rgb=v=>v.split(',').map(Number), c0=rgb(T.cloud[0]), c1=rgb(T.cloud[1]);
  const x0=Math.min(...L.map(q=>q.x-q.r))-P, x1=Math.max(...L.map(q=>q.x+q.r))+P, y0=Math.min(...L.map(q=>q.y-q.r))-P, y1=P*0.5;
  const px=dpr*scale*(1+(CAM_ZMAX-1)*CLOUD_D)*cl.s, cw=Math.ceil((x1-x0)*px), ch=Math.ceil((y1-y0)*px);
  S=S||{cv:document.createElement('canvas')}; Object.assign(S,{x:x0,y:y0,w:cw/px,h:ch/px});
  if(S.cv.width!==cw||S.cv.height!==ch){ S.cv.width=cw; S.cv.height=ch; }
  const c=S.cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch); c.setTransform(px,0,0,px,-x0*px,-y0*px);
  const path=new Path2D(); for(const q of L){ path.moveTo(q.x+q.r,q.y); path.arc(q.x,q.y,q.r,0,7); }
  const lit=skMix(c0,rgb(T.sunGlow),0.3), base=skMix(c0,c1,0.5), shade=skMix(c1,skRGB(T.sky[1]),0.3), lx=SUN.x>WORLD_W/2?1:-1;
  c.lineJoin='round'; for(const [w,a] of [[11,0.07],[7,0.09],[3.5,0.12]]){ c.strokeStyle=skCss(base,a); c.lineWidth=w; c.stroke(path); }
  c.save(); c.clip(path);
  c.fillStyle=skCss(lit); c.fillRect(x0,y0,x1-x0,y1-y0);
  c.translate(-lx*2.5,4); c.fillStyle=skCss(base); c.fill(path); c.translate(lx*2.5,-4);
  const sg=c.createLinearGradient(0,y0*0.45,0,0); sg.addColorStop(0,skCss(shade,0)); sg.addColorStop(0.6,skCss(shade,0.55)); sg.addColorStop(1,skCss(shade,0.9));
  c.fillStyle=sg; c.fillRect(x0,y0*0.45,x1-x0,-y0*0.45);
  c.restore();
  const cut=c.createLinearGradient(0,-1.5,0,1.5); cut.addColorStop(0,'rgba(0,0,0,0)'); cut.addColorStop(1,'#000');
  c.globalCompositeOperation='destination-out'; c.fillStyle=cut; c.fillRect(x0,-1.5,x1-x0,S.y+S.h+1.5); c.globalCompositeOperation='source-over';
  // a slight blur takes the cut-out look off every edge (skipped where canvas filters are missing)
  if('filter' in c){ cloudTmp=cloudTmp||document.createElement('canvas'); cloudTmp.width=cw; cloudTmp.height=ch; cloudTmp.getContext('2d').drawImage(S.cv,0,0);
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch); c.filter=`blur(${(0.7*px).toFixed(2)}px)`; c.drawImage(cloudTmp,0,0); c.filter='none'; }
  return S;
}
// Wind streaks: short curved ribbons that fade in, ride the wind and fade out, more and longer the stronger it blows.
// Each slot's life is a pure function of t: cycle n of slot i picks its spot and curve from a hash. The slots repeat in
// tiles STREAK_TW wide along the layer (each tile hashing its own), so every view gets the same number and each stays put in the world.
const STREAK_TW=VIEW_W+160;
function drawStreaks(t){
  const aw=Math.abs(wind); if(!aw) return;
  const T=SCENE.time, dir=Math.sign(wind), rm=reduceMotion?0.5:1, n=Math.max(2,Math.round((3+aw*1.1)*rm));
  const col=T.moon?'205,220,255':'255,255,255', peak=T.moon?0.42:0.55, sp=(22+aw*8)*rm, len=Math.max(24+aw*6,(14+aw*4)/scale), wd=Math.max(3.2+aw*0.15,1.8/scale); // floors keep them readable on small screens
  const [v0,v1]=viewSpan(STREAK_D), reach=len*1.3+sp*3.4+80; // how far a streak can sit from its slot's spot
  for(let j=Math.floor((v0-reach)/STREAK_TW);j<=Math.floor((v1+reach)/STREAK_TW);j++) for(let i=0;i<n;i++){
    const s=i+j*1013, per=(3+hash01(s*31+5)*1.8)/(rm*0.5+0.5), ph=t/per+hash01(s*31+7), cyc=Math.floor(ph), u=ph-cyc, h=k=>hash01(s*977+cyc*131+k*7);
    const low=i%4===3, y0=worldH*(low?0.44+h(1)*0.1:0.05+h(1)*0.36), x0=j*STREAK_TW+h(2)*STREAK_TW-80+dir*sp*per*(u-0.5);
    if(x0+len*1.3<v0||x0-len*1.3>v1) continue;
    const a=peak*Math.min(1,Math.sin(Math.PI*u)*2.2), L=len*(0.7+h(3)*0.6)*(0.45+0.55*Math.min(1,u*2.5)), A=(1+h(4)*2.5)*(h(5)<0.5?1:-1), S=h(6)<0.45;
    const pts=[]; for(let k=0;k<=12;k++){ const s=k/12; pts.push([x0-dir*L*s, y0+A*(S?Math.sin(2*Math.PI*s)*0.6:Math.sin(Math.PI*s))]); }
    const side=[]; for(let k=0;k<=12;k++){ const s=k/12, [x,y]=pts[k], [xa,ya]=pts[Math.max(0,k-1)], [xb,yb]=pts[Math.min(12,k+1)], dx=xb-xa, dy=yb-ya, l=Math.hypot(dx,dy)||1;
      const w=wd*0.5*Math.pow(1-s,0.8)*Math.min(1,0.4+s*5); side.push([x-dy/l*w,y+dx/l*w,x+dy/l*w,y-dx/l*w]); }
    const g=ctx.createLinearGradient(x0,0,x0-dir*L,0); g.addColorStop(0,`rgba(${col},${a})`); g.addColorStop(0.35,`rgba(${col},${a*0.7})`); g.addColorStop(1,`rgba(${col},0)`);
    ctx.fillStyle=g; ctx.beginPath(); side.forEach(([x,y],k)=>k?ctx.lineTo(x,y):ctx.moveTo(x,y)); for(let k=12;k>=0;k--) ctx.lineTo(side[k][2],side[k][3]); ctx.closePath(); ctx.fill();
  }
}
