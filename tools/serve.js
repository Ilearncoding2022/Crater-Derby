// Wifi play: serves the game to the local network and relays messages between the devices in a match.
// Run on one device (the host): node tools/serve.js [port] [--open] [--serve]   (8080 unless given; the next free port if that one
// is taken) then open the game on it (--open does that in the default browser, which is what Play Crater Derby.bat runs; with
// --open, a server of this game already running on that port is used instead of starting another; --serve opens it as the server
// only, for two other devices to play on: Host Crater Derby.bat). In the game, Play over wifi shows the code for the other devices
// to scan. Nothing to install: plain Node, no packages.
//
// Pages: the game (/ and the files under css/ and js/, nothing else in the folder), and /net/info, which tells a page it was
// served by this relay and the addresses the other device can use.
// Messages: one WebSocket per page at /ws, JSON text frames {t:type,...}. Seats: host and guest; and a second guest (guest2) when
// the host only serves (Host only: a device that runs the match and shows it, but plays no team, for two other devices to play on).
// A page sends {t:'hello',id,v,role,serve} first: id is its own (kept for the tab's life, so a reload or a dropped connection gets
// its seat back), v the protocol version, role the seat it last had, if any (after the relay itself restarts it has forgotten its
// seats: each page asks for its old one back, whichever comes first, and gets it while it's free), serve: it wants the host's seat,
// to serve (turned away, why 'hosted', if another device hosts). While a server holds the host's seat, the other pages only ever get
// the guests' seats. The relay answers {t:'seat',role,peer,peers,locked,serve} (peer: another seat is connected; peers: which), or
// {t:'full',why} and closes.
// After that every message is passed to every other seat as it is, with from (the sender's seat) added, except the relay's own:
// ping (answered with pong), leave (gives the seat up), lock (on: a match is under way, so the seats are held longer for their
// pages; host only) and kick (frees the guests' seats; host only). The relay sends {t:'peer',role,on,serve} as another seat's page
// comes and goes.
// A seat whose page has gone is held SEAT_HOLD_MS for it (a reload, a phone waking up), then another page may take it; locked,
// LOCK_HOLD_MS (a page closed for good doesn't hold it for ever), or until another seat leaves. A server leaving lets its guests go.
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), os=require('os'), crypto=require('crypto'), {exec}=require('child_process');

const ROOT=path.join(__dirname,'..'), PAGE='Crater Derby.html', DIRS=['css','js'];
const NET_V=1; // the protocol version: a page from another version of the game is turned away
const SEAT_HOLD_MS=+process.env.SEAT_HOLD_MS||30000, BEAT_MS=5000, MSG_MAX=16<<20; // seat held for a page that went; heartbeat; biggest message
const LOCK_HOLD_MS=+process.env.LOCK_HOLD_MS||10*60000; // in a match, a seat whose page went is held this long at most (a tab closed for good)
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json',
  '.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};

/* ---------- addresses ---------- */
// this device's IPv4 addresses on its networks, the likeliest wifi one first: adapters named like wifi, then home ranges (192.168,
// 10, 172.16-31), and virtual adapters (WSL, Hyper-V, VirtualBox, VPNs) last. Link-local (169.254) ones can't be reached.
function lanAddrs(){
  const virt=/vethernet|virtualbox|vmware|wsl|docker|hyper-v|loopback|bluetooth|tailscale|zerotier|vpn|tun|tap/i, wifi=/wi-?fi|wlan|wireless|^en0$/i, out=[];
  for(const [name,list] of Object.entries(os.networkInterfaces())) for(const a of list||[]){
    if(a.internal||(a.family!=='IPv4'&&a.family!==4)||a.address.startsWith('169.254.')) continue;
    const home=/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
    out.push({ip:a.address, name, rank:(virt.test(name)?20:0)+(wifi.test(name)?0:5)+(home?0:2)}); }
  return out.sort((a,b)=>a.rank-b.rank);
}

