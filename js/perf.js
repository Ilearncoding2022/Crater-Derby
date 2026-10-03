// Performance recorder: a corner readout of the frame rate and its hitches, and a report to save. ` (backquote) turns it on and
// off, or open the game with ?perf in its address. While it's on, every frame drawn in a match is logged: the time since the last
// one, the game's own time in update and render, and what happened in it (the hooks below). A hitch is a frame that came at least
// one frame late (HITCH_K times the loop's frame goal, main.js), put down to its likely cause:
//   game code: the frame before it spent most of a frame in the game's own update and render (the slowest hook in it named)
//   main thread: the browser's own report of a long frame or task, with the script it blames, mostly not the game's frame
//   GPU or browser: neither; the time went to painting (the GPU), the compositor or the system. The hooks in the frames either
//     side say what was being drawn (a terrain repaint, a sky built, a canvas resized...)
// Save report writes it all to a JSON file: the screen, the browser's GPU, the match, a summary, every hitch and the frame log.
'use strict';

// BIG_MS: a hitch this long is a visible stutter (under 30 fps for a moment), whatever the screen's rate
// REC_RECENT: a hitch lists the events of this many ms before it (a time-of-day step's repaints land a few frames after it)
const HITCH_K=1.7, BIG_MS=33, REC_MAX=150000, REC_SHOW_MS=250, WORK_MIN=0.5, REC_RECENT=500; // frames kept (20 minutes at 120 fps); readout refresh; see REC_WORK
// hooks: game functions timed while recording, by the name a report gives them. Work is noted in a frame when it took WORK_MIN ms
// or more there; an event, every time it happens
const REC_WORK={paintTile:'terrain repaint', paintSoil:'soil repaint', buildGeo:'terrain outline', backSet:'sky', backPrep:'sky build (spread)',
  thinkAI:'AI thinking', artTopsAt:'tag art measure', drawSprite:'vehicle pictures'};
const REC_EVENT={newMatch:'match start', nextTurn:'turn change', fire:'shot fired', impact:'impact', explode:'blast', carve:'crater',
  hitStop:'hit-stop', startKillCam:'kill cam', gameOver:'match over', setTime:'time-of-day step', resize:'resize'};
const recNow=performance.now.bind(performance); // the wall clock (the menu's films swap performance.now for their own: demo.js)
// frames: [t, ms since the last (null after a gap), update ms, render ms, phase, matchT, hooks [[name, ms, calls]] or 0], t from t0
const rec={on:false, hooked:false, t0:0, lastTs:-1, gap:true, frames:[], hitches:[], events:[], heap:[], loaf:[], cur:{}, q:'',
  box:null, shownAt:0, heapAt:0, battery:null};

// what happened in this frame: a hook's time and calls (ms 0 for something only counted)
function recNote(name,ms,ev){ if(!rec.on||!playing()) return; const c=rec.cur[name]||(rec.cur[name]=[0,0,ev]); c[0]+=ms; c[1]++; }
function recHook(){
  if(rec.hooked) return; rec.hooked=true;
  const wrap=(n,name,ev)=>{ const f=window[n]; if(typeof f!=='function') return;
    window[n]=function(){ if(!rec.on) return f.apply(this,arguments); const a=recNow(); try{ return f.apply(this,arguments); } finally{ recNote(name,recNow()-a,ev); } }; };
  for(const n in REC_WORK) wrap(n,REC_WORK[n],false);
  for(const n in REC_EVENT) wrap(n,REC_EVENT[n],true);
  // a canvas given a new size gets new pixels (new GPU memory), often a stall of its own; a new one's first size counts too
  for(const k of ['width','height']){ const D=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,k);
    Object.defineProperty(HTMLCanvasElement.prototype,k,{configurable:true, enumerable:D.enumerable, get:D.get,
      set(v){ if(rec.on&&(v>>>0)!==D.get.call(this)) recNote('canvas made or resized',0,true); D.set.call(this,v); }}); }
  window.addEventListener('resize',()=>recNote('window resized',0,true));
  document.addEventListener('visibilitychange',()=>{ rec.gap=true; if(rec.on) rec.events.push({t:+(recNow()-rec.t0).toFixed(1), what:document.hidden?'tab hidden':'tab shown'}); });
  // the browser's own long frames (with the scripts it blames), or long tasks where it has none
  const keep=e=>{ if(!rec.on||rec.loaf.length>=20000) return; const s=(e.scripts||[]).slice().sort((a,b)=>b.duration-a.duration).slice(0,3);
    rec.loaf.push({t:+(e.startTime-rec.t0).toFixed(1), ms:Math.round(e.duration), block:Math.round(e.blockingDuration||0),
      render:e.renderStart?Math.round(e.startTime+e.duration-e.renderStart):0,
      scripts:s.map(x=>({ms:Math.round(x.duration), by:x.invoker||'', fn:x.sourceFunctionName||'', at:(x.sourceURL||'').split('/').pop()+(x.sourceCharPosition>=0?':'+x.sourceCharPosition:'')}))}); };
  try{ new PerformanceObserver(l=>l.getEntries().forEach(keep)).observe({type:'long-animation-frame'}); }
  catch(e){ try{ new PerformanceObserver(l=>l.getEntries().forEach(keep)).observe({type:'longtask'}); } catch(e2){} }
  try{ navigator.getBattery().then(b=>{ rec.battery=b; }).catch(()=>{}); } catch(e){}
}

