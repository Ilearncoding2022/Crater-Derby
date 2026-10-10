// The direct link (rtc.js, wifi.js): two pages opened from disk, linked browser to browser with no relay. Each tab's camera is a
// canvas the test holds the other tab's QR code up to, so the codes go the whole way: drawn, seen by the camera, read (jsQR), and
// linked. Then the codes for every kind of address, a whole linked match, the guest's link dropping mid-match and Link again on
// both, the guest's page reloaded mid-match and linked again from Play over wifi, and Disconnect
import {browser,check,sleep,finish,noErrors,fileURL,LAPTOP,PHONE,steppedInit,DRIVER} from './harness.mjs';
// a camera: a canvas, grey until __show(picture) holds a picture up to it, white round it as on a screen
const camInit=`(()=>{ const cv=document.createElement('canvas'); cv.width=640; cv.height=480; const g=cv.getContext('2d');
  const blank=()=>{ g.fillStyle='#777'; g.fillRect(0,0,640,480); }; blank(); window.__blank=blank;
  window.__show=src=>new Promise(r=>{ const im=new Image(); im.onload=()=>{ g.fillStyle='#fff'; g.fillRect(0,0,640,480); g.drawImage(im,140,60,360,360); r(true); }; im.src=src; });
  setInterval(()=>{ const d=g.getImageData(0,0,1,1); g.putImageData(d,0,0); },100); // (keeps frames coming)
  if(!navigator.mediaDevices) Object.defineProperty(navigator,'mediaDevices',{value:{}});
  navigator.mediaDevices.getUserMedia=async()=>cv.captureStream(10); })();`;
const br=await browser();
const H=await br.tab(fileURL,LAPTOP,steppedInit(31)+camInit), G=await br.tab(fileURL,PHONE,steppedInit(32)+camInit);
for(const T of [H,G]) await T.ev(DRIVER);
const code=T=>T.ev("$('#wifiShow').hidden?'':$('#wifiQR').toDataURL()");

// the codes: every kind of address packed and read back, the longest kept within a QR code
const kinds=await H.ev(`(()=>{ const fp=Array.from({length:32},(_,i)=>(i*7).toString(16).padStart(2,'0')).join(':').toUpperCase();
  const sdp=['a=ice-ufrag:Ab1+','a=ice-pwd:8+6Xd/S/3euRX0zlEFDzgGQs','a=fingerprint:sha-256 '+fp,
    'a=candidate:1 1 udp 2113937151 1b7dff21-659d-40d8-a94c-0cba09988b85.local 50866 typ host generation 0',
    'a=candidate:2 1 UDP 2113937150 192.168.1.23 50867 typ host generation 0',
    'a=candidate:3 1 udp 2113937149 fe80::1c2b:3cff:fe4d:5e6f 50868 typ host generation 0',
    'a=candidate:4 1 tcp 1518280447 192.168.1.23 9 typ host tcptype active generation 0',
    ...[5,6,7,8,9,10].map(i=>'a=candidate:'+i+' 1 udp 2113937140 '+String(i).padStart(8,'0')+'-0000-4000-8000-000000000000.local '+(50000+i)+' typ host generation 0')].join('\\r\\n');
  const c=rtcCode(sdp,true,4660), o=rtcRead(c);
  return JSON.stringify({len:c.length, fits:!!qrMatrix(c), o}); })()`).then(JSON.parse);
check(kinds.o.invite&&kinds.o.sid===4660&&kinds.o.ufrag==='Ab1+'&&kinds.o.pwd==='8+6Xd/S/3euRX0zlEFDzgGQs'&&kinds.o.fp.startsWith('00:07:0E'),'a code keeps the link id, ICE ufrag and password, and the fingerprint');
check(JSON.stringify(kinds.o.cands.slice(0,3))===JSON.stringify([['1b7dff21-659d-40d8-a94c-0cba09988b85.local',50866],['192.168.1.23',50867],['fe80:0:0:0:1c2b:3cff:fe4d:5e6f',50868]]),'mDNS, IPv4 and IPv6 addresses come back, TCP ones left out');
check(kinds.len<=210&&kinds.fits&&kinds.o.cands.length>=4&&kinds.o.cands.length<9,`nine addresses: as many as fit kept (${kinds.o.cands.length}, ${kinds.len} characters, drawable)`);
check(await H.ev("rtcRead('CD1AAAA')===null&&rtcRead('hello')===null&&rtcRead(null)===null"),'anything else isn\'t a code');

// linking through the box: the host shows its code, the guest's camera reads it, and the other way round
async function link(hostWay,guestWay){
  await hostWay(); await guestWay();
  check(await H.until("!$('#wifiShow').hidden",8000)&&await G.until("!$('#wifiScan').hidden&&!!$('#wifiCam').srcObject",8000),'the host shows its code; the guest\'s camera is on');
  await G.ev(`__show('${await code(H)}')`);
  check(await G.until("!$('#wifiShow').hidden",15000),'the guest reads it and shows its answer');
  await G.ev('__blank(); true');
  await H.ev(`__show('${await code(G)}')`);
  const ok=await H.until("net.via==='rtc'&&net.peer",20000)&&await G.until("net.via==='rtc'&&net.peer",20000);
  await H.ev('__blank(); true');
  return ok;
}
const t0=Date.now();
check(await link(()=>H.ev("$('#wifiBtn').click(); $('#wifiHost').click(); true"),()=>G.ev("$('#wifiBtn').click(); $('#wifiJoin').click(); true")),'Play over wifi, Direct: linked by the cameras');
console.log(`      (in ${((Date.now()-t0)/1000).toFixed(1)} s)`);
check(await H.ev("net.role==='host'&&net.state==='open'")&&await G.ev("net.role==='guest'&&net.state==='open'"),'host and guest, as the relay would seat them');
check(await H.until("$('#wifiBox').classList.contains('hidden')&&lobby.peerLinked&&$('#netTitle').textContent==='Linked with Player 2'")&&await G.until("$('#wifiBox').classList.contains('hidden')&&lobby.linked"),'the boxes close; the setups are linked');
check(await H.ev("$('#wifiBtn').hidden&&!$('#netBar').hidden"),'the bar takes over from the button');
await H.ev("netSend('big',{s:'x'.repeat(100000)}); true"); await G.ev("netOn('big',m=>window.__big=m.s.length); true");
await H.ev("netSend('big',{s:'y'.repeat(100000)}); true");
check(await G.until("window.__big===100000"),'a long message arrives whole, in parts');

