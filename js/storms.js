// Weather events: a lightning column that charges shells flying through it (a charged shell brings a bolt down where it lands)
// and a cyclone that catches shells, spins them and flings them on faster. Lightning reaches from the sky to the bottom of the
// world; a cyclone only down to the ground (at each x across it, the first ground from the top: cycloneOver), so nothing under
// ground (in a cave, under a floating island) is caught or shoved, and a caught shell that meets ground goes off there.
// And Sudden Death's storm: rain over the whole map, and lightning striking every vehicle at every turn change.
'use strict';

// Each kind forms on its own: at the start of a turn (after the first WX_T0 turns), one not already up forms with WX_P,
// at least WX_CLEAR from every living vehicle (past its own half-width). It stays WX_LIFE turns (each player's turn counts),
// sliding WX_DRIFT world units downwind per unit of wind at every turn change, and fades once spent or off the map.
// A "turn" here is a weather tick (stormTick): two a round of play (every vehicle moving once), so events come and go at the same
// pace per round however many teams and vehicles there are; in 1v1 that is every turn.
const WX_P=0.18, WX_T0=2, WX_LIFE=[2,4], WX_DRIFT=12, WX_CLEAR=150;
// lightning: column width; a charged shell's bolt (full shell, or one piece of a split, a volley or a burst), frames after it
// lands (its crater: only how big its blast looks, as no event's lightning digs); HP a vehicle standing in the column loses, once a
// turn (boltDown: cover can take it instead)
const BOLT_W=30, BOLT_FULL={dmg:24,splash:45,crater:14}, BOLT_PIECE={dmg:10,splash:32,crater:7}, BOLT_WAIT=12, BOLT_ZAP=8;
// Sudden Death (doubleOn): rain over the whole map, and at every turn change a bolt comes down on every vehicle still in it for SD_ZAP,
// flat (double damage doesn't apply to it; a shield takes it instead, and breaks). The rain is for looks: shells fly through it as before
const SD_ZAP=10;
// a bolt onto a vehicle (the storm's, and a column's: boltDown) flashes on the ground under it, if that is within twice this, and digs nothing
const BOLT_MARK=8;
// cyclone: width range; frames a caught shell spins; the forward speed the fling adds to the shell's own; the fling's least climb
// (degrees: a shell climbing more steeply as it went in keeps its own climb). Only the shell's forward speed and climb feed the
// fling, so more power always carries farther through a cyclone, and every width flings the same
const CYC_W=[40,120], SPIN_F=24, FLING_V=2.1*SHOT_K, FLING_A=35;
// lightning's big strikes, for looks only: every STRIKE_GAP seconds (somewhere in that range) 2 to 4 forked bolts come down the
// column at once from above the view, lit for STRIKE_T with a re-strike flicker or two; one in view flashes the scene, rumbles
// the camera and throws sparks and a ring where each bolt lands. The column's own dimmer flicker goes on between them
const STRIKE_GAP=[1,2], STRIKE_T=0.5;
let storms=[], stormN=0; // live columns: {id,kind:'bolt'|'cyclone',x,w,left,dx,a,dying,sp,ph}. x is where it acts; dx eases after it on screen
// (lightning also has bigT: seconds to its next big strike, sn: strikes so far, strike: the one lit now, {t, bolts})
let stormFlash=0; // the scene's flash from a big strike in view: 1 as it strikes, fading fast (drawStormFlash)
let rainA=0, rainLit=0; // Sudden Death's rain: how far it has swept in (0 to 1), and its storm band lit by the lightning (1 as it strikes, fading)

