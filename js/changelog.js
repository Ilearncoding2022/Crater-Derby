// What's new: the list of releases (newest first) and the dialog that opens from the version beside the title. Its tabs show the
// releases from this week, last week, and before that back to 30 days ago (weeks by the calendar, Monday to Sunday), each release a
// heading with its date and a list of its changes. A release adds its entry at the top of CHANGELOG, dated the day it is tagged.
'use strict';

const CHANGELOG=[
  {v:'0.49.0', d:'2026-11-21', t:'An app for Android phones', c:[
    'Crater Derby now comes as an Android app: full screen in landscape, the screen kept on, and it plays without internet',
    'The phone can host a wifi match itself and play in it: Play over wifi, then Host and play, and the other device scans the code',
    'The other device plays in its browser, or in the app on another phone with Join a host',
    'Both devices on the same wifi, or the other one on the host phone\'s own hotspot',
    'While two devices are linked, the app keeps hosting with a notification if you switch to another app, and the match waits for you',
    'The Back button closes a box, pauses a match, or leaves another host\'s game for your own',
    'Show my code and Scan a code still link two devices directly, by camera'
  ]},
  {v:'0.48.0', d:'2026-10-10', t:'A walking Turtle and smaller wrecks', c:[
    'The Turtle and the Turtle Warrior now walk, stepping leg by leg, instead of bouncing along like a machine',
    'The Turtle Warrior stands up straight on a slope, its feet planted on the ground, and aims from the level',
    'Destroyed vehicles shrink to half their size as they go over, so wrecks clutter the field less',
    'Carapace Run: the shell now blows up against the vehicle it bumps, which takes the blast as well',
    'Carapace Run: a wall too steep to climb turns the shell back, instead of it appearing on top of the wall or jumping up a cliff mid-fall',
    'Staff Leap: ground between the Warrior and a vehicle now shields it from the sweep',
    'Staff Leap: no far-end blast past the edge of the world, where it used to hurt the Warrior',
    'King of the Hill: a destroyed Turtle Warrior comes back as the Turtle, its switch ready',
    'A computer Turtle whose Carapace Run cannot reach drives closer, or else withdraws into its shell'
  ]},
  {v:'0.47.0', d:'2026-10-10', t:'A computer that only hosts', c:[
    'Wifi play: a computer can now host a match without playing in it, showing the whole match on its screen while two other devices play each other',
    'Start it with Host Crater Derby.bat, or Play over wifi then Host only in a game Play Crater Derby.bat opened',
    'Both players scan the code on its screen: the first is Player 1, the second Player 2',
    'Either player sets the game and the computer teams, each picks their own team, and the match starts once both press Ready',
    'Rematch and Restart match start once both players have asked for them',
    'If a player drops out, the other two wait for them to come back',
    'Fixed: Play Crater Derby.bat always said Node.js was missing, even when it was installed'
  ]},
  {v:'0.46.0', d:'2026-10-10', t:'The Turtle replaces the Treebuchet', c:[
    'A new Earth vehicle: the Turtle, a desert tortoise in a teal scarf, takes the Treebuchet\'s place',
    'Carapace Run: a shell skids along the ground as far as you charge, bumps the first vehicle it meets, slides back 100 and blows up',
    'Withdraw: no shot, the Turtle pulls into its shell and takes half damage until its next turn',
    'Its ultimate needs no charge: it stands up as the Turtle Warrior (or drops back down), and can still fire that turn, then can\'t switch again for two of its turns',
    'The Turtle Warrior\'s Triple Hop leaps and hops on twice, each landing boring a deep shaft; its Staff Leap jumps ahead and sweeps everything in front with its staff',
    'The Turtle\'s card in the gallery films the shots of both forms'
  ]},
  {v:'0.45.1', d:'2026-10-10', t:'Matches start again', c:[
    'Fixed: in 0.45.0 a match opened on an empty screen, with no ground, vehicles or team names'
  ]},
  {v:'0.45.0', d:'2026-10-10', t:'Touch controls and a clearer turn', c:[
    'Phones and tablets: tall see-through drive buttons in the battlefield\'s lower corners, brighter while held',
    'Phones and tablets: an aim slider under the full screen button, its knob showing the angle in your team\'s colour',
    'Both show only on your own turn, over wifi too',
    'A phone on its side gets a taller control bar with bigger buttons',
    'The team to move blinks its name and its vehicle\'s card once a second, the card\'s ring flashing the team colour',
    'Phones: the ground no longer shows lighter stripes where shots have landed'
  ]},
  {v:'0.44.1', d:'2026-10-10', t:'Vehicles shown on the joining device', c:[
    'Wifi play: the device that joins no longer loses sight of the vehicles (and their health tags and the minimap) after the first turn change'
  ]},
  {v:'0.44.0', d:'2026-10-10', t:'Smoother match start and less lag over wifi', c:[
    'A match no longer freezes on its first banner while the graphics card catches up: the loading screen now waits for it piece by piece',
    'A phone going full screen while a match loads no longer starts play on a map still being repainted',
    'The glows every match uses are made before play, not at the first shot',
    'Wifi play: what you do reaches the other device the moment you do it, not up to a twentieth of a second later',
    'Wifi play: both devices keep the connection awake during a match, so a phone\'s wifi no longer holds messages back',
    'Wifi play: the other player\'s aim dial sweeps smoothly instead of stepping',
    'Wifi play: a turn change no longer repaints the ground on the other device when nothing differs'
  ]},
  {v:'0.43.0', d:'2026-10-10', t:'Play over wifi button and what\'s new', c:[
    'A Play over wifi button under Start match, with two ways to link two devices',
    'Through a computer: double-click Play Crater Derby.bat to start the game with its wifi server, then the other device scans a code with its camera',
    'Direct, by camera: no server, each device opens the game file and scans the other\'s code with its own camera',
    'A direct link that drops mid-match can be picked back up with Link again on both devices',
    'The game no longer links to wifi by itself when opened from the server: only from the button or the host\'s code',
    'Tap the version beside the title for what\'s new: every update this week, last week and before'
  ]},
  {v:'0.42.0', d:'2026-10-10', t:'Wifi play kept in step, bug fixes and the Stink Bomb\'s cloud', c:[
    'Wifi play: both devices back in step at the end of a turn after a dropout mid-shot, and identical mid-turn',
    'Wifi play: a held seat frees up after a while, a duplicated tab is turned away, and a turn picked back up keeps its time',
    'The computer\'s Twister and Flame Breath mind its teammates',
    'Resizing the window moves crates, ice, lava, clouds and mines with the ground',
    'Pieces knocked off a cave roof start inside the cave; a knock into the hazard counts as a KO',
    'A drawn one-on-one King of the Hill gets the right title',
    'Stink Bomb: its cloud fills caves, stops at walls and fades over the hazard; where two overlap only the worse one stings',
    'The computer bombs enemies close by with the Stink Bomb'
  ]},
  {v:'0.41.0', d:'2026-10-09', t:'Wifi play', c:[
    'Two devices on the same wifi play one match, each on its own screen: scan the QR code to join',
    'A shared setup: the host sets the game, each device picks its own team',
    'Shared pause, restart, rematch and New game',
    'A device that drops out or reloads is picked back up where it left off'
  ]},
  {v:'0.40.0', d:'2026-10-09', t:'Shell Roll and bug fixes', c:[
    'The Dung Beetle\'s Shell Roll replaces the Kick Ball: it curls up, rolls out as far as the charge sets (up to 600), climbing anything, hits each enemy once for 22 and rolls home untouchable',
    'No more loading hang after Restart, and an error in one frame no longer freezes the game',
    'The computer obeys Root Snare and Frost Mine',
    'King of the Hill respawns clear away embers and frost',
    'Switching windows lets go of held keys',
    'Vehicles no longer pass up through rock, and one under the hazard\'s surface sinks'
  ]},
  {v:'0.39.0', d:'2026-10-09', t:'Musk burst and flowing lava', c:[
    'Musk Spray is a burst round the Skunk with no aiming: the charge sets its reach, and the tighter it is the harder it hits, blowing away and leaving reeking everything it reaches',
    'Lava runs down slopes until it settles in a hollow',
    'The Drill Charge\'s film in the gallery shows it tunnelling under the ridge',
    'Computer players never stall waiting for a full charge',
    'King of the Hill: the zone is 20% wider and teams start partway up the hill'
  ]},
  {v:'0.38.0', d:'2026-10-07', t:'Windsurfer, Gust Ball and Treebuchet', c:[
    'The Land Yacht becomes the Windsurfer; its Sandblaster becomes the Gust Ball, which loops as it flies and blows vehicles away',
    'The Box Kite Bomb dives three times as fast',
    'The Oak becomes the Treebuchet',
    'Bigger Berm Shot mounds and Glacier Drop walls; ice breaks twice as far from a blast',
    'Frost Mines shatter when another team\'s blast reaches them',
    'King of the Hill: all bedrock, no Bulldozer, and each team\'s vehicles spread out along its side',
    'Setup: the gallery sorted by name, shot panels in two rows with a damage line, and a teams × tanks row'
  ]},
  {v:'0.37.1', d:'2026-10-06', t:'Drive through storms', c:[
    'Vehicles can drive through lightning columns (10 damage each time) and cyclones (no effect on vehicles)'
  ]},
  {v:'0.37.0', d:'2026-10-06', t:'Compact setup bar and a solid hill', c:[
    'A setup bar half the height: the game mode beside picture-only presets, the team counts under them and one caption',
    'King of the Hill\'s hill is twice as tall, steeper and can\'t be dug; shots passing under it glow',
    'The Drill Charge drills three times as fast, aims down to -30 and only goes off where it breaks out into open air'
  ]},
  {v:'0.36.0', d:'2026-10-06', t:'Wave 5: five new vehicles', c:[
    'Snowmobile (Water): skis that glide and bridge dips; Icicle Lance, Frost Mine and Glacier Drop',
    'Fire Salamander (Fire): clings to any slope and shrugs off fire; Fire Spit, Sticky Ember and Ember Rain',
    'Half-track (Steel): a gun that swings right over to fire behind; Ricochet Round, MG Burst and Rocket Rack',
    'Land Yacht (Sky): cheaper moves with the wind behind it; Box Kite Bomb, Sandblaster and Twister',
    'Bulldozer (Earth): plows through heaps; Rock Lob, Berm Shot and Deep Dig',
    'The roster is now twenty, four to each element'
  ]},
  {v:'0.35.0', d:'2026-10-05', t:'King of the Hill', c:[
    'A second game mode: two teams fight over a zone round the summit of a hill that closes in every minute',
    'Each vehicle in the zone scores 2 at a turn change while its team holds it alone, 1 while it is shared, and 5 more at the 8:00 final whistle',
    'Destroyed vehicles sit out two turns and come back at their base',
    'Sudden Death\'s lightning strikes only outside the zone'
  ]},
  {v:'0.34.0', d:'2026-10-05', t:'The Porcupine becomes the Ironhog', c:[
    'An armoured porcupine with chrome spikes that fall away as it fires and grow back, a spiked mace tail and a quill pod, keeping its old face',
    'Its specs card rates its damage 3'
  ]},
  {v:'0.33.0', d:'2026-10-05', t:'Random time of day and a new top bar', c:[
    'Each match is set at one random time of day',
    'Roster chips for every vehicle, one-on-one too, with a picture, HP and health',
    'The clock and Sudden Death chip in the middle of the top bar, the wind gauge beside them on the side the wind blows to',
    'Sudden Death lightning does 10 (was 5)',
    'Fixed a crash starting some matches'
  ]},
  {v:'0.32.0', d:'2026-10-04', t:'Cave variety', c:[
    'Caves have 0 to 3 openings: ramps out through the top or a hill\'s face, and vertical shafts',
    'Winding passages, chambers with stalactites and broken pillars, and branches; nothing traps a vehicle',
    'About half of sealed caves hold a crate',
    'The Frog\'s computer aims Tongue Lash straight',
    'Fixed: the Grapple Anchor freezing the camera, hit bits drawn as drill bits, weather lightning digging craters'
  ]},
  {v:'0.31.0', d:'2026-10-04', t:'Match loading and smoother play', c:[
    'A loading screen before each match builds the map and skies up front',
    'Far fewer stutters in play: blasts rebuild only the ground they touch, and the picture no longer blurs over another tab\'s lag'
  ]},
  {v:'0.30.0', d:'2026-10-04', t:'The Phoenix', c:[
    'The Thunderbird becomes the Phoenix: a lean gold phoenix with lantern streamers and lightning crackling off it',
    'Caves up to three times bigger',
    'Gallery vehicles drive on the spot'
  ]},
  {v:'0.29.0', d:'2026-10-04', t:'Sudden Death storm', c:[
    'Sudden Death at 5:00 or 5 turns each: double damage, an ultimate charge every turn, rain, and lightning on every vehicle at every turn change',
    'Lightning comes straight down and stops at cover',
    'No fall damage (the hazard still knocks you out)',
    'Shots no longer pass through cave walls; cyclones stop at the ground',
    'Dragonfire: one big fireball and six small ones in a fan',
    'Hovering vehicles sit nearer the ground, and ground attacks hit them',
    'Each vehicle keeps last turn\'s shot',
    'An A-Z / Elements switch over the gallery'
  ]},
  {v:'0.28.2', d:'2026-10-04', t:'The Dragon\'s wreck', c:[
    'The Dragon\'s wreck coils up with its head hanging over the side'
  ]},
  {v:'0.28.1', d:'2026-10-04', t:'The Lantern Serpent', c:[
    'The Dragon becomes a Lantern Serpent, one smooth body swimming through the air'
  ]},
  {v:'0.28.0', d:'2026-10-04', t:'Wave 4: three new vehicles', c:[
    'Crocodile (Water): Water Bomb, Mud Flick and the Death Roll',
    'Drill Mole (Steel): Drill Charge, Rivet Burst and Cave-In',
    'Dragon (Fire): Fireball and its lava',
    'The roster is now fifteen, three to each element'
  ]},
  {v:'0.27.0', d:'2026-10-03', t:'Smooth 4v4', c:[
    'Health tags no longer stall a frame in big matches',
    'At most about 120 frames a second',
    'A built-in performance recorder (the ` key)'
  ]},
  {v:'0.26.1', d:'2026-10-03', t:'Setup layout', c:[
    'Five gallery cards across, narrower team panels and smaller roster names',
    'The elements ring in the top-left corner',
    'The camera sits higher over high ground'
  ]},
  {v:'0.26.0', d:'2026-10-03', t:'A taller world', c:[
    'Twice the gap over the hazard, and caves on every map',
    'The camera follows vehicles and shells up and down',
    'Human versus AI by default; mirrored team panels',
    'A smaller storm glow'
  ]},
  {v:'0.25.0', d:'2026-10-03', t:'Caves', c:[
    'Caves in the ground',
    'Tiers always have three levels',
    'Deeper ground over the hazard',
    'Smaller and fewer diamonds',
    'The Porcupine is weaker',
    'The version shown beside the title'
  ]},
  {v:'0.24.1', d:'2026-10-03', t:'Late-game performance', c:[
    'Smoother late matches: lighter whole-map lightning, cheaper salvos and thinner wreck smoke'
  ]},
  {v:'0.24.0', d:'2026-10-03', t:'Up to four teams', c:[
    '2, 3 or 4 teams, free for all, with any mix of players and computers',
    'Team 3 green, team 4 yellow',
    'Turns go round the teams, skipping any that are out',
    'A results podium ranked by the order teams fell'
  ]},
  {v:'0.23.0', d:'2026-10-03', t:'Elements', c:[
    'Each vehicle has an element, and each element hits the next in the ring 10% harder',
    'The element pentagon, with an arrow from each element to the one it beats',
    'Vehicle details show the element chain',
    'Smoother play: lighter smoke and stink, a quicker computer player'
  ]},
  {v:'0.22.1', d:'2026-10-02', t:'Lasting lightning', c:[
    'Whole-map lightning starts at 5:00 every match and lasts until the end'
  ]},
  {v:'0.22.0', d:'2026-10-02', t:'Predictable cyclones', c:[
    'Cyclones fling a shell on with its own speed plus a push: more power always carries farther',
    'After 5:00, lightning covers the whole map',
    'Health tags float clear of the vehicles',
    'The Drifter aims from -20° to 120°'
  ]},
  {v:'0.21.0', d:'2026-10-02', t:'Treebuchet Oak and Sudden Death', c:[
    'The Oak is a trebuchet: its arm whips up and lets the acorn go along the aim',
    'Sudden Death: double damage plus an ultimate charge every turn'
  ]},
  {v:'0.20.0', d:'2026-10-02', t:'Die-cast vehicles', c:[
    'Vehicles painted like die-cast models, with chrome and clear coat',
    'Gallery cards stand each model on a polished floor',
    'Vehicles keep their facing between turns'
  ]},
  {v:'0.19.0', d:'2026-10-02', t:'Rhino beetle and lightning storms', c:[
    'The Dung Beetle redrawn as a rhinoceros beetle',
    'Lightning storms with big forked strikes from above the view',
    'Explosions no longer drop frames in team battles'
  ]},
  {v:'0.18.0', d:'2026-10-02', t:'Twin Jets and vehicle ratings', c:[
    'Vehicle details with four 1-5 ratings: Health, Mobility, Aim and Damage',
    'The Pistol Shrimp\'s Twin Jets replace Ricochet Snap',
    'Splitter, Cluster Storm and Twin Jets blast tunnels',
    'Buried diamonds show through the ground'
  ]},
  {v:'0.17.0', d:'2026-10-02', t:'Diamonds and Drag-Shoot', c:[
    'Diamonds in the ground that bounce shells once',
    'Drag-Shoot beside Hold-Shoot',
    'A 25% stronger top of the power bar',
    'Random all for both teams',
    'Vehicles 15% smaller'
  ]},
  {v:'0.16.0', d:'2026-10-01', t:'Shot films and supply crates', c:[
    'Shot films in the vehicle gallery',
    'Team names, a fuel gauge and a slimmer HUD',
    'Supply crates, hit-stop and a kill cam'
  ]},
  {v:'0.15.0', d:'2026-10-01', t:'Signature hits', c:[
    'Every vehicle\'s shots hit with their own effect',
    'Skunks take 75% from other Skunks\' stink',
    'Fixed late-match slowdowns and a Boulder that could roll forever'
  ]},
  {v:'0.14.0', d:'2026-10-01', t:'Wave 3', c:[
    'Thunderbird: shots that ride the wind and lightning that arcs downwind',
    'Porcupine: quills that stick, then drive home on the next blast',
    'Dung Beetle: dung balls that roll on, growing as they go'
  ]},
  {v:'0.13.0', d:'2026-09-30', t:'The Skunk and the Pistol Shrimp', c:[
    'Skunk: stink clouds that drift with the wind',
    'Pistol Shrimp: dead-straight snaps, ricochets and a Boiling Bubble'
  ]},
  {v:'0.12.0', d:'2026-09-30', t:'Double damage', c:[
    'Double damage after 5 turns each',
    'A bigger, pulsing turn marker',
    'Softer weakest shots'
  ]},
  {v:'0.11.0', d:'2026-09-30', t:'Drag-and-drop setup', c:[
    'Fill each team by dragging vehicles from the gallery',
    'A results screen with both teams',
    'Driving left or right turns the vehicle'
  ]},
  {v:'0.10.0', d:'2026-09-30', t:'Team battles', c:[
    'Two teams of one to four vehicles, each driven by a player or the computer',
    'A computer that picks targets, spares its team and drives into range',
    'Smoother explosions'
  ]},
  {v:'0.9.0', d:'2026-09-29', t:'Weather', c:[
    'Lightning columns that charge shells, and cyclones that fling them',
    'Vehicle HP doubled',
    'Wheel zoom'
  ]},
  {v:'0.8.0', d:'2026-09-29', t:'New terrain', c:[
    'Destructible ground in one piece, islands or tiers, over a hazard',
    'Falling in means you lose',
    'Blast knockback and ground that crumbles when cut loose'
  ]},
  {v:'0.7.0', d:'2026-09-29', t:'The Oak and the Frog', c:[
    'Two new vehicles: the Oak and the Frog',
    'Health tags over the vehicles',
    'A bigger wind gauge'
  ]},
  {v:'0.6.0', d:'2026-09-29', t:'Map options', c:[
    'Pick the time of day, ground, map size and hills, with a live preview',
    'Both sides pick from one set of vehicle cards'
  ]},
  {v:'0.5.0', d:'2026-09-29', t:'Grapple Anchor', c:[
    'The Drifter\'s Grapple Anchor replaces the Dirt Clod',
    'Thunderhead strikes five times',
    'A long-flight bonus'
  ]},
  {v:'0.4.0', d:'2026-09-28', t:'Aim dial and phones', c:[
    'An aim dial with an aim range for each vehicle',
    'A phone layout and full screen',
    'Ultimate charges; the Drifter airship'
  ]},
  {v:'0.3.0', d:'2026-09-28', t:'Three weapons each', c:[
    'Three weapons per vehicle: two standard and one ultimate',
    'Pause, zoom out and look up',
    'Bigger blasts'
  ]}
];
const LOG_TABS=['this','last','before'], LOG_BACK=30; // the tabs, and how many days back the last one reaches
const LOG_NONE={this:'No updates this week.', last:'No updates last week.', before:'No older updates in the past '+LOG_BACK+' days.'};

