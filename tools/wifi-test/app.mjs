// The game as the Android app shows it (app.js, and the app's bits of wifi.js, lobby.js and match.js): tabs with a stand-in for the
// app's CraterApp bridge, which notes what the page tells it. No full screen button; the wifi box offers Host and play and Join a
// host, not Host only; Back closes the box and is left to the app on the menu; hosting tells the app it's linked. Then a second
// "phone" joins by scanning the host's code with its camera (a canvas, as in direct.mjs), and opens the host's game in place of its
// own, linked at once. A page that isn't in the app keeps the computer's box. RELAY=java runs it on the app's relay, as on the phone.
import {startRelay,browser,check,finish,noErrors,relayBase,PHONE,LAPTOP} from './harness.mjs';
const appInit=`window.__links=[]; window.CraterApp={linked:(on,host)=>{ window.__links.push([on,host]); }};`;
const camInit=`(()=>{ const cv=document.createElement('canvas'); cv.width=640; cv.height=480; const g=cv.getContext('2d');
  g.fillStyle='#777'; g.fillRect(0,0,640,480);
  window.__show=src=>new Promise(r=>{ const im=new Image(); im.onload=()=>{ g.fillStyle='#fff'; g.fillRect(0,0,640,480); g.drawImage(im,140,60,360,360); r(true); }; im.src=src; });
  setInterval(()=>{ const d=g.getImageData(0,0,1,1); g.putImageData(d,0,0); },100);
  if(!navigator.mediaDevices) Object.defineProperty(navigator,'mediaDevices',{value:{}});
  navigator.mediaDevices.getUserMedia=async()=>cv.captureStream(10); })();`;
await startRelay();
const br=await browser();
const H=await br.tab(relayBase,PHONE,appInit+camInit);
check(await H.ev('inApp')===true&&await H.ev("$('#fsBtn').classList.contains('hidden')"),'in the app: no full screen button');
await H.ev("$('#wifiBtn').click(); true");
check(await H.ev("$('#wifiServer').textContent==='Host and play'&&$('#wifiServe').hidden&&!$('#wifiJoinHost').hidden&&$('#wifiServerHead').textContent==='From this phone'"),
  'the wifi box: Host and play, Join a host, no Host only');
check(await H.ev('appBack()')===true&&await H.ev("$('#wifiBox').classList.contains('hidden')"),'Back closes the box');
check(await H.ev('appBack()')===false,'Back on the menu with nothing open is the app\'s');
await H.ev("$('#wifiBtn').click(); $('#wifiServer').click(); true");
check(await H.until("net.state==='open'&&net.role==='host'"),'Host and play: this phone hosts');
check(await H.until("JSON.stringify(__links.at(-1))==='[true,true]'"),'and tells the app, which keeps it running');
const urls=await H.ev('net.urls');
if(!urls.length) check(true,'(no network here: the join by camera is skipped)');
else {
  check(await H.until("!$('#netQR').hidden"),'the bar shows its code: '+urls[0]+'?wifi');
  const G=await br.tab(relayBase,PHONE,appInit+camInit);
  await G.ev("$('#wifiBtn').click(); $('#wifiJoinHost').click(); true");
  check(await G.until("!$('#wifiScan').hidden&&!!$('#wifiCam').srcObject"),'Join a host: the camera is on');
  await G.ev("__show('"+await H.ev("$('#netQR').toDataURL()")+"')");
  check(await G.until("location.href.startsWith("+JSON.stringify(urls[0])+")&&typeof net==='object'&&net.state==='open'&&net.role==='guest'",20000),
    'the host\'s code read: its game opened in place of this one, and linked as the guest');
  check(await G.until("JSON.stringify(__links.at(-1))==='[true,false]'"),'that page tells the app it\'s linked too');
  check(await H.until("lobby.peerLinked&&$('#netTitle').textContent==='Linked with Player 2'"),'the host is linked with Player 2');
  await G.ev("$('#netOff').click(); true");
  check(await G.until("JSON.stringify(__links.at(-1))==='[false,false]'"),'Disconnect: the app is told the link is over');
}
const C=await br.tab(relayBase,LAPTOP);
await C.ev("$('#wifiBtn').click(); true");
check(await C.ev("!inApp&&$('#wifiServer').textContent==='Link this device'&&!$('#wifiServe').hidden&&$('#wifiJoinHost').hidden&&$('#wifiServerHead').textContent==='Through a computer'"),
  'not in the app: the computer\'s box as before');
noErrors(br);
finish();
