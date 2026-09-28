// Helpers, tuning constants, vehicle stats and the shared match state every other file reads
'use strict';

const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;

// The view shows VIEW_W world units across at zoom 1; the battlefield is MAP_K views wide and the camera scrolls along it
const VIEW_W=960, MAP_K=4, WORLD_W=VIEW_W*MAP_K;
// Shots fly SHOT_K times faster to cross the wider map. Every frame count below is SHOT_K times longer too, so each
// trajectory keeps its old shape, just SHOT_K^2 bigger (gravity and wind stay as they were)
const SHOT_K=1.9;
const T_MAX=150*SHOT_K, G=0.32, WIND_K=0.0045, CHARGE_MS=1400, TURN_S=20, DOUBLE_AT=180, MOVE_SPEED=1.3*1.5;
const VEH={
  tank:{name:'Tank', hp:120, dmg:36, splash:60, crater:34, wind:1.5, speed:0.9, move:90, w:40, h:16},
  buggy:{name:'Buggy', hp:90, dmg:15, splash:42, crater:20, wind:0.6, speed:1.15, move:165, w:34, h:12, split:true},
  mortar:{name:'Mortar', hp:110, dmg:28, splash:55, crater:28, wind:1.0, speed:0.95, move:105, w:38, h:14, minAngle:45, bounce:1},
  rocket:{name:'Rocket', hp:100, dmg:40, splash:34, crater:16, wind:1.3, speed:1, move:135, w:36, h:12, thrust:true},
  drifter:{name:'Drifter', hp:80, dmg:48, splash:65, crater:40, wind:1.0, speed:1, move:120, w:32, h:14, chute:true}
};
const BURN=42*SHOT_K;
const OWN_AGE=12*SHOT_K; // frames before a shell can hit the vehicle that fired it
// vehicle art is drawn VEH_S times its local units, scaled about local y VEH_A (just above the ground contact)
const VEH_S=1.95, VEH_A=7;
// where shells connect with a vehicle: an ellipse over the drawn body, rx by ry, centred cy above q.y.
// top = world units from q.y up to the roof (the team flag floats over it), fx = the flag's offset toward the vehicle's rear, clear of the gun
const VEH_BOX={tank:{top:62,fx:20,rx:41,ry:32,cy:21},buggy:{top:52,fx:18,rx:40,ry:28,cy:17},mortar:{top:48,fx:28,rx:42,ry:27,cy:15},
  rocket:{top:44,fx:-18,rx:42,ry:26,cy:15},drifter:{top:100,fx:0,rx:35,ry:21,cy:9}};
function vehHit(q,x,y){ const b=VEH_BOX[q.type]; return Math.hypot((x-q.x)/b.rx,(y-(q.y-b.cy))/b.ry)<1; }
const AIR_GRACE=60*SHOT_K; // frames (1.9 s) of flight before the long-flight bonus starts building (a bounce starts it early)
const COLORS=['#ff5a4f','#4a9bff'];
// Foreground art: dark outlines and flat cel tones (hi = lit, mid = base, lo = shadow). The backdrop stays soft.
const OW=1.6; // outline weight, world units
// team colours: red and blue, worn by the flag floating over each vehicle (the vehicles themselves wear their own paint)
const TEAM=[{hi:'#ffb0a3',mid:'#ec4a40',lo:'#a8242b',ink:'#2a1418'},{hi:'#a9d6ff',mid:'#3f8ff0',lo:'#1f56b8',ink:'#121c3a'}];
const VEH_INK='#211b27'; // vehicle outlines, the same for both sides
const TONES={
  dead:{hi:'#9a9aa6',mid:'#6d6d7a',lo:'#474755'}, steel:{hi:'#d4dcea',mid:'#8e9bb5',lo:'#56607f'}, rubber:{hi:'#5e6378',mid:'#3b3f52',lo:'#262a39'},
  glass:{hi:'#f0fdff',mid:'#a3e8f8',lo:'#5aa9cf'}, balloon:{hi:'#ffd0bd',mid:'#ff8a66',lo:'#d2503c'},
  lamp:{hi:'#fff6c2',mid:'#ffd23f',lo:'#f29b1a'}, red:{hi:'#ffb3a6',mid:'#ff5a4f',lo:'#c52f35'},
  // materials: gunmetal, brass trim, planks, canvas, and each vehicle's own paint
  gun:{hi:'#9aa3b8',mid:'#5b6378',lo:'#373d50'}, brass:{hi:'#ffe9a6',mid:'#dca645',lo:'#9a6720'}, wood:{hi:'#e6ad6e',mid:'#ae713d',lo:'#704325'},
  canvas:{hi:'#fff6df',mid:'#efd6a6',lo:'#c49c66'},
  olive:{hi:'#c3cc74',mid:'#86923f',lo:'#566029'}, sun:{hi:'#ffec8f',mid:'#f6c12d',lo:'#c98912'}, teal:{hi:'#a8e6d2',mid:'#4fa890',lo:'#2c6a61'},
  ivory:{hi:'#ffffff',mid:'#e1e5ec',lo:'#9ba4b7'}, plum:{hi:'#dcb0ee',mid:'#9d63bb',lo:'#62387f'}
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
let scale=1, worldH=520, dpr=1;
let ground=null;
const setup={mode:'hotseat', pick:['tank','buggy']};
let players=[], cur=0, phase='banner', wind=0, matchT=0, turnT=TURN_S, doubleOn=false;
let projectiles=[], particles=[], texts=[], effects=[], tufts=[], motes=[], shake=0, acc=0;
let charging=false, chargeStart=0, power=0, ai=null, bannerT=0, endT=0;
const holds={left:false,right:false,up:false,down:false}, holdPtr={};
let slowT=0; // hit slow-motion timer
