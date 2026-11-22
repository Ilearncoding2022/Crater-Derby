// Wifi play's setup screen: devices linked through the relay (net.js) share one setup. The host (the first device to join)
// sets the game: the mode, the number of teams and their size, the battlefield, and the vehicles and names of its own team (0) and
// of any computer teams (2 and 3). The guest picks its own team's (1). Each sends the part it owns whenever it changes, and the
// other shows it, greyed where it can't be touched. Only the host can start the match.
// With a server (Host only: net.serve) the host plays no team. It runs the match and shows it, and two players' devices play:
// Player 1 (the guest seat) team 0, Player 2 (guest2) team 1. Either player sets the rules and the computer's teams ('rules': the
// latest change wins), each picks its own team ('picks'), and the server keeps the one copy and sends all of it to both ('lobby').
// Each player presses Ready (its Start button); a change to the rules takes both Readys back (rv, the rules' version, counts the
// changes: a Ready said under older rules doesn't count), and the server starts the match once both are ready. A rematch or a
// restart starts once both players have asked for it ('again').
// Linking: the host links once the guest is connected (a server, at once) and the host is on the setup screen, and sends its part;
// a guest links on receiving that, and answers with its part (the host's Start waits for it). A device keeps a copy of its own
// setup from before it linked and gets it back on unlinking (a guest's first team's picks and name become its team's while linked).
// Unlinking: either side's Disconnect, or the host leaving. A device that only dropped out stays linked, and the others wait for it.
// With a server, a player's Disconnect ends a match under way for all (back on the setup), and the others stay linked.
// The bar over the teams (#netBar) says how things stand: the address and QR code for the other devices, linking, linked, waiting.
'use strict';

const NET_STAY_KEY='craterDerby.netStay'; // 'on': this tab joined the relay; 'serve': as the server (kept through reloads, for the tab's life, so a reload takes its seat back)
const lobby={linked:false, keep:null, sent:{}, peerLinked:false, pending:null, unlinkLater:false, notice:'', applying:false, // notice: why the last match ended, said on the bar until the next starts
  rv:0, ready:false, readyOf:[false,false], seen:new Set(), again:new Set()};
  // with a server: rv, the rules' version; ready, this player's own Ready; readyOf, both players' as the server has them; seen, the
  // players whose picks the server has; again, who has asked for a rematch or a restart
const isServer=()=>net.serve&&net.role==='host'; // this device serves only (Host only)
const serving=()=>net.serve&&lobby.linked; // linked with a server
// the seat that plays team t: with a server, Player 1 team 0 and Player 2 team 1; else the host team 0 and the guest team 1. The
// computer's teams are the host's
const teamDev=t=>net.serve?(t===0?'guest':t===1?'guest2':'host'):(t===1?'guest':'host');
// the team this device plays, linked: the host team 0, the guest team 1; with a server, Player 1 team 0, Player 2 team 1, the server none
const myTeam=()=>!lobby.linked?-1:net.serve?(net.role==='guest'?0:net.role==='guest2'?1:-1):(net.role==='host'?0:1);
// whether this device may change team t's picks and name (with a server, a player sets the computer's teams too, with the rules),
// and the game's rules (always, unlinked)
const ownsTeam=t=>!lobby.linked||(net.serve?isGuest(net.role)&&(t===myTeam()||t>1):teamDev(t)===net.role);
const setsRules=()=>!lobby.linked||(net.serve?isGuest(net.role):net.role==='host');
const onMenu=()=>!$('#menu').classList.contains('hidden');
// a seat as people call it
const seatName=r=>r==='host'?(net.serve?'the server':'the host'):net.serve?(r==='guest'?'Player 1':'Player 2'):'Player 2';
const otherPlayer=()=>net.role==='guest'?'guest2':'guest'; // (with a server: the other player's seat)

