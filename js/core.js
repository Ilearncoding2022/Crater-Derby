// Helpers, tuning constants, vehicle stats and the shared match state every other file reads
'use strict';

const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// inside the Android app (android/, app.js): its WebView gives every page the CraterApp bridge. It's full screen already, and hosts wifi play itself
const inApp=typeof window.CraterApp==='object'&&!!window.CraterApp;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;

// The battlefield is WORLD_W world units wide, cached in MAP_K tiles of TILE_W (the last one may run past the end); its size
// is picked per map (setMapSize), a size up for a crowded field. The view shows VIEW_W units across at
// zoom 1, VIEW_ZOOM_OUT times a tile, and the camera scrolls along the rest
const TILE_W=960, VIEW_ZOOM_OUT=1.3, VIEW_W=Math.round(TILE_W*VIEW_ZOOM_OUT);
const MAP_SIZES={small:0.75, medium:1, large:1.25}, MAP_SIZE_NAMES={small:'Small', medium:'Medium', large:'Large'}; // widths against medium's 4 tiles
let WORLD_W=TILE_W*4, MAP_K=4;
// MAP_CROWD or more vehicles in all get the next size up, so up to nine have room (large grows to MAP_BIG): mapWidthK is the width
// against medium for size k with n vehicles on the field
const MAP_UP={small:'medium', medium:'large'}, MAP_BIG=1.5, MAP_CROWD=6;
const mapWidthK=(k,n=2)=>n<MAP_CROWD?MAP_SIZES[k]:MAP_UP[k]?MAP_SIZES[MAP_UP[k]]:MAP_BIG;
const mapGrownName=k=>MAP_UP[k]?MAP_SIZE_NAMES[MAP_UP[k]]:'Extra large'; // what size k becomes for MAP_CROWD vehicles or more
function setMapSize(k,n=2){ WORLD_W=Math.round(TILE_W*4*mapWidthK(k,n)); MAP_K=Math.ceil(WORLD_W/TILE_W); }
// Shots fly SHOT_K times faster to cross the wider map. Every frame count below is SHOT_K times longer too, so each
// trajectory keeps its old shape, just SHOT_K^2 bigger (gravity and wind stay as they were)
const SHOT_K=1.9;
const T_MAX=150*SHOT_K, G=0.32, WIND_K=0.0045, CHARGE_MS=1400, TURN_S=20, DOUBLE_TURNS=5, SD_T=300, MOVE_SPEED=1.3*1.5; // Sudden Death (double damage, an ultimate charge every turn, rain and lightning: storms.js) comes once every vehicle has had DOUBLE_TURNS turns or the clock passes SD_T seconds, whichever is first
// The power bar runs straight from its weakest shot to its strongest. Weakest: POW_MIN times the launch speed (5) and, for an
// engine, the push (0.2) it once had, for about a third the distance. Strongest: POW_MAX times 18 (engines: times 5 and 0.56), and a
// reach the charge sets (a tongue, a snap, a root) POW_MAX times the reach its weapon lists (spawn in combat.js)
const POW_MIN=0.53, POW_MAX=1.25;
// dmg, splash, crater, wind and speed are each vehicle's defaults; its weapons (ARMS) change some of them.
// hover: floats over the ground instead of riding it (restY), tilting with it like the rest, climbs any slope and takes no fall damage.
// aim0: the angle it starts a match at (45 if not given).
// reach: how far its shots carry, as a share of the full distance (1 if not given; spawn() in combat.js).
// form: the other form it switches to with its ultimate (the Turtle and its Turtle Warrior: turtle.js); hidden: a form only, never in
// the gallery or picked at random.
// stinkK: stink clouds and reek hurt it only this much (stink.js); a vehicle's own stink never hurts it.
// lavaK: likewise another's lava (lava.js); a vehicle's own lava never hurts it.
// el: its element, set from VEH_ELEM in affinity.js.
// upright: it stays level whatever the ground under it does (a hovering bird has nothing to tilt; the Turtle Warrior stands up straight,
// its feet on the slope: turtle.js), so it aims from the level.
// skis: it rests across narrow dips instead of dropping into them, and glides on a little once it stops driving (snowmobile.js).
// slide: how far knockback, a grapple's drag, a throw and a twister carry it, against everyone else's (the Snowmobile's skis slide
// further, the Bulldozer's weight goes less far). cling: it drives up any slope, on the ground. climb: how much steeper a slope it
// drives up than wheels do. sail: its moves cost less with the wind behind it and more against it (yacht.js). plow: its blade
// pushes through heaps of ground up to DOZE_H high instead of stopping at them (dozer.js).
// aimC ± aimS: the aim it can take, measured from its hull's line (0 = along the hull, 90 = square up off it, below 0 = down), so
// the gun tilts with the ground under it and on a steep slope can even lob back over itself. A turret dips a little but can't point
// up, the rocket box's ram only lifts so far, the Drifter's gun swings from down over the side right up and back over its gondola, 30 past straight up
const VEH={
  tank:{name:'Tank', hp:240, dmg:36, splash:60, crater:34, wind:1.5, speed:0.9, move:180, w:40, h:16, aimC:25, aimS:35, aim0:25},
  buggy:{name:'Buggy', hp:180, dmg:15, splash:42, crater:20, wind:0.6, speed:1.15, move:330, w:34, h:12, aimC:43, aimS:43},
  mortar:{name:'Mortar', hp:220, dmg:28, splash:55, crater:28, wind:1.0, speed:0.95, move:210, w:38, h:14, aimC:67, aimS:23},
  rocket:{name:'Rocket', hp:200, dmg:40, splash:34, crater:16, wind:1.3, speed:1, move:270, w:36, h:12, aimC:30, aimS:30, reach:0.2},
  drifter:{name:'Drifter', hp:160, dmg:48, splash:65, crater:40, wind:1.0, speed:1, move:240, w:32, h:14, hover:true, aimC:50, aimS:70},
  turtle:{name:'Turtle', hp:230, dmg:28, splash:52, crater:22, wind:0.8, speed:1, move:130, w:42, h:16, aimC:45, aimS:30, form:'ninja'},
  frog:{name:'Frog', hp:220, dmg:26, splash:45, crater:14, wind:0.8, speed:1, move:220, w:36, h:18, aimC:45, aimS:35},
  skunk:{name:'Skunk', hp:200, dmg:12, splash:40, crater:0, wind:1.2, speed:0.9, move:230, w:32, h:14, aimC:45, aimS:35, stinkK:0.75},
  shrimp:{name:'Pistol Shrimp', hp:170, dmg:44, splash:30, crater:14, wind:0, speed:1, move:200, w:31, h:12, aimC:15, aimS:40, aim0:15},
  thunderbird:{name:'Phoenix', hp:200, dmg:34, splash:56, crater:16, wind:2.8, speed:1, move:240, w:34, h:16, hover:true, upright:true, aimC:20, aimS:50, aim0:20},
  porcupine:{name:'Porcupine', hp:210, dmg:13, splash:24, crater:6, wind:0.4, speed:1, move:210, w:34, h:16, aimC:30, aimS:35, aim0:20},
  beetle:{name:'Dung Beetle', hp:220, dmg:28, splash:48, crater:24, wind:1.0, speed:0.95, move:200, w:36, h:16, aimC:48, aimS:38, aim0:55},
  croc:{name:'Crocodile', hp:230, dmg:30, splash:50, crater:26, wind:1.0, speed:1, move:200, w:44, h:12, aimC:25, aimS:15, aim0:25},
  mole:{name:'Drill Mole', hp:230, dmg:28, splash:46, crater:22, wind:1.1, speed:0.95, move:170, w:40, h:16, aimC:20, aimS:50, aim0:35},
  dragon:{name:'Dragon', hp:190, dmg:32, splash:50, crater:22, wind:1.0, speed:1, move:240, w:38, h:16, hover:true, aimC:35, aimS:40, aim0:30, lavaK:0.75},
  snowmobile:{name:'Snowmobile', hp:210, dmg:34, splash:38, crater:14, wind:0.8, speed:1.1, move:290, w:42, h:11, aimC:40, aimS:30, aim0:30, skis:true, slide:1.5},
  salamander:{name:'Fire Salamander', hp:180, dmg:26, splash:42, crater:14, wind:1.0, speed:1, move:260, w:38, h:10, aimC:45, aimS:30, aim0:35, cling:true, lavaK:0},
  halftrack:{name:'Half-track', hp:220, dmg:28, splash:42, crater:18, wind:0.8, speed:1.1, move:200, w:40, h:16, aimC:90, aimS:90, aim0:30, climb:1.5},
  yacht:{name:'Windsurfer', hp:210, dmg:38, splash:60, crater:24, wind:2.2, speed:1, move:300, w:40, h:14, hover:true, sail:true, aimC:45, aimS:40, aim0:40},
  dozer:{name:'Bulldozer', hp:245, dmg:38, splash:56, crater:30, wind:0.7, speed:0.95, move:150, w:42, h:16, aimC:50, aimS:25, aim0:45, plow:true, slide:0.5},
  ninja:{name:'Turtle', hp:230, dmg:14, splash:30, crater:0, wind:0.6, speed:1, move:190, w:30, h:30, upright:true, aimC:50, aimS:30, aim0:50, form:'turtle', hidden:true}
};
// the vehicles a player can pick (a form, like the Turtle Warrior, is reached only in a match)
const PICKS=Object.keys(VEH).filter(v=>!VEH[v].hidden);
// lowest and highest aim, from the hull: the vehicle's, or weapon A's own where it has one (the Bulldozer's Deep Dig aims down into the ground)
function aimRange(type,A){ const V=A&&A.aimC!==undefined?A:VEH[type]; return [V.aimC-V.aimS,V.aimC+V.aimS]; }
// every aim any of type's weapons can take, lowest to highest (its tag's height is measured over all of them: vehicles.js)
function aimSpan(type){ let a=Infinity, b=-Infinity; for(const A of [null,...ARMS[type]]){ const [m,n]=aimRange(type,A); a=Math.min(a,m); b=Math.max(b,n); } return [a,b]; }
// Each vehicle's arsenal: two standard weapons (the first is its classic shot, both free every turn) and an ultimate, which
// fires from a store of charges: its owner earns one every ULT_EVERY-th turn of theirs, holding at most ULT_MAX (one earned
// on a full store is lost). look: the projectile art (shells.js). Behaviours
// (combat.js): split (levels), bounce, burst (small bombs thrown out by the blast), thrust (factor), chute, pierce (world units of ground), pellets, salvo, swarm (shell
// counts), roll, burrow, flare (missiles called in), cloud (lightning strikes), anchor (drags a vehicle it hooks), leap (the vehicle itself
// is the shell), tongue (a near-straight lash, reach in world units: full charge goes POW_MAX times that), spawn (froglets hatched), gas (a soft burst: no fire, no crater), stink (leaves a cloud
// {w wide, turns it lasts, dmg to a vehicle starting its turn in it, grow: more each turn}), musk (no shell: a burst of musk all round the vehicle, as far as the charge sets, harder the tighter it is; what it reaches is hurt, blown
// away and reeks: stink.js; the aim plays no part), fan
// (degrees between pellets), snap (a dead-straight shot: its reach in world units, likewise), peak (a snap hits hardest at the end
// of its reach), bore (world units of ground a snap boils through, leaving a trench), gust (its blast reaches farther downwind and
// pushes vehicles downwind), float (gravity factor: it drifts), arc (lightning arcs from it to vehicles it passes), chain (jumps its
// lightning makes from where it lands, only downwind: thunder.js), quills (a fan of that many quills; each that hits sticks in:
// quills.js), reach (as VEH reach, for this weapon only), burr (quills its burst throws out in a ring), grow (a roll grows as it
// goes, carving a groove: dung.js), boulder (a huge ball that shoves what it rolls
// into), craterK (the share of its crater it actually digs out; its blast, look and knockback keep the full size), twin (two streams weaving
// round the one arc they share, each its own hit: combat.js), shaft (it bores a slim shaft this long where it lands, the way it
// // was going, instead of its crater, longer after a long flight; its blast keeps its crater's size: carveShaft in terrain.js), hops (it
// hops on that many times where it lands, a little damage each hop, and goes off at the end of the last: croc.js), mud (its splash
// muddies what it soaks: on its next turn the aim swings by itself), lunge (the vehicle itself rolls along the ground as far as the
// charge sets, up to this far, hurting and shoving what it passes; the aim plays no part; curl: the Dung Beetle's Shell Roll, which
// climbs anything, hurts only enemies and shoves none, then rolls back home, untouchable on the way: dung.js), dig (a Drill Charge: it drills a U under the
// ground where it lands and bursts where it comes up: mole.js), rivets (a burst at the top of its arc into this many rivets, fanned by
// fan), cave (it drills a shallow tunnel this long just under the ground, whose roof then falls in), lava (its crater fills with a pool
// of lava w wide: dragon.js), breath (a cone of fire this long from the jaws, with no drop and no wind; the charge sets how far it
// reaches), spray (n smaller shells fanned round it, fan degrees apart, three to a side for six, each with its own dmg, splash, crater and lava width; one leaves the gun every gap frames after it, alternating out from the middle), whirl (it loops as it flies, like a point on the rim of a wheel rolling along its arc: yacht.js), blow (how far its burst blows a vehicle away from it, at its middle), airK (what a frame of its flight counts toward the long-flight bonus:
// a shot flying a shell's arc k times as fast counts k, so it earns what a shell on that arc would), slide (a Carapace Run skids along the ground
// as far as the charge sets, up to this far; the aim plays no part: bump, what it does to the vehicle it runs into; turtle.js), withdraw
// (no shot: the Turtle pulls into its shell), morph (the ultimate that switches the vehicle to its other form, VEH form), hop3 (a leap
// that hops on this many times in all, each landing boring a shaft), vault (a jump straight ahead as far as the charge sets, up to
// this far, then a staff sweep over sweep units ahead and a blast at its far end). Stats not given come from VEH.
const ULT_EVERY=3, ULT_MAX=3;
const ARMS={
  tank:[
    {id:'heavy',name:'Heavy Shell',tip:'Big crater, hard hit, drifts a lot in wind',look:'slug'},
    {id:'sabot',name:'Sabot Round',tip:'Fast, flat and barely drifts; punches through a ridge',look:'sabot',dmg:26,splash:40,crater:14,wind:0.35,speed:1.17,pierce:90},
    {id:'salvo',name:'Triple Salvo',tip:'Three heavy shells: short, on target, long',look:'slug',ult:true,dmg:30,salvo:3}],
  buggy:[
    {id:'splitter',name:'Splitter',tip:'Splits into three at the top of its arc; each bomblet blasts a ragged tunnel',look:'canister',split:1,shaft:50},
    {id:'scatter',name:'Scattergun',tip:'Five pellets: brutal up close, weak far off',look:'pellet',dmg:11,splash:24,crater:9,pellets:5,speed:1.15*Math.SQRT2},
    {id:'cluster',name:'Cluster Storm',tip:'Splits in three, then each splits in three again; each bomblet blasts a ragged tunnel',look:'canister',ult:true,dmg:13,split:2,shaft:50}],
  mortar:[
    {id:'bouncer',name:'Bouncer',tip:'Blows up, then throws two small bombs that blow where they land',look:'fuse',burst:2},
    {id:'roller',name:'Roller',tip:'Rolls downhill, grinding any enemy it rolls through; blows where it stops',look:'roller',dmg:30,roll:true},
    {id:'buster',name:'Bunker Buster',tip:'Burrows in, then blows a huge pit to drop the target in',look:'drill',ult:true,dmg:34,splash:80,crater:62,burrow:true}],
  rocket:[
    {id:'booster',name:'Booster',tip:'Engine burn for a flat, fast flight',look:'rocket',thrust:1},
    {id:'swarm',name:'Swarm Pods',tip:'Three mini rockets that wander apart',look:'pod',dmg:17,splash:28,crater:10,thrust:0.9,swarm:3},
    {id:'airstrike',name:'Airstrike',tip:'A flare marks the spot; five missiles rain down on it',look:'flare',ult:true,dmg:30,splash:55,crater:22,thrust:1,flare:5}],
  drifter:[
    {id:'chute',name:'Chute Mine',tip:'Sails with the wind after its apex',look:'mine',chute:true},
    {id:'anchor',name:'Grapple Anchor',tip:'Hooks a vehicle and drags it along, over any edge in the way',look:'anchor',dmg:15,splash:36,crater:0,wind:0.6,anchor:true},
    {id:'storm',name:'Thunderhead',tip:'A storm cloud drifts on the wind and strikes five times',look:'storm',ult:true,dmg:24,splash:45,crater:14,cloud:5}],
  turtle:[
    {id:'carapace',name:'Carapace Run',tip:'A shell skids along the ground as far as you charge, up to 500, and blows up against the first vehicle it meets (teammates too); with nothing in its way, it slides 100 back and blows up',look:'carapace',wind:0,slide:500,bump:14},
    {id:'withdraw',name:'Withdraw',tip:'No shot: it pulls into its shell and takes half damage until its next turn',look:'carapace',dmg:0,splash:0,crater:0,wind:0,withdraw:true},
    {id:'rise',name:'Warrior Stance',tip:'Stands up as the Turtle Warrior, with two shots of its own, and can still fire one this turn. Then no switching back for its next two turns',look:'carapace',ult:true,morph:true}],
  frog:[
    {id:'flop',name:'Belly Flop',tip:'The frog leaps along the arc and stomps where it lands',look:'frog',leap:true,craterK:0.1},
    {id:'tongue',name:'Tongue Lash',tip:'Near-straight and short: charge sets the reach; hits hard, no blast',look:'tongue',dmg:24,splash:6,crater:0,tongue:650},
    {id:'spawn',name:'Frogspawn',tip:'Hatches four froglets that hop to the enemy and pop',look:'spawn',ult:true,dmg:14,splash:28,crater:8,spawn:4}],
  skunk:[
    {id:'stink',name:'Stink Bomb',tip:'A small burst, then a green cloud that drifts with the wind; starting a turn in it hurts',look:'stinkbomb',gas:true,stink:{w:130,turns:6,dmg:10,grow:0}},
    {id:'musk',name:'Musk Spray',tip:'Sprays musk all round the Skunk, as far as you charge: everything it reaches is hurt, blown away and reeks for two turns. The tighter the spray, the harder it hits',look:'muskburst',gas:true,dmg:22,splash:0,crater:0,wind:0,musk:true},
    {id:'bigstink',name:'Big Stink',tip:'One huge cloud that lasts four turns and hurts more each turn',look:'stinkbomb',ult:true,gas:true,dmg:16,splash:50,stink:{w:340,turns:8,dmg:8,grow:3}}],
  shrimp:[
    {id:'snap',name:'Snap Shot',tip:'A bubble dead straight, no drop, no wind; charge sets its reach, and it hits hardest at the very end',look:'bubble',snap:3000,peak:true},
    {id:'jets',name:'Twin Jets',tip:'Two water jets lobbed together, weaving apart and back across each other as they fly; each one that lands hurts and blasts a ragged tunnel',look:'jet',dmg:14,splash:32,crater:0,wind:1,twin:true,shaft:50},
    {id:'boil',name:'Boiling Bubble',tip:'Burns a trench through about 300 units of ground and bursts on the first vehicle beyond',look:'boil',ult:true,dmg:60,splash:50,crater:30,snap:3400,bore:300}],
  thunderbird:[
    {id:'feather',name:'Gale Feather',tip:'Rides the wind its whole flight; its gust reaches farther downwind and pushes vehicles that way',look:'feather',wind:4,gust:true},
    {id:'ball',name:'Ball Lightning',tip:'Floats on the wind and arcs to each vehicle it passes; arcs reach far downwind',look:'ball',dmg:22,splash:42,crater:10,wind:3,speed:0.78,float:0.5,arc:true},
    {id:'chain',name:'Chain Lightning',tip:'Strikes where it lands, then jumps to up to three more vehicles, only downwind',look:'thunder',ult:true,dmg:46,splash:55,crater:22,wind:1.6,chain:3}],
  porcupine:[
    {id:'volley',name:'Quill Volley',tip:'Three quills, flat, fast and short; each that hits sticks in, and the next blast to hit it does 2 more a quill',look:'quill',quills:3,fan:2.5,thrust:0.9,reach:0.16},
    {id:'burr',name:'Burr Bomb',tip:'A lobbed ball of quills: its burst cashes in stuck quills, then throws a ring of quills that stick',look:'burr',dmg:20,splash:42,crater:14,wind:1,burr:8},
    {id:'qstorm',name:'Quill Storm',tip:'Twelve quills in a wide fan, flat and fast, each one sticking where it hits',look:'quill',ult:true,dmg:10,quills:12,fan:3,thrust:0.9,reach:0.22}],
  beetle:[
    {id:'dung',name:'Dung Ball',tip:'Lobbed high, it rolls downhill, carving a groove and growing as it goes: the farther it rolls, the bigger it bursts',look:'dung',roll:true,grow:true},
    {id:'shellroll',name:'Shell Roll',tip:'Curls up and rolls along the ground as far as you charge, up to 600, climbing anything: each enemy it passes takes a hit, then it rolls back home. Nothing hurts it on the way',look:'beetle',dmg:22,splash:0,crater:0,lunge:600,curl:true},
    {id:'boulder',name:'Boulder',tip:'A ball as tall as a vehicle: it rolls on, shoving and grinding what it meets (off ledges too), then bursts',look:'boulder',ult:true,dmg:36,splash:70,crater:44,wind:0.5,roll:true,boulder:true}],
  croc:[
    {id:'wbomb',name:'Water Bomb',tip:'A water bubble that hops three times where it lands, a splash each hop, and bursts at the end of the last',look:'wbubble',hops:3},
    {id:'mud',name:'Mud Flick',tip:'A ball of river mud: what it splashes is muddied, and on its next turn its aim swings back and forth by itself',look:'mudball',dmg:15,splash:20,crater:0,mud:true},
    {id:'deathroll',name:'Death Roll',tip:'Rolls straight ahead along the ground as far as you charge, up to 400: everything it passes takes a hit and a shove',look:'croc',ult:true,dmg:40,splash:0,crater:0,wind:0,lunge:400}],
  mole:[
    {id:'drill',name:'Drill Charge',tip:'Drills a U under the ground where it lands and bursts where it comes back up, so it can come up behind a ridge',look:'bit',dig:true},
    {id:'rivets',name:'Rivet Burst',tip:'A quick, low shot that bursts at the top of its arc into five rivets fanning forward',look:'rivetcan',dmg:8,splash:16,crater:5,wind:0.6,speed:1.1,split:1,rivets:5,fan:4},
    {id:'cavein',name:'Cave-In',tip:'Drills a long, shallow tunnel just under the ground where it lands; then the roof falls in, and everything on it with it',look:'bit',ult:true,dmg:20,splash:30,crater:10,cave:300}],
  dragon:[
    {id:'fireball',name:'Fireball',tip:'A big lob whose crater fills with lava that runs downhill and stays for two turns',look:'fireball',lava:{w:90}},
    {id:'breath',name:'Flame Breath',tip:'A short, wide cone of fire, no drop, no wind: hardest up close; the charge sets how far it reaches, up to 600',look:'flame',dmg:30,splash:0,crater:0,wind:0,breath:600},
    {id:'dragonfire',name:'Dragonfire',tip:'One big fireball and six small ones in a narrow fan, each leaving a pool of lava where it lands, the big one twice as wide',look:'fireball',ult:true,dmg:30,splash:52,crater:20,lava:{w:220},spray:{n:6,fan:2,gap:12,dmg:10,splash:26,crater:10,lava:110}}],
  snowmobile:[
    {id:'icicle',name:'Icicle Lance',tip:'Fast and flat, barely drifts in wind; it shatters where it hits and throws three ice shards on ahead',look:'icicle',wind:0.3,speed:1,shards:3},
    {id:'frostmine',name:'Frost Mine',tip:'Lands and waits on the ground; the first vehicle to drive over it takes 14 and is frozen, with no driving on its next turn',look:'frostmine',dmg:0,splash:0,crater:0,mine:true},
    {id:'glacier',name:'Glacier Drop',tip:'A flare marks the spot; a huge block of ice falls on it, hits hard, and stays there as a wall of ice',look:'flare',ult:true,dmg:46,splash:64,crater:0,flare:1,glacier:true}],
  salamander:[
    {id:'spit',name:'Fire Spit',tip:'A lobbed glob of fire that leaves the ground burning for two turns: starting a turn in it, or driving into it, burns',look:'spit',fire:{w:90}},
    {id:'ember',name:'Sticky Ember',tip:'A glob that sticks to what it hits and burns it at the start of each of its next two turns',look:'ember',dmg:14,splash:30,crater:6,sticky:true},
    {id:'emberrain',name:'Ember Rain',tip:'Bursts high over the target into a wide rain of ten embers; each hurts a little and lights a small fire where it lands',look:'emberball',ult:true,dmg:8,splash:26,crater:6,split:1,rain:10,fire:{w:36}}],
  halftrack:[
    {id:'ricochet',name:'Ricochet Round',tip:'Glances off the ground once, keeping most of its speed, and goes off where it lands next or on the first vehicle it meets; landing beside a vehicle, it goes off there',look:'slug',bounce:1,bounceK:0.75},
    {id:'mg',name:'MG Burst',tip:'Eight bullets in a quick, flat stream, short-ranged; each one stings a little',look:'bullet',dmg:5,splash:12,crater:3,wind:0.3,speed:1.3,reach:0.16,mg:8},
    {id:'rack',name:'Rocket Rack',tip:'Eight unguided rockets fired one after another, spreading over the target',look:'pod',ult:true,dmg:14,splash:30,crater:12,wind:1,thrust:1,rack:8}],
  yacht:[
    {id:'kite',name:'Box Kite Bomb',tip:'Rides the wind up, hangs over a spot for a moment, then dives straight down onto it',look:'kite',speed:1.4,kite:true},
    {id:'gustball',name:'Gust Ball',tip:'A ball of air that loops round and round as it lobs, each loop as wide as the hull is long; its burst blows vehicles away',look:'gustball',dmg:20,splash:40,crater:8,wind:3.2,speed:1.5,float:2.25,airK:1.5,whirl:true,blow:80},
    {id:'twister',name:'Twister',tip:'Lands as a tornado that travels along the ground with the wind, throwing every vehicle it reaches',look:'twister',ult:true,dmg:30,splash:0,crater:0,wind:1.4,twister:true}],
  dozer:[
    {id:'rock',name:'Rock Lob',tip:'A heavy chunk of rock: hard hit, big crater, drifts a little in wind',look:'rock'},
    {id:'berm',name:'Berm Shot',tip:'A load of earth that heaps up a mound where it lands instead of digging a crater: cover, or a heap on a vehicle',look:'clod',dmg:20,splash:36,crater:0,berm:{w:144,h:48}},
    {id:'dig',name:'Deep Dig',tip:'Aim down into the ground: the bulldozer dives in as far as you charge, up to 400, and blasts a cave round itself, unhurt; its tunnel stays open behind it',look:'dozer',ult:true,dmg:34,splash:60,crater:28,wind:0,dive:400,aimC:-35,aimS:25}],
  ninja:[
    {id:'triplehop',name:'Triple Hop',tip:'Leaps along the arc, then hops on twice the same way, each hop shorter: every landing bores a deep shaft and hurts what is right there',look:'ninja',dmg:12,splash:30,crater:0,leap:true,hop3:3,shaft:80},
    {id:'staff',name:'Staff Leap',tip:'Jumps straight ahead as far as you charge, up to 300, then sweeps its staff over the 150 in front: everything it can reach there is hit, teammates too, and the staff\'s far end blows up',look:'ninja',dmg:22,splash:36,crater:16,wind:0,leap:true,vault:300,sweep:150},
    {id:'tuck',name:'Shell Stance',tip:'Drops back down as the Turtle, with its Carapace Run and Withdraw, and can still fire one this turn. Then no switching back for its next two turns',look:'ninja',ult:true,morph:true}]
};
function aimClamp(type,a,A){ const [mn,mx]=aimRange(type,A); return clamp(a,mn,mx); } // an aim held to what the vehicle (with weapon A) can take
function startAim(type){ return aimClamp(type,VEH[type].aim0??45); } // where its gun points at the start (and in the menu)
function armOf(p){ return ARMS[p.type][p.wpn||0]; } // the weapon a player has picked
function ultReady(p){ return VEH[p.type].form?formReady(p):p.ults>0; } // (a form switch needs no charge: turtle.js)
// a weapon that takes no aim: the Death Roll and Shell Roll, Musk Spray, and the Turtle's (turtle.js)
const aimless=A=>!!(A.lunge||A.musk||A.slide||A.withdraw||A.morph||A.vault);
function armOK(p,i){ const A=ARMS[p.type][i]; return (!A.ult||ultReady(p))&&!((A.leap||A.dive)&&p.snaredNow); } // a snared (or frozen) frog can't leap, nor a bulldozer dive
const BLAST_K=1.3; // every blast's reach (damage splash, crater and the explosion drawn over it) is the VEH value times this
const BURN=42*SHOT_K;
const OWN_AGE=12*SHOT_K; // frames before a shell can hit the vehicle that fired it
// vehicle art is drawn VEH_S times its local units, scaled about local y VEH_A (just above the ground contact); VEH_SIZE: the vehicles'
// size on the battlefield against the 1.95 they were first drawn at (their hit boxes, VEH_BOX, and hover footprint, HOVER_W, follow;
// the menu's pictures make up for it, paintVeh in menu.js)
const VEH_SIZE=0.85, VEH_S=1.95*VEH_SIZE, VEH_A=7;
// a wreck shrinks to WRECK_K of its size as it goes over (over the same 0.6 s, about the same point as VEH_S), so the dead clutter
// the field less: drawVehicleNow, vehRect (vehicles.js) and where its smoke starts (WRECK_SMOKE_Y, effects.js)
const WRECK_K=0.5;
function wreckScale(q){ if(!q.dead) return 1; const dk=Math.min(1,(q.deathT||0)/0.6); return 1-(1-WRECK_K)*(1-Math.pow(1-dk,3)); }
// where shells connect with a vehicle: an ellipse over the drawn body, rx by ry, centred cy above q.y.
// top = world units from q.y up to the roof (the health tag floats over it)
const VEH_BOX=Object.fromEntries(Object.entries({tank:{top:62,rx:41,ry:32,cy:21},buggy:{top:52,rx:40,ry:28,cy:17},mortar:{top:48,rx:42,ry:27,cy:15},
  rocket:{top:44,rx:42,ry:26,cy:15},drifter:{top:93.5,rx:35,ry:17.8,cy:5.8},turtle:{top:58,rx:44,ry:26,cy:18},ninja:{top:80,rx:26,ry:38,cy:36},frog:{top:60,rx:40,ry:30,cy:22},
  skunk:{top:67,rx:36,ry:24,cy:16},shrimp:{top:37,rx:36,ry:20,cy:12},thunderbird:{top:77.8,rx:31,ry:28.9,cy:17.9},
  porcupine:{top:62,rx:38,ry:26,cy:18},beetle:{top:60,rx:40,ry:24,cy:16},croc:{top:40,rx:46,ry:18,cy:10},mole:{top:58,rx:42,ry:26,cy:18},
  dragon:{top:54.8,rx:34,ry:17.9,cy:6.9},snowmobile:{top:46,rx:46,ry:20,cy:9},salamander:{top:34,rx:40,ry:17,cy:6},halftrack:{top:50,rx:42,ry:24,cy:13},
  yacht:{top:88,rx:40,ry:21,cy:13},dozer:{top:56,rx:42,ry:25,cy:16}}).map(([k,b])=>[k,{top:b.top*VEH_SIZE,rx:b.rx*VEH_SIZE,ry:b.ry*VEH_SIZE,cy:b.cy*VEH_SIZE}]));
