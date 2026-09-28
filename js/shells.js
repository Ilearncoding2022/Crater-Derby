// Shells in flight: ground shadows, tapered trail ribbons and the cel-shaded projectile art
'use strict';

// shell tones in the vehicles' cel language (hi = lit, mid = base, lo = shadow)
const SHELL_T={
  slug:{hi:'#aab3c8',mid:'#646c82',lo:'#3a4054'}, iron:{hi:'#8d93a8',mid:'#454a5e',lo:'#262a3a'},
  hot:{hi:'#ffffff',mid:'#86d4ff',lo:'#2b7fd0'}, body:{hi:'#ffffff',mid:'#dde2ec',lo:'#9098ad'}
};
// trail ribbons per look: head and tail half-widths (k = times pr.r, else world units), gradient stops tail -> head
const TRAILS={
  shell:{h:0.55,k:true,t:0,s:[[0,'rgba(255,120,40,0)'],[0.5,'rgba(255,165,70,.45)'],[1,'rgba(255,232,140,.92)']]},
  bomblet:{h:1.3,t:0,s:[[0,'rgba(140,205,255,0)'],[0.6,'rgba(170,225,255,.4)'],[1,'rgba(235,250,255,.9)']]},
  rocket:{h:0.45,k:true,t:2.1,s:[[0,'rgba(200,200,208,0)'],[0.45,'rgba(212,212,220,.32)'],[1,'rgba(236,236,242,.62)']]},
  drifter:{h:0.9,t:0.35,s:[[0,'rgba(255,255,255,0)'],[1,'rgba(255,255,255,.35)']]},
  mortar:{h:1.7,t:0,s:[[0,'rgba(255,140,60,0)'],[0.5,'rgba(255,175,90,.4)'],[1,'rgba(255,225,150,.85)']]}
};
const TR_P=new Float32Array(40), TR_E=new Float32Array(80); // ribbon scratch: kept trail points, then left/right edge points

// one smooth tapered ribbon along a trail, filled once with a gradient from the tail (transparent) to the head
function trailRibbon(tr,L,r){
  let n=0;
  for(const q of tr){ if(n&&Math.abs(q.x-TR_P[n*2-2])+Math.abs(q.y-TR_P[n*2-1])<0.6) n--; TR_P[n*2]=q.x; TR_P[n*2+1]=q.y; n++; } // drop near-duplicates, keep the newest
  if(n<2) return;
  const hw=L.k?L.h*r:L.h, tw=L.k?L.t*r:L.t; let nx=0, ny=-1;
  for(let i=0;i<n;i++){
    const a=Math.max(i-1,0), b=Math.min(i+1,n-1); let dx=TR_P[b*2]-TR_P[a*2], dy=TR_P[b*2+1]-TR_P[a*2+1], l=Math.hypot(dx,dy);
    if(l<1e-3&&i){ dx=TR_P[i*2]-TR_P[i*2-2]; dy=TR_P[i*2+1]-TR_P[i*2-1]; l=Math.hypot(dx,dy); } // a straight reversal: use the incoming step
    if(l>1e-3){ nx=-dy/l; ny=dx/l; }
    const w=tw+(hw-tw)*i/(n-1), x=TR_P[i*2], y=TR_P[i*2+1];
    TR_E[i*4]=x+nx*w; TR_E[i*4+1]=y+ny*w; TR_E[i*4+2]=x-nx*w; TR_E[i*4+3]=y-ny*w;
  }
  const hx=TR_P[n*2-2], hy=TR_P[n*2-1], an=Math.atan2(TR_E[n*4-3]-hy,TR_E[n*4-4]-hx);
  ctx.beginPath(); ctx.moveTo(TR_E[0],TR_E[1]);
  for(let i=1;i<n-1;i++) ctx.quadraticCurveTo(TR_E[i*4],TR_E[i*4+1],(TR_E[i*4]+TR_E[i*4+4])/2,(TR_E[i*4+1]+TR_E[i*4+5])/2);
  ctx.lineTo(TR_E[n*4-4],TR_E[n*4-3]); ctx.arc(hx,hy,hw,an,an-Math.PI,true); // round nose under the shell
  for(let i=n-2;i>0;i--) ctx.quadraticCurveTo(TR_E[i*4+2],TR_E[i*4+3],(TR_E[i*4+2]+TR_E[i*4-2])/2,(TR_E[i*4+3]+TR_E[i*4-1])/2);
  ctx.lineTo(TR_E[2],TR_E[3]);
  if(tw>0.5){ const at=Math.atan2(TR_E[3]-TR_P[1],TR_E[2]-TR_P[0]); ctx.arc(TR_P[0],TR_P[1],tw,at,at-Math.PI,true); } // round tail on wide smoke
  ctx.closePath();
  const g=ctx.createLinearGradient(TR_P[0],TR_P[1],hx,hy); for(const s of L.s) g.addColorStop(s[0],s[1]);
  ctx.fillStyle=g; ctx.fill();
}
// cel ball: ink rim, shadow crescent away from the light (lx,ly), lit crescent toward it, white specular dot
function celBall(x,y,r,tn,ink,lx,ly){
  ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+Math.min(OW,r*0.3),0,7); ctx.fill(); // tiny shells get a thinner rim, or they read as hollow rings
  ctx.save(); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.clip(); ctx.fillStyle=tn.lo; ctx.fill();
  ctx.fillStyle=tn.mid; ctx.beginPath(); ctx.arc(x+lx*r*0.3,y+ly*r*0.3,r*0.92,0,7); ctx.fill();
  const ox=x-lx*r*0.3, oy=y-ly*r*0.3; ctx.fillStyle=tn.hi; ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arc(x,y,r,0,7); ctx.moveTo(ox+r*1.02,oy); ctx.arc(ox,oy,r*1.02,0,7); ctx.fill('evenodd');
  ctx.restore();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x+lx*r*0.45,y+ly*r*0.45,Math.max(0.7,r*0.2),0,7); ctx.fill();
}

