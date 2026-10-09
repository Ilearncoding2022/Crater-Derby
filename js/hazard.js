// The hazard under floating ground and in the channels between islands: the biome's sea, quicksand, icy water or lava along the bottom of the world, its animated
// surface, and the splash when something falls in. Whatever reaches it is lost
'use strict';

const HAZ_D=36; // how far above the world's bottom the hazard's surface lies
let hazD=HAZ_D; // the same this match: a stage stretched mid-match stretches it with the ground (remapHeight), so no shore drops under it
// each biome's hazard: surface colours top to bottom, the crest's foam, and how it moves (wave height, speed, a glow for lava)
const HAZARDS={
  grass:{name:'the sea', top:'#6cc3dd', mid:'#2f80b3', deep:'#1b4a80', foam:'#effaff', drop:'#bfe8f7', wave:2.4, speed:1.3},
  desert:{name:'the quicksand', top:'#e3b774', mid:'#bb8a4d', deep:'#8a5d33', foam:'#f7e0ae', drop:'#d9a863', wave:1.1, speed:0.35, sand:true},
  snow:{name:'the icy water', top:'#9ad6ef', mid:'#3d84bd', deep:'#223d78', foam:'#ffffff', drop:'#dff3fb', wave:1.8, speed:0.9, ice:true},
  slate:{name:'the lava', top:'#ffd45e', mid:'#ff6d2b', deep:'#b0241c', foam:'#fff3b0', drop:'#ffb347', wave:1.6, speed:0.5, glow:true}
};
function hazardOn(){ return terra.hazard; }
function hazardY(){ return worldH-hazD; }
function hazardKind(){ return HAZARDS[Object.keys(BIOMES).find(k=>BIOMES[k]===SCENE.biome)]||HAZARDS.grass; }
// the surface's height at x, time t (seconds)
function hazardAt(x,t){ const Z=hazardKind(), s=t*Z.speed; return hazardY()+Math.sin(x*0.021+s*1.6)*Z.wave+Math.sin(x*0.047-s*1.1)*Z.wave*0.55; }

// drawn over the vehicles (so one that falls in sinks out of sight) and under the tags and shells
function drawHazard(t,glows,ink){
  if(!hazardOn()) return;
  const Z=hazardKind(), [v0,v1]=viewSpan(), y0=hazardY(), bot=worldH+120, a=Math.floor(v0/6)*6-12, b=v1+12, tt=reduceMotion?0:t;
  const fgColor=Z.glow?(h=>h):window.fgColor; // lava gives off its own light, so the time of day never dims it
  const surf=new Path2D(); for(let x=a;x<=b;x+=6){ const y=hazardAt(x,tt); if(x===a) surf.moveTo(x,y); else surf.lineTo(x,y); }
  const body=new Path2D(surf); body.lineTo(b,bot); body.lineTo(a,bot); body.closePath();
  const g=ctx.createLinearGradient(0,y0-4,0,worldH); g.addColorStop(0,fgColor(Z.top)); g.addColorStop(0.3,fgColor(Z.mid)); g.addColorStop(1,fgColor(Z.deep));
  ctx.fillStyle=g; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  // slow bands and streaks under the surface, placed by x so they only drift
  ctx.lineCap='round'; ctx.strokeStyle=fgColor(Z.foam); ctx.lineWidth=2;
  for(let x=Math.floor(a/90)*90;x<=b;x+=90){ const k=((x/90)%5+5)%5, d=9+k*4, dx=Math.sin(tt*Z.speed*0.8+k)*14, w=18+k*5;
    ctx.globalAlpha=Z.sand?0.35:0.28; ctx.beginPath(); ctx.moveTo(x+dx-w,y0+d); ctx.lineTo(x+dx+w,y0+d); ctx.stroke(); }
  if(Z.sand){ ctx.globalAlpha=0.3; ctx.strokeStyle=fgColor(Z.deep); ctx.lineWidth=1.6; // quicksand swirls
    for(let x=Math.floor(a/140)*140+40;x<=b;x+=140){ const r=7+((x/140)%3)*3, ph=tt*0.7+x; ctx.beginPath(); ctx.ellipse(x,y0+16,r*1.8,r*0.45,0,ph%6.28,ph%6.28+4.2); ctx.stroke(); } }
  if(Z.glow){ ctx.globalAlpha=0.75; ctx.fillStyle=fgColor(Z.foam); // lava: bright crust cracks drifting under the skin
    for(let x=Math.floor(a/70)*70;x<=b;x+=70){ const k=((x/70)%4+4)%4, dx=Math.sin(tt*0.4+k*1.7)*10; ctx.beginPath(); ctx.ellipse(x+dx,y0+7+k*3,9+k*2,1.6,0,0,7); ctx.fill(); } }
  ctx.restore(); ctx.globalAlpha=1;
  // the crest: a band of foam (or bright crust), then the ink line
  ctx.save(); ctx.translate(0,1.5); ctx.strokeStyle=fgColor(Z.foam); ctx.lineWidth=3; ctx.globalAlpha=0.85; ctx.stroke(surf); ctx.restore(); ctx.globalAlpha=1;
  ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.lineJoin='round'; ctx.stroke(surf);
  // icy water: floes bobbing on the surface; lava: bubbles swelling and popping, and a glow over it
  if(Z.ice) for(let x=Math.floor(a/160)*160+55;x<=b;x+=160){ const w=12+((x/160)%3)*5, y=hazardAt(x,tt)-1.5;
    ctx.beginPath(); ctx.roundRect(x-w,y-2.5,w*2,5,2.5); ctx.fillStyle=fgColor('#ffffff'); ctx.lineWidth=OW*1.4; ctx.strokeStyle=ink; ctx.stroke(); ctx.fill();
    ctx.fillStyle=fgColor('#cfe6f5'); ctx.fillRect(x-w+2,y+0.5,w*2-4,1.4); }
  if(Z.glow){ for(let x=Math.floor(a/110)*110+30;x<=b;x+=110){ const ph=((tt*0.6+x*0.013)%1+1)%1, r=1.5+ph*4.5, y=hazardAt(x,tt)-r*0.6;
      if(ph>0.9) continue; ctx.globalAlpha=1-ph*0.6; ctx.beginPath(); ctx.arc(x,y,r,Math.PI,0); ctx.fillStyle=fgColor(Z.top); ctx.lineWidth=OW; ctx.strokeStyle=ink; ctx.stroke(); ctx.fill(); }
    ctx.globalAlpha=1;
    if(glows) for(let x=Math.floor(a/260)*260;x<=b;x+=260) glows.push({x,y:y0,r:170,c:'255,120,50',a:0.35}); }
}
// something hit the hazard at x: a splash (or a gout of sand, or lava spatter) sized k (1 = a shell)
function hazardSplash(x,k=1){
  if(!hazardOn()) return;
  const Z=hazardKind(), y=hazardY();
  for(let i=0;i<Math.round(6+8*k);i++){ const a=-Math.PI/2+(Math.random()*2-1)*0.5, sp=(2+Math.random()*4)*Math.sqrt(k);
    particles.push({x:x+(Math.random()*2-1)*4*k,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.5+Math.random()*0.4,s:1.4+Math.random()*1.6*Math.sqrt(k),kind:'drop',c:fgColor(Math.random()<0.5?Z.drop:Z.foam)}); }
  effects.push({kind:'ring',x,y,r:14+18*k,life:0.5,max:0.5});
  if(Z.glow) effects.push({kind:'smoke',fire:true,x,y:y-4,r:5+4*k,vx:0,vy:-0.6,life:0.9,max:1.1});
}