function vehHit(q,x,y){ const b=VEH_BOX[q.type]; return Math.hypot((x-q.x)/b.rx,(y-(q.y-b.cy))/b.ry)<1; }
function vehHitR(q,x,y,r){ const b=VEH_BOX[q.type]; return Math.hypot((x-q.x)/(b.rx+r),(y-(q.y-b.cy))/(b.ry+r))<1; } // a ball r round touching it
const AIR_RATE=1.5; // how fast the long-flight bonus builds from launch: it tops out (2x damage, 1.5x blast) after T_MAX/AIR_RATE frames of counted flight
const COLORS=['#ff5a4f','#4a9bff','#4cc75a','#f5c518']; // per team (q.team), like TEAM below
// Foreground art: dark outlines and flat cel tones (hi = lit, mid = base, lo = shadow). The backdrop stays soft.
const OW=1.6; // outline weight, world units
// team colours: red, blue, green and yellow, worn by the health tag over each vehicle (the vehicles themselves wear their own paint).
// TEAM_TXT: the text on a disc of the team's colour (the menus' and HUD's numbers): white, but dark on yellow
const TEAM=[{hi:'#ffb0a3',mid:'#ec4a40',lo:'#a8242b',ink:'#2a1418'},{hi:'#a9d6ff',mid:'#3f8ff0',lo:'#1f56b8',ink:'#121c3a'},
  {hi:'#bdf2b0',mid:'#3fb950',lo:'#1f7a34',ink:'#0f2414'},{hi:'#fff1a0',mid:'#f2c21b',lo:'#b4860c',ink:'#2e2408'}];
