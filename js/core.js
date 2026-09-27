// Helpers, tuning constants, vehicle stats and the shared match state every other file reads
'use strict';

const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;

const WORLD_W=960, T_MAX=150, G=0.32, WIND_K=0.0045, CHARGE_MS=1400, TURN_S=15, DOUBLE_AT=180, MOVE_SPEED=1.3;
const VEH={
  tank:{name:'Tank', hp:120, dmg:36, splash:60, crater:34, wind:1.5, speed:0.9, move:60, w:40, h:16},
  buggy:{name:'Buggy', hp:90, dmg:15, splash:42, crater:20, wind:0.6, speed:1.15, move:110, w:34, h:12, split:true},
  mortar:{name:'Mortar', hp:110, dmg:28, splash:55, crater:28, wind:1.0, speed:0.95, move:70, w:38, h:14, minAngle:45, bounce:1},
  rocket:{name:'Rocket', hp:100, dmg:40, splash:34, crater:16, wind:1.3, speed:1, move:90, w:36, h:12, thrust:true},
  drifter:{name:'Drifter', hp:80, dmg:48, splash:65, crater:40, wind:1.0, speed:1, move:80, w:32, h:14, chute:true}
};
const BURN=42, HIT_R=22;
const COLORS=['#ffb703','#5ad2f4'];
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