/* ---------- what each side sends ---------- */
const slotsOf=t=>setup.slots[t].map(S=>({veh:S.veh, cpu:!!S.cpu}));
const rulesOf=()=>({mode:setup.mode, teams:setup.teams, teamSize:setup.teamSize, map:Object.assign({},setup.map)});
const teamOf=t=>({t, slots:slotsOf(t), name:t>1?setup.names.cpu[t]:setup.names.player[t]});
function lobbyParts(){
  if(net.role==='host') return [net.serve?{t:'lobby', rules:rulesOf(), teams:[0,1,2,3].map(teamOf), rv:lobby.rv, ready:[...lobby.readyOf]}:{t:'lobby', rules:rulesOf(), teams:[0,2,3].map(teamOf)}];
  if(!net.serve) return [{t:'picks', slots:slotsOf(1), name:setup.names.player[1]}];
  const t=myTeam(); // (a player with a server: the rules, then its own team)
  return [{t:'rules', rules:rulesOf(), teams:[2,3].map(teamOf)}, {t:'picks', slots:slotsOf(t), name:setup.names.player[t], ready:lobby.ready, rv:lobby.rv}];
}
// sends this device's parts that changed since they last went (showPicks and showMapView call it after every change). A player's
// rules go only when this device changed them: as it takes the server's on, they count as sent (lobbyApply)
function lobbySync(){
  if(!lobby.linked||lockOn||net.state!=='open'||lobby.applying) return; // (not during a match: a guest would take it for the host's page reloaded)
  if(!(net.role==='host'?net.peers.size>0:net.peers.has('host'))) return;
  for(const m of lobbyParts()){ const s=JSON.stringify(m); if(s===lobby.sent[m.t]) continue; if(netSend(m.t,m)) lobby.sent[m.t]=s; }
}
const resend=()=>{ lobby.sent={rules:lobby.sent.rules}; }; // (everything again, but never a player's rules it didn't change)
// what comes in is checked: only known vehicles, modes, sizes and map options, names cut to length
const cleanVeh=v=>v==='random'||(typeof v==='string'&&Object.prototype.hasOwnProperty.call(VEH,v))?v:null;
const cleanName=n=>typeof n==='string'?n.replace(/\s+/g,' ').trim().slice(0,TEAM_NAME_MAX):'';
function putSlots(t,a){ setup.slots[t].forEach((S,s)=>{ const o=Array.isArray(a)?a[s]:null; S.veh=cleanVeh(o?.veh); S.cpu=!!o?.cpu; }); } // (into the same objects: the frames' handlers hold them)
// the rules and every team but this device's own
function lobbyApply(m){
  const R=m.rules||{};
  lobby.applying=true;
  try{
    if(R.mode==='dm'||R.mode==='koth') setup.mode=R.mode;
    if([2,3,4].includes(R.teams)) setup.teams=setup.mode==='koth'?2:R.teams;
    if(Number.isInteger(R.teamSize)) setup.teamSize=clamp(R.teamSize,1,teamCap(setup.teams));
    for(const k in MAP_OPTS){ const v=R.map?.[k]; if(v==='random'||MAP_OPTS[k].includes(v)) setup.map[k]=v; }
    for(const T of Array.isArray(m.teams)?m.teams:[]) if([0,1,2,3].includes(T?.t)&&T.t!==myTeam()){ putSlots(T.t,T.slots); setup.names[T.t>1?'cpu':'player'][T.t]=cleanName(T.name); }
    markOut(); showPicks(); syncMapUI(); showMapView();
  } finally { lobby.applying=false; }
  if(serving()&&isGuest(net.role)) lobby.sent.rules=JSON.stringify(lobbyParts()[0]); // (the server's rules, taken on: not this player's to send back)
}
// a resync's setup (sync.js): the host's rules and every team's picks and names, this device's own team's included
function lobbyApplyAll(S){
  if(!S) return; const me=myTeam();
  lobbyApply({rules:S.rules, teams:S.teams||[]});
  const T=(S.teams||[]).find(T=>T&&T.t===me); if(T){ putSlots(me,T.slots); setup.names.player[me]=cleanName(T.name); showPicks(); }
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
  Object.assign(lobby,{keep:c, linked:true, sent:{}, peerLinked:false, ready:false, readyOf:[false,false]}); lobby.seen.clear(); lobby.again.clear();
  if(isGuest(net.role)){ const t=myTeam(); putSlots(t,c.slots[0]); setup.names.player[t]=c.names.player[0]; } // its own picks come along to its team
  setup.cpu=setup.cpu.map((_,t)=>t>1); // the players' teams are played by people, any others by the computer
}
function unlinkLobby(){
  if(!lobby.linked) return;
  if(playing()){ lobby.unlinkLater=true; return; } // (not under a match: back on the setup screen, lobbyShown)
  const c=lobby.keep; Object.assign(lobby,{linked:false, keep:null, peerLinked:false, pending:null, unlinkLater:false, ready:false, readyOf:[false,false]}); lobby.seen.clear(); lobby.again.clear();
  setup.mode=c.mode; setup.teams=c.teams; setup.teamSize=c.teamSize; setup.cpu=c.cpu; Object.assign(setup.map,c.map);
  setup.slots.forEach((_,t)=>putSlots(t,c.slots[t])); for(const k of ['player','cpu']) setup.names[k].forEach((_,t)=>{ setup.names[k][t]=c.names[k][t]; });
  markOut(); showPicks(); syncMapUI(); showMapView(); againShow();
}
// the host links when the guest is there (a server, at once) and the host is on the setup screen (not in a match of its own)
function lobbyCheck(){
  if(net.role==='host'&&net.state==='open'&&(net.serve||net.peer)&&!lobby.linked&&onMenu()){ linkLobby(); showPicks(); netSend('lock',{on:false}); } // (a seat held for a match this page no longer has, let go)
  lobbySync(); lobbyShow();
}
// back on the setup screen (match.js showScreen): the match's seats freed, anything that waited for it done
function lobbyShown(){
  if(lobby.unlinkLater){ lobby.unlinkLater=false; unlinkLobby(); }
  if(lobby.linked&&net.role==='host') netSend('lock',{on:false});
  lobby.again.clear(); againShow();
  const m=lobby.pending; lobby.pending=null; if(m) lobbyHearSetup(m);
  lobbyCheck();
}
function lobbyHearSetup(m){
  if(!isGuest(net.role)||m.from!=='host') return;
  // the host on its setup while this device is still in their match: its page was reloaded, or it left while this one was away
  if(lobby.linked&&lockOn&&(playing()||resultShown())){ if(playing()&&phase!=='over') lobby.notice='That match ended on '+seatName('host')+'’s device.'; unpause(); newGame(); }
  if(!onMenu()){ lobby.pending=m; return; } // (in a match of its own: links once it's back)
  linkLobby();
  if(net.serve){ if(m.rv!==lobby.rv){ lobby.rv=m.rv; lobby.ready=false; } lobby.readyOf=Array.isArray(m.ready)?[!!m.ready[0],!!m.ready[1]]:[false,false]; } // (new rules: Ready again)
  lobbyApply(m); lobbySync(); lobbyShow();
}
netOn('lobby',lobbyHearSetup);
// a guest's team: the host's guest's, or with a server either player's (and its Ready, if said under the rules as they are now)
netOn('picks',m=>{ if(!lobby.linked||net.role!=='host') return;
  const t=net.serve?['guest','guest2'].indexOf(m.from):1; if(t<0) return;
  putSlots(t,m.slots); setup.names.player[t]=cleanName(m.name);
  if(net.serve){ lobby.seen.add(m.from); lobby.readyOf[t]=!!m.ready&&m.rv===lobby.rv; } else lobby.peerLinked=true;
  markOut(); showPicks(); lobbyShow(); lobbyGo(); });
