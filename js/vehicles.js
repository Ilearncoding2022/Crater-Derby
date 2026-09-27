// Vehicle artwork, shared by the battlefield and the menu previews
'use strict';

function drawVehicle(q,t){
  const V=VEH[q.type]; const xi=clamp(Math.round(q.x),5,WORLD_W-6);
  // menu previews (q.preview) stand level and in still air, whatever the last match left behind
  const slope=ground&&!q.preview?Math.atan2(ground[xi+4]-ground[xi-4],8):0;
  const hot=q===players[cur]&&(phase==='aim'||phase==='banner');
  const recoil=q.recoil||0;
  ctx.save(); ctx.translate(q.x,q.y+2); ctx.scale(1.3,1.3); ctx.translate(-q.x,-q.y-2);
  // contact shadow
  const sh=ctx.createRadialGradient(q.x,q.y+7,2,q.x,q.y+7,V.w*0.7);
  sh.addColorStop(0,'rgba(20,10,5,.45)'); sh.addColorStop(1,'rgba(20,10,5,0)');
  ctx.fillStyle=sh; ctx.save(); ctx.translate(q.x,q.y+7); ctx.scale(1,0.35); ctx.beginPath(); ctx.arc(0,0,V.w*0.7,0,7); ctx.fill(); ctx.restore();
  // long cast shadow away from the sun
  { const ls=Math.sign(SUN.x-q.x)||1; const cs=ctx.createRadialGradient(0,0,2,0,0,V.w*0.9); cs.addColorStop(0,'rgba(20,10,5,.32)'); cs.addColorStop(1,'rgba(20,10,5,0)');
    ctx.save(); ctx.translate(q.x-ls*V.w*0.5,q.y+6); ctx.scale(1,0.2); ctx.fillStyle=cs; ctx.beginPath(); ctx.arc(0,0,V.w*0.9,0,7); ctx.fill(); ctx.restore(); }
  const frac=q.hp/V.hp; const dead=!!q.dead;
  const dk=dead?Math.min(1,q.deathT/0.6):0; const ease=dk<1?1-Math.pow(1-dk,3):1; // flip onto its side
  // barrel (drops with the wreck)
  const a=dead?(q.angle*Math.PI/180)*(1-ease)+ease*0.1:q.angle*Math.PI/180; const bx=q.x-q.facing*recoil, by=q.y-7+ease*5;
  const bl={tank:24,buggy:20,mortar:14,rocket:18,drifter:16}[q.type];
  const bg=ctx.createLinearGradient(bx,by-4,bx,by+4); bg.addColorStop(0,dead?'#3a3a3e':'#6b6b70'); bg.addColorStop(0.5,'#2c2c30'); bg.addColorStop(1,'#151518');
  ctx.strokeStyle=bg; ctx.lineWidth={tank:6,buggy:4,mortar:8,rocket:5,drifter:4}[q.type]; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx+q.facing*Math.cos(a)*bl,by-Math.sin(a)*bl); ctx.stroke();
  ctx.save(); ctx.translate(q.x-q.facing*recoil,q.y+(dead?ease*3:Math.sin(t*3+q.x)*0.4)); ctx.rotate(slope+(dead?ease*q.deathSpin*1.25:0)+(dead?0:0));
  if(dead){ ctx.translate(0,-ease*4); }
  const tint=dead?-0.55:(frac<0.3?-0.3:(frac<0.6?-0.12:0));
  const baseCol=dead?'#6d6d70':q.color;
  const light=shade(baseCol,0.45+tint*0.5), mid=shade(baseCol,tint), dark=shade(baseCol,-0.45+tint*0.4);
  const wheelSpin=(q.odo||0)*0.15;
  if(q.type==='tank'){
    // tracks
    const tg=ctx.createLinearGradient(0,-2,0,10); tg.addColorStop(0,'#4a4a50'); tg.addColorStop(1,'#141416');
    ctx.fillStyle=tg; ctx.beginPath(); ctx.roundRect(-V.w/2,-2,V.w,11,5.5); ctx.fill();
    ctx.fillStyle='#777'; for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.arc(i*12,3.5,3.2,0,7); ctx.fill(); ctx.fillStyle='#3a3a3e'; ctx.beginPath(); ctx.arc(i*12,3.5,1.4,0,7); ctx.fill(); ctx.fillStyle='#777'; }
    // hull
    const hg=ctx.createLinearGradient(0,-13,0,0); hg.addColorStop(0,light); hg.addColorStop(0.55,mid); hg.addColorStop(1,dark);
    ctx.fillStyle=hg; ctx.beginPath(); ctx.roundRect(-V.w/2+3,-13,V.w-6,13,4); ctx.fill();
    // turret dome
    const dg=ctx.createRadialGradient(-3,-17,1,0,-13,10); dg.addColorStop(0,light); dg.addColorStop(0.6,mid); dg.addColorStop(1,dark);
    ctx.fillStyle=dg; ctx.beginPath(); ctx.arc(0,-13,9,Math.PI,0); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.35)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(0,-13,7,Math.PI*1.15,Math.PI*1.6); ctx.stroke();
  } else if(q.type==='buggy'){
    const hg=ctx.createLinearGradient(0,-9,0,3); hg.addColorStop(0,light); hg.addColorStop(0.5,mid); hg.addColorStop(1,dark);
    ctx.fillStyle=hg; ctx.beginPath(); ctx.roundRect(-V.w/2,-9,V.w,11,5); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.28)'; ctx.beginPath(); ctx.roundRect(-V.w/2+4,-8,V.w*0.5,3,1.5); ctx.fill();
    ctx.strokeStyle=dark; ctx.lineWidth=3; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(-8,-9); ctx.lineTo(-4,-18); ctx.lineTo(6,-18); ctx.lineTo(10,-9); ctx.stroke();
    ctx.strokeStyle=light; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(-3,-17); ctx.lineTo(5,-17); ctx.stroke();
    tires([-11,11],6.5);
  } else if(q.type==='mortar'){
    // flatbed with cab
    const hg=ctx.createLinearGradient(0,-8,0,3); hg.addColorStop(0,light); hg.addColorStop(0.5,mid); hg.addColorStop(1,dark);
    ctx.fillStyle=hg; ctx.beginPath(); ctx.roundRect(-V.w/2,-8,V.w,11,3); ctx.fill();
    const cx=-q.facing*12;
    ctx.fillStyle=hg; ctx.beginPath(); ctx.roundRect(cx-7,-18,14,11,3); ctx.fill();
    ctx.fillStyle='rgba(200,235,255,.7)'; ctx.beginPath(); ctx.roundRect(cx-5+q.facing*2,-16,7,5,1.5); ctx.fill();
    // steel base plate for the tube
    ctx.fillStyle='#3a3a40'; ctx.beginPath(); ctx.roundRect(q.facing*4-7,-11,14,5,2); ctx.fill();
    tires([-12,12],6);
  } else if(q.type==='rocket'){
    const hg=ctx.createLinearGradient(0,-8,0,3); hg.addColorStop(0,light); hg.addColorStop(0.5,mid); hg.addColorStop(1,dark);
    ctx.fillStyle=hg; ctx.beginPath(); ctx.roundRect(-V.w/2,-8,V.w,10,4); ctx.fill();
    ctx.fillStyle='rgba(200,235,255,.7)'; ctx.beginPath(); ctx.roundRect(q.facing*4-6,-7,12,4,1.5); ctx.fill();
    // launch rail box on the back
    const rx=-q.facing*9;
    ctx.save(); ctx.translate(rx,-9); ctx.rotate(-q.facing*(q.angle*Math.PI/180)*0.15);
    const rg=ctx.createLinearGradient(0,-6,0,2); rg.addColorStop(0,'#6a6a72'); rg.addColorStop(1,'#26262c');
    ctx.fillStyle=rg; ctx.beginPath(); ctx.roundRect(-7,-6,14,7,2); ctx.fill();
    ctx.fillStyle='#d94b3a'; ctx.beginPath(); ctx.arc(-4,-2.5,1.6,0,7); ctx.arc(1,-2.5,1.6,0,7); ctx.fill();
    ctx.restore();
    tires([-11,11],6);
  } else if(q.type==='drifter'){
    // pod
    const pg=ctx.createRadialGradient(-4,-10,2,0,-6,16); pg.addColorStop(0,light); pg.addColorStop(0.6,mid); pg.addColorStop(1,dark);
    ctx.fillStyle=pg; ctx.beginPath(); ctx.ellipse(0,-5,V.w/2,9,0,0,7); ctx.fill();
    ctx.fillStyle='rgba(200,235,255,.7)'; ctx.beginPath(); ctx.ellipse(q.facing*5,-7,5,3.5,0,0,7); ctx.fill();
    // balloon on a tether
    const bob=Math.sin(t*1.6+q.x)*2, lean=q.preview?0:wind*0.5;
    ctx.strokeStyle='rgba(60,50,50,.7)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(0,-13); ctx.lineTo(lean*0.6,-24+bob); ctx.stroke();
    const bg2=ctx.createRadialGradient(lean-3,-33+bob,1,lean,-30+bob,9); bg2.addColorStop(0,'#fff0e0'); bg2.addColorStop(0.5,'#e07a5f'); bg2.addColorStop(1,'#8a3a2a');
    ctx.fillStyle=bg2; ctx.beginPath(); ctx.ellipse(lean,-30+bob,8,9.5,0,0,7); ctx.fill();
    tires([-9,9],4.5);
  }
  // scorch marks appear as HP drops
  if(frac<0.6||dead){
    const n=dead?5:(frac<0.3?4:2);
    for(let i=0;i<n;i++){ const sx=Math.sin(i*2.1+q.id*3)*V.w*0.32, sy=-6-((i*7+q.id*5)%9); const rr=3+((i*3+q.id)%3);
      const sg=ctx.createRadialGradient(sx,sy,0,sx,sy,rr); sg.addColorStop(0,'rgba(20,12,8,.75)'); sg.addColorStop(0.6,'rgba(40,25,15,.45)'); sg.addColorStop(1,'rgba(40,25,15,0)');
      ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(sx,sy,rr,0,7); ctx.fill(); }
    if(frac<0.3||dead){ ctx.strokeStyle='rgba(255,120,40,.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(-6,-4); ctx.lineTo(-2,-9); ctx.lineTo(1,-5); ctx.lineTo(5,-11); ctx.stroke(); }
  }
  // sun-side rim light and far-side shade
  { const ls=Math.sign(SUN.x-q.x)||1;
    ctx.fillStyle='rgba(255,230,180,.28)'; ctx.beginPath(); ctx.roundRect(ls*(V.w/2-6)-3,-14,6,14,3); ctx.fill();
    ctx.fillStyle='rgba(20,15,40,.22)'; ctx.beginPath(); ctx.roundRect(-ls*(V.w/2-6)-3,-14,6,14,3); ctx.fill(); }
  function tires(xs,rad){
    for(const i of xs){
      const wg=ctx.createRadialGradient(i-2,1,1,i,3,rad); wg.addColorStop(0,'#3d3d42'); wg.addColorStop(1,'#111');
      ctx.fillStyle=wg; ctx.beginPath(); ctx.arc(i,3,rad,0,7); ctx.fill();
      ctx.save(); ctx.translate(i,3); ctx.rotate(wheelSpin);
      ctx.fillStyle='#9a9aa0'; ctx.beginPath(); ctx.arc(0,0,rad*0.42,0,7); ctx.fill();
      ctx.strokeStyle='#666'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(-rad*0.7,0); ctx.lineTo(rad*0.7,0); ctx.moveTo(0,-rad*0.7); ctx.lineTo(0,rad*0.7); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  if(hot&&!dead){ const pulse=0.6+Math.sin(t*4)*0.3; ctx.fillStyle=q.color; ctx.globalAlpha=pulse; ctx.beginPath(); ctx.moveTo(q.x,q.y-36); ctx.lineTo(q.x-6,q.y-46); ctx.lineTo(q.x+6,q.y-46); ctx.fill(); ctx.globalAlpha=1; }
  ctx.restore();
}
