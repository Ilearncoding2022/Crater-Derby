// Backdrop: sky, stars, sun or moon, clouds, parallax hills, horizon haze and wind streaks (the soft, painterly layer)
'use strict';

// Depths for the parallax (see camTransform): 1 moves with the ground, smaller moves and zooms less.
const SKY_D=0.08, CLOUD_D=0.18, STREAK_D=0.8;
function skylineDepth(i){ return SKYLINE_COUNT>1?0.3+0.3*i/(SKYLINE_COUNT-1):0.6; } // farthest 0.3 .. nearest 0.6
// What holds still for a whole stage of the day is painted once into offscreen layers: the sky gradient, the sun or moon with its
// halo, each hill layer (the horizon haze baked into the nearest) and the cloud sprites. A set of them per time of day (backSets),
// so while the next stage blends in both sets are drawn, the new one fading in over the old. Rebuilt when the scene, canvas size or
// world height changes. Each covers only its depth's span (layerSpan in viewport.js), padded by BACK_PAD: a far layer needs little more than a view.
const CAM_ZMAX=Math.max(1.08,END_Z,KILL_Z); // the biggest hit bump at zoom 1, the kill cam or the victory close-up (viewport.js)
let backScene=null, backCSize='', backCKey='', backKey='', backSets={}, cloudTmp=null; // backCKey: what every set must show (the scene, the world's height, the layer count and a count of rebuilds); backKey: that at this resolution
// L: {cv,x,y,w,h}, reused. Sizes it to world rect x,y,w,h at a density that is never upscaled at depth d's deepest zoom, cleared
// (cw: a fixed pixel width), then backPaint paints it
function backLayer(L,x,y,w,h,d,cw){
  // pixels per world unit, capped at 8 Mpx a layer and 8192 px across (wider than a GPU texture, it would be drawn without the GPU)
  let px=dpr*scale*(1+(CAM_ZMAX-1)*d); px=Math.min(px,Math.sqrt(8e6/(w*h)),8192/w);
  L=L||{cv:document.createElement('canvas')}; Object.assign(L,{x,y,w,h});
  cw=cw||Math.max(1,Math.ceil(w*px)); const ch=Math.max(1,Math.ceil(h*px));
  if(L.cv.width!==cw||L.cv.height!==ch){ L.cv.width=cw; L.cv.height=ch; }
  const c=L.cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch);
  return L;
}
// paints layer L's pixel columns p0..p1 (all of it by default): the whole picture, clipped to them, so strips painted one at a
// time come out exactly as one paint would
function backPaint(L,paint,p0=0,p1=L.cv.width){
  const c=L.cv.getContext('2d'), cw=L.cv.width, ch=L.cv.height;
  c.save(); c.setTransform(1,0,0,1,0,0); if(p0>0||p1<cw){ c.beginPath(); c.rect(p0,0,p1-p0,ch); c.clip(); }
  c.setTransform(cw/L.w,0,0,ch/L.h,-L.x*cw/L.w,-L.y*ch/L.h); paint(c); c.restore();
}
// A set is built a step at a time (buildBackdrop): the next stage's while this one still shows, a few milliseconds a frame (at
// 2x a hill layer alone took up to 200 ms, a stall the moment it was built). One that's needed before it's done finishes at once.
const BACK_STRIP_PX=0.25e6, BACK_PREP_MS=4; // the pixels a hill layer paints in one step; the time a frame gives the next set
// The layer set for time of day k (a TIMES key) as it can be drawn now: built whole on first use, or when what it shows changed
// (reusing an outdated set's canvases). One that only needs a new resolution (a resize keeping the world's height, or the quality
// steps in main.js) goes on being drawn, scaled, while its replacement (S.next) is built on new canvases a little a frame, and is
// swapped in once done: rebuilding it at once took up to half a second at 2x, just when the device was struggling
function backSet(k){
  const S=backSets[k];
  if(S&&S.ckey===backCKey&&!S.job){ if(S.key!==backKey) backPrep(k,BACK_PREP_MS); return backSets[k]; }
  const J=backJob(k); while(J.job) backStep(J); return backSets[k];
}
// builds more of set k, for about ms (at least one step), swapping in a finished replacement
function backPrep(k,ms){ const J=backJob(k), end=performance.now()+ms; do backStep(J); while(J.job&&performance.now()<end);
  const S=backSets[k]; if(S.next&&!S.next.job&&S.next.key===backKey) backSets[k]=S.next; }