const TEAM_TXT=['#fff','#fff','#fff','#2e2408'];
const VEH_INK='#211b27'; // vehicle outlines, the same for both sides
const TONES={
  dead:{hi:'#9a9aa6',mid:'#6d6d7a',lo:'#474755'}, steel:{hi:'#d4dcea',mid:'#8e9bb5',lo:'#56607f'}, rubber:{hi:'#5e6378',mid:'#3b3f52',lo:'#262a39'},
  glass:{hi:'#f0fdff',mid:'#a3e8f8',lo:'#5aa9cf'}, balloon:{hi:'#ffd0bd',mid:'#ff8a66',lo:'#d2503c'},
  lamp:{hi:'#fff6c2',mid:'#ffd23f',lo:'#f29b1a'}, red:{hi:'#ffb3a6',mid:'#ff5a4f',lo:'#c52f35'},
  // materials: gunmetal, brass trim, planks, canvas, and each vehicle's own paint
  gun:{hi:'#9aa3b8',mid:'#5b6378',lo:'#373d50'}, brass:{hi:'#ffe9a6',mid:'#dca645',lo:'#9a6720'}, wood:{hi:'#e6ad6e',mid:'#ae713d',lo:'#704325'},
  canvas:{hi:'#fff6df',mid:'#efd6a6',lo:'#c49c66'},
  olive:{hi:'#c3cc74',mid:'#86923f',lo:'#566029'}, sun:{hi:'#ffec8f',mid:'#f6c12d',lo:'#c98912'}, teal:{hi:'#a8e6d2',mid:'#4fa890',lo:'#2c6a61'},
  ivory:{hi:'#ffffff',mid:'#e1e5ec',lo:'#9ba4b7'}, plum:{hi:'#dcb0ee',mid:'#9d63bb',lo:'#62387f'},
  // living things: foliage (back, base, lit clumps), bark, frog skin and its spots, throat, leather, and flat ink for mouths and knots
  leaf:{hi:'#b9e27e',mid:'#63a843',lo:'#37703a'}, leafdk:{hi:'#86bd5e',mid:'#4a8a3e',lo:'#2d5a33'}, leaflt:{hi:'#e4f8b4',mid:'#a4d86a',lo:'#7ab552'},
  bark:{hi:'#b89676',mid:'#7c5c43',lo:'#4b3728'},
  frog:{hi:'#d4f08a',mid:'#86c341',lo:'#4a852f'}, spot:{hi:'#6aa23a',mid:'#4d8530',lo:'#386427'}, throat:{hi:'#fffbe0',mid:'#f3e2a0',lo:'#c9ad62'},
  leather:{hi:'#b48154',mid:'#7a5133',lo:'#4a3020'}, ink:{hi:'#2b2233',mid:'#2b2233',lo:'#2b2233'},
  // skunk fur and its stripe, a pink nose; shrimp shell, and the water in its diving helmet
  fur:{hi:'#5d5870',mid:'#35323f',lo:'#1f1d27'}, furdk:{hi:'#3f3b4c',mid:'#26242e',lo:'#17161d'}, stripe:{hi:'#ffffff',mid:'#eef0f4',lo:'#b9bfcd'}, pink:{hi:'#ffd3dc',mid:'#f39ab0',lo:'#c4607a'},
  shrimp:{hi:'#ffc9bd',mid:'#f4847c',lo:'#bf4d57'}, water:{hi:'#d9f6ff',mid:'#86d2ef',lo:'#4596c8'},
  // the Phoenix's gold plumage (body, wing coverts, and their lit edge) and its sparks
  gold:{hi:'#fff0a0',mid:'#f2bc36',lo:'#b97a1c'}, golddk:{hi:'#f7c95c',mid:'#cc8a24',lo:'#8c5616'}, goldlt:{hi:'#fffbe2',mid:'#ffe38c',lo:'#e2ad48'},
  spark:{hi:'#fffbe8',mid:'#ffe066',lo:'#f0a828'},
  // the Phoenix's gold in shade (the far wing and leg, and its lantern feathers)
  tbfar:{hi:'#e0aa48',mid:'#a8701e',lo:'#6e4412'},
  // the Porcupine's brown fur, a tan snout, its quills (cream shafts, dark tips) and the gunmetal of its armour
  pfur:{hi:'#9a7458',mid:'#6b4d39',lo:'#43301f'}, pfurdk:{hi:'#6e523f',mid:'#4a3527',lo:'#2e2018'}, snout:{hi:'#f2d3b0',mid:'#cfa47c',lo:'#94704f'},
  quill:{hi:'#ffffff',mid:'#f1ead8',lo:'#bdb29a'}, qtip:{hi:'#5a4a40',mid:'#2e2522',lo:'#1a1412'}, iron:{hi:'#b4bccb',mid:'#646e84',lo:'#363c4e'},
  // the Dung Beetle's glossy black-maroon shell (and its far side, in shade), the rusty fuzz at its joints, and dung
  rhino:{hi:'#7d6377',mid:'#3e2a39',lo:'#1b1118'}, rhinodk:{hi:'#4a3846',mid:'#271b25',lo:'#120b11'}, rfuzz:{hi:'#f0a868',mid:'#b2602c',lo:'#713818'},
  dung:{hi:'#b99a6c',mid:'#7d5d3c',lo:'#4e3824'},
  // the Crocodile's olive scales (and its far side, in shade), its pale belly, and river mud
  croc:{hi:'#a9b86a',mid:'#5f7a3a',lo:'#3a4d24'}, crocdk:{hi:'#6f8446',mid:'#445a2a',lo:'#2a3818'}, belly:{hi:'#fbf3c8',mid:'#e2d496',lo:'#b0a061'},
  mud:{hi:'#a88a62',mid:'#6e5233',lo:'#43301c'},
  // the Drill Mole's rust-red boiler and its drill (bright worked steel)
  rust:{hi:'#e59a74',mid:'#b0533a',lo:'#6e2c22'}, drill:{hi:'#f4f8ff',mid:'#b8c4d6',lo:'#6c7a92'},
  // the Dragon's vermilion scales (and the far side), its cream-gold belly and the plates across it, its mane of flame, its whiskers,
  // its antlers (and the far one), and lava
  dragon:{hi:'#ff8a5c',mid:'#e8432c',lo:'#a81e22'}, dragondk:{hi:'#d0503a',mid:'#a82a24',lo:'#701418'},
  dbelly:{hi:'#fff8d0',mid:'#ffd770',lo:'#e2a234'}, dbelt:{hi:'#e0a040',mid:'#c88628',lo:'#9a6018'}, flame:{hi:'#fff6b0',mid:'#ffb82e',lo:'#f2621c'},
  whisk:{hi:'#fff2c0',mid:'#ffd060',lo:'#c08a28'}, dhorn:{hi:'#fff6e0',mid:'#e6d0a4',lo:'#a08660'}, dhorndk:{hi:'#d8c49a',mid:'#b29c74',lo:'#7a6448'},
  lava:{hi:'#fff2a8',mid:'#ff8a1e',lo:'#c4300e'},
  // the Snowmobile's rescue orange, and ice; the Fire Salamander's lava crust (and its far side) and ember glow; the Half-track's
  // graphite; the Windsurfer's lilac; the Bulldozer's safety yellow, and stone
  sorange:{hi:'#ffc08a',mid:'#ff7424',lo:'#c2430f'}, ice:{hi:'#f4fdff',mid:'#bfe8f8',lo:'#7fb8dc'},
  magma:{hi:'#7a4440',mid:'#3e2024',lo:'#1c0c10'}, magmad:{hi:'#562e2e',mid:'#2c1418',lo:'#12060a'}, ember:{hi:'#ffe08a',mid:'#ff9a2e',lo:'#d0501a'},
  graph:{hi:'#9aa3b4',mid:'#4a5160',lo:'#252932'}, lilac:{hi:'#e8e0ff',mid:'#a58cf0',lo:'#5f48b0'},
  cat:{hi:'#ffe48a',mid:'#f2aa18',lo:'#a46406'}, stone:{hi:'#e2dccd',mid:'#a29886',lo:'#5e564a'},
  // the Turtle's khaki skin (and in shade), its ochre shell (dark between the plates, the plates themselves, the rim of small ones),
  // its cream belly plate, the teal of its scarf, mask and sash, and its bamboo staff
  tskin:{hi:'#dccf98',mid:'#a1925c',lo:'#625636'}, tskindk:{hi:'#b2a473',mid:'#7e7148',lo:'#4c4229'},
  tshell:{hi:'#c98a3e',mid:'#9a5e24',lo:'#5e3714'}, scute:{hi:'#ffdc8e',mid:'#eaa94e',lo:'#b8702a'}, tmarg:{hi:'#e6a14e',mid:'#b8722e',lo:'#744417'},
  tbelly:{hi:'#fff6d8',mid:'#f2d796',lo:'#c79f58'}, tteal:{hi:'#a6f0e2',mid:'#2fb3a0',lo:'#157062'}, bamboo:{hi:'#f7efb0',mid:'#d0c066',lo:'#8f8130'}
};
function mixHex(a,b,t){ // blend two #rrggbb colours, t 0..1
  const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)), A=p(a), B=p(b);
  return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