/* ---------- pages ---------- */
// a request's file, or null when it isn't one the game is made of
function fileFor(url){
  let p; try{ p=decodeURIComponent(new URL(url,'http://x').pathname); } catch(e){ return null; }
  if(p==='/') return path.join(ROOT,PAGE);
  const parts=p.split('/').filter(Boolean);
  if(parts.length<2||!DIRS.includes(parts[0])||parts.some(s=>s==='..'||s==='.'||s.startsWith('.')||s.includes('\\')||s.includes('\0'))) return null;
  const f=path.join(ROOT,...parts);
  return f.startsWith(path.join(ROOT,parts[0])+path.sep)?f:null;
}
function onRequest(req,res){
  const send=(code,type,body)=>{ res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'}); res.end(req.method==='HEAD'?undefined:body); };
  if(req.method!=='GET'&&req.method!=='HEAD') return send(405,'text/plain','Method not allowed');
  if(req.url.split('?')[0]==='/net/info') return send(200,MIME['.json'],JSON.stringify({app:'crater-derby',v:NET_V,urls:urls()}));
  const f=fileFor(req.url);
  if(!f) return send(404,'text/plain','Not found');
  fs.readFile(f,(err,data)=>{ if(err) send(404,'text/plain','Not found'); else send(200,MIME[path.extname(f).toLowerCase()]||'application/octet-stream',data); });
}

/* ---------- WebSocket (RFC 6455) ---------- */
// One page's socket: frames in (masked, as browsers send them; fragments joined), text frames out. onText gets each message.
class Sock{
  constructor(sock,onText,onClose){
    this.sock=sock; this.buf=Buffer.alloc(0); this.frag=null; this.alive=true; this.open=true; this.onText=onText; this.onClose=onClose;
    sock.setNoDelay(true);
    sock.on('data',d=>this.data(d)); sock.on('error',()=>this.end()); sock.on('close',()=>this.end());
  }
  data(d){
    this.buf=this.buf.length?Buffer.concat([this.buf,d]):d;
    while(this.open){
      const b=this.buf; if(b.length<2) return;
      const fin=(b[0]&0x80)!==0, op=b[0]&0x0f, masked=(b[1]&0x80)!==0; let len=b[1]&0x7f, off=2;
      if(len===126){ if(b.length<4) return; len=b.readUInt16BE(2); off=4; }
      else if(len===127){ if(b.length<10) return; if(b.readUInt32BE(2)!==0) return this.close(1009); len=b.readUInt32BE(6); off=10; }
      if(!masked) return this.close(1002);
      if(len>MSG_MAX) return this.close(1009);
      if(b.length<off+4+len) return;
      const mask=b.subarray(off,off+4), body=Buffer.from(b.subarray(off+4,off+4+len));
      for(let i=0;i<body.length;i++) body[i]^=mask[i&3];
      this.buf=b.subarray(off+4+len);
      if(op===0x8){ this.close(1000); return; }
      if(op===0x9){ this.frame(0xA,body); continue; }
      if(op===0xA){ this.alive=true; continue; }
      if(op===0x1||op===0x2){ if(this.frag) return this.close(1002); if(fin) this.message(body); else this.frag={parts:[body],n:body.length}; continue; }
      if(op===0x0){ const F=this.frag; if(!F) return this.close(1002); F.parts.push(body); F.n+=body.length; if(F.n>MSG_MAX) return this.close(1009);
        if(fin){ this.frag=null; this.message(Buffer.concat(F.parts)); } continue; }
      return this.close(1002);
    }
  }
  message(body){ this.alive=true; this.onText(body.toString('utf8')); }
  frame(op,body){
    if(!this.open) return; const n=body.length; let h;
    if(n<126) h=Buffer.from([0x80|op,n]);
    else if(n<65536){ h=Buffer.alloc(4); h[0]=0x80|op; h[1]=126; h.writeUInt16BE(n,2); }
    else { h=Buffer.alloc(10); h[0]=0x80|op; h[1]=127; h.writeUInt32BE(0,2); h.writeUInt32BE(n,6); }
    this.sock.write(Buffer.concat([h,body]));
  }
  send(text){ this.frame(0x1,Buffer.from(text,'utf8')); }
  ping(){ this.frame(0x9,Buffer.alloc(0)); }
  close(code,why=''){ if(!this.open) return; const b=Buffer.alloc(2+Buffer.byteLength(why)); b.writeUInt16BE(code,0); b.write(why,2);
    this.frame(0x8,b); this.sock.end(); this.end(); }
  end(){ if(!this.open) return; this.open=false; this.sock.destroy(); this.onClose(); }
}
function onUpgrade(req,sock){
  const key=req.headers['sec-websocket-key'], origin=req.headers.origin;
  // only this game's own pages: another site open in a browser on the network can't take a seat (its Origin is its own)
  let sameOrigin=true; if(origin){ try{ sameOrigin=new URL(origin).host===req.headers.host; } catch(e){ sameOrigin=false; } }
  if(req.url.split('?')[0]!=='/ws'||!key||String(req.headers.upgrade).toLowerCase()!=='websocket'||!sameOrigin){
    sock.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); return; }
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  const page={ws:null, role:null, id:null, from:req.socket.remoteAddress};
  page.ws=new Sock(sock,t=>onText(page,t),()=>onGone(page)); pages.add(page);
}

