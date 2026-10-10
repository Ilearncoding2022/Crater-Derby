// Two tabs on the relay: served by it, seated, messages both ways, the relay restarted under them (each back in its own seat), the
// guest's tab duplicated (the two don't fight over its seat) and reloaded (the same seat), the guest let go, the host leaving; and the page from disk, where wifi play stays off
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,fileURL,PORT} from './harness.mjs';
let relay=await startRelay();
const br=await browser();
const H=await br.tab(relayURL), G=await br.tab(relayURL);
check(await H.ev('netProbe()')===true,'the host tab knows it was served by the relay');
check(JSON.stringify(await H.ev('net.urls')).includes(':'+PORT+'/'),'and the address on the network');
const idH=await H.ev('net.id'), idG=await G.ev('net.id');
check(idH!==idG&&/^[0-9a-f]{32}$/.test(idH),'each tab has its own id');
const listen="window.log=[]; ['state','seat','peer','hi'].forEach(t=>netOn(t,m=>log.push(t+':'+JSON.stringify(m)))); true";
await H.ev(listen); await G.ev(listen);
check(await H.until("net.state==='open'&&net.role==='host'"),'the first tab is seated as the host');
check(await G.until("net.state==='open'&&net.role==='guest'&&net.peer"),'the second as the guest, and sees the host');
check(await H.until('net.peer'),'the host sees the guest');
await H.ev("netSend('hi',{who:'h1'})"); check(await G.until("log.some(l=>l.includes('\"who\":\"h1\",\"from\":\"host\"'))"),'the guest hears the host, the relay saying whose it is');
await G.ev("netSend('hi',{who:'g1',from:'host'})"); check(await H.until("log.some(l=>l.includes('\"who\":\"g1\"')&&l.endsWith('\"from\":\"guest\"}'))"),'the host hears the guest (a page can\'t pass itself off as another)');

relay.kill(); await sleep(300);
check(await H.until("net.state==='lost'"),'the host tab notices the relay gone');
await sleep(1500); relay=await startRelay();
check(await H.until("net.state==='open'&&net.role==='host'",12000),'back in its own seat once the relay is back');
check(await G.until("net.state==='open'&&net.role==='guest'&&net.peer",12000),'and the guest in its own');
await H.ev("netSend('hi',{who:'host2'})"); check(await G.until("log.some(l=>l.includes('host2'))"),'messages flow again');

// a duplicated tab (Chrome copies its sessionStorage, id and all): the new one takes the seat, the old one stops, no taking it back
const D=await br.tab(relayURL,null,`try{ sessionStorage.setItem('craterDerby.netId','${idG}'); }catch(e){}`);
check(await D.ev('net.id')===idG,'a duplicated tab has the same id');
check(await D.until("net.state==='open'&&net.role==='guest'")&&await G.until("net.state==='full'&&net.why==='replaced'"),'it takes the seat, and the old tab says so');
await sleep(2500); check(await D.ev("net.state==='open'")&&await G.ev("net.state==='full'"),'and they don\'t take it back from each other');
await G.ev("$('#netGo').click(); true");
check(await G.until("net.state==='open'&&net.role==='guest'")&&await D.until("net.state==='full'&&net.why==='replaced'"),'the old tab can link instead');

await G.go(relayURL); check(await G.ev('net.id')===idG,'a reloaded tab keeps its id');
check(await G.until("net.state==='open'&&net.role==='guest'"),'and gets its seat back');
await H.ev("netSend('kick'); true"); check(await G.until("net.state==='idle'&&net.why==='kicked'"),'the guest let go stops');
await sleep(1500); check(await G.ev("net.state")==='idle','and stays off');
await H.ev('netLeave(); true'); check(await H.ev("net.state==='idle'&&net.role===null"),'the host leaves cleanly');

const F=await br.tab(fileURL);
check(await F.ev('netProbe()')===false&&await F.ev('net.state')==='off','from disk: wifi play stays off');
await F.ev("newMatch(); true"); check(await F.until("phase==='banner'||phase==='aim'",20000),'from disk: a match loads and starts');
await H.front(); await H.ev("newMatch(); true"); check(await H.until("phase==='banner'||phase==='aim'",20000),'from the relay, played alone: a match loads and starts');
noErrors(br); finish();
