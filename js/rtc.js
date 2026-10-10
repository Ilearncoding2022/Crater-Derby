// Wifi play's direct link: two devices joined browser to browser (WebRTC), with no server between them. The host makes an
// invitation and shows it as a QR code; the guest scans it (wifi.js), makes its answer and shows that; the host scans the answer,
// and the two link over the wifi. A code holds only what the link needs, packed small enough for the QR codes qr.js draws (213
// characters at most): RTC_TAG, then base64url of [flags (1: invitation), link id (2 bytes, the answer repeats the invitation's),
// ICE ufrag and password (each a length byte and its characters), the DTLS certificate's SHA-256 fingerprint (32 bytes), and the
// device's addresses on its networks (a count, then each a kind byte: 4 IPv4, 6 IPv6, 'm' an mDNS name as its 16-byte UUID;
// the address; the port, 2 bytes)]. rtcSdp writes a whole session description back from that. Without a STUN server only the
// addresses on the local networks are known, which is all the same wifi needs.
// Once linked the channel stands in for the relay (net.via 'rtc', net.tx): what netSend sends goes down it as JSON, a message
// longer than RTC_PART in numbered parts, and what comes up goes to netHear, with the relay's seat and peer made here: seat when
// the link first opens, peer as it drops and comes back. A link that's gone for good can't be called back without a new pair of
// codes: Link again (lobby.js, sync.js) makes them, and the match carries on as after any dropout.
'use strict';

const RTC_TAG='CD1', RTC_QR_MAX=210, RTC_GATHER_MS=4000, RTC_PART=16000;
const RTC_OWN=new Set(['seat','peer','full','pong','state','ping']); // the relay's messages: never taken from the other device
const rtc={pc:null, dc:null, role:null, sid:0, up:false, parts:new Map(), outN:0};

/* ---------- codes ---------- */
const b64u={
  enc:b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
  dec:s=>{ const t=atob(s.replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from(t,c=>c.charCodeAt(0)); }
};
// an address from a candidate line as bytes [kind, ...address], or null for one that can't be packed
function addrBytes(a){
  let m=a.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if(m) return [4,...m.slice(1).map(Number)];
  m=a.match(/^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i);
  if(m) return [109,...m.slice(1).join('').match(/../g).map(h=>parseInt(h,16))];
  if(a.includes(':')&&/^[0-9a-f:]+$/i.test(a)){ const [l,r='']=a.split('::'), L=l?l.split(':'):[], R=r?r.split(':'):[];
    const g=a.includes('::')?[...L,...Array(8-L.length-R.length).fill('0'),...R]:L; if(g.length!==8) return null;
    return [6,...g.flatMap(x=>{ const v=parseInt(x,16); return [v>>8,v&255]; })]; }
  return null;
}
function addrText(k,b){
  if(k===4) return b.join('.');
  const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
  if(k===109) return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)+'.local';
  return h.match(/..../g).map(x=>x.replace(/^0+(?=.)/,'')).join(':');
}
// this device's code from its session description (invite: the host's invitation)
function rtcCode(sdp,invite,sid){
  const get=k=>((sdp.match(new RegExp('^a='+k+':(.*)$','m'))||[])[1]||'').trim();
  const ufrag=get('ice-ufrag'), pwd=get('ice-pwd'), fp=get('fingerprint').split(' ');
  if(!ufrag||!pwd||fp[0].toLowerCase()!=='sha-256'||!fp[1]) throw new Error('This browser can’t link directly.');
  const head=[invite?1:0,sid>>8,sid&255,ufrag.length,...Array.from(ufrag,c=>c.charCodeAt(0)),pwd.length,...Array.from(pwd,c=>c.charCodeAt(0)),...fp[1].split(':').map(h=>parseInt(h,16))];
  const seen=new Set(), cands=[];
  for(const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)){ const b=addrBytes(m[1]), key=m[1]+' '+m[2];
    if(b&&!seen.has(key)){ seen.add(key); cands.push([...b,+m[2]>>8,+m[2]&255]); } }
  if(!cands.length) throw new Error('This device isn’t on a network. Join the wifi, then try again.');
  for(let n=cands.length;n>0;n--){ const code=RTC_TAG+b64u.enc(Uint8Array.from([...head,n,...cands.slice(0,n).flat()])); if(code.length<=RTC_QR_MAX) return code; } // (the likeliest addresses first: as many as fit)
  throw new Error('This device’s link code is too long for a QR code.');
}
// a code read back: {invite, sid, ufrag, pwd, fp, cands:[[address, port]]}, or null if it isn't one
function rtcRead(code){
  if(typeof code!=='string'||!code.startsWith(RTC_TAG)) return null;
  try{
    const b=b64u.dec(code.slice(RTC_TAG.length)); let i=0; const take=n=>{ if(i+n>b.length) throw 0; const s=b.subarray(i,i+n); i+=n; return s; };
    const flags=take(1)[0], sid=take(2), str=()=>String.fromCharCode(...take(take(1)[0]));
    const o={invite:!!(flags&1), sid:sid[0]<<8|sid[1], ufrag:str(), pwd:str(), fp:Array.from(take(32),x=>x.toString(16).toUpperCase().padStart(2,'0')).join(':'), cands:[]};
    for(let n=take(1)[0];n>0;n--){ const k=take(1)[0], a=take(k===4?4:16), p=take(2); o.cands.push([addrText(k,a),p[0]<<8|p[1]]); }
    return /^[\x21-\x7e]+$/.test(o.ufrag+o.pwd)?o:null;
  } catch(e){ return null; }
}
// the other device's session description from its code: a data channel only, its addresses as host candidates
function rtcSdp(o){
  return ['v=0','o=- '+(o.sid+1)+' 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    ...o.cands.map(([a,p],i)=>'a=candidate:'+(i+1)+' 1 udp '+(2122260223-i*256)+' '+a+' '+p+' typ host generation 0'),
    'a=ice-ufrag:'+o.ufrag,'a=ice-pwd:'+o.pwd,'a=fingerprint:sha-256 '+o.fp,'a=setup:'+(o.invite?'actpass':'active'),
    'a=mid:0','a=sctp-port:5000','a=max-message-size:262144',''].join('\r\n');
}

