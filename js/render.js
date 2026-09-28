// Draws a frame: backdrop, terrain and its blast light, tufts and props, embers, vehicles and their blast light, aim, blowing sand, shells, effects, floating text, the post pass, then the minimap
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
    const gy=gAt(tf.x); const sway=Math.sin(t*2.2+tf.ph)*(0.6+Math.abs(wind)*0.25)+wind*0.45+tf.lean*3;
    const blades=()=>{ ctx.beginPath(); for(let b=-1;b<=1;b++){ ctx.moveTo(tf.x+b*1.6,gy+1); ctx.quadraticCurveTo(tf.x+b*1.6+sway*0.5, gy-tf.h*0.6, tf.x+b*2.4+sway, gy-tf.h); } ctx.stroke(); };
    ctx.strokeStyle=ink; ctx.lineWidth=1.6+OW; blades();
    ctx.strokeStyle=tf.c; ctx.lineWidth=1.6; blades();
  }
  drawProps(t,ink); // ground props (props.js)
  // dust motes: one strip MOTE_W wide, repeated along the world. Falling ones (snow) repeat upward too, into the sky a drag looks at
  ctx.fillStyle=`rgb(${SCENE.biome.mote.c})`;
  const mTop=SCENE.biome.mote.fall?cam.y-worldH/(2*cam.z)-20:-Infinity, mH=worldH+5; // mH: the height a falling mote wraps over (effects.js)
  for(const m of motes) for(let x=m.x+Math.ceil((v0-5-m.x)/MOTE_W)*MOTE_W;x<=v1+5;x+=MOTE_W) for(let y=m.y;y>=mTop-5;y-=mH){ ctx.globalAlpha=m.a; ctx.beginPath(); ctx.arc(x,y,m.s,0,7); ctx.fill(); if(!SCENE.biome.mote.fall) break; }
  ctx.globalAlpha=1;
  drawEmbers(glows,ink,t); // cooling crater floors
  // vehicles, then the blast light on their facing sides
  for(const q of players) drawVehicle(q,t);
  if(lights) vehicleLight(lights,t);
  for(const q of players) drawFlag(q,t); // team flags float over everything on the ground
  // aim indicator
  const p=players[cur];
  if(phase==='aim' && p.hp>0){
    const m=muzzle(p); const a=p.angle*Math.PI/180; const len=84+(charging?power:0)*1.8;
    for(let i=1;i<=12;i++){ const d=i/12*len; const r=3-i*0.15;
      const x=m.x+p.facing*Math.cos(a)*d, y=m.y-Math.sin(a)*d;
      ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); }
  }
  drawWeatherFront(t); // blowing sand (weather.js)
  drawShells(glows,ink);
  drawEffects(glows,ink);
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
  for(const tx of texts){
    if(!tx.max) tx.max=tx.life; const f=1-tx.life/tx.max, pop=f<0.1?0.6+f/0.1*0.7:f<0.2?1.3-(f-0.1)*3:1;
    ctx.save(); ctx.translate(tx.x,tx.y); ctx.scale(pop,pop); ctx.globalAlpha=clamp(tx.life*2,0,1);
    ctx.font='700 18px Fredoka, sans-serif'; ctx.strokeStyle=ink; ctx.lineWidth=5; ctx.strokeText(tx.t,0,1.5); ctx.strokeText(tx.t,0,0);
    const tg=ctx.createLinearGradient(0,-8,0,8); tg.addColorStop(0,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,mixHex(tx.c,'#ffffff',0.7)); tg.addColorStop(0.5,tx.c); tg.addColorStop(1,tx.c);
    ctx.fillStyle=tg; ctx.fillText(tx.t,0,0); ctx.restore(); }
  ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
  if(FX.post) postFX(glows,W,H);
  drawMinimap(); drawEnemyArrow(); // screen space, after the post pass so neither is bloomed or graded (minimap.js)
}