const backStep=S=>{ if(S.job&&S.job.next().done) S.job=null; };
// the set being built for k at the current key: k's own, or beside a finished one at an older resolution, its replacement
function backJob(k){
  const S=backSets[k]=backSets[k]||{hills:[],clouds:[]};
  if(S.key===backKey) return S;
  if(S.ckey===backCKey&&!S.job) return S.next&&S.next.key===backKey?S.next:(S.next=backStart({hills:[],clouds:[]},k));
  S.next=null; return backStart(S,k);
}
function backStart(S,k){ S.key=backKey; S.ckey=backCKey; S.job=buildBackdrop(S,TIMES[k]); return S; }
// paints set S for time of day T, yielding between steps. The sky helpers (skyline, clouds) read SCENE.time and SUN, so both are
// swapped to T's for each step (never across a yield: the frame goes on drawing in between)
function* buildBackdrop(S,T){
  S.T=T; S.sy=sunY(T);
  const as=f=>{ const keepT=SCENE.time, keepY=SUN.y; SCENE.time=T; SUN.y=S.sy; try{ return f(); } finally{ SCENE.time=keepT; SUN.y=keepY; } };
  const P=BACK_PAD, sx=SUN.x, sy=S.sy, [k0,k1]=layerSpan(SKY_D);
  // sky gradient: it only varies with height, so a thin strip stretched across. It reaches up as far as a drag can look
  // (LOOK_UP, slid by this depth), holding the top colour above the world
  const up=P+SKY_D*LOOK_UP;
  S.sky=backLayer(S.sky,k0-P,-up,k1-k0+2*P,worldH+P+up,SKY_D,4);
  backPaint(S.sky,c=>{
    const sky=c.createLinearGradient(0,0,0,worldH);
    sky.addColorStop(0,T.sky[0]); sky.addColorStop(0.35,T.sky[1]); sky.addColorStop(0.62,T.sky[2]); sky.addColorStop(0.85,T.sky[3]); sky.addColorStop(1,T.sky[4]);
    c.fillStyle=sky; c.fillRect(k0-P,-up,k1-k0+2*P,worldH+P+up); });
  // sun or moon, then its halo slid in behind (destination-over); the moon is a real crescent, its dark side cut away
  S.sun=backLayer(S.sun,sx-172,sy-172,344,344,SKY_D);
  backPaint(S.sun,c=>{
    c.fillStyle=T.sun; c.beginPath(); c.arc(sx,sy,T.moon?20:24,0,7); c.fill();
    if(T.moon){ c.globalCompositeOperation='destination-out'; c.beginPath(); c.arc(sx+8,sy-5,16,0,7); c.fill(); }
    const halo=c.createRadialGradient(sx,sy,10,sx,sy,170);
    halo.addColorStop(0,`rgba(${T.sunGlow},${T.moon?0.45:0.75})`); halo.addColorStop(0.3,`rgba(${T.sunGlow},${T.moon?0.15:0.28})`); halo.addColorStop(1,`rgba(${T.sunGlow},0)`);
    c.globalCompositeOperation='destination-over'; c.fillStyle=halo; c.fillRect(sx-172,sy-172,344,344); c.globalCompositeOperation='source-over'; });
  yield;
  // hill layers, cropped to where they have paint, each painted in strips
  S.hills.length=Math.min(S.hills.length,SKYLINE_COUNT);
  for(let i=0;i<SKYLINE_COUNT;i++){
    const near=i===SKYLINE_COUNT-1, [x0,x1]=layerSpan(skylineDepth(i));
    const paint=c=>{ paintSkylineLayer(c,i);
      if(near){ const haze=c.createLinearGradient(0,worldH*0.45,0,worldH*0.75); // haze at horizon, held to the bottom so deep valleys show no edge
        haze.addColorStop(0,`rgba(${T.haze},0)`); haze.addColorStop(1,`rgba(${T.haze},.28)`);
        c.fillStyle=haze; c.fillRect(x0-P,worldH*0.45,x1-x0+2*P,worldH*0.55+P); } };
    const top=as(()=>paintedTop(paint,x0-P,x1+P)); yield;
    const L=S.hills[i]=backLayer(S.hills[i],x0-P,top,x1-x0+2*P,worldH+P-top,skylineDepth(i)), cw=L.cv.width, sw=Math.max(64,Math.floor(BACK_STRIP_PX/L.cv.height));
    for(let p0=0;p0<cw;p0+=sw){ as(()=>backPaint(L,paint,p0,Math.min(cw,p0+sw))); yield; }
    as(()=>{ const c=L.cv.getContext('2d'); c.save(); c.setTransform(cw/L.w,0,0,L.cv.height/L.h,-L.x*cw/L.w,-L.y*L.cv.height/L.h); extendEdges(c,P); c.restore(); });
  }
  S.clouds.length=Math.min(S.clouds.length,clouds.length);
  for(let i=0;i<clouds.length;i++){ as(()=>{ S.clouds[i]=buildCloudSprite(S.clouds[i],i,clouds[i]); }); yield; }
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
// The sky stack at depth: sky, stars, sun or moon, distant lightning, clouds, hills, wind streaks. While the next stage of the day
// blends in (dayAt: k of the way), its set is drawn over the current one, k opaque: the sky and hills (opaque, and the same shapes)
// crossfade exactly; the sun and clouds fade one out as the other comes in. A sun turning into the moon (or back) sinks below
// the hills as the other rises; otherwise one disc glides between the two heights.
const SUN_DIP=0.45; // how far below its own height (in world heights) a setting sun or moon sinks by the end of a blend
function drawBackdrop(t,glows){
  const W=canvas.width, H=canvas.height, d=dayAt(matchT);
  const ckey=worldH+','+SKYLINE_COUNT;
  if(SCENE!==backScene||ckey!==backCSize){ backScene=SCENE; backCSize=ckey; backCKey=ckey+':'+(++backGen); }
  backKey=backCKey+'|'+canvas.width+'x'+canvas.height+'@'+dpr*scale;
  const A=backSet(d.a), k=d.k, B=k>0?backSet(d.b):null;
  // the next set is built ahead of its blend, a little a frame over the last stretch of the stage (finished at once if the blend starts first)
  if(!B&&dayLeft()<DAY_BLEND+25) backPrep(d.b,BACK_PREP_MS);
  for(const s in backSets) if(s!==d.a&&s!==d.b) delete backSets[s]; // only two at once
  const sets=B?[[A,1-k],[B,k]]:[[A,1]];
  // where each disc stands: one gliding, or one setting and one rising
  const swap=B&&A.T.moon!==B.T.moon, glide=B?A.sy+(B.sy-A.sy)*k:A.sy;
  const discY=S=>!B?S.sy:!swap?glide:S===A?A.sy+k*worldH*SUN_DIP:B.sy+(1-k)*worldH*SUN_DIP;
  // backstop: the layers below already cover the view; this is the colour anything unexpected falls through to
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle=A.T.sky[0]; ctx.fillRect(0,0,W,H); ctx.restore();
  // sky, stars (twinkling, so live, and hidden behind a moon's dark side), then the sun or moon over them
  camTransform(ctx,1,SKY_D);
  ctx.drawImage(A.sky.cv,A.sky.x,A.sky.y,A.sky.w,A.sky.h);
  if(B){ ctx.globalAlpha=k; ctx.drawImage(B.sky.cv,B.sky.x,B.sky.y,B.sky.w,B.sky.h); ctx.globalAlpha=1; }
  const sx=SUN.x, [s0,s1]=viewSpan(SKY_D), sa=STAR_A[d.a]+(STAR_A[d.b]-STAR_A[d.a])*k, moons=sets.filter(([S])=>S.T.moon).map(([S])=>discY(S));
  if(sa>0.01) for(const st of SCENE.stars){ if(st.x<s0-3||st.x>s1+3||moons.some(my=>Math.hypot(st.x-sx,st.y-my)<21)) continue;
    ctx.globalAlpha=(0.5+Math.sin(t*1.5+st.ph)*0.4)*sa; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(st.x,st.y,st.s,0,7); ctx.fill(); } ctx.globalAlpha=1;
  for(const [S,a] of sets){ if(a<=0.003) continue; const dy=discY(S)-S.sy, T=S.T;
    ctx.globalAlpha=a; ctx.drawImage(S.sun.cv,S.sun.x,S.sun.y+dy,S.sun.w,S.sun.h); ctx.globalAlpha=1;
    glows.push({x:sx,y:S.sy+dy,r:T.moon?45:70,c:T.sunGlow,a:(T.moon?0.6:0.9)*a,d:SKY_D}); }
  drawWeatherBack(t,glows); // distant lightning, behind the clouds and hills (weather.js)
  // clouds (drift with wind)
  camTransform(ctx,1,CLOUD_D);
  const [q0,q1]=viewSpan(CLOUD_D);
  for(const [S,a] of sets){ if(a<=0.003) continue; ctx.globalAlpha=(S.T.moon?0.85:0.95)*a; // each a cached sprite (buildCloudSprite)
    clouds.forEach((cl,i)=>{ const C=S.clouds[i]; if(C&&cl.x+(C.x+C.w)*cl.s>q0&&cl.x+C.x*cl.s<q1) ctx.drawImage(C.cv,cl.x+C.x*cl.s,cl.y+Math.sin(t*0.4+cl.x)*2+(C.y+16)*cl.s,C.w*cl.s,C.h*cl.s); }); }
  ctx.globalAlpha=1;
  // parallax hills, horizon haze baked into the nearest: the next stage's over the current one's, layer by layer
  A.hills.forEach((L,i)=>{ camTransform(ctx,1,skylineDepth(i)); ctx.drawImage(L.cv,L.x,L.y,L.w,L.h);
    const M=B&&B.hills[i]; if(M){ ctx.globalAlpha=k; ctx.drawImage(M.cv,M.x,M.y,M.w,M.h); ctx.globalAlpha=1; } });
  // wind streaks
  camTransform(ctx,1,STREAK_D);
  drawStreaks(t);
}
let backGen=0; // bumped on each rebuild, so every set knows it is out of date
const dayLeft=()=>DAY_STAGE-matchT%DAY_STAGE; // seconds to the end of this stage of the day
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