function resetStorms(){ storms=[]; stormFlash=0; rainA=rainLit=0; updateStormHud(); }
const stormTurn=()=>players.reduce((s,q)=>s+q.turns,0); // turns played so far, every side's
const stormHalf=()=>Math.max(1,setup.teams*setup.teamSize/2); // vehicle turns to a weather tick: half a round of play (a fraction, with an odd field)
const stormRound=()=>Math.floor(stormTurn()/stormHalf()); // weather ticks so far
const stormTick=()=>{ const T=stormTurn(), h=stormHalf(); return Math.floor(T/h)>Math.floor((T-1)/h); }; // this turn change ages, drifts and forms weather (every turn in 1v1)
const liveStorms=()=>storms.filter(c=>!c.dying);
function newStorm(kind,x,w){
  const c={id:++stormN,kind,x,w,left:WX_LIFE[0]+Math.floor(Math.random()*(WX_LIFE[1]-WX_LIFE[0]+1)),dx:x,a:0,dying:false,sp:Math.random()<0.5?-1:1,ph:Math.random()*100,bigT:0.3,sn:0,strike:null};
  storms.push(c); return c;
}
// somewhere on the map clear of every living vehicle, or null if nowhere is (a tiny or crowded map)
function stormSpot(w){
  for(let i=0;i<30;i++){ const x=w/2+20+Math.random()*(WORLD_W-w-40);
    if(players.every(q=>q.hp<=0||Math.abs(q.x-x)>=WX_CLEAR+w/2)) return x; }
  return null;
}
// at each turn change (nextTurn, after the new wind): age and drift what's up, maybe form new ones, then act on the vehicle
// about to move. Returns the banner's news ('' for none)
function stormsTurn(p){
  const news=[];
  if(stormTick()){
    for(const c of storms){ if(c.dying) continue;
      if(--c.left<=0){ c.dying=true; continue; }
      c.x+=wind*WX_DRIFT; if(c.x<-c.w/2||c.x>WORLD_W+c.w/2) c.dying=true; } // blown off the map
    if(stormRound()>WX_T0) for(const kind of ['bolt','cyclone']){
      if(storms.some(c=>c.kind===kind&&!c.dying)||Math.random()>=WX_P) continue;
      const w=kind==='bolt'?BOLT_W:Math.round(CYC_W[0]+Math.random()*(CYC_W[1]-CYC_W[0])), x=stormSpot(w);
      if(x!==null){ newStorm(kind,x,w); news.push(kind==='cyclone'?'A cyclone forms':'Lightning storm rolls in'); } }
  }
  stormVehicle(p); updateStormHud();
  return news.join(' · ');
}
// Sudden Death's lightning, at a turn change (match.js): a bolt comes down on every vehicle still in it
function sdStrike(){
  for(const q of players) if(q.hp>0&&!q.sunk&&!kothIn(q)) boltDown(q,SD_ZAP); // (in King of the Hill, only those outside the zone: koth.js)
  settle(); // (into the divots: combat.js)
  stormFlash=1; rainLit=1; shake=Math.max(shake,reduceMotion?0:5);
}
// what a bolt coming straight down over q's middle meets first: {q} q itself or a vehicle over it, or {y} the top of ground over it
// (a cave's roof, an overhang, a floating island above), at height y
function boltFirst(q){
  const x=q.x, qt=q.y-VEH_BOX[q.type].top; let f={q,y:qt};
  const g=surfAt(x); if(g<f.y) f={q:null,y:g};
  for(const v of players){ if(v===q||v.hp<=0||v.sunk) continue; const b=VEH_BOX[v.type], t=v.y-b.top;
    if(Math.abs(v.x-x)<=b.rx*0.8&&v.y<=qt+4&&t<f.y) f={q:v,y:t}; }
  return f;
}
// a bolt meant for q, from above the view (from x sx, a column's middle) to the first thing in its way: a vehicle takes dmg (a
// blocked bolt's goes to the vehicle over q, on top of its own) and the ground right under it flashes; ground in the way only
// flashes. Neither is dug. kick: the x a struck vehicle is jolted away from. Returns the vehicle struck, or null
function boltDown(q,dmg,sx=q.x,kick){
  const f=boltFirst(q), x=f.q?f.q.x:q.x;
  effects.push({kind:'zap',pts:boltPath(sx+(Math.random()*2-1)*20,Math.min(f.y-500,viewTop()),x,f.y,9,Math.random),life:0.32,max:0.32});
  let gy=f.y;
  if(f.q){ damage(f.q,dmg,'#bcd0ff',kick); gy=f.q.air?Infinity:surfAt(x,f.q.y-2); if(gy-f.q.y>BOLT_MARK*2) gy=Infinity; } // (a hoverer high over the ground, or one in the air, leaves none)
  if(gy<Infinity) boltMark(x,gy);
  return f.q;
}
// where a bolt meets the ground: a blue flash and ring, and sparks
function boltMark(x,y){
  blastFlash(x,y,22,'200,215,255',0.3); blastRing(x,y,16,'215,228,255');
  for(let k=0;k<6;k++){ const a=-Math.PI/2+(Math.random()*2-1)*1.1, s=2+Math.random()*3;
    particles.push({x,y:y-2,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.3+Math.random()*0.3,s:1.5+Math.random()*2,kind:'spark',c:'#cfe0ff'}); }
}
// test hook for screenshot scripts: a column of that kind at x (default: amid the living vehicles)
function stormForce(kind,x,w){
  storms=storms.filter(c=>c.kind!==kind);
  const live=players.filter(q=>q.hp>0), c=newStorm(kind,x??live.reduce((s,q)=>s+q.x,0)/Math.max(1,live.length),kind==='bolt'?BOLT_W:w||80); c.a=1; updateStormHud(); return c;
}
function tickStorms(dt){
  const e=1-Math.exp(-dt*3);
  for(const c of storms){ c.dx+=(c.x-c.dx)*e; c.a=clamp(c.a+(c.dying?-dt:dt)*1.5,0,1); }
  rainA=clamp(rainA+(doubleOn?dt:-dt)*0.5,0,1); rainLit*=Math.exp(-dt*5); // (the rain sweeps in over two seconds)
  if(storms.some(c=>c.dying&&c.a<=0)){ storms=storms.filter(c=>!(c.dying&&c.a<=0)); updateStormHud(); }
  stormFlash*=Math.exp(-dt*10);
  for(const c of storms){ if(c.kind!=='bolt') continue;
    if(c.strike&&(c.strike.t+=dt)>STRIKE_T) c.strike=null;
    if(c.dying||c.a<0.5) continue;
    if((c.bigT-=dt)<=0){ c.sn++; c.bigT=STRIKE_GAP[0]+sHash(c.id,c.sn)*(STRIKE_GAP[1]-STRIKE_GAP[0]); boltStrike(c); } }
}
// a big strike on lightning column c: its bolts (each from far above the view to the ground, with forks branching off where they
// can be seen), and if it's in view the flash, rumble, sparks and rings. Its shapes come from the column and the strike's number,
// not Math.random, so the match's own random numbers are untouched
function boltStrike(c){
  let i=0; const r=()=>sHash(c.sn*37+(++i),c.id), n=2+Math.floor(r()*3), vt=viewTop(), [v0,v1]=viewSpan(), seen=c.dx>v0-80&&c.dx<v1+80, bolts=[];
  for(let b=0;b<n;b++){
    const ex=clamp(c.dx+(r()*2-1)*c.w*0.8,0,WORLD_W-1), gy=gSky(ex), ey=Math.min(gy,worldH), sx=c.dx, j=c.w;
    const pts=boltPath(sx+(r()*2-1)*j*0.5,Math.min(vt-400,ey-600),ex,ey,j*0.5,r), forks=[];
    const low=pts.findIndex(p=>p[1]>vt+80), nf=2+Math.floor(r()*3); // forks only off the part of it in view
    if(low>=0&&low<pts.length-3) for(let f=0;f<nf;f++){ const [fx,fy]=pts[low+Math.floor(r()*(pts.length-3-low))], len=50+r()*110;
      forks.push(boltPath(fx,fy,fx+(r()<0.5?-1:1)*len*(0.5+r()*0.6),Math.min(fy+len,ey),7,r)); }
    bolts.push({pts,forks,x:ex,y:ey,d:b*0.035}); // (d: each lands a moment after the last)
    if(!seen) continue;
    if(!(gAt(ex)<Infinity)&&hazardOn()) hazardSplash(ex,1); // it strikes the hazard
    else if(gy<Infinity){ blastFlash(ex,gy,46,'200,215,255',0.3); blastRing(ex,gy,34,'215,228,255');
      for(let k=0;k<8;k++){ const a=-Math.PI/2+(r()*2-1)*1.1, s=2+r()*4;
        particles.push({x:ex,y:gy-2,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.3+r()*0.4,s:1.5+r()*2.5,kind:'spark',c:'#cfe0ff'}); } }
  }
  c.strike={t:0,bolts};
  if(seen){ stormFlash=1; shake=Math.max(shake,reduceMotion?0:5); }
}
// how lit a big strike is s seconds in: a bright stroke, two weaker re-strikes, and the channel glowing faintly between them as it
// fades (steady with reduced motion)
function strikeOn(s){
  if(s>=STRIKE_T) return 0;
  const fade=1-s/STRIKE_T; if(reduceMotion) return 0.7*fade;
  let on=0.25*fade; for(const [p,k] of [[0,1],[0.09,0.8],[0.22,0.6]]) if(s>=p) on=Math.max(on,k*Math.exp(-(s-p)*14));
  return on;
}

