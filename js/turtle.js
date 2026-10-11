// The Turtle: a desert tortoise that stands up as the Turtle Warrior. Its ultimate is no charge at all: it switches form (morph), its
// turn going on in the new form, and then can't switch again for its next FORM_LOCK turns. Each form has two shots of its own.
// The Turtle: Carapace Run, a shell skidding off along the ground as far as the charge sets, blowing up against the first vehicle it
// meets (or, stopped by a wall or the end of its run, sliding SLIDE_BACK back and blowing up); Withdraw, no shot, the Turtle pulled into its
// shell, taking TUCK_K of any damage until its next turn. The Turtle Warrior: Triple Hop, a leap along the arc that hops on twice the
// same way, each hop shorter, every landing boring a deep shaft (no crater) and hurting what's right there; Staff Leap, a jump straight
// ahead as far as the charge sets, then a staff sweep hitting everything within its reach in front (not through ground), and a blast
// at the staff's far end (none off the world).
// Its two forms are two vehicle types (VEH turtle and ninja, core.js), so each has its own art, hit box, moves and weapons
'use strict';

const FORM_LOCK=2; // turns of its own it can't switch back after a switch
const TUCK_K=0.5; // what a withdrawn Turtle takes of any damage
// Carapace Run: its speed out and back, its least run, how far back it slides, how high its middle rides over the ground, the shove
// its bump gives
const SLIDE_V=7, SLIDE_BACK_V=5, SLIDE_MIN=150, SLIDE_BACK=100, SLIDE_CY=7, SLIDE_SHOVE=14;
// Triple Hop: each hop after the leap, as a share of the leap's speed (so about a third as far, then a sixth); a landing's reach past a hull
const HOP3_K=[0.6,0.42], HOP3_R=34;
// Staff Leap: its least jump, how high it rises (world units), and its far-end blast
const VAULT_MIN=40, VAULT_UP=60, STAFF_END={id:'staffend',look:'none',dmg:18,splash:36,crater:16};
const TURTLE_TXT='#ffe08a';

/* ---------- the switch ---------- */
// may p switch form now: not within FORM_LOCK of its own turns after the last switch. formLeft: the turns until it may
const formReady=p=>p.formAt===undefined||p.turns-p.formAt>FORM_LOCK;
const formLeft=p=>formReady(p)?0:p.formAt+FORM_LOCK+1-p.turns;
// the banner's news at the start of p's turn: its switch ready again, the first turn it is
function formNews(p){ const V=VEH[p.type]; return V.form&&p.formAt!==undefined&&p.turns-p.formAt===FORM_LOCK+1?'Switch ready: '+ARMS[p.type][2].name:''; }
// p switches to its other form (fire in match.js; the device mirroring it gets the same call): its first shot picked, its aim as the new
// form starts, the moves it has left kept. Its turn goes on
function morph(p){
  p.type=VEH[p.type].form; p.formAt=p.turns; p.wpn=0; p.aims={}; p.angle=startAim(p.type); p.morphT=1; p.tucked=false;
  const gy=restY(p); if(gy<Infinity&&Math.abs(gy-p.y)<FALL_STEP) p.y=gy;
  const up=p.type==='ninja';
  tagText(p,up?'Turtle Warrior!':'Back in its shell',TURTLE_TXT,1.4);
  groundPuff(p.x-14,surfAt(p.x-14,p.y),5); groundPuff(p.x+14,surfAt(p.x+14,p.y),5);
  effects.push({kind:'flash',x:p.x,y:p.y-VEH_BOX[p.type].cy,r:40,life:0.25,max:0.25,lit:true});
  shake=Math.max(shake,reduceMotion?0:3);
  charging=false; power=0;
  updateArms(); updateHud();
  if(p.isAI&&!p.remote){ ai=null; startAI(p); } // it thinks again, in its new form (ai.js)
}
// Withdraw: in its shell until its next turn (nextTurn in match.js lets it out)
function withdraw(p){
  p.tucked=true; tagText(p,'Withdrawn: half damage',TURTLE_TXT,1.4);
  groundPuff(p.x,surfAt(p.x,p.y),4);
}

