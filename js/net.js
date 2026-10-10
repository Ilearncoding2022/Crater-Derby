// Wifi play's connection to the relay (tools/serve.js), which passes messages between the devices in a match. netProbe finds
// out whether this page came from the relay at all (opened from disk, or the single-file build, it didn't, and wifi play stays
// off). netJoin takes a seat, host or guest (guest2 as well, when the host only serves), and keeps it: a dropped connection (a phone
// asleep, the wifi gone for a moment) is tried again on its own, sooner and sooner after the page comes back into view, and the
// relay hands the same seat back, as it knows this tab by its id (kept for the tab's life, so a reload keeps it too). Messages are
// JSON objects {t:type,...}: netSend sends one to the other devices, netOn(type,fn) hears them (m.from: whose), and these from the
// relay or this file itself:
//   state  net.state changed: 'off' (not served by the relay), 'idle' (could join; net.why 'kicked' when the host let this seat
//          go), 'connecting', 'open' (seated), 'lost' (trying again), 'full' (all seats taken, the relay runs another version
//          of the game, another tab of this one took its seat, or another device hosts already: net.why 'full', 'version',
//          'replaced', 'hosted')
//   seat   {role, peer, peers, locked, serve}: seated, as 'host', 'guest' or 'guest2'; peers: the other seats connected
//   peer   {role, on}: another device came or went
// The direct link (rtc.js) takes the relay's place with no server: it sets net.via 'rtc' and net.tx, which then carries what
// netSend sends, and feeds what comes in to netHear, seat and peer included, so the rest of the game can't tell the two apart.
'use strict';

const NET_V=1, NET_ID_KEY='craterDerby.netId';
// A ping to the relay (or down the direct link) every NET_PING_MS, and silence for NET_DEAD_MS means the connection is dead. In a
// match (net.busy, set by sync.js) ten pings a second instead: a phone that sends nothing lets its radio doze, and the access point
// then holds what comes for it 100 to 300 ms at a time, which was most of the lag between two devices; and the dead check sooner.
// NET_BEAT_MS: how often the beat looks. NET_RETRY: waits before each try again
const NET_PING_MS=3000, NET_DEAD_MS=9000, NET_BUSY_PING_MS=100, NET_BUSY_DEAD_MS=3000, NET_BEAT_MS=50, NET_RETRY=[300,600,1200,2500,5000];
const net={state:'off', why:'', role:null, peer:false, peers:new Set(), serve:false, wantServe:false, locked:false, urls:[], id:'', want:false, ws:null, tries:0, heard:0, pinged:0, timer:0, beat:0, fns:{},
  served:false, via:null, tx:null, busy:null}; // served: the page came from the relay; via 'ws' (the relay) or 'rtc' (the direct link) while either is in use; tx: the direct link's; busy: says when a match is on (sync.js)
  // peers: the other seats connected; peer: all those a match needs; serve: the host's seat holds a server (Host only), which plays no team, and two guests play
// this tab's id: random, kept in sessionStorage (the tab's own, through reloads); a fresh one each time if storage is blocked
net.id=(()=>{ let id=''; try{ id=sessionStorage.getItem(NET_ID_KEY)||''; } catch(e){}
  if(!/^[0-9a-f]{32}$/.test(id)){ const b=new Uint8Array(16); crypto.getRandomValues(b); id=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
    try{ sessionStorage.setItem(NET_ID_KEY,id); } catch(e){} }
  return id; })();