// one drawn frame of a match (main.js): ts its time, ms since the last drawn frame, upd and render its time in the game's code
function recFrame(ts,ms,upd,ren){
  if(!rec.on) return;
  const goal=frameGoal(), cont=!rec.gap&&Math.abs(ts-ms-rec.lastTs)<0.01; rec.lastTs=ts; rec.gap=false; // (a pause or the menu came between)
  const hooks=Object.entries(rec.cur).filter(([,[ms,,ev]])=>ev||ms>=WORK_MIN).map(([n,[ms,k]])=>[n,+ms.toFixed(2),k]); rec.cur={};
  const t=+(ts-rec.t0).toFixed(1), f=[t,cont?+ms.toFixed(2):null,+upd.toFixed(2),+ren.toFixed(2),phase,+matchT.toFixed(2),hooks.length?hooks:0];
  for(const [n,,k,] of hooks) if(REC_EVENT_NAMES.has(n)) rec.events.push({t,matchT:f[5],what:n,n:k});
  const q=`${canvas.width}x${canvas.height}, post ${FX.post?'tier '+FX.tier:'off'}`; // the quality steps (main.js) show here
  if(q!==rec.q){ if(rec.q) rec.events.push({t,matchT:f[5],what:'quality',was:rec.q,now:q}); rec.q=q; }
  const prev=rec.frames[rec.frames.length-1];
  rec.frames.push(f); if(rec.frames.length>REC_MAX) rec.frames.splice(0,10000);
  if(cont&&ms>goal*HITCH_K&&rec.hitches.length<20000){ const js=prev?prev[2]+prev[3]:0;
    const recent=new Set(); for(let i=rec.events.length-1;i>=0&&rec.events[i].t>t-REC_RECENT;i--) recent.add(rec.events[i].what);
    const h={t, matchT:f[5], phase, ms:+ms.toFixed(1), dropped:Math.max(1,Math.round(ms/goal)-1), js:+js.toFixed(1), before:prev?prev[6]||[]:[], at:hooks, recent:[...recent]};
    if(js>=goal*0.75){ const top=h.before.filter(x=>!REC_EVENT_NAMES.has(x[0])).sort((a,b)=>b[1]-a[1])[0]; h.cause='game code'; h.what=top?top[0]:prev[2]>prev[3]?'update':'render'; }
    rec.hitches.push(h); }
  if(ts-rec.heapAt>1000){ rec.heapAt=ts; const m=performance.memory; if(m) rec.heap.push([t,Math.round(m.usedJSHeapSize/1048576)]); }
  if(ts-rec.shownAt>REC_SHOW_MS){ rec.shownAt=ts; recShow(); }
}
const REC_EVENT_NAMES=new Set([...Object.values(REC_EVENT),'canvas made or resized','window resized']);

// a hitch's cause, once the browser's reports of long frames are in (they come a little after the frame)
function recCause(h){
  if(h.cause==='game code') return h;
  const a=h.t-h.ms, L=rec.loaf.filter(e=>e.t<h.t&&e.t+e.ms>a); h.loaf=L.slice(0,3);
  // the browser's long frame, less the game's own frame callback: other scripts, or its own work (style, layout, garbage collection)
  const other=L.reduce((s,e)=>s+Math.max(e.block,e.ms-e.scripts.filter(x=>x.by==='FrameRequestCallback').reduce((u,x)=>u+x.ms,0)-e.render),0);
  h.cause=other>=frameGoal()?'main thread':'GPU or browser';
  if(h.cause==='main thread'){ const s=L.flatMap(e=>e.scripts).filter(x=>x.by!=='FrameRequestCallback').sort((x,y)=>y.ms-x.ms)[0]; h.what=s?(s.fn||s.by)+(s.at?' ('+s.at+')':''):'browser work (style, layout or garbage collection)'; }
  else { const near=[...h.before,...h.at].map(x=>x[0]).concat(h.recent||[]); h.what=near.length?'after: '+[...new Set(near)].join(', '):'nothing of the game\'s ran'; }
  return h;
}

