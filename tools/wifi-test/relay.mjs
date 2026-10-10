// The relay on its own, driven from Node: the pages it serves (and refuses), seats, passing messages both ways, rejoining, a third
// device turned away, big messages, holding seats, a replaced connection, letting the guest go, leaving, a match's hold running out or lifted, and another site refused
import {PORT,startRelay,check,sleep,finish} from './harness.mjs';
await startRelay({SEAT_HOLD_MS:'1500',LOCK_HOLD_MS:'4000'});
const B='http://127.0.0.1:'+PORT;

const get=async p=>{ const r=await fetch(B+p); return {code:r.status, type:r.headers.get('content-type'), text:await r.text()}; };
let r=await get('/'); check(r.code===200&&r.text.includes('<title>Crater Derby</title>')&&r.type.startsWith('text/html'),'/ serves the game page');
r=await get('/?perf'); check(r.code===200,'/?perf serves it too');
r=await get('/js/net.js'); check(r.code===200&&r.type.startsWith('text/javascript'),'a script served as JavaScript');
r=await get('/css/base.css'); check(r.code===200&&r.type.startsWith('text/css'),'a stylesheet served');
r=await get('/net/info'); const info=JSON.parse(r.text); check(info.app==='crater-derby'&&info.v===1&&Array.isArray(info.urls),'/net/info: '+info.urls.join(' '));
for(const p of ['/tools/serve.js','/.git/config','/js/../tools/serve.js','/js/%2e%2e/tools/serve.js','/js/..%2ftools%2fserve.js','/js/..%5ctools%5cserve.js','/README.md','/docs/new-vehicles.md','/js/nope.js','/css'])
  check((await get(p)).code===404,'404 for '+p);
r=await fetch(B+'/',{method:'POST'}); check(r.status===405,'POST refused');

// a page: its socket, what it has heard, and next(type) to wait for a message
function page(id,v=1){
  const ws=new WebSocket('ws://127.0.0.1:'+PORT+'/ws'), q=[], waiters=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); const w=waiters.findIndex(w=>w.t===m.t); if(w>=0) waiters.splice(w,1)[0].res(m); else q.push(m); };
  const P={ws, closed:null, q,
    next:(t,ms=2000)=>new Promise((res,rej)=>{ const i=q.findIndex(m=>m.t===t); if(i>=0) return res(q.splice(i,1)[0]);
      const w={t,res}; waiters.push(w); setTimeout(()=>{ const k=waiters.indexOf(w); if(k>=0){ waiters.splice(k,1); rej(new Error('timed out waiting for '+t)); } },ms); }),
    send:o=>ws.send(JSON.stringify(o))};
  ws.onclose=e=>{ P.closed=e.code; };
  ws.onopen=()=>P.send({t:'hello',id,v});
  return P;
}
const A=page('a'.repeat(32)); let m=await A.next('seat'); check(m.role==='host'&&m.peer===false,'the first page is the host, alone');
const G=page('b'.repeat(32)); m=await G.next('seat'); check(m.role==='guest'&&m.peer===true,'the second is the guest, and sees the host');
m=await A.next('peer'); check(m.on===true,'the host hears the guest arrive');
A.send({t:'hi',n:1}); m=await G.next('hi'); check(m.n===1,'host to guest');
G.send({t:'yo',s:'é✓'}); m=await A.next('yo'); check(m.s==='é✓','guest to host, UTF-8 intact');
A.send({t:'ping'}); m=await A.next('pong'); check(!!m,'a ping is answered by the relay');
await sleep(100); check(!G.q.some(x=>x.t==='ping'),'and not passed on');
A.send({t:'big',big:'x'.repeat(1<<20)}); m=await G.next('big',5000); check(m.big.length===1<<20,'a 1 MB message');
G.send({t:'mid',mid:'y'.repeat(70000)}); m=await A.next('mid'); check(m.mid.length===70000,'a 70 KB message (a 16-bit length)');
const C3=page('c'.repeat(32)); m=await C3.next('full'); check(m.why==='full','a third page is turned away');
await sleep(100); check(C3.closed===4002,'closed with 4002');
const V=page('d'.repeat(32),2); m=await V.next('full'); check(m.why==='version','a page of another version is turned away');

G.ws.close(); m=await A.next('peer'); check(m.on===false,'the host hears the guest go');
const G2=page('b'.repeat(32)); m=await G2.next('seat'); check(m.role==='guest'&&m.peer,'the guest gets its own seat back');
m=await A.next('peer'); check(m.on===true,'the host hears it come back');
G2.ws.close(); await A.next('peer');
const S1=page('e'.repeat(32)); m=await S1.next('full'); check(!!m,'a stranger is turned away while the seat is held (1.5 s here)');
await sleep(1700);
const S2=page('e'.repeat(32)); m=await S2.next('seat'); check(m.role==='guest','and takes it once the hold is over');
await A.next('peer');
A.send({t:'lock',on:true}); await sleep(50); S2.ws.close(); await A.next('peer'); await sleep(1700);
const S3=page('f'.repeat(32)); m=await S3.next('full'); check(!!m,'in a match the seat is held past the hold');
const S4=page('e'.repeat(32)); m=await S4.next('seat'); check(m.role==='guest'&&m.locked===true,'its own page gets it back, told a match is on');
await A.next('peer');
const S5=page('e'.repeat(32)); m=await S5.next('seat'); check(m.role==='guest','the same page on a new connection takes the seat');
m=await A.next('peer'); check(m.on===true,'the host is told the guest is (still) there');
await sleep(100); check(S4.closed===4003,'its old connection closed as replaced');
A.send({t:'hi',n:2}); m=await S5.next('hi'); check(m.n===2,'messages go to the new connection');
A.send({t:'lock',on:false}); A.send({t:'kick'}); await sleep(150); check(S5.closed===4001,'the guest let go: closed with 4001');
m=await A.next('peer'); check(m.on===false,'the host hears it go');
const S6=page('g'.repeat(32)); m=await S6.next('seat'); check(m.role==='guest','a new page takes the freed seat at once');
S6.send({t:'kick'}); await sleep(100); check(S6.closed===null&&!A.closed,'a guest can\'t let anyone go');
A.send({t:'leave'}); m=await S6.next('peer'); check(m.on===false,'the host leaving tells the guest');
const H2=page('h'.repeat(32)); m=await H2.next('seat'); check(m.role==='host','a new page takes the freed host seat');
H2.send({t:'lock',on:true}); await sleep(50); H2.ws.close(); await S6.next('peer'); await sleep(1700);
const X1=page('i'.repeat(32)); m=await X1.next('full'); check(!!m,'in a match a host that went keeps its seat a while');
await sleep(2500);
const X2=page('i'.repeat(32)); m=await X2.next('seat'); check(m.role==='host','but not for ever: a host gone too long (4 s here) loses it');
await S6.next('peer');
X2.send({t:'lock',on:true}); await sleep(50); X2.ws.close(); await S6.next('peer'); S6.send({t:'leave'}); await sleep(1700);
const X3=page('j'.repeat(32)); m=await X3.next('seat'); check(m.role==='host','the guest leaving ends the match: the host seat that went is free after the usual hold');
const bad=await new Promise(res=>{ const ws=new WebSocket('ws://127.0.0.1:'+PORT+'/ws',{headers:{Origin:'http://elsewhere.example'}}); ws.onopen=()=>res('open'); ws.onerror=()=>res('refused'); });
check(bad==='refused','a page from another site is refused');
for(const P of [A,H2,S6,S1,S3,X1,X3]) try{ P.ws.close(); }catch(e){}
finish();