// with a server, a player's rules and computer's teams (the server's copy is the one: it sends it to both). A change takes both Readys back
netOn('rules',m=>{ if(!lobby.linked||!isServer()||!isGuest(m.from)) return;
  const was=JSON.stringify([rulesOf(),teamOf(2),teamOf(3)]);
  lobbyApply({rules:m.rules, teams:(Array.isArray(m.teams)?m.teams:[]).filter(T=>T&&T.t>1)});
  if(JSON.stringify([rulesOf(),teamOf(2),teamOf(3)])!==was){ lobby.rv++; lobby.readyOf=[false,false]; }
  lobbySync(); lobbyShow(); });
netOn('bye',m=>{
  if(!net.serve||m.from==='host'){ unlinkLobby(); lobbyShow(); return; } // the other device disconnected on purpose (or the server)
  // with a server, a player left: a match under way ends for all, and the rest stay linked
  if(lobby.linked&&lockOn&&(playing()||resultShown())){ lobby.notice=seatName(m.from)+' left the match.'; unpause(); newGame(); }
  lobbyGone(m.from); lobbyShow(); });
netOn('seat',()=>{ resend(); lobbyCheck(); });
netOn('peer',m=>{ resend(); if(!m.on&&!lockOn) lobbyGone(m.role); lobbyCheck(); }); // (in a match it waits for the other device: sync.js)
netOn('state',s=>{ if(s.state==='idle'||s.state==='full'||s.state==='off') unlinkLobby(); lobbyShow(); });
// a guest gone from the setup (the host's view): its picks wanted again when it's back, and its Ready
function lobbyGone(r){
  if(!net.serve){ lobby.peerLinked=false; return; }
  if(isServer()&&isGuest(r)){ lobby.seen.delete(r); lobby.readyOf[r==='guest'?0:1]=false; }
}