// a match over the link
const step=async(n=1)=>{ for(let i=0;i<n;i++){ await H.ev('__drive(1/60,30)'); await G.ev('__drive(1/144,72)'); } };
const until=async(f,max=600)=>{ const t1=Date.now(); for(let i=0;i<max||Date.now()-t1<15000;i++){ if(await f()) return true; await step(); if(i%20===19) await sleep(20); } return false; };
const ending=`JSON.stringify(players.map(q=>[Math.round(q.hp),q.dead?1:0,Math.round(q.x)]))`;
const state=`JSON.stringify({phase,turnNo,paused,note:$('#pauseNote').hidden?'':$('#pauseNote').textContent,net:net.state,peer:net.peer,via:net.via})`;
async function startMatch(n){
  await H.until('onMenu()&&lobby.peerLinked'); await G.until('onMenu()&&lobby.linked');
  const V=['tank','skunk','mortar','frog','drifter','buggy','rocket','croc'];
  await H.ev(`$('#gameSeg button[data-game=dm]').click(); $$('#teamsSeg button')[0].click(); $$('#sizeSeg button')[1].click(); setup.slots[0][0].veh='${V[n%8]}'; setup.slots[0][1].veh='${V[(n+3)%8]}'; setup.slots[0][1].cpu=true; showPicks(); true`);
  await G.until('setup.teamSize===2');
  await G.ev(`setup.slots[1][0].veh='${V[(n+5)%8]}'; setup.slots[1][1].veh='${V[(n+6)%8]}'; setup.slots[1][1].cpu=true; showPicks(); true`);
  await H.until('setup.slots[1][1].cpu'); await sleep(150);
  await H.ev("$('#start').click(); true");
  return await G.until('playing()',10000);
}
async function playOut(label){
  const ok=await until(async()=>await H.ev("phase==='over'")&&await G.ev("phase==='over'"),3000);
  const fh=await H.ev(ending), fg=await G.ev(ending);
  check(ok&&fh===fg,`${label}: played on to the end, the same on both`+(ok?'':' -- host '+await H.ev(state)+', guest '+await G.ev(state))+(fh===fg?'':` -- ${fh} against ${fg}`));
  await H.ev("unpause(); if(!resultShown()) showResults(); $('#menuBtn').click(); true"); await G.until('onMenu()');
}
check(await startMatch(1),'the host starts a match, on both');
await playOut('a match over the direct link');

// the link drops mid-match (the guest's side gone, as a phone's does): both wait, Link again on both, the codes again, carry on
check(await startMatch(2),'a second match starts');
await until(async()=>await H.ev('turnNo>=2&&phase==="aim"'),400);
await G.ev('rtcDown(true); true');
check(await H.until("paused&&!$('#pauseRelink').hidden&&$('#pauseNote').textContent.includes('Link again')")&&await G.until("paused&&!$('#pauseRelink').hidden"),'the link drops: both pause, and offer Link again'+' -- '+await H.ev(state));
check(await link(()=>H.ev("$('#pauseRelink').click(); true"),()=>G.ev("$('#pauseRelink').click(); true")),'Link again on both, the codes scanned again: linked');
await step(5);
check(await until(async()=>!(await H.ev('paused'))&&!(await G.ev('paused')),400),'both carry on -- '+await H.ev(state)+' / '+await G.ev(state));
await playOut('after the link dropped');

// the guest's page reloaded mid-match: it links again from Play over wifi, makes the match again and carries on
check(await startMatch(3),'a third match starts');
await until(async()=>await H.ev('turnNo>=2&&phase==="aim"'),400);
await G.go(fileURL); await G.ev(DRIVER);
check(await H.until("paused&&!$('#pauseRelink').hidden",15000),'the guest\'s page reloaded: the host waits, offering Link again');
check(await link(()=>H.ev("$('#pauseRelink').click(); true"),()=>G.ev("$('#wifiBtn').click(); $('#wifiJoin').click(); true")),'linked again: the host\'s Link again, the guest\'s Play over wifi, Scan a code');
check(await until(async()=>await G.ev('playing()&&phase!=="loading"')&&!(await H.ev('paused')),600),'the guest makes the match again and both carry on -- '+await H.ev(state)+' / '+await G.ev(state));
await playOut('after the guest\'s page reloaded');

// Disconnect: the link ends on both
await H.until('onMenu()&&lobby.peerLinked');
await G.ev("$('#netOff').click(); true");
check(await G.until("!lobby.linked&&net.state==='off'&&net.via===null&&$('#netBar').hidden&&!$('#wifiBtn').hidden")&&await H.until("!lobby.linked&&net.state==='off'&&!$('#wifiBtn').hidden"),'Disconnect: unlinked on both, the link over, Play over wifi back');
noErrors(br); finish();
