// The Fire Salamander's fire. It clings to any slope (driveStep in match.js) and no lava or fire hurts it (VEH lavaK 0: lavaAt in
// dragon.js passes it by). Fire Spit leaves the ground burning: a patch of fire that doesn't run, kept with the lava pools (addLava
// with fire set) and hurting the same way, for as long. Sticky Ember sticks to what it hits, burning it at the start of each of its next
// EMBER_TURNS turns wherever it goes. Ember Rain bursts at the top of its arc into a wide rain of embers, each lighting a small fire
'use strict';

const EMBER_TURNS=2, EMBER_DMG=8; // Sticky Ember: the turns it burns for, and how much each
const RAIN_SPREAD=0.32*SHOT_K; // Ember Rain: the spread of its embers' speeds either way along the shell's
const FIRE_TXT='#ff9a2e';

// stuck with an ember (impact in combat.js): it burns at the start of its next EMBER_TURNS turns (a fresh one starts them over). A
// shield keeps it off; a vehicle no fire hurts shrugs it off
function stickEmber(q,by){
  if(q.shield||q.ward>wardNow()||q.hp<=0||lavaK(q)===0) return;
  if(!(q.ember>0)) tagText(q,'Burning',FIRE_TXT,1.4);
  q.ember=EMBER_TURNS; q.emberBy=by;
}
// at the start of p's turn (nextTurn): an ember stuck in it burns. The banner's news
function emberTurn(p){
  if(!(p.hp>0&&p.ember>0)) return '';
  p.ember--; damage(p,Math.round(EMBER_DMG*(doubleOn?2:1)*affK(p.emberBy,p)),FIRE_TXT,undefined,undefined,p.emberBy);
  for(let i=0;i<6;i++) particles.push({x:p.x+(Math.random()*2-1)*12,y:p.y-10,vx:(Math.random()*2-1)*1.2,vy:-1.5-Math.random()*2,life:0.5+Math.random()*0.3,s:1.6+Math.random()*1.4,kind:'spark',c:'#ffb347'});
  return 'Burning';
}
// Ember Rain at the top of its arc: its embers, fanned out along its way, each carrying its own small fire (splitOf in combat.js)
function rainOf(pr){
  const n=pr.arm.rain;
  return Array.from({length:n},(_,i)=>({...pr,piece:true,ember:true,splits:0,look:'emberpiece',px:pr.x,py:pr.y,vx:pr.vx+(i-(n-1)/2)*RAIN_SPREAD,vy:Math.min(pr.vy,0)-0.6*SHOT_K*(i%3)/2,r:2.8,trail:[]}));
}

