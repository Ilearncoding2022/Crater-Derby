// King of the Hill: its map (one peak in the middle, a ledge on each shoulder for a team's base), the zone round the summit and the
// points scored in it at every turn change, respawning at the base, Sudden Death shrinking the zone, the final whistle and the winner
// on points, and the zone drawn on the battlefield and the minimap. Deathmatch (setup.mode 'dm') touches none of it
'use strict';

// (never during a shot film on the setup screen, which plays on a world of its own: demo.js)
const kothOn=()=>setup.mode==='koth'&&!demoOn;
// the vehicles King of the Hill leaves out (the user's call: the Bulldozer), and whether vehicle v may be picked in the mode chosen:
// its card greyed out and not draggable, never a random pick, and dropped from the teams when the mode is chosen (menu.js, roster)
const KOTH_OUT=['dozer'];
const vehOK=v=>!(setup.mode==='koth'&&KOTH_OUT.includes(v));
// The clock: the final whistle comes at the first turn change after KOTH_T seconds (Sudden Death still comes at SD_T). Points at every
// turn change, for each vehicle in the zone: KOTH_PTS[1] while only its team has any there, KOTH_PTS[0] while both do; KOTH_FINAL more
// for each one in it at the final whistle. A vehicle destroyed sits out KOTH_WAIT of its own turns, then comes back at its base with
// full health
const KOTH_T=480, KOTH_PTS=[1,2], KOTH_FINAL=5, KOTH_WAIT=2;
// The zone: everything within KOTH_ZW either side of the summit, from the ground up to KOTH_CEIL over the summit as made. At the first
// turn change after each minute it closes in by KOTH_CLOSE of that width (over KOTH_SHRINK seconds, before the points are counted), down
// to KOTH_CLOSES of them (at 8:00). Its colour is the team with more vehicles in it, else KOTH_GOLD
const KOTH_ZW=390, KOTH_CLOSE=0.1, KOTH_CLOSES=8, KOTH_SHRINK=1, KOTH_CEIL=170, KOTH_GOLD='#ffd23f';
// The map, always the medium size. Heights against the lowland at the foot of the hill: a summit KOTH_TOP either side of the middle,
// the upper slopes falling KOTH_RISE to a ledge on each shoulder (KOTH_LEDGE from the middle, KOTH_SHELF of the world's height up),
// then the lower slopes down to the lowland over KOTH_FOOT. Where that brings the summit within TOP_ROOM of the world's top (a short
// screen), the world grows taller, as a tall layout's does (makeLayout in terrain.js), and the camera follows up and down. Each team's
// base is its side's foot of the hill: a lone vehicle stands KOTH_BASE from the middle, partway up the slope above its ledge; two to
// four spread evenly from there out to KOTH_EDGE from the world's edge, over the upper slope, the ledge, the lower slope and the
// lowland. Small rolls over it all (the flattest hills, mirrored so both sides are alike, and gentler on the summit and the ledges), and no slope steeper than KOTH_SLOPE, so
// every vehicle can drive up it (in King of the Hill any vehicle climbs any slope: driveStep in match.js). No ground the map was made
// with can be dug at all (kothFloorAt): a blast leaves no crater, a shot no tunnel. So all of it is drawn as bedrock, dark rock from its
// surface down, its top edge rock too (paintKothCore, kothCap); only ground heaped up on it since (a Berm Shot's mound, a Glacier Drop's
// ice) keeps its own look, and can be blasted away
const KOTH_SIZE='medium', KOTH_TOP=60, KOTH_RISE=588, KOTH_LEDGE=[900,1260], KOTH_SHELF=0.12, KOTH_FOOT=230, KOTH_BASE=720, KOTH_EDGE=100, KOTH_SLOPE=1.25;
// a shot going through the ground (a Drill Charge, or anything else that tunnels) digs no tunnel to show where it is, so its path
// glows behind it, KOTH_ROCK_TRAIL steps of it, and the shot itself is drawn over the ground (drawRockShots)
const KOTH_ROCK_TRAIL=8;
// the match's: the summit's x and its height as made, the zone's ceiling, its half width now and where it's going, the bedrock's top and
// the ground's surface as made in each column (null on other maps), each team's points, and the turn change's steps (scored, the final
// whistle blown)
const koth={cx:0, top:0, ceil:0, zw:KOTH_ZW, zwTo:KOTH_ZW, core:null, floor:null, pts:[0,0], scored:false, final:false, tie:false};