let logTab='this'; // the tab showing
// whole days from release date d ('yyyy-mm-dd') to today, on this device's calendar
function daysAgo(d){ const [y,m,dd]=d.split('-').map(Number), now=new Date(); return Math.round((new Date(now.getFullYear(),now.getMonth(),now.getDate())-new Date(y,m-1,dd))/864e5); }
const weekDay=()=>(new Date().getDay()+6)%7; // days since this week's Monday (0 on a Monday)
function logIn(tab){
  const w=weekDay();
  return CHANGELOG.filter(r=>{ const n=daysAgo(r.d); return tab==='this'?n<=w:tab==='last'?n>w&&n<=w+7:n>w+7&&n<=LOG_BACK; });
}
const logDate=d=>{ const [y,m,dd]=d.split('-').map(Number); return new Date(y,m-1,dd).toLocaleDateString(undefined,{day:'numeric',month:'short'}); };
const logAgo=d=>{ const n=daysAgo(d); return n<=0?'today':n===1?'yesterday':n+' days ago'; };
function logEl(tag,cls,text){ const e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e; }
function drawLog(){
  for(const b of $('#logTabs').children){ const on=b.dataset.tab===logTab; b.classList.toggle('on',on); b.setAttribute('aria-selected',on); b.tabIndex=on?0:-1;
    b.querySelector('.n').textContent=logIn(b.dataset.tab).length; }
  const L=$('#logList'), list=logIn(logTab); L.replaceChildren(); L.scrollTop=0;
  if(!list.length){ const last=logTab!=='before'&&CHANGELOG[0];
    L.append(logEl('p','logNone',LOG_NONE[logTab]+(last?' The last was v'+last.v+', '+logAgo(last.d)+' ('+logDate(last.d)+').':''))); return; }
  for(const r of list){
    const s=logEl('section','logRel'), h=logEl('h3');
    h.append(logEl('span','v','v'+r.v),logEl('span','t',r.t),logEl('span','d',logDate(r.d)+' · '+logAgo(r.d)));
    const ul=logEl('ul'); for(const c of r.c) ul.append(logEl('li',null,c));
    s.append(h,ul); L.append(s);
  }
}
function openChangelog(){
  logTab=LOG_TABS.find(t=>logIn(t).length)||LOG_TABS[0]; // the most recent tab with something in it
  drawLog(); $('#changelog').classList.remove('hidden'); $('#logTabs .on').focus();
}
function closeChangelog(){
  if($('#changelog').classList.contains('hidden')) return;
  $('#changelog').classList.add('hidden'); if(!$('#menu').classList.contains('hidden')) $('#verBtn').focus(); // (not if a match took over the screen)
}
$('#verBtn').addEventListener('click',openChangelog);
$('#logClose').addEventListener('click',closeChangelog);
$('#changelog').addEventListener('click',e=>{ if(e.target.id==='changelog') closeChangelog(); }); // a click on the backdrop
$('#logTabs').addEventListener('click',e=>{ const b=e.target.closest('button'); if(b){ logTab=b.dataset.tab; drawLog(); } });
$('#logTabs').addEventListener('keydown',e=>{ // arrow keys move along the tabs
  const k={ArrowLeft:-1,ArrowRight:1}[e.key]; if(!k) return; e.preventDefault();
  const i=(LOG_TABS.indexOf(logTab)+k+LOG_TABS.length)%LOG_TABS.length; logTab=LOG_TABS[i]; drawLog(); $('#logTabs .on').focus();
});
window.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#changelog').classList.contains('hidden')){ e.preventDefault(); closeChangelog(); } });