/* ---------- readout ---------- */
function recShow(){
  const b=rec.box; if(!b||!rec.on) return;
  const goal=frameGoal(), now=rec.frames.length?rec.frames[rec.frames.length-1][0]:0, F=[]; // the last second's frames
  for(let i=rec.frames.length-1;i>=0&&rec.frames[i][0]>now-1000;i--) F.push(rec.frames[i]);
  const iv=F.map(f=>f[1]).filter(x=>x!==null), js=F.map(f=>f[2]+f[3]), avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
  const last=rec.hitches.length?recCause(rec.hitches[rec.hitches.length-1]):null, secs=Math.floor(now/1000);
  b.querySelector('.txt').innerHTML=
    `<b>● REC</b> ${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')} · ${iv.length?Math.round(1000/avg(iv)):'–'} fps · goal ${goal.toFixed(1)} ms (${Math.round(1000/vsyncMs)} Hz screen)<br>`+
    `frame ${avg(iv).toFixed(1)} ms avg, ${iv.length?Math.max(...iv).toFixed(1):'–'} worst · game code ${avg(js).toFixed(1)} ms<br>`+
    `hitches ${rec.hitches.length} (${rec.hitches.filter(h=>h.ms>=BIG_MS).length} of ${BIG_MS}+ ms)${last?` · last ${last.ms} ms at ${fmtClock(last.matchT)}: ${last.cause}, ${esc(last.what)}`:''}`;
  // the last REC_GRAPH frames' times, with lines at the goal and at a hitch
  const c=b.querySelector('canvas'), x=c.getContext('2d'), W=c.width, H=c.height, top=goal*4, y=v=>H-Math.min(1,v/top)*H;
  x.clearRect(0,0,W,H); x.fillStyle='rgba(255,255,255,.08)'; x.fillRect(0,0,W,H);
  x.fillStyle='rgba(120,220,140,.5)'; x.fillRect(0,y(goal),W,1); x.fillStyle='rgba(255,120,90,.6)'; x.fillRect(0,y(goal*HITCH_K),W,1);
  const n=Math.min(REC_GRAPH,rec.frames.length), bw=W/REC_GRAPH;
  for(let i=0;i<n;i++){ const f=rec.frames[rec.frames.length-n+i], v=f[1]; if(v===null) continue;
    x.fillStyle=v>goal*HITCH_K?'#ff7a5a':'#9fd8ff'; x.fillRect(i*bw,y(v),Math.max(1,bw-0.5),H-y(v)); }
}
const REC_GRAPH=240;
const fmtClock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
function recBox(){
  const b=document.createElement('div'); b.id='perf';
  b.innerHTML='<canvas width="480" height="64"></canvas><div class="txt"></div><div class="btns"><button data-a="save">Save report</button><button data-a="clear">Clear</button><button data-a="off" aria-label="Turn the recorder off (`)" title="Turn the recorder off (`)">×</button></div>';
  b.addEventListener('pointerdown',e=>e.stopPropagation()); // not a pan of the battlefield, nor a skipped kill cam
  b.addEventListener('click',e=>{ const a=e.target.closest('button'); if(!a) return; a.blur();
    if(a.dataset.a==='save') recSave(); else if(a.dataset.a==='clear') recClear(); else recToggle(false); });
  $('#stage').appendChild(b); return b;
}
function recClear(){ Object.assign(rec,{t0:recNow(), frames:[], hitches:[], events:[], heap:[], loaf:[], cur:{}, gap:true, q:''}); recShow(); }
function recToggle(on=!rec.on){
  if(on===rec.on) return; rec.on=on;
  if(on){ recHook(); if(!rec.frames.length) rec.t0=recNow(); rec.gap=true; rec.box=rec.box||recBox(); rec.box.hidden=false; recShow(); }
  else if(rec.box) rec.box.hidden=true;
}
window.addEventListener('keydown',e=>{ if(e.code==='Backquote'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!(e.target.closest&&e.target.closest('input,textarea,[contenteditable]'))){ e.preventDefault(); recToggle(); } });

