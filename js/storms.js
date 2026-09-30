// Weather events: a lightning column that charges shells flying through it (a charged shell brings a bolt down where it lands)
// and a cyclone that catches shells, spins them and flings them on faster. Both reach from the sky to the bottom of the world.
'use strict';

// Each kind forms on its own: at the start of a turn (after the first WX_T0 turns), one not already up forms with WX_P,
// at least WX_CLEAR from every living vehicle (past its own half-width). It stays WX_LIFE turns (each player's turn counts),
// sliding WX_DRIFT world units downwind per unit of wind at every turn change, and fades once spent or off the map.
// With teams, a "turn" here is one per vehicle in a team (stormTick), so events come and go at the same pace per round of play.
const WX_P=0.18, WX_T0=2, WX_LIFE=[2,4], WX_DRIFT=12, WX_CLEAR=150;
// lightning: column width; a charged shell's bolt (full shell, or one piece of a split, a volley or a burst), frames after it
// lands; HP a vehicle standing in the column loses, once a turn
const BOLT_W=30, BOLT_FULL={dmg:24,splash:45,crater:14}, BOLT_PIECE={dmg:10,splash:32,crater:7}, BOLT_WAIT=12, BOLT_ZAP=8;
// cyclone: width range; frames a caught shell spins; its fling speed against its entry speed, narrowest to widest; the fling's
// climb (its entry angle folded upward, held to this range)
const CYC_W=[40,120], SPIN_F=24, FLING_K=[1.25,1.6], FLING_A=[15,60];
let storms=[], stormN=0; // live columns: {id,kind:'bolt'|'cyclone',x,w,left,dx,a,dying,sp,ph}. x is where it acts; dx eases after it on screen

function resetStorms(){ storms=[]; updateStormHud(); }
const stormTurn=()=>players.reduce((s,q)=>s+q.turns,0); // turns played so far, both sides
const stormTick=()=>stormTurn()%Math.max(1,setup.teamSize)===0; // this turn change ages, drifts and forms weather (every turn in 1v1)
const liveStorms=()=>storms.filter(c=>!c.dying);
function newStorm(kind,x,w){
  const c={id:++stormN,kind,x,w,left:WX_LIFE[0]+Math.floor(Math.random()*(WX_LIFE[1]-WX_LIFE[0]+1)),dx:x,a:0,dying:false,sp:Math.random()<0.5?-1:1,ph:Math.random()*100};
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
    if(stormTurn()/Math.max(1,setup.teamSize)>WX_T0) for(const kind of ['bolt','cyclone']){
      if(storms.some(c=>c.kind===kind&&!c.dying)||Math.random()>=WX_P) continue;
      const w=kind==='bolt'?BOLT_W:Math.round(CYC_W[0]+Math.random()*(CYC_W[1]-CYC_W[0])), x=stormSpot(w);
      if(x!==null){ newStorm(kind,x,w); news.push(kind==='bolt'?'Lightning storm rolls in':'A cyclone forms'); } }
  }
  stormVehicle(p); updateStormHud();
  return news.join(' · ');
}
// test hook for screenshot scripts: a column of that kind at x (default: amid the living vehicles)
function stormForce(kind,x,w){
  storms=storms.filter(c=>c.kind!==kind);
  const live=players.filter(q=>q.hp>0), c=newStorm(kind,x??live.reduce((s,q)=>s+q.x,0)/Math.max(1,live.length),kind==='bolt'?BOLT_W:w||80); c.a=1; updateStormHud(); return c;
}
function tickStorms(dt){
  const e=1-Math.exp(-dt*3);
  for(const c of storms){ c.dx+=(c.x-c.dx)*e; c.a=clamp(c.a+(c.dying?-dt:dt)*1.5,0,1); }
  if(storms.some(c=>c.dying&&c.a<=0)){ storms=storms.filter(c=>!(c.dying&&c.a<=0)); updateStormHud(); }
}