/* ---------- the link ---------- */
const rtcOK=()=>typeof RTCPeerConnection==='function';
function rtcNew(role){
  rtcDrop();
  const pc=new RTCPeerConnection({iceServers:[]}), dc=pc.createDataChannel('game',{negotiated:true,id:0,ordered:true}); // (negotiated: both sides make the same channel, nothing to announce)
  Object.assign(rtc,{pc, dc, role, up:false, parts:new Map()});
  dc.onopen=()=>{ if(rtc.dc===dc) rtcUp(); };
  dc.onclose=()=>{ if(rtc.dc===dc) rtcDown(true); };
  dc.onmessage=e=>{ if(rtc.dc===dc) rtcHear(e.data); };
  pc.onconnectionstatechange=()=>{ if(rtc.pc!==pc) return; const s=pc.connectionState;
    if(s==='connected'&&dc.readyState==='open') rtcUp(); else if(s==='disconnected') rtcDown(false); else if(s==='failed'||s==='closed') rtcDown(true); };
  return pc;
}
// until the device's addresses are all known (no STUN server: quick), or RTC_GATHER_MS
function rtcGather(pc){ return new Promise(r=>{ if(pc.iceGatheringState==='complete') return r(); const t=setTimeout(r,RTC_GATHER_MS);
  pc.addEventListener('icegatheringstatechange',()=>{ if(pc.iceGatheringState==='complete'){ clearTimeout(t); r(); } }); }); }