/* ---------- seats ---------- */
const ROLES=['host','guest','guest2'];
const seats={host:null, guest:null, guest2:null}; // {id, page (null while it's away), goneAt}
let locked=false, serve=false; const pages=new Set(); // serve: the host's seat holds a server that plays no team, and guest2 is open
const tell=(page,o)=>{ if(page&&page.ws.open) page.ws.send(JSON.stringify(o)); };
const seatPage=r=>seats[r]&&seats[r].page;
const others=r=>ROLES.filter(k=>k!==r&&seatPage(k)); // the other seats whose pages are here
function log(...a){ console.log(new Date().toTimeString().slice(0,8),...a); }
function onText(page,text){
  let m; try{ m=JSON.parse(text); } catch(e){ return; }
  if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.t!=='string') return;
  if(m.t==='ping'){ tell(page,{t:'pong'}); return; }
  if(!page.role){ if(m.t==='hello') hello(page,m); return; } // nothing else until it has a seat
  const r=page.role;
  if(m.t==='hello') return;
  if(m.t==='leave'){ free(r); return; }
  if(m.t==='lock'){ if(r==='host'){ locked=!!m.on; log(locked?'Match started: seats held':'Match over: seats free'); } return; }
  if(m.t==='kick'){ if(r==='host') for(const g of ['guest','guest2']) letGo(g); return; }
  if(m.t==='seat'||m.t==='peer'||m.t==='full'||m.t==='pong') return; // (the relay's own word: never passed on from a page)
  // everything else, to the other devices as it is, saying whose it is (last, so it's the relay's word that counts)
  const out=text.trimEnd().replace(/\}$/,',"from":"'+r+'"}');
  for(const k of others(r)){ const to=seatPage(k); if(to.ws.open) to.ws.send(out); }
}
function hello(page,m){
  if(m.v!==NET_V){ tell(page,{t:'full',why:'version'}); page.ws.close(4000,'version'); return; }
  const id=String(m.id||'').slice(0,64); if(!id){ page.ws.close(1002); return; }
  const now=Date.now(), wantServe=m.serve===true;
  let r=ROLES.find(k=>seats[k]&&seats[k].id===id); // its own seat back
  const open=k=>!seats[k]||!seats[k].page&&now-seats[k].goneAt>(locked?LOCK_HOLD_MS:SEAT_HOLD_MS);
  if(!r&&ROLES.includes(m.role)&&!seats[m.role]&&(m.role!=='host'||wantServe||!serve)) r=m.role; // the seat it had before the relay restarted
  if(wantServe&&r!=='host'){
    if(!r&&open('host')) r='host';
    else { tell(page,{t:'full',why:'hosted'}); page.ws.close(4002,'hosted'); log('Turned away',page.from,'(another device hosts)'); return; } }
  if(!r) r=(serve?['guest','guest2']:['host','guest']).find(open); // (with a server, never its seat)
  if(!r){ tell(page,{t:'full',why:'full'}); page.ws.close(4002,'full'); log('Turned away',page.from,'(all seats taken)'); return; }
  const S=seats[r];
  if(S&&S.id===id&&S.page&&S.page!==page){ const old=S.page; old.role=null; old.ws.close(4003,'replaced'); } // the same tab on a new connection: the old one goes
  const back=!!(S&&S.id===id);
  seats[r]={id, page, goneAt:0}; page.role=r; page.id=id;
  if(r==='host'&&serve!==wantServe){ serve=wantServe; log(serve?'Serving: this device runs the match for two others':'Hosting'); if(!serve) letGo('guest2'); }
  const ps=others(r);
  tell(page,{t:'seat', role:r, peer:ps.length>0, peers:ps, locked, serve});
  for(const k of ps) tell(seatPage(k),{t:'peer', role:r, on:true, serve});
  log((back?'Back: ':'Joined: ')+r,page.from);
}
function onGone(page){
  pages.delete(page);
  const r=page.role; if(!r||!seats[r]||seats[r].page!==page) return;
  seats[r].page=null; seats[r].goneAt=Date.now(); page.role=null;
  for(const k of others(r)) tell(seatPage(k),{t:'peer', role:r, on:false, serve});
  log('Gone: '+r,page.from);
}
function free(r){
  const S=seats[r]; if(!S) return; seats[r]=null; if(locked) log('Match over: seats free'); locked=false; // (any leaving ends the match: a host gone for good no longer holds its seat)
  if(S.page){ S.page.role=null; }
  if(r==='host'&&serve){ serve=false; for(const g of ['guest','guest2']) letGo(g); } // (a server gone: its players are let go, to link again with whoever hosts next)
  for(const k of others(r)) tell(seatPage(k),{t:'peer', role:r, on:false, serve});
  log('Left: '+r);
}
// a guest's seat freed and its page told (it stays off until asked to link again)
function letGo(g){ if(!seats[g]) return; const p=seats[g].page; free(g); if(p) p.ws.close(4001,'kicked'); }
// every BEAT_MS a ping to each page: one that hasn't answered since the last is gone (a phone asleep or off the wifi)
setInterval(()=>{ for(const p of pages){ if(!p.ws.alive){ p.ws.end(); continue; } p.ws.alive=false; p.ws.ping(); } },BEAT_MS).unref();