// is (x, y) in the open air a cyclone reaches: above the first ground at x from the top?
const cycloneOver=(x,y)=>y<surfAt(x);

/* ---------- shells ---------- */
// called by advance (combat.js) once a shell in flight has moved; the AI's simulations run it too, so it must stay free of effects
// and randomness. Crossing lightning charges the shell; entering a cyclone (once per cyclone) catches it: returns true
function stormFlight(pr){
  if(pr.arm.tongue) return false; // a lash, not a shell
  const a=Math.min(pr.px,pr.x), b=Math.max(pr.px,pr.x);
  for(const c of storms){ if(c.dying) continue; const hw=c.w/2; if(b<c.x-hw||a>c.x+hw) continue;
    if(c.kind==='bolt'){ if(!pr.charged){ pr.charged=true; pr.chargedNow=true; } }
    else if(pr.spunId!==c.id){
      const dir=Math.sign(pr.vx)||pr.owner.facing, edge=c.x-dir*hw, f=pr.x===pr.px?0:clamp((edge-pr.px)/(pr.x-pr.px),0,1); // (caught where it crossed the edge, not wherever this frame's step ended)
      const cy=pr.py+(pr.y-pr.py)*f; if(!cycloneOver(pr.px+(pr.x-pr.px)*f,cy)) continue; // (under ground there: the cyclone doesn't reach)
      pr.spunId=c.id; pr.spin={c,t:0,th:pr.x<c.x?Math.PI:0,y:cy,dir,h:Math.abs(pr.vx),up:-pr.vy};
      return true; } }
  return false;
}
// a caught shell circles the column, rising, then leaves by the far side on its way: its forward speed plus FLING_V, climbing at
// FLING_A or its own steeper climb. Spinning counts half as flight for the long-flight bonus, as a parachute does. Ground reaching
// into the column (a cliff at its edge) is in the way: a shell that meets it, circling or on its way out, goes off there
function spinStep(pr){
  const s=pr.spin, c=s.c, hw=c.w/2;
  s.t++; pr.air+=0.5; pr.px=pr.x; pr.py=pr.y;
  const th=s.th+s.t*0.38*c.sp; let x=c.x+Math.cos(th)*hw*0.6, y=s.y-s.t*1.4+Math.sin(th)*hw*0.18;
  const out=s.t>=SPIN_F; if(out) x=c.x+s.dir*(hw+pr.r+2);
  const L=Math.hypot(x-pr.px,y-pr.py), n=Math.max(1,Math.ceil(L/3));
  for(let i=1;i<=n;i++){ const sx=pr.px+(x-pr.px)*i/n, sy=pr.py+(y-pr.py)*i/n;
    if(sx>=0&&sx<WORLD_W&&solidAt(sx,sy)){ pr.x=sx; pr.y=sy; pr.spin=null; return 'hit'; } }
  pr.x=x; pr.y=y; pr.vx=pr.x-pr.px; pr.vy=pr.y-pr.py; // (a rocket points along its swirl)
  if(out){ const h=s.h+FLING_V; pr.px=pr.x; pr.vx=s.dir*h; pr.vy=-Math.max(h*Math.tan(FLING_A*Math.PI/180),s.up); pr.spin=null; }
  return 'fly';
}
// a thunderhead drifting into a cyclone is pushed on through it
function stormCloud(pr,w){
  for(const c of storms) if(!c.dying&&c.kind==='cyclone'&&Math.abs(pr.x-c.x)<c.w/2){ const d=Math.sign(pr.vx)||Math.sign(w)||c.sp; pr.vx=d*Math.max(Math.abs(pr.vx),2.5); }
}
// a charged shell has come down: its bolt, BOLT_WAIT frames later where it landed (stepProjectiles strikes it)
function chargeBolt(pr){
  const B=pr.piece?BOLT_PIECE:BOLT_FULL;
  return {x:pr.x,y:pr.y,px:pr.x,py:pr.y,owner:pr.owner,arm:pr.arm.leap?{leap:true}:{},look:'skybolt',skyBolt:true,dmg:B.dmg,splash:B.splash,crater:B.crater,windF:0,splits:0,r:1,
    age:OWN_AGE,air:0,trail:[],bounces:0,chute:false,burn:0,pierce:0,wait:BOLT_WAIT,gun:false,vx:0,vy:0}; // (a leaping frog's own bolt spares it, as its stomp does)
}
// a jagged channel from (x0,y0) down to (x1,y1), zig-zagging up to j either side; r: a random source
function boltPath(x0,y0,x1,y1,j,r){
  const pts=[[x0,y0]];
  for(let y=y0;;){ y=Math.min(y1,y+10+r()*14); const u=(y-y0)/Math.max(1,y1-y0); pts.push([x0+(x1-x0)*u+(y<y1?(r()*2-1)*j:0),y]); if(y>=y1) break; }
  return pts;
}
const viewTop=()=>cam.y-viewH/(2*cam.z)-60;
// the bolt: from above the view down to the ground where the shell went off (the crater floor it left), then a blast there that
// digs nothing (impact)
function skyStrike(pr){
  const s=surfAt(pr.x,pr.y-2), gy=s-pr.y<60?s:pr.y; // (a shell that went off on a vehicle over open air: there)
  effects.push({kind:'zap',pts:boltPath(pr.x+(Math.random()*2-1)*20,Math.min(gy-500,viewTop()),pr.x,gy,9,Math.random),life:0.28,max:0.28});
  if(!(gAt(pr.x)<Infinity)&&hazardOn()&&gy>=hazardY()-4) hazardSplash(pr.x,1.5);
  impact({...pr,y:gy});
}

