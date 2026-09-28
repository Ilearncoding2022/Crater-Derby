// Setup menu: vehicle preview drawings and menu buttons, plus the results screen's winner drawing
'use strict';

/* ---------- menu previews ---------- */
// each card gets the real in-game vehicle, in that player's colour, facing into the arena
function drawPreviews(){
  const muted=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
  $$('.cards').forEach(g=>{
    const side=+g.dataset.side;
    g.querySelectorAll('.card').forEach(card=>{
      let cv=card.querySelector('canvas.veh');
      if(!cv){ cv=document.createElement('canvas'); cv.className='veh'; cv.setAttribute('aria-hidden','true'); card.prepend(cv); }
      const r=cv.getBoundingClientRect(); if(r.width<1) return; // menu hidden
      const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
      const c=cv.getContext('2d'); const s=Math.min(r.width/150,r.height/118); // world units the card shows: the tallest vehicle plus the ground strip
      c.setTransform(d*s,0,0,d*s,0,0);
      const w=r.width/s, h=r.height/s;
      const type=card.dataset.veh, V=VEH[type], facing=side===0?1:-1;
      const q={preview:true,id:side,type,hp:V.hp,x:w/2-facing*9,y:h-17,facing,angle:startAim(type),color:COLORS[side]};
      // a strip of ground to park on
      c.globalAlpha=0.3; c.strokeStyle=muted; c.lineWidth=2; c.lineCap='round';
      c.beginPath(); c.moveTo(q.x-58,q.y+13); c.lineTo(q.x+58,q.y+13); c.stroke(); c.globalAlpha=1;
      const main=ctx; ctx=c; try{ drawVehicle(q,0); } finally{ ctx=main; }
    });
  });
}
window.addEventListener('resize',drawPreviews);
// results screen: the winner under its flag (or both wrecks) on a floating chunk of the battlefield's ground, cel-shaded and outlined like the terrain
function drawResult(){
  const cv=$('#overVeh'), r=cv.getBoundingClientRect(); if(r.width<1) return; // results hidden
  const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
  const H=overWin?Math.max(150,VEH_BOX[overWin.type].top+102):128; // world units tall: the winner and its flag, or the wrecks
  const c=cv.getContext('2d'), s=r.height/H; c.setTransform(d*s,0,0,d*s,0,0);
  const cx=r.width/s/2, gy=H-28, pw=overWin?62:118, B=SCENE.biome, ink=inkColor();
  const qs=overWin?[{preview:true,id:overWin.id,type:overWin.type,hp:overWin.hp,x:cx,y:gy-8,facing:overWin.id===0?1:-1,angle:startAim(overWin.type),color:COLORS[overWin.id]}]
    :players.map((p,i)=>({preview:true,id:i,type:p.type,hp:0,dead:true,deathT:9,deathSpin:i?1:-1,x:cx+(i?58:-58),y:gy-8,facing:i?-1:1,angle:45,color:COLORS[i]}));
  const P=new Path2D(); P.moveTo(cx-pw-2,gy); P.lineTo(cx+pw+2,gy); P.quadraticCurveTo(cx+pw+5,gy+4,cx+pw-5,gy+9); P.lineTo(cx+pw*0.35,gy+16);
  P.quadraticCurveTo(cx,gy+20,cx-pw*0.35,gy+16); P.lineTo(cx-pw+5,gy+9); P.quadraticCurveTo(cx-pw-5,gy+4,cx-pw-2,gy); P.closePath();
  c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=OW*2; c.stroke(P);
  // cap bands (lit, base, shade), then soil lit on the left and shaded on the right, over a deeper stratum
  c.save(); c.clip(P); const x0=cx-pw-9, W=pw*2+18, band=(col,x,y,w)=>{ c.fillStyle=fgColor(col); c.fillRect(x,gy+y,w,40); };
  band(B.cap.hi,x0,-1,W); band(B.cap.mid,x0,1.2,W); band(B.cap.lo,x0,3.6,W); band(B.soil.base,x0,5.2,W); band(B.soil.mid,cx+pw*0.2,5.2,pw); band(B.soil.deep,x0,13,W);
  c.restore();
  const main=ctx; ctx=c; try{ for(const q of qs){ drawVehicle(q,0); if(overWin) drawFlag(q,0); } } finally{ ctx=main; }
}
window.addEventListener('resize',()=>{ if(!$('#over').classList.contains('hidden')) drawResult(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',drawPreviews);

$$('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{
  setup.mode=b.dataset.mode; $$('#modeSeg button').forEach(x=>x.classList.toggle('on',x===b));
  $('#pickName0').textContent=setup.mode==='ai'?'You':'Player 1';
  $('#pickName1').textContent=setup.mode==='ai'?'Computer':'Player 2';
}));
$$('.cards').forEach(g=>g.querySelectorAll('.card').forEach(c=>c.addEventListener('click',()=>{
  setup.pick[+g.dataset.side]=c.dataset.veh; g.querySelectorAll('.card').forEach(x=>x.classList.toggle('on',x===c));
})));
// each card lists the vehicle's other weapon, its ultimate (ARMS in core.js) and the angles it can aim at
$$('.card').forEach(c=>{ const A=ARMS[c.dataset.veh], V=VEH[c.dataset.veh], d=document.createElement('span'); d.className='arms';
  d.innerHTML=`Also <b>${A[1].name}</b> · Ultimate <b>${A[2].name}</b><br>Aims <b>${String(V.minAngle).replace('-','−')}° to ${V.maxAngle}°</b>`; c.appendChild(d); });
$('#fxToggle').addEventListener('change',e=>{ FX.post=e.target.checked; });
$('#start').addEventListener('click',newMatch);
$('#rematch').addEventListener('click',newMatch);
$('#menuBtn').addEventListener('click',()=>showScreen('menu'));