/* ---------- start ---------- */
const args=process.argv.slice(2), SERVE=args.includes('--serve'), OPEN=SERVE||args.includes('--open'), PAGE_Q=SERVE?'?serve':''; // (?serve: the page links as the server)
let port=+(args.find(a=>/^\d+$/.test(a))||process.env.PORT||8080); const port0=port;
const urls=()=>lanAddrs().map(a=>'http://'+a.ip+':'+port+'/');
// the game in this computer's default browser
function openPage(url){
  const cmd=process.platform==='win32'?'start "" "'+url+'"':process.platform==='darwin'?'open "'+url+'"':'xdg-open "'+url+'"';
  exec(cmd,e=>{ if(e) console.log('  Open '+url+' in a browser.'); });
}
// whether this game's server already answers on port p (started earlier, its window still open)
function running(p){ return new Promise(res=>{
  const req=http.get({host:'127.0.0.1',port:p,path:'/net/info',timeout:1500},r=>{ let b=''; r.on('data',d=>b+=d); r.on('end',()=>{ try{ res(JSON.parse(b).app==='crater-derby'); } catch(e){ res(false); } }); });
  req.on('error',()=>res(false)); req.on('timeout',()=>{ req.destroy(); res(false); }); }); }
function start(){
  const server=http.createServer(onRequest);
  server.on('upgrade',onUpgrade);
  server.on('error',e=>{
    if(e.code==='EADDRINUSE'&&port<port0+10){ port++; server.listen(port,'0.0.0.0'); return; }
    console.error('Could not start: '+e.message); process.exit(1);
  });
  server.listen(port,'0.0.0.0',()=>{
    const U=urls();
    console.log('\nCrater Derby over wifi\n');
    console.log('  On this device:   http://localhost:'+port+'/');
    if(!U.length) console.log('  No network found: connect to the wifi, then start this again.');
    else { console.log('  On the others:    '+U[0]); for(const u of U.slice(1)) console.log('                    '+u+'  (if the first doesn\'t open)'); }
    if(SERVE) console.log('\n  The game opens here as the server: it runs the match and shows it, and shows a code for the two players\' devices to scan.');
    else console.log('\n  In the game, press Play over wifi, then Link this device (or Host only: this device shows the match, two others play):\n  it shows a code for the other devices to scan.');
    console.log('  All the devices must be on the same wifi. If another device can\'t open the page, allow Node through this');
    console.log('  computer\'s firewall for private networks. '+(OPEN?'Closing this window':'Ctrl+C')+' stops the server.\n');
    if(OPEN) openPage('http://localhost:'+port+'/'+PAGE_Q);
  });
}
if(OPEN) running(port).then(up=>{ if(!up) return start(); console.log('Crater Derby\'s server is already running: opening the game.'); openPage('http://localhost:'+port+'/'+PAGE_Q); setTimeout(()=>process.exit(0),500); });
else start();
