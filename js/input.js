// Touch, mouse and keyboard controls for aiming, moving, firing and pausing, plus looking around the battlefield (drag, wheel, minimap, zoom)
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
  if(e.code==='Escape'||e.code==='KeyP'){ if(!e.repeat&&phase!=='over'){ e.preventDefault(); setPaused(!paused); } return; }
  if(paused) return; // Tab/Enter/Space still work the pause menu's buttons
  const zk={Minus:-1,NumpadSubtract:-1,Equal:1,NumpadAdd:1}[e.code];
  if(zk&&phase!=='over'){ e.preventDefault(); setZoom(cam.zu*Math.pow(ZOOM_STEP,zk)); return; }
  const slot={Digit1:0,Digit2:1,Digit3:2,Numpad1:0,Numpad2:1,Numpad3:2}[e.code];
  if(slot!==undefined){ selectArm(slot); return; }
  if((e.code==='KeyQ'||e.code==='KeyE')&&canAct()){ const p=players[cur], d=e.code==='KeyE'?1:-1; // cycle, skipping a locked ultimate
    for(let k=1;k<=2;k++){ const i=((p.wpn||0)+d*k+3)%3; if(armOK(p,i)){ selectArm(i); break; } } return; }
  if(keyMap[e.code]){ e.preventDefault(); if(canAct()) holds[keyMap[e.code]]=true; }
  if(e.key===' '){ e.preventDefault(); if(!e.repeat) startCharge(); }
});
window.addEventListener('keyup',e=>{
  if(!playing()) return;
  if(keyMap[e.code]) holds[keyMap[e.code]]=false;
  if(e.key===' ') release();
});

// Looking around: drag the battlefield or scroll (wheel, trackpad) to pan, tap or drag along the minimap to go there.
// Dragging down looks up into the sky, to follow a high lob. Each axis takes over once the finger has moved PAN_SLOP along it,
// so a straight vertical drag leaves the shell follow running sideways. A manual pan holds until the phase changes or a shot is fired (viewport.js).
// Zooming: two fingers pinch; ctrl+wheel (a trackpad pinch arrives as one) zooms too; so do the − + buttons and keys.
const PAN_SLOP=6; let panPtr=null, pinch=null;
const touches=new Map(); // pointers down on the canvas: id -> {x,y}
const canPan=()=>playing()&&phase!=='over'&&!paused&&!!ground; // the ending: any press skips it instead (match.js)
canvas.addEventListener('pointerdown',e=>{
  if(!canPan()) return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); // keep the moves coming when the finger leaves the canvas
  if(touches.size===2){ const [a,b]=[...touches.values()]; pinch={d0:Math.hypot(a.x-b.x,a.y-b.y)||1,z0:cam.zu}; panPtr=null; return; } // a second finger: pinch, not pan
  if(panPtr||touches.size>2) return;
  const r=canvas.getBoundingClientRect(), mx=miniAt(e.clientX-r.left,e.clientY-r.top);
  panPtr={id:e.pointerId,x0:e.clientX,y0:e.clientY,mini:mx!==null,ax:false,ay:false};
  if(mx!==null) panTo(mx);
});
canvas.addEventListener('pointermove',e=>{
  const t=touches.get(e.pointerId); if(t){ t.x=e.clientX; t.y=e.clientY; }
  if(pinch&&touches.size>=2){ if(canPan()){ const [a,b]=[...touches.values()]; setZoom(pinch.z0*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d0,true); } return; }
  const P=panPtr; if(!P||P.id!==e.pointerId||!canPan()) return;
  if(P.mini){ panTo(miniAt(e.clientX-canvas.getBoundingClientRect().left,null)); return; }
  // grab the view where it is now, per axis; from then on the ground follows the finger 1:1
  if(!P.ax&&Math.abs(e.clientX-P.x0)>=PAN_SLOP){ P.ax=true; P.x0=e.clientX; P.cx=cam.x; }
  if(!P.ay&&Math.abs(e.clientY-P.y0)>=PAN_SLOP){ P.ay=true; P.y0=e.clientY; P.cy=cam.y; }
  if(P.ax){ panTo(P.cx-(e.clientX-P.x0)/(scale*cam.z)); cam.x=cam.man; }
  if(P.ay){ panToY(P.cy-(e.clientY-P.y0)/(scale*cam.z)); cam.y=cam.manY; }
});
const endPan=e=>{ touches.delete(e.pointerId); if(touches.size<2) pinch=null; if(panPtr&&panPtr.id===e.pointerId) panPtr=null; };
canvas.addEventListener('pointerup',endPan); canvas.addEventListener('pointercancel',endPan);
canvas.addEventListener('wheel',e=>{
  if(!canPan()) return; e.preventDefault();
  const u=e.deltaMode===1?16:e.deltaMode===2?VIEW_W*scale:1;
  if(e.ctrlKey){ setZoom(cam.zu*Math.exp(-e.deltaY*u*0.002),true); return; }
  const d=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*u; // a plain wheel or shift-wheel scrolls sideways too
  panTo((cam.man===null?cam.x:cam.man)+d/(scale*cam.z));
},{passive:false});
$('#zoomIn').addEventListener('click',()=>setZoom(cam.zu*ZOOM_STEP));
$('#zoomOut').addEventListener('click',()=>setZoom(cam.zu/ZOOM_STEP));
updateZoomBtns();
