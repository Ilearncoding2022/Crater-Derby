// Wifi play's setup screen: two devices linked through the relay (net.js) share one setup. The host (the first device to join)
// sets the game: the mode, the number of teams and their size, the battlefield, and the vehicles and names of its own team (0) and
// of any computer teams (2 and 3). The guest picks its own team's (1). Each sends the part it owns whenever it changes, and the
// other shows it, greyed where it can't be touched. Only the host can start the match.
// Linking: the host links once the guest is connected and the host is on the setup screen, and sends its part; the guest links on
// receiving that, and answers with its part (the host's Start waits for it). A device keeps a copy of its own setup from before it
// linked and gets it back on unlinking (the guest's first team's picks and name become its team's while linked). Unlinking: either
// side's Disconnect, or the host leaving. A device that only dropped out stays linked, and the other waits for it.
// The bar over the teams (#netBar) says how things stand: the address and QR code for the other device, linking, linked, waiting.
'use strict';

const NET_STAY_KEY='craterDerby.netStay'; // 'on': this tab joined the relay (kept through reloads, for the tab's life, so a reload takes its seat back)
const lobby={linked:false, keep:null, sent:'', peerLinked:false, pending:null, unlinkLater:false, notice:''}; // notice: why the last match ended, said on the bar until the next starts
// the team this device plays, linked: the host team 0, the guest team 1
const myTeam=()=>lobby.linked?(net.role==='host'?0:1):-1;
// whether this device may change team t's picks and name, and the game's rules (always, unlinked)
const ownsTeam=t=>!lobby.linked||(net.role==='host'?t!==1:t===1);
const setsRules=()=>!lobby.linked||net.role==='host';
const onMenu=()=>!$('#menu').classList.contains('hidden');

/* ---------- what each side sends ---------- */
const slotsOf=t=>setup.slots[t].map(S=>({veh:S.veh, cpu:!!S.cpu}));
function lobbyPart(){
  if(net.role==='host') return {t:'lobby', rules:{mode:setup.mode, teams:setup.teams, teamSize:setup.teamSize, map:Object.assign({},setup.map)},
    teams:[0,2,3].map(t=>({t, slots:slotsOf(t), name:t?setup.names.cpu[t]:setup.names.player[0]}))};
  return {t:'picks', slots:slotsOf(1), name:setup.names.player[1]};
}
// sends this device's part if it changed since it last went (showPicks and showMapView call it after every change)
function lobbySync(){
  if(!lobby.linked||lockOn||net.state!=='open'||!net.peer) return; // (not during a match: the guest would take it for the host's page reloaded)
  const m=lobbyPart(), s=JSON.stringify(m); if(s===lobby.sent) return;
  if(netSend(m.t,m)) lobby.sent=s;
}
// what comes in is checked: only known vehicles, modes, sizes and map options, names cut to length
const cleanVeh=v=>v==='random'||(typeof v==='string'&&Object.prototype.hasOwnProperty.call(VEH,v))?v:null;
const cleanName=n=>typeof n==='string'?n.replace(/\s+/g,' ').trim().slice(0,TEAM_NAME_MAX):'';
function putSlots(t,a){ setup.slots[t].forEach((S,s)=>{ const o=Array.isArray(a)?a[s]:null; S.veh=cleanVeh(o?.veh); S.cpu=!!o?.cpu; }); } // (into the same objects: the frames' handlers hold them)
function lobbyApply(m){
  const R=m.rules||{};
  if(R.mode==='dm'||R.mode==='koth') setup.mode=R.mode;
  if([2,3,4].includes(R.teams)) setup.teams=setup.mode==='koth'?2:R.teams;
  if(Number.isInteger(R.teamSize)) setup.teamSize=clamp(R.teamSize,1,teamCap(setup.teams));
  for(const k in MAP_OPTS){ const v=R.map?.[k]; if(v==='random'||MAP_OPTS[k].includes(v)) setup.map[k]=v; }
  for(const T of Array.isArray(m.teams)?m.teams:[]) if([0,2,3].includes(T?.t)){ putSlots(T.t,T.slots); setup.names[T.t?'cpu':'player'][T.t]=cleanName(T.name); }
  markOut(); showPicks(); syncMapUI(); showMapView();
}
// a resync's setup (sync.js): the host's rules and every team's picks and names, this device's own team's included
function lobbyApplyAll(S){
  if(!S) return; lobbyApply({rules:S.rules, teams:(S.teams||[]).filter(T=>T&&T.t!==1)});
  const T=(S.teams||[]).find(T=>T&&T.t===1); if(T){ putSlots(1,T.slots); setup.names.player[1]=cleanName(T.name); showPicks(); }
}
// the battlefield's buttons and hills slider showing setup.map (after it was set from outside: the host's, or the setup restored)
function syncMapUI(){
  $$('#mapOpts .seg[data-key]').forEach(s=>s.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(setup.map[s.dataset.key]))));
  if(setup.map.hills!=='random') $('#hills').value=setup.map.hills;
  setHills(setup.map.hills);
}

