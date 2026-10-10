// Two tabs linked over the relay share one setup screen: the host's rules and teams reach the guest, the guest's team reaches the
// host, neither can touch the other's, the host's Start starts both on the same map, Disconnect gives each its own setup back, a
// reloaded guest links again, and a tab can choose to play on its own. Screenshots go to the system's temp folder
import {startRelay,browser,check,sleep,finish,noErrors,relayURL,relayBase,LAPTOP,PORTRAIT} from './harness.mjs';
import os from 'node:os'; import path from 'node:path';
await startRelay({SEAT_HOLD_MS:'60000'});
const br=await browser(), OUT=os.tmpdir();
const H=await br.tab(relayURL,LAPTOP);
check(await H.until("net.state==='open'&&net.role==='host'"),'the first tab is seated as the host when it loads');
check(await H.until("!$('#netBar').hidden&&!$('#netQR').hidden&&$('#netTitle').textContent==='Waiting for the other device'"),'its bar waits for the other device, with the QR code');
check(await H.ev("$('#netSub').textContent.includes(net.urls[0])"),'and names the address');
check(await H.ev("!lobby.linked&&!$('#start').disabled"),'alone, Start works as ever');
await H.shot(path.join(OUT,'crater-derby-host-waiting.png'));

const G=await br.tab(relayURL,PORTRAIT);
check(await G.until("net.state==='open'&&net.role==='guest'"),'a phone-shaped tab is seated as the guest');
check(await H.until("lobby.linked&&lobby.peerLinked"),'the host links, and has the guest\'s picks');
check(await G.until("lobby.linked"),'the guest links');
check(await H.until("$('#netTitle').textContent==='Linked with Player 2'&&$('#netBar').classList.contains('linked')"),'the host\'s bar says so');
check(await G.until("$('#netTitle').textContent==='Linked with the host'"),'and the guest\'s');
check(await G.ev("$('#start').disabled&&$('#start').textContent==='The host starts the match'"),'the guest\'s Start is off: the host starts');
check(await H.ev("!$('#start').disabled"),'the host\'s Start is on');
check(await H.ev("setup.cpu.slice(0,2).join()==='false,false'&&$('#team0').classList.contains('mine')&&$('#team1').classList.contains('theirs')"),'host: team 1 its own, team 2 the other device\'s');
check(await G.ev("$('#team1').classList.contains('mine')&&$('#team0').classList.contains('theirs')&&$('#gameSeg').inert"),'guest: team 2 its own, the rules greyed');
check(await G.ev("$('#modeSeg').classList.contains('hidden')"),'no presets while linked');

await H.ev("$$('#teamsSeg button')[1].click(); true");
check(await G.until("setup.teams===3&&!$('#team2').classList.contains('hidden')&&setup.cpu[2]"),'three teams: the guest shows the third, the computer\'s');
await H.ev("$$('#sizeSeg button')[1].click(); true");
check(await G.until("setup.teamSize===2"),'two a team: the guest follows');
await H.ev("$('#mapOpts .seg[data-key=biome] button[data-v=snow]').click(); true");
check(await G.until("setup.map.biome==='snow'&&$('#mapOpts .seg[data-key=biome] button[data-v=snow]').classList.contains('on')"),'Snow: lit on the guest too');
await H.ev("$('#hills').value=0; $('#hills').dispatchEvent(new Event('input')); true");
check(await G.until("setup.map.hills===0&&$('#hillsName').textContent==='Very mountainous'"),'the hills slider: the guest follows');
await H.ev("setup.slots[0][0].veh='tank'; setup.slots[2][1].veh='skunk'; setup.names.player[0]='Rex'; showPicks(); true");
check(await G.until("setup.slots[0][0].veh==='tank'&&setup.slots[2][1].veh==='skunk'&&teamName(0)==='Rex'&&$('#team0 .tname').textContent==='Rex'"),'the host\'s and the computer\'s vehicles and the host\'s name reach the guest');
await H.ev("$('#gameSeg button[data-game=koth]').click(); true");
check(await G.until("setup.mode==='koth'&&setup.teams===2&&$('#mapOpts').classList.contains('koth')"),'King of the Hill: the guest follows, two teams');
await H.ev("$('#gameSeg button[data-game=dm]').click(); true");
check(await G.until("setup.mode==='dm'&&setup.teams===3"),'back to Deathmatch, three teams again');

await G.ev("setup.slots[1][0].veh='frog'; setup.slots[1][1].veh='random'; setup.slots[1][1].cpu=true; setup.names.player[1]='Kim'; showPicks(); true");
check(await H.until("setup.slots[1][0].veh==='frog'&&setup.slots[1][1].veh==='random'&&setup.slots[1][1].cpu&&teamName(1)==='Kim'"),'the guest\'s vehicles, AI slot and name reach the host');
await G.ev("$('#gameSeg button[data-game=koth]').click(); setGame('koth'); $$('#teamsSeg button')[2].click(); $('#mapOpts .seg[data-key=biome] button[data-v=desert]').click(); true");
await sleep(400);
check(await G.ev("setup.mode==='dm'&&setup.teams===3&&setup.map.biome==='snow'")&&await H.ev("setup.mode==='dm'&&setup.teams===3&&setup.map.biome==='snow'"),'the guest can\'t change the rules');
await G.ev("renameTeam(0); $$('#team0 .frame .who')[0].click(); $('#team0 .rndAll').click(); true"); await sleep(300);
check(await G.ev("!$('#team0 input.tname')&&setup.slots[0][0].veh==='tank'&&!setup.slots[0][0].cpu"),'nor rename, switch or reroll the host\'s team');
await G.ev("$('#rndBoth').click(); true");
check(await H.until("setup.slots[1].slice(0,2).every(S=>S.veh&&S.veh!=='random')")&&await G.ev("setup.slots[0][0].veh==='tank'&&setup.slots[2][1].veh==='skunk'"),'its Random all rerolls only its own team');
check(await G.ev("$('#rndBoth').textContent")==='Random all for my team','and says so');
check(await H.ev("$('#rndBoth').textContent")==='Random all for my teams','the host\'s covers the computer\'s team too');
await G.shot(path.join(OUT,'crater-derby-guest-linked.png')); await H.shot(path.join(OUT,'crater-derby-host-linked.png'));

