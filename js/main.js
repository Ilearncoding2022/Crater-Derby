// Main loop, adaptive quality and boot. Loaded last.
'use strict';

/* ---------- adaptive quality ---------- */
// When the browser can't keep up (typically when it has fallen back to drawing without the GPU, or a crowded late game),
// every frame blocks the page and the whole browser stutters. Step quality down until it keeps up: first the grain, then the bloom
// (FX.tier, fx.js), then the rest of the post pass, then fewer canvas pixels. Judged on the median frame so one-off hitches don't count.
// A long run of quick frames steps back up the same way in reverse, but never back to (0.85 of) a budget that was too slow,
// until SLOW_FORGET_MS pass without a slow window: then a passing slow spell (another program, a video in another tab) is forgotten.
// Fewer pixels is the step that shows most (a blurry picture), so each one is on trial: if the next window isn't PX_HELP quicker,
// the time is going somewhere the canvas can't help (the GPU or browser busy with something else), so the old size comes back
// and the canvas isn't shrunk again for PX_HOLD_MS.
const SLOW_FRAME_MS=22, FAST_WORK_MS=11, PERF_WINDOW=90, MIN_CANVAS_PX=0.3e6, PX_HELP=0.85, PX_HOLD_MS=60000, SLOW_FORGET_MS=30000;
let perfWin=[], workWin=[], perfWarm=1, postAutoOff=false, postSlowPx=Infinity, slowPx=Infinity;
let pxTry=null, pxHoldT=-Infinity, lastSlowT=-Infinity; // the canvas step on trial {max, slowPx, med}; when one failed; the last slow window
const tierSlowPx=[0,Infinity,Infinity,Infinity]; // the canvas pixels each post tier was too slow at
function resetPerfWatch(){ perfWin=[]; workWin=[]; perfWarm=1; } // ignore the first second after a start or change
// a new size clears the canvas, and the frame drawn just before (loop) would show empty for a moment: a dark flash. Redraw now
function resizeNow(){ resize(); render(); }
// ms: time since the last frame (vsync-bound, so it only shows slowness); work: time spent in update+render (shows headroom)
function watchPerf(ms,work){
  if(ms>100) return; // tab switch or breakpoint, not rendering cost
  if(perfWarm>0){ perfWarm-=ms/1000; return; }
  perfWin.push(ms); workWin.push(work); if(perfWin.length<PERF_WINDOW) return;
  const med=perfWin.sort((a,b)=>a-b)[PERF_WINDOW>>1], wmed=workWin.sort((a,b)=>a-b)[PERF_WINDOW>>1]; perfWin=[]; workWin=[];
  const now=performance.now();
  if(pxTry){ const T=pxTry; pxTry=null; // the smaller canvas didn't help: put it back
    if(med>T.med*PX_HELP){ maxCanvasPx=T.max; slowPx=T.slowPx; pxHoldT=now; resizeNow(); resetPerfWatch(); return; } }
  // judge the pixels the canvas really has: once it is at the screen's own resolution, more budget buys nothing
  const cpx=canvas.width*canvas.height, px=Math.min(maxCanvasPx,cpx), capped=cpx>maxCanvasPx*0.95;
  if(med>=SLOW_FRAME_MS){
    lastSlowT=now; const was=slowPx; slowPx=Math.min(slowPx,px);
    if(FX.post&&FX.tier>1){ tierSlowPx[FX.tier]=Math.min(tierSlowPx[FX.tier],px); FX.tier--; }
    else if(FX.post){ FX.post=false; $('#fxToggle').checked=false; postAutoOff=true; postSlowPx=px; }
    else if(px>MIN_CANVAS_PX&&now-pxHoldT>PX_HOLD_MS){ pxTry={max:maxCanvasPx,slowPx:was,med}; maxCanvasPx=Math.max(MIN_CANVAS_PX,px*0.6); resizeNow(); }
    else return;
  } else if(wmed<FAST_WORK_MS){
    if(now-lastSlowT>SLOW_FORGET_MS){ slowPx=postSlowPx=Infinity; tierSlowPx.fill(Infinity,1); }
    if(postAutoOff&&px<=postSlowPx*0.85){ FX.post=true; $('#fxToggle').checked=true; postAutoOff=false; }
    else if(FX.post&&FX.tier<3&&px<=tierSlowPx[FX.tier+1]*0.85) FX.tier++;
    else if(capped&&maxCanvasPx<Math.min(MAX_CANVAS_PX,slowPx*0.85)){ maxCanvasPx=Math.min(MAX_CANVAS_PX,slowPx*0.85,maxCanvasPx*1.25); resizeNow(); }
    else return;
  } else return;
  resetPerfWatch();
}
// the player's own choice is never overridden, and ticking the box on asks for all of the pass again
$('#fxToggle').addEventListener('change',e=>{ postAutoOff=false; if(e.target.checked){ FX.tier=3; tierSlowPx.fill(Infinity,1); } });