/* ---------- map ---------- */
// the layout for a view H tall and W wide, from rnd (the setup screen's preview passes a seeded one), as makeLayout gives one: a
// single grounded piece wall to wall, no caves, no hazard, and the world's height (H or more); plus the summit's x and height, the
// bedrock's top and the surface as made (floor)
function kothLayout(H,W,rnd){
  const cx=Math.floor(W/2), low=Math.min(H*0.7,H-130), shelf=H*KOTH_SHELF, rise=KOTH_RISE;
  const [L0,L1]=KOTH_LEDGE, fall=u=>0.5+0.5*Math.cos(Math.PI*clamp(u,0,1)), hump=u=>u>0&&u<1?Math.sin(Math.PI*u):0;
  const hk=d=>d<=KOTH_TOP?shelf+rise:d<=L0?shelf+rise*fall((d-KOTH_TOP)/(L0-KOTH_TOP)):d<=L1?shelf:shelf*fall((d-L1)/KOTH_FOOT);
  // the rolls: full on the slopes and the lowland, a quarter as much on the summit and the ledges
  const roll=hillProfile(4,H,cx+2,rnd), base=hillBase(H);
  const rk=d=>0.25+0.75*Math.max(hump((d-KOTH_TOP)/(L0-KOTH_TOP)),hump((d-L1)/KOTH_FOOT),clamp((d-L1-KOTH_FOOT)/150,0,1));
  const g=new Float32Array(W);
  for(let x=0;x<W;x++){ const d=Math.abs(x-cx); g[x]=low-hk(d)+(roll[d]-base)*rk(d); }
  for(let x=1;x<W;x++) g[x]=Math.max(g[x],g[x-1]-KOTH_SLOPE); // never rising faster than KOTH_SLOPE either way (the tops cut back)
  for(let x=W-2;x>=0;x--) g[x]=Math.max(g[x],g[x+1]-KOTH_SLOPE);
  let top=Infinity; for(const y of g) top=Math.min(top,y);
  const grow=Math.max(0,Math.ceil(H*TOP_ROOM-top)); // (the summit too near the top: the world grows, everything moving down with it)
  if(grow) for(let x=0;x<W;x++) g[x]+=grow;
  const piece={xa:0,xb:W-1,top:g,bot:new Float32Array(W).fill(Infinity),wallL:true,wallR:true};
  return {pieces:[piece],hazard:false,nLow:1,caves:[],H:H+grow,cx,top:g[cx],core:Float32Array.from(g),floor:Float32Array.from(g)}; // (the bedrock: all of it, from the surface down)
}
// where the vehicles start (and come back: kothRespawn), team 0's then team 1's, each in slot order, outward from the hill: partway up
// its own side's slope, or two to four spread evenly from there out to near the world's edge
function kothSpawns(n){ const per=Math.max(1,Math.round(n/2)), far=Math.min(koth.cx,WORLD_W-koth.cx)-KOTH_EDGE, xs=[];
  for(let i=0;i<n;i++){ const t=Math.floor(i/per), s=i%per; xs.push(koth.cx+(t?1:-1)*(per>1?KOTH_BASE+(far-KOTH_BASE)*s/(per-1):KOTH_BASE)); }
  return xs; }
