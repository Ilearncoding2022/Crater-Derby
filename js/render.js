// Draws a frame: sky, backdrop, terrain, vehicles, shells, effects, then bloom/grading/grain
'use strict';

const FX={post:true}; // menu toggle for the post-processing pass
let bloomCv=null, bloomBlurCv=null, grainCv=null, faintCv=null;

function render(){
  if(!ground) return;
  const W=canvas.width, H=canvas.height;
  ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,W,H);
  if(terrainDirty) paintTerrain();
  camTransform(ctx,1);
  const t=performance.now()/1000; const glows=[];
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
  // terrain (cached)
  ctx.drawImage(terrainCv,0,0,WORLD_W,worldH);
  // grass tufts swaying with the wind
  const ink=inkColor(); ctx.lineCap='round';
  for(const tf of tufts){
    const gy=gAt(tf.x); const sway=Math.sin(t*2.2+tf.ph)*(0.6+Math.abs(wind)*0.25)+wind*0.45+tf.lean*3;
    const blades=()=>{ ctx.beginPath(); for(let b=-1;b<=1;b++){ ctx.moveTo(tf.x+b*1.6,gy+1); ctx.quadraticCurveTo(tf.x+b*1.6+sway*0.5, gy-tf.h*0.6, tf.x+b*2.4+sway, gy-tf.h); } ctx.stroke(); };
    ctx.strokeStyle=ink; ctx.lineWidth=1.6+OW; blades();
    ctx.strokeStyle=tf.c; ctx.lineWidth=1.6; blades();
  }
  // dust motes
  for(const m of motes){ ctx.globalAlpha=m.a; ctx.fillStyle=`rgb(${SCENE.biome.mote.c})`; ctx.beginPath(); ctx.arc(m.x,m.y,m.s,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  // vehicles
  for(const q of players) drawVehicle(q,t);
  // aim indicator
  const p=players[cur];
  if(phase==='aim' && p.hp>0){
    const m=muzzle(p); const a=p.angle*Math.PI/180; const len=56+(charging?power:0)*1.2;
    for(let i=1;i<=12;i++){ const d=i/12*len; const r=3-i*0.15;
      const x=m.x+p.facing*Math.cos(a)*d, y=m.y-Math.sin(a)*d;
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); }
  }
  // projectile ground shadows
  for(const pr of projectiles){
    if(pr.x<0||pr.x>=WORLD_W) continue; const gy=gAt(pr.x), h=gy-pr.y; if(h<=0||h>260) continue;
    const a=0.35*(1-h/260); const off=-Math.sign(SUN.x-pr.x)*h*0.12;
    ctx.fillStyle=`rgba(20,10,5,${a})`; ctx.beginPath(); ctx.ellipse(pr.x+off,gy,pr.r*1.6+h*0.02,pr.r*0.55,0,0,7); ctx.fill();
  }
  // projectiles by type
  for(const pr of projectiles){
    if(pr.type==='rocket'&&pr.burn>0) glows.push({x:pr.x,y:pr.y,r:16,c:'255,170,80',a:0.8});
    else if(pr.type==='drifter') glows.push({x:pr.x,y:pr.y,r:8,c:'255,90,90',a:pr.age%20<10?0.7:0.15});
    else if(pr.type==='mortar') glows.push({x:pr.x,y:pr.y-6,r:10,c:'255,200,100',a:0.7});
    else glows.push({x:pr.x,y:pr.y,r:pr.r*2.5,c:pr.r<4?'150,220,255':'255,210,130',a:0.8});
    const n=pr.trail.length; const isRocket=pr.type==='rocket', isDrift=pr.type==='drifter', isMortar=pr.type==='mortar';
    for(let i=1;i<n;i++){ const a=i/n; ctx.lineCap='round';
      if(isRocket){ ctx.strokeStyle=`rgba(200,200,205,${a*0.55})`; ctx.lineWidth=pr.r*2.2*a; }
      else if(isDrift){ ctx.strokeStyle=`rgba(255,255,255,${a*0.25})`; ctx.lineWidth=1.5; }
      else { ctx.strokeStyle=`rgba(255,${180+Math.round(60*a)},120,${a*0.6})`; ctx.lineWidth=pr.r*1.6*a; }
      ctx.beginPath(); ctx.moveTo(pr.trail[i-1].x,pr.trail[i-1].y); ctx.lineTo(pr.trail[i].x,pr.trail[i].y); ctx.stroke(); }
    if(isRocket){
      const h=Math.atan2(pr.vy,pr.vx);
      ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
      if(pr.burn>0){ const fl=ctx.createRadialGradient(-6,0,1,-10,0,10); fl.addColorStop(0,'rgba(255,240,180,.95)'); fl.addColorStop(0.5,'rgba(255,140,40,.7)'); fl.addColorStop(1,'rgba(255,80,20,0)');
        ctx.fillStyle=fl; ctx.beginPath(); ctx.ellipse(-11,0,10+Math.random()*3,4,0,0,7); ctx.fill(); }
      const bg=ctx.createLinearGradient(0,-3,0,3); bg.addColorStop(0,'#f2f2f2'); bg.addColorStop(0.5,'#b8b8c0'); bg.addColorStop(1,'#5a5a62');
      ctx.fillStyle=bg; ctx.beginPath(); ctx.moveTo(8,0); ctx.lineTo(2,-3); ctx.lineTo(-7,-3); ctx.lineTo(-7,3); ctx.lineTo(2,3); ctx.closePath();
      ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fill();
      ctx.fillStyle='#d94b3a'; ctx.beginPath(); ctx.moveTo(-7,-3); ctx.lineTo(-10,-6); ctx.lineTo(-7,0); ctx.lineTo(-10,6); ctx.lineTo(-7,3); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if(isDrift){
      if(pr.chute){
        const sw=Math.sin(pr.age*0.15)*3;
        ctx.strokeStyle='rgba(255,255,255,.8)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(pr.x,pr.y); ctx.lineTo(pr.x-10+sw,pr.y-16); ctx.moveTo(pr.x,pr.y); ctx.lineTo(pr.x+10+sw,pr.y-16); ctx.stroke();
        const cg=ctx.createLinearGradient(0,pr.y-26,0,pr.y-14); cg.addColorStop(0,'#ffd7c2'); cg.addColorStop(1,'#e07a5f');
        ctx.fillStyle=cg; ctx.beginPath(); ctx.arc(pr.x+sw,pr.y-16,12,Math.PI,0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle='rgba(120,40,30,.5)'; ctx.beginPath(); for(const k of [-6,0,6]){ ctx.moveTo(pr.x+sw+k,pr.y-16); ctx.lineTo(pr.x+sw+k*0.7,pr.y-27); } ctx.stroke();
      }
      ctx.strokeStyle='#2a2a2a'; ctx.lineWidth=2; ctx.beginPath(); for(let k=0;k<8;k++){ const a=k*Math.PI/4+pr.age*0.05; ctx.moveTo(pr.x,pr.y); ctx.lineTo(pr.x+Math.cos(a)*9,pr.y+Math.sin(a)*9); } ctx.stroke();
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y,6+OW,0,7); ctx.fill();
      const mg=ctx.createRadialGradient(pr.x-2,pr.y-2,1,pr.x,pr.y,6); mg.addColorStop(0,'#8a8a90'); mg.addColorStop(1,'#1e1e22');
      ctx.fillStyle=mg; ctx.beginPath(); ctx.arc(pr.x,pr.y,6,0,7); ctx.fill();
      ctx.fillStyle=pr.age%20<10?'#ff4040':'#6a1a1a'; ctx.beginPath(); ctx.arc(pr.x,pr.y,1.8,0,7); ctx.fill();
    } else if(isMortar){
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y,6+OW,0,7); ctx.fill();
      const mg=ctx.createRadialGradient(pr.x-2,pr.y-2,1,pr.x,pr.y,6); mg.addColorStop(0,'#7a7a80'); mg.addColorStop(1,'#141416');
      ctx.fillStyle=mg; ctx.beginPath(); ctx.arc(pr.x,pr.y,6,0,7); ctx.fill();
      const fx=pr.x+Math.cos(pr.age*0.3)*4, fy=pr.y-6;
      const fg=ctx.createRadialGradient(fx,fy,0,fx,fy,5); fg.addColorStop(0,'rgba(255,255,200,1)'); fg.addColorStop(0.5,'rgba(255,170,60,.7)'); fg.addColorStop(1,'rgba(255,120,40,0)');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.arc(fx,fy,5,0,7); ctx.fill();
    } else {
      const hot=pr.r<4;
      const glow=ctx.createRadialGradient(pr.x,pr.y,0,pr.x,pr.y,pr.r*3.2);
      glow.addColorStop(0,hot?'rgba(200,240,255,.9)':'rgba(255,220,140,.9)'); glow.addColorStop(0.4,hot?'rgba(120,200,255,.35)':'rgba(255,160,80,.35)'); glow.addColorStop(1,'rgba(255,150,80,0)');
      ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(pr.x,pr.y,pr.r*3.2,0,7); ctx.fill();
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y,pr.r+OW,0,7); ctx.fill();
      const body=ctx.createRadialGradient(pr.x-pr.r*0.35,pr.y-pr.r*0.35,pr.r*0.2,pr.x,pr.y,pr.r);
      body.addColorStop(0,'#ffe9a8'); body.addColorStop(0.5,'#5a4a3a'); body.addColorStop(1,'#1c1612');
      ctx.fillStyle=body; ctx.beginPath(); ctx.arc(pr.x,pr.y,pr.r,0,7); ctx.fill();
    }
  }
  // smoke behind, then chunks, then flash and ring on top. Smoke is cartoon puffs: outline, base, lit top-left.
  // outline every puff first, then fill them, so a cluster of puffs reads as one cloud
  const puffs=[];
  for(const e of effects){ if(e.kind!=='smoke') continue; const f=1-clamp(e.life/e.max,0,1);
    const fire=e.fire&&f<0.38;
    const col=fire?(f<0.12?['#fffbe0','#ffe27a']:f<0.25?['#ffe27a','#ffb02e']:['#ffb02e','#f0632a']):e.dark?['#6e6a7a','#46424f']:['#dde0ea','#a3a8be'];
    if(fire) glows.push({x:e.x,y:e.y,r:e.r*1.6,c:'255,170,80',a:0.5*(1-f/0.38)});
    const r=e.r*(f>0.75?1-(f-0.75)*3.2:1); if(r>0.3) puffs.push({x:e.x,y:e.y,r,col,a:Math.min(1,e.life*2)*(e.dark?0.9:0.85),faint:e.faint}); }
  // smoke from damaged vehicles is drawn solid on its own layer, then laid over the frame at 25%,
  // so each puff's outline doesn't show through its fill
  const faint=puffs.filter(u=>u.faint);
  if(faint.length){
    if(!faintCv) faintCv=document.createElement('canvas');
    if(faintCv.width!==W||faintCv.height!==H){ faintCv.width=W; faintCv.height=H; }
    const fc=faintCv.getContext('2d'); fc.setTransform(1,0,0,1,0,0); fc.clearRect(0,0,W,H); fc.setTransform(ctx.getTransform());
    drawPuffs(fc,faint,ink);
    ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha=0.25; ctx.drawImage(faintCv,0,0); ctx.restore();
  }
  drawPuffs(ctx,puffs.filter(u=>!u.faint),ink);
  ctx.globalAlpha=1;
  for(const q of particles){
    ctx.globalAlpha=clamp(q.life,0,1);
    if(q.kind==='dirt'){
      ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); const k=q.s;
      ctx.beginPath(); ctx.moveTo(-k,-k*0.6); ctx.lineTo(k*0.8,-k*0.8); ctx.lineTo(k,k*0.5); ctx.lineTo(-k*0.5,k*0.7); ctx.closePath();
      ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*1.4; ctx.stroke(); ctx.fillStyle=q.c; ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(-k,-k*0.6); ctx.lineTo(k*0.8,-k*0.8); ctx.lineTo(0,0); ctx.fill(); ctx.restore();
    } else { const g2=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,q.s); g2.addColorStop(0,'#fff6d0'); g2.addColorStop(0.5,q.c); g2.addColorStop(1,'rgba(255,150,60,0)');
      ctx.fillStyle=g2; ctx.beginPath(); ctx.arc(q.x,q.y,q.s,0,7); ctx.fill(); }
  }
  ctx.globalAlpha=1;
  for(const e of effects){
    const f=clamp(e.life/e.max,0,1);
    if(e.kind==='flash'){ const r=e.r*(1.3-f*0.6); glows.push({x:e.x,y:e.y,r:r*1.2,c:'255,210,140',a:f}); const fg=ctx.createRadialGradient(e.x,e.y,0,e.x,e.y,r);
      fg.addColorStop(0,`rgba(255,255,230,${f})`); fg.addColorStop(0.35,`rgba(255,190,90,${f*0.8})`); fg.addColorStop(1,'rgba(255,120,50,0)');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.arc(e.x,e.y,r,0,7); ctx.fill(); }
    else if(e.kind==='ring'){ const r=e.r*(1-f*0.8); ctx.strokeStyle=`rgba(235,210,170,${f*0.7})`; ctx.lineWidth=3+6*f;
      ctx.save(); ctx.translate(e.x,e.y); ctx.scale(1,0.45); ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.stroke(); ctx.restore(); }
  }
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
  for(const tx of texts){
    if(!tx.max) tx.max=tx.life; const f=1-tx.life/tx.max, pop=f<0.1?0.6+f/0.1*0.7:f<0.2?1.3-(f-0.1)*3:1;
    ctx.save(); ctx.translate(tx.x,tx.y); ctx.scale(pop,pop); ctx.globalAlpha=clamp(tx.life*2,0,1);
    ctx.font='700 18px Fredoka, sans-serif'; ctx.strokeStyle=ink; ctx.lineWidth=5; ctx.strokeText(tx.t,0,1.5); ctx.strokeText(tx.t,0,0);
    const tg=ctx.createLinearGradient(0,-8,0,8); tg.addColorStop(0,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,tx.c); tg.addColorStop(1,tx.c);
    ctx.fillStyle=tg; ctx.fillText(tx.t,0,0); ctx.restore(); }
  ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
  if(FX.post) postFX(glows,W,H);
}
function postFX(glows,W,H){
  // bloom: quarter-res additive pass
  if(!bloomCv) bloomCv=document.createElement('canvas');
  const bw=Math.max(1,W>>2), bh=Math.max(1,H>>2);
  if(bloomCv.width!==bw||bloomCv.height!==bh){ bloomCv.width=bw; bloomCv.height=bh; }
  const b=bloomCv.getContext('2d'); b.setTransform(1,0,0,1,0,0); b.clearRect(0,0,bw,bh);
  camTransform(b,0.25);
  for(const g of glows){ const rg=b.createRadialGradient(g.x,g.y,0,g.x,g.y,g.r); rg.addColorStop(0,`rgba(${g.c},${g.a})`); rg.addColorStop(0.5,`rgba(${g.c},${g.a*0.35})`); rg.addColorStop(1,`rgba(${g.c},0)`);
    b.fillStyle=rg; b.beginPath(); b.arc(g.x,g.y,g.r,0,7); b.fill(); }
  // blur at quarter size (16x fewer pixels than blurring the full-size draw); upscaling softens it further
  let src=bloomCv;
  if('filter' in b){
    if(!bloomBlurCv) bloomBlurCv=document.createElement('canvas');
    if(bloomBlurCv.width!==bw||bloomBlurCv.height!==bh){ bloomBlurCv.width=bw; bloomBlurCv.height=bh; }
    const bb=bloomBlurCv.getContext('2d'); bb.clearRect(0,0,bw,bh); bb.filter='blur(1.5px)'; bb.drawImage(bloomCv,0,0); bb.filter='none';
    src=bloomBlurCv;
  }
  ctx.save(); ctx.setTransform(1,0,0,1,0,0);
  ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.55;
  ctx.drawImage(src,0,0,W,H);
  ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over';
  // grading: cool top, warm bottom
  const gr=ctx.createLinearGradient(0,0,0,H); const G3=SCENE.time.grade; gr.addColorStop(0,G3[0]); gr.addColorStop(0.6,G3[1]); gr.addColorStop(1,G3[2]);
  ctx.globalCompositeOperation='soft-light'; ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='source-over';
  // vignette
  const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.45,W/2,H/2,Math.max(W,H)*0.78);
  vg.addColorStop(0,'rgba(15,8,25,0)'); vg.addColorStop(1,'rgba(15,8,25,.5)');
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
  // grain
  if(!grainCv){ grainCv=document.createElement('canvas'); grainCv.width=grainCv.height=160; const g=grainCv.getContext('2d'); const im=g.createImageData(160,160);
    for(let i=0;i<im.data.length;i+=4){ const v=128+Math.round((Math.random()*2-1)*60); im.data[i]=im.data[i+1]=im.data[i+2]=v; im.data[i+3]=255; } g.putImageData(im,0,0); }
  const pat=ctx.createPattern(grainCv,'repeat'); ctx.globalCompositeOperation='overlay'; ctx.globalAlpha=0.07;
  ctx.translate(Math.floor(Math.random()*160),Math.floor(Math.random()*160)); ctx.fillStyle=pat; ctx.fillRect(-160,-160,W+160,H+160);
  ctx.restore();
}
function drawCloud(x,y,s){
  const parts=[[0,0,26],[22,4,20],[-24,6,18],[8,-10,18],[-8,8,16]];
  for(const [dx,dy,r] of parts){
    const cg=ctx.createRadialGradient(x+dx*s-r*s*0.3,y+dy*s-r*s*0.4,0,x+dx*s,y+dy*s,r*s);
    const T=SCENE.time; cg.addColorStop(0,`rgba(${T.cloud[0]},.85)`); cg.addColorStop(0.7,`rgba(${T.cloud[1]},.45)`); cg.addColorStop(1,`rgba(${T.cloud[1]},0)`);
    ctx.fillStyle=cg; ctx.beginPath(); ctx.arc(x+dx*s,y+dy*s,r*s,0,7); ctx.fill();
  }
}
function drawPuffs(c,puffs,ink){ // outline pass, base pass, lit top-left pass
  for(const pass of [0,1,2]) for(const u of puffs){
    c.globalAlpha=u.a; c.fillStyle=pass===0?ink:u.col[pass===1?1:0]; c.beginPath();
    if(pass===2) c.arc(u.x-u.r*0.22,u.y-u.r*0.24,u.r*0.66,0,7); else c.arc(u.x,u.y,pass===0?u.r+OW:u.r,0,7); c.fill(); }
  c.globalAlpha=1;
}
