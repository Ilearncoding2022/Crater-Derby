// Shared by the wifi play tests (tools/test-wifi.mjs runs them all): the relay (tools/serve.js) on a port of the test's own, headless
// Chrome driven over its DevTools protocol (plain Node, no packages), tabs on it shaped like a laptop or a phone, and a driver that
// steps the game in a tab by hand. Each test takes its port as its first argument.
import {spawn} from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const GAME=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
export const PORT=+(process.argv[2]||8790);
// relayURL: the address the host's code holds (?wifi: the page links at once); relayBase: the game from the relay, linking only
// when asked (Play over wifi)
export const relayBase=`http://127.0.0.1:${PORT}/`, relayURL=relayBase+'?wifi', fileURL=pathToFileURL(path.join(GAME,'Crater Derby.html')).href;
export const QUICK=!!process.env.WIFI_QUICK;
// [width, height, device pixels per css pixel, a phone]
export const LAPTOP=[1600,1000,1], PHONE=[844,390,2,true], PORTRAIT=[390,844,2,true];
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;
export const check=(ok,what)=>{ console.log((ok?'ok   ':'FAIL ')+what); if(!ok) fails++; return ok; };
const children=[];
process.on('exit',()=>{ for(const c of children) try{ c.kill(); }catch(e){} });
export function finish(){ console.log(fails?fails+' FAILED':'all passed'); process.exit(fails?1:0); }

// Chrome, or another Chromium browser: CHROME if set, else the usual places
export function chromePath(){
  const L=process.env.LOCALAPPDATA||'', P=process.env.PROGRAMFILES||'C:/Program Files', P86=process.env['PROGRAMFILES(X86)']||'C:/Program Files (x86)';
  const all=[process.env.CHROME, P+'/Google/Chrome/Application/chrome.exe', P86+'/Google/Chrome/Application/chrome.exe', L+'/Google/Chrome/Application/chrome.exe',
    P+'/BraveSoftware/Brave-Browser/Application/brave.exe', L+'/BraveSoftware/Brave-Browser/Application/brave.exe', P86+'/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const c=all.find(p=>p&&fs.existsSync(p)); if(!c) throw new Error('No Chrome found: set CHROME to the browser\'s path'); return c;
}
// Java for the app's relay: JAVA if set, else JAVA_HOME's, the one Android's tools put in, or java on the path
export function javaPath(){
  const exe=process.platform==='win32'?'java.exe':'java', L=process.env.LOCALAPPDATA||'';
  const all=[process.env.JAVA, process.env.JAVA_HOME&&path.join(process.env.JAVA_HOME,'bin',exe), L&&path.join(L,'Android','jdk-21','bin',exe)];
  return all.find(p=>p&&fs.existsSync(p))||'java';
}
// the relay on PORT (env: its settings, e.g. SEAT_HOLD_MS); fails if that port is taken (the relay would move to another). RELAY=java:
// the app's relay (android/.../Relay.java, run by Java from its source) in place of tools/serve.js
export const RELAY_JAVA=path.join(GAME,'android','app','src','main','java','com','craterderby','app','Relay.java');
export function startRelay(env={}){
  const cmd=process.env.RELAY==='java'?[javaPath(),[RELAY_JAVA,String(PORT)]]:[process.execPath,[path.join(GAME,'tools','serve.js'),String(PORT)]];
  return new Promise((res,rej)=>{ const p=spawn(cmd[0],cmd[1],{cwd:GAME,env:{...process.env,...env}}); children.push(p);
    let out=''; p.stdout.on('data',d=>{ out+=d; if(!out.includes('Ctrl+C')) return; const m=out.match(/localhost:(\d+)/);
      if(m&&+m[1]!==PORT){ p.kill(); rej(new Error('port '+PORT+' is taken')); } else res(p); });
    p.on('exit',c=>{ if(!out.includes('Ctrl+C')) rej(new Error('the relay did not start: '+out)); }); });
}
// headless Chrome. Timers in background tabs are left at full speed (Chrome slows them to as little as once a minute, so a tab
// in the background would take that long to reconnect: on a real device the page is in front, or the match is paused)
export async function browser(){
  const chrome=spawn(chromePath(),['--headless=new','--remote-debugging-port=0','--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-features=IntensiveWakeUpThrottling','--window-size=1600,1000',
    '--user-data-dir='+path.join(os.tmpdir(),'crater-derby-test-'+process.pid+'-'+Date.now()),'about:blank']); children.push(chrome);
  const wsUrl=await new Promise((res,rej)=>{ chrome.stderr.on('data',d=>{ const m=String(d).match(/ws:\/\/\S+/); if(m) res(m[0]); }); chrome.on('exit',()=>rej(new Error('Chrome exited'))); });
  const B=new WebSocket(wsUrl); await new Promise(r=>B.onopen=r);
  let id=0; const pend=new Map(), errs=[];
  B.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m); pend.delete(m.id); }
    if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text); };
  const cmd=(method,params={},sessionId)=>new Promise(r=>{ const i=++id; pend.set(i,r); B.send(JSON.stringify({id:i,method,params,sessionId})); });
  // a tab at url, size [w,h,dpr,mobile], with init run before the page's own scripts on every load
  async function tab(url,size,init){
    const {result:{targetId}}=await cmd('Target.createTarget',{url:'about:blank'});
    const {result:{sessionId}}=await cmd('Target.attachToTarget',{targetId,flatten:true});
    await cmd('Runtime.enable',{},sessionId); await cmd('Page.enable',{},sessionId);
    if(init) await cmd('Page.addScriptToEvaluateOnNewDocument',{source:init},sessionId);
    if(size) await cmd('Emulation.setDeviceMetricsOverride',{width:size[0],height:size[1],deviceScaleFactor:size[2]||1,mobile:!!size[3]},sessionId);
    const T={sessionId,
      ev:async expr=>{ const r=await cmd('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true},sessionId);
        if(r.result.exceptionDetails) throw new Error(expr.slice(0,80)+' -> '+(r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text)); return r.result.result.value; },
      go:async u=>{ await cmd('Page.navigate',{url:u},sessionId); for(let i=0;i<150;i++){ await sleep(100); try{ if(await T.ev("typeof newMatch==='function'&&document.readyState==='complete'")) return; }catch(e){} } throw new Error('page did not load: '+u); },
      until:async(expr,ms=8000)=>{ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await T.ev(expr)) return true; }catch(e){} await sleep(100); } return false; },
      front:()=>cmd('Page.bringToFront',{},sessionId),
      shot:async file=>{ await T.front(); const r=await cmd('Page.captureScreenshot',{format:'png'},sessionId); fs.writeFileSync(file,Buffer.from(r.result.data,'base64')); }};
    await T.go(url); return T;
  }
  return {tab, errs, kill:()=>chrome.kill()};
}
export const noErrors=br=>check(br.errs.length===0,'no page errors'+(br.errs.length?': '+br.errs.slice(0,3).join(' | '):''));

