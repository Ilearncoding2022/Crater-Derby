// Main loop, adaptive quality and boot. Loaded last.
'use strict';

/* ---------- adaptive quality ---------- */
// When the browser can't keep up (typically when it has fallen back to drawing without the GPU, or a crowded late game),
// every frame blocks the page and the whole browser stutters. Step quality down until it keeps up: first the grain, then the bloom
// (FX.tier, fx.js), then the rest of the post pass, then fewer canvas pixels. Judged on the median frame so one-off hitches don't count.
// A long run of quick frames steps back up the same way in reverse, but never back to (0.85 of) a budget that was too slow.
const SLOW_FRAME_MS=22, FAST_WORK_MS=11, PERF_WINDOW=90, MIN_CANVAS_PX=0.3e6;
let perfWin=[], workWin=[], perfWarm=1, postAutoOff=false, postSlowPx=Infinity, slowPx=Infinity;
const tierSlowPx=[0,Infinity,Infinity,Infinity]; // the canvas pixels each post tier was too slow at
function resetPerfWatch(){ perfWin=[]; workWin=[]; perfWarm=1; } // ignore the first second after a start or change
// ms: time since the last frame (vsync-bound, so it only shows slowness); work: time spent in update+render (shows headroom)
function watchPerf(ms,work){
  if(ms>100) return; // tab switch or breakpoint, not rendering cost
  if(perfWarm>0){ perfWarm-=ms/1000; return; }
  perfWin.push(ms); workWin.push(work); if(perfWin.length<PERF_WINDOW) return;
  const med=perfWin.sort((a,b)=>a-b)[PERF_WINDOW>>1], wmed=workWin.sort((a,b)=>a-b)[PERF_WINDOW>>1]; perfWin=[]; workWin=[];
  // judge the pixels the canvas really has: once it is at the screen's own resolution, more budget buys nothing
  const cpx=canvas.width*canvas.height, px=Math.min(maxCanvasPx,cpx), capped=cpx>maxCanvasPx*0.95;
  if(med>=SLOW_FRAME_MS){
    slowPx=Math.min(slowPx,px);
    if(FX.post&&FX.tier>1){ tierSlowPx[FX.tier]=Math.min(tierSlowPx[FX.tier],px); FX.tier--; }
    else if(FX.post){ FX.post=false; $('#fxToggle').checked=false; postAutoOff=true; postSlowPx=px; }
    else if(px>MIN_CANVAS_PX){ maxCanvasPx=Math.max(MIN_CANVAS_PX,px*0.6); resize(); }
    else return;
  } else if(wmed<FAST_WORK_MS){
    if(postAutoOff&&px<=postSlowPx*0.85){ FX.post=true; $('#fxToggle').checked=true; postAutoOff=false; }
    else if(FX.post&&FX.tier<3&&px<=tierSlowPx[FX.tier+1]*0.85) FX.tier++;
    else if(capped&&maxCanvasPx<Math.min(MAX_CANVAS_PX,slowPx*0.85)){ maxCanvasPx=Math.min(MAX_CANVAS_PX,slowPx*0.85,maxCanvasPx*1.25); resize(); }
    else return;
  } else return;
  resetPerfWatch();
}
// the player's own choice is never overridden, and ticking the box on asks for all of the pass again
$('#fxToggle').addEventListener('change',e=>{ postAutoOff=false; if(e.target.checked){ FX.tier=3; tierSlowPx.fill(Infinity,1); } });

/* ---------- loop ---------- */
let last=0;
function loop(ts){
  const ms=ts-last;
  let dt=Math.min(0.05,ms/1000)||0; last=ts;
  const rdt=dt, live=playing()&&!paused; let frozen=false; // rdt: the wall clock's step, for the camera
  if(live&&hitStopT>0){ hitStopT-=dt; frozen=true; } // hit-stop: the game holds still, the camera still punches (viewport.js)
  if(live&&killCam){ killCam.t-=dt; if(killCam.t<=0||phase==='over') killCam=null; else dt*=KILL_SLOW; } // kill cam: slow motion
  if(slowT>0&&!paused){ slowT-=dt; dt*=0.4; }
  if(playing()&&paused){ if(pauseRedraw){ pauseRedraw=false; render(); } } // frozen: only a resize redraws (match.js)
  else if(playing()){ const t0=performance.now(); if(!frozen) update(dt); updateCamera(rdt); render(); if(phase!=='over') watchPerf(ms,performance.now()-t0); }
  else if(resultShown()) tickResult(dt); // the results picture's smoke (menu.js); nothing to draw behind the menu
  requestAnimationFrame(loop);
}

resize();
drawPreviews();
requestAnimationFrame(loop);
