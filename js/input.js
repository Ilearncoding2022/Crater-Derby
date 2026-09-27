// Touch, mouse and keyboard controls for aiming, moving and firing
'use strict';

$$('[data-hold]').forEach(b=>{
  const k=b.dataset.hold;
  const on=e=>{ e.preventDefault(); if(canAct()){ holds[k]=true; holdPtr[k]=e.pointerId; } };
  const off=()=>{ holds[k]=false; delete holdPtr[k]; };
  b.addEventListener('pointerdown',on); b.addEventListener('pointerup',off); b.addEventListener('pointercancel',off); b.addEventListener('pointerleave',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
});
// a finger lifted after its button was disabled never reaches the button, so catch it here
function dropPointer(e){ for(const k in holdPtr) if(holdPtr[k]===e.pointerId){ holds[k]=false; delete holdPtr[k]; } }
window.addEventListener('pointerup',dropPointer); window.addEventListener('pointercancel',dropPointer);
const fireBtn=$('#fire');
function startCharge(){ if(canAct()&&!charging){ charging=true; chargeStart=performance.now(); power=0; } }
function release(){ if(canAct()&&charging){ fire(players[cur],Math.max(3,power)); } }
fireBtn.addEventListener('pointerdown',e=>{ e.preventDefault(); startCharge(); });
fireBtn.addEventListener('pointerup',release); fireBtn.addEventListener('pointercancel',release); fireBtn.addEventListener('pointerleave',()=>{ if(charging) release(); });
fireBtn.addEventListener('contextmenu',e=>e.preventDefault());
const keyMap={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
window.addEventListener('keydown',e=>{
  if(!playing()) return; // leave Space/arrows alone on the menu so buttons stay keyboard-usable
  if(keyMap[e.key]){ e.preventDefault(); if(canAct()) holds[keyMap[e.key]]=true; }
  if(e.key===' '){ e.preventDefault(); if(!e.repeat) startCharge(); }
});
window.addEventListener('keyup',e=>{
  if(!playing()) return;
  if(keyMap[e.key]) holds[keyMap[e.key]]=false;
  if(e.key===' ') release();
});
