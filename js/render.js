// Draws a frame: backdrop, terrain and its blast light, tufts and props, embers, splats, lava, weather events, crates, vehicles (and shields) and their blast light, stink clouds, the hazard, aim, blowing sand, shells, effects, floating text, a lightning strike's flash, the post pass, the kill cam's bars, then the minimap
'use strict';

function render(){
  if(!ground) return;
  const W=canvas.width, H=canvas.height;
  ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,W,H);
  flushPile(); if(terrainDirty) paintTerrain();
  rollShake();
  const t=performance.now()/1000; const glows=[];
  drawBackdrop(t,glows); // sets its own depth transforms
  camTransform(ctx,1);
  const [v0,v1]=viewSpan(); // what's in view: ground details outside it are skipped
  // terrain (cached tiles)
  drawTerrain(ctx,v0,v1);
  const lights=groundLight(); // blast light on the ground (fx.js); null while none is live
  // grass tufts swaying with the wind
  const ink=inkColor(); ctx.lineCap='round';
  for(const tf of tufts){ if(tf.x<v0-20||tf.x>v1+20) continue;
    const gy=gAt(tf.x); if(!(gy<Infinity)) continue; const sway=Math.sin(t*2.2+tf.ph)*(0.6+Math.abs(wind)*0.25)+wind*0.45+tf.lean*3;
    const blades=()=>{ ctx.beginPath(); for(let b=-1;b<=1;b++){ ctx.moveTo(tf.x+b*1.6,gy+1); ctx.quadraticCurveTo(tf.x+b*1.6+sway*0.5, gy-tf.h*0.6, tf.x+b*2.4+sway, gy-tf.h); } ctx.stroke(); };
    ctx.strokeStyle=ink; ctx.lineWidth=1.6+OW; blades();
    ctx.strokeStyle=tf.c; ctx.lineWidth=1.6; blades();
  }
  drawProps(t,ink); // ground props (props.js)
  drawDiamonds(t,ink,v0,v1); // diamonds, buried ones too (diamonds.js)
  drawKoth(t,ink,v0,v1); // King of the Hill's zone and the summit's flag (koth.js)
  // dust motes: one strip MOTE_W wide, repeated along the world. Falling ones (snow) repeat upward too, into the sky a drag looks at
  ctx.fillStyle=`rgb(${SCENE.biome.mote.c})`;
  const mTop=SCENE.biome.mote.fall?cam.y-viewH/(2*cam.z)-20:-Infinity, mH=worldH+5; // mH: the height a falling mote wraps over (effects.js)
  for(const m of motes) for(let x=m.x+Math.ceil((v0-5-m.x)/MOTE_W)*MOTE_W;x<=v1+5;x+=MOTE_W) for(let y=m.y;y>=mTop-5;y-=mH){ ctx.globalAlpha=m.a; ctx.beginPath(); ctx.arc(x,y,m.s,0,7); ctx.fill(); if(!SCENE.biome.mote.fall) break; }
  ctx.globalAlpha=1;
  drawEmbers(glows,ink,t); // cooling crater floors
  drawSplats(ink); // dung splats lying on the ground (hits.js)
  drawLava(t,glows,ink); // lava pools and burning ground (dragon.js, salamander.js)
  drawIceWalls(t,ink); drawMines(t,glows,ink); // walls of ice and Frost Mines (snowmobile.js)
  drawStorms(t,glows,ink); // lightning columns and cyclones (storms.js)
  drawCrates(t,glows,ink); // supply crates, landed or on their way down (crates.js)
  // vehicles, then the blast light on their facing sides
  for(const q of players){ drawVehicle(q,t);
    if(!q.dead&&!q.air&&(q.frozen||q.frozeNow&&q===players[cur])) drawFrost(q,t,ink); if(!q.dead&&q.ember>0) drawStuckEmbers(q,t,glows); if(!q.dead&&q.reek>0) drawReek(q,t,ink); if(!q.dead&&q.quills>0) drawStuckQuills(q,ink); if(!q.dead&&(q.mud||q.mudNow)) drawMud(q,t,ink); drawShield(q,t,ink); }
  if(lights) vehicleLight(lights,t);
  drawStinks(t,ink); // stink clouds hanging over the ground, see-through (stink.js)
  drawHazard(t,glows,ink); // the sea, quicksand, icy water or lava under floating ground (hazard.js)
  for(const q of players) drawTag(q,t); // health tags float over everything on the ground
  // aim: the dial's arc, the dotted aim line over it, then the dial's knob and angle on top
  const p=players[cur];
  if(phase==='aim' && p.hp>0&&armOf(p).lunge) drawRollReach(p,ink); // a Death Roll: how far along the ground it will roll, instead of the dial
  else if(phase==='aim' && p.hp>0&&armOf(p).musk) drawMuskReach(p,ink); // Musk Spray: how far round the Skunk it will spread (stink.js)
  else if(phase==='aim' && p.hp>0&&aimless(armOf(p))) drawTurtleReach(p,ink); // the Turtle's: how far its shell will skid or it will jump, or no aim at all (turtle.js)
  else if(phase==='aim' && p.hp>0){
    const D=aimDial(p); drawDialArc(p,D,ink);
    if(armOf(p).dive) drawDiveReach(p,ink); else { // (Deep Dig: its dive's path, dozer.js)
    const m=muzzle(p); const a=worldAim(p)*Math.PI/180; const len=84+(charging?power:0)*1.8;
    for(let i=1;i<=12;i++){ const d=i/12*len; const r=3-i*0.15;
      const x=m.x+p.facing*Math.cos(a)*d, y=m.y-Math.sin(a)*d;
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); } }
    drawDialKnob(p,D,ink);
  }
  drawWeatherFront(t); // blowing sand (weather.js)
  drawShells(glows,ink);
  drawMuskBursts(ink); // Musk Spray spreading (stink.js)
  drawRockShots(glows,ink); // shots going through King of the Hill's ground (koth.js)
  drawEffects(glows,ink);
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
  for(const tx of texts){
    if(!tx.max) tx.max=tx.life; const f=1-tx.life/tx.max, pop=f<0.1?0.6+f/0.1*0.7:f<0.2?1.3-(f-0.1)*3:1;
    ctx.save(); ctx.translate(tx.x,tx.y); ctx.scale(pop,pop); ctx.globalAlpha=clamp(tx.life*2,0,1);
    ctx.font='700 18px Fredoka, sans-serif'; ctx.strokeStyle=ink; ctx.lineWidth=5; ctx.strokeText(tx.t,0,1.5); ctx.strokeText(tx.t,0,0);
    const tg=ctx.createLinearGradient(0,-8,0,8); tg.addColorStop(0,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,tx.c); tg.addColorStop(1,tx.c);
    ctx.fillStyle=tg; ctx.fillText(tx.t,0,0); ctx.restore(); }
  ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
  drawStormFlash(W,H); // a big lightning strike's flash (storms.js)
  if(FX.post) postFX(glows,W,H);
  drawKillBars(); // the kill cam's letterbox (viewport.js)
  drawMinimap(); drawEnemyArrow(); // screen space, after the post pass so neither is bloomed or graded (minimap.js)
}