// the host: a new invitation's code
async function rtcInvite(){
  const pc=rtcNew('host'); rtc.sid=crypto.getRandomValues(new Uint16Array(1))[0];
  await pc.setLocalDescription(await pc.createOffer()); await rtcGather(pc);
  if(rtc.pc!==pc) throw new Error('cancelled');
  return rtcCode(pc.localDescription.sdp,true,rtc.sid);
}
// the guest: the answer to an invitation's code (throws, saying why, if the code isn't one)
async function rtcAnswer(code){
  const o=rtcRead(code); if(!o) throw new Error('That isn’t a Crater Derby link code.');
  if(!o.invite) throw new Error('That’s the other device’s answer: on this one, press Show my code instead.');
  const pc=rtcNew('guest'); rtc.sid=o.sid;
  await pc.setRemoteDescription({type:'offer',sdp:rtcSdp(o)}); await pc.setLocalDescription(await pc.createAnswer()); await rtcGather(pc);
  if(rtc.pc!==pc) throw new Error('cancelled');
  return rtcCode(pc.localDescription.sdp,false,o.sid);
}
// the host: the guest's answer taken on, and the link opens (rtcUp) if they can reach each other
async function rtcAccept(code){
  const o=rtcRead(code); if(!o) throw new Error('That isn’t a Crater Derby link code.');
  if(o.invite) throw new Error('That’s an invitation too: on the other device, press Scan a code instead.');
  if(!rtc.pc||rtc.role!=='host'||o.sid!==rtc.sid) throw new Error('That answer is to an older code: scan this one again on the other device.');
  if(rtc.pc.signalingState!=='have-local-offer') return; // (the same answer scanned twice)
  await rtc.pc.setRemoteDescription({type:'answer',sdp:rtcSdp(o)});
}
const rtcTx={
  send(t,o){
    if(t==='lock'||t==='kick') return true; // (the relay's commands: nothing to hold or let go here)
    const dc=rtc.dc; if(!rtc.up||!dc||dc.readyState!=='open') return false;
    if(t==='ping'){ dc.send('{"t":"ping"}'); return true; } // (the keepalive, net.js: the other device answers it, rtcHear)
    const s=JSON.stringify(Object.assign({t},o));
    if(s.length<=RTC_PART){ dc.send(s); return true; }
    const id=++rtc.outN, n=Math.ceil(s.length/RTC_PART);
    for(let k=0;k<n;k++) dc.send('\u0001'+id+' '+k+' '+n+' '+s.slice(k*RTC_PART,(k+1)*RTC_PART));
    return true;
  },
  close(){ rtcDrop(); rtc.role=null; }
};
function rtcHear(s){
  if(typeof s!=='string') return;
  if(s[0]==='\u0001'){ // a part of a long message: [id k n text]
    const m=s.match(/^\u0001(\d+) (\d+) (\d+) /); if(!m) return; const n=+m[3]; if(n>4096) return;
    let P=rtc.parts.get(m[1]); if(!P){ P={n,got:0,bits:[]}; rtc.parts.set(m[1],P); }
    if(P.bits[+m[2]]===undefined){ P.bits[+m[2]]=s.slice(m[0].length); P.got++; }
    if(P.got<P.n) return; rtc.parts.delete(m[1]); s=P.bits.join('');
  }
  let m; try{ m=JSON.parse(s); } catch(e){ return; }
  if(!m||typeof m.t!=='string') return;
  net.heard=performance.now();
  if(m.t==='ping'){ const dc=rtc.dc; if(dc&&dc.readyState==='open') dc.send('{"t":"pong"}'); return; } // (the other device's keepalive: net.js)
  if(!RTC_OWN.has(m.t)) netHear(m);
}
function rtcUp(){
  if(rtc.up) return; rtc.up=true; net.via='rtc'; net.tx=rtcTx; net.want=false;
  if(net.state==='open'&&net.role===rtc.role) netHear({t:'peer',on:true}); // (linked again)
  else netHear({t:'seat',role:rtc.role,peer:true,locked:false});
  netStartBeat(); // (the keepalive down the channel, net.js)
}
// the link dropped: for a moment (it may come back by itself), or for good (gone: a new pair of codes is needed)
function rtcDown(gone){
  const was=rtc.up; rtc.up=false;
  if(gone){ const pc=rtc.pc; rtc.pc=null; rtc.dc=null; if(pc) try{ pc.close(); } catch(e){} }
  if(was&&net.via==='rtc'&&net.peer) netHear({t:'peer',on:false});
}
// a link, or one being made, given up (the seat, if any, stays with net until netLeave)
function rtcDrop(){ const pc=rtc.pc; rtc.pc=null; rtc.dc=null; rtc.up=false; rtc.parts=new Map(); if(pc) try{ pc.close(); } catch(e){} }
// the other device disconnected on purpose: the link is over here too
netOn('bye',()=>{ if(net.via==='rtc') setTimeout(()=>{ if(!lobby.linked) netLeave(); }); });