/* ---------- vehicles ---------- */
// the vehicle whose turn it is: at the start of its turn, and while it drives. Standing in lightning brings a bolt down on it once
// a turn, BOLT_ZAP HP (boltDown: ground or a vehicle over it takes the bolt instead); a cyclone shoves it out by the nearer side
// (Deep Roots holds the Oak)
function stormVehicle(q){
  if(q.hp<=0||q.sunk||q.air||q.towed) return;
  for(const c of storms){ if(c.dying) continue;
    const reach=c.w/2+VEH_BOX[q.type].rx*0.5, d=Math.abs(q.x-c.x); if(d>=reach) continue;
    if(c.kind==='bolt'){ const n=stormTurn(); if(q.zapTurn===n) continue; q.zapTurn=n;
      boltDown(q,BOLT_ZAP*(doubleOn?2:1),c.x,c.x); settle(); shake=Math.max(shake,reduceMotion?0:4); }
    else if(!q.shove&&!q.fall&&!VEH[q.type].rooted&&cycloneOver(q.x,q.y+4)){ q.shove={left:reach+6-d,dir:Math.sign(q.x-c.x)||-q.facing}; puff(q.x,q.y+4,SCENE.biome.chunks[0],6); } } // (not one under ground the cyclone stops at)
}

/* ---------- hud ---------- */
function updateStormHud(){
  const el=$('#storms'); if(!el) return;
  el.innerHTML=(doubleOn?`<span class="rain">🌧 ⚡ ${SD_ZAP} to everyone every turn</span>`:'')
    +liveStorms().map(c=>`<span class="${c.kind}">${c.kind==='bolt'?'⚡':'🌀'} ${c.left} turn${c.left===1?'':'s'} left</span>`).join('');
}

