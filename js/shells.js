// Shells in flight: ground shadows, tapered trail ribbons and the cel-shaded art for every weapon's projectile, the planted airstrike flare, the grapple anchor's rope, the thunderhead cloud, the frog's tongue and froglets, the skunk's stink bombs, the shrimp's bubbles the thunderbird's feather, ball lightning and bolt, the porcupine's quills and burr, and the dung beetle's balls
'use strict';

// shell tones in the vehicles' cel language (hi = lit, mid = base, lo = shadow)
const SHELL_T={
  slug:{hi:'#aab3c8',mid:'#646c82',lo:'#3a4054'}, iron:{hi:'#8d93a8',mid:'#454a5e',lo:'#262a3a'},
  hot:{hi:'#ffffff',mid:'#86d4ff',lo:'#2b7fd0'}, body:{hi:'#ffffff',mid:'#dde2ec',lo:'#9098ad'},
  pellet:{hi:'#ffffff',mid:'#ffd27a',lo:'#e08a2a'}
};
// trail ribbons per look: head and tail half-widths (k = times pr.r, else world units), gradient stops tail -> head
const TRAILS={
  shell:{h:0.55,k:true,t:0,s:[[0,'rgba(255,120,40,0)'],[0.5,'rgba(255,165,70,.45)'],[1,'rgba(255,232,140,.92)']]},
  bomblet:{h:1.3,t:0,s:[[0,'rgba(140,205,255,0)'],[0.6,'rgba(170,225,255,.4)'],[1,'rgba(235,250,255,.9)']]},
  rocket:{h:0.45,k:true,t:2.1,s:[[0,'rgba(200,200,208,0)'],[0.45,'rgba(212,212,220,.32)'],[1,'rgba(236,236,242,.62)']]},
  drifter:{h:0.9,t:0.35,s:[[0,'rgba(255,255,255,0)'],[1,'rgba(255,255,255,.35)']]},
  mortar:{h:1.7,t:0,s:[[0,'rgba(255,140,60,0)'],[0.5,'rgba(255,175,90,.4)'],[1,'rgba(255,225,150,.85)']]},
  sabot:{h:0.35,k:true,t:0,s:[[0,'rgba(255,255,255,0)'],[0.6,'rgba(225,238,255,.4)'],[1,'rgba(245,250,255,.85)']]},
  pellet:{h:1,t:0,s:[[0,'rgba(255,170,70,0)'],[1,'rgba(255,225,150,.75)']]},
  storm:{h:1.4,t:0,s:[[0,'rgba(120,150,220,0)'],[1,'rgba(170,195,255,.6)']]},
  stink:{h:2.2,t:0.8,s:[[0,'rgba(170,200,90,0)'],[0.6,'rgba(190,215,110,.35)'],[1,'rgba(220,235,150,.6)']]},
  musk:{h:1.1,t:0,s:[[0,'rgba(180,210,90,0)'],[1,'rgba(215,235,140,.7)']]},
  jet:{h:5.5,t:0.8,s:[[0,'rgba(60,150,220,0)'],[0.35,'rgba(70,165,230,.55)'],[0.8,'rgba(130,205,245,.85)'],[1,'rgba(225,247,255,1)']]},
  bubble:{h:0.5,k:true,t:0,s:[[0,'rgba(200,240,255,0)'],[0.6,'rgba(200,240,255,.35)'],[1,'rgba(235,250,255,.8)']]},
  boil:{h:0.7,k:true,t:0.3,s:[[0,'rgba(255,120,60,0)'],[0.5,'rgba(255,190,120,.45)'],[1,'rgba(255,245,215,.9)']]},
  gold:{h:1.1,t:0,s:[[0,'rgba(255,200,80,0)'],[0.6,'rgba(255,215,110,.4)'],[1,'rgba(255,245,190,.85)']]},
  ball:{h:0.9,k:true,t:0.6,s:[[0,'rgba(255,190,70,0)'],[0.5,'rgba(255,210,100,.3)'],[1,'rgba(255,240,170,.7)']]},
  fire:{h:0.85,k:true,t:0.5,s:[[0,'rgba(120,60,50,0)'],[0.35,'rgba(255,90,30,.45)'],[0.8,'rgba(255,170,60,.8)'],[1,'rgba(255,240,170,.95)']]},
  ice:{h:0.6,k:true,t:0,s:[[0,'rgba(200,235,255,0)'],[0.6,'rgba(210,240,255,.4)'],[1,'rgba(245,252,255,.9)']]},
  grit:{h:2.6,t:0.8,s:[[0,'rgba(200,170,120,0)'],[0.5,'rgba(215,188,140,.45)'],[1,'rgba(235,215,175,.8)']]}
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

// trail ribbon per projectile look
const TRAIL_OF={slug:'shell',canister:'shell',sabot:'sabot',bomblet:'bomblet',pellet:'pellet',fuse:'mortar',drill:'mortar',roller:'mortar',
  rocket:'rocket',pod:'rocket',flare:'rocket',missile:'rocket',mine:'drifter',anchor:'drifter',storm:'storm',acorn:'shell',seed:'shell',frog:'drifter',spawn:'bomblet',
  stinkbomb:'stink',musk:'musk',jet:'jet',bubble:'bubble',boil:'boil',feather:'gold',ball:'ball',thunder:'gold',quill:'sabot',burr:'drifter',dung:'drifter',boulder:'drifter',
  wbubble:'bubble',mudball:'drifter',bit:'sabot',rivetcan:'shell',rivet:'sabot',fireball:'fire',
  icicle:'ice',shard:'ice',frostmine:'drifter',glacier:'ice',spit:'fire',ember:'fire',emberball:'fire',emberpiece:'fire',bullet:'pellet',kite:'drifter',grit:'grit',rock:'drifter',clod:'drifter'};
// looks drawn by something else, or not at all: the leaping frog is the vehicle itself, the root is underground, a throw is the vehicle
const NO_SHELL={frog:1,root:1,throw:1,chain:1,croc:1,flame:1,dozer:1}; // (and the Bulldozer diving: the vehicle itself) // (the rolling crocodile is drawn as itself, the flame by its fire: dragon.js) // (and Chain Lightning's jumps: gold zaps, thunder.js)
// the bloom glow each look gives off
function shellGlow(pr,glows){
  const L=pr.look;
  if(pr.charged) glows.push({x:pr.x,y:pr.y,r:18,c:'150,185,255',a:0.5+0.3*Math.sin(pr.age*0.9)}); // charged by lightning (storms.js)
  if(pr.cloud){ if(pr.cloud.flash>0.05) glows.push({x:pr.x,y:pr.y,r:70,c:'190,205,255',a:0.8*pr.cloud.flash}); }
  else if(pr.stuck>0) glows.push({x:pr.x,y:pr.y-4,r:22,c:'255,70,50',a:0.6+0.3*Math.sin(pr.age*0.8)});
  else if((L==='rocket'||L==='pod'||L==='flare'||L==='missile')&&pr.burn>0) glows.push({x:pr.x,y:pr.y,r:L==='pod'?10:16,c:'255,170,80',a:0.8});
  else if(L==='mine') glows.push({x:pr.x,y:pr.y,r:8,c:'255,90,90',a:pr.age%20<10?0.7:0.15});
  else if(L==='fuse'||L==='drill') glows.push({x:pr.x,y:pr.y-6,r:10,c:'255,200,100',a:0.7});
  else if(L==='storm') glows.push({x:pr.x,y:pr.y,r:14,c:'150,180,255',a:0.6});
  else if(L==='boil') glows.push({x:pr.x,y:pr.y,r:pr.r*4,c:'255,170,90',a:0.9});
  else if(L==='bubble') glows.push({x:pr.x,y:pr.y,r:pr.r*2.4,c:'190,235,255',a:0.4});
  else if(L==='jet') glows.push({x:pr.x,y:pr.y,r:16,c:'150,215,255',a:0.55});
  else if(L==='ball') glows.push({x:pr.x,y:pr.y,r:pr.r*5,c:'255,205,90',a:0.75+0.25*Math.sin(pr.age*0.7)});
  else if(L==='thunder') glows.push({x:pr.x,y:pr.y,r:26,c:'255,210,100',a:0.85});
  else if(L==='feather') glows.push({x:pr.x,y:pr.y,r:14,c:'255,215,120',a:0.45});
  else if(L==='fireball'||L==='spit'||L==='emberball'||L==='emberpiece') glows.push({x:pr.x,y:pr.y,r:pr.r*4.5,c:'255,140,50',a:0.85});
  else if(L==='ember') glows.push({x:pr.x,y:pr.y,r:pr.r*3.5,c:'255,160,60',a:0.7+0.2*Math.sin(pr.age*0.8)});
  else if(L==='frostmine'||L==='icicle'||L==='glacier') glows.push({x:pr.x,y:pr.y,r:pr.r*2.4,c:'170,225,255',a:0.4});
  else if(L==='shard'||L==='bullet'||L==='kite'||L==='grit'||L==='twister'||L==='rock'||L==='clod') {}
  else if(L==='wbubble') glows.push({x:pr.x,y:pr.y,r:pr.r*2.2,c:'190,235,255',a:0.35});
  else if(L==='stinkbomb'||L==='musk'||L==='mudball'||L==='bit'||L==='rivetcan'||L==='rivet') {}
  else if(L==='anchor'||L==='roller'||L==='tongue'||L==='froglet'||L==='quill'||L==='burr'||L==='dung'||L==='boulder'||NO_SHELL[L]) {}
  else glows.push({x:pr.x,y:pr.y,r:pr.r*2.5,c:L==='bomblet'?'150,220,255':'255,210,130',a:0.8});
}
// a rocket along heading h, k times its usual size: flame while it burns, fins, banded body with its nose.
// body/nose: tone sets. (lx,ly): the light.
function drawRocket(x,y,h,k,burning,body,nose,ink,lx,ly){
  const s=-Math.sin(h)*lx+Math.cos(h)*ly<0?-1:1; // lit side in the rocket's frame
  ctx.save(); ctx.translate(x,y); ctx.rotate(h); ctx.scale(k,k);
  if(burning){ const fl=ctx.createRadialGradient(-6,0,1,-10,0,10); fl.addColorStop(0,'rgba(255,240,180,.95)'); fl.addColorStop(0.5,'rgba(255,140,40,.7)'); fl.addColorStop(1,'rgba(255,80,20,0)');
    ctx.fillStyle=fl; ctx.beginPath(); ctx.ellipse(-11,0,10+Math.random()*3,4,0,0,7); ctx.fill(); }
  const fin=f=>{ ctx.beginPath(); ctx.moveTo(-2,f*2.5); ctx.lineTo(-8.5,f*7); ctx.lineTo(-10.5,f*7); ctx.lineTo(-9,f*2.5); ctx.closePath(); };
  const hull=()=>{ ctx.beginPath(); ctx.moveTo(9,0); ctx.quadraticCurveTo(6,-3.2,2,-3.2); ctx.lineTo(-8,-3.2); ctx.lineTo(-8,3.2); ctx.lineTo(2,3.2); ctx.quadraticCurveTo(6,3.2,9,0); ctx.closePath(); };
  // silhouette outline, then flat fins (lit one bright), then the banded body with its nose
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2/k; fin(-1); ctx.stroke(); fin(1); ctx.stroke(); hull(); ctx.stroke();
  fin(-s); ctx.fillStyle=nose.lo; ctx.fill(); fin(s); ctx.fillStyle=nose.mid; ctx.fill();
  hull(); ctx.fillStyle=body.mid; ctx.fill(); ctx.save(); ctx.clip();
  ctx.fillStyle=nose.mid; ctx.fillRect(3.5,-4,6,8);
  ctx.fillStyle=body.hi; ctx.fillRect(-9,s>0?1.5:-4,12.5,2.5); ctx.fillStyle=nose.hi; ctx.fillRect(3.5,s>0?1.5:-4,6,2.5);
  ctx.fillStyle=body.lo; ctx.fillRect(-9,s>0?-4:0.9,12.5,3.1); ctx.fillStyle=nose.lo; ctx.fillRect(3.5,s>0?-4:0.9,6,3.1);
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.roundRect(-4,s*2-0.7,5,1.4,0.7); ctx.fill();
  ctx.restore(); ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55/k; ctx.beginPath(); ctx.moveTo(3.5,-3.2); ctx.lineTo(3.5,3.2); ctx.stroke(); // nose seam
  ctx.restore();
}
// steel slug along its flight with a team driving band, lit on the sun side; long > 1 stretches it into a sabot dart
function drawSlug(pr,ink,lx,ly,long){
  const r=pr.r, h=Math.atan2(pr.vy,pr.vx), s=-Math.sin(h)*lx+Math.cos(h)*ly<0?-1:1, tm=TEAM[pr.owner.team]||TEAM[0], T=SHELL_T.slug, n=1.25*long, b=-1.1*long;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
  ctx.beginPath(); ctx.moveTo(b*r,-0.7*r); ctx.lineTo(0.15*r,-0.7*r); ctx.quadraticCurveTo(n*0.96*r,-0.62*r,n*r,0); ctx.quadraticCurveTo(n*0.96*r,0.62*r,0.15*r,0.7*r); ctx.lineTo(b*r,0.7*r); ctx.closePath();
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=T.mid; ctx.fill(); ctx.save(); ctx.clip();
  const bx=(b+0.3)*r, bw=0.38*r, y0=s>0?0.32*r:-0.8*r, y1=s>0?-0.8*r:0.2*r; // lit strip, shadow strip
  ctx.fillStyle=tm.mid; ctx.fillRect(bx,-r,bw,2*r);
  ctx.fillStyle=T.hi; ctx.fillRect(-3*r,y0,6*r,0.48*r); ctx.fillStyle=tm.hi; ctx.fillRect(bx,y0,bw,0.48*r);
  ctx.fillStyle=T.lo; ctx.fillRect(-3*r,y1,6*r,0.6*r); ctx.fillStyle=tm.lo; ctx.fillRect(bx,y1,bw,0.6*r);
  ctx.restore();
  ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); ctx.moveTo(bx,-0.7*r); ctx.lineTo(bx,0.7*r); ctx.moveTo(bx+bw,-0.7*r); ctx.lineTo(bx+bw,0.7*r); ctx.stroke();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.roundRect(0.05*r,s*0.5*r-0.7,0.55*r*long,1.4,0.7); ctx.fill();
  ctx.restore();
}
// the mortar's iron ball with its fuse cord and spark (drawn smaller for the Bouncer's small bombs)
function drawFuseBall(pr,ink,lx,ly){
  const k=pr.small?pr.r/6:1; if(k!==1){ ctx.save(); ctx.translate(pr.x,pr.y); ctx.scale(k,k); ctx.translate(-pr.x,-pr.y); }
  const fx=pr.x+Math.cos(pr.age*0.3)*4, fy=pr.y-6;
  const cord=()=>{ ctx.beginPath(); ctx.moveTo(pr.x,pr.y-6.5); ctx.quadraticCurveTo(pr.x,fy-2,fx,fy); ctx.stroke(); };
  ctx.strokeStyle=ink; ctx.lineWidth=1.2+OW*1.4; cord(); ctx.strokeStyle='#c9a36a'; ctx.lineWidth=1.2; cord();
  celBall(pr.x,pr.y,6,SHELL_T.iron,ink,lx,ly);
  ctx.fillStyle=ink; ctx.beginPath(); ctx.roundRect(pr.x-2-OW*0.7,pr.y-7.4-OW*0.7,4+OW*1.4,2.4+OW*1.4,1); ctx.fill(); // fuse cap
  ctx.fillStyle=TONES.steel.lo; ctx.fillRect(pr.x-2,pr.y-7.4,4,2.4); ctx.fillStyle=TONES.steel.mid; ctx.fillRect(pr.x-2,pr.y-7.4,4,0.9);
  const fg=ctx.createRadialGradient(fx,fy,0,fx,fy,5); fg.addColorStop(0,'rgba(255,255,200,1)'); fg.addColorStop(0.5,'rgba(255,170,60,.7)'); fg.addColorStop(1,'rgba(255,120,40,0)');
  ctx.fillStyle=fg; ctx.beginPath(); ctx.arc(fx,fy,5,0,7); ctx.fill();
  if(k!==1) ctx.restore();
}
// the thunderhead: a dark cel cloud (ink rim, base, lit crown, shaded belly), a little rain, lit up white as it strikes
const STORM_LOBES=[[-20,3,13],[-8,-6,16],[8,-4,15],[21,3,11],[1,6,14]];
function drawStormCloud(pr,ink){
  const c=pr.cloud, fl=c.flash, sw=Math.sin(pr.age*0.05)*1.5, x=pr.x+sw, y=pr.y;
  c.flash*=0.88;
  ctx.strokeStyle='rgba(170,190,230,.45)'; ctx.lineWidth=1.2; ctx.beginPath(); // rain
  for(let i=0;i<7;i++){ const rx=x-21+i*7, ry=y+12+((pr.age*3+i*17)%26); ctx.moveTo(rx,ry); ctx.lineTo(rx-2,ry+6); } ctx.stroke();
  const lobes=(g,dy)=>{ ctx.beginPath(); for(const [lx,ly,r] of STORM_LOBES){ ctx.moveTo(x+lx+r+g,y+ly+dy); ctx.arc(x+lx,y+ly+dy,r+g,0,7); } };
  lobes(OW,0); ctx.fillStyle=ink; ctx.fill();
  ctx.save(); lobes(0,0); ctx.clip();
  ctx.fillStyle=mixHex('#5a6076','#e8eeff',fl); ctx.fillRect(x-40,y-30,80,50);
  ctx.fillStyle=mixHex('#8990a8','#ffffff',fl); lobes(0,-5); ctx.fill();
  ctx.fillStyle=mixHex('#3b3f52','#b8c4ec',fl); ctx.fillRect(x-40,y+9,80,20);
  ctx.restore();
}
// the airstrike's flare, planted where it landed: a short red stick, nose in the dirt, its tip blinking
function drawPlantedFlare(pr,ink){
  const h=pr.h||Math.PI/2, ux=Math.cos(h), uy=Math.sin(h), x0=pr.x-ux*10, y0=pr.y-uy*10, on=pr.age%16<8;
  ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=4.2+OW*1.4; ctx.beginPath(); ctx.moveTo(pr.x,pr.y); ctx.lineTo(x0,y0); ctx.stroke();
  ctx.strokeStyle=TONES.red.mid; ctx.lineWidth=4.2; ctx.stroke();
  ctx.strokeStyle=TONES.red.hi; ctx.lineWidth=1.3; ctx.beginPath(); ctx.moveTo(pr.x-uy*0.9,pr.y+ux*0.9); ctx.lineTo(x0-uy*0.9,y0+ux*0.9); ctx.stroke();
  const g=ctx.createRadialGradient(x0,y0,0,x0,y0,9); g.addColorStop(0,on?'rgba(255,245,220,1)':'rgba(255,200,180,.8)'); g.addColorStop(0.4,'rgba(255,80,60,.8)'); g.addColorStop(1,'rgba(255,60,40,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x0,y0,9,0,7); ctx.fill();
}

// the grapple anchor, crown first along its flight (or as it hooked, while it drags): ring, stock, shank and two fluked arms in
// cel iron, trailing a rope back along its path from the ring
function drawAnchor(pr,ink,lx,ly){
  const h=pr.tow?pr.tow.h:Math.atan2(pr.vy,pr.vx), c=Math.cos(h), sn=Math.sin(h), s=-sn*lx+c*ly<0?-1:1, T=SHELL_T.iron;
  const tr=pr.trail, pts=[[pr.x-c*13,pr.y-sn*13]];
  for(let i=tr.length-2;i>=0&&pts.length<8;i--){ const q=tr[i]; if(Math.hypot(q.x-pr.x,q.y-pr.y)<15) continue;
    const w=Math.sin(i*1.3+pr.age*0.4)*1.6, l=pts.length; pts.push([q.x-sn*w*l/4,q.y+c*w*l/4]); } // it whips more toward its loose end
  if(pts.length>1){
    const rope=()=>{ ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<pts.length-1;i++) ctx.quadraticCurveTo(pts[i][0],pts[i][1],(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2); const e=pts[pts.length-1]; ctx.lineTo(e[0],e[1]); };
    rope(); ctx.strokeStyle=ink; ctx.lineWidth=1.8+OW*1.4; ctx.stroke(); ctx.strokeStyle='#c9a36a'; ctx.lineWidth=1.8; ctx.stroke();
  }
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
  const bars=()=>{ ctx.beginPath(); ctx.moveTo(-8.5,0); ctx.lineTo(7,0); ctx.moveTo(-6,-5.5); ctx.lineTo(-6,5.5);
    for(const k of [-1,1]){ ctx.moveTo(7,0); ctx.quadraticCurveTo(7,k*7.5,0.5,k*7.5); } };
  const flukes=()=>{ ctx.beginPath(); for(const k of [-1,1]){ ctx.moveTo(-2.5,k*6); ctx.lineTo(1.5,k*9.5); ctx.lineTo(2.8,k*5.2); ctx.closePath(); } };
  const ring=()=>{ ctx.beginPath(); ctx.arc(-11,0,2.4,0,7); };
  ctx.strokeStyle=ink; ctx.lineWidth=2.6+OW*2; bars(); ctx.stroke(); ctx.lineWidth=OW*2; flukes(); ctx.stroke(); ctx.lineWidth=1.3+OW*2; ring(); ctx.stroke();
  ctx.strokeStyle=T.mid; ctx.lineWidth=2.6; bars(); ctx.stroke(); ctx.fillStyle=T.mid; flukes(); ctx.fill(); ctx.lineWidth=1.3; ring(); ctx.stroke();
  ctx.fillStyle=T.lo; ctx.beginPath(); for(const k of [-1,1]) if(k!==s){ ctx.moveTo(-2.5,k*6); ctx.lineTo(1.5,k*9.5); ctx.lineTo(0.2,k*6.4); } ctx.fill(); // the shaded fluke's inner half
  ctx.strokeStyle=T.hi; ctx.lineWidth=0.9; ctx.beginPath(); ctx.moveTo(-8,s*0.6); ctx.lineTo(6,s*0.6); ctx.stroke(); // lit edge along the shank
  ctx.restore();
}

// an acorn tumbling nose first along its flight, its cap behind; Uproot's seed is a darker nut with a green sprout
function drawNut(pr,ink,lx,ly,sprout){
  const h=Math.atan2(pr.vy,pr.vx), r=pr.r, N=sprout?TONES.seed:TONES.acorn;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
  if(sprout){ ctx.strokeStyle=ink; ctx.lineWidth=1.4+OW*2; ctx.beginPath(); ctx.moveTo(-r*0.9,0); ctx.quadraticCurveTo(-r*1.6,-r*0.8,-r*2,-r*0.3); ctx.stroke();
    ctx.strokeStyle=TONES.leaf.mid; ctx.lineWidth=1.4; ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(r*0.15,0,r*1.05,r*0.85,0,0,7); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=N.mid; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle=N.hi; ctx.fillRect(-r,-r,r*2.4,r*0.6); ctx.fillStyle=N.lo; ctx.fillRect(-r,r*0.35,r*2.4,r); ctx.restore();
  ctx.beginPath(); ctx.ellipse(-r*0.55,0,r*0.55,r*0.95,0,0,7); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.4; ctx.stroke(); ctx.fillStyle=TONES.bark.mid; ctx.fill(); // cap
  ctx.restore();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(pr.x+lx*r*0.4,pr.y+ly*r*0.4,Math.max(0.7,r*0.16),0,7); ctx.fill();
}
// the skunk's stink bomb: a tumbling green glass bulb, gas swirling inside, with a brass neck and a cork (bigger for Big Stink)
const STINK_GLASS={hi:'#f4fbd0',mid:'#b6d25a',lo:'#6f8a2c'};
function drawStinkBomb(pr,ink,lx,ly){
  const k=pr.arm.ult?1.45:1, a=pr.age*0.14, c=Math.cos(-a), s=Math.sin(-a), Lx=lx*c-ly*s, Ly=lx*s+ly*c; // the light, in its turning frame
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(a); ctx.scale(k,k);
  const neck=()=>{ ctx.beginPath(); ctx.roundRect(-2.2,-8.2,4.4,3.6,1); }, cork=()=>{ ctx.beginPath(); ctx.roundRect(-1.6,-10.4,3.2,2.6,0.8); };
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2/k; cork(); ctx.stroke(); neck(); ctx.stroke();
  ctx.fillStyle=TONES.wood.mid; cork(); ctx.fill(); ctx.fillStyle=TONES.brass.mid; neck(); ctx.fill(); ctx.fillStyle=TONES.brass.hi; ctx.fillRect(-2.2,-8.2,4.4,1.1);
  celBall(0,0,5.6,STINK_GLASS,ink,Lx,Ly);
  ctx.fillStyle='rgba(90,120,30,.45)'; ctx.beginPath(); ctx.ellipse(-0.8+Math.sin(pr.age*0.2)*0.8,1.4,2.6,1.6,0.4,0,7); ctx.fill(); // the gas inside
  ctx.restore();
}
// Pistol Shrimp bubbles: a clear bubble with a bright rim and a glint; the Boiling Bubble glows white-hot, shimmering
function drawBubble(pr,ink,lx,ly){
  const r=pr.r, hot=pr.look==='boil', x=pr.x, y=pr.y;
  if(hot){ const w=1+0.08*Math.sin(pr.age*1.3), g=ctx.createRadialGradient(x,y,0,x,y,r*w);
    g.addColorStop(0,'#ffffff'); g.addColorStop(0.45,'#fff0b8'); g.addColorStop(0.8,'#ffa050'); g.addColorStop(1,'#e2542e');
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r*w+OW,0,7); ctx.fill(); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r*w,0,7); ctx.fill(); return; }
  ctx.fillStyle='rgba(165,222,250,.5)'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
  ctx.strokeStyle=ink; ctx.lineWidth=OW; ctx.beginPath(); ctx.arc(x,y,r+OW*0.5,0,7); ctx.stroke();
  ctx.strokeStyle='#ffffff'; ctx.lineWidth=Math.max(0.8,r*0.22); const a=Math.atan2(ly,lx); ctx.beginPath(); ctx.arc(x,y,r*0.66,a-0.8,a+0.5); ctx.stroke(); // lit rim
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x+lx*r*0.3,y+ly*r*0.3,Math.max(0.7,r*0.18),0,7); ctx.fill();
}
// a Twin Jet's head: a drop of water drawn out the way it's going (the weave's way, not just the arc's), lit on top, a white glint
function drawJet(pr,ink,lx,ly){
  const h=Math.atan2(pr.y-pr.py,pr.x-pr.px), r=pr.r;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
  const drop=()=>{ ctx.beginPath(); ctx.moveTo(r*1.3,0); ctx.bezierCurveTo(r*1.3,-r*1.05,-r*0.6,-r*1.05,-r*2.6,0); ctx.bezierCurveTo(-r*0.6,r*1.05,r*1.3,r*1.05,r*1.3,0); ctx.closePath(); };
  drop(); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.6; ctx.stroke(); ctx.fillStyle=TONES.water.mid; ctx.fill();
  ctx.save(); drop(); ctx.clip(); const s=-Math.sin(h)*lx+Math.cos(h)*ly<0?-1:1; // the lit side, in the drop's frame
  ctx.fillStyle=TONES.water.lo; ctx.fillRect(-r*3,-s*r*0.35,r*5,-s*r*2); ctx.fillStyle=TONES.water.hi; ctx.fillRect(-r*3,s*r*0.3,r*5,s*r*2); ctx.restore();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.ellipse(r*0.35,s*r*0.4,r*0.45,r*0.22,0,0,7); ctx.fill();
  ctx.restore();
}
// the tongue: a pink lash from the frog's mouth to its sticky tip
function drawTongue(pr,ink){
  const m=muzzleTip(pr.owner,true), lash=()=>{ ctx.beginPath(); ctx.moveTo(m.x,m.y); ctx.quadraticCurveTo((m.x+pr.x)/2,(m.y+pr.y)/2+4,pr.x,pr.y); };
  ctx.lineCap='round'; lash(); ctx.strokeStyle=ink; ctx.lineWidth=3.2+OW*2; ctx.stroke(); ctx.strokeStyle='#ef7d98'; ctx.lineWidth=3.2; ctx.stroke();
  ctx.strokeStyle='#ffc2cf'; ctx.lineWidth=1; lash(); ctx.stroke();
  ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y,3.6+OW,0,7); ctx.fill(); ctx.fillStyle='#e0587a'; ctx.beginPath(); ctx.arc(pr.x,pr.y,3.6,0,7); ctx.fill();
  ctx.fillStyle='#ffd0da'; ctx.beginPath(); ctx.arc(pr.x-1,pr.y-1.2,1.1,0,7); ctx.fill();
}
// a froglet: a small green blob with two eyes on top, squashed on the ground and stretched mid-hop
function drawFroglet(pr,ink,lx,ly){
  const air=pr.hop&&pr.hop.air, dir=Math.sign(pr.vx)||pr.owner.facing, sx=air?0.9:1.15, sy=air?1.12:0.85;
  ctx.save(); ctx.translate(pr.x,pr.y-2); ctx.scale(sx*dir,sy);
  celBall(0,0,3.6,TONES.frog,ink,lx*dir,ly);
  for(const ex of [-0.6,1.8]){ ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(ex,-3,1.5,0,7); ctx.fill(); ctx.fillStyle='#fff3b0'; ctx.beginPath(); ctx.arc(ex,-3,1,0,7); ctx.fill();
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(ex+0.3,-3,0.45,0,7); ctx.fill(); }
  ctx.restore();
}
// the Gale Feather: a long gold flight feather, quill first along its flight, rocking as the wind plays on it
function drawFeather(pr,ink){
  const h=Math.atan2(pr.vy,pr.vx)+Math.sin(pr.age*0.21)*0.25;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h+Math.PI); ctx.scale(1.4,1.4); // drawn tip to the right, so it flies quill first
  const vane=()=>{ ctx.beginPath(); ctx.moveTo(-6,0); ctx.bezierCurveTo(-2,-4.2,6,-4.4,11,-1.6); ctx.lineTo(12.6,0); ctx.lineTo(11,1.2); ctx.lineTo(9.6,0.6); ctx.lineTo(8.6,2.6);
    ctx.bezierCurveTo(4,3.6,-2,3.4,-6,0); ctx.closePath(); };
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2/1.4; vane(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-10,0); ctx.lineTo(-5,0); ctx.stroke();
  const T=TONES.gold; vane(); ctx.fillStyle=T.mid; ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle=T.hi; ctx.fillRect(-7,-5,20,3); ctx.fillStyle=T.lo; ctx.fillRect(-7,1.4,20,3); ctx.restore();
  ctx.strokeStyle=TONES.goldlt.hi; ctx.lineWidth=0.9; ctx.beginPath(); ctx.moveTo(-10,0); ctx.lineTo(11,0); ctx.stroke(); // the quill
  ctx.strokeStyle=T.lo; ctx.lineWidth=0.5; ctx.beginPath(); for(const x of [0,4,8]){ ctx.moveTo(x,0); ctx.lineTo(x+2,-2.6); ctx.moveTo(x,0); ctx.lineTo(x+2,2.2); } ctx.stroke(); // barbs
  ctx.restore();
}
// Ball Lightning: a pulsing gold orb, white at its heart, with little arcs flickering round it
function drawBallLightning(pr,ink){
  const r=pr.r*(1+0.1*Math.sin(pr.age*0.9)), x=pr.x, y=pr.y, g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#ffffff'); g.addColorStop(0.4,'#fff3b8'); g.addColorStop(0.8,'#ffd84a'); g.addColorStop(1,'#f0a828');
  ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW,0,7); ctx.fill(); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
  ctx.lineCap='round'; ctx.lineJoin='round';
  for(let i=0;i<3;i++){ const a=pr.age*0.37+i*2.1+Math.sin(pr.age*1.3+i)*0.6; if((pr.age+i*3)%7>4) continue;
    const pts=[[x+Math.cos(a)*r,y+Math.sin(a)*r]]; for(let k=1;k<=3;k++){ const b=a+(k%2?0.35:-0.25), d=r+k*3.2; pts.push([x+Math.cos(b)*d,y+Math.sin(b)*d]); }
    for(const [w,c] of [[1.4+OW,ink],[1.4,'#ffe066']]){ ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); pts.forEach(([px,py],k)=>k?ctx.lineTo(px,py):ctx.moveTo(px,py)); ctx.stroke(); } }
}
// Chain Lightning on its way: a gold lightning-bolt glyph pointing along its flight, flickering
function drawThunderbolt(pr,ink){
  const h=Math.atan2(pr.vy,pr.vx);
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h); ctx.scale(1.3,1.3);
  const bolt=()=>{ ctx.beginPath(); ctx.moveTo(-11,-3.4); ctx.lineTo(1,-5); ctx.lineTo(-1.4,-1.2); ctx.lineTo(11,0); ctx.lineTo(-1,4.6); ctx.lineTo(1.6,1); ctx.lineTo(-11,2.4); ctx.closePath(); };
  bolt(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2/1.3; ctx.stroke(); ctx.fillStyle=pr.age%6<3?TONES.spark.hi:TONES.spark.mid; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle=TONES.spark.lo; ctx.fillRect(-12,1.2,24,5); ctx.restore();
  ctx.restore();
}
// a Porcupine's quill, point first along its flight: a cream shaft and its dark, barbed tip
function drawQuillShot(pr,ink){
  const h=Math.atan2(pr.vy,pr.vx), c=Math.cos(h), s=Math.sin(h), x0=pr.x-c*11, y0=pr.y-s*11;
  ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=2.2+OW*2; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(pr.x,pr.y); ctx.stroke();
  ctx.strokeStyle=TONES.quill.mid; ctx.lineWidth=2.2; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(pr.x-c*3.5,pr.y-s*3.5); ctx.stroke();
  ctx.strokeStyle=TONES.qtip.mid; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(pr.x-c*3.5,pr.y-s*3.5); ctx.lineTo(pr.x,pr.y); ctx.stroke();
  ctx.strokeStyle=TONES.quill.hi; ctx.lineWidth=0.7; ctx.beginPath(); ctx.moveTo(x0-s*0.5,y0+c*0.5); ctx.lineTo(pr.x-c*5-s*0.5,pr.y-s*5+c*0.5); ctx.stroke();
}
// the Burr Bomb: a curled-up ball of fur bristling with quills, tumbling
function drawBurr(pr,ink,lx,ly){
  const a0=pr.age*0.18;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.lineCap='round';
  const spines=(w,c,k0,k1)=>{ ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); for(let i=0;i<12;i++){ const a=a0+i*Math.PI/6, L=i%2?10.5:12.5; ctx.moveTo(Math.cos(a)*L*k0,Math.sin(a)*L*k0); ctx.lineTo(Math.cos(a)*L*k1,Math.sin(a)*L*k1); } ctx.stroke(); };
  spines(1.8+OW*2,ink,0.3,1); spines(1.8,TONES.quill.mid,0.3,0.78); spines(1.5,TONES.qtip.mid,0.78,1);
  ctx.restore();
  celBall(pr.x,pr.y,6.6,TONES.pfur,ink,lx,ly);
}
// a dung ball (and the Boulder, a huge one): packed earth with straw and grit in it, turning as it rolls
function drawDung(pr,ink,lx,ly){
  const r=pr.r, a=pr.rolling?pr.rollA:pr.age*0.15;
  celBall(pr.x,pr.y,r,TONES.dung,ink,lx,ly);
  ctx.save(); ctx.beginPath(); ctx.arc(pr.x,pr.y,r,0,7); ctx.clip(); ctx.lineCap='round';
  ctx.strokeStyle='#d8c27a'; ctx.lineWidth=Math.max(0.8,r*0.1); ctx.beginPath();
  for(let i=0;i<5;i++){ const b=a+i*1.26, d=r*(0.25+0.12*i), c=Math.cos(b), s=Math.sin(b); ctx.moveTo(pr.x+c*d-s*r*0.25,pr.y+s*d+c*r*0.25); ctx.lineTo(pr.x+c*d+s*r*0.25,pr.y+s*d-c*r*0.25); }
  ctx.stroke(); ctx.fillStyle=TONES.dung.lo;
  for(let i=0;i<6;i++){ const b=a*1.0+i*2.1+0.5, d=r*(0.2+0.11*i); ctx.beginPath(); ctx.arc(pr.x+Math.cos(b)*d,pr.y+Math.sin(b)*d,Math.max(0.6,r*0.09),0,7); ctx.fill(); }
  if(pr.look==='boulder'){ ctx.strokeStyle=TONES.dung.lo; ctx.lineWidth=r*0.06; ctx.beginPath(); ctx.arc(pr.x,pr.y,r*0.62,a,a+2.2); ctx.moveTo(pr.x+Math.cos(a+3.4)*r*0.45,pr.y+Math.sin(a+3.4)*r*0.45); ctx.arc(pr.x,pr.y,r*0.45,a+3.4,a+5); ctx.stroke(); }
  ctx.restore();
}
// the Crocodile's Mud Flick: a lumpy ball of river mud, flecked with grit
function drawMudBall(pr,ink,lx,ly){
  celBall(pr.x,pr.y,pr.r,TONES.mud,ink,lx,ly);
  ctx.fillStyle=TONES.mud.lo; for(let i=0;i<4;i++){ const a=pr.age*0.12+i*1.7, d=pr.r*0.5; ctx.beginPath(); ctx.arc(pr.x+Math.cos(a)*d,pr.y+Math.sin(a)*d,pr.r*0.16,0,7); ctx.fill(); }
}
// the Drill Mole's Drill Charge in flight: a steel drill bit, point first, its spiral turning, on a rust-red charge
function drawDrillBit(pr,ink,lx,ly){
  const h=Math.atan2(pr.vy,pr.vx), c=Math.cos(h), s=Math.sin(h), P=(a,b)=>[pr.x+c*a-s*b,pr.y+s*a+c*b];
  const cone=[P(1,-4.4),P(12,0),P(1,4.4)];
  ctx.beginPath(); cone.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath();
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=TONES.drill.mid; ctx.fill();
  ctx.strokeStyle=TONES.drill.lo; ctx.lineWidth=0.9; ctx.beginPath();
  for(let i=0;i<3;i++){ const t=((i/3+pr.age*0.08)%1)*9+2, a=P(t,-4.4*(12-t)/11), b=P(t+1.6,4.4*(12-t-1.6)/11); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); } ctx.stroke();
  celBall(pr.x-c*1.5,pr.y-s*1.5,4.6,TONES.rust,ink,lx,ly);
}
// a Rivet Burst before it bursts: a rust-red canister banded in iron
function drawRivetCan(pr,ink,lx,ly){
  celBall(pr.x,pr.y,pr.r,TONES.rust,ink,lx,ly);
  ctx.strokeStyle=ink; ctx.lineWidth=OW*0.7; ctx.beginPath(); ctx.moveTo(pr.x-pr.r,pr.y); ctx.lineTo(pr.x+pr.r,pr.y); ctx.stroke();
}
// a rivet: a short steel shank and its domed head, head first along its flight
function drawRivet(pr,ink){
  const h=Math.atan2(pr.vy,pr.vx), c=Math.cos(h), s=Math.sin(h);
  ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=2.4+OW*2; ctx.beginPath(); ctx.moveTo(pr.x-c*5,pr.y-s*5); ctx.lineTo(pr.x,pr.y); ctx.stroke();
  ctx.strokeStyle=TONES.steel.mid; ctx.lineWidth=2.4; ctx.stroke();
  celBall(pr.x,pr.y,2.6,TONES.steel,ink,c,s);
}
// the Dragon's Fireball (and Dragonfire's, big and small): a molten core in a flickering skin of flame
function drawFireball(pr,ink,lx,ly){
  const r=pr.r*1.2, h=Math.atan2(pr.vy,pr.vx), fl=reduceMotion?0:Math.sin(pr.age*0.9)*0.15;
  ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h);
  const tail=()=>{ ctx.beginPath(); ctx.moveTo(r,0); ctx.arc(0,0,r,0,Math.PI*0.5); ctx.quadraticCurveTo(-r*1.6,r*(0.8+fl),-r*(2.8+fl*2),0); ctx.quadraticCurveTo(-r*1.6,-r*(0.8-fl),0,-r); ctx.arc(0,0,r,-Math.PI*0.5,0); ctx.closePath(); };
  tail(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=TONES.lava.lo; ctx.fill();
  ctx.scale(0.75,0.7); tail(); ctx.fillStyle=TONES.lava.mid; ctx.fill(); ctx.restore();
  celBall(pr.x,pr.y,r*0.62,TONES.lava,ink,lx,ly);
}
// an Icicle Lance: a long spike of ice, point first, faceted, a bright edge along it (k: a shard, smaller)
function drawIcicle(pr,ink,k){
  const h=Math.atan2(pr.vy,pr.vx); ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(h); ctx.scale(k,k);
  const spike=()=>{ ctx.beginPath(); ctx.moveTo(9,0); ctx.lineTo(-2,-3.2); ctx.lineTo(-11,-1.6); ctx.lineTo(-12,0.4); ctx.lineTo(-3,3.2); ctx.closePath(); };
  spike(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2/k; ctx.stroke(); ctx.fillStyle=TONES.ice.mid; ctx.fill();
  ctx.save(); spike(); ctx.clip(); ctx.fillStyle=TONES.ice.lo; ctx.fillRect(-13,0.4,24,4); ctx.fillStyle=TONES.ice.hi; ctx.beginPath(); ctx.moveTo(9,0); ctx.lineTo(-2,-3.2); ctx.lineTo(-6,-1); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.restore();
}
// a Frost Mine in flight: a flat white disc tumbling, an icy cap and a blue light
function drawFrostMine(pr,ink,lx,ly){
  const a=pr.age*0.2; ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(a);
  ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(0,0,7+OW,3.4+OW,0,0,7); ctx.fill();
  ctx.fillStyle=TONES.ivory.mid; ctx.beginPath(); ctx.ellipse(0,0,7,3.4,0,0,7); ctx.fill();
  ctx.fillStyle=TONES.ice.mid; ctx.beginPath(); ctx.ellipse(0,-1,3.6,1.8,0,0,7); ctx.fill();
  ctx.fillStyle=pr.age%16<8?'#7fe0ff':'#2a5a7a'; ctx.beginPath(); ctx.arc(0,-1.4,1.1,0,7); ctx.fill();
  ctx.restore();
}
// Glacier Drop's block: a great cube of ice falling, facets lit and shaded, cracks in it
function drawGlacier(pr,ink){
  const r=pr.r, x=pr.x, y=pr.y, cube=()=>{ ctx.beginPath(); ctx.moveTo(x-r,y-r*0.7); ctx.lineTo(x-r*0.5,y-r*1.1); ctx.lineTo(x+r*0.9,y-r); ctx.lineTo(x+r,y+r*0.8); ctx.lineTo(x-r*0.8,y+r); ctx.closePath(); };
  cube(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.lineJoin='round'; ctx.stroke(); ctx.fillStyle='rgba(180,226,248,.95)'; ctx.fill();
  ctx.save(); cube(); ctx.clip(); ctx.fillStyle='rgba(110,170,215,.6)'; ctx.fillRect(x-r,y+r*0.1,r*2.2,r); ctx.fillStyle='rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(x-r,y-r*0.7); ctx.lineTo(x-r*0.5,y-r*1.1); ctx.lineTo(x+r*0.9,y-r); ctx.lineTo(x+r*0.2,y-r*0.55); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.8)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x-r*0.3,y-r*0.2); ctx.lineTo(x+r*0.2,y+r*0.3); ctx.lineTo(x+r*0.1,y+r*0.7); ctx.stroke(); ctx.restore();
}
// Sticky Ember: a glowing coal, flickering, sparks shedding
function drawEmber(pr,ink,lx,ly){
  const f=reduceMotion?1:0.85+0.15*Math.sin(pr.age*1.1);
  celBall(pr.x,pr.y,pr.r*f,TONES.ember,ink,lx,ly);
  ctx.fillStyle='rgba(60,20,10,.6)'; for(let i=0;i<3;i++){ const a=i*2.1+pr.age*0.1; ctx.beginPath(); ctx.arc(pr.x+Math.cos(a)*pr.r*0.45,pr.y+Math.sin(a)*pr.r*0.45,pr.r*0.18,0,7); ctx.fill(); }
}
// a Sandblaster's stream head: a tight knot of grit, streaks of sand along it
function drawGrit(pr,ink,lx,ly){
  celBall(pr.x,pr.y,3.4,{hi:'#fff4dc',mid:'#e2c690',lo:'#a8865a'},ink,lx,ly);
  const h=Math.atan2(pr.vy,pr.vx), c=Math.cos(h), s=Math.sin(h); ctx.fillStyle='#d8bb88';
  for(let i=0;i<6;i++){ const d=4+i*3, o=Math.sin(pr.age*1.7+i*2.3)*2.4; ctx.beginPath(); ctx.arc(pr.x-c*d-s*o,pr.y-s*d+c*o,1.1,0,7); ctx.fill(); }
}
// a Rock Lob: a heavy lump of stone, tumbling, chipped facets lit and shaded
function drawRock(pr,ink,lx,ly){
  const r=pr.r, a=pr.age*0.12; ctx.save(); ctx.translate(pr.x,pr.y); ctx.rotate(a);
  const lump=()=>{ ctx.beginPath(); for(let i=0;i<7;i++){ const b=i/7*Math.PI*2, k=r*(0.82+0.22*sHash(i,3)); i?ctx.lineTo(Math.cos(b)*k,Math.sin(b)*k):ctx.moveTo(Math.cos(b)*k,Math.sin(b)*k); } ctx.closePath(); };
  lump(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.lineJoin='round'; ctx.stroke(); ctx.fillStyle=TONES.stone.mid; ctx.fill();
  ctx.save(); lump(); ctx.clip(); ctx.rotate(-a); ctx.fillStyle=TONES.stone.lo; ctx.fillRect(-r,r*0.15,r*2,r); ctx.fillStyle=TONES.stone.hi; ctx.fillRect(-r,-r,r*2,r*0.5); ctx.restore();
  ctx.restore();
}
// a Berm Shot: a lumpy clod of earth, crumbs falling off it
function drawClod(pr,ink,lx,ly){
  const c=SCENE.biome.chunks; celBall(pr.x,pr.y,pr.r,{hi:mixHex(c[0],'#ffffff',0.3),mid:c[0],lo:c[1]},ink,lx,ly);
  ctx.fillStyle=c[2]; for(let i=0;i<4;i++){ const a=pr.age*0.15+i*1.6, d=pr.r*0.55; ctx.beginPath(); ctx.arc(pr.x+Math.cos(a)*d,pr.y+Math.sin(a)*d,pr.r*0.18,0,7); ctx.fill(); }
}
function drawShells(glows,ink){
  // projectile ground shadows (not for a shell still in the gun, or one already on or in the ground)
  for(const pr of projectiles){
    if(pr.wait>0||pr.rolling||pr.burrow>0||pr.stuck>0||pr.tow||pr.toss||pr.tun||pr.chain||pr.arm.tongue||pr.lunge||pr.breath||pr.dig||pr.cave||pr.dive||pr.tw) continue;
    if(pr.x<0||pr.x>=WORLD_W) continue; const gy=surfAt(pr.x,pr.y), h=gy-pr.y; if(h<=0||h>260) continue;
    const a=0.35*(1-h/260)*(pr.cloud?1.4:1), off=-Math.sign(SUN.x-pr.x)*h*0.12, w=pr.cloud?30:pr.r*1.6+h*0.02;
    ctx.fillStyle=`rgba(20,10,5,${Math.min(0.5,a)})`; ctx.beginPath(); ctx.ellipse(pr.x+off,gy,w,pr.cloud?4:pr.r*0.55,0,0,7); ctx.fill();
  }
  // projectiles by look
  ctx.lineJoin='round'; ctx.lineCap='round';
  for(const pr of projectiles){
    if(pr.wait>0||pr.burrow>0||pr.tun||pr.toss) continue; // still in the gun, underground, or a thrown vehicle (drawn as itself)
    shellGlow(pr,glows);
    const L=pr.look;
    // light from above, on the sun's side (the moon's at night)
    const lx=(Math.sign(SUN.x-pr.x)||1)*0.6, ly=-0.8;
    const rocketish=L==='rocket'||L==='pod'||L==='flare'||L==='missile';
    if(rocketish&&pr.burn<=0) ctx.globalAlpha=0.6; // coasting: the smoke thins out
    if(TRAIL_OF[L]) trailRibbon(pr.trail,TRAILS[TRAIL_OF[L]],pr.r);
    ctx.globalAlpha=1;
    if(NO_SHELL[L]) continue;
    if(pr.cloud){ drawStormCloud(pr,ink); continue; }
    if(pr.stuck>0){ drawPlantedFlare(pr,ink); continue; }
    if(rocketish){
      const h=Math.atan2(pr.vy,pr.vx);
      if(L==='missile') drawRocket(pr.x,pr.y,h,1.25,true,TONES.gun,TONES.red,ink,lx,ly);
      else if(L==='flare') drawRocket(pr.x,pr.y,h,1,pr.burn>0,SHELL_T.body,pr.arm.glacier?TONES.ice:TONES.lamp,ink,lx,ly); // (Glacier Drop's flare: an icy nose)
      else drawRocket(pr.x,pr.y,h,L==='pod'?0.7:1,pr.burn>0,SHELL_T.body,TONES.red,ink,lx,ly);
    } else if(L==='mine'){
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
    } else if(L==='fuse') drawFuseBall(pr,ink,lx,ly);
    else if(L==='drill'){ // the bunker buster: a steel drill cone ahead of the fused ball
      const h=Math.atan2(pr.vy,pr.vx), c=Math.cos(h), s=Math.sin(h), P=(a,b)=>[pr.x+c*a-s*b,pr.y+s*a+c*b];
      const cone=[P(4,-4.6),P(13,0),P(4,4.6)];
      ctx.beginPath(); cone.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath();
      ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=TONES.steel.mid; ctx.fill();
      ctx.strokeStyle=TONES.steel.lo; ctx.lineWidth=0.9; ctx.beginPath(); for(const t of [6.5,9]){ const a=P(t,-4.6*(13-t)/9), b=P(t+1.5,4.6*(13-t-1.5)/9); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); } ctx.stroke();
      drawFuseBall(pr,ink,lx,ly);
    } else if(L==='roller'){ // iron ball with two white bands, turning as it rolls
      celBall(pr.x,pr.y,pr.r,SHELL_T.iron,ink,lx,ly);
      const a=pr.rollA||pr.age*0.2; ctx.save(); ctx.beginPath(); ctx.arc(pr.x,pr.y,pr.r,0,7); ctx.clip();
      ctx.strokeStyle='rgba(255,255,255,.75)'; ctx.lineWidth=1.3; ctx.beginPath();
      for(const d of [0,Math.PI]){ const c=Math.cos(a+d), s=Math.sin(a+d); ctx.moveTo(pr.x-s*pr.r+c*2.2,pr.y+c*pr.r+s*2.2); ctx.lineTo(pr.x+s*pr.r+c*2.2,pr.y-c*pr.r+s*2.2); } ctx.stroke();
      ctx.restore();
    } else if(L==='anchor') drawAnchor(pr,ink,lx,ly);
    else if(L==='tongue') drawTongue(pr,ink);
    else if(L==='froglet') drawFroglet(pr,ink,lx,ly);
    else if(L==='spawn'){ // frogspawn: a pale jelly clutch, dark eggs showing through
      celBall(pr.x,pr.y,6,{hi:'#ffffff',mid:'#dff2d0',lo:'#a9cf9a'},ink,lx,ly);
      ctx.fillStyle='#2b3a2a'; for(const [a,d] of [[0.4,2.6],[2.4,2.8],[4.3,2.4],[1.4,0.6]]){ ctx.beginPath(); ctx.arc(pr.x+Math.cos(a+pr.age*0.05)*d,pr.y+Math.sin(a+pr.age*0.05)*d,1.1,0,7); ctx.fill(); } }
    else if(L==='acorn'||L==='seed') drawNut(pr,ink,lx,ly,L==='seed');
    else if(L==='stinkbomb') drawStinkBomb(pr,ink,lx,ly);
    else if(L==='musk') celBall(pr.x,pr.y,pr.r,STINK_GLASS,ink,lx,ly);
    else if(L==='bubble'||L==='boil') drawBubble(pr,ink,lx,ly);
    else if(L==='jet') drawJet(pr,ink,lx,ly);
    else if(L==='feather') drawFeather(pr,ink);
    else if(L==='ball') drawBallLightning(pr,ink);
    else if(L==='thunder') drawThunderbolt(pr,ink);
    else if(L==='quill') drawQuillShot(pr,ink);
    else if(L==='burr') drawBurr(pr,ink,lx,ly);
    else if(L==='dung'||L==='boulder') drawDung(pr,ink,lx,ly);
    else if(L==='wbubble') drawBubble(pr,ink,lx,ly); // the Crocodile's: a water bubble, like the shrimp's
    else if(L==='mudball') drawMudBall(pr,ink,lx,ly);
    else if(L==='bit'){ if(!pr.dig&&!pr.cave) drawDrillBit(pr,ink,lx,ly); } // the Drill Mole's: underground, it's the cracks over it that show
    else if(L==='rivetcan') drawRivetCan(pr,ink,lx,ly);
    else if(L==='rivet') drawRivet(pr,ink);
    else if(L==='fireball'||L==='spit'||L==='emberball'||L==='emberpiece') drawFireball(pr,ink,lx,ly); // (the Fire Salamander's spit and embers too)
    else if(L==='ember') drawEmber(pr,ink,lx,ly);
    else if(L==='icicle'||L==='shard') drawIcicle(pr,ink,L==='shard'?0.45:1);
    else if(L==='frostmine') drawFrostMine(pr,ink,lx,ly);
    else if(L==='glacier') drawGlacier(pr,ink);
    else if(L==='bullet') drawSlug(pr,ink,lx,ly,1.4);
    else if(L==='kite') drawKite(pr,ink,lx,ly);
    else if(L==='grit') drawGrit(pr,ink,lx,ly);
    else if(L==='twister') drawTwister(pr,performance.now()/1000);
    else if(L==='rock') drawRock(pr,ink,lx,ly);
    else if(L==='clod') drawClod(pr,ink,lx,ly);
    else if(L==='storm'){ // a storm seed on its way up: a charged dark ball crackling blue
      celBall(pr.x,pr.y,pr.r,TONES.gun,ink,lx,ly);
      if(pr.age%6<3){ ctx.strokeStyle='rgba(200,225,255,.9)'; ctx.lineWidth=1; ctx.beginPath(); const a=pr.age*1.7; ctx.moveTo(pr.x+Math.cos(a)*3,pr.y+Math.sin(a)*3); ctx.lineTo(pr.x+Math.cos(a+0.4)*9,pr.y+Math.sin(a+0.4)*9); ctx.stroke(); }
    } else if(L==='slug'||L==='sabot') drawSlug(pr,ink,lx,ly,L==='sabot'?1.6:1);
    else {
      // hot shells keep a soft halo behind the cel body so they read against any sky
      const cool=L==='bomblet';
      stampGlow(ctx,cool?glowSprite('haloCool',32,[[0,'rgba(200,240,255,.6)'],[0.45,'rgba(120,200,255,.22)'],[1,'rgba(255,150,80,0)']])
        :glowSprite('haloHot',32,[[0,'rgba(255,220,140,.5)'],[0.45,'rgba(255,160,80,.2)'],[1,'rgba(255,150,80,0)']]),pr.x,pr.y,pr.r*3); // (fx.js)
      if(cool) celBall(pr.x,pr.y,pr.r,SHELL_T.hot,ink,lx,ly);
      else if(L==='pellet') celBall(pr.x,pr.y,pr.r,SHELL_T.pellet,ink,lx,ly);
      else { // cluster canister in team colours, seamed where it splits
        const tm=TEAM[pr.owner.team]||TEAM[0]; celBall(pr.x,pr.y,pr.r,tm,ink,lx,ly);
        ctx.strokeStyle=ink; ctx.lineWidth=OW*0.55; ctx.beginPath(); ctx.moveTo(pr.x-pr.r,pr.y); ctx.lineTo(pr.x+pr.r,pr.y); ctx.stroke();
      }
    }
  }
}