// the map just made (genTerrain): its summit, the zone's ceiling, the bedrock and the surface as made, or none for another mode's map
function kothMap(L){ koth.core=L?L.core:null; koth.floor=L?L.floor:null; if(!L) return; koth.cx=L.cx; koth.top=L.top; koth.ceil=L.top-KOTH_CEIL; }
// the top of the bedrock in column x (Infinity: none), as painted
function kothCoreAt(x){ return koth.core&&!demoOn?koth.core[x]:Infinity; }
// the world stretched k times as tall (remapHeight in viewport.js): the summit, the zone's ceiling, the bedrock and the surface as made
function kothRemap(k){ koth.top*=k; koth.ceil*=k; for(const a of [koth.core,koth.floor]) if(a) for(let x=0;x<a.length;x++) a[x]*=k; }
// the deepest anything may dig in column x (Infinity: no limit): the surface as made, so nothing digs into the map's own ground
// (cutGround in terrain.js; Deep Dig: dozer.js)
function kothFloorAt(x){ return koth.floor&&!demoOn?koth.floor[x]:Infinity; }
// the bedrock's rock, from the biome's soil
const kothRock=P=>mixHex(P.deep,'#2c3044',0.55);
// the bedrock on a soil tile (paintSoilTile in terrain.js), from its top (the surface as made) down: dark rock with a paler, cracked
// top edge, in the time of day's light (fgColor; P: the biome's soil as it is). Its blocks and cracks come from x itself, so every tile agrees at the seams
function paintKothCore(c,lo,hi,P){
  const C=koth.core; if(!C||demoOn) return;
  const a=Math.max(0,Math.floor(lo)-4), b=Math.min(WORLD_W-1,Math.ceil(hi)+4); let any=false;
  const body=new Path2D(); body.moveTo(a,worldH+10);
  for(let x=a;x<=b;x+=4){ const y=C[x]; if(y<Infinity){ body.lineTo(x,y); any=true; } else body.lineTo(x,worldH+10); }
  body.lineTo(b,worldH+10); body.closePath(); if(!any) return;
  const rock=kothRock(P);
  c.fillStyle=fgColor(rock); c.fill(body);
  c.save(); c.clip(body);
  const hash=k=>{ const v=Math.sin(k*12.9898)*43758.5453; return v-Math.floor(v); };
  c.strokeStyle=fgColor(mixHex(rock,'#c8ccdc',0.32)); c.lineWidth=3; c.beginPath(); // its top edge
  for(let x=a;x<=b;x+=4){ const y=C[x]; if(y<Infinity) c.lineTo(x,y+1.5); else c.moveTo(x,worldH); } c.stroke();
  c.strokeStyle=fgColor(mixHex(rock,'#0c0e18',0.45)); c.lineWidth=1.4; c.beginPath(); // cracks every 22 or so, down from the top edge
  for(let x=Math.ceil(a/22)*22;x<=b;x+=22){ const y=C[x]; if(!(y<Infinity)) continue; const j=hash(x), L=10+j*22, dx=(hash(x+7)-0.5)*10;
    c.moveTo(x,y+2); c.lineTo(x+dx*0.5,y+L*0.55); c.lineTo(x+dx,y+L); }
  c.stroke();
  c.fillStyle=fgColor(mixHex(rock,'#c8ccdc',0.16)); // pale flecks
  for(let x=Math.ceil(a/9)*9;x<=b;x+=9){ const y=C[x]; if(!(y<Infinity)) continue; const j=hash(x+3); if(j<0.5) continue;
    c.beginPath(); c.ellipse(x,y+8+hash(x+11)*60,1.2+j,0.8+j*0.6,j*3,0,7); c.fill(); }
  c.restore();
}