/* ---------- shells ---------- */
// called by advance (combat.js) once a shell in flight has moved; the AI's simulations run it too, so it must stay free of effects
// and randomness. Crossing lightning charges the shell; entering a cyclone (once per cyclone) catches it: returns true
function stormFlight(pr){
  if(pr.arm.tongue) return false; // a lash, not a shell
  const a=Math.min(pr.px,pr.x), b=Math.max(pr.px,pr.x);
  for(const c of storms){ if(c.dying) continue; const hw=c.w/2; if(b<c.x-hw||a>c.x+hw) continue;
    if(c.kind==='bolt'){ if(!pr.charged){ pr.charged=true; pr.chargedNow=true; } }
    else if(pr.spunId!==c.id){ pr.spunId=c.id;
      pr.spin={c,t:0,th:pr.x<c.x?Math.PI:0,y:pr.y,dir:Math.sign(pr.vx)||pr.owner.facing,v:Math.hypot(pr.vx,pr.vy),e:Math.atan2(-pr.vy,Math.abs(pr.vx))};
      return true; } }
  return false;
}
// a caught shell circles the column, rising, then leaves by the far side on its way, faster and climbing. Spinning counts half as
// flight for the long-flight bonus, as a parachute does
function spinStep(pr){
  const s=pr.spin, c=s.c, hw=c.w/2;
  s.t++; pr.air+=0.5; pr.px=pr.x; pr.py=pr.y;
  const th=s.th+s.t*0.38*c.sp; pr.x=c.x+Math.cos(th)*hw*0.6; pr.y=s.y-s.t*1.4+Math.sin(th)*hw*0.18;
  pr.vx=pr.x-pr.px; pr.vy=pr.y-pr.py; // (a rocket points along its swirl)
  if(s.t>=SPIN_F){
    const k=FLING_K[0]+(FLING_K[1]-FLING_K[0])*clamp((c.w-CYC_W[0])/(CYC_W[1]-CYC_W[0]),0,1), e=clamp(Math.abs(s.e),FLING_A[0]*Math.PI/180,FLING_A[1]*Math.PI/180);
    pr.x=pr.px=c.x+s.dir*(hw+pr.r+2); pr.vx=s.dir*Math.cos(e)*s.v*k; pr.vy=-Math.sin(e)*s.v*k; pr.spin=null;
  }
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
const viewTop=()=>cam.y-worldH/(2*cam.z)-60;
// the bolt: from above the view down to the ground where the shell went off (the crater floor it left), then a blast there
function skyStrike(pr){
  const s=surfAt(pr.x,pr.y-2), gy=s-pr.y<60?s:pr.y; // (a shell that went off on a vehicle over open air: there)
  effects.push({kind:'zap',pts:boltPath(pr.x+(Math.random()*2-1)*20,Math.min(gy-500,viewTop()),pr.x,gy,9,Math.random),life:0.28,max:0.28});
  if(!(gAt(pr.x)<Infinity)&&hazardOn()&&gy>=hazardY()-4) hazardSplash(pr.x,1.5);
  impact({...pr,y:gy});
}

/* ---------- vehicles ---------- */
// the vehicle whose turn it is: at the start of its turn, and while it drives. Standing in lightning costs BOLT_ZAP HP once a
// turn; a cyclone shoves it out by the nearer side (Deep Roots holds the Oak)
function stormVehicle(q){
  if(q.hp<=0||q.sunk||q.air||q.towed) return;
  for(const c of storms){ if(c.dying) continue;
    const reach=c.w/2+VEH_BOX[q.type].rx*0.5, d=Math.abs(q.x-c.x); if(d>=reach) continue;
    if(c.kind==='bolt'){ const n=stormTurn(); if(q.zapTurn===n) continue; q.zapTurn=n;
      const y=q.y-VEH_BOX[q.type].top;
      effects.push({kind:'zap',pts:boltPath(c.x,Math.min(y-500,viewTop()),q.x,y,8,Math.random),life:0.28,max:0.28});
      damage(q,BOLT_ZAP*(doubleOn?2:1),'#bcd0ff',c.x); shake=Math.max(shake,reduceMotion?0:4); }
    else if(!q.shove&&!q.fall&&!VEH[q.type].rooted){ q.shove={left:reach+6-d,dir:Math.sign(q.x-c.x)||-q.facing}; puff(q.x,q.y+4,SCENE.biome.chunks[0],6); } }
}

/* ---------- hud ---------- */
function updateStormHud(){
  const el=$('#storms'); if(!el) return;
  el.innerHTML=liveStorms().map(c=>`<span class="${c.kind}">${c.kind==='bolt'?'⚡':'🌀'} ${c.left} turn${c.left===1?'':'s'} left</span>`).join('');
}

/* ---------- drawing ---------- */
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join();
const sHash=(i,k)=>{ const s=Math.sin(i*127.1+k*311.7)*43758.5453; return s-Math.floor(s); };
const WX_LOBES=[[-46,4,22],[-20,-8,28],[12,-4,26],[40,4,20],[-2,12,24]];
// both kinds, from above the view to below it, in front of the ground and behind the vehicles
function drawStorms(t,glows,ink){
  if(!storms.length) return;
  const hh=worldH/(2*cam.z*(1+cam.bump))+40, top=cam.y-hh, bot=cam.y+hh, [v0,v1]=viewSpan();
  for(const c of storms){ if(c.a<=0.01||c.dx+c.w<v0-60||c.dx-c.w>v1+60) continue;
    ctx.save(); ctx.globalAlpha=c.a;
    if(c.kind==='bolt') drawBoltColumn(c,t,glows,ink,top,bot); else drawCyclone(c,t,top,bot);
    ctx.restore(); }
}
// lightning: a blue haze down the column under a dark cloud bank, and a bolt flickering down it every so often
function drawBoltColumn(c,t,glows,ink,top,bot){
  const x=c.dx, g=ctx.createLinearGradient(x-50,0,x+50,0);
  g.addColorStop(0,'rgba(140,170,255,0)'); g.addColorStop(0.5,'rgba(160,190,255,.2)'); g.addColorStop(1,'rgba(140,170,255,0)');
  ctx.fillStyle=g; ctx.fillRect(x-50,top,100,bot-top);
  ctx.fillStyle='rgba(215,228,255,.12)'; ctx.fillRect(x-c.w/2,top,c.w,bot-top);
  // the bolt: a new channel each slot, lit for part of it (steady and dim with reduced motion)
  // the cloud bank hangs 130 css px below the view's top edge, clear of the minimap and the weather chips
  const rate=reduceMotion?1.5:7, slot=Math.floor(t*rate+c.ph), f=t*rate+c.ph-slot, cy=top+40+130/(scale*cam.z);
  const on=reduceMotion?0.45:f<0.5?(0.6+0.4*Math.sin(f*60))*(1-f*1.4):0;
  if(on>0.02){ let i=0; const r=()=>sHash(slot,++i), gy=Math.min(gSky(x),bot);
    const P=boltPath(x+(r()*2-1)*c.w*0.3,cy,x+(r()*2-1)*c.w*0.4,gy,c.w*0.35,r), line=(w,s)=>{ ctx.strokeStyle=s; ctx.lineWidth=w; ctx.beginPath(); P.forEach(([px,py],k)=>k?ctx.lineTo(px,py):ctx.moveTo(px,py)); ctx.stroke(); };
    ctx.save(); ctx.globalAlpha*=on; ctx.lineJoin='round'; ctx.lineCap='round';
    line(8,'rgba(140,170,255,.45)'); line(3+OW,ink); line(3,'#dfe8ff'); line(1.2,'#ffffff'); ctx.restore();
    const [ex,ey]=P[P.length-1]; glows.push({x:ex,y:ey-20,r:60,c:'190,205,255',a:0.8*on*c.a}); glows.push({x,y:cy,r:90,c:'170,190,255',a:0.5*on*c.a}); }
  // the cloud bank the bolts come out of
  const lobes=(gw,dy)=>{ ctx.beginPath(); for(const [lx,ly,r] of WX_LOBES){ ctx.moveTo(x+lx+r+gw,cy+ly+dy-24); ctx.arc(x+lx,cy+ly+dy-24,r+gw,0,7); } };
  lobes(OW*1.5,0); ctx.fillStyle=ink; ctx.fill();
  lobes(0,0); ctx.fillStyle=on>0.3?'#6a7598':'#434b69'; ctx.fill();
  lobes(-6,-6); ctx.fillStyle=on>0.3?'#8a94b8':'#565f80'; ctx.fill();
}
// cyclone: a swaying funnel of streaks in the ground's colour, spinning, with bits of debris riding up it
function drawCyclone(c,t,top,bot){
  const hw=c.w/2, col=hexRGB(SCENE.biome.chunks[0]), dk=hexRGB(SCENE.biome.chunks[1]), sp=(reduceMotion?1:4)*c.sp;
  const sway=y=>Math.sin(y*0.004+t*0.8+c.ph)*c.w*0.08;
  const g=ctx.createLinearGradient(c.dx-hw*1.2,0,c.dx+hw*1.2,0);
  g.addColorStop(0,`rgba(${col},0)`); g.addColorStop(0.5,`rgba(${col},.32)`); g.addColorStop(1,`rgba(${col},0)`);
  ctx.fillStyle=g; ctx.fillRect(c.dx-hw*1.2,top,c.w*1.2*2,bot-top);
  ctx.lineCap='round';
  for(let y=Math.floor(top/14)*14;y<=bot;y+=14){
    const x=c.dx+sway(y), r=hw*(0.8+0.2*Math.sin(y*0.05+t*2)), a0=t*sp+y*0.03;
    ctx.strokeStyle=`rgba(${dk},.35)`; ctx.lineWidth=2; ctx.beginPath(); ctx.ellipse(x,y,r,r*0.16,0,a0+Math.PI,a0+Math.PI+2); ctx.stroke(); // the far side
    const near=()=>{ ctx.beginPath(); ctx.ellipse(x,y,r,r*0.16,0,a0,a0+2.2); ctx.stroke(); }; // the near side, a light streak on a dark one
    ctx.strokeStyle=`rgba(${dk},.7)`; ctx.lineWidth=4.2; near(); ctx.strokeStyle=`rgba(${col},.9)`; ctx.lineWidth=2; near(); }
  const H=bot-top; ctx.fillStyle=`rgba(${dk},.8)`;
  for(let i=0;i<18;i++){ const y=bot-((t*(30+sHash(i,1)*50)+sHash(i,2)*H)%H), th=t*sp*0.8+i*2.1, x=c.dx+sway(y)+Math.cos(th)*hw*(0.5+0.4*sHash(i,3)), s=1.5+sHash(i,4)*2;
    ctx.save(); ctx.translate(x,y); ctx.rotate(th); ctx.fillRect(-s,-s*0.6,s*2,s*1.2); ctx.restore(); }
}