/* ---------- Carapace Run ---------- */
// it starts at the Turtle's front, on the ground, and skids the way it faces: reach set by the charge. It gets there along the ground
// from the Turtle's middle, as it would skid: a wall on the way (too steep to climb, or a cave's roof down on it) and it starts there
// on its way back already; an edge, and it starts at the edge, to fall from it
function startSlide(pr,p,A,f){
  const dir=p.facing, reach=VEH_BOX[p.type].rx*0.8; let x=p.x, g=p.y+8, wall=false;
  for(let d=0;d<reach;d+=SLIDE_V){ const nx=clamp(x+dir*SLIDE_V,20,WORLD_W-20), up=g-SLIDE_V*1.5-2, ny=surfAt(nx,up);
    if(nx===x||ny<up||ny<Infinity&&solidAt(nx,ny-SLIDE_CY*2)){ wall=true; break; }
    x=nx; if(!(ny<Infinity)||ny-g>FALL_STEP) break; g=ny; }
  pr.x=pr.px=x; pr.y=pr.py=g-SLIDE_CY; pr.vx=pr.vy=0; pr.r=7;
  pr.slide={left:SLIDE_MIN+(A.slide-SLIDE_MIN)*clamp(f,0,1),dir,back:wall?SLIDE_BACK:0,ret:wall,vy:0,hit:null};
}
// one frame of it along the ground (free of effects: the computer's simulation runs it too): up gentle rises, down any slope, over
// an edge it drops until it lands, a rise too steep for it a wall (met as it falls too). Out: it turns back (ret) at a wall, the
// world's end or the end of its run. Back: 'hit' (it blows up) where its SLIDE_BACK runs out, or at a wall; 'out' into the hazard or
// off the world. (A vehicle it bumps on its way out blows it up at once: slideWork)
function slideStep(pr){
  const S=pr.slide; pr.px=pr.x; pr.py=pr.y;
  if(!S.ret&&S.left<=0){ S.ret=true; S.back=SLIDE_BACK; }
  const dir=S.ret?-S.dir:S.dir, step=Math.min(S.ret?SLIDE_BACK_V:SLIDE_V,S.ret?S.back:S.left), nx=pr.x+dir*step;
  const turn=()=>{ if(S.ret) return 'hit'; S.ret=true; S.back=SLIDE_BACK; return 'fly'; };
  if(nx<20||nx>WORLD_W-20) return turn();
  const gy=pr.y+SLIDE_CY, ny=surfAt(nx,gy-step*1.5-2);
  if(S.vy||ny-gy>FALL_STEP){ // in the air, over an edge: it falls on as it goes, until it lands
    const land=surfAt(nx,gy)-SLIDE_CY;
    if(land<pr.y-step*1.5-2){ S.vy+=G; return turn(); } // a cliff's face, met as it falls: it turns back (falling on next frame), never up over it
    S.vy+=G; const y=pr.y+S.vy; pr.x=nx; if(S.ret) S.back-=step; else S.left-=step;
    if(y>=land){ pr.y=land; S.vy=0; } else pr.y=y;
    if(hazardOn()&&pr.y+SLIDE_CY>=hazardY()||pr.y>worldH+40) return 'out';
    return S.ret&&S.back<=0?'hit':'fly'; }
  if(!(ny<Infinity)||ny<gy-step*1.5-2||solidAt(nx,ny-SLIDE_CY*2)) return turn(); // a wall (or a cave's roof down on it)
  pr.x=nx; pr.y=ny-SLIDE_CY; if(S.ret) S.back-=step; else S.left-=step;
  pr.vx=dir*step; pr.vy=0;
  if(hazardOn()&&ny>=hazardY()) return 'out';
  return S.ret&&S.back<=0?'hit':'fly';
}
// what it does as it goes (stepProjectiles): the first vehicle it runs into on its way out (never its own Turtle; a teammate too)
// takes the bump and a shove, and the shell blows up against it (true: stepProjectiles sets it off now, the vehicle struck square);
// soil flicks up behind it
function slideWork(pr,r){
  const S=pr.slide, o=pr.owner;
  if(r==='fly'&&pr.age%3===0&&!S.vy) groundPuff(pr.x-(S.ret?-S.dir:S.dir)*6,pr.y+SLIDE_CY,1);
  if(S.ret||r!=='fly') return false;
  for(const q of players){ if(q===o||q.hp<=0||q.sunk||!vehHitR(q,pr.x,pr.y,pr.r)) continue;
    S.hit=q; pr.direct=q;
    damage(q,Math.round(pr.arm.bump*(doubleOn?2:1)*affK(o,q)),TURTLE_TXT,pr.x,undefined,o);
    if(!q.air&&!q.towed) q.shove={left:SLIDE_SHOVE*(VEH[q.type].slide??1),dir:S.dir};
    blastPop(pr.x,pr.y,10,{n:6,pal:['#ffffff','#ffd78a','#ffffff'],sharp:0.5}); shake=Math.max(shake,reduceMotion?0:4); cam.hitX=q.x;
    return true; }
  return false;
}

