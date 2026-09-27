// Shells in flight: ground shadows, trails and the per-vehicle projectile art
'use strict';

function drawShells(glows,ink){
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
}