/* ---------- starting ---------- */
// a roster (match.js) as it came from the host: every slot of every team once, in order, a known vehicle in each; null if not
function cleanRoster(R){
  const n=setup.teams*setup.teamSize; if(!Array.isArray(R)||R.length!==n) return null;
  const out=R.map((r,i)=>({team:Math.floor(i/setup.teamSize), slot:i%setup.teamSize, type:r?.type, human:!!r?.human}));
  return out.every((r,i)=>R[i].team===r.team&&R[i].slot===r.slot&&Object.prototype.hasOwnProperty.call(VEH,r.type))?out:null;
}
// every guest's picks in (with a server, both players')
const allIn=()=>net.serve?lobby.seen.has('guest')&&lobby.seen.has('guest2'):lobby.peerLinked;
function lobbyStart(){
  if(!lobby.linked||net.role!=='host'||!net.peer||!allIn()) return;
  lobby.notice=''; lobby.readyOf=[false,false]; lobby.again.clear(); unpause();
  const R=roster(); newMatch({roster:R, lock:true}); // (the map made for this stage: its seed and height go to the guests)
  netSend('lock',{on:true}); netSend('start',{roster:R, seed:matchSeed, viewH:terra.H0});
}
netOn('start',m=>{ if(!lobby.linked||!isGuest(net.role)) return; const R=cleanRoster(m.roster); // (from the setup, or a restart or rematch)
  if(R&&Number.isInteger(m.seed)&&m.seed>=0&&Number.isFinite(m.viewH)&&m.viewH>=100&&m.viewH<=10000){ lobby.notice=''; lobby.ready=false; lobby.again.clear(); againShow(); unpause(); } else return;
  newMatch({roster:R, seed:m.seed, viewH:m.viewH, lock:true}); });
// with a server: a player's Start is its Ready (pressed again, not ready after all); the server starts the match once both are
function lobbyReady(){ if(!serving()||!isGuest(net.role)) return; lobby.ready=!lobby.ready; lobbySync(); lobbyShow(); }
function lobbyGo(){ if(isServer()&&lobby.linked&&onMenu()&&lobby.readyOf[0]&&lobby.readyOf[1]) lobbyStart(); }
// with a server: a player's Rematch, or Restart match on the pause menu, asks for one; it starts once both players have asked
function lobbyAgain(){ if(!serving()||!isGuest(net.role)||!inMatch()||lobby.again.has(net.role)) return; lobby.again.add(net.role); netSend('again',{}); againShow(); }
netOn('again',m=>{ if(!serving()||!isGuest(m.from)||!inMatch()) return; lobby.again.add(m.from); againShow();
  if(isServer()&&lobby.again.has('guest')&&lobby.again.has('guest2')) lobbyStart(); });
// the Rematch and Restart match buttons: who has asked (with a server); the server's own are hidden (match.js)
function againShow(){
  const on=serving()&&isGuest(net.role), me=on&&lobby.again.has(net.role), them=on&&lobby.again.has(otherPlayer()), who=on?seatName(otherPlayer()):'';
  for(const [id,label,asks] of [['#rematch','Rematch','wants one'],['#pauseRestart','Restart match','wants to']]){ const b=$(id);
    b.textContent=me?'Waiting for '+who+'…':them?label+' ('+who+' '+asks+')':label; b.disabled=me; }
}