function netOn(t,fn){ (net.fns[t]||(net.fns[t]=[])).push(fn); }
function netEmit(t,m){ for(const fn of net.fns[t]||[]){ try{ fn(m); } catch(e){ console.error(e); } } }
function netState(s,why=''){ if(net.state===s&&net.why===why) return; net.state=s; net.why=why; netEmit('state',{state:s,why}); }
// whether the page came from the relay: true once it has answered (with the addresses the other device can use: net.urls)
async function netProbe(){
  if(!/^https?:$/.test(location.protocol)) return false;
  try{
    const ac=new AbortController(), to=setTimeout(()=>ac.abort(),2500);
    const r=await fetch('/net/info',{cache:'no-store',signal:ac.signal}); clearTimeout(to);
    const j=r.ok?await r.json():null; if(!j||j.app!=='crater-derby') return false;
    net.urls=Array.isArray(j.urls)?j.urls:[]; net.served=true; if(net.state==='off') netState('idle');
    return true;
  } catch(e){ return false; }
}
// take a seat and keep it until netLeave (serve: the host's, as the server only, for two other devices to play on)
function netJoin(serve){ if(net.state==='off'||net.state==='full'||net.via==='rtc') return; net.want=true; net.wantServe=!!serve; net.via='ws'; net.tries=0; netOpen(); }
function netOpen(){
  clearTimeout(net.timer); net.timer=0;
  if(!net.want||net.ws) return;
  netState(net.role?'lost':'connecting');
  let ws; try{ ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws'); } catch(e){ netRetry(); return; }
  net.ws=ws; net.heard=performance.now();
  ws.onopen=()=>{ net.heard=performance.now(); ws.send(JSON.stringify({t:'hello',id:net.id,v:NET_V,role:net.role,serve:net.wantServe})); }; // (role: the seat it had, should the relay have restarted since)
  ws.onmessage=e=>{ if(net.ws!==ws) return; net.heard=performance.now(); let m; try{ m=JSON.parse(e.data); } catch(_){ return; } if(m&&typeof m.t==='string') netHear(m); };
  ws.onclose=e=>{ if(net.ws!==ws) return; net.ws=null; netStopBeat();
    if(e.code===4001){ net.want=false; netUnseat(); netState('idle','kicked'); return; } // the host let this seat go (or the server went): it stays off
    // another tab with this one's id took the seat (a duplicated tab copies its sessionStorage): this one stays off, or the two
    // would take it back from each other for ever
    if(e.code===4003){ net.want=false; netUnseat(); netState('full','replaced'); return; }
    if(net.state==='full'||!net.want){ if(!net.want&&net.state!=='full') netState('idle'); return; } netRetry(); };
  ws.onerror=()=>{}; // (onclose follows)
}
// (the direct link, and a relay from before servers, say no seat's name: it's the other of host and guest)
function netHear(m){
  if(m.t==='pong') return;
  if(!m.from) m.from=netOther();
  if(m.t==='seat'){ net.role=m.role; net.serve=!!m.serve; net.peers=new Set(Array.isArray(m.peers)?m.peers:m.peer?[netOther()]:[]); netPeerSet();
    net.locked=!!m.locked; net.tries=0; netState('open'); if(net.ws) netStartBeat(); }
  else if(m.t==='peer'){ const r=m.role||netOther(); if(m.on) net.peers.add(r); else net.peers.delete(r); if('serve' in m) net.serve=!!m.serve; m.role=r; netPeerSet(); }
  else if(m.t==='full'){ net.want=false; netState('full',m.why==='version'||m.why==='hosted'?m.why:'full'); }
  netEmit(m.t,m);
}
const netOther=()=>net.role==='host'?'guest':'host';
// the seats a match needs besides this one's: with a server, the server and both players; else the other of host and guest
const netNeeds=()=>net.serve?['host','guest','guest2'].filter(r=>r!==net.role):[netOther()];
function netPeerSet(){ net.peer=!!net.role&&netNeeds().every(r=>net.peers.has(r)); }
const isGuest=r=>r==='guest'||r==='guest2';
function netRetry(){
  if(!net.want) return;
  if(net.state!=='lost'&&net.state!=='connecting') netState(net.role?'lost':'connecting');
  const ms=NET_RETRY[Math.min(net.tries++,NET_RETRY.length-1)]; clearTimeout(net.timer); net.timer=setTimeout(netOpen,ms);
}
// a ping every NET_PING_MS (NET_BUSY_PING_MS in a match); after NET_DEAD_MS (NET_BUSY_DEAD_MS) without a word from the relay the
// connection is given up and opened again (a socket on a phone that slept, or a wifi that dropped, can stay "open" long after it
// stopped carrying anything). Over the direct link the pings go to the other device, which answers them (rtc.js); whether that
// link is gone, the link itself says
function netStartBeat(){ netStopBeat(); net.pinged=0; net.beat=setInterval(()=>{ const now=performance.now(), busy=!!(net.busy&&net.busy()), ws=net.ws;
  if(ws&&now-net.heard>(busy?NET_BUSY_DEAD_MS:NET_DEAD_MS)){ net.ws=null; netStopBeat(); try{ ws.close(); } catch(e){} netRetry(); return; }
  if(now-net.pinged>=(busy?NET_BUSY_PING_MS:NET_PING_MS)){ net.pinged=now; netSend('ping'); } },NET_BEAT_MS); }
function netStopBeat(){ clearInterval(net.beat); net.beat=0; }
// to the other device (or a relay command: leave, lock, kick); false when it couldn't go (not seated: the other device's resync
// on rejoining makes up for it)
function netSend(t,o){ if(net.tx) return net.tx.send(t,o);
  const ws=net.ws; if(!ws||ws.readyState!==1||net.state!=='open') return false; ws.send(JSON.stringify(Object.assign({t},o))); return true; }
// give the seat up (or end the direct link) and stay off
function netLeave(){ net.want=false; clearTimeout(net.timer); netSend('leave'); const ws=net.ws, tx=net.tx; net.ws=null; net.tx=null; net.via=null; netStopBeat();
  if(ws) try{ ws.close(); } catch(e){} if(tx) tx.close();
  netUnseat(); net.wantServe=false; netState(net.served?'idle':'off'); }
function netUnseat(){ net.role=null; net.peer=false; net.peers.clear(); net.serve=false; }
// back in view: a dropped connection is tried again at once, not after the wait
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&net.want&&!net.ws){ net.tries=0; netOpen(); } }); // (the relay's only: the direct link can't be called back)
window.addEventListener('online',()=>{ if(net.want&&!net.ws){ net.tries=0; netOpen(); } });