await H.ev("$('#start').click(); true");
check(await H.until("players.length===6")&&await G.until("players.length===6"),'Start: six vehicles on both');
check(await H.ev("JSON.stringify(players.map(q=>[q.team,q.slot,q.type]))")===await G.ev("JSON.stringify(players.map(q=>[q.team,q.slot,q.type]))"),'the same vehicles in the same slots (the random ones picked once, by the host)');
const sig="JSON.stringify({x:players.map(q=>Math.round(q.x*1000)), g:colsSum(), W:WORLD_W, H:worldH, s:SCENE.time.label+SCENE.biome.label, d:diamonds.length, cv:terra.caves.length, tt:turnTeam, seed:matchSeed, lock:lockOn})";
check(await H.ev(sig)===await G.ev(sig),'the same map, start points, scene and first team, though the guest\'s view is '+await G.ev('Math.round(viewH)')+' tall and the host\'s '+await H.ev('Math.round(viewH)'));
check(await G.ev("players.find(q=>q.team===1&&q.slot===1).isAI&&players.filter(q=>q.team===2).every(q=>q.isAI)"),'the guest\'s AI slot and the computer\'s team are the computer\'s');
await H.ev("$('#menuBtn').click(); newGame(); true");
check(await H.until("onMenu()&&lobby.linked")&&await G.until("onMenu()&&lobby.linked"),'New game: both back on the setup, still linked');

await G.ev("$('#netOff').click(); true");
check(await G.until("!lobby.linked&&net.state==='idle'&&$('#netBar').hidden&&!$('#wifiBtn').hidden"),'the guest disconnects: unlinked, the bar gone and Play over wifi back');
check(await G.ev("setup.teams===2&&setup.mode==='dm'&&setup.map.biome==='random'&&!$('#modeSeg').classList.contains('hidden')&&!$('#gameSeg').inert"),'its own setup is back, all of it its own');
check(await H.until("!lobby.linked&&$('#netTitle').textContent==='Waiting for the other device'"),'the host waits again, with the QR code');
check(await H.ev("setup.teams===2&&setup.teamSize===1&&setup.map.biome==='random'&&teamName(0)!=='Rex'"),'and has its own setup from before back');
await G.ev("$('#wifiBtn').click(); true");
check(await G.until("!$('#wifiBox').classList.contains('hidden')&&$('#wifiServer').textContent==='Link this device'"),'Play over wifi opens its box, the server\'s card ready to link');
await G.ev("$('#wifiServer').click(); true");
check(await G.until("lobby.linked")&&await H.until("lobby.linked&&lobby.peerLinked"),'the guest links again');
check(await G.ev("$('#wifiBox').classList.contains('hidden')&&$('#wifiBtn').hidden"),'the box closes, and the button hides while linked');
await G.ev("location.reload(); true"); await sleep(200); await G.go(relayBase);
check(await G.until("lobby.linked&&net.role==='guest'"),'a reloaded guest links again in its seat, without ?wifi');
check(await H.until("lobby.peerLinked&&!$('#start').disabled"),'and the host may start');
await H.ev("$('#netOff').click(); true");
check(await G.until("!lobby.linked&&net.state==='idle'&&net.why==='kicked'"),'the host disconnects: the guest is let go, and told');
check(await H.until("!lobby.linked&&net.role==='host'&&$('#netTitle').textContent==='Waiting for the other device'"),'the host waits for another device');
await H.ev("$('#netOff').click(); true");
check(await H.until("net.state==='idle'&&$('#netBar').hidden&&!$('#wifiBtn').hidden"),'Play on this device only');
await H.go(relayBase); await sleep(800);
check(await H.ev("net.state==='idle'"),'is remembered through a reload');
// opened from the relay without ?wifi: it waits for the button; with it, it links at once, and the ?wifi comes off the address
const P=await br.tab(relayBase); await sleep(800);
check(await P.ev("net.state==='idle'&&$('#netBar').hidden&&!$('#wifiBtn').hidden"),'a page opened without ?wifi doesn\'t link by itself');
await P.ev("$('#wifiBtn').click(); $('#wifiServer').click(); true");
check(await P.until("net.state==='open'&&net.role==='host'"),'Play over wifi, Link this device: it hosts');
const Q=await br.tab(relayURL);
check(await Q.until("lobby.linked&&net.role==='guest'")&&await Q.ev("location.search===''"),'a page opened from the host\'s code links at once, and its address loses the ?wifi');
noErrors(br); finish();
