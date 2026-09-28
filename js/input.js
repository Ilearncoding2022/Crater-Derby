// Touch, mouse and keyboard controls for aiming, moving and firing, plus looking around the battlefield (drag, wheel, minimap)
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
// by physical key (e.code), so WASD works with any layout, Caps Lock or Shift
const keyMap={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down'};
window.addEventListener('keydown',e=>{
  if(!playing()) return; // leave Space/arrows alone on the menu so buttons stay keyboard-usable
  if(keyMap[e.code]){ e.preventDefault(); if(canAct()) holds[keyMap[e.code]]=true; }
  if(e.key===' '){ e.preventDefault(); if(!e.repeat) startCharge(); }
});
window.addEventListener('keyup',e=>{
  if(!playing()) return;
  if(keyMap[e.code]) holds[keyMap[e.code]]=false;
  if(e.key===' ') release();
});

// Looking around: drag the battlefield or scroll (wheel, trackpad) to pan, tap or drag along the minimap to go there.
// A press that moves less than PAN_SLOP stays a tap. A manual pan holds until the phase changes or a shot is fired (viewport.js).
const PAN_SLOP=6; let panPtr=null;
const canPan=()=>playing()&&phase!=='over'&&!!ground; // the ending: any press skips it instead (match.js)
canvas.addEventListener('pointerdown',e=>{
  if(!canPan()||panPtr) return;
  const r=canvas.getBoundingClientRect(), mx=miniAt(e.clientX-r.left,e.clientY-r.top);
  panPtr={id:e.pointerId,x0:e.clientX,cx:cam.x,mini:mx!==null,drag:false};
  if(mx!==null) panTo(mx);
  if(canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); // keep the moves coming when the finger leaves the canvas
});
canvas.addEventListener('pointermove',e=>{
  const P=panPtr; if(!P||P.id!==e.pointerId||!canPan()) return;
  if(P.mini){ panTo(miniAt(e.clientX-canvas.getBoundingClientRect().left,null)); return; }
  if(!P.drag){ if(Math.abs(e.clientX-P.x0)<PAN_SLOP) return; P.drag=true; P.x0=e.clientX; P.cx=cam.x; } // grab the view where it is now
  panTo(P.cx-(e.clientX-P.x0)/(scale*cam.z)); cam.x=cam.man; // the ground follows the finger 1:1
});
const endPan=e=>{ if(panPtr&&panPtr.id===e.pointerId) panPtr=null; };
canvas.addEventListener('pointerup',endPan); canvas.addEventListener('pointercancel',endPan);
canvas.addEventListener('wheel',e=>{
  if(!canPan()) return; e.preventDefault();
  const u=e.deltaMode===1?16:e.deltaMode===2?VIEW_W*scale:1, d=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*u; // a plain wheel or shift-wheel scrolls sideways too
  panTo((cam.man===null?cam.x:cam.man)+d/(scale*cam.z));
},{passive:false});