// the cap along the surface as made (paintTile in terrain.js), in the bedrock's rock instead of the biome's (null: the biome's own)
function kothCap(P){ if(!koth.core||demoOn) return null; const r=kothRock(P); return {lo:mixHex(r,'#0c0e18',0.3),mid:mixHex(r,'#c8ccdc',0.2),hi:mixHex(r,'#c8ccdc',0.42)}; }
// a shot underground (its own look hidden there: drawShells), and whether (x, y) is in the ground that can't be dug
const kothUnder=pr=>pr.dig||pr.cave||pr.burrow>0;
const kothInGround=(x,y)=>y>=kothFloorAt(clamp(Math.round(x),0,WORLD_W-1));
// each step (stepProjectiles): its glowing path through the ground grows while it's in it, and fades out once it's through
function kothRockTrail(pr){
  if(!koth.core||demoOn||!kothUnder(pr)&&!pr.rock) return; const T=pr.rock||(pr.rock=[]);
  if(kothUnder(pr)&&kothInGround(pr.x,pr.y)) T.push([pr.x,pr.y]); else T.shift();
  if(T.length>KOTH_ROCK_TRAIL) T.shift();
}
// the shots in the ground, over it: the glowing path, faint at its old end, then the shot (the Drill Charge's bit, anything else an
// ember) in a halo
function drawRockShots(glows,ink){
  if(!koth.core||demoOn) return;
  ctx.lineCap='round';
  for(const pr of projectiles){
    const T=pr.rock; if(T&&T.length>1) for(let i=1;i<T.length;i++){ const f=i/T.length;
      ctx.globalAlpha=f*0.9; ctx.strokeStyle='#ff9a3c'; ctx.lineWidth=2+f*4; ctx.beginPath(); ctx.moveTo(T[i-1][0],T[i-1][1]); ctx.lineTo(T[i][0],T[i][1]); ctx.stroke();
      ctx.globalAlpha=f; ctx.strokeStyle='#ffe2a8'; ctx.lineWidth=1+f*1.5; ctx.stroke(); }
    ctx.globalAlpha=1;
    if(!kothUnder(pr)||!kothInGround(pr.x,pr.y)) continue;
    const halo=ctx.createRadialGradient(pr.x,pr.y,0,pr.x,pr.y,20); halo.addColorStop(0,'rgba(255,190,100,0.75)'); halo.addColorStop(1,'rgba(255,140,60,0)');
    ctx.fillStyle=halo; ctx.beginPath(); ctx.arc(pr.x,pr.y,20,0,7); ctx.fill();
    glows.push({x:pr.x,y:pr.y,r:18,c:'255,180,90',a:0.8});
    if(pr.look==='bit') drawDrillBit(pr,ink,0.6,-0.8);
    else { ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(pr.x,pr.y,4.5+OW,0,7); ctx.fill(); ctx.fillStyle='#ffd27a'; ctx.beginPath(); ctx.arc(pr.x,pr.y,4.5,0,7); ctx.fill(); }
  }
}

/* ---------- the zone ---------- */
const kothInX=x=>Math.abs(x-koth.cx)<=koth.zw;
function kothIn(q){ return kothOn()&&q.hp>0&&!q.sunk&&kothInX(q.x)&&q.y>=koth.ceil; }
// the team with more vehicles in the zone, or -1 (none in it, or as many each)
function kothHolder(){ const n=[0,0]; for(const q of players) if(kothIn(q)) n[q.team]++; return n[0]>n[1]?0:n[1]>n[0]?1:-1; }
function kothReset(){ Object.assign(koth,{zw:KOTH_ZW,zwTo:KOTH_ZW,pts:[0,0],scored:false,final:false,tie:false}); }
function tickKoth(dt){ if(!kothOn()||koth.zw===koth.zwTo) return;
  const v=Math.max(KOTH_ZW*KOTH_CLOSE,Math.abs(koth.zw-koth.zwTo))/KOTH_SHRINK*dt; koth.zw=koth.zw>koth.zwTo?Math.max(koth.zwTo,koth.zw-v):Math.min(koth.zwTo,koth.zw+v); }
// the zone's half width for the minutes played so far (each takes KOTH_CLOSE of it, KOTH_CLOSES of them at most)
const kothWidthAt=t=>KOTH_ZW*(1-KOTH_CLOSE*Math.min(KOTH_CLOSES,Math.floor(t/60)));
// at a turn change (match.js): a minute has passed since the zone last closed in, so it does now, announced over the summit; true if so
function kothClose(){
  const w=kothWidthAt(matchT); if(w>=koth.zwTo-0.01) return false;
  koth.zwTo=w; if(reduceMotion) koth.zw=w;
  texts.push({x:koth.cx,y:gAt(koth.cx)-110,t:'The zone closes in',life:1.8,c:KOTH_GOLD});
  return true;
}
// points for every vehicle in the zone (n each, or n(q) for vehicle q), each shown over it; true if any scored
function kothAward(n){ let any=false;
  for(const q of players) if(kothIn(q)){ const k=typeof n==='function'?n(q):n; koth.pts[q.team]+=k; q.pts=(q.pts||0)+k; tagText(q,'+'+k,COLORS[q.team],1.3,0); any=true; }
  if(any){ updateHud(); kothPop(); }
  return any; }
