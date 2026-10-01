// Weather: the desert sandstorm skimming the ground (driven by the wind) and distant night lightning behind the far skyline
'use strict';

// Sand is a pure function of t, the indices and the eased state below: no per-frame Math.random.
// Each kind wraps in a strip about a view wide that repeats along the world (sandCopy), so a view always holds the same amount.
const wHash=(i,k)=>{ const s=Math.sin(i*127.1+k*311.7)*43758.5453; return s-Math.floor(s); };
const wWrap=(v,m)=>(v%m+m)%m;
const SAND_G=320, SAND_S=28, SAND_V=26; // grains and streamers at full strength (post on), drift speed per wind unit (world units/s)
const sandG=Array.from({length:SAND_G},(_,i)=>({x:wHash(i,1)*(VIEW_W+40),v:0.55+wHash(i,2)*0.9,h:wHash(i,3),hop:wHash(i,4),s:0.6+wHash(i,5)*1.1,f:0.04+wHash(i,6)*0.06}));
const sandS=Array.from({length:SAND_S},(_,i)=>({x:wHash(i,11)*(VIEW_W+240),v:0.7+wHash(i,12)*0.6,h:4+wHash(i,13)*22,L:36+wHash(i,14)*60,w:0.9+wHash(i,15)*0.8,ph:wHash(i,16)*6}));
const sandP=Array.from({length:12},(_,i)=>({x:wHash(i,21)*(VIEW_W+160),v:0.5+wHash(i,22)*0.4,r:24+wHash(i,23)*30})); // rolling dust clouds
let sandK=0, sandW=0, sandX=0, sandCol=null; // eased density 0..1, eased wind, drift so far, this scene's sand colours ("r,g,b")
const BOLT_D=0.3; // lightning sits at the far skyline's depth
let bolt=null, boltT=0; // the live strike, seconds to the next one

function resetWeather(){
  sandK=0; sandW=0; sandX=0; bolt=null;
  boltT=8+Math.random()*12; // counts down only at night, so the first strike comes a while into it
  recolorWeather();
}
// the sand's colours under the time of day's wash (again as the day moves on: setTime in scene.js)
function recolorWeather(){ const B=BIOMES.desert, rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(); sandCol=[B.cap.hi,B.soil.speckLight,B.cap.mid].map(h=>rgb(fgColor(h))); }
// test hook for screenshot scripts: the next tick starts a strike
function weatherForce(){ boltT=0; bolt=null; }

function tickWeather(dt){
  if(SCENE.biome===BIOMES.desert){ // nothing below |wind| 4, light at 4-6, strong at 8-10, eased over about a second
    const a=Math.abs(wind), tg=a<4?0:0.3+0.7*(a-4)/6, e=1-Math.exp(-dt*3);
    sandK+=(tg-sandK)*e; sandW+=(wind-sandW)*e; if(!tg&&sandK<0.004) sandK=0;
    if(sandK) sandX+=dt*sandW*SAND_V*(reduceMotion?0.5:1);
  }
  if(SCENE.time===TIMES.night&&!reduceMotion){
    if(bolt){ bolt.age+=dt; if(bolt.age>0.7){ bolt=null; boltT=8+Math.random()*12; } }
    else if((boltT-=dt)<=0) strike();
  }
}
// a far strike: the channel from the cloud base down behind the hills, a fork or two, lit cloud undersides, and 2-3 flickers
function strike(){
  // somewhere across the current view, in the far skyline's own x (it pans less than the ground), and clear of the moon's spot on it
  const H=worldH, R=Math.random, [v0,v1]=viewSpan(BOLT_D), mx=SUN.x+(cam.x-WORLD_W/2)*(BOLT_D-SKY_D); let x=v0+(v1-v0)*(0.1+R()*0.8);
  if(Math.abs(x-mx)<150) x=clamp(mx+(x<mx?-150:150),v0+40,v1-40); // not through the moon
  const y0=H*(0.13+R()*0.07), lean=(R()*2-1)*0.5, pts=[[x,y0]]; let px=x;
  for(let y=y0;y<H*0.85;){ y+=7+R()*13; px+=lean*8+(R()*2-1)*8; pts.push([px,y]); }
  const forks=[]; for(let k=0,n=1+(R()<0.5);k<n;k++){ const j=1+Math.floor(R()*Math.min(9,pts.length-2)), s=R()<0.5?-1:1; let [fx,fy]=pts[j]; const f=[[fx,fy]];
    for(let m=0,n2=3+R()*4;m<n2;m++){ fx+=s*(3+R()*7)+(R()*2-1)*6; fy+=6+R()*10; f.push([fx,fy]); } forks.push(f); }
  const fl=[[0,1]]; for(let k=1,n=2+(R()<0.5);k<n;k++) fl.push([fl[k-1][0]+0.09+R()*0.1,0.45+R()*0.55]);
  const blobs=[]; for(let k=0;k<6;k++) blobs.push({x:x+(k-2.5)*(34+R()*16),y:y0-8-R()*18,r:30+R()*34});
  bolt={x,y0,pts,forks,fl,blobs,age:0};
}
// worldH changed mid-match (viewport.js remapHeight): a live strike keeps its place on the sky
function remapWeather(k){ if(!bolt) return; bolt.y0*=k; for(const p of [bolt.pts,...bolt.forks]) for(const q of p) q[1]*=k; for(const c of bolt.blobs) c.y*=k; }
function boltI(b){ let I=0; for(const [s,a] of b.fl) if(b.age>=s) I=Math.max(I,a*Math.exp(-(b.age-s)*16)); return I; }

