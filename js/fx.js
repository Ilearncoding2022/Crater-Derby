// Explosion and smoke effects, plus the bloom/grading/vignette/grain post pass
'use strict';

const FX={post:true}; // menu toggle for the post-processing pass
let bloomCv=null, bloomBlurCv=null, grainCv=null, faintCv=null, vignetteCv=null;

function drawEffects(glows,ink){
  const W=canvas.width, H=canvas.height;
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
}
function postFX(glows,W,H){
  // bloom: quarter-res additive pass
  if(!bloomCv) bloomCv=document.createElement('canvas');
  const bw=Math.max(1,W>>2), bh=Math.max(1,H>>2);
  if(bloomCv.width!==bw||bloomCv.height!==bh){ bloomCv.width=bw; bloomCv.height=bh; }
  const b=bloomCv.getContext('2d'); b.setTransform(1,0,0,1,0,0); b.clearRect(0,0,bw,bh);
  for(const g of glows){ camTransform(b,0.25,g.d||1); const rg=b.createRadialGradient(g.x,g.y,0,g.x,g.y,g.r); rg.addColorStop(0,`rgba(${g.c},${g.a})`); rg.addColorStop(0.5,`rgba(${g.c},${g.a*0.35})`); rg.addColorStop(1,`rgba(${g.c},0)`);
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
  // vignette: painted once per canvas size at quarter res (it's that smooth), then stretched
  if(!vignetteCv||vignetteCv.key!==W+'x'+H){ vignetteCv=vignetteCv||document.createElement('canvas'); vignetteCv.key=W+'x'+H; vignetteCv.width=bw; vignetteCv.height=bh;
    const v=vignetteCv.getContext('2d'); v.scale(bw/W,bh/H);
    const vg=v.createRadialGradient(W/2,H/2,Math.min(W,H)*0.45,W/2,H/2,Math.max(W,H)*0.78);
    vg.addColorStop(0,'rgba(15,8,25,0)'); vg.addColorStop(1,'rgba(15,8,25,.5)');
    v.fillStyle=vg; v.fillRect(0,0,W,H); }
  ctx.drawImage(vignetteCv,0,0,W,H);
  // grain
  if(!grainCv){ grainCv=document.createElement('canvas'); grainCv.width=grainCv.height=160; const g=grainCv.getContext('2d'); const im=g.createImageData(160,160);
    for(let i=0;i<im.data.length;i+=4){ const v=128+Math.round((Math.random()*2-1)*60); im.data[i]=im.data[i+1]=im.data[i+2]=v; im.data[i+3]=255; } g.putImageData(im,0,0); }
  const pat=ctx.createPattern(grainCv,'repeat'); ctx.globalCompositeOperation='overlay'; ctx.globalAlpha=0.07;
  ctx.translate(Math.floor(Math.random()*160),Math.floor(Math.random()*160)); ctx.fillStyle=pat; ctx.fillRect(-160,-160,W+160,H+160);
  ctx.restore();
}
function drawPuffs(c,puffs,ink){ // outline pass, base pass, lit top-left pass
  for(const pass of [0,1,2]) for(const u of puffs){
    c.globalAlpha=u.a; c.fillStyle=pass===0?ink:u.col[pass===1?1:0]; c.beginPath();
    if(pass===2) c.arc(u.x-u.r*0.22,u.y-u.r*0.24,u.r*0.66,0,7); else c.arc(u.x,u.y,pass===0?u.r+OW:u.r,0,7); c.fill(); }
  c.globalAlpha=1;
}