/* ---------- Triple Hop and Staff Leap ---------- */
// a hop landed with hops left: on again the way it was going, slower (free of effects; pr.thump: stepProjectiles makes the landing)
function hop3Off(pr){
  const H=pr.hop3, k=HOP3_K[Math.min(HOP3_K.length-1,H.left===2?0:1)], g=surfAt(pr.x,pr.y-6);
  H.left--; pr.landed=true; if(g<Infinity) pr.y=g-4;
  pr.vx=H.vx*k; pr.vy=-Math.max(2,Math.abs(H.vy))*k; pr.thump=true;
}
// a Triple Hop's landing: a shaft bored straight down, and a small splash round it (direct: the vehicle it landed on, which takes half
// as much again). last: the final one, where the Warrior stays, stepped clear of its own shaft
function hopLand(pr,direct,last){
  const A=pr.arm, o=pr.owner, x=pr.x, g=surfAt(x,pr.y-6), y=direct?pr.y:g<Infinity?g:pr.y;
  if(!direct&&g<Infinity){ const D=Math.min(A.shaft,groundDepth(x,y)-SHAFT_FLOOR); if(D>8) carveShaft(x,y-2,D,Math.PI/2,true); } // (never through the bottom of floating ground)
  for(const q of players){ if(q===o||q.hp<=0||q.sunk) continue;
    const d=q===direct?0:Math.max(0,Math.hypot(x-q.x,y-(q.y-VEH_BOX[q.type].cy*0.5))-12); if(d>HOP3_R) continue;
    damage(q,Math.round(A.dmg*(q===direct?1.5:1)*(doubleOn?2:1)*affK(o,q)),TURTLE_TXT,x,undefined,o);
    if(!q.air&&!q.towed) q.shove={left:12*(VEH[q.type].slide??1),dir:Math.sign(q.x-x)||Math.sign(pr.vx)||1}; }
  blastPop(x,y,12,{n:6,pal:['#fff1d6','#c9a26e','#fff8ea'],sharp:0.45}); blastRing(x,y,34,'240,225,195');
  hitBits('goo',x,y,8,{cs:SCENE.biome.chunks,sp:4,spread:0.9,s:[2,3.5],life:0.9,hard:true});
  groundPuff(x,y,6); shake=Math.max(shake,reduceMotion?0:4); cam.hitX=x;
  if(last&&!direct) stepClear(o,x,Math.sign(pr.vx)||o.facing);
}
// how much ground there is under (x, y), down to the bottom of the piece it's in (Infinity on grounded maps' bedrock)
function groundDepth(x,y){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y+1); return k<0?0:cols[xi][k+1]-Math.max(y,cols[xi][k]); }
const SHAFT_FLOOR=18; // the least ground a Triple Hop's shaft leaves under it
// the Warrior come down over its own shaft: it steps back (or on) until it stands on ground again, level with where it landed (never
// more than a hull and a half away)
function stepClear(o,x,dir){
  const g0=restY(o,x+dir*SHAFT_W)<Infinity?Math.min(restY(o,x-dir*SHAFT_W),restY(o,x+dir*SHAFT_W)):restY(o,x-dir*SHAFT_W); if(!(g0<Infinity)) return;
  for(let d=0;d<=VEH_BOX[o.type].rx*1.5;d+=2) for(const s of [-dir,dir]){ const nx=clamp(x+s*d,20,WORLD_W-20), gy=restY(o,nx);
    if(gy<Infinity&&gy<=g0+3&&!(hazardOn()&&gy+8>=hazardY()-4)){ o.x=nx; o.y=gy; return; } }
}
// Staff Leap's jump: straight ahead, rising VAULT_UP, landing as far off as the charge sets
function startVault(pr,p,A,f){
  const d=VAULT_MIN+(A.vault-VAULT_MIN)*clamp(f,0,1), U=Math.sqrt(2*G*VAULT_UP), T=2*U/G;
  pr.vx=p.facing*d/T; pr.vy=-U; pr.windF=0;
}
// the Turtle Warrior lands (impact in combat.js): the last hop of a Triple Hop, or a Staff Leap's sweep
function turtleImpact(pr){
  if(pr.arm.hop3){ hopLand(pr,pr.direct,true); return; }
  const A=pr.arm, o=pr.owner, dir=o.facing, top=o.y-VEH_BOX[o.type].cy;
  o.swing=1; cam.hitX=o.x+dir*A.sweep*0.5;
  for(const q of players){ if(q===o||q.hp<=0||q.sunk) continue;
    const b=VEH_BOX[q.type], ahead=(q.x-o.x)*dir;
    if(ahead<-b.rx*0.5||ahead-b.rx>A.sweep||Math.abs(q.y-b.cy-top)>b.ry+40||!sweepClear(o.x,top,q)) continue;
    damage(q,Math.round(A.dmg*(doubleOn?2:1)*affK(o,q)),TURTLE_TXT,o.x,undefined,o);
    if(!q.air&&!q.towed) q.shove={left:20*(VEH[q.type].slide??1),dir}; }
  hfx('sweep',o.x,top,{life:0.35,dir,reach:A.sweep});
  // the staff's far end comes down: a blast where it strikes the ground (or in the air, past an edge); none past the world's end
  const ex=staffEnd(o.x,dir,A); if(ex===null) return;
  const g=surfAt(ex,top-30), ey=g<Infinity&&g<o.y+40?g:top;
  impact({...pr,arm:STAFF_END,look:'none',x:ex,y:ey,px:ex,py:ey-4,vx:0,vy:1,dmg:STAFF_END.dmg,splash:STAFF_END.splash,crater:STAFF_END.crater,air:0,direct:null});
}
// where the staff's far end comes down, swung from x: null when that's off the world
const staffEnd=(x,dir,A)=>{ const ex=x+dir*A.sweep; return ex<4||ex>WORLD_W-4?null:ex; };
// can the staff, swung at height y from x, reach q: no ground between, to its middle or to its top
function sweepClear(x,y,q){
  const b=VEH_BOX[q.type], open=ty=>{ const n=Math.max(1,Math.ceil(Math.hypot(q.x-x,ty-y)/4));
    for(let i=1;i<n;i++){ const sx=x+(q.x-x)*i/n; if(sx>=0&&sx<WORLD_W&&solidAt(sx,y+(ty-y)*i/n)) return false; } return true; };
  return open(q.y-b.cy)||open(q.y-b.cy-b.ry*0.8);
}