/* ---------- report ---------- */
const pct=(a,p)=>{ if(!a.length) return null; const s=a.slice().sort((x,y)=>x-y); return +s[Math.min(s.length-1,Math.floor(s.length*p))].toFixed(2); };
function gpuName(){ // the browser's GPU, as WebGL names it (some browsers blur it)
  try{ const gl=document.createElement('canvas').getContext('webgl'); if(!gl) return 'no WebGL';
    const d=gl.getExtension('WEBGL_debug_renderer_info'), r=d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    const lose=gl.getExtension('WEBGL_lose_context'); if(lose) lose.loseContext(); return r; } catch(e){ return 'unknown'; }
}
function recReport(){
  const F=rec.frames, iv=F.map(f=>f[1]).filter(x=>x!==null), js=F.map(f=>f[2]+f[3]), H=rec.hitches.map(recCause), goal=frameGoal();
  const secs=iv.reduce((s,x)=>s+x,0)/1000, count=(a,k)=>a.reduce((m,x)=>(m[k(x)]=(m[k(x)]||0)+1,m),{});
  // how much likelier a hitch is with each hook in the frames either side of it than in any frame (lift > 1: goes with hitches)
  const seen={}; F.forEach(f=>{ if(f[6]) for(const [n] of f[6]) seen[n]=(seen[n]||0)+1; });
  const withH={}; H.forEach(h=>{ for(const n of new Set([...h.before,...h.at].map(x=>x[0]))) withH[n]=(withH[n]||0)+1; });
  const hooks=Object.keys(withH).map(n=>({hook:n, hitches:withH[n], frames:seen[n]||0, lift:+((withH[n]/Math.max(1,H.length))/Math.max(1e-9,(seen[n]||0)/Math.max(1,F.length))/2).toFixed(1)})).sort((a,b)=>b.hitches-a.hitches);
  const causes=count(H,h=>h.cause), big=H.filter(h=>h.ms>=BIG_MS), lines=[
    `${F.length} frames over ${secs.toFixed(0)} s: ${(iv.length/Math.max(secs,1e-9)).toFixed(0)} fps against a goal of ${(1000/goal).toFixed(0)} (${Math.round(1000/vsyncMs)} Hz screen)`,
    `frame time ${pct(iv,0.5)} ms median, ${pct(iv,0.99)} ms 99th percentile, ${pct(iv,1)} ms worst; the game's own code ${pct(js,0.5)} ms median, ${pct(js,0.99)} ms 99th`,
    `${H.length} hitches (${(H.length/Math.max(secs/60,1e-9)).toFixed(1)} a minute): `+Object.entries(causes).map(([k,v])=>v+' '+k).join(', '),
    `${big.length} of them ${BIG_MS} ms or more (a visible stutter): `+Object.entries(count(big,h=>h.cause)).map(([k,v])=>v+' '+k).join(', '),
    ...hooks.slice(0,6).map(x=>`  ${x.hook}: in ${x.hitches} hitches, ${x.frames} frames (lift ${x.lift})`)];
  const b=rec.battery, env={browser:navigator.userAgent, gpu:gpuName(), cores:navigator.hardwareConcurrency, memoryGB:navigator.deviceMemory,
    battery:b?{charging:b.charging,level:b.level}:null, screen:{w:screen.width,h:screen.height,dpr:devicePixelRatio,hz:Math.round(1000/vsyncMs)},
    frame:{vsyncMs:+vsyncMs.toFixed(2), goalMs:+goal.toFixed(2), fpsMax:FPS_MAX, hitchMs:+(goal*HITCH_K).toFixed(1)},
    canvas:{w:canvas.width,h:canvas.height,maxPx:maxCanvasPx}, post:FX.post?FX.tier:0, reducedMotion:reduceMotion};
  const game={version:($('.ver')||{}).textContent||'', teams:setup.teams, teamSize:setup.teamSize, map:{...setup.map},
    world:ground?{w:WORLD_W, h:Math.round(worldH), layout:terra.layout, float:terra.float, biome:SCENE.biome.label}:null, vehicles:players.map(q=>q.type)};
  return {report:'Crater Derby performance recording', saved:new Date().toISOString(), summary:lines, env, game,
    stats:{frames:F.length, seconds:+secs.toFixed(1), frameMs:{p50:pct(iv,0.5),p90:pct(iv,0.9),p99:pct(iv,0.99),max:pct(iv,1)}, gameMs:{p50:pct(js,0.5),p99:pct(js,0.99),max:pct(js,1)},
      hitches:H.length, causes, dropped:count(H,h=>h.dropped>=4?'4+':String(h.dropped)), hooks},
    hitches:H, events:rec.events, heapMB:rec.heap, longFrames:rec.loaf,
    frames:{cols:['t','ms','updateMs','renderMs','phase','matchT','hooks'], rows:F}};
}
function recSave(){
  const R=recReport(), d=new Date(), p=n=>String(n).padStart(2,'0');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(R)],{type:'application/json'}));
  a.download=`crater-derby-perf-${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
// ?perf in the address: on from the start (once every script has run: the loop's frame goal is main.js's)
if(/[?&]perf\b/.test(location.search)) document.addEventListener('DOMContentLoaded',()=>recToggle(true));