// Safari < 16 has no roundRect
if(!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r){
  r=Math.min(typeof r==='number'?r:0,Math.abs(w)/2,Math.abs(h)/2);
  this.moveTo(x+r,y); this.arcTo(x+w,y,x+w,y+h,r); this.arcTo(x+w,y+h,x,y+h,r); this.arcTo(x,y+h,x,y,r); this.arcTo(x,y,x+w,y,r); this.closePath();
};

const canvas=$('#game'); let ctx=canvas.getContext('2d'); // swapped briefly to draw menu previews
let scale=1, worldH=520, viewH=520, dpr=1; // viewH: the view's height at zoom 1 (the stage's), in world units; the world is as tall or taller (makeLayout)
let ground=null;
// teams: how many sides, 2..TEAMS_MAX, every one against all the others. teamSize: vehicles per team, 1..teamCap(teams) (TEAM_CAP:
// four a team with two teams, three with three, two with four). cpu[t]: the computer drives team t's every vehicle. slots[team][slot]:
// {veh: a VEH key, 'random' (picked when the match starts) or null while its frame on the setup screen is empty (a random vehicle if the
// match starts so), cpu: the computer drives it for a player team}
const TEAM_MAX=4, TEAMS_MAX=4, TEAM_CAP={2:4,3:3,4:2};
const teamCap=n=>TEAM_CAP[n]||TEAM_MAX;
const slotDef=()=>({veh:null,cpu:false});
// (it opens on Human versus AI: the first team the player's, the rest the computer's)
const setup={mode:'dm', teams:2, teamSize:1, cpu:Array.from({length:TEAMS_MAX},(_,t)=>t>0), slots:Array.from({length:TEAMS_MAX},()=>Array.from({length:TEAM_MAX},slotDef)), map:{biome:'random', hills:'random', size:'random', base:'random', layout:'random'}, names:{player:Array(TEAMS_MAX).fill(''), cpu:Array(TEAMS_MAX).fill('')}}; // mode: 'dm' Deathmatch (last team standing) or 'koth' King of the Hill (koth.js). names: each team's own name, one for when players drive it and one for when the computer does ('' for the default: teamName). map: a BIOMES / MAP_SIZES key or 'random', hills 0..4 (HILLS) or 'random', base 'ground' or 'float' and layout 'one', 'islands' or 'tiers' (terrain.js), or 'random'
let players=[], cur=0, phase='banner', wind=0, matchT=0, turnT=TURN_S, doubleOn=false, sdZapped=false; // doubleOn: Sudden Death; sdZapped: its lightning has struck at this turn change
// Teams: players holds team 0's vehicles, then team 1's and so on, each in slot order, and id is the index (it also seeds animations).
// The teams take turns in order, each moving through its own living vehicles in slot order (nextTurn in match.js).
let turnTeam=0; const teamAt=Array(TEAMS_MAX).fill(0); // the team whose turn it is, and the slot each team moves next
const teamIds=()=>Array.from({length:setup.teams},(_,t)=>t); // this setup's (or match's) teams
const teamAlive=t=>players.some(q=>q.team===t&&q.hp>0);
const aliveTeams=()=>teamIds().filter(teamAlive);
const foes=q=>players.filter(o=>o.team!==q.team&&o.hp>0); // q's living enemies
function nearestFoe(q){ let b=null, bd=Infinity; for(const o of foes(q)){ const d=Math.hypot(o.x-q.x,o.y-q.y); if(d<bd){ bd=d; b=o; } } return b; }
// the enemy q is shooting at: the one the computer picked for it this turn (planAI in ai.js), else the nearest
const targetOf=q=>q.tgt&&q.tgt.hp>0?q.tgt:nearestFoe(q);
// who drives the teams: the player teams and the computer's, and soloTeam, the one player team when every other is the computer's
// (-1 when there are more, or none)
const playerTeams=()=>teamIds().filter(t=>!setup.cpu[t]), cpuTeams=()=>teamIds().filter(t=>setup.cpu[t]);
const soloTeam=()=>{ const h=playerTeams(); return h.length===1&&h.length<setup.teams?h[0]:-1; };
// what a team is called: the name given it on the setup screen (setup.names, one for each kind of driver), else You for the one
// player team against the computer, Player 1 to 4 when more play, and AI (numbered when there are more)
const defaultTeamName=t=>{ const C=cpuTeams(); return setup.cpu[t]?(C.length>1?'AI '+(C.indexOf(t)+1):'AI'):t===soloTeam()?'You':'Player '+(t+1); };
const teamName=t=>setup.names[setup.cpu[t]?'cpu':'player'][t]||defaultTeamName(t);
const escHtml=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'); // (a typed name going into markup)
let projectiles=[], particles=[], texts=[], effects=[], tufts=[], motes=[], shake=0, acc=0;
// The match's own random numbers: gRand() (0 up to 1, like Math.random) draws from a seeded sequence, so two devices playing one match
// over wifi (lobby.js) draw the same ones. The map is generated with Math.random standing in for it (withSeed), and every turn starts
// the sequence afresh from the match's seed and the turn's number (nextTurn). What only the eye sees (particles, smoke, the sky's
// details) stays on Math.random, so however much of it a device draws, the sequence doesn't shift. Anything that changes the match
// (wind, weather, crates, where shells and the soil they throw go) draws from gRand, and never under a condition only one device has
// (reduced motion, the camera, how busy the screen is).
// lockOn: a match linked over wifi. Its moving parts (shells, shoves, falls, soil-carrying chunks) all step on one fixed clock, 60 a
// second, counted from the shot (update), so both devices take the same steps whatever their screens' rates; the camera plays no
// part (airstrikes come down from a height of their own), and the world isn't stretched when the stage changes shape (resize)
let gState=1, matchSeed=1, turnNo=0, lockOn=false;
// simT: the fixed clock's own time, counted in its steps (simStep), for what lasts a moment within a turn (a crate shield's grace,
// wardNow): the match clock (matchT) goes by each device's frames, and a hit could fall either side of a moment's end on two devices
// simN: the same clock's steps counted. While a vehicle aims, the device mirroring it steps the clock only as far as the owner had
// when it did each thing (sync.js: mirrorStep), so lava running, mines, glides and falls stand the same on both at every step it drives
let simT=0, simN=0; const wardNow=()=>lockOn?simT:matchT;
function gSeed(s){ gState=s>>>0; }
function gRand(){ let t=gState=(gState+0x6D2B79F5)>>>0; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; } // (mulberry32)
const seedMix=(a,b)=>{ let h=Math.imul((a^0x9E3779B9)>>>0,0x85EBCA6B)^Math.imul(b+1,0xC2B2AE35); h^=h>>>16; h=Math.imul(h,0x7FEB352D); h^=h>>>15; return h>>>0; };
const newSeed=()=>Math.floor(Math.random()*4294967296)>>>0;
function withSeed(s,fn){ const keep=Math.random; gSeed(s); Math.random=gRand; try{ return fn(); } finally{ Math.random=keep; } }
let charging=false, chargeStart=0, power=0, ai=null, bannerT=0, endT=0;
const holds={left:false,right:false,up:false,down:false}, holdPtr={};
const AIM_WAIT=0.3; let aimHeld=-1; // seconds before a held aim button or key turns the gun smoothly; how long it's been held (-1: not)
let slowT=0; // hit slow-motion timer