/* ---------- drawing ---------- */
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join();
const sHash=(i,k)=>{ const s=Math.sin(i*127.1+k*311.7)*43758.5453; return s-Math.floor(s); };
// a column's haze, top to bot: colour rgb ('r,g,b') at alpha a down its middle, easing out to nothing hw either side along a raised
// cosine, so it has no edge to see (a straight ramp's corners read as one)
function softBand(x,hw,top,bot,rgb,a){
  const g=ctx.createLinearGradient(x-hw,0,x+hw,0);
  for(let i=0;i<=12;i++){ const u=i/12; g.addColorStop(u,`rgba(${rgb},${(a*0.5*(1-Math.cos(u*Math.PI*2))).toFixed(4)})`); }
  ctx.fillStyle=g; ctx.fillRect(x-hw,top,hw*2,bot-top);
}
// both kinds, from above the view to below it, in front of the ground and behind the vehicles; Sudden Death's rain over them all
function drawStorms(t,glows,ink){
  const hh=viewH/(2*cam.z*(1+cam.bump))+40, top=cam.y-hh, bot=cam.y+hh, [v0,v1]=viewSpan();
  if(rainA>0.01){ ctx.save(); ctx.globalAlpha=rainA; drawRain(t,glows,top,bot); ctx.restore(); }
  for(const c of storms){ if(c.a<=0.01||c.dx+c.w<v0-60||c.dx-c.w>v1+60) continue;
    ctx.save(); ctx.globalAlpha=c.a;
    if(c.kind==='bolt') drawBoltColumn(c,t,glows,ink,top,bot); else drawCyclone(c,t,top,bot);
    ctx.restore(); }
}
// lightning: no cloud, the storm is above the view. A dark storm glow hangs from the view's top edge over the column, lighting up
// as bolts come down; under it a blue haze and rain down the column, a bolt flickering down it every so often and the big strikes
const STORM_R=152; // the storm glow's radius (or the rain's band's depth), in css px
const rainStreak=(t,H,top,sl)=>(k,px)=>{ const y=top+(t*(reduceMotion?200:560+sHash(k,5)*160)+sHash(k,6)*H)%H; if(y<gSky(px)){ ctx.moveTo(px-sl*16,y-16); ctx.lineTo(px,y); } };
function drawBoltColumn(c,t,glows,ink,top,bot){
  const x=c.dx;
  softBand(x,60,top,bot,'165,192,255',0.26);
  const line=(P,w,s)=>{ ctx.strokeStyle=s; ctx.lineWidth=w; ctx.beginPath(); P.forEach(([px,py],k)=>k?ctx.lineTo(px,py):ctx.moveTo(px,py)); ctx.stroke(); };
  // rain: streaks falling down the column, slanting with the wind, gone where they reach the ground
  const drop=rainStreak(t,bot-top,top,wind*0.05); ctx.strokeStyle='rgba(210,222,255,.6)'; ctx.lineWidth=1.6; ctx.lineCap='round'; ctx.beginPath();
  for(let i=0;i<48;i++) drop(i,x+(sHash(i,7)*2-1)*70);
  ctx.stroke();
  // the big strike, its forks drawn first, each bolt lit a moment after the last
  const S=c.strike, big=S?strikeOn(S.t):0;
  if(S){ ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round'; const a0=ctx.globalAlpha;
    for(const B of S.bolts){ const on=Math.min(1,S.t<B.d?0:strikeOn(S.t-B.d)); if(on<0.02) continue; ctx.globalAlpha=a0*on;
      for(const F of B.forks){ line(F,7,'rgba(140,170,255,.35)'); line(F,1.8+OW,ink); line(F,1.8,'#dfe8ff'); }
      line(B.pts,16,'rgba(140,170,255,.35)'); line(B.pts,4.2+OW,ink); line(B.pts,4.2,'#e8efff'); line(B.pts,1.6,'#ffffff');
      glows.push({x:B.x,y:B.y-20,r:90,c:'190,205,255',a:0.9*on*c.a}); }
    ctx.restore(); }
  // between big strikes, a dimmer bolt: a new channel each slot, lit for part of it (steady and dim with reduced motion)
  const rate=reduceMotion?1.5:7, slot=Math.floor(t*rate+c.ph), f=t*rate+c.ph-slot;
  const on=big>0.1?0:reduceMotion?0.3:f<0.5?0.55*(0.6+0.4*Math.sin(f*60))*(1-f*1.4):0;
  if(on>0.02){ let i=0; const r=()=>sHash(slot,++i), gy=Math.min(gSky(x),bot);
    const P=boltPath(x+(r()*2-1)*c.w*0.3,top,x+(r()*2-1)*c.w*0.4,gy,c.w*0.35,r);
    ctx.save(); ctx.globalAlpha*=on; ctx.lineJoin='round'; ctx.lineCap='round';
    line(P,7,'rgba(140,170,255,.4)'); line(P,2.4+OW,ink); line(P,2.4,'#dfe8ff'); line(P,1,'#ffffff'); ctx.restore();
    const [ex,ey]=P[P.length-1]; glows.push({x:ex,y:ey-20,r:50,c:'190,205,255',a:0.7*on*c.a}); }
  // the storm glow at the view's top edge (centred 60 css px down it, under the top bar, and about STORM_R deep), dark, lit by whatever is striking
  const px=1/(scale*cam.z), R=STORM_R*px, ty=top+40+60*px, lit=Math.max(big,on*0.5);
  ctx.save(); ctx.translate(x,ty); ctx.scale(Math.max(1.4,80/R),1); // (never under 80 wide either way)
  const sg=ctx.createRadialGradient(0,0,0,0,0,R); sg.addColorStop(0,'rgba(14,18,36,.88)'); sg.addColorStop(0.5,'rgba(26,32,60,.5)'); sg.addColorStop(1,'rgba(26,32,60,0)');
  ctx.fillStyle=sg; ctx.fillRect(-R,-R,R*2,R*2);
  if(lit>0.02){ const lg=ctx.createRadialGradient(0,0,0,0,0,R*0.9); lg.addColorStop(0,`rgba(215,226,255,${0.75*Math.min(1,lit)})`); lg.addColorStop(1,'rgba(215,226,255,0)');
    ctx.fillStyle=lg; ctx.fillRect(-R,-R,R*2,R*2); }
  ctx.restore();
  if(lit>0.02) glows.push({x,y:ty,r:R*0.9,c:'170,190,255',a:0.6*Math.min(1,lit)*c.a});
}
// Sudden Death's rain, over the whole view: an even blue haze, rain fixed to the ground in RAIN_TILE-wide tiles (so it doesn't
// slide as the view pans), and the storm's dark band along the view's top, lit up as its lightning strikes (rainLit)
const RAIN_TILE=140;
// the storm band (rgba stops down from the view's top) and the haze under it
const STORM_BAND=[[14,18,36,0.88],[20,25,48,0.7],[26,32,60,0]], STORM_HAZE=[165,192,255,0.12];
function overHaze([r,g,b,a]){ const [hr,hg,hb,ha]=STORM_HAZE, k=ha*(1-a), o=a+k; // source-over: the band on the haze
  return `rgba(${Math.round((r*a+hr*k)/o)},${Math.round((g*a+hg*k)/o)},${Math.round((b*a+hb*k)/o)},${o.toFixed(3)})`; }