// A Death Roll's reach: the dial greyed out (the aim plays no part), and dots along the ground ahead out to where the charge would
// carry it, stopping where the roll would (lungeStep): at a drop, a wall or the world's end (a Shell Roll: where it turns for home)
function drawRollReach(p,ink){
  const D=aimDial(p); ctx.save(); ctx.globalAlpha=0.35; const tc=COLORS[p.team]; COLORS[p.team]='#8a8f9c';
  try{ drawDialArc(p,D,ink); } finally{ COLORS[p.team]=tc; } ctx.restore();
  const A=armOf(p), cy=A.curl?CURL_CY:LUNGE_CY, reach=LUNGE_MIN+(A.lunge-LUNGE_MIN)*(charging?power:0)/100, pts=[];
  const pr={x:p.x,y:p.y-cy,owner:p,lunge:{left:reach,dir:p.facing,curl:!!A.curl,path:[],back:false}};
  for(let n=0;n<200&&lungeStep(pr)==='fly'&&!pr.lunge.back;n++) if(n%3===0) pts.push([pr.x,pr.y+cy-2]);
  pts.forEach(([x,y],i)=>{ const r=2.6-i/Math.max(1,pts.length)*1;
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); });
}
// The aim dial: an arc in the team colour ringing the gun, in front of it, over the angles the vehicle can aim at, with a knob
// at the aim and its angle beside it. ↑/↓ turn it, or drag it (input.js). Sizes are world units, but never smaller on screen
// than a finger needs (px = world units per css pixel).
function aimDial(p){
  const g=gunPivot(p), px=1/(scale*cam.z);
  const [mn,mx]=aimRange(p.type,armOf(p));
  return {x:g.x, y:g.y, R:g.len+Math.max(30,26*px), mn, mx, band:Math.max(7,6*px), knob:Math.max(8,9*px), font:Math.max(16,13*px), px};
}
// canvas angle of aim angle deg, measured from the hull (0 = along it toward the side it faces, 90 = square up off it, below 0 = down),
// so the whole dial turns with the hull
function dialTh(p,deg){ const a=worldAim(p,deg)*Math.PI/180; return Math.atan2(-Math.sin(a),p.facing*Math.cos(a)); }
// The band is thin (DIAL_W of D.band) and see-through (DIAL_A). It is filled as a shape (the ring's stretch with round ends) and its
// ink rim stroked just outside it, rather than a wide ink stroke under a narrower one, so the two never overlap and double up.
const DIAL_W=0.5, DIAL_A=0.5;
function drawDialArc(p,D,ink){
  const t0=dialTh(p,D.mn), t1=dialTh(p,D.mx), ccw=p.facing>0, h=D.band*DIAL_W/2, ow=OW*0.8, PI=Math.PI;
  const e0=[D.x+Math.cos(t0)*D.R,D.y+Math.sin(t0)*D.R], e1=[D.x+Math.cos(t1)*D.R,D.y+Math.sin(t1)*D.R];
  // outer edge to the far end, round it (bulging away from the band), inner edge back, round the near end
  const shape=(ri,ro,rc)=>{ ctx.beginPath(); ctx.arc(D.x,D.y,ro,t0,t1,ccw); ctx.arc(e1[0],e1[1],rc,t1,t1+(ccw?-PI:PI),ccw);
    ctx.arc(D.x,D.y,ri,t1,t0,!ccw); ctx.arc(e0[0],e0[1],rc,t0+(ccw?PI:-PI),t0,ccw); ctx.closePath(); };
  ctx.save(); ctx.globalAlpha=DIAL_A;
  shape(D.R-h,D.R+h,h); ctx.fillStyle=COLORS[p.team]; ctx.fill();
  shape(D.R-h-ow/2,D.R+h+ow/2,h+ow/2); ctx.strokeStyle=ink; ctx.lineWidth=ow; ctx.stroke();
  ctx.lineWidth=OW*0.6; ctx.lineCap='butt'; // a tick every 15°
  for(let d=Math.ceil(D.mn/15)*15;d<=D.mx;d+=15){ const th=dialTh(p,d), c=Math.cos(th), s=Math.sin(th);
    ctx.beginPath(); ctx.moveTo(D.x+c*(D.R-h),D.y+s*(D.R-h)); ctx.lineTo(D.x+c*(D.R+h),D.y+s*(D.R+h)); ctx.stroke(); }
  ctx.restore(); ctx.lineCap='round';
}
function drawDialKnob(p,D,ink){
  const th=dialTh(p,p.angle), c=Math.cos(th), s=Math.sin(th), x=D.x+c*D.R, y=D.y+s*D.R, tc=COLORS[p.team];
  ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,D.knob+OW,0,7); ctx.fill();
  ctx.fillStyle=mixHex(tc,'#ffffff',0.7); ctx.beginPath(); ctx.arc(x,y,D.knob,0,7); ctx.fill();
  ctx.fillStyle=tc; ctx.beginPath(); ctx.arc(x,y,D.knob*0.45,0,7); ctx.fill();
  // the angle rides just outside the knob, two-tone like the floating text. It reads the real launch angle (from level ground),
  // not the one from the hull, so a number means the same shot on any slope
  const r=D.R+D.knob+D.font*0.95, tx=D.x+c*r, ty=D.y+s*r, t=Math.round(shownAim(worldAim(p)))+'°';
  ctx.save(); ctx.font='700 '+D.font+'px Fredoka, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
  ctx.strokeStyle=ink; ctx.lineWidth=D.font*0.3; ctx.strokeText(t,tx,ty);
  const tg=ctx.createLinearGradient(0,ty-D.font*0.45,0,ty+D.font*0.45); tg.addColorStop(0,'#ffffff'); tg.addColorStop(0.5,'#ffffff'); tg.addColorStop(0.5,mixHex(tc,'#ffffff',0.7)); tg.addColorStop(1,mixHex(tc,'#ffffff',0.7));
  ctx.fillStyle=tg; ctx.fillText(t,tx,ty); ctx.restore();
}