// a turn change's points: more for each while the zone is one team's alone than while it's shared; at the final whistle, the bonus
// too, announced with the score
function kothScore(){ const both=[0,1].every(t=>players.some(q=>q.team===t&&kothIn(q))); return kothAward(KOTH_PTS[both?0:1]); }
function kothFinal(){
  koth.final=true; kothAward(KOTH_FINAL);
  banner('Final whistle',teamName(0)+' '+koth.pts[0]+' · '+koth.pts[1]+' '+teamName(1),2400);
}
// the winning team on points; level, the one with more health left among its vehicles (koth.tie); level on that too, null (a draw)
function kothWinner(){
  const [a,b]=koth.pts; koth.tie=a===b; if(a!==b) return a>b?0:1;
  const hp=t=>players.reduce((s,q)=>s+(q.team===t&&q.hp>0?q.hp:0),0), ha=hp(0), hb=hp(1);
  return ha===hb?null:ha>hb?0:1;
}
// the turn passes (nextTurn): the next team's next vehicle in slot order. One destroyed sits out its turns (KOTH_WAIT of them), then
// comes back at its base and takes the one after; a team with nobody to move this time round is passed over
function kothNext(){
  for(let pass=0;pass<=KOTH_WAIT;pass++) for(let k=1;k<=setup.teams;k++){ const t=(turnTeam+k)%setup.teams, T=players.filter(q=>q.team===t);
    for(let j=0;j<T.length;j++){ const q=T[(teamAt[t]+j)%T.length];
      if(q.hp<=0){ if(q.wait>0){ q.wait--; continue; } kothRespawn(q); }
      turnTeam=t; teamAt[t]=(q.slot+1)%T.length; return q; } }
  return players[cur];
}
// back at its base, as good as new: on the first free spot from where it started the match, on outward, facing the hill
function kothRespawn(q){
  if(VEH[q.type].form){ if(VEH[q.type].hidden){ q.type=VEH[q.type].form; q.wpn=0; q.aims={}; q.angle=startAim(q.type); } q.formAt=undefined; q.swing=q.morphT=0; } // the Turtle back as the Turtle, its switch ready (turtle.js)
  Object.assign(q,{hp:VEH[q.type].hp, dead:false, deathT:0, deathSpin:0, sunk:false, sinkT:0, fall:null, shove:null, air:false, towed:false,
    kick:0, kickT:0, quills:0, reek:0, reekBy:null, mud:false, mudNow:false, snared:false, snaredNow:false, frozen:false, frozeNow:false, ember:0, emberBy:null, shield:false, ward:0, bare:0,
    recoil:0, tucked:false, lavaHit:null, tgt:null, lastShot:null, lastLand:null, crateSkip:null, wait:0, backIn:true});
  const out=q.team?1:-1; let x=q.home;
  for(let k=0;k<8&&players.some(o=>o!==q&&o.hp>0&&Math.abs(o.x-x)<44);k++) x=clamp(q.home+out*(k+1)*50,60,WORLD_W-60);
  q.x=x; q.y=undefined; q.y=restY(q); q.facing=Math.sign(koth.cx-q.x)||1;
  effects.push({kind:'flash',x:q.x,y:q.y-10,r:54,life:0.45,max:0.45}); groundPuff(q.x,q.y+8,12);
  tagText(q,'Back in','#ffffff',1.5,0); updateHud();
}
// the points on the HUD pop as they go up (hud.js)
function kothPop(){ $$('#hud .pts').forEach(el=>{ el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }); }