/* ---------- the bar ---------- */
// who this device is waiting for, by name: those away, or (none away) all the others
function otherName(){ const all=netNeeds(), away=all.filter(r=>!net.peers.has(r)); return (away.length?away:all).map(seatName).join(' and '); }
function lobbyShow(){
  const bar=$('#netBar'), st=net.state, host=net.role==='host', srv=isServer();
  bar.hidden=st==='off'||st==='idle'&&net.why!=='kicked'; // (off the relay, the Play over wifi button under Start match links: wifi.js)
  $('#wifiBtn').hidden=net.want||net.via==='rtc';
  // the rules' controls: only the host's while linked (a guest sees them greyed; with a server, the players'); the presets mean nothing linked
  for(const el of [$('#gameSeg'),$('#menu .countRow'),$('#mapOpts .opts')]){ el.inert=!setsRules(); el.classList.toggle('netRo',!setsRules()); }
  const start=$('#start');
  if(serving()){ // a player's Start is its Ready; the server's starts nothing
    const otherReady=lobby.readyOf[myTeam()===0?1:0], who=seatName(otherPlayer());
    start.disabled=srv||!(st==='open'&&net.peers.has('host'));
    start.textContent=srv?'The players start the match':lobby.ready?'Ready ✓ Waiting for '+who:otherReady?'Ready ('+who+' is)':'Ready';
    start.title=lobby.ready?'Press again if you’re not ready after all':'';
  } else {
    start.disabled=lobby.linked&&!(host&&net.state==='open'&&net.peer&&lobby.peerLinked);
    start.textContent=lobby.linked&&!host?'The host starts the match':'Start match'; start.title='';
  }
  if(st==='off') return;
  let title='', sub='', qr=false, go=null, off=null;
  const btn=(label,fn)=>({label,fn});
  const code=()=>{ qr=net.urls.length>0; return net.urls.length?'Open '+joinURL(net.urls[0])+' or scan this code. All must be on the same wifi.'+(net.urls.length>1?' Other addresses to try: '+net.urls.slice(1).map(joinURL).join(', ')+'.':'')
    :noNet(); };
  if(st==='full'&&net.why==='replaced'){ title='Linked in another tab'; sub='This game is open in another tab of this browser, and that one has the link now.';
    go=btn('Link this tab instead',()=>{ netState('idle'); joinNet(); }); }
  else if(st==='full'&&net.why==='hosted'){ title='Another device hosts'; sub='Another device is already hosting on this server. Link this one as a player instead.';
    go=btn('Link as a player',()=>{ netState('idle'); joinNet(); }); off=btn('Close',()=>{ netState('idle'); lobbyShow(); }); }
  else if(st==='full'){ title='This server is in use'; sub=net.why==='version'?'It runs another version of the game: reload this page.':'All the devices it has room for are already linked.';
    go=btn('Try again',()=>{ netState('idle'); joinNet(); }); }
  else if(st==='idle'){ title='Play over wifi'; sub='The host disconnected this device.'; go=btn('Link again',joinNet); off=btn('Close',()=>{ netState('idle'); lobbyShow(); }); }
  else if(net.via==='rtc'&&!net.peer){ // the direct link dropped: only a new pair of codes brings it back
    title=lobby.linked?(host?'Player 2':'The host')+' dropped out':'The direct link ended'; sub='To carry on, press Link again here and on the other device, and scan the codes again.';
    go=btn('Link again',()=>wifiOpen('relink')); off=btn(lobby.linked?'Stop waiting':'Close',disconnect); }
  else if(st==='connecting'){ title='Linking…'; sub='Reaching the server.'; off=btn('Play on this device only',playAlone); }
  else if(st==='lost'){ title='Connection lost'; sub='Trying to reach the server again…'; off=btn('Play on this device only',playAlone); }
  else if(srv){ // the server: who's here, and the code for whoever isn't
    const ps=['guest','guest2'], here=ps.filter(r=>net.peers.has(r)&&(!lobby.linked||lobby.seen.has(r))), away=ps.filter(r=>!here.includes(r)), ready=ps.filter((r,t)=>lobby.readyOf[t]);
    if(away.length){ title=here.length?seatName(here[0])+' is linked. Waiting for '+seatName(away[0]):'Waiting for the players'; sub='This device runs the match and shows it. On each player\'s device: '+code(); }
    else { title='Both players linked'; sub='They set the game and pick their teams on their devices, then press Ready: the match starts here.'+(ready.length?' '+ready.map(seatName).join(' and ')+(ready.length>1?' are':' is')+' ready.':''); }
    off=btn('Stop hosting',playAlone); }
  else if(net.serve&&lobby.linked){ // a player, with a server
    const me=seatName(net.role), other=otherPlayer();
    if(!net.peers.has('host')){ title='The server dropped out'; sub='Waiting for it to come back…'; off=btn('Stop waiting',disconnect); }
    else if(!net.peers.has(other)){ title='You\'re '+me+'. Waiting for '+seatName(other); sub='They scan the code on the server\'s screen. Meanwhile, set the game and pick your team.'; off=btn('Disconnect',disconnect); }
    else { title='Linked: you\'re '+me; sub='Either player sets the game. Pick your team, then press Ready: the match starts on the server once you both are.'; off=btn('Disconnect',disconnect); } }
  else if(net.serve){ title='Linking…'; sub=net.peers.has('host')?'Waiting for the server\'s setup screen.':'Waiting for the server.'; off=btn('Play on this device only',playAlone); }
  else if(lobby.linked&&net.peer&&(host?lobby.peerLinked:true)){
    title=host?'Linked with Player 2':'Linked with the host';
    sub=host?'You set the game and pick your team, Player 2 picks theirs. Start when you\'re both ready.':'The host sets the game and starts the match. Pick your team\'s vehicles.';
    off=btn('Disconnect',disconnect); }
  else if(lobby.linked&&!net.peer){ title=(host?'Player 2':'The host')+' dropped out'; sub='Waiting for that device to come back…'; off=btn('Stop waiting',disconnect); }
  else if(lobby.linked||net.peer){ title='Linking…'; sub=host?'Player 2 is connected. Waiting for its setup screen.':'Waiting for the host\'s setup screen.'; off=btn('Play on this device only',playAlone); }
  else if(host){ title='Waiting for the other device';
    sub=net.urls.length?'Scan this code with its camera, or open '+joinURL(net.urls[0])+' on it. Both must be on the same wifi.'+(net.urls.length>1?' Other addresses to try: '+net.urls.slice(1).map(joinURL).join(', ')+'.':'')
      :noNet();
    qr=net.urls.length>0; off=btn('Play on this device only',playAlone); }
  else { title='Waiting for a host'; sub='The device that set up the match left. The next device to open the page will host.'; off=btn('Play on this device only',playAlone); }
  if(lobby.notice) sub=lobby.notice+' '+sub;
  $('#netTitle').textContent=title; $('#netSub').textContent=sub;
  const cv=$('#netQR'); cv.hidden=!qr; if(qr&&cv.dataset.u!==net.urls[0]){ drawQR(cv,joinURL(net.urls[0]),132); cv.dataset.u=net.urls[0]; }
  for(const [el,b] of [[$('#netGo'),go],[$('#netOff'),off]]){ el.hidden=!b; if(b){ el.textContent=b.label; el.onclick=b.fn; } }
  bar.classList.toggle('linked',lobby.linked&&net.peer); bar.classList.toggle('qr',qr);
}
// the relay found no network to be reached on (in the app the relay is the phone's own)
const noNet=()=>inApp?'This phone isn\'t on a wifi network. Join one, or turn on this phone\'s hotspot and connect the other device to it.'
  :'The server\'s computer isn\'t on a network. Connect it to the wifi and restart the server.';