/* ---------- looks ---------- */
// still moving: its staff swinging, its switch or its Withdraw easing in or out (so it isn't drawn from its cached sprite: vehicles.js)
const turtleBusy=q=>q.swing>0||q.morphT>0||Math.abs((q.tuckA||0)-(q.tucked?1:0))>0.01;
function turtleTick(q,dt){
  if(q.swing>0) q.swing=Math.max(0,q.swing-dt*2.4);
  if(q.morphT>0) q.morphT=Math.max(0,q.morphT-dt*2.5);
  const k=q.tucked?1:0, a=q.tuckA||0; if(a!==k) q.tuckA=reduceMotion?k:a+clamp(k-a,-dt*5,dt*5);
}
// the shell skidding: a low ochre dome on its back, its plates showing, rocking as it goes
function drawCarapace(pr,ink,lx,ly){
  const r=pr.r*1.3, rock=Math.sin(pr.age*0.5)*0.12;
  ctx.save(); ctx.translate(pr.x,pr.y+2); ctx.rotate(rock);
  const dome=()=>{ ctx.beginPath(); ctx.moveTo(-r,2); ctx.bezierCurveTo(-r,-r*0.9,r,-r*0.9,r,2); ctx.closePath(); };
  dome(); ctx.strokeStyle=ink; ctx.lineWidth=OW*2; ctx.stroke(); ctx.fillStyle=TONES.tshell.mid; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle=TONES.scute.mid; for(const [x,y,w] of [[-r*0.5,-r*0.25,r*0.42],[r*0.5,-r*0.25,r*0.42],[0,-r*0.55,r*0.38]]){ ctx.beginPath(); ctx.ellipse(x,y,w,w*0.75,0,0,7); ctx.fill(); }
  ctx.fillStyle=TONES.scute.hi; ctx.beginPath(); ctx.ellipse(-r*0.2,-r*0.55,r*0.3,r*0.14,-0.2,0,7); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(-r-1,0.5,2*r+2,3,1.5); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.6; ctx.stroke(); ctx.fillStyle=TONES.tmarg.mid; ctx.fill();
  ctx.restore();
}
// a Carapace Run blowing up: a burst of dust and the shell's plates flying
function carapaceHit(x,y,R){
  blastFlash(x,y,R,'255,236,190',0.18);
  blastPop(x,y,clamp(R*0.65,12,24),{n:8,pal:['#fff3d6','#e8a94e','#fff3d6'],sharp:0.5});
  blastRing(x,y,R*2.2,'245,222,180'); blastWave(x,y,R);
  hitBits('shell',x,y,7,{cs:[TONES.scute.mid,TONES.tshell.mid,TONES.tmarg.mid],sp:6.5,spread:1,s:[3,5],life:1.3,hard:true});
  blastDebris(x,y,R,{n:0.8});
  blastPuffs(x,y,R,5,{col:dustCol(),r:R*0.4,life:1.5,up:0.35});
}
// the staff's sweep: a pale crescent swung out in front of the Warrior (drawHfx in hits.js)
function drawSweep(e,f,ink){
  const u=1-f, R=e.reach, a0=-Math.PI*0.75, a1=a0+Math.PI*0.75*Math.min(1,u*2.2);
  ctx.save(); ctx.translate(e.x,e.y); ctx.scale(e.dir,1); ctx.globalAlpha=Math.min(1,f*2.5);
  ctx.lineWidth=10; ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(0,0,R*0.75,a0,a1); ctx.stroke();
  ctx.lineWidth=3.5; ctx.strokeStyle='#ffffff'; ctx.beginPath(); ctx.arc(0,0,R*0.75,a0+0.15,a1); ctx.stroke();
  ctx.restore();
}
// the aim for the Turtle's shots, none of which take one: the dial greyed out, and for a Carapace Run dots along the ground as far as
// the charge would send it (where it turns back), for a Staff Leap the jump's arc and the reach of its sweep
function drawTurtleReach(p,ink){
  const D=aimDial(p); ctx.save(); ctx.globalAlpha=0.35; const tc=COLORS[p.team]; COLORS[p.team]='#8a8f9c';
  try{ drawDialArc(p,D,ink); } finally{ COLORS[p.team]=tc; } ctx.restore();
  const A=armOf(p), f=(charging?power:0)/100, pts=[], dot=(x,y,r)=>{ ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,y,r+OW*0.8,0,7); ctx.fill(); ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); };
  if(A.slide){ const pr={x:0,y:0,owner:p}; startSlide(pr,p,A,f);
    for(let n=0;n<200&&slideStep(pr)==='fly'&&!pr.slide.ret;n++) if(n%3===0) pts.push([pr.x,pr.y+SLIDE_CY-2]);
    pts.forEach(([x,y],i)=>dot(x,y,2.6-i/Math.max(1,pts.length))); }
  else if(A.vault){ const pr={x:p.x,y:p.y-4,owner:p}; startVault(pr,p,A,f);
    for(let n=0;n<120;n++){ pr.vy+=G; pr.x+=pr.vx; pr.y+=pr.vy; if(n%4===0) pts.push([pr.x,pr.y]); if(pr.vy>0&&pr.y>=surfAt(pr.x,pr.y-8)-4) break; }
    pts.forEach(([x,y],i)=>dot(x,y,2.4-i/Math.max(1,pts.length)*0.8));
    const lx=pr.x, ex=lx+p.facing*A.sweep, gy=surfAt(lx,pr.y-30);
    ctx.save(); ctx.setLineDash([5,5]); ctx.lineWidth=1.6; ctx.strokeStyle='rgba(255,255,255,.75)';
    if(gy<Infinity){ ctx.beginPath(); ctx.moveTo(lx,gy-8); ctx.lineTo(ex,gy-8); ctx.stroke(); }
    if(staffEnd(lx,p.facing,A)!==null){ ctx.beginPath(); ctx.arc(ex,(gy<Infinity?gy:pr.y)-4,STAFF_END.splash*BLAST_K*0.6,0,7); ctx.stroke(); } ctx.restore(); }
}

/* ---------- the computer ---------- */
// which shot the Turtle takes (pickArm in ai.js). As the Turtle: up as the Warrior when its target is near and it can, back into its
// shell now and then when it's hurt, else the Carapace Run. As the Warrior: back into the shell when it's hurt or its target is far,
// a Staff Leap when the target is in its reach, else the Triple Hop
function turtleArm(p,tgt){
  const R=Math.random, d=Math.abs(tgt.x-p.x), hurt=p.hp<VEH[p.type].hp*0.35;
  if(p.type==='turtle'){
    if(formReady(p)&&d<700&&!hurt&&R()<0.6) return 2;
    if(hurt&&R()<0.3) return 1;
    return 0; }
  if(formReady(p)&&(hurt||d>1100||p.mudNow)&&R()<0.6) return 2; // (muddied, its hops would go anywhere: Mud Flick, croc.js)
  return staffFor(p,tgt)!==null&&(p.mudNow||R()<0.75)?1:0;
}
// would a Staff Leap from p catch tgt in its sweep: the charge it needs, or null (level ground, roughly: it lands about where its arc
// says, and sweeps from there)
function staffFor(p,tgt){
  const A=ARMS[p.type].find(a=>a.vault); if(!A||!tgt) return null;
  const dir=Math.sign(tgt.x-p.x)||p.facing, d=Math.abs(tgt.x-p.x)-A.sweep*0.5;
  if(Math.abs(tgt.y-p.y)>60) return null;
  const want=clamp(d,VAULT_MIN,A.vault); if(d>A.vault+A.sweep*0.3) return null;
  const lx=p.x+dir*want, ly=restY(p,lx); if(!(ly<Infinity)||!safeLand({x:lx,y:ly})) return null; // (never a jump into the hazard or off a drop: ai.js)
  if(!sweepClear(lx,ly-VEH_BOX[p.type].cy,tgt)) return null; // (nor at one behind ground its staff can't swing through)
  p.facing=dir;
  return clamp(Math.round((want-VAULT_MIN)/(A.vault-VAULT_MIN)*100),2,AI_PW);
}
// a Carapace Run: how far to send it so it reaches tgt, or null if it can't get there along the ground
function slideFor(p,tgt){
  const A=ARMS[p.type].find(a=>a.slide); if(!A||!tgt) return null;
  const dir=Math.sign(tgt.x-p.x)||p.facing, keep=p.facing; p.facing=dir;
  const pr={x:0,y:0,owner:p}; startSlide(pr,p,A,1); let hitAt=null;
  for(let n=0;n<300&&!pr.slide.ret;n++){ const r=slideStep(pr); if(r!=='fly') break;
    for(const q of players) if(q!==p&&q.hp>0&&!q.sunk&&vehHitR(q,pr.x,pr.y,pr.r)){ hitAt=q; break; } if(hitAt) break; }
  p.facing=keep;
  if(hitAt!==tgt) return null;
  const run=Math.abs(pr.x-(p.x+dir*VEH_BOX[p.type].rx*0.8));
  return {dir,pw:clamp(Math.ceil((run+30-SLIDE_MIN)/(A.slide-SLIDE_MIN)*100),3,AI_PW)};
}