// before a page's own scripts: Math.random seeded (a different seed in each tab, so anything in the match that still drew from it
// would show as the two tabs going apart) and the frame loop stopped (the test steps the game itself: drive below)
export const steppedInit=seed=>`(()=>{ let s=${seed}; Math.random=()=>{ s=(s*16807)%2147483647; return (s-1)/2147483646; }; window.requestAnimationFrame=()=>0; })();`;
// in the page: __drive(dt,n) steps n frames of dt seconds, until paused or over, and returns the phase. The loading screen is skipped
// (its last step waits on the GPU). A vehicle a person would play here plays itself: it drives one way or the other for a while (or
// not), then fires a shot that depends on the turn. The computer's charge runs on the wall clock, and these bursts of frames take
// almost none, so its charge is moved on with the game's time too
export const DRIVER=`(()=>{ if(window.__drive) return true;
  let S={turn:-1};
  window.__drive=(dt,n)=>{ for(let i=0;i<n;i++){ if(!playing()||paused) break; if(phase==='loading'){ loadJob=null; loadWait=null; }
      const p=players[cur];
      if(phase==='aim'&&p&&!p.isAI&&!p.remote){ if(S.turn!==turnNo) S={turn:turnNo,t:0,dir:turnNo%3-1,D:Math.round(((turnNo*13)%40)/dt/60),fired:false}; S.t++;
        if(S.t<=S.D&&S.dir){ holds.left=S.dir<0; holds.right=S.dir>0; }
        else { holds.left=holds.right=false; if(S.t>S.D+3&&!S.fired){ S.fired=true; let w=turnNo%3; if(!armOK(p,w)) w=0; switchArm(p,w);
          const [mn,mx]=aimRange(p.type,armOf(p)); p.angle=mn+(mx-mn)*((turnNo*0.37)%1); fire(p,30+(turnNo*41)%65); } } }
      if(charging&&ai&&ai.charging) chargeStart-=dt*1000;
      if(window.__beforeStep) __beforeStep(); update(dt); if(window.__afterStep) __afterStep();
      if(phase==='over') break; }
    return phase; };
  return true; })()`;