// serve: as the server only (Host only)
function joinNet(serve){ try{ sessionStorage.setItem(NET_STAY_KEY,serve===true?'serve':'on'); } catch(e){} netJoin(serve===true); lobbyShow(); }
function playAlone(){ try{ sessionStorage.removeItem(NET_STAY_KEY); } catch(e){} if(lobby.linked) netSend('bye'); netLeave(); unlinkLobby(); lobbyShow(); }
// the host lets Player 2 go (its seat is free for another device) and waits again; a guest leaves, and so does a server (its
// players are let go: the relay)
function disconnect(){ netSend('bye'); unlinkLobby(); if(net.role==='host'&&net.via==='ws'&&!net.serve) netSend('kick'); else { try{ sessionStorage.removeItem(NET_STAY_KEY); } catch(e){} netLeave(); } lobbyShow(); } // (the direct link just ends)

// served by the relay: joined at once when opened from the host's code (?wifi), as the server from Host Crater Derby.bat (?serve),
// or reloaded after joining; otherwise only from the Play over wifi button. The ?wifi or ?serve comes off the address, so a reload
// after playing alone stays alone
const joinURL=u=>u+'?wifi';
document.addEventListener('DOMContentLoaded',()=>{ const asked=/[?&]wifi\b/.test(location.search), serve=/[?&]serve\b/.test(location.search);
  if(asked||serve) try{ history.replaceState(null,'',location.pathname+location.hash); } catch(e){}
  netProbe().then(ok=>{ let stay=''; try{ stay=sessionStorage.getItem(NET_STAY_KEY)||''; } catch(e){}
    if(ok&&(serve||stay==='serve')) joinNet(true); else if(ok&&(asked||stay==='on')) joinNet(); lobbyShow(); }); });
