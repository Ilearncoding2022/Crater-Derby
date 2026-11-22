// The Play over wifi box, from the button under Start match: two ways to link two devices. Through a computer: the relay
// (tools/serve.js, started by Play Crater Derby.bat) serves the game, and the other device only scans the code the bar then shows
// (or, Host only, this device runs the match and shows it, and two others scan the code and play: lobby.js); on a page the relay
// didn't serve, the card says how to start it. Direct, by camera: no server, the game file open on both. The
// host shows its invitation as a QR code and watches its camera for the guest's answer; the guest scans the invitation, then shows
// its answer (rtc.js makes and reads the codes). The camera is read with the browser's BarcodeDetector where it has one, else
// with jsQR. Once linked the box closes and the bar over the teams takes over (lobby.js). Link again (the bar, the pause menu)
// opens it straight into the same side's half of the direct link. In the app (app.js) the phone is the relay: its first card hosts
// from this phone, or scans another host's code and opens that device's game in place of its own (Join a host); no Host only.
'use strict';

const SCAN_MS=150, SCAN_PX=800, RTC_LINK_MS=20000; // a look at the camera every SCAN_MS, at most SCAN_PX across; how long the host waits for the link once it has the answer
const scan={stream:null, timer:0, det:null, cv:null, on:null, ok:null, busy:false};
const wifi={view:'pick', role:null, timer:0, run:0}; // run: counts flows started, so a cancelled one's late results are dropped

/* ---------- the camera ---------- */
const camOK=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);
// the camera on, onCode called once with the first code seen that ok takes (a direct link's, unless given); throws, saying why, if
// there's no camera to use
async function camStart(onCode,ok=t=>t.startsWith(RTC_TAG)){
  camStop();
  if(!camOK()) throw new Error(window.isSecureContext===false?'This page can’t use the camera: it was opened from another device’s address. Open the game file on this device instead.':'This browser has no camera to use.');
  let stream;
  try{ stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false}); }
  catch(e){ throw new Error(e&&e.name==='NotAllowedError'?'The camera is blocked. Allow it for this page, then press Back and try again.':'No camera found, or another app is using it.'); }
  const v=$('#wifiCam'); scan.stream=stream; v.srcObject=stream; try{ await v.play(); } catch(e){}
  if(!scan.det&&typeof BarcodeDetector==='function') try{ if((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) scan.det=new BarcodeDetector({formats:['qr_code']}); } catch(e){}
  scan.on=onCode; scan.ok=ok; scanTick();
}
async function scanTick(){
  scan.timer=0; if(!scan.stream||scan.busy) return;
  const v=$('#wifiCam'); let text=null; scan.busy=true;
  try{
    if(v.readyState>=2&&v.videoWidth){
      if(scan.det) text=(await scan.det.detect(v)).map(b=>b.rawValue).find(t=>t&&scan.ok(t))||null;
      else if(typeof jsQR==='function'){
        const k=Math.min(1,SCAN_PX/Math.max(v.videoWidth,v.videoHeight)), w=Math.round(v.videoWidth*k), h=Math.round(v.videoHeight*k);
        if(!scan.cv) scan.cv=document.createElement('canvas'); if(scan.cv.width!==w||scan.cv.height!==h){ scan.cv.width=w; scan.cv.height=h; }
        const g=scan.cv.getContext('2d',{willReadFrequently:true}); g.drawImage(v,0,0,w,h);
        const r=jsQR(g.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'attemptBoth'}); text=r&&r.data;
      }
    }
  } catch(e){}
  scan.busy=false;
  if(!scan.stream) return;
  if(text&&scan.ok(text)&&scan.on){ const fn=scan.on; scan.on=null; fn(text); return; }
  scan.timer=setTimeout(scanTick,SCAN_MS);
}
function camStop(){ clearTimeout(scan.timer); scan.timer=0; scan.on=null; if(scan.stream) scan.stream.getTracks().forEach(t=>t.stop()); scan.stream=null;
  const v=$('#wifiCam'); if(v) v.srcObject=null; }

