// Touch, mouse and keyboard controls for aiming (keys or the aim dial), moving (keys or the fuel gauge), firing and pausing, plus looking around the battlefield (drag, wheel, minimap, zoom)
'use strict';

$$('[data-hold]').forEach(b=>{
  const k=b.dataset.hold;
  const on=e=>{ e.preventDefault(); if(canAct()){ holds[k]=true; holdPtr[k]=e.pointerId; } };
  const off=()=>{ holds[k]=false; delete holdPtr[k]; };
  b.addEventListener('pointerdown',on); b.addEventListener('pointerup',off); b.addEventListener('pointercancel',off); b.addEventListener('pointerleave',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
});
// The fuel gauge is the move control too: hold its left half to drive left, its right half to drive right; sliding across the middle
// turns round. Ended like a held button (dropPointer, or clearHolds at the end of the turn, after which a still-moving finger does nothing)
const fuelEl=$('#fuel');
const fuelWay=e=>{ const r=fuelEl.getBoundingClientRect(); return e.clientX<r.left+r.width/2?'left':'right'; };
function fuelDrive(e,k){ const o=k==='left'?'right':'left'; holds[o]=false; delete holdPtr[o]; holds[k]=true; holdPtr[k]=e.pointerId; }
fuelEl.addEventListener('pointerdown',e=>{ e.preventDefault(); if(!canAct()) return; if(fuelEl.setPointerCapture) fuelEl.setPointerCapture(e.pointerId); fuelDrive(e,fuelWay(e)); });
fuelEl.addEventListener('pointermove',e=>{ const k=fuelWay(e); if(!holds[k]&&(holdPtr.left===e.pointerId||holdPtr.right===e.pointerId)&&canAct()) fuelDrive(e,k); });
fuelEl.addEventListener('contextmenu',e=>e.preventDefault());
// Touch screens (play.css shows them on a coarse pointer, on the player's own turn): round drive buttons in the stage's lower corners
// (data-hold, above) and, under the full screen button, an aim slider: its top the highest aim the vehicle (with the weapon it holds)
// takes, its bottom the lowest. Pressing the knob drags it from where it is; pressing the track elsewhere jumps the aim there
const touchUI=matchMedia('(pointer:coarse)'), stageEl=$('#stage'), aimSl=$('#aimSlide'), aimTrack=aimSl.querySelector('.track'), aimKnob=aimSl.querySelector('i');
const moveBtns=[[$('#moveL'),'left'],[$('#moveR'),'right']];
let slPtr=null, slOff=0;
const slFree=p=>!(p.mudNow||aimless(armOf(p))); // muddied, the aim swings by itself; a Death Roll, Musk Spray and the Turtle's take none
function slideAim(y){
  const p=players[cur], [mn,mx]=aimRange(p.type,armOf(p)), r=aimTrack.getBoundingClientRect(), k=aimKnob.offsetHeight;
  p.angle=Math.round(mn+clamp((r.bottom-k/2-(y+slOff))/Math.max(1,r.height-k),0,1)*(mx-mn));
}
const slEnd=e=>{ if(e&&e.pointerId!==slPtr) return; slPtr=null; aimSl.classList.remove('held'); };
aimSl.addEventListener('pointerdown',e=>{ e.preventDefault(); if(slPtr!==null||!canAct()||!slFree(players[cur])) return;
  const kr=aimKnob.getBoundingClientRect(), ky=kr.top+kr.height/2; slOff=Math.abs(e.clientY-ky)<=kr.height/2+4?ky-e.clientY:0;
  slPtr=e.pointerId; if(aimSl.setPointerCapture) aimSl.setPointerCapture(e.pointerId); aimSl.classList.add('held'); slideAim(e.clientY); });
aimSl.addEventListener('pointermove',e=>{ if(slPtr===e.pointerId&&canAct()&&slFree(players[cur])) slideAim(e.clientY); });
aimSl.addEventListener('pointerup',slEnd); aimSl.addEventListener('pointercancel',slEnd);
aimSl.addEventListener('contextmenu',e=>e.preventDefault());
// every frame (tickHud): shown while the player can act, a drive button lit while it's held, the knob at the aim with its angle on it
function touchTick(p){
  if(!touchUI.matches||!p) return;
  const live=canAct(); if(stageEl._live!==live){ stageEl._live=live; stageEl.classList.toggle('touchLive',live); }
  for(const [b,k] of moveBtns){ const h=live&&holds[k]; if(b._h!==h){ b._h=h; b.classList.toggle('held',h); } }
  if(!live){ if(slPtr!==null) slEnd(); return; }
  const [mn,mx]=aimRange(p.type,armOf(p)), free=slFree(p), deg=Math.round(shownAim(p.angle));
  setVar(aimSl,'--f',(mx>mn?clamp((p.angle-mn)/(mx-mn),0,1):0.5).toFixed(4)); setVar(aimSl,'--tc',COLORS[p.team]);
  setText(aimKnob.firstChild,deg+'°'); if(aimSl._deg!==deg){ aimSl._deg=deg; aimSl.setAttribute('aria-valuenow',deg); }
  if(aimSl._free!==free){ aimSl._free=free; aimSl.classList.toggle('off',!free); if(!free) slEnd(); }
}
// a finger lifted after its button was disabled never reaches the button, so catch it here
function dropPointer(e){ for(const k in holdPtr) if(holdPtr[k]===e.pointerId){ holds[k]=false; delete holdPtr[k]; }
  if(dragPtr===e.pointerId){ dragPtr=null; fireBtn.classList.remove('off'); } }
window.addEventListener('pointerup',dropPointer); window.addEventListener('pointercancel',dropPointer);
const fireBtn=$('#fire');
let dragPtr=null; // the pointer dragging Fire's strength (Drag-Shoot); while it's set, the clock doesn't move the charge (match.js)
function startCharge(){ if(canAct()&&!charging){ charging=true; chargeStart=performance.now(); power=0; dragPtr=null; } }
function release(){ if(canAct()&&charging&&dragPtr===null){ fire(players[cur],Math.max(3,power)); } }
// Drag-Shoot: the strength follows the pointer along the gauge, holding at 0 or 100 past its ends. Taken more than DRAG_SLOP off its
// top or bottom, the fill dims (.off) and letting go there calls the shot off
const DRAG_SLOP=24;
function dragTo(e){ const r=fireBtn.getBoundingClientRect(); power=clamp((e.clientX-r.left)/r.width*100,0,100);
  fireBtn.classList.toggle('off',e.clientY<r.top-DRAG_SLOP||e.clientY>r.bottom+DRAG_SLOP); }
function endDrag(e,go){
  if(dragPtr!==e.pointerId) return false;
  const off=fireBtn.classList.contains('off'); dragPtr=null; fireBtn.classList.remove('off');
  if(canAct()&&charging){ if(go&&!off) fire(players[cur],Math.max(3,power)); else { charging=false; power=0; } }
  return true;
}
fireBtn.addEventListener('pointerdown',e=>{ e.preventDefault();
  if(!dragMode()){ startCharge(); return; }
  if(!canAct()||charging) return;
  charging=true; dragPtr=e.pointerId; if(fireBtn.setPointerCapture) fireBtn.setPointerCapture(e.pointerId); dragTo(e); });
fireBtn.addEventListener('pointermove',e=>{ if(dragPtr===e.pointerId&&charging) dragTo(e); });
fireBtn.addEventListener('pointerup',e=>{ if(!endDrag(e,true)) release(); });
fireBtn.addEventListener('pointercancel',e=>{ if(!endDrag(e,false)) release(); });
fireBtn.addEventListener('pointerleave',()=>{ if(charging) release(); });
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
// switching to another window loses the keyups: the held keys let go, and a charge held on Space is dropped (as pausing does), or
// the vehicle would drive on by itself and the shot go off at whatever power it reached on the next press
window.addEventListener('blur',()=>{ clearHolds(); aimHeld=-1; if(charging&&dragPtr===null&&players[cur]&&!players[cur].isAI){ charging=false; power=0; } });

// Looking around: drag the battlefield or swipe sideways (trackpad) to pan, tap or drag along the minimap to go there.
// Dragging down looks up into the sky, to follow a high lob. Each axis takes over once the finger has moved PAN_SLOP along it,
// so a straight vertical drag leaves the shell follow running sideways. A manual pan holds until the phase changes or a shot is fired (viewport.js).
// Zooming: two fingers pinch; the wheel (and a trackpad's up-down scroll or pinch) zooms too; so do the − + buttons and keys.
// Aiming by hand: press on the aim dial's arc (render.js) and drag, and the knob follows the finger around the gun.
const PAN_SLOP=6; let panPtr=null, pinch=null, aimPtr=null;
const touches=new Map(); // pointers down on the canvas: id -> {x,y}
const canPan=()=>playing()&&phase!=='over'&&!paused&&!!ground; // the ending: any press skips it instead (match.js)
// the aim angle (from the hull) toward world point w from the gun, or null when w is off the dial (a band round the arc, a little past its ends)
function dialAim(w){
  const p=players[cur], D=aimDial(p), dx=w.x-D.x, dy=w.y-D.y, d=Math.hypot(dx,dy), deg=hullAim(p,Math.atan2(-dy,p.facing*dx)*180/Math.PI);
  if(p.mudNow||aimless(armOf(p))) return null; // muddied, the aim swings by itself; a Death Roll takes no aim (croc.js), nor Musk Spray (stink.js), nor the Turtle's (turtle.js)
  if(d<D.R*0.4||d>D.R+Math.max(D.knob*1.6,22*D.px)||deg<D.mn-25||deg>D.mx+25) return null;
  return deg;
}
const aimTo=w=>{ const p=players[cur], D=aimDial(p); p.angle=clamp(hullAim(p,Math.atan2(-(w.y-D.y),p.facing*(w.x-D.x))*180/Math.PI),D.mn,D.mx); };
canvas.addEventListener('pointerdown',e=>{
  if(!canPan()) return;
  const r=canvas.getBoundingClientRect(), mx=miniAt(e.clientX-r.left,e.clientY-r.top);
  if(aimPtr===null&&!touches.size&&mx===null&&canAct()){ const w=toWorld(e.clientX,e.clientY);
    if(dialAim(w)!==null){ aimPtr=e.pointerId; if(canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); aimTo(w); canvas.style.cursor='grabbing'; return; } }
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); // keep the moves coming when the finger leaves the canvas
  if(touches.size===2){ const [a,b]=[...touches.values()]; pinch={d0:Math.hypot(a.x-b.x,a.y-b.y)||1,z0:cam.zu}; panPtr=null; return; } // a second finger: pinch, not pan
  if(panPtr||touches.size>2) return;
  panPtr={id:e.pointerId,x0:e.clientX,y0:e.clientY,mini:mx!==null,ax:false,ay:false};
  if(mx!==null) panTo(mx);
});
canvas.addEventListener('pointermove',e=>{
  if(aimPtr===e.pointerId){ if(canAct()) aimTo(toWorld(e.clientX,e.clientY)); return; }
  if(e.pointerType==='mouse'&&!e.buttons){ const c=canAct()&&dialAim(toWorld(e.clientX,e.clientY))!==null?'grab':''; if(canvas.style.cursor!==c) canvas.style.cursor=c; }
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
const endPan=e=>{ if(aimPtr===e.pointerId){ aimPtr=null; canvas.style.cursor=''; } touches.delete(e.pointerId); if(touches.size<2) pinch=null; if(panPtr&&panPtr.id===e.pointerId) panPtr=null; };
canvas.addEventListener('pointerup',endPan); canvas.addEventListener('pointercancel',endPan);
canvas.addEventListener('wheel',e=>{
  if(!canPan()) return; e.preventDefault();
  const u=e.deltaMode===1?16:e.deltaMode===2?VIEW_W*scale:1;
  if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){ panTo((cam.man===null?cam.x:cam.man)+e.deltaX*u/(scale*cam.z)); return; } // a sideways swipe pans
  setZoom(cam.zu*Math.exp(-e.deltaY*u*0.002),true);
},{passive:false});
$('#zoomIn').addEventListener('click',()=>setZoom(cam.zu*ZOOM_STEP));
$('#zoomOut').addEventListener('click',()=>setZoom(cam.zu/ZOOM_STEP));
updateZoomBtns();