/* ---------- linking ---------- */
function linkLobby(){
  if(lobby.linked) return;
  const c=JSON.parse(JSON.stringify({mode:setup.mode, teams:setup.teams, teamSize:setup.teamSize, cpu:setup.cpu, slots:setup.slots, map:setup.map, names:setup.names}));
  lobby.keep=c; lobby.linked=true; lobby.sent=''; lobby.peerLinked=false;
  if(net.role==='guest'){ putSlots(1,c.slots[0]); setup.names.player[1]=c.names.player[0]; } // its own picks come along to its team
  setup.cpu=setup.cpu.map((_,t)=>t>1); // the two devices' teams are played by people, any others by the computer
}
function unlinkLobby(){
  if(!lobby.linked) return;
  if(playing()){ lobby.unlinkLater=true; return; } // (not under a match: back on the setup screen, lobbyShown)
  const c=lobby.keep; lobby.linked=false; lobby.keep=null; lobby.peerLinked=false; lobby.pending=null; lobby.unlinkLater=false;
  setup.mode=c.mode; setup.teams=c.teams; setup.teamSize=c.teamSize; setup.cpu=c.cpu; Object.assign(setup.map,c.map);
  setup.slots.forEach((_,t)=>putSlots(t,c.slots[t])); for(const k of ['player','cpu']) setup.names[k].forEach((_,t)=>{ setup.names[k][t]=c.names[k][t]; });
  markOut(); showPicks(); syncMapUI(); showMapView();
}
// the host links when the guest is there and the host is on the setup screen (not in a match of its own)
function lobbyCheck(){
  if(net.role==='host'&&net.state==='open'&&net.peer&&!lobby.linked&&onMenu()){ linkLobby(); showPicks(); netSend('lock',{on:false}); } // (a seat held for a match this page no longer has, let go)
  lobbySync(); lobbyShow();
}
// back on the setup screen (match.js showScreen): the match's seats freed, anything that waited for it done
function lobbyShown(){
  if(lobby.unlinkLater){ lobby.unlinkLater=false; unlinkLobby(); }
  if(lobby.linked&&net.role==='host') netSend('lock',{on:false});
  const m=lobby.pending; lobby.pending=null; if(m) lobbyHearSetup(m);
  lobbyCheck();
}
function lobbyHearSetup(m){
  if(net.role!=='guest') return;
  // the host on its setup while this device is still in their match: its page was reloaded, or it left while this one was away
  if(lobby.linked&&lockOn&&(playing()||resultShown())){ if(playing()&&phase!=='over') lobby.notice='That match ended on the host\u2019s device.'; unpause(); newGame(); }
  if(!onMenu()){ lobby.pending=m; return; } // (in a match of its own: links once it's back)
  linkLobby(); lobbyApply(m); lobbySync(); lobbyShow();
}
netOn('lobby',lobbyHearSetup);
netOn('picks',m=>{ if(!lobby.linked||net.role!=='host') return; putSlots(1,m.slots); setup.names.player[1]=cleanName(m.name); lobby.peerLinked=true; markOut(); showPicks(); lobbyShow(); });
netOn('bye',()=>{ unlinkLobby(); lobbyShow(); }); // the other device disconnected on purpose
netOn('seat',()=>{ lobby.sent=''; lobbyCheck(); });
netOn('peer',m=>{ lobby.sent=''; if(!m.on&&!lockOn) lobby.peerLinked=false; lobbyCheck(); }); // (in a match it waits for the other device: sync.js)
netOn('state',s=>{ if(s.state==='idle'||s.state==='full'||s.state==='off') unlinkLobby(); lobbyShow(); });