// drawn from drawBackdrop after the sun, before the clouds and the skyline, so the hills silhouette against it
function drawWeatherBack(t,glows){
  if(!bolt) return;
  const b=bolt, I=boltI(b); if(I<0.01) return;
  ctx.save(); camTransform(ctx,1,BOLT_D); ctx.globalCompositeOperation='lighter';
  const cy=b.y0+worldH*0.12, R=worldH*0.38, g=ctx.createRadialGradient(b.x,cy,0,b.x,cy,R); // the sky around it
  g.addColorStop(0,`rgba(110,130,190,${0.2*I})`); g.addColorStop(0.5,`rgba(90,110,170,${0.07*I})`); g.addColorStop(1,'rgba(90,110,170,0)');
  ctx.fillStyle=g; ctx.fillRect(b.x-R,cy-R,2*R,2*R);
  for(const c of b.blobs){ const cg=ctx.createRadialGradient(c.x,c.y+c.r*0.6,0,c.x,c.y+c.r*0.2,c.r); // cloud undersides lit from below
    cg.addColorStop(0,`rgba(160,175,230,${0.22*I})`); cg.addColorStop(0.6,`rgba(120,135,200,${0.08*I})`); cg.addColorStop(1,'rgba(120,135,200,0)');
    ctx.fillStyle=cg; ctx.beginPath(); ctx.arc(c.x,c.y,c.r,0,7); ctx.fill(); }
  const line=(p,w,c)=>{ ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); };
  ctx.lineJoin='round'; ctx.lineCap='round';
  line(b.pts,4,`rgba(150,170,255,${0.22*I})`); for(const f of b.forks) line(f,2.5,`rgba(150,170,255,${0.15*I})`);
  line(b.pts,1.1,`rgba(235,240,255,${0.75*I})`); for(const f of b.forks) line(f,0.7,`rgba(225,232,255,${0.6*I})`);
  ctx.restore();
  glows.push({x:b.x,y:cy,r:160,c:'170,185,255',a:0.4*I,d:BOLT_D});
}

// where a strip copy of wrapped position x (period m, shifted by o) first reaches past v0-pad, or NaN past v1+pad
function sandCopy(x,m,o,v0,v1,pad){ x=wWrap(x,m)-o; x+=Math.ceil((v0-pad-x)/m)*m; return x<=v1+pad?x:NaN; }
// drawn in world space in front of the terrain and vehicles: a warm haze hugging the ground, rolling dust, wavy streamers, then fine grains
function drawWeatherFront(t){
  if(!sandK) return;
  const K=sandK, q=FX.post?1:0.4, dir=Math.sign(sandW)||1, C=sandCol, [v0,v1]=viewSpan(), h0=Math.floor(v0/12)*12-12, h1=Math.ceil(v1/12)*12+12;
  ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.fillStyle=`rgba(${C[2]},${0.06*K})`; // stacked bands from the surface up, so the haze thins with height (fills: far cheaper than wide strokes)
  for(const dy of [52,34,20,9]){ ctx.beginPath(); for(let x=h0;x<=h1;x+=12) ctx.lineTo(x,gSky(x)-dy); for(let x=h1;x>=h0;x-=12) ctx.lineTo(x,gSky(x)+3); ctx.fill(); }
  for(let i=0,n=Math.round(sandP.length*K*q);i<n;i++){ const p=sandP[i], r=p.r*(0.7+0.3*K), x=sandCopy(p.x+sandX*p.v,VIEW_W+160,80,v0,v1,r); if(x!==x) continue; const y=gSky(x)-r*0.3;
    ctx.save(); ctx.translate(x,y); ctx.scale(1,0.45); const g=ctx.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,`rgba(${C[0]},${0.3*K})`); g.addColorStop(1,`rgba(${C[0]},0)`); ctx.fillStyle=g; ctx.fillRect(-r,-r,2*r,2*r); ctx.restore(); }
  const ns=Math.round(SAND_S*K*q), m=VIEW_W+240;
  for(let i=0;i<ns;i++){ const s=sandS[i], L=s.L*(0.6+0.4*K), hx=sandCopy(s.x+sandX*s.v,m,120,v0,v1,L); if(hx!==hx) continue; const tx=hx-dir*L, h=s.h*(0.6+0.4*K), wv=3*(0.5+K);
    const g=ctx.createLinearGradient(tx,0,hx,0); g.addColorStop(0,`rgba(${C[0]},0)`); g.addColorStop(0.75,`rgba(${C[0]},${0.3+0.4*K})`); g.addColorStop(1,`rgba(${C[0]},0)`);
    ctx.strokeStyle=g; ctx.lineWidth=s.w; ctx.beginPath();
    for(let k=0;k<=L;k+=6){ const x=tx+dir*k, y=gSky(x)-h-(1+Math.sin(x*0.08+t*3+s.ph))*wv; k?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.stroke(); }
  // grains in four batches (two colours x two weights), each a short streak along the wind, hopping as they skim
  const ng=Math.round(SAND_G*K*q), sp=Math.abs(sandW)*0.22;
  for(let c=0;c<4;c++){ ctx.strokeStyle=`rgba(${C[c&1]},${(c&1?0.9:0.8)*(0.75+0.25*K)})`; ctx.lineWidth=c&2?1.7:1.1; ctx.beginPath();
    for(let j=c;j<ng;j+=4){ const g=sandG[j], x=sandCopy(g.x+sandX*g.v,VIEW_W+40,20,v0,v1,4); if(x!==x) continue; const y=gSky(x)-1-g.h*g.h*(10+22*K)-Math.abs(Math.sin(x*g.f+g.hop*6))*g.hop*(2+5*K);
      ctx.moveTo(x,y); ctx.lineTo(x-dir*(g.s+sp*g.v),y); }
    ctx.stroke(); }
  ctx.restore();
}