/* ---------- loop ---------- */
// At most FPS_MAX frames a second. On a faster screen (144 or 240 Hz) every frame would repaint the whole picture, bloom and all,
// up to four times as often as at 60 Hz for little to see, and every per-frame budget (the computer's thinking, the next sky's
// build) would fill most of a frame. So the loop skips the vsyncs that come too soon: at 240 Hz every other one, at 144 none
// (skipping there would judder). vsyncMs: the screen's own frame time: the low quartile of each VSYNC_N steps between vsyncs, and
// the smallest of the last VSYNC_KEEP of those (several seconds). Late frames only ever run long, so a slow stretch doesn't pass
// for a slower screen. Moved to a faster screen it follows at once, to a slower one after those seconds (meanwhile it only
// skips no vsyncs, as it should there anyway)
const FPS_MAX=120, VSYNC_N=31, VSYNC_KEEP=16;
let last=0, rafLast=0, vsyncMs=1000/60; const rafSteps=[], rafLows=[];
// the time between drawn frames the loop aims for: the fewest vsyncs that come to 1/FPS_MAX s (less half a vsync of slack)
const frameGoal=()=>vsyncMs*Math.max(1,Math.ceil((1000/FPS_MAX-vsyncMs/2)/vsyncMs));
// The next frame is asked for first, so an error thrown in this one (it still shows in the console) can't stop the game for good
function loop(ts){
  requestAnimationFrame(loop);
  const step=ts-rafLast; rafLast=ts;
  if(step>0&&step<50){ rafSteps.push(step); if(rafSteps.length>=VSYNC_N){ rafLows.push(rafSteps.sort((a,b)=>a-b)[VSYNC_N>>2]); rafSteps.length=0;
    if(rafLows.length>VSYNC_KEEP) rafLows.shift(); vsyncMs=Math.min(...rafLows); } }
  if(ts-last<1000/FPS_MAX-vsyncMs/2) return; // too soon at this screen's rate
  const ms=ts-last;
  let dt=Math.min(0.05,ms/1000)||0; last=ts;
  const rdt=dt, live=playing()&&!paused; let frozen=false; // rdt: the wall clock's step, for the camera
  if(live&&hitStopT>0){ hitStopT-=dt; frozen=true; } // hit-stop: the game holds still, the camera still punches (viewport.js)
  if(live&&killCam){ killCam.t-=dt; if(killCam.t<=0||phase==='over') killCam=null; else dt*=KILL_SLOW; } // kill cam: slow motion
  if(slowT>0&&!paused){ slowT-=dt; dt*=0.4; }
  if(playing()&&paused){ if(pauseRedraw){ pauseRedraw=false; render(); } } // frozen: only a resize redraws (match.js)
  else if(playing()){ const t0=performance.now(); if(!frozen) update(dt); const t1=performance.now(); updateCamera(rdt); render(); const t2=performance.now();
    if(phase!=='over') watchPerf(ms,t2-t0); recFrame(ts,ms,t1-t0,t2-t1); } // (the performance recorder: perf.js)
  else if(resultShown()) tickResult(dt); // the results picture's smoke (menu.js); nothing to draw behind the menu
  else tickGallery(dt); // the gallery's vehicles driving on the spot (menu.js)
}

resize();
drawPreviews();
idleArtTops(); // the tags' art heights, measured while the menu is up (vehicles.js)
requestAnimationFrame(loop);