function drawShells(glows,ink){
  // projectile ground shadows
  for(const pr of projectiles){
    if(pr.x<0||pr.x>=WORLD_W) continue; const gy=gAt(pr.x), h=gy-pr.y; if(h<=0||h>260) continue;
    const a=0.35*(1-h/260); const off=-Math.sign(SUN.x-pr.x)*h*0.12;
    ctx.fillStyle=`rgba(20,10,5,${a})`; ctx.beginPath(); ctx.ellipse(pr.x+off,gy,pr.r*1.6+h*0.02,pr.r*0.55,0,0,7); ctx.fill();
  }
  // projectiles by type
  ctx.lineJoin='round'; ctx.lineCap='round';
  for(const pr of projectiles){
    if(pr.type==='rocket'&&pr.burn>0) glows.push({x:pr.x,y:pr.y,r:16,c:'255,170,80',a:0.8});
    else if(pr.type==='drifter') glows.push({x:pr.x,y:pr.y,r:8,c:'255,90,90',a:pr.age%20<10?0.7:0.15});
    else if(pr.type==='mortar') glows.push({x:pr.x,y:pr.y-6,r:10,c:'255,200,100',a:0.7});
    else glows.push({x:pr.x,y:pr.y,r:pr.r*2.5,c:pr.r<4?'150,220,255':'255,210,130',a:0.8});
    const isRocket=pr.type==='rocket', isDrift=pr.type==='drifter', isMortar=pr.type==='mortar', isBomblet=pr.type==='bomblet';
    // light from above, on the sun's side (the moon's at night)
    const lx=(Math.sign(SUN.x-pr.x)||1)*0.6, ly=-0.8;
    if(isRocket&&pr.burn<=0) ctx.globalAlpha=0.6; // coasting: the smoke thins out
    trailRibbon(pr.trail,TRAILS[isRocket?'rocket':isDrift?'drifter':isMortar?'mortar':isBomblet?'bomblet':'shell'],pr.r);
    ctx.globalAlpha=1;
    if(isRocket){
      const h=Math.atan2(pr.vy,pr.vx), s=-Math.sin(h)*lx+Math.cos(h)*ly<0?-1:1; // lit side in the rocket's frame
      ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
      if(pr.burn>0){ const fl=ctx.createRadialGradient(-6,0,1,-10,0,10); fl.addColorStop(0,'rgba(255,240,180,.95)'); fl.addColorStop(0.5,'rgba(255,140,40,.7)'); fl.addColorStop(1,'rgba(255,80,20,0)');
        ctx.fillStyle=fl; ctx.beginPath(); ctx.ellipse(-11,0,10+Math.random()*3,4,0,0,7); ctx.fill(); }
      const fin=f=>{ ctx.beginPath(); ctx.moveTo(-2,f*2.5); ctx.lineTo(-8.5,f*7); ctx.lineTo(-10.5,f*7); ctx.lineTo(-9,f*2.5); ctx.closePath(); };
      const body=()=>{ ctx.beginPath(); ctx.moveTo(9,0); ctx.quadraticCurveTo(6,-3.2,2,-3.2); ctx.lineTo(-8,-3.2); ctx.lineTo(-8,3.2); ctx.lineTo(2,3.2); ctx.quadraticCurveTo(6,3.2,9,0); ctx.closePath(); };
      // silhouette outline, then flat fins (lit one bright), then the banded body with its red nose
      ctx.strokeStyle=ink; ctx.lineWidth=OW*2; fin(-1); ctx.stroke(); fin(1); ctx.stroke(); body(); ctx.stroke();
      fin(-s); ctx.fillStyle=TONES.red.lo; ctx.fill(); fin(s); ctx.fillStyle=TONES.red.mid; ctx.fill();
      body(); ctx.fillStyle=SHELL_T.body.mid; ctx.fill(); ctx.save(); ctx.clip();
      ctx.fillStyle=TONES.red.mid; ctx.fillRect(3.5,-4,6,8);
      ctx.fillStyle=SHELL_T.body.hi; ctx.fillRect(-9,s>0?1.5:-4,12.5,2.5); ctx.fillStyle=TONES.red.hi; ctx.fillRect(3.5,s>0?1.5:-4,6,2.5);
      ctx.fillStyle=SHELL_T.body.lo; ctx.fillRect(-9,s>0?-4:0.9,12.5,3.1); ctx.fillStyle=TONES.red.lo; ctx.fillRect(3.5,s>0?-4:0.9,6,3.1);
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.roundRect(-4,s*2-0.7,5,1.4,0.7); ctx.fill();
      ctx.restore(); ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); ctx.moveTo(3.5,-3.2); ctx.lineTo(3.5,3.2); ctx.stroke(); // nose seam
      ctx.restore();
    } else if(isDrift){
      if(pr.chute){
        const sw=Math.sin(pr.age*0.15)*3, cx=pr.x+sw, cy=pr.y-16, sd=lx>0?1:-1;
        ctx.strokeStyle=ink; ctx.lineWidth=0.9; ctx.beginPath(); for(const k of [-11,-4,4,11]){ ctx.moveTo(pr.x,pr.y-3); ctx.lineTo(cx+k,cy); } ctx.stroke();
        // canopy: flat gores, the sun-side one lit and the far one shaded, scalloped hem, thin ink seams
        const dome=()=>{ ctx.beginPath(); ctx.arc(cx,cy,12,Math.PI,0); for(let k=0;k<4;k++){ const x0=cx+12-k*6; ctx.quadraticCurveTo(x0-3,cy-3,x0-6,cy); } ctx.closePath(); };
        dome(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=TONES.balloon.mid; ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle=TONES.balloon.hi; ctx.beginPath(); ctx.moveTo(cx+sd*6,cy+1); ctx.lineTo(cx+sd*4.2,cy-13); ctx.lineTo(cx+sd*14,cy-13); ctx.lineTo(cx+sd*14,cy+1); ctx.fill();
        ctx.fillStyle=TONES.balloon.lo; ctx.beginPath(); ctx.moveTo(cx-sd*6,cy+1); ctx.lineTo(cx-sd*4.2,cy-13); ctx.lineTo(cx-sd*14,cy-13); ctx.lineTo(cx-sd*14,cy+1); ctx.fill();
        ctx.fillRect(cx-13,cy-2.2,26,3); // shaded hem
        ctx.restore();
        ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); for(const k of [-6,0,6]){ ctx.moveTo(cx+k,cy-0.5); ctx.lineTo(cx+k*0.7,cy-11.5); } ctx.stroke();
        ctx.fillStyle='#fff'; ctx.beginPath(); ctx.ellipse(cx+sd*7.5,cy-7.5,1.1,2.2,sd*0.7,0,7); ctx.fill();
      }
      // spikes: little cones round the mine, turning slowly
      ctx.beginPath(); for(let k=0;k<8;k++){ const a=k*Math.PI/4+pr.age*0.05, c=Math.cos(a), s=Math.sin(a);
        ctx.moveTo(pr.x+c*5-s*1.7,pr.y+s*5+c*1.7); ctx.lineTo(pr.x+c*9.5,pr.y+s*9.5); ctx.lineTo(pr.x+c*5+s*1.7,pr.y+s*5-c*1.7); ctx.closePath(); }
      ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=SHELL_T.iron.hi; ctx.fill();
      celBall(pr.x,pr.y,6,SHELL_T.iron,ink,lx,ly);
      const on=pr.age%20<10; ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y+0.5,2.4,0,7); ctx.fill();
      ctx.fillStyle=on?TONES.red.mid:'#5a1c22'; ctx.beginPath(); ctx.arc(pr.x,pr.y+0.5,1.8,0,7); ctx.fill();
      if(on){ ctx.fillStyle=TONES.red.hi; ctx.beginPath(); ctx.arc(pr.x-0.5,pr.y,0.8,0,7); ctx.fill(); }
    } else if(isMortar){
      const fx=pr.x+Math.cos(pr.age*0.3)*4, fy=pr.y-6;
      // fuse cord from the cap to the spark
      const cord=()=>{ ctx.beginPath(); ctx.moveTo(pr.x,pr.y-6.5); ctx.quadraticCurveTo(pr.x,fy-2,fx,fy); ctx.stroke(); };
      ctx.strokeStyle=ink; ctx.lineWidth=1.2+OW*1.4; cord(); ctx.strokeStyle='#c9a36a'; ctx.lineWidth=1.2; cord();
      celBall(pr.x,pr.y,6,SHELL_T.iron,ink,lx,ly);
      ctx.fillStyle=ink; ctx.beginPath(); ctx.roundRect(pr.x-2-OW*0.7,pr.y-7.4-OW*0.7,4+OW*1.4,2.4+OW*1.4,1); ctx.fill(); // fuse cap
      ctx.fillStyle=TONES.steel.lo; ctx.fillRect(pr.x-2,pr.y-7.4,4,2.4); ctx.fillStyle=TONES.steel.mid; ctx.fillRect(pr.x-2,pr.y-7.4,4,0.9);
      const fg=ctx.createRadialGradient(fx,fy,0,fx,fy,5); fg.addColorStop(0,'rgba(255,255,200,1)'); fg.addColorStop(0.5,'rgba(255,170,60,.7)'); fg.addColorStop(1,'rgba(255,120,40,0)');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.arc(fx,fy,5,0,7); ctx.fill();
    } else {
      // hot shells keep a soft halo behind the cel body so they read against any sky
      const glow=ctx.createRadialGradient(pr.x,pr.y,0,pr.x,pr.y,pr.r*3);
      glow.addColorStop(0,isBomblet?'rgba(200,240,255,.6)':'rgba(255,220,140,.5)'); glow.addColorStop(0.45,isBomblet?'rgba(120,200,255,.22)':'rgba(255,160,80,.2)'); glow.addColorStop(1,'rgba(255,150,80,0)');
      ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(pr.x,pr.y,pr.r*3,0,7); ctx.fill();
      if(isBomblet) celBall(pr.x,pr.y,pr.r,SHELL_T.hot,ink,lx,ly);
      else if(pr.type==='buggy'){ // cluster canister in team colours, seamed where it splits
        const tm=TEAM[pr.owner.id]||TEAM[0]; celBall(pr.x,pr.y,pr.r,tm,ink,lx,ly);
        ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); ctx.moveTo(pr.x-pr.r,pr.y); ctx.lineTo(pr.x+pr.r,pr.y); ctx.stroke();
      } else { // steel slug along its flight, team driving band, lit on the sun side
        const r=pr.r, h=Math.atan2(pr.vy,pr.vx), s=-Math.sin(h)*lx+Math.cos(h)*ly<0?-1:1, tm=TEAM[pr.owner.id]||TEAM[0], T=SHELL_T.slug;
        ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
        ctx.beginPath(); ctx.moveTo(-1.1*r,-0.7*r); ctx.lineTo(0.15*r,-0.7*r); ctx.quadraticCurveTo(1.2*r,-0.62*r,1.25*r,0); ctx.quadraticCurveTo(1.2*r,0.62*r,0.15*r,0.7*r); ctx.lineTo(-1.1*r,0.7*r); ctx.closePath();
        ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=T.mid; ctx.fill(); ctx.save(); ctx.clip();
        const bx=-0.8*r, bw=0.38*r, y0=s>0?0.32*r:-0.8*r, y1=s>0?-0.8*r:0.2*r; // lit strip, shadow strip
        ctx.fillStyle=tm.mid; ctx.fillRect(bx,-r,bw,2*r);
        ctx.fillStyle=T.hi; ctx.fillRect(-2*r,y0,4*r,0.48*r); ctx.fillStyle=tm.hi; ctx.fillRect(bx,y0,bw,0.48*r);
        ctx.fillStyle=T.lo; ctx.fillRect(-2*r,y1,4*r,0.6*r); ctx.fillStyle=tm.lo; ctx.fillRect(bx,y1,bw,0.6*r);
        ctx.restore();
        ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); ctx.moveTo(bx,-0.7*r); ctx.lineTo(bx,0.7*r); ctx.moveTo(bx+bw,-0.7*r); ctx.lineTo(bx+bw,0.7*r); ctx.stroke();
        ctx.fillStyle='#fff'; ctx.beginPath(); ctx.roundRect(0.05*r,s*0.5*r-0.7,0.55*r,1.4,0.7); ctx.fill();
        ctx.restore();
      }
    }
  }
}