function bandAt(band,u){ for(let i=1;i<band.length;i++){ const [u0,c0]=band[i-1], [u1,c1]=band[i]; if(u<=u1){ const f=(u-u0)/Math.max(1e-6,u1-u0); return c0.map((v,j)=>v+(c1[j]-v)*f); } } return band[band.length-1][1]; }
function drawRain(t,glows,top,bot){
  const [v0,v1]=viewSpan(), x=(v0+v1)/2, H=bot-top;
  const drop=rainStreak(t,H,top,wind*0.05); ctx.strokeStyle='rgba(210,222,255,.6)'; ctx.lineWidth=1.6; ctx.lineCap='round'; ctx.beginPath();
  const n=Math.round(24*Math.sqrt(Math.min(1,cam.z*(1+cam.bump)))); // zoomed out, fewer to a tile (the same ones): 12 at the widest, not 4x as many on screen
  for(let b=Math.floor((v0-20)/RAIN_TILE);b<=Math.floor((v1+20)/RAIN_TILE);b++) for(let i=0;i<n;i++){ const k=1000+b*24+i; drop(k,(b+sHash(k,7))*RAIN_TILE); }
  ctx.stroke();
  // the dark band over the blue haze, as one fill down the whole view: each stop is the band's colour laid over the haze's
  const px=1/(scale*cam.z), R=STORM_R*px, ty=top+40+60*px, lit=reduceMotion?rainLit*0.4:rainLit;
  const band=[[0,STORM_BAND[0]],[(ty-top)/H,STORM_BAND[1]],[(ty+R-top)/H,STORM_BAND[2]]], g=ctx.createLinearGradient(0,top,0,bot);
  for(const [u,col] of band) if(u<1) g.addColorStop(u,overHaze(col));
  if(band[2][0]>=1) g.addColorStop(1,overHaze(bandAt(band,1))); else g.addColorStop(1,overHaze(STORM_BAND[2]));
  ctx.fillStyle=g; ctx.fillRect(v0-20,top,v1-v0+40,H);
  if(lit>0.02){ const lg=ctx.createLinearGradient(0,top,0,ty+R*0.9); lg.addColorStop(0,`rgba(215,226,255,${0.5*lit})`); lg.addColorStop(1,'rgba(215,226,255,0)');
    ctx.fillStyle=lg; ctx.fillRect(v0-20,top,v1-v0+40,ty+R*0.9-top); glows.push({x,y:ty,r:R*0.9,c:'170,190,255',a:0.6*lit*rainA}); }
}
// a big strike in view whitens the scene for a moment, the sky most (screen space, after the effects; a screen blend lightens
// without washing out the ink)
function drawStormFlash(W,H){
  const a=stormFlash*(reduceMotion?0.25:1); if(a<0.01) return;
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation='screen';
  const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,`rgba(205,218,255,${0.5*a})`); g.addColorStop(1,`rgba(205,218,255,${0.15*a})`);
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H); ctx.restore();
}
// cyclone: a swaying funnel of streaks in the ground's colour, spinning, with bits of debris riding up it. Its streaks reach just
// to the width that catches shells (sway and all), so its edge reads true
function drawCyclone(c,t,top,bot){
  // only down to the ground: everything clipped to the open air over the first ground at each x
  const cx0=c.dx-c.w, cx1=c.dx+c.w; ctx.beginPath(); ctx.moveTo(cx0,top); ctx.lineTo(cx1,top);
  for(let x=cx1;x>=cx0;x-=4) ctx.lineTo(x,Math.min(bot,surfAt(x)));
  ctx.closePath(); ctx.clip();
  const hw=c.w/2, col=hexRGB(SCENE.biome.chunks[0]), dk=hexRGB(SCENE.biome.chunks[1]), sp=(reduceMotion?1:4)*c.sp;
  const sway=y=>Math.sin(y*0.004+t*0.8+c.ph)*hw*0.08;
  softBand(c.dx,hw*1.15,top,bot,col,0.32);
  ctx.lineCap='round';
  for(let y=Math.floor(top/14)*14;y<=bot;y+=14){
    const x=c.dx+sway(y), r=hw*(0.76+0.16*Math.sin(y*0.05+t*2)), a0=t*sp+y*0.03;
    ctx.strokeStyle=`rgba(${dk},.35)`; ctx.lineWidth=2; ctx.beginPath(); ctx.ellipse(x,y,r,r*0.16,0,a0+Math.PI,a0+Math.PI+2); ctx.stroke(); // the far side
    const near=()=>{ ctx.beginPath(); ctx.ellipse(x,y,r,r*0.16,0,a0,a0+2.2); ctx.stroke(); }; // the near side, a light streak on a dark one
    ctx.strokeStyle=`rgba(${dk},.7)`; ctx.lineWidth=4.2; near(); ctx.strokeStyle=`rgba(${col},.9)`; ctx.lineWidth=2; near(); }
  const H=bot-top; ctx.fillStyle=`rgba(${dk},.8)`;
  for(let i=0;i<18;i++){ const y=bot-((t*(30+sHash(i,1)*50)+sHash(i,2)*H)%H), th=t*sp*0.8+i*2.1, x=c.dx+sway(y)+Math.cos(th)*hw*(0.5+0.4*sHash(i,3)), s=1.5+sHash(i,4)*2;
    ctx.save(); ctx.translate(x,y); ctx.rotate(th); ctx.fillRect(-s,-s*0.6,s*2,s*1.2); ctx.restore(); }
}