/* ---------- starting ---------- */
// a roster (match.js) as it came from the host: every slot of every team once, in order, a known vehicle in each; null if not
function cleanRoster(R){
  const n=setup.teams*setup.teamSize; if(!Array.isArray(R)||R.length!==n) return null;
  const out=R.map((r,i)=>({team:Math.floor(i/setup.teamSize), slot:i%setup.teamSize, type:r?.type, human:!!r?.human}));
  return out.every((r,i)=>R[i].team===r.team&&R[i].slot===r.slot&&Object.prototype.hasOwnProperty.call(VEH,r.type))?out:null;
}
function lobbyStart(){
  if(!lobby.linked||net.role!=='host'||!net.peer||!lobby.peerLinked) return;
  lobby.notice=''; const R=roster(); newMatch({roster:R, lock:true}); // (the map made for this stage: its seed and height go to the guest)
  netSend('lock',{on:true}); netSend('start',{roster:R, seed:matchSeed, viewH:terra.H0});
}
netOn('start',m=>{ if(!lobby.linked||net.role!=='guest') return; const R=cleanRoster(m.roster); // (from the setup, or a restart or rematch)
  if(R&&Number.isInteger(m.seed)&&m.seed>=0&&Number.isFinite(m.viewH)&&m.viewH>=100&&m.viewH<=10000){ lobby.notice=''; unpause(); } else return; newMatch({roster:R, seed:m.seed, viewH:m.viewH, lock:true}); });

