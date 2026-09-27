// Backdrop: sky, stars, sun or moon, clouds, parallax hills, horizon haze and wind streaks (the soft, painterly layer)
'use strict';

function drawBackdrop(t,glows){
  const W=canvas.width, H=canvas.height;
  // sky must cover the whole view even when zoomed out to 1 with a shake offset
  const T=SCENE.time; ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle=T.sky[0]; ctx.fillRect(0,0,W,H); ctx.restore();
  // sky
  const sky=ctx.createLinearGradient(0,0,0,worldH);
  sky.addColorStop(0,T.sky[0]); sky.addColorStop(0.35,T.sky[1]); sky.addColorStop(0.62,T.sky[2]); sky.addColorStop(0.85,T.sky[3]); sky.addColorStop(1,T.sky[4]);
  ctx.fillStyle=sky; ctx.fillRect(0,0,WORLD_W,worldH);
  // sun with halo
  const sx=SUN.x, sy=SUN.y;
  const halo=ctx.createRadialGradient(sx,sy,10,sx,sy,170);
  halo.addColorStop(0,`rgba(${T.sunGlow},${T.moon?0.45:0.75})`); halo.addColorStop(0.3,`rgba(${T.sunGlow},${T.moon?0.15:0.28})`); halo.addColorStop(1,`rgba(${T.sunGlow},0)`);
  for(const st of SCENE.stars){ ctx.globalAlpha=0.5+Math.sin(t*1.5+st.ph)*0.4; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(st.x,st.y,st.s,0,7); ctx.fill(); } ctx.globalAlpha=1;
  ctx.fillStyle=halo; ctx.fillRect(0,0,WORLD_W,worldH);
  ctx.fillStyle=T.sun; ctx.beginPath(); ctx.arc(sx,sy,T.moon?20:24,0,7); ctx.fill();
  if(T.moon){ ctx.fillStyle=T.sky[1]; ctx.beginPath(); ctx.arc(sx+8,sy-5,16,0,7); ctx.fill(); }
  glows.push({x:sx,y:sy,r:T.moon?45:70,c:T.sunGlow,a:T.moon?0.6:0.9});
  // clouds (drift with wind)
  for(const cl of clouds){
    drawCloud(cl.x,cl.y+Math.sin(t*0.4+cl.x)*2,cl.s);
  }
  // parallax hills
  hills.forEach((pts,i)=>{
    const hg=ctx.createLinearGradient(0,worldH*0.4,0,worldH);
    if(i===0){ hg.addColorStop(0,T.hills[0]); hg.addColorStop(1,T.hills[1]); }
    else { hg.addColorStop(0,T.hills[2]); hg.addColorStop(1,T.hills[3]); }
    ctx.fillStyle=hg; ctx.beginPath(); ctx.moveTo(0,worldH);
    pts.forEach((y,j)=>ctx.lineTo(j*12,y)); ctx.lineTo(WORLD_W,worldH); ctx.fill();
  });
  // haze at horizon
  const haze=ctx.createLinearGradient(0,worldH*0.45,0,worldH*0.75);
  haze.addColorStop(0,`rgba(${T.haze},0)`); haze.addColorStop(1,`rgba(${T.haze},.28)`);
  ctx.fillStyle=haze; ctx.fillRect(0,worldH*0.45,WORLD_W,worldH*0.3);
  // wind streaks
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
