// Main loop, adaptive quality and boot. Loaded last.
'use strict';

/* ---------- adaptive quality ---------- */
// When the browser can't keep up (typically when it has fallen back to drawing without the GPU),
// every frame blocks the page and the whole browser stutters. Step quality down until it keeps up:
// first the bloom/grading/grain pass, then fewer canvas pixels. Judged on the median frame so one-off hitches don't count.
const SLOW_FRAME_MS=22, PERF_WINDOW=90, MIN_CANVAS_PX=0.3e6;
let perfWin=[], perfWarm=1;
function resetPerfWatch(){ perfWin=[]; perfWarm=1; } // ignore the first second after a start or change
function watchPerf(ms){
  if(ms>100) return; // tab switch or breakpoint, not rendering cost
  if(perfWarm>0){ perfWarm-=ms/1000; return; }
  perfWin.push(ms); if(perfWin.length<PERF_WINDOW) return;
  const med=perfWin.sort((a,b)=>a-b)[PERF_WINDOW>>1]; perfWin=[];
  if(med<SLOW_FRAME_MS) return;
  if(FX.post){ FX.post=false; $('#fxToggle').checked=false; }
  else if(maxCanvasPx>MIN_CANVAS_PX){ maxCanvasPx=Math.max(MIN_CANVAS_PX,maxCanvasPx*0.6); resize(); }
  else return;
  resetPerfWatch();
}

/* ---------- loop ---------- */
let last=0;
function loop(ts){
  const ms=ts-last;
  let dt=Math.min(0.05,ms/1000)||0; last=ts;
  if(slowT>0){ slowT-=dt; dt*=0.4; }
  if(playing()){ update(dt); updateCamera(dt); render(); if(phase!=='over') watchPerf(ms); } // nothing to draw behind the menu
  requestAnimationFrame(loop);
}

resize();
drawPreviews();
requestAnimationFrame(loop);