/* ---------- the bar ---------- */
const otherName=()=>net.role==='host'?'Player 2':'the host';
function lobbyShow(){
  const bar=$('#netBar'), st=net.state, host=net.role==='host';
  bar.hidden=st==='off'||st==='idle'&&net.why!=='kicked'; // (off the relay, the Play over wifi button under Start match links: wifi.js)
  $('#wifiBtn').hidden=net.want||net.via==='rtc';
  // the rules' controls: only the host's while linked (the guest sees them greyed); the presets mean nothing linked
  for(const el of [$('#gameSeg'),$('#menu .countRow'),$('#mapOpts .opts')]){ el.inert=!setsRules(); el.classList.toggle('netRo',!setsRules()); }
  const start=$('#start');
  start.disabled=lobby.linked&&!(host&&net.state==='open'&&net.peer&&lobby.peerLinked);
  start.textContent=lobby.linked&&!host?'The host starts the match':'Start match';
  if(st==='off') return;
  let title='', sub='', qr=false, go=null, off=null;
  const btn=(label,fn)=>({label,fn});
  if(st==='full'&&net.why==='replaced'){ title='Linked in another tab'; sub='This game is open in another tab of this browser, and that one has the link now.';
    go=btn('Link this tab instead',()=>{ netState('idle'); joinNet(); }); }
  else if(st==='full'){ title='This server is in use'; sub=net.why==='version'?'It runs another version of the game: reload this page.':'Two devices are already linked on it.';
    go=btn('Try again',()=>{ netState('idle'); joinNet(); }); }
  else if(st==='idle'){ title='Play over wifi'; sub='The host disconnected this device.'; go=btn('Link again',joinNet); off=btn('Close',()=>{ netState('idle'); lobbyShow(); }); }
  else if(net.via==='rtc'&&!net.peer){ // the direct link dropped: only a new pair of codes brings it back
    title=lobby.linked?(host?'Player 2':'The host')+' dropped out':'The direct link ended'; sub='To carry on, press Link again here and on the other device, and scan the codes again.';
    go=btn('Link again',()=>wifiOpen('relink')); off=btn(lobby.linked?'Stop waiting':'Close',disconnect); }
  else if(st==='connecting'){ title='Linking…'; sub='Reaching the server.'; off=btn('Play on this device only',playAlone); }
  else if(st==='lost'){ title='Connection lost'; sub='Trying to reach the server again…'; off=btn('Play on this device only',playAlone); }
  else if(lobby.linked&&net.peer&&(host?lobby.peerLinked:true)){
    title=host?'Linked with Player 2':'Linked with the host';
    sub=host?'You set the game and pick your team, Player 2 picks theirs. Start when you\'re both ready.':'The host sets the game and starts the match. Pick your team\'s vehicles.';
    off=btn('Disconnect',disconnect); }
  else if(lobby.linked&&!net.peer){ title=(host?'Player 2':'The host')+' dropped out'; sub='Waiting for that device to come back…'; off=btn('Stop waiting',disconnect); }
  else if(lobby.linked||net.peer){ title='Linking…'; sub=host?'Player 2 is connected. Waiting for its setup screen.':'Waiting for the host\'s setup screen.'; off=btn('Play on this device only',playAlone); }
  else if(host){ qr=net.urls.length>0; title='Waiting for the other device';
    sub=net.urls.length?'Scan this code with its camera, or open '+joinURL(net.urls[0])+' on it. Both must be on the same wifi.'+(net.urls.length>1?' Other addresses to try: '+net.urls.slice(1).map(joinURL).join(', ')+'.':'')
      :'The server\'s computer isn\'t on a network. Connect it to the wifi and restart the server.';
    off=btn('Play on this device only',playAlone); }
  else { title='Waiting for a host'; sub='The device that set up the match left. The next device to open the page will host.'; off=btn('Play on this device only',playAlone); }
  if(lobby.notice) sub=lobby.notice+' '+sub;
  $('#netTitle').textContent=title; $('#netSub').textContent=sub;
  const cv=$('#netQR'); cv.hidden=!qr; if(qr&&cv.dataset.u!==net.urls[0]){ drawQR(cv,joinURL(net.urls[0]),132); cv.dataset.u=net.urls[0]; }
  for(const [el,b] of [[$('#netGo'),go],[$('#netOff'),off]]){ el.hidden=!b; if(b){ el.textContent=b.label; el.onclick=b.fn; } }
  bar.classList.toggle('linked',lobby.linked&&net.peer); bar.classList.toggle('qr',qr);
}
function joinNet(){ try{ sessionStorage.setItem(NET_STAY_KEY,'on'); } catch(e){} netJoin(); lobbyShow(); }
function playAlone(){ try{ sessionStorage.removeItem(NET_STAY_KEY); } catch(e){} if(lobby.linked) netSend('bye'); netLeave(); unlinkLobby(); lobbyShow(); }
// the host lets Player 2 go (its seat is free for another device) and waits again; the guest leaves
function disconnect(){ netSend('bye'); unlinkLobby(); if(net.role==='host'&&net.via==='ws') netSend('kick'); else { try{ sessionStorage.removeItem(NET_STAY_KEY); } catch(e){} netLeave(); } lobbyShow(); } // (the direct link just ends)

// served by the relay: joined at once when opened from the host's code (?wifi), or reloaded after joining; otherwise only from
// the Play over wifi button. The ?wifi comes off the address, so a reload after playing alone stays alone
const joinURL=u=>u+'?wifi';
document.addEventListener('DOMContentLoaded',()=>{ const asked=/[?&]wifi\b/.test(location.search);
  if(asked) try{ history.replaceState(null,'',location.pathname+location.hash); } catch(e){}
  netProbe().then(ok=>{ let stay=''; try{ stay=sessionStorage.getItem(NET_STAY_KEY)||''; } catch(e){}
    if(ok&&(asked||stay==='on')) joinNet(); lobbyShow(); }); });