/* ---------- looks ---------- */
// Fire Spit and Ember Rain's embers going off: a splash of fire and molten goo
function spitHit(x,y,R){
  explode(x,y,R,false,{flash:1.1,sparks:1.2,smoke:0.5});
  hitBits('goo',x,y,R<10?4:9,{cs:[TONES.lava.mid,TONES.lava.hi,TONES.ember.mid],sp:5,spread:1,s:[1.6,3.4],life:0.9,hard:true,stick:true});
}
// Sticky Ember: a small pop of fire and glowing coals flung out
function emberHit(x,y,R){
  blastFlash(x,y,R*1.2,'255,170,80',0.15);
  blastPop(x,y,clamp(R,10,18),{n:7,pal:['#fff1a0','#ff9a2e','#fff6c8'],sharp:0.4});
  for(let i=0;i<10;i++){ const a=-Math.PI/2+(Math.random()*2-1)*1.2, v=2+Math.random()*4; particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:0.6+Math.random()*0.4,s:1.6+Math.random()*1.6,kind:'spark',c:i%2?'#ffb347':'#ffe08a'}); }
  blastPuffs(x,y,R,2,{dark:true,r:R*0.4,up:0.6,life:1.2});
}
// a burning patch (drawLava hands fire here): the scorched ground glowing, low flames licking up along it, flickering, and a glow
function drawFirePatch(c,t,glows,ink){
  const x0=c.x-c.w/2, n=Math.max(3,Math.round(c.w/7)), pts=[];
  for(let i=0;i<=n;i++){ const x=x0+c.w*i/n, s=surfAt(x,c.y-24); if(s<Infinity&&Math.abs(s-c.y)<34) pts.push([x,s]); }
  if(pts.length<2) return;
  ctx.globalAlpha=c.a;
  ctx.strokeStyle='rgba(40,14,8,.7)'; ctx.lineWidth=5; ctx.beginPath(); pts.forEach(([x,y],k)=>k?ctx.lineTo(x,y+1):ctx.moveTo(x,y+1)); ctx.stroke(); // the charred ground
  ctx.strokeStyle=TONES.lava.mid; ctx.lineWidth=2.2; ctx.stroke();
  for(let k=0;k<pts.length;k++){ const [x,y]=pts[k], ph=t*(5+sHash(c.id,k)*3)+sHash(c.id,k+9)*6, h=(6+sHash(c.id,k+20)*7)*(0.75+0.25*Math.sin(ph))*(reduceMotion?0.9:1), w=2.6+sHash(c.id,k+30)*1.6, lean=Math.sin(ph*0.7)*1.5+wind*0.15;
    const tongue=s=>{ ctx.beginPath(); ctx.moveTo(x-w*s,y); ctx.quadraticCurveTo(x-w*0.6*s+lean*0.5,y-h*0.55*s,x+lean,y-h*s); ctx.quadraticCurveTo(x+w*0.6*s+lean*0.5,y-h*0.55*s,x+w*s,y); ctx.closePath(); };
    tongue(1); ctx.fillStyle=ink; ctx.fill(); tongue(0.85); ctx.fillStyle=TONES.flame.lo; ctx.fill(); tongue(0.6); ctx.fillStyle=TONES.flame.mid; ctx.fill(); tongue(0.32); ctx.fillStyle=TONES.flame.hi; ctx.fill(); }
  const mid=pts[pts.length>>1]; glows.push({x:mid[0],y:mid[1]-6,r:Math.max(16,c.w*0.6),c:'255,140,50',a:0.5*c.a*(0.85+0.15*Math.sin(t*7+c.ph))});
  ctx.globalAlpha=1;
}
// a vehicle with an ember stuck in it: glowing coals on its hull, flickering, a thread of smoke going up
function drawStuckEmbers(q,t,glows){
  const b=VEH_BOX[q.type];
  for(let k=0;k<3;k++){ const x=q.x+(k-1)*b.rx*0.35, y=q.y-b.cy-b.ry*0.2+((k*7)%3)*3, f=reduceMotion?1:0.75+0.25*Math.sin(t*8+k*2+q.id);
    ctx.fillStyle='#2a0c06'; ctx.beginPath(); ctx.arc(x,y,3.2,0,7); ctx.fill();
    ctx.fillStyle=TONES.ember.mid; ctx.beginPath(); ctx.arc(x,y,2.4*f,0,7); ctx.fill(); ctx.fillStyle=TONES.ember.hi; ctx.beginPath(); ctx.arc(x-0.6,y-0.6,1.1*f,0,7); ctx.fill();
    glows.push({x,y,r:10,c:'255,150,60',a:0.5*f}); }
  if(reduceMotion) return;
  for(let k=0;k<3;k++){ const u=((t*0.5+k/3+q.id*0.13)%1), x=q.x+(k-1)*b.rx*0.3+wind*u*3, y=q.y-b.cy-b.ry*0.3-u*22; // a thread of smoke rising off it
    ctx.fillStyle=`rgba(60,50,48,${(0.4*(1-u)).toFixed(3)})`; ctx.beginPath(); ctx.arc(x,y,2+u*4,0,7); ctx.fill(); }
}