/* ---------- the box ---------- */
const wifiShown=()=>!$('#wifiBox').classList.contains('hidden');
function wifiView(view){
  wifi.view=view; for(const id of ['wifiPick','wifiSteps','wifiLink']) $('#'+id).hidden=id!=='wifi'+view[0].toUpperCase()+view.slice(1);
  $('#wifiTitle').textContent=view==='link'?(wifi.role==='host'?'Show my code':'Scan a code'):'Play over wifi';
}
function wifiStatus(text,bad){ const p=$('#wifiStatus'); p.textContent=text||''; p.classList.toggle('bad',!!bad); $('#wifiRetry').hidden=!bad; }
// how: 'relink' goes straight to this device's side of the direct link (its role kept); otherwise the two cards
function wifiOpen(how){
  $('#wifiServer').textContent=!net.served?'How to start it':inApp?'Host and play':'Link this device';
  $('#wifiServe').hidden=$('#wifiServeNote').hidden=!net.served||inApp; // (Host only: through the relay alone, and not from a phone)
  $('#wifiJoinHost').hidden=!inApp;
  $('#wifiBox').classList.remove('hidden');
  if(how==='relink'&&net.role) wifiDirect(net.role); else { wifiView('pick'); $('#wifiServer').focus(); }
}
function wifiClose(){
  if(!wifiShown()) return;
  wifi.run++; clearTimeout(wifi.timer); camStop(); if(!rtc.up) rtcDrop(); // (a link half made is dropped)
  $('#wifiBox').classList.add('hidden');
  const b=$('#wifiBtn'); if(onMenu()&&!b.hidden) b.focus();
}
function wifiBack(){ wifi.run++; clearTimeout(wifi.timer); camStop(); if(!rtc.up) rtcDrop(); wifiView('pick'); }
// one side of the direct link: the host's code, then its camera for the answer; the guest's camera, then its code
async function wifiDirect(role){
  const run=++wifi.run, live=()=>run===wifi.run&&wifiShown();
  clearTimeout(wifi.timer); camStop(); wifi.role=role; wifiView('link'); wifiStatus('');
  const show=$('#wifiShow'), cam=$('#wifiScan'), cv=$('#wifiQR');
  show.hidden=true; cam.hidden=true;
  if(!rtcOK()){ wifiStatus('This browser can’t link directly. Use Through a computer instead.',true); return; }
  const fail=e=>{ if(live()&&e.message!=='cancelled'){ camStop(); wifiStatus(e.message||'Something went wrong. Try again.',true); } };
  const showCode=code=>{ drawQR(cv,code,Math.min(280,innerWidth-80)); show.hidden=false; };
  try{
    if(role==='host'){
      wifiStatus('Making the code…'); const code=await rtcInvite(); if(!live()) return;
      showCode(code); $('#wifiShowCap').textContent='1. On the other device: Play over wifi, then Scan a code. Point it at this code.';
      cam.hidden=false; $('#wifiScanCap').textContent='2. Then hold the code it shows up to this camera.'; wifiStatus('');
      const got=async text=>{ if(!live()) return;
        try{ await rtcAccept(text); } catch(e){ wifiStatus(e.message,false); if(live()) await camStart(got).catch(fail); return; }
        camStop(); cam.hidden=true; wifiStatus('Linking…');
        wifi.timer=setTimeout(()=>{ if(live()&&!rtc.up) wifiStatus('The devices couldn’t reach each other. Are both on the same wifi? (A guest network often keeps devices apart.)',true); },RTC_LINK_MS); };
      await camStart(got);
    } else {
      cam.hidden=false; $('#wifiScanCap').textContent='Point the camera at the code on the host’s screen (Play over wifi, then Show my code there).';
      const got=async text=>{ if(!live()) return;
        let code; try{ wifiStatus('Making this device’s code…'); code=await rtcAnswer(text); } catch(e){ if(e.message==='cancelled'||!live()) return; wifiStatus(e.message,false); await camStart(got).catch(fail); return; }
        if(!live()) return; camStop(); cam.hidden=true;
        showCode(code); $('#wifiShowCap').textContent='Now hold this code up to the host’s camera.'; wifiStatus('Waiting for the host to scan it…'); };
      await camStart(got);
    }
  } catch(e){ fail(e); }
}
// in the app: the camera on another host's code (its bar's: an address ending ?wifi), and that device's game opened here, linking at once
async function wifiJoinHost(){
  const run=++wifi.run, live=()=>run===wifi.run&&wifiShown();
  clearTimeout(wifi.timer); camStop(); wifi.role='join'; wifiView('link'); wifiStatus('');
  const cam=$('#wifiScan'); $('#wifiShow').hidden=true; cam.hidden=false;
  $('#wifiScanCap').textContent='Point the camera at the code on the host’s screen (Play over wifi, then Host and play there).';
  try{ await camStart(url=>{ if(!live()) return; camStop(); cam.hidden=true; wifiStatus('Opening the host’s game…'); location.href=url; },t=>/^https?:\/\/[^\s/?#]+\/\?wifi$/.test(t)); }
  catch(e){ if(live()) wifiStatus(e.message,true); }
}
if(inApp){
  $('#wifiServerHead').textContent='From this phone';
  $('#wifiServerNote').textContent='The easiest: this phone hosts, and the other device scans its code with its camera, then plays in its browser (or in this app: Join a host).';
}

// linked: the box has done its job
netOn('seat',()=>{ if(net.via==='rtc') wifiLinked(); });
netOn('peer',m=>{ if(m.on&&net.via==='rtc') wifiLinked(); });
function wifiLinked(){ if(!wifiShown()||wifi.view!=='link') return; clearTimeout(wifi.timer); camStop(); wifiStatus('Linked!'); const run=wifi.run; setTimeout(()=>{ if(run===wifi.run) wifiClose(); },700); }

$('#wifiBtn').addEventListener('click',()=>wifiOpen());
$('#wifiClose').addEventListener('click',wifiClose);
$('#wifiBox').addEventListener('click',e=>{ if(e.target.id==='wifiBox') wifiClose(); });
for(const b of $$('#wifiBox .wifiBack')) b.addEventListener('click',wifiBack);
$('#wifiServer').addEventListener('click',()=>{ if(net.served){ wifiClose(); joinNet(); } else wifiView('steps'); });
$('#wifiServe').addEventListener('click',()=>{ wifiClose(); joinNet(true); });
$('#wifiHost').addEventListener('click',()=>wifiDirect('host'));
$('#wifiJoin').addEventListener('click',()=>wifiDirect('guest'));
$('#wifiJoinHost').addEventListener('click',wifiJoinHost);
$('#wifiRetry').addEventListener('click',()=>{ if(wifi.role==='join') wifiJoinHost(); else wifiDirect(wifi.role); });
$('#pauseRelink').addEventListener('click',()=>wifiOpen('relink'));
window.addEventListener('keydown',e=>{ if(e.key==='Escape'&&wifiShown()){ e.preventDefault(); e.stopImmediatePropagation(); wifiClose(); } },true); // (before the match's own Esc, which pauses)