/* ---------- the art ---------- */
// The Turtle (a desert tortoise) and the Turtle Warrior, cel-shaded like the Dragon and the Fire Salamander, facing right on y 9. Both are
// parts lists for vehicleParts (vehicles.js), with vehicles5.js's kit (partKit)
const TURTLE_CEL={cel:true,ink:'#2a1d10',shade:'rgba(70,40,10,.32)'};
// ellipses of plate on a shell: [x, y, half width, half height, turn]
const TURTLE_SCUTES=[[-7.4,-11.8,4.8,3.8,0.1],[0.3,-14,4.6,3.4,0],[8,-11.8,4.8,3.8,-0.1],[-14.7,-4.4,4.8,4.5,0.3],[-5.1,-5.4,5.1,4.5,0],[5.1,-5.4,5.1,4.5,0],[14.7,-4.4,4.6,4.5,-0.3]];
const NINJA_SCUTES=[[-8.6,-18.6,3.8,3.8,0.2],[-8.6,-10.6,4.2,3.8,0],[-7.9,-2.9,3.8,3.5,-0.2]];
const NINJA_PIV=[14.9,-14.7], NINJA_STAFF=Math.atan2(-11.2,53.5); // its front hand, where the staff turns as it swings; the staff's line at rest
// walking, not rolling: a foot's place in its stride from the distance walked (rl, local units) and its phase (0..1). Planted (the
// first half), it slides back under the body exactly as fast as the body goes on, so it never skids; then it lifts and swings forward.
// dx: from under its rest, R ahead to R behind; up: its lift, 0..1; u: where in the stride it is
function stride(rl,ph,R){ const u=((rl/(4*R)+ph)%1+1)%1; return u<0.5?{dx:R-4*R*u,up:0,u}:{dx:-R+4*R*(u-0.5),up:Math.sin((u-0.5)*2*Math.PI),u}; }
// the Turtle's stride (half its step), how high a foot lifts, how much its shell rises between steps, how far its head pumps
const TORT_R=2.6, TORT_LIFT=1.5, TORT_BOB=0.4, TORT_NOD=0.6;
// the Turtle Warrior's legs. Standing, a wide stance; walking, its feet step under its hips. It stands up straight on a slope (VEH
// upright): each foot planted on the ground under it (nearer together the steeper), the body lowered so the lower foot reaches, and
// it rises a little over each planted foot. far, near: each foot's x, lift (up) and ground (gy); body: how far the body sits lower
const NINJA_R=4.2, NINJA_LIFT=2.2, NINJA_THIGH=6.2, NINJA_SHIN=5.4, NINJA_RISE=0.6;
function ninjaLegs(q,K){
  const ts=clamp(Math.tan(groundSlope(q))*q.facing,-0.8,0.8), wk=q.drv||0, rl=K.roll/VEH_S, narrow=1-0.45*Math.abs(ts);
  const foot=(rest,hx,ph)=>{ const g=stride(rl,ph,NINJA_R), x=rest*narrow*(1-wk)+(hx+g.dx)*wk; return {x,up:g.up*NINJA_LIFT*wk,gy:9+ts*x,u:g.u}; };
  const far=foot(-6.5,-3,0.5), near=foot(5.4,0.9,0);
  return {far,near,tilt:Math.atan(ts),body:Math.max(0,ts*far.x,ts*near.x)*0.55-wk*NINJA_RISE*(0.5-0.5*Math.cos(4*Math.PI*near.u))};
}
// a leg from hip H to its ankle over foot f: [hip, knee, ankle], the knee bent forward (the ankle drawn in if the leg can't reach)
function ninjaLeg(H,f){
  const L1=NINJA_THIGH, L2=NINJA_SHIN; let A=[f.x,f.gy-2-f.up], dx=A[0]-H[0], dy=A[1]-H[1], d=Math.hypot(dx,dy)||1;
  if(d>L1+L2-0.05){ const k=(L1+L2-0.05)/d; A=[H[0]+dx*k,H[1]+dy*k]; dx*=k; dy*=k; d=L1+L2-0.05; }
  const ux=dx/d, uy=dy/d, a=(L1*L1-L2*L2+d*d)/(2*d), h=Math.sqrt(Math.max(0,L1*L1-a*a));
  return [H,[H[0]+ux*a+uy*h,H[1]+uy*a-ux*h],A];
}
// a foot's outline (and nails) round its ankle A, as drawn standing on level ground, turned to lie along the slope (less as it lifts)
const NINJA_FAR_FOOT=[[-2.8,0],[1.1,-0.3],[2.8,1.1],[1.8,2],[-2.4,2],[-3.5,1.1]], NINJA_NEAR_FOOT=[[-2.1,0],[1.8,-0.6],[4.9,0.4],[5.3,1.8],[-1.4,2],[-2.4,1.1]];
const ninjaFoot=(A,f,tilt,pts)=>turn(A[0],A[1],tilt*(1-Math.min(1,f.up)),pts);
// the staff's turn as it sweeps (q.swing 1 down to 0): up over its head, down hard past level, and back
const staffSwing=q=>{ if(!(q.swing>0)||reduceMotion) return 0; const s=1-q.swing; return s<0.55?-1.25+1.85*s/0.55:0.6*(1-(s-0.55)/0.45); };
// a shell's plates: soft ellipses with a growth ring and a lighter boss, clipped to the shell
function turtleScutes(K,list,clip,M){
  for(const [x,y,a,b,r] of list){ const [X,Y]=M([[x,y]])[0];
    K.part(ellR(X,Y,a,b,r),'scute',Y-b,Y+b,{...TURTLE_CEL,clip,det:true});
    K.line(Array.from({length:13},(_,i)=>{ const t=i/12*2*Math.PI; return [X+Math.cos(t)*a*0.62,Y+Math.sin(t)*b*0.6]; }),0.32,'tmarg',{ow:0,det:true}); }
}
ART5.turtle=function(K,q,phi,t){
  const {part,line,P}=K, cel=(pts,tone,o,sharp)=>K.smooth(pts,tone,Object.assign({},TURTLE_CEL,o),sharp);
  const tu=clamp(q.tuckA||0,0,1), drop=tu*3.2; // Withdraw: the shell settles onto the ground, head, legs and tail drawn in
  // walking: the legs step in diagonal pairs (stride), the head pumping a little with each step and the shell rising between them
  const wk=q.drv||0, rl=K.roll/VEH_S, u0=stride(rl,0,TORT_R).u, nod=wk*TORT_NOD*Math.sin(4*Math.PI*u0), rise=wk*TORT_BOB*(0.5-0.5*Math.cos(4*Math.PI*u0));
  const B=pts=>pts.map(([x,y])=>[x,y+drop]), H=pts=>pts.map(([x,y])=>[x-tu*12+nod,y+drop+tu]), L=pts=>pts.map(([x,y])=>[x,9-(9-y)*(1-0.85*tu)]);
  const leg=(pts,tone,ph,nails)=>{ const g=stride(rl,ph,TORT_R), dx=g.dx*wk, up=g.up*TORT_LIFT*wk, w=y=>clamp((y-1.5)/7.5,0,1); // (the foot moves, the top stays under the shell)
    cel(L(pts.map(([x,y])=>[x+dx*w(y),y-up*w(y)])),tone,{gnd:true});
    if(nails&&tu<0.6) for(const x of nails) part(ellP(x+dx,8.5-up,0.55,0.42),'tbelly',8-up,9-up,{...TURTLE_CEL,det:true,gnd:true}); };
  leg([[12.6,1],[16.4,1],[16.7,4.5],[17.7,7.7],[17,9],[12.2,9],[11.3,7.7],[11.9,4.5]],'tskindk',0.5); // far legs, in shade
  leg([[-13.7,1],[-8.9,1],[-8.9,5.2],[-8.6,8],[-9.5,9],[-14,9],[-14.6,7.7],[-14,4.5]],'tskindk',0);
  cel(B([[-18.9+tu*3,1.3],[-22.4+tu*3,2.3],[-24.6+tu*4,3.9],[-23.7+tu*4,4.2],[-20.8+tu*3,3.9],[-18.2,3.2]]),'tskin'); // the tail
  // the short neck and the head: a rounded dome with a soft beak, a big friendly eye under a heavy lid, a smile
  const nk=tubeOf(H([[16.6,2],[19.5,0.7],[21.4,-0.9],[22.4,-1.9]]),u=>5.8-1.2*u,4); cel(nk.out,'tskin');
  const hd=cel(H([[19.8,-2.8],[20.8,-5.4],[23.4,-6.7],[26.6,-6.7],[29.1,-5.4],[30.7,-3.5],[31,-1.6],[29.8,0],[27.2,0.8],[24,1],[21.1,0]]),'tskin',{gl:H([[22.6,-5.6]])[0]});
  part(ellP(...H([[27.5,-1.4]])[0],1,0.5),'pink',-2,-1,{...TURTLE_CEL,det:true,clip:hd});
  line(H([[31,-1.9],[29.1,-0.6],[26.6,-0.6],[25.6,-1.2]]),0.4,'ink',{ow:0,det:true});
  const [ex,ey]=H([[25.6,-3.8]])[0], lk=Math.cos(phi)*0.25, lv=Math.sin(phi)*0.25;
  part(ellP(ex,ey,1.2,1.15),'ivory',ey-1.2,ey+1.2,{...TURTLE_CEL,det:true});
  part(circP(ex+0.3+lk,ey+0.05+lv,0.75),'ink',ey-0.8,ey+0.8,{det:true}); part(circP(ex+0.5+lk,ey-0.35+lv,0.25),'ivory',ey-0.6,ey,{det:true,cel:true});
  line([[ex-1.3,ey-0.1],[ex,ey-1.7],[ex+1.35,ey-0.3]],0.42,'ink',{ow:0,det:true}); // the lid
  part(circP(...H([[29.9,-4]])[0],0.25),'ink',-4.3,-3.7,{det:true});
  // the shell: a high dome, dark between its plates, with its rim of small plates under it
  const dome=B([[-19.8,2],[-18.9,-4.1],[-15.7,-9.9],[-9.9,-14.4],[-2.9,-16.6],[2.9,-16.6],[9.6,-14.7],[15.4,-10.5],[18.9,-4.4],[19.8,2],[0,3.2]]);
  const D=cel(dome,'tshell',{side:true});
  turtleScutes(K,TURTLE_SCUTES,D,B);
  const sk=cel(B([[-20.8,0.7],[-10.9,1.6],[0,2.1],[10.9,1.6],[20.8,0.4],[21.8,1.6],[20.2,3.6],[10.9,4.5],[0,5],[-10.9,4.5],[-20.2,3.6],[-21.8,2]]),'tmarg');
  for(let k=1;k<10;k++){ const x=-20.8+k*4.2, s=Math.sin(k/10*Math.PI); line(B([[x,1+s*0.8],[x+0.3,2.5+s],[x,3.6+s*1.2]]),0.3,'tshell',{ow:0,det:true}); }
  // the teal scarf round its neck, one end streaming back over the shell (fluttering as it stands)
  const fl=K.sway(3.1,0.4,0.6);
  if(tu<0.6){ // (withdrawn, it goes in with the head)
  cel(H([[15.7,-1.2],[15,-3.5],[16.3+fl*0.3,-5.4],[17.3+fl,-6],[17.9+fl,-5.4],[16.6,-3.5],[17,-1.2]]),'tteal',{det:true});
  cel(H([[16,1.3],[16.6,-0.9],[18.9,-1.9],[21.4,-2.2],[22.4,-0.9],[22.1,1.3],[19.8,2.3],[17.3,2.6]]),'tteal'); }
  // near legs: thick round columns with blunt nails
  leg([[9.9,2.3],[14.1,2],[14.7,5.2],[15.7,7.7],[15.4,9],[9.9,9],[9,8],[9.6,5.2]],'tskin',0,[12.8,13.9,15]);
  leg([[-17.3,2],[-12.2,2],[-11.5,5.2],[-11.2,8],[-11.8,9],[-17,9],[-17.9,7.7],[-17.6,4.8]],'tskin',0.5,[-14.4,-13.3,-12.2]);
  if(rise) moveParts(P.filter(p=>!p.gnd),new DOMMatrix().translate(0,-rise)); // (the shell, head and tail ride up over the planted feet)
  // no gun: its shots skid off its front, low (the dial rings that, greyed: none of them takes an aim)
  P.gun={x:19.5,y:2.6+drop,tx:19.5+Math.cos(phi)*8,ty:2.6+drop+Math.sin(phi)*8,phi};
  if(q.morphT>0&&!reduceMotion){ const s=1+0.22*Math.sin(Math.PI*q.morphT); moveParts(P,new DOMMatrix([s,0,0,s,0,9-9*s])); } // the switch: a pop
  moveParts(P,new DOMMatrix().translate(-3,0)); // (its middle over its middle: the head reaches further forward than the tail back)
};
ART5.ninja=function(K,q,phi,t){
  const {part,line,P}=K, cel=(pts,tone,o,sharp)=>K.smooth(pts,tone,Object.assign({},TURTLE_CEL,o),sharp), air=!!q.air;
  const tb=(pts,ws,tone,o)=>cel(tubeOf(pts,u=>u<0.5?ws[0]+(ws[1]-ws[0])*u*2:ws[1]+(ws[2]-ws[1])*(u-0.5)*2,5).out,tone,o);
  const id=([x,y])=>[x,y], I=pts=>pts.map(id);
  // the shell on its back, its plates and the rim along its edge
  const S=cel([[-7.2,-24.6],[-1.6,-23.2],[1.6,-16.2],[1.6,-7.4],[-0.9,0.2],[-5.8,4.1],[-10.7,3.1],[-14.2,-2.9],[-15.2,-11.6],[-13.8,-19.3],[-11,-23.5]],'tshell',{side:true});
  turtleScutes(K,NINJA_SCUTES,S,I);
  line([[-7.2,-23.5],[-2.6,-22.1],[0.2,-15.8],[0.2,-7.4],[-1.9,-0.8],[-5.8,2.7]],0.8,'tmarg',{ow:0,det:true});
  // the mask's tails, streaming back
  const fl=K.sway(4.2,0,0.8);
  tb([[-0.2,-25.3],[-3.3,-26.3+fl*0.5],[-6.8,-25.3+fl],[-10,-26.3+fl*1.4]],[1.75,1.4,0.5],'tteal',{det:true});
  tb([[-0.2,-24.2],[-3,-22.5],[-5.4,-19.3+fl*0.4],[-8.6,-17.9+fl]],[1.75,1.4,0.5],'tteal',{det:true});
  // the staff's swing: it turns about the front hand, the back hand with it
  const sw=staffSwing(q), [px,py]=NINJA_PIV, bh=turn(px,py,sw,[[-5.4,1.1]])[0];
  // far leg and far arm, in shade. On the ground its legs walk, and stand on the slope under them (ninjaLegs)
  const Lg=air?null:ninjaLegs(q,K);
  const lf=air?[[-3,-2.2],[-1.4,0.4],[-4.1,3.6]]:ninjaLeg([-3,-2.2+Lg.body],Lg.far);
  tb(lf,[5.25,3.85,3.15],'tskindk',{gnd:!air});
  if(!air) cel(ninjaFoot(lf[2],Lg.far,Lg.tilt,NINJA_FAR_FOOT),'tskindk',{gnd:true});
  tb([[-0.2,-17.6],[4,-12.3],bh],[3.5,2.62,2.27],'tskindk');
  // the body and its belly plate
  cel([[-3,-20.7],[3,-21.8],[8.2,-18.6],[9.6,-12.3],[8.6,-5.7],[5.4,-0.8],[0.5,0.6],[-3.7,-0.4],[-5.4,-5.7],[-5.4,-14.4]],'tskin');
  const pl=cel([[-1.2,-19],[3.3,-19.7],[7.2,-16.9],[7.9,-11.6],[6.8,-6],[4,-1.8],[0.5,-0.8],[-1.9,-2.2],[-3,-7.4],[-3,-14.8]],'tbelly',{gl:[1.5,-16]});
  for(const y of [-14.6,-10.4,-6.2]) line([[-3.6,y+0.7],[2.3,y-1],[8.8,y+0.4]],0.28,'tmarg',{ow:0,det:true,clip:pl});
  line([[2.1,-19.8],[2.8,-10.6],[1.8,-0.2]],0.28,'tmarg',{ow:0,det:true,clip:pl});
  // the near leg (knees up in a leap), its foot and a rounded steel knee pad
  const lg=air?[[0.9,-1.8],[7.5,0.2],[6.1,4.1]]:ninjaLeg([0.9,-1.8+Lg.body],Lg.near);
  tb(lg,[5.95,4.38,3.5],'tskin',{gnd:!air});
  if(!air){ cel(ninjaFoot(lg[2],Lg.near,Lg.tilt,NINJA_NEAR_FOOT),'tskin',{gnd:true});
    for(const [x,y] of ninjaFoot(lg[2],Lg.near,Lg.tilt,[[2.5,1.5],[3.5,1.5],[4.6,1.5]])) part(ellP(x,y,0.5,0.4),'tbelly',y-0.4,y+0.4,{...TURTLE_CEL,det:true,gnd:true}); }
  const [kx,ky]=lg[1]; part(ellR(kx+0.3,ky,2.3,2.1,0.4),'steel',ky-2.1,ky+2.1,{det:true});
  // the teal sash, knotted at the hip, its end hanging
  cel([[-5.4,-3.6],[1.9,-4.6],[9.3,-4.3],[9.3,-1.5],[1.9,-1.8],[-5.1,-0.8]],'tteal');
  tb([[4,-1.8],[3,1.3+K.sway(2.4,1,0.3)],[3.7,4.5]],[1.57,1.4,0.7],'tteal',{det:true});
  part(ellP(4.4,-2.9,1.4,1.2),'tteal',-4.1,-1.7,{...TURTLE_CEL,det:true});
  // the bamboo staff: steel at both ends, bound in teal at the grip, a node every so often
  const sa=NINJA_STAFF+sw;
  K.gun(px,py,[[-32.2,22.5,1.75,'bamboo',0,0.8],[-7.5,2,2.3,'tteal',0,0.6],[-32.2,-30.4,2.15,'steel',0,0.7],[20.7,22.5,2.15,'steel',0,0.7],
    ...[-24,-17,10,16].map(s=>[s,s+0.4,2,'tmarg',0,0.1])],22.5,sa);
  // the neck and the round head, its mask band following the curve of it, one eye showing through (it looks along the aim)
  cel([[1.2,-21.8],[4.7,-21.8],[5.4,-19.3],[0.9,-19]],'tskin');
  const hd=cel([[-0.2,-24.2],[0.5,-27.4],[3.3,-29.3],[6.8,-29.5],[10,-28.1],[11.7,-25.6],[12.1,-23.5],[10.7,-21.4],[7.9,-20.4],[4.4,-20.2],[1.2,-21.4]],'tskin',{gl:[3.2,-28]});
  cel([[-1.2,-26.7],[4.4,-27.8],[9.6,-27.4],[12.8,-26],[12.8,-23.5],[9.6,-24.6],[4.4,-24.6],[-1.2,-23.5]],'tteal',{clip:hd,det:true});
  part(ellP(0,-25.1,1.3,1.5),'tteal',-26.6,-23.6,{...TURTLE_CEL,det:true});
  const ex=8.9, ey=-25.6, lk=Math.cos(phi)*0.3, lv=Math.sin(phi)*0.3;
  part(ellP(ex,ey,1.15,0.75),'ivory',ey-0.75,ey+0.75,{...TURTLE_CEL,det:true});
  part(circP(ex+0.3+lk,ey+0.05+lv,0.5),'ink',ey-0.5,ey+0.5,{det:true});
  line([[7.2,-27],[9.3,-27.8],[11,-26.7]],0.45,'ink',{ow:0,det:true}); // a determined brow
  line([[11.9,-23],[10.3,-21.8],[8.2,-21.8]],0.38,'ink',{ow:0,det:true}); // a grin
  part(circP(11.5,-25.1,0.25),'ink',-25.4,-24.8,{det:true});
  // the near arm, a rounded steel elbow pad, and its hands wrapped round the staff
  tb([[3,-17.2],[5.4,-11.3],[px,py+1.4]],[4.2,3.15,2.62],'tskin');
  part(ellR(5.6,-11.1,1.8,1.6,0.3),'steel',-12.7,-9.5,{det:true});
  for(const [hx,hy] of [bh,[px,py]]){ part(ellP(hx,hy,1.95,1.85),'tskin',hy-1.85,hy+1.85,{...TURTLE_CEL});
    line([[hx-0.7,hy-1.6],[hx-1,hy],[hx-0.5,hy+1.4]],0.25,'tskindk',{ow:0,det:true}); }
  // its hop takes the aim from its middle (the dial rings that); a Staff Leap takes none
  P.gun={x:2.3,y:-12.7,tx:2.3+Math.cos(phi)*14,ty:-12.7+Math.sin(phi)*14,phi};
  if(Lg&&Lg.body){ moveParts(P.filter(p=>!p.gnd),new DOMMatrix().translate(0,Lg.body)); P.gun.y+=Lg.body; P.gun.ty+=Lg.body; } // (the body over its legs: lowered on a slope, rising with each step)
  if(q.morphT>0&&!reduceMotion){ const s=1+0.18*Math.sin(Math.PI*q.morphT); moveParts(P,new DOMMatrix([s,0,0,s,0,9-9*s])); } // the switch: a pop
};