/* ---------- drawing ---------- */
// On the battlefield, under the vehicles: a column of light over the zone in the holder's colour, from the ground up, fading out at
// the ceiling; a dashed line along the ground across it; a post at each edge; and a flag on the summit, flying downwind
function drawKoth(t,ink,v0,v1){
  if(!kothOn()||!ground) return;
  const a=Math.max(0,koth.cx-koth.zw), b=Math.min(WORLD_W-1,koth.cx+koth.zw); if(b<v0-60||a>v1+60) return;
  const h=kothHolder(), col=h<0?KOTH_GOLD:COLORS[h], line=[];
  let low=-Infinity; for(let x=a;x<=b+3;x+=4){ const xx=Math.min(x,b), y=gAt(xx); if(y<Infinity){ line.push([xx,y]); low=Math.max(low,y); } }
  if(!line.length) return;
  const cl=Math.min(koth.ceil,low-120);
  ctx.save();
  const col0=new Path2D(); col0.moveTo(a,cl); for(const [x,y] of line) col0.lineTo(x,y); col0.lineTo(b,cl); col0.closePath();
  const gr=ctx.createLinearGradient(0,low,0,cl); gr.addColorStop(0,col+'5c'); gr.addColorStop(0.5,col+'24'); gr.addColorStop(1,col+'00');
  ctx.fillStyle=gr; ctx.fill(col0);
  // the edges: a dashed line from each post up toward the ceiling, fading as it goes, and the posts
  for(const x of [a,b]){ const gy=gAt(x); if(!(gy<Infinity)) continue;
    const eg=ctx.createLinearGradient(0,gy-40,0,cl); eg.addColorStop(0,col+'b0'); eg.addColorStop(1,col+'00');
    ctx.strokeStyle=eg; ctx.lineWidth=2; ctx.setLineDash([8,8]); ctx.beginPath(); ctx.moveTo(x,gy-40); ctx.lineTo(x,cl); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(x,gy+2); ctx.lineTo(x,gy-38); ctx.stroke();
    ctx.strokeStyle=col; ctx.lineWidth=2.6; ctx.stroke();
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(x,gy-40,4.6,0,7); ctx.fill(); ctx.fillStyle=mixHex(col,'#ffffff',0.5); ctx.beginPath(); ctx.arc(x,gy-40,3,0,7); ctx.fill(); }
  // along the ground
  ctx.lineCap='round'; ctx.lineJoin='round'; ctx.setLineDash([10,8]); ctx.lineDashOffset=reduceMotion?0:-t*12;
  ctx.beginPath(); line.forEach(([x,y],i)=>i?ctx.lineTo(x,y-2):ctx.moveTo(x,y-2)); ctx.strokeStyle=ink; ctx.lineWidth=4.4; ctx.stroke();
  ctx.strokeStyle=mixHex(col,'#ffffff',0.25); ctx.lineWidth=2.4; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset=0;
  // the summit's flag
  const fx=koth.cx, fy=gAt(fx);
  if(fy<Infinity){ const top=fy-72, dir=wind<0?-1:1, k=0.45+Math.abs(wind)/10*0.55, L=34*(0.75+0.25*k), wv=i=>reduceMotion?0:Math.sin(t*(4+Math.abs(wind)*0.5)-i*1.7)*3*k;
    ctx.strokeStyle=ink; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(fx,fy+3); ctx.lineTo(fx,top-2); ctx.stroke();
    ctx.strokeStyle=TONES.ivory.mid; ctx.lineWidth=2.6; ctx.stroke();
    const P=new Path2D(); P.moveTo(fx,top); P.quadraticCurveTo(fx+dir*L*0.5,top+wv(1)-2,fx+dir*L,top+9+wv(2)); P.quadraticCurveTo(fx+dir*L*0.5,top+20+wv(1),fx,top+20); P.closePath();
    ctx.lineWidth=OW*2; ctx.strokeStyle=ink; ctx.stroke(P); ctx.fillStyle=col; ctx.fill(P);
    ctx.fillStyle=mixHex(col,'#ffffff',0.45); ctx.beginPath(); ctx.moveTo(fx+dir*2,top+2); ctx.quadraticCurveTo(fx+dir*L*0.45,top+wv(1),fx+dir*L*0.8,top+8+wv(2)); ctx.lineTo(fx+dir*2,top+9); ctx.closePath(); ctx.fill();
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(fx,top-3,4.2,0,7); ctx.fill(); ctx.fillStyle=TONES.brass.mid; ctx.beginPath(); ctx.arc(fx,top-3,2.6,0,7); ctx.fill(); }
  ctx.restore();
}
// on the minimap: the zone as a band down the map in the holder's colour
function drawKothMini(mx,R){
  if(!kothOn()) return;
  const h=kothHolder(), a=mx(koth.cx-koth.zw), b=mx(koth.cx+koth.zw);
  ctx.globalAlpha=0.32; ctx.fillStyle=h<0?KOTH_GOLD:COLORS[h]; ctx.fillRect(a,R.iy,b-a,R.ih); ctx.globalAlpha=1;
}
