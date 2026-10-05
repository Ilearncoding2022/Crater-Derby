// Minimap across the top of the stage (the whole battlefield: ground, weather, stink clouds, lava, crates, vehicles, shells and the view) and the edge arrow toward an enemy out of view
'use strict';

let miniCv=null, miniKey='', miniPaintedAt=0;
const MINI_HOLD=200; // ms between repaints for a change to the ground alone: a barrage changes it every few frames, each a repaint
// the panel in css px on the canvas: a strip in the top middle, wide enough to read on a phone, never wider than 320
function miniRect(){
  const W=canvas.width/dpr, w=Math.round(clamp(W*0.42,150,320)), h=Math.round(clamp(w*worldH/WORLD_W*1.4,30,50));
  return {x:Math.round((W-w)/2),y:8,w,h,ix:Math.round((W-w)/2)+4,iy:12,iw:w-8,ih:h-8}; // i*: the map inside its border
}
// world x under css point (x,y) on the canvas, or null off the panel (y null: only x counts, for dragging along it)
function miniAt(x,y){
  if(!ground) return null; const R=miniRect();
  if(y!==null&&(x<R.x||x>R.x+R.w||y<R.y||y>R.y+R.h)) return null;
  return clamp((x-R.ix)/R.iw,0,1)*WORLD_W;
}
// the panel with the ground's silhouette on it, painted into its own canvas and only again when the terrain (at most every
// MINI_HOLD ms), the size or the scene changes
function miniBase(R,ink){
  const base=[R.w,R.h,dpr,worldH.toFixed(1),ink,dayVer,SCENE.biome.label].join()+',', key=base+terrainVer, P=3, now=performance.now();
  if(miniKey!==key&&(!miniKey.startsWith(base)||now-miniPaintedAt>=MINI_HOLD)){ miniKey=key; miniPaintedAt=now; miniCv=miniCv||document.createElement('canvas');
    const cw=Math.ceil((R.w+2*P)*dpr), ch=Math.ceil((R.h+2*P)*dpr), c=miniCv.getContext('2d'), B=SCENE.biome;
    if(miniCv.width!==cw||miniCv.height!==ch){ miniCv.width=cw; miniCv.height=ch; } else { c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cw,ch); } // (the same size again would be new pixels)
    c.save(); c.setTransform(dpr,0,0,dpr,(P-R.x)*dpr,(P-R.y)*dpr); c.lineJoin='round';
    // panel: the HUD's night-sky tone, see-through, dark ink rim and a faint inner highlight
    c.beginPath(); c.roundRect(R.x,R.y,R.w,R.h,8);
    c.globalAlpha=0.62; c.fillStyle=SCENE.time.hud[1]; c.fill(); c.globalAlpha=1;
    c.strokeStyle=ink; c.lineWidth=2.5; c.stroke();
    c.beginPath(); c.roundRect(R.x+1.5,R.y+1.5,R.w-3,R.h-3,6.5); c.strokeStyle='rgba(255,255,255,.22)'; c.lineWidth=1; c.stroke();
    // ground in the biome's top-layer colour over its soil, sampled twice per css px
    c.beginPath(); c.roundRect(R.ix,R.iy,R.iw,R.ih,4); c.clip(); c.translate(R.ix,R.iy);
    const g=c.createLinearGradient(0,R.ih*0.3,0,R.ih), n=R.iw*2; g.addColorStop(0,fgColor(B.cap.mid)); g.addColorStop(0.35,fgColor(B.soil.base)); g.addColorStop(1,fgColor(B.soil.deep));
    c.beginPath(); const sy=v=>Math.min(v,worldH)/worldH*R.ih, w=R.iw/n+0.4;
    for(let i=0;i<n;i++){ const cl=cols[Math.round((i+0.5)/n*(WORLD_W-1))]; for(let k=0;k<cl.length;k+=RS) c.rect(i/n*R.iw,sy(cl[k]),w,Math.max(0.6,sy(cl[k+1])-sy(cl[k]))); }
    c.globalAlpha=0.9; c.fillStyle=g; c.fill();
    if(hazardOn()){ const Z=hazardKind(); c.fillStyle=fgColor(Z.mid); c.fillRect(0,sy(hazardY()),R.iw,R.ih); }
    c.restore(); }
  return {cv:miniCv,P};
}
function drawMinimap(){
  if(!ground||phase==='over'||demoOn) return; // (none on a menu shot film: demo.js)
  const R=miniRect(), ink=inkColor(), mx=x=>R.ix+clamp(x/WORLD_W,0,1)*R.iw, my=y=>R.iy+clamp(y/worldH,0,1)*R.ih, M=miniBase(R,ink);
  ctx.save(); ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.drawImage(M.cv,R.x-M.P,R.y-M.P,M.cv.width/dpr,M.cv.height/dpr);
  // the view: what's on screen now
  const [v0,v1]=viewSpan(), a=mx(v0), b=mx(v1);
  ctx.beginPath(); ctx.roundRect(a,R.iy-1,Math.max(4,b-a),R.ih+2,3);
  ctx.fillStyle='rgba(255,255,255,.14)'; ctx.fill(); ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
  drawKothMini(mx,R); // King of the Hill's zone (koth.js)
  // weather events: a bar down the map where each stands
  for(const c of storms){ ctx.globalAlpha=c.a*0.75; ctx.fillStyle=c.kind==='bolt'?'#b9ccff':fgColor(SCENE.biome.chunks[0]);
    const w=Math.max(2,c.w/WORLD_W*R.iw); ctx.fillRect(mx(c.dx)-w/2,R.iy,w,R.ih); }
  // stink clouds: a green blob on the ground where each hangs
  for(const c of stinks){ ctx.globalAlpha=c.a*0.85; ctx.fillStyle=STINK_C.mid; const w=Math.max(3,c.w/WORLD_W*R.iw), h=Math.max(3,c.h/worldH*R.ih);
    ctx.beginPath(); ctx.ellipse(mx(c.dx),my(c.dy)-h/2,w/2,h/2,0,0,7); ctx.fill(); }
  // lava: a glowing orange strip on the ground where each pool lies (dragon.js)
  for(const c of lavas){ ctx.globalAlpha=c.a; ctx.fillStyle=TONES.lava.mid; const w=Math.max(3,c.w/WORLD_W*R.iw); ctx.fillRect(mx(c.x)-w/2,my(c.y)-2,w,3); }
  ctx.globalAlpha=1;
  drawCratesMini(mx,my,ink); // supply crates (crates.js)
  // vehicles in team colours (the one to move a size up), then live shells
  const dot=(x,y,r,c)=>{ ctx.beginPath(); ctx.arc(x,y,r+1.3,0,7); ctx.fillStyle=ink; ctx.fill(); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fillStyle=c; ctx.fill(); };
  for(const q of players) dot(mx(q.x),my(q.y-VEH_BOX[q.type].cy),q===players[cur]&&phase!=='flight'?3.8:3,q.hp>0?COLORS[q.team]:TONES.dead.mid);
  for(const pr of projectiles) if(!pr.skyBolt&&!pr.chain) dot(mx(pr.x),my(pr.y),1.7,'#fff');
  ctx.restore();
}
// aiming with the enemy off screen (the one it's shooting at: targetOf in core.js): a team-coloured arrow on that edge, level with it, pointing its way
function drawEnemyArrow(){
  if(phase!=='aim'||!players.length||demoOn) return;
  const o=targetOf(players[cur]), [v0,v1]=viewSpan(); if(!o||(o.x>v0+12&&o.x<v1-12)) return;
  const W=canvas.width/dpr, H=canvas.height/dpr, s=o.x<v0?-1:1, R=miniRect(), z=cam.z*(1+cam.bump);
  const y=clamp(scale*(viewH/2+(o.y-VEH_BOX[o.type].cy-cam.y)*z),R.y+R.h+26,H-26), x=s<0?16:W-16, k=reduceMotion?1:1+0.08*Math.sin(performance.now()/160);
  ctx.save(); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.translate(x,y); ctx.scale(s*k,k);
  ctx.beginPath(); ctx.moveTo(9,0); ctx.lineTo(-6,-10); ctx.quadraticCurveTo(-9,-11,-8,-7); ctx.lineTo(-3,0); ctx.lineTo(-8,7); ctx.quadraticCurveTo(-9,11,-6,10); ctx.closePath();
  ctx.lineJoin='round'; ctx.strokeStyle=inkColor(); ctx.lineWidth=3.5; ctx.stroke(); ctx.fillStyle=COLORS[o.team]; ctx.fill();
  ctx.restore();
}
