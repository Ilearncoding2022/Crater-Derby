// Setup menu: vehicle preview drawings and menu buttons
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
      const c=cv.getContext('2d'); const s=Math.min(r.width/110,r.height/74);
      c.setTransform(d*s,0,0,d*s,0,0);
      const w=r.width/s, h=r.height/s;
      const type=card.dataset.veh, V=VEH[type], facing=side===0?1:-1;
      const q={preview:true,id:side,type,hp:V.hp,x:w/2-facing*4,y:h-16,facing,angle:Math.max(45,V.minAngle||0),color:COLORS[side]};
      // a strip of ground to park on
      c.globalAlpha=0.3; c.strokeStyle=muted; c.lineWidth=2; c.lineCap='round';
      c.beginPath(); c.moveTo(q.x-40,q.y+13); c.lineTo(q.x+40,q.y+13); c.stroke(); c.globalAlpha=1;
      const main=ctx; ctx=c; try{ drawVehicle(q,0); } finally{ ctx=main; }
    });
  });
}
window.addEventListener('resize',drawPreviews);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',drawPreviews);

$$('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{
  setup.mode=b.dataset.mode; $$('#modeSeg button').forEach(x=>x.classList.toggle('on',x===b));
  $('#pickName0').textContent=setup.mode==='ai'?'You':'Player 1';
  $('#pickName1').textContent=setup.mode==='ai'?'Computer':'Player 2';
}));
$$('.cards').forEach(g=>g.querySelectorAll('.card').forEach(c=>c.addEventListener('click',()=>{
  setup.pick[+g.dataset.side]=c.dataset.veh; g.querySelectorAll('.card').forEach(x=>x.classList.toggle('on',x===c));
})));
$('#fxToggle').addEventListener('change',e=>{ FX.post=e.target.checked; });
$('#start').addEventListener('click',newMatch);
$('#rematch').addEventListener('click',newMatch);
$('#menuBtn').addEventListener('click',()=>showScreen('menu'));
