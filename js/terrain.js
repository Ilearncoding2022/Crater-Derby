// Destructible 2D ground: generation, solid runs per column and the lookups on them, crater carving, debris heaps and the tiled terrain cache (with sunlit slopes)
'use strict';

let terrainDirty=true, terrainSeed=12345, gTop=0; // gTop: no ground is higher (smaller y) than this
// Changed ground only repaints the cache tiles it touches: markTerrain(a,b) adds world x a..b to the dirty range, no arguments = all
let dirtyA=Infinity, dirtyB=-Infinity, terrainVer=0, geoDirty=true, geoA=-Infinity, geoB=Infinity; // terrainVer counts changes (the minimap resamples on it); geoDirty: the outline needs rebuilding, over columns geoA..geoB (buildGeo redoes only those)
function markGeo(a=-Infinity,b=Infinity){ geoA=Math.min(geoA,a); geoB=Math.max(geoB,b); geoDirty=true; }
function markTerrain(a=-Infinity,b=Infinity){ dirtyA=Math.min(dirtyA,a); dirtyB=Math.max(dirtyB,b); terrainDirty=true; markGeo(a,b); terrainVer++; }
// The stage of the day the tiles are kept at moved on (terrainTime, scene.js): the ground's colours changed, not its shape (and its
// sunlit slopes, with the sun). Every tile is out of date, but paintTerrain repaints one a frame, those in view first (meanwhile
// drawTerrain tints them to the step the blend is on): all of them at once was a stall at every step of a blend
function recolorTerrain(){ for(const T of terrainTiles) if(T) T.stale=true; markGeo(); terrainDirty=true; }
let ground0=null, base0=null, craters=[]; // the top of the ground as generated and the bottom of its lowest run (the top layer survives where ground still matches it), and hits so far
let pile=null, lastDug=0; // loose debris heaped on each column's top surface, and the area the latest crater dug out (its chunks share part of it)
// The ground is two-dimensional: cols[x] lists column x's solid runs from the top down, RS numbers each: top, bottom, the loose
// debris heaped on its top, and its top as generated (NaN for a surface a blast opened up) (y grows downward). A grounded
// map's lowest run reaches down forever (bottom Infinity). ground[x] and pile[x] cache the topmost run's top and debris, the
// surface seen from the sky
let cols=null;
const RS=4, PILE_MAX=13, SPOIL=0.24; // numbers per run; tallest heap of loose debris, and the share of a crater's area its chunks put back
// How this map is built (genTerrain): float, its lowest ground floats instead of reaching down to the world's bottom; layout,
// 'one', 'islands' or 'tiers' (makeLayout); hazard, the hazard (hazard.js) lies under its gaps and floating ground; spawns, where
// the vehicles start, one x per vehicle
const terra={float:false, layout:'one', hazard:false, spawns:null, spawnHow:'strict', pieces:[], caves:[]}; // pieces: makeLayout's, as generated (for the soil's strata); caves: its caves (makeCaves); spawnHow: how layoutWithSpawns found the start points

/* ---------- terrain ---------- */
// the menu's hills slider, very mountainous (0) to very flat (4): how tall the waves are, against the middle setting
const HILLS=[1.9,1.4,1,0.6,0.3], HILL_NAMES=['Very mountainous','Mountainous','Hilly','Flat','Very flat'];
// the ground's middle height for a world H tall (HILL_LIFT above two thirds down), and the least ground kept under the deepest
// valley (VALLEY_FLOOR above the world's bottom)
const HILL_LIFT=24, VALLEY_FLOOR=108, hillBase=H=>H*0.66-HILL_LIFT;
// the ground's surface at hills level lv for a world H tall, n columns wide, drawing its shape from rnd (the map preview passes a seeded one)
function hillProfile(lv,H,n,rnd){
  const h=HILLS[lv], base=hillBase(H), waves=[], g=new Float32Array(n);
  const wide=1+0.5*Math.max(0,h-1); // mountainous hills are wider as well as taller, so fewer slopes get too steep to drive up
  for(let i=0;i<4;i++) waves.push({a:h*H*(0.04+rnd()*0.07)/(i*0.5+1), k:Math.PI*2/(160+rnd()*420)/wide, p:rnd()*Math.PI*2});
  waves.push({a:h*H*(0.05+rnd()*0.04), k:Math.PI*2/(1400+rnd()*1000), p:rnd()*Math.PI*2}); // big hills and valleys across the map
  // peaks level off softly towards the top limit (higher when mountainous) and valleys towards the bottom, instead of being cut flat
  const top=H*(0.34-0.1*Math.max(0,h-1)), bot=H-VALLEY_FLOOR, m=H*0.06;
  for(let x=0;x<n;x++){
    let y=base; for(const w of waves) y+=Math.sin(x*w.k+w.p)*w.a;
    if(y<top+m) y=top+m*Math.exp((y-top-m)/m); else if(y>bot-m) y=bot-m*Math.exp((bot-m-y)/m);
    g[x]=y;
  }
  return g;
}
// A piece of ground over columns xa..xb: its top follows the hill profile g, lifted to the height base (and o.lift higher) and
// squashed by amp. Floating (o.float), it has a bottom: thick in the middle (o.mid) and thinner toward its tips (o.edge), where
// it rounds off, never thinner than o.min (FLOAT_MIN unless given) away from them, with a rough, rocky underside kept above o.low
// (FLOAT_GAP over the hazard unless given). Grounded, it reaches
// down forever, and toward a free end (one not against the world's edge, o.wallL / o.wallR) its surface slopes down into the
// hazard as a shore, a wider one the higher the ground was lifted
const FLOAT_TIP=70, CLEAR=56, FLOAT_MIN=36, FLOAT_GAP=252; // how far in from a tip floating ground rounds off; the headroom kept between one level and the next; the thinnest it gets away from its tips; the least room between floating ground's underside and the hazard
function shapePiece(g,H,xa,xb,rnd,o){
  const n=xb-xa+1, top=new Float32Array(n), bot=new Float32Array(n), span=xb-xa, ph=[rnd()*6,rnd()*6,rnd()*6], lift=o.lift||0, fmin=o.min??FLOAT_MIN;
  const low=o.low??H-HAZ_D-FLOAT_GAP, shore=H-HAZ_D-10, shoreW=110+lift*0.6, tip=Math.min(FLOAT_TIP,span*0.25);
  for(let i=0;i<n;i++){ const x=xa+i;
    const u=Math.min(o.wallL?Infinity:i,o.wallR?Infinity:span-i), m=Math.min(1,u/(span*0.3)), e=Math.min(1,u/tip);
    let t=o.base-lift+(g[x]-hillBase(H))*o.amp;
    if(o.float){ t+=(1-e)*(1-e)*14; // the tips round down a little
      const th=(o.edge+(o.mid-o.edge)*m*m*(3-2*m)+Math.sin(x/37+ph[0])*7+Math.sin(x/13+ph[1])*4+Math.max(0,Math.sin(x/61+ph[2]))*10)*Math.sqrt(e);
      const b=Math.min(t+Math.max(2,th),low-Math.sin(x/29+ph[1])*5-5-Math.max(0,Math.sin(x/53+ph[2]))*9); const need=e>=1?fmin:Math.min(fmin,Math.max(2,th)); if(b-t<need) t=b-need; // cut back from below: the top rises to keep it whole (a tip, as thin as it tapers to)
      top[i]=t; bot[i]=b; }
    else { const s=Math.min(1,u/shoreW), c=Math.min(t,shore); top[i]=c+(shore-c)*(1-s)*(1-s); bot[i]=Infinity; }
  }
  return {xa,xb,top,bot,wallL:!!o.wallL,wallR:!!o.wallR};
}
// Adds a floating level: count islands wmin..wmax wide, spaced apart, each kept CLEAR above whatever ground is already under it,
// or any within LEVEL_NEAR either side, so one reaching past the end of the ground under it doesn't hang down beside it (a thin
// spot gets its top raised to stay LEVEL_MIN thick, or as thin as it was toward a tip). o.over: pieces to stack it on, each island centred over one of them.
// Returns the islands it placed
const LEVEL_MIN=50, LEVEL_NEAR=90;
function addLevel(P,g,H,W,rnd,count,wmin,wmax,o){
  const R=(a,b)=>a+rnd()*(b-a), placed=[], got=[];
  for(let tries=0;placed.length<count&&tries<60;tries++){
    const w=Math.round(R(wmin,wmax)), on=o.over&&o.over[Math.floor(rnd()*o.over.length)];
    const xa=Math.round(on?clamp(R(on.xa+40,on.xb-40)-w/2,W*0.04,W*0.96-w):R(W*0.04,W*0.96-w)), xb=xa+w;
    if(placed.some(p=>xa<p.xb+160&&xb>p.xa-160)) continue;
    placed.push({xa,xb});
    const p=shapePiece(g,H,xa,xb,rnd,{float:true,...o}), near=new Float32Array(w+1+2*LEVEL_NEAR).fill(Infinity); // the ground already there, xa-LEVEL_NEAR on
    for(const q of P) for(let x=Math.max(q.xa,xa-LEVEL_NEAR);x<=Math.min(q.xb,xb+LEVEL_NEAR);x++){ const k=x-xa+LEVEL_NEAR; near[k]=Math.min(near[k],q.top[x-q.xa]); }
    for(let i=0;i<=w;i++){ let lt=Infinity; for(let k=i;k<=i+2*LEVEL_NEAR;k++) lt=Math.min(lt,near[k]);
      const x=xa+i, cap=lt-CLEAR-Math.sin(x/29)*5-5-Math.max(0,Math.sin(x/53))*9, th=Math.min(LEVEL_MIN,p.bot[i]-p.top[i]); // (rocky, and a tip keeps its taper)
      if(p.bot[i]>cap){ p.bot[i]=cap; if(p.bot[i]-p.top[i]<th) p.top[i]=p.bot[i]-th; } }
    P.push(p); got.push(p);
  }
  return got;
}
// The whole map's ground as pieces, for a world H tall and W wide, floating or grounded, in one of the layouts. hazard: whether
// the hazard lies under it (anywhere there are gaps or floating ground); nLow: how many of the pieces are the lower ground
//   one: a single piece (grounded, it's the classic map: the hill profile as it is, wall to wall)
//   islands: two to five pieces about as high as each other, with channels 110-230 wide between them
//   tiers: one to three lower pieces, floating islands above them, and a third level of small ones on top of those
// Every layout also gets a few caves dug into its lower ground (makeCaves).
// It's made twice from the same random numbers: first as it falls with no limit under its floating ground, then lifted
// (layoutLift) to make room under it. Where that takes its highest ground within TOP_ROOM of the world's top (as a share of H),
// the world grows taller by the difference (L.H, H or more, up to worldMax(H)) and everything moves down by as much, so it sits
// over the hazard again with the sky over it still open for the vehicles and shots; past that the lift stops short, floating ground
// cut back from below where that wasn't enough. Shapes and hills stay as they were made for H
const LAYOUT_NAMES={one:'One piece', islands:'Islands', tiers:'Tiers'};
const WORLD_MAX=820, worldMax=H=>Math.max(WORLD_MAX,H*1.2);
const TIER_LOW_MIN=130; // the thinnest floating tiers' lower ground gets away from its tips: room for a cave (makeCaves)
function makeLayout(lv,H,W,rnd,float,layout){
  const got=[]; let i=0;
  const L0=buildLayout(lv,H,W,()=>{ const v=rnd(); got.push(v); return v; },float,layout,0,Infinity);
  const L=buildLayout(lv,H,W,()=>i<got.length?got[i++]:rnd(),float,layout,layoutLift(L0,H,float,worldMax(H)-H));
  L.caves=makeCaves(L.pieces,H,W,rnd,L.nLow);
  let top=Infinity; for(const p of L.pieces) for(const t of p.top) top=Math.min(top,t);
  const grow=Math.max(0,Math.ceil(H*TOP_ROOM-top)); L.H=H+grow;
  if(grow){ for(const p of L.pieces) for(let j=0;j<p.top.length;j++){ p.top[j]+=grow; p.bot[j]+=grow; }
    for(const v of L.caves) for(let j=0;j<v.roof.length;j++){ v.roof[j]+=grow; v.floor[j]+=grow; } }
  return L;
}
// How far to lift a layout made as it falls: floating, till its lowest underside is FLOAT_GAP over the hazard; grounded over the
// hazard, till the lowest ground away from the shores sits six times as high over it as it did. Never so far that its highest
// ground comes within TOP_ROOM of the world's top (as a share of H) once the world has grown by room
const TOP_ROOM=0.15;
function layoutLift(L,H,float,room){
  if(!L.hazard) return 0;
  let top=Infinity, low=-Infinity;
  for(const p of L.pieces){ const span=p.xb-p.xa;
    for(let j=0;j<p.top.length;j++){ top=Math.min(top,p.top[j]);
      if(float) low=Math.max(low,p.bot[j]);
      else if(p.bot[j]===Infinity&&Math.min(p.wallL?Infinity:j,p.wallR?Infinity:span-j)>110) low=Math.max(low,p.top[j]); } }
  const want=float?low-(H-HAZ_D-FLOAT_GAP):5*(H-HAZ_D-low);
  return Math.max(0,Math.min(want,top-H*TOP_ROOM+room));
}
function buildLayout(lv,H,W,rnd,float,layout,lift,low){
  const g=hillProfile(lv,H,W,rnd), P=[], R=(a,b)=>a+rnd()*(b-a);
  if(layout==='one'){
    if(!float) P.push({xa:0,xb:W-1,top:g,bot:new Float32Array(W).fill(Infinity),wallL:true,wallR:true});
    else P.push(shapePiece(g,H,Math.round(W*R(0.03,0.06)),W-1-Math.round(W*R(0.03,0.06)),rnd,{float:true,base:H*0.5,amp:0.7,edge:180,mid:472,lift,low}));
    return {pieces:P,hazard:float,nLow:1};
  }
  const tiers=layout==='tiers', n=tiers?1+Math.floor(rnd()*3):Math.max(2,Math.min(5,Math.round(W/1300+rnd())));
  const m0=float?Math.round(W*R(0.03,0.05)):0, m1=float?Math.round(W*R(0.03,0.05)):0, gaps=[];
  for(let i=0;i<n-1;i++) gaps.push(Math.round(R(110,230)));
  const land=W-m0-m1-gaps.reduce((a,b)=>a+b,0), wt=Array.from({length:n},()=>R(0.7,1.3)), ws=wt.reduce((a,b)=>a+b,0);
  const lo=tiers?(float?{base:H*0.7,amp:0.32,edge:162,mid:288,min:TIER_LOW_MIN}:{base:H*0.72,amp:0.32}):(float?{base:H*0.52,amp:0.55,edge:180,mid:416}:{base:H*0.6,amp:0.5});
  let x=m0;
  for(let i=0;i<n;i++){ const w=i<n-1?Math.round(land*wt[i]/ws):W-m1-x, xb=Math.min(W-1,x+w-1);
    P.push(shapePiece(g,H,x,xb,rnd,{float,...lo,lift,low,wallL:!float&&i===0,wallR:!float&&i===n-1})); x=xb+1+(gaps[i]||0); }
  if(tiers){
    const mid=addLevel(P,g,H,W,rnd,Math.max(2,Math.round(W/1400+rnd())),260,600,{base:H*0.43,amp:0.2,edge:144,mid:240,lift,low});
    addLevel(P,g,H,W,rnd,W>3000&&rnd()<0.6?2:1,200,380,{base:H*0.25,amp:0.12,edge:126,mid:176,lift,low,over:mid});
  }
  return {pieces:P,hazard:true,nLow:n};
}
// Caves, a few to a map, each dug into the side of one of the first nLow pieces (the lower ground) with a single opening. From
// its mouth a passage ramps down CAVE_H tall, widens into a chamber and ends in a rounded wall; once inside it keeps at least
// CAVE_ROOF of ground over it and CAVE_FLOOR under it, and its open stretch at the mouth (at most CAVE_OPEN long) is a trench
// down to the opening. Each is returned as {xa,xb,p,roof,floor}: the hollow in each column from xa, top and bottom (roof -Infinity
// along the trench, open to the sky), in piece p, for genTerrain to dig out. The pieces keep their shape as generated (the
// soil's strata follow it). Each is scaled by k, 1 to CAVE_BIG: its length, how deep it goes and its chamber's height (the passage
// stays CAVE_H, for the vehicles). Big ones only fit in thick ground, so the scale's top comes down over the first CAVE_SHRINK tries
// and the rest are the usual size
const CAVE_H=46, CAVE_ROOF=26, CAVE_FLOOR=36, CAVE_OPEN=130, CAVE_BIG=3, CAVE_SHRINK=120;
function makeCaves(P,H,W,rnd,nLow){
  const R=(a,b)=>a+rnd()*(b-a), want=Math.max(1,Math.round(W/1500+rnd())), caves=[], deep=H-HAZ_D-24;
  for(let tries=0;caves.length<want&&tries<200;tries++){
    const k=1+(CAVE_BIG-1)*rnd()*Math.max(0,1-tries/CAVE_SHRINK);
    const p=P[Math.floor(rnd()*nLow)], len=Math.round(R(170,300)*k), d=rnd()<0.5?1:-1;
    const m=p.bot[0]<Infinity?FLOAT_TIP+20:120, a=p.xa+(p.wallL?30:m)+(d<0?len:0), b=p.xb-(p.wallR?30:m)-(d>0?len:0); if(a>b) continue;
    const xm=Math.round(R(a,b)), x0=Math.min(xm,xm+d*len), x1=Math.max(xm,xm+d*len);
    if(caves.some(v=>x0<v.xb+80&&x1>v.xa-80)) continue;
    const top=x=>p.top[x-p.xa], bot=x=>p.bot[x-p.xa];
    const D=R(30,90)*k, ramp=Math.max(50,D/0.7), hc=R(60,80)*k, rr=hc*0.8, ph=rnd()*6, t0=top(xm);
    const roof=new Float32Array(len+1), floor=new Float32Array(len+1); let open=0, ok=true;
    for(let i=0;i<=len&&ok;i++){ const x=xm+d*i, s=Math.min(1,i/ramp), u=clamp((i-len*0.45)/(len*0.4),0,1);
      const f=t0+4+D*s*s*(3-2*s)+Math.sin(i/23+ph)*2, h=CAVE_H+(hc-CAVE_H)*u*u*(3-2*u);
      const e=clamp((len-i)/rr,0,1), k=Math.sqrt(1-(1-e)*(1-e)); // the far end rounds off, roof and floor meeting a little up
      const fl=f-h*0.2*(1-k), rf=fl-h*k+Math.sin(i/9+ph*2)*2*k;
      if(fl+CAVE_FLOOR>bot(x)||fl>deep){ ok=false; break; }
      if(rf<top(x)+CAVE_ROOF){ if(i>open||fl<=top(x)+1) ok=false; else open=i+1; } // open only at the mouth, cut down into the ground
      roof[i]=rf; floor[i]=fl; }
    if(!ok||open>CAVE_OPEN||len-open<100) continue;
    const v={xa:x0,xb:x1,p:P.indexOf(p),mouth:xm,roof:new Float32Array(len+1),floor:new Float32Array(len+1)};
    for(let i=0;i<=len;i++){ const x=xm+d*i; v.roof[x-x0]=i<open?-Infinity:roof[i]; v.floor[x-x0]=floor[i]; }
    caves.push(v);
  }
  return caves;
}
// the dark rock at the back of the caves, under the ground over world x lo..hi: wherever ground still roofs a cave over (a blast
// that opens it to the sky shows the sky there instead)
function caveWalls(c,lo,hi,P){
  const back=new Path2D(); let any=false;
  for(const v of terra.caves){ const a=Math.max(v.xa,lo), b=Math.min(v.xb,hi); if(a>b) continue;
    for(let x=a;x<=b;x++){ const r=v.roof[x-v.xa], f=v.floor[x-v.xa], C=cols[x]; if(r===-Infinity) continue; // the trench: open sky
      for(let k=RS;k<C.length;k+=RS){ const g0=C[k-RS+1], g1=Math.min(C[k],f+30); // a gap between two runs inside the cave, the one
        if(g0<r-30||g0>=f||g1<=r) continue; // above it still its roof (not ground high over a roof that's gone)
        back.rect(x-0.5,g0-1,1.6,g1-g0+2); any=true; } } }
  if(any){ c.fillStyle=fgColor(mixHex(P.deep,'#10121e',0.5)); c.fill(back); }
}
// Where the vehicles start. A spot is safe when the vehicle's whole footprint (SPAWN_HW either side) lies on one piece's
// surface with nothing overhead anywhere across it, rising at most SPAWN_RISE across it and gently enough at its middle to
// sit on, at least SPAWN_EDGE in from any drop (a piece's end against the world's wall doesn't count) and 150 from the world's
// edges. Loose: 120 from a drop and 1.5 times the rise. Returns the safe spots {x,y,edge,room}, every 16 units.
const SPAWN_GAP=150, SPAWN_HW=44, SPAWN_RISE=40, SPAWN_EDGE=160;
function skyOf(L,W){ // the topmost surface at each x, and which piece it belongs to (-1 over open air)
  const sky=new Float32Array(W).fill(Infinity), own=new Int16Array(W).fill(-1);
  L.pieces.forEach((p,k)=>{ for(let x=p.xa;x<=p.xb;x++){ const t=p.top[x-p.xa]; if(t<sky[x]){ sky[x]=t; own[x]=k; } } });
  return {sky,own};
}
function spawnSpots(L,W,loose){
  const {sky,own}=skyOf(L,W), all=[];
  for(let x=150;x<W-150;x+=16){ const k=own[x]; if(k<0||Math.abs(sky[x+10]-sky[x-10])>16) continue;
    let lo=Infinity, hi=-Infinity, ok=true;
    for(let d=-SPAWN_HW;d<=SPAWN_HW&&ok;d+=4){ const y=sky[x+d]; ok=own[x+d]===k; lo=Math.min(lo,y); hi=Math.max(hi,y); }
    if(!ok||hi-lo>SPAWN_RISE*(loose?1.5:1)) continue;
    const p=L.pieces[k], edge=Math.min(p.wallL?Infinity:x-p.xa,p.wallR?Infinity:p.xb-x);
    if(edge<(loose?120:SPAWN_EDGE)) continue;
    all.push({x,y:sky[x],edge:Math.min(edge,600),room:Math.min(p.xb-p.xa,1400)}); }
  return all;
}
// For two vehicles, [left, right] or null: one in each half, 900-2600 apart on a medium map (in proportion on others). Fair,
// unless loose: about as high as each other, with about as much room to move and about as far from a drop.
// For more (teams), n start points anywhere, every team mixed, in random order, each at least SPAWN_GAP from the others
// (120 when loose), with no fairness checks
function pickSpawns(L,H,W,rnd,loose,n=2){
  const f=W/(TILE_W*4), all=spawnSpots(L,W,loose);
  if(n>2){ const gap=loose?120:SPAWN_GAP;
    for(let t=0;t<30;t++){ const pool=all.slice(), got=[];
      while(got.length<n&&pool.length){ const x=pool.splice(Math.floor(rnd()*pool.length),1)[0].x; if(got.every(g=>Math.abs(g-x)>=gap)) got.push(x); }
      if(got.length===n) return got; }
    return null; }
  const C=[[],[]];
  for(const c of all){ if(c.x<W/2-150*f) C[0].push(c); else if(c.x>W/2+150*f) C[1].push(c); }
  const fair=(a,b)=>loose||Math.abs(a.y-b.y)<=H*0.12&&Math.min(a.room,b.room)/Math.max(a.room,b.room)>=0.55&&Math.min(a.edge,b.edge)/Math.max(a.edge,b.edge)>=0.5;
  for(let t=0;t<30&&C[0].length;t++){ const a=C[0][Math.floor(rnd()*C[0].length)];
    const ok=C[1].filter(b=>b.x-a.x>=(loose?600:900)*f&&b.x-a.x<=2600*f&&fair(a,b));
    if(ok.length) return [a.x,ok[Math.floor(rnd()*ok.length)].x]; }
  return null;
}
// Last resort, when no layout had enough safe spots: spread along the map, each on the nearest ground open to the sky and
// clear of the others where it can be (teams shuffled, so they still mix; two stay left then right)
function anySpawns(L,W,n){
  const {own}=skyOf(L,W), ok=[], got=[];
  for(let x=60;x<W-60;x+=8) if(own[x]>=0&&own[x-10]===own[x]&&own[x+10]===own[x]) ok.push(x);
  for(let i=0;i<n;i++){ const want=W*(i+0.5)/n; let best=want, bd=Infinity;
    for(const x of ok){ const d=Math.abs(x-want)+(got.some(g=>Math.abs(g-x)<100)?1e6:0); if(d<bd){ bd=d; best=x; } }
    got.push(best); }
  if(n>2) for(let i=n-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [got[i],got[j]]=[got[j],got[i]]; }
  return got;
}
// A layout and its start points: new layouts until one has safe spots for all n (a fair pair, for two), then looser limits on
// a few more, then anySpawns on the last. how: 'strict', 'loose' or 'any' (for tests)
function layoutWithSpawns(lv,n){
  const make=()=>makeLayout(lv,viewH,WORLD_W,Math.random,terra.float,terra.layout);
  let L=null, xs=null, how='strict';
  for(let i=0;i<12&&!xs;i++){ L=make(); xs=pickSpawns(L,viewH,WORLD_W,Math.random,false,n); }
  if(!xs){ how='loose'; for(let i=0;i<6&&!xs;i++){ if(i) L=make(); xs=pickSpawns(L,viewH,WORLD_W,Math.random,true,n); } }
  if(!xs){ how='any'; xs=anySpawns(L,WORLD_W,n); }
  return {L,xs,how};
}
function genTerrain(n=2){ // n: how many vehicles need a start point (every team's)
  const r=$('#stage').getBoundingClientRect(); worldH=viewH=r.height/scale;
  const pick=(v,all)=>v==='random'?all[Math.floor(Math.random()*all.length)]:v, sk=Object.keys(MAP_SIZES);
  setMapSize(setup.map.size in MAP_SIZES?setup.map.size:sk[Math.floor(Math.random()*sk.length)],n); buildLattices();
  const lv=pick(setup.map.hills,HILLS.map((_,i)=>i));
  terra.float=pick(setup.map.base,['ground','float'])==='float'; terra.layout=pick(setup.map.layout,Object.keys(LAYOUT_NAMES));
  const {L,xs,how}=layoutWithSpawns(lv,n);
  worldH=L.H; terra.hazard=L.hazard; terra.spawns=xs; terra.spawnHow=how; // the world as tall as the layout grew it
  // the pieces into columns of runs, top down
  cols=Array.from({length:WORLD_W},()=>[]);
  for(const p of L.pieces) for(let x=p.xa;x<=p.xb;x++){ const t=p.top[x-p.xa]; cols[x].push(t,p.bot[x-p.xa],0,t); }
  for(const c of cols) if(c.length>RS){ const rs=[]; for(let k=0;k<c.length;k+=RS) rs.push(c.slice(k,k+RS)); rs.sort((a,b)=>a[0]-b[0]); c.length=0; for(const r of rs) c.push(...r); }
  // the caves (none with its mouth by a start point): the run in each column cut down to the trench's floor, or split round the
  // hollow, the floor a dug surface either way
  terra.caves=L.caves.filter(v=>xs.every(s=>Math.abs(s-v.mouth)>SPAWN_HW+120));
  for(const v of terra.caves) for(let x=v.xa;x<=v.xb;x++){ const r=v.roof[x-v.xa], f=v.floor[x-v.xa], c=cols[x];
    for(let k=0;k<c.length;k+=RS){ if(c[k]>=f||c[k+1]<=f) continue;
      if(r===-Infinity){ c[k]=f; c[k+3]=NaN; } else if(c[k]<r) c.splice(k,RS,c[k],r,c[k+2],c[k+3],f,c[k+1],0,NaN);
      break; } }
  ground=new Float32Array(WORLD_W); pile=new Float32Array(WORLD_W); for(let x=0;x<WORLD_W;x++) syncCol(x);
  placeDiamonds(xs); // (diamonds.js)
  base0=Float32Array.from(cols,c=>c.length?c[c.length-RS+1]:NaN); terra.pieces=L.pieces;
  ground0=ground.slice(); craters=[]; gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
  terrainSeed=Math.floor(Math.random()*2e9)+1;
  buildScene();
}
// the topmost surface at x, as seen from the sky (Infinity over open air)
function gAt(x){ return ground[clamp(Math.round(x),0,WORLD_W-1)]; }
// the same, but never below the floor of the world: the hazard's surface, or the world's bottom (for weather, storm clouds, the minimap)
function gSky(x){ return Math.min(gAt(x),hazardOn()?hazardY():worldH); }
// Where in column x something at height y stands: the index in cols of the first run whose bottom is below y (the run y is
// inside, or the next one under it), or -1 over nothing
function runAt(x,y){ const c=cols[clamp(Math.round(x),0,WORLD_W-1)]; for(let k=0;k<c.length;k+=RS) if(c[k+1]>y) return k; return -1; }
// the surface under (x,y): the top of the run y is inside, or of the next run below it (Infinity over nothing). With no y, the topmost
function surfAt(x,y=-Infinity){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k<0?Infinity:cols[xi][k]; }
function solidAt(x,y){ const xi=clamp(Math.round(x),0,WORLD_W-1), k=runAt(xi,y); return k>=0&&cols[xi][k]<=y; }
// the height difference per unit of x across x-d..x+d, on the surfaces under height y (0 where either side has nothing under it)
function slopeAt(x,y,d=3){ const s=(surfAt(x+d,y)-surfAt(x-d,y))/(2*d); return Math.abs(s)<Infinity?s:0; }
// after column x's runs change: refresh the top surface cache
function syncCol(x){ const c=cols[x]; ground[x]=c.length?c[0]:Infinity; pile[x]=c.length?c[2]:0; }
// a vehicle's y at x: on the ground under it, or for a hovering one (the Drifter), clear of the highest ground under its
// gondola and propeller (out to HOVER_W either side), so a slope never cuts into it. It finds the ground from where its
// wheels (or gondola) are now, so ground above it never catches it; one not placed yet goes on the topmost. Infinity over nothing
const HOVER_W=44*VEH_SIZE;
function restY(q,x=q.x){ const y=q.y===undefined?-Infinity:q.y+8; let g=surfAt(x,y); if(VEH[q.type].hover) for(let d=11;d<=HOVER_W;d+=11) g=Math.min(g,surfAt(x-d,y),surfAt(x+d,y)); return g-8; }
// A blast takes its circle out of the ground. Ground left above the circle in a column stays only if it's at least roofMin
// thick; a thinner roof falls in with it, so a hit from above opens its crater to the sky as it always has, while a hit into a
// cliff face or the underside of floating ground leaves an overhang. Ground reaching down forever is never dug below the
// bedrock floor 12 up from the world's bottom. Slivers thinner than 1.5 go too
const ROOF_MIN=16;
function carve(cx,cy,R){
  cutGround(Math.floor(cx-R),Math.ceil(cx+R),x=>{ const dx=x-cx, d=Math.sqrt(Math.max(0,R*R-dx*dx)); return [cy-d,cy+d]; },Math.max(ROOF_MIN,R*0.5));
  craters.push({x:cx,y:cy,r:R}); if(soilKey) for(const T of soilTiles) if(T&&cx+R+20>T.x0&&cx-R-20<T.x0+T.w) scorch(T.cv.getContext('2d'),cx,cy,R);
  markTerrain(cx-R-TILE_M,cx+R+TILE_M);
}
// A shaft: a ragged blasted tunnel about SHAFT_W wide bored D on from (cx,cy) the way the shot was going (a: its heading, radians)
// (a Splitter's bomblets, a Twin Jet), so a steep hit bores down and a glancing one cuts a long slanting groove. Its walls bulge and
// pinch along it, its line wanders a little, its edges are rough, and it ends in a wider pocket where the shot went off; all of it
// from where it is, not the match's random numbers. It cuts as a blast does (a roof thinner than SHAFT_ROOF falls in, ground cut
// off falls) but no wider than the tunnel; burnt: soot round it, as a blast leaves
const SHAFT_W=16, SHAFT_ROOF=4; // its width; the thinnest roof left over a slanting one (thinner than a blast's, so it keeps its slant)
function carveShaft(cx,cy,D,a,burnt){
  const h=SHAFT_W/2, L=Math.max(0,D-h), c=Math.cos(a), s=Math.sin(a), n=Math.ceil(L), P=[];
  const rnd=k=>{ const v=Math.sin(cx*12.9898+cy*78.233+k*37.719)*43758.5453; return v-Math.floor(v); }, p1=rnd(1)*6.28, p2=rnd(2)*6.28, p3=rnd(3)*6.28;
  for(let i=0;i<=n;i++){ const d=n?L*i/n:0, w=h*0.45*Math.sin(d*0.3+p3)*Math.min(1,d/h), // along it, and how far its line has wandered off
      bulge=0.65+0.7*(0.5+0.3*Math.sin(d*0.48+p1)+0.2*Math.sin(d*1.1+p2)), end=clamp((d-(L-14))/14,0,1);
    P.push(cx+c*d-s*w, cy+s*d+c*w, h*bulge*(1+0.5*end*end)*(0.8+0.4*rnd(10+i))); } // (and a little rougher step by step)
  let xa=Infinity, xb=-Infinity; for(let i=0;i<P.length;i+=3){ xa=Math.min(xa,P[i]-P[i+2]); xb=Math.max(xb,P[i]+P[i+2]); }
  const rough=(x,k)=>{ const v=Math.sin(x*91.17+k*17.3+p1*5)*24634.6345; return (v-Math.floor(v))*3.5; }; // a ragged edge, up to 3.5 more
  cutGround(Math.floor(xa),Math.ceil(xb),x=>{ const I=[], out=[]; // where column x crosses it (every circle swept along it), which can be
    for(let i=0;i<P.length;i+=3){ const dx=x-P[i], r=P[i+2]; if(Math.abs(dx)>r) continue; const q=Math.sqrt(r*r-dx*dx); I.push([P[i+1]-q,P[i+1]+q]); } // in pieces where it pinches
    I.sort((u,v)=>u[0]-v[0]);
    for(const [l,b] of I){ const k=out.length; if(k&&l<=out[k-1]+1) out[k-1]=Math.max(out[k-1],b); else out.push(l,b); }
    for(let k=0;k<out.length;k+=2){ out[k]-=rough(x,k+1); out[k+1]+=rough(x,k+2); }
    return out; },SHAFT_ROOF);
  const mx=cx+c*L/2, my=cy+s*L/2;
  if(burnt){ craters.push({x:mx,y:my,r:h}); if(soilKey) for(const T of soilTiles) if(T&&xb+20>T.x0&&xa-20<T.x0+T.w) scorch(T.cv.getContext('2d'),mx,my,h); }
  markTerrain(xa-TILE_M,xb+TILE_M);
}
// takes span(x) = [top, bottom, top, bottom, ...] (top down) out of each column x0..x1, each under the roof rule above (roofMin: the
// thinnest roof that stays)
function cutGround(x0,x1,span,roofMin){
  x0=Math.max(0,x0); x1=Math.min(WORLD_W-1,x1); const bed=worldH-12;
  lastDug=0;
  for(let x=x0;x<=x1;x++){ const S=span(x);
   for(let j=0;j<S.length;j+=2){
    const lo=S[j], bot=S[j+1], c=cols[x], out=[];
    for(let k=0;k<c.length;k+=RS){ const t=c[k], b=c[k+1], p=c[k+2], t0=c[k+3], hi=b===Infinity?Math.min(bed,bot):bot;
      if(t>=hi||b<=lo||hi-Math.max(t,lo)<1.5){ out.push(t,b,p,t0); continue; } // (a graze at the circle's edge cuts nothing)
      const roof=lo-t>=roofMin; // otherwise nothing above the circle, or too little to hold
      if(roof) out.push(t,lo,p,t0);
      lastDug+=Math.min(b,hi)-(roof?lo:t);
      if(b>hi) out.push(hi,b,roof?0:Math.max(0,p-(hi-t)),roof?NaN:t0); } // loose debris goes first
    for(let k=out.length-RS;k>=0;k-=RS) if(out[k+1]-out[k]<1.5) out.splice(k,RS);
    cols[x]=out;
   }
    syncCol(x);
  }
  keepDiamonds(x0,x1); // nothing breaks a diamond (diamonds.js)
  collapse(x0,x1);
}
// Grounded maps: ground a blast has cut off from everything holding it up (ground reaching down forever, or a floating island
// the map was made with) falls, crumbling into chunks that carry its soil down to heap where they land. Each run near the blast
// floods out to the piece it belongs to, stopping as soon as that piece turns out to be held up. Floating maps leave every
// piece where it is, and so does ground holding a diamond
function floatingAt(x,y){ for(const p of terra.pieces){ if(x<p.xa||x>p.xb) continue; const i=x-p.xa; if(p.bot[i]<Infinity&&y>=p.top[i]-PILE_MAX&&y<=p.bot[i]) return true; } return false; }
function collapse(a,b){
  if(terra.float) return;
  const seen=new Map(), held=new Set(); let id=0; // each run looked at, and which flood reached it; the floods found held up
  for(let x=Math.max(0,a-1);x<=Math.min(WORLD_W-1,b+1);x++) for(let k=0;k<cols[x].length;k+=RS){
    if(seen.has(x+':'+cols[x][k])) continue;
    const me=++id, q=[[x,cols[x][k],cols[x][k+1]]], got=[]; let ok=false; seen.set(x+':'+cols[x][k],me);
    while(q.length&&!ok){ const n=q.pop(); got.push(n); const [cx,ct,cb]=n;
      if(cb===Infinity||floatingAt(cx,(ct+cb)/2)||gemInRun(cx,ct,cb)||got.length>6000){ ok=true; break; }
      for(const nx of [cx-1,cx+1]){ if(nx<0||nx>=WORLD_W) continue; const c=cols[nx];
        for(let j=0;j<c.length;j+=RS) if(c[j]<cb&&ct<c[j+1]){ const s=nx+':'+c[j], o=seen.get(s);
          if(o===undefined){ seen.set(s,me); q.push([nx,c[j],c[j+1]]); } else if(o!==me&&held.has(o)) ok=true; } } } // joined to a piece already found held up
    if(ok) held.add(me); else { crumble(got); k-=RS; } // (this column lost a run: look at the same index again)
  }
}
function crumble(runs){
  let x0=Infinity, x1=-Infinity;
  for(const [x,t] of runs){ const c=cols[x]; for(let k=0;k<c.length;k+=RS) if(c[k]===t){ c.splice(k,RS); break; } syncCol(x); x0=Math.min(x0,x); x1=Math.max(x1,x); }
  const ch=SCENE.biome.chunks;
  for(let i=0;i<runs.length;i+=4){ const [x,t,b]=runs[i];
    particles.push({x,y:t+Math.random()*(b-t),vx:(Math.random()*2-1)*0.8,vy:Math.random()*0.6,life:1.2,s:2+Math.random()*3,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:ch[Math.floor(Math.random()*3)],dep:(b-t)*2});
    if(i%12===0) effects.push({kind:'smoke',x,y:t,r:5+Math.random()*4,vx:0,vy:-0.3,life:0.9,max:1.1}); }
  scrubProps((x0+x1)/2,(x1-x0)/2+6); shake=Math.max(shake,reduceMotion?0:3);
  markTerrain(x0-TILE_M,x1+TILE_M);
}
// Shares the latest crater's spoil among its flying chunks, by size and by how near the rim each should land (a ballistic
// guess on flat ground), so most of it heaps just outside the rim. Far-flung ones get too little to count and fade as before.
function spreadDebris(list,R){
  if(!pile||!lastDug||!list.length) return;
  const wt=list.map(q=>{ const t=Math.max(0,-q.vy)/0.16, d=Math.abs(q.vx*t+wind*0.001*t*t)/R; return q.s*Math.exp(-(((d-1.4)/0.9)**2)); }), sum=wt.reduce((a,b)=>a+b,0)||1;
  list.forEach((q,i)=>{ const a=lastDug*SPOIL*wt[i]/sum; if(a>=1.5) q.dep=a; });
  lastDug=0;
}
// a chunk landed at (x,y): heap about area a on the ground there in a smooth mound that levels off at PILE_MAX, and lift any
// vehicle on it. Each column heaps it on the surface at that height (the run y is in, or the next one under it); a heap that
// grows up to the run above joins the two
function deposit(x,y,a,s){
  const w=4+s*0.9, h=a/w, top=worldH*0.06, x0=Math.max(0,Math.ceil(x-w)), x1=Math.min(WORLD_W-1,Math.floor(x+w));
  for(let i=x0;i<=x1;i++){ const c=cols[i], k=runAt(i,y); if(k<0) continue;
    const add=Math.min((PILE_MAX-c[k+2])*(1-Math.exp(-h*0.5*(1+Math.cos(Math.PI*(i-x)/w))/PILE_MAX)), c[k]-top, k?c[k]-c[k-RS+1]:Infinity); if(add<=0) continue;
    c[k]-=add; c[k+2]+=add;
    if(k&&c[k]<=c[k-RS+1]) c.splice(k-RS,2*RS,c[k-RS],c[k+1],c[k-RS+2],c[k-RS+3]); // up against the run above: one run now, keeping the upper top
    syncCol(i); if(ground[i]<gTop) gTop=ground[i]; }
  for(const q of players){ if(q.sunk) continue; const ny=restY(q); if(Math.abs(q.x-x)<=w+30 && ny<q.y) q.y=ny; }
  pileDirty=true; pileA=Math.min(pileA,x0); pileB=Math.max(pileB,x1);
}
function debrisAirborne(){ return particles.some(q=>q.dep); }
// heaps repaint the terrain at most every PILE_HOLD frames while chunks rain down (the heightmap itself is always current), and at
// once after the last lands: each repaint is a strip of a tile redrawn, and every 4th frame it was most of a blast's cost
const PILE_HOLD=8;
let pileDirty=false, pileHold=0, pileA=Infinity, pileB=-Infinity; // pileA..pileB: where heaps grew since the last repaint
function flushPile(){ if(pileHold>0) pileHold--; if(pileDirty&&(!pileHold||!debrisAirborne())){ pileDirty=false; pileHold=PILE_HOLD; markTerrain(pileA-TILE_M,pileB+TILE_M); pileA=Infinity; pileB=-Infinity; } }
// The cache is MAP_K tiles, TILE_W wide each (the last may run past the world's end): a single canvas the width of the world would pass the 16.7 Mpx a canvas
// may have on iOS, and every hit would repaint all of it. Each tile paints TILE_M past its own edges so strokes, bands
// and their ends are whole where they cross a seam, then only its own core is drawn (drawTerrain).
const TILE_M=24;
let terrainTiles=[], soilTiles=[];
function terrainTile(list,i,cw,ch,px){
  const T=list[i]=list[i]||{cv:document.createElement('canvas')};
  if(T.cv.width!==cw||T.cv.height!==ch){ T.cv.width=cw; T.cv.height=ch; } // resizing reallocates, so only when needed
  // x0 on a whole pixel of the world at this density, so at zoom 1 a tile lands 1:1 on the canvas
  T.x0=Math.round((i*TILE_W-TILE_M)*px)/px; T.w=cw/px; T.h=ch/px; T.px=px; return T;
}
// Flat soil strata, speckles (plus pebbles and crystals in Slate crater) and crater scorch marks, painted once per map
// and size. Craters only reshape the clip, so repainting after a hit is one image copy plus the top-layer strokes.
// Every tile runs the whole world's random sequence and draws only what lands on it, so the tiles agree at the seams.
let soilKey='';
// the top and bottom as generated, open air counting as bare ground at the world's bottom (nothing there shows anyway)
const soilG0=x=>{ const v=ground0[clamp(x|0,0,WORLD_W-1)]; return v<Infinity?v:worldH; }, soilB0=x=>Math.min(worldH,base0[clamp(x|0,0,WORLD_W-1)]||worldH);
function soilArea(){ let area=0; for(let x=0;x<WORLD_W;x+=8) area+=(soilB0(x)-soilG0(x))*8; return area; }
// one soil tile (area: soilArea's)
function paintSoilTile(T,area){
  const B=SCENE.biome, P=B.soil, ink=inkColor(), g0=soilG0, b0=soilB0, px=T.px;
  {
    const c=T.cv.getContext('2d'), lo=T.x0, hi=T.x0+T.w, on=(x,m)=>x>lo-m&&x<hi+m;
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,T.cv.width,T.cv.height); c.setTransform(px,0,0,px,-lo*px,0); // kept: carve() scorches straight onto it
    let r=terrainSeed;
    const rnd=()=>{ r=(r*16807)%2147483647; return r/2147483647; };
    c.fillStyle=P.base; c.fillRect(lo,0,T.w,worldH);
    // strata follow each piece's surface as generated, in hard-edged bands (vertices on the same x lattice in every tile), kept
    // to that piece, so ground under a floating island keeps its own
    for(const p of terra.pieces){ if(p.xb<lo-4||p.xa>hi+4) continue;
      const s0=Math.max(Math.floor(lo/4)*4-4,Math.floor(p.xa/4)*4), s1=Math.min(Math.ceil(hi/4)*4+4,Math.ceil(p.xb/4)*4), pt=x=>p.top[clamp(x,p.xa,p.xb)-p.xa], pb=x=>Math.min(worldH+10,p.bot[clamp(x,p.xa,p.xb)-p.xa]);
      c.save(); c.beginPath(); c.moveTo(p.xa,pt(p.xa)); for(let x=p.xa;x<=p.xb;x+=4) c.lineTo(x,pt(x)); c.lineTo(p.xb+1,pt(p.xb)); c.lineTo(p.xb+1,pb(p.xb)); for(let x=p.xb;x>=p.xa;x-=4) c.lineTo(x,pb(x)); c.lineTo(p.xa,pb(p.xa)); c.clip();
      [[34,P.mid,0.03],[92,P.deep,0.018],[190,mixHex(P.deep,'#10121e',0.25),0.012]].forEach(([off,col,k])=>{
        c.fillStyle=col; c.beginPath(); c.moveTo(s0,worldH);
        for(let x=s0;x<=s1;x+=4) c.lineTo(x,pt(x)+off+Math.sin(x*k)*9+Math.sin(x*k*2.7)*4);
        c.lineTo(s1,worldH); c.fill();
      });
      c.restore(); }
    // speckle clusters, as many as the soil area needs
    const nClusters=Math.round(area/2000);
    for(let i=0;i<nClusters;i++){ const cx=rnd()*WORLD_W, cy=g0(cx)+14+rnd()*(b0(cx)-g0(cx)), show=on(cx,32);
      for(let j=0;j<14;j++){ const x=cx+(rnd()*2-1)*26, y=cy+(rnd()*2-1)*14; if(y<g0(x)+10) continue;
        const lt=rnd()<0.28, rx=0.9+rnd()*1.6, ry=0.7+rnd()*1.1, ro=rnd()*3;
        if(show){ c.fillStyle=lt?P.speckLight:P.speck; c.beginPath(); c.ellipse(x,y,rx,ry,ro,0,7); c.fill(); } } }
    if(B.rocks){
      c.lineJoin='round';
      for(let i=0;i<Math.round(area/2600);i++){ const x=rnd()*WORLD_W, y=g0(x)+18+rnd()*(b0(x)-g0(x)-10), rad=2.6+rnd()*4.2, pts=[];
        for(let k=0;k<6;k++){ const a=k/6*6.283+rnd()*0.5; pts.push([x+Math.cos(a)*rad*(0.8+rnd()*0.35),y+Math.sin(a)*rad*0.72*(0.8+rnd()*0.35)]); }
        if(!on(x,12)) continue;
        const pp=new Path2D(); pts.forEach((p,k)=>k?pp.lineTo(p[0],p[1]):pp.moveTo(p[0],p[1])); pp.closePath();
        c.strokeStyle=ink; c.lineWidth=1.4; c.stroke(pp); c.fillStyle=P.mid; c.fill(pp);
        c.save(); c.clip(pp); c.fillStyle=P.speckLight; c.beginPath(); c.ellipse(x-rad*0.25,y-rad*0.45,rad*0.8,rad*0.45,0,0,7); c.fill(); c.restore(); }
      for(let i=0;i<Math.max(3,Math.round(area/20000));i++){ const x=60+rnd()*(WORLD_W-120), y=g0(x)+45+rnd()*Math.max(10,b0(x)-g0(x)-60), show=on(x,40);
        for(let k=0;k<4;k++){ const len=8+rnd()*12, w=3+rnd()*2.4, a=-1.57+(k-1.5)*0.38+(rnd()-0.5)*0.2; if(show) shard(c,x+(k-1.5)*6,y,len,w,a,B.crystal,ink); } }
    }
    for(const cr of craters) if(on(cr.x,cr.r+20)) scorch(c,cr.x,cr.y,cr.r);
  }
}
function shard(c,x,y,len,w,a,C,ink){ // one faceted crystal
  const ux=Math.cos(a), uy=Math.sin(a), P=(s,t)=>[x+ux*s-uy*t,y+uy*s+ux*t];
  const path=new Path2D(); [P(0,-w),P(len*0.75,-w),P(len,0),P(len*0.75,w),P(0,w)].forEach((p,k)=>k?path.lineTo(p[0],p[1]):path.moveTo(p[0],p[1])); path.closePath();
  c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=1.6; c.stroke(path); c.fillStyle=C.mid; c.fill(path);
  const face=(pts,col)=>{ c.fillStyle=col; c.beginPath(); pts.forEach((p,k)=>k?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.fill(); };
  face([P(0,-w),P(len*0.75,-w),P(len,0),P(0,0)],C.hi); face([P(0,w*0.2),P(len*0.3,w),P(0,w)],C.lo);
  const gl=P(len*0.55,-w*0.45); c.fillStyle='#fff'; c.beginPath(); c.ellipse(gl[0],gl[1],1.1,0.6,a,0,7); c.fill();
}
function scorch(c,x,y,R){ // burnt soil around a crater; the carved part hides the middle
  c.fillStyle=SCENE.biome.scorch; c.globalAlpha=0.55; c.beginPath(); c.arc(x,y,R+9,0,7); c.fill();
  c.globalAlpha=0.6; c.beginPath(); c.arc(x,y,R+4,0,7); c.fill(); c.globalAlpha=1;
  for(let i=0;i<14;i++){ const a=i*2.4+x, d=R+6+((i*37+x)%10); c.beginPath(); c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,1+(i%3)*0.8,0,7); c.fill(); }
}
// Repaints the tiles the dirty range touches, then clears the range. Three kinds of tile are out of date and repainted whole one a
// frame, the one in view (STALE_PAD round it, for shake) nearest the middle first, then the nearest out of view:
// - never painted for this map (or world height): those in view are painted at once, with their soil, and nothing is drawn for
//   the rest until their turn (all of them at once was most of a match's first frame, 1.5 s on a big screen)
// - stale (recolorTerrain): the stage of the day the ground is painted at moved on. It is still drawn, tinted to the step the blend
//   is on (drawTerrain); one in view the dirty range touches is repainted at once, so a hit never waits
// - at an older resolution (only the canvas's density changed: a resize that keeps the world's height, or the quality steps in
//   main.js): it is drawn scaled until it is redone, with its soil, on new canvases (repainting all of them at once took up to
//   0.6 s at 2x, just when the device was struggling). A hit still lands on it at its old resolution meanwhile
// terrainDirty stays set until none is left
const STALE_PAD=64;
let soilCKey='', terrainCKey=''; // the map and world height the soil was painted for (soilKey: and the resolution); the map the tiles drawn are for
// The tiles are painted for the stage of the day they are kept at (terrainTime, scene.js), with the sun at that stage's height, not
// for the blend step SCENE.time is on in between (drawTerrain tints the difference)
function asTerrainTime(f){ const T=terrainTime||SCENE.time, keepT=SCENE.time, keepY=SUN.y; SCENE.time=T; SUN.y=sunY(T); try{ return f(); } finally{ SCENE.time=keepT; SUN.y=keepY; } }
function paintTerrain(){ asTerrainTime(paintTerrainNow); }
function paintTerrainNow(){
  const px=dpr*scale, cw=Math.round((TILE_W+2*TILE_M)*px), ch=Math.round(worldH*px);
  const ckey=terrainSeed+':'+worldH.toFixed(1), key=ckey+':'+cw+'x'+ch;
  let a=dirtyA, b=dirtyB;
  terrainTiles.length=Math.min(terrainTiles.length,MAP_K); soilTiles.length=Math.min(soilTiles.length,MAP_K); // a smaller map than the last
  if(ckey!==soilCKey){ soilCKey=ckey; a=-Infinity; b=Infinity; } // a new map: every tile is painted afresh below, its soil with it
  soilKey=key; terrainCKey=ckey;
  if(geoDirty){ buildGeo(geoA,geoB); geoDirty=false; geoA=Infinity; geoB=-Infinity; }
  const [v0,v1]=viewSpan(); let painted=false, next=-1, nextD=Infinity;
  const fresh=i=>{ const S=terrainTile(soilTiles,i,cw,ch,px), T=terrainTile(terrainTiles,i,cw,ch,px); paintSoilTile(S,soilArea());
    T.key=key; T.ckey=ckey; T.stale=false; paintTile(T,S); };
  for(let i=0;i<MAP_K;i++){ const T=terrainTiles[i], c0=i*TILE_W, seen=c0<=v1+STALE_PAD&&c0+TILE_W>=v0-STALE_PAD;
    const near=()=>{ const d=Math.abs(c0+TILE_W/2-cam.x)+(seen?0:WORLD_W); if(d<nextD){ nextD=d; next=i; } };
    if(!T||T.ckey!==ckey){ if(seen){ fresh(i); painted=true; } else near(); continue; }
    const hit=T.x0<=b&&T.x0+T.w>=a, old=T.key!==key;
    if(T.stale&&!old&&seen&&hit){ T.stale=false; paintTile(T,soilTiles[i]); painted=true; continue; }
    if(hit) paintTile(T,soilTiles[i],a,b);
    if(T.stale||old) near(); }
  if(next>=0&&!painted){ const T=terrainTiles[next];
    if(!T||T.ckey!==ckey) fresh(next);
    else if(T.key!==key){ const S=terrainTile([],next,cw,ch,px), N=terrainTile([],next,cw,ch,px); paintSoilTile(S,soilArea());
      N.key=key; N.ckey=ckey; N.stale=false; paintTile(N,S);
      T.cv.width=T.cv.height=0; if(soilTiles[next]) soilTiles[next].cv.width=soilTiles[next].cv.height=0; // the old ones given up now, not when collected (GPU memory: loading.js)
      soilTiles[next]=S; terrainTiles[next]=N; }
    else { T.stale=false; paintTile(T,soilTiles[next]); } }
  dirtyA=Infinity; dirtyB=-Infinity; terrainDirty=false;
  for(let i=0;i<MAP_K;i++){ const T=terrainTiles[i]; if(!T||T.ckey!==ckey||T.stale||T.key!==key){ terrainDirty=true; break; } }
}

/* ---------- outline ---------- */
// The ground's outline, rebuilt before each repaint. A run's top joins the top of a run in the next column when they overlap
// and each is the other's highest such neighbour; chains of joined tops are the surfaces (geo.tops). The same with the lowest
// neighbours gives the undersides (geo.bots, of runs with a bottom). Where a surface stops short of the world's edge, a side
// closes the outline (geo.sides, x, y0, y1 flat): down the run's whole height at a tip, or across to the run above where a
// cave or a hole starts or ends. Each chain: a..b (its first and last x), y[x-a], and for surfaces the debris p, the top as
// generated t0, the sun steps L and the stretches of each kind of surface (runs, as surfaceRuns gave them). w: the world it is for
let geo={tops:[],bots:[],sides:[],w:0};
function overUp(c,t,b){ for(let k=0;k<c.length;k+=RS) if(c[k]<b&&t<c[k+1]) return k; return -1; } // highest run in c overlapping t..b
function overDn(c,t,b){ for(let k=c.length-RS;k>=0;k-=RS) if(c[k]<b&&t<c[k+1]) return k; return -1; } // lowest
// Whether run k of column x carries on the top (or bottom) chain of a run in the column before it depends on those two columns
// alone, and the sides at x on x and its neighbours, so the outline over columns a..b (a blast's) can be redone on its own: every
// chain clear of them is kept, one crossing into them is cut at their edges, the columns between are walked as a whole build
// walks them, continuing the cut-off left parts, and the right parts are joined back on where their runs still meet. The
// outcome is the whole build's, chain for chain. The whole world (no range, or a new one) is walked from the start
function buildGeo(a=-Infinity,b=Infinity){
  const W=WORLD_W, ra=Math.max(0,Math.floor(a)), rb=Math.min(W-1,Math.ceil(b)), part=geo.w===W&&(ra>0||rb<W-1)&&ra<=rb;
  const finT=C=>{ C.b=C.a+C.y.length-1; C.y=Float32Array.from(C.y); C.p=Float32Array.from(C.p); C.t0=Float32Array.from(C.t0); C.L=chainSun(C); C.runs=[0,1,2].map(k=>surfaceRuns(C,k)); };
  const finB=C=>{ C.b=C.a+C.y.length-1; C.y=Float32Array.from(C.y); };
  if(!part){ const tops=[], bots=[], sides=[]; geoRun(0,W-1,[],[],tops,bots); tops.forEach(finT); bots.forEach(finB);
    for(let x=0;x<W;x++) sidesAt(x,sides); geo={tops,bots,sides,w:W}; return; }
  // the chains clear of ra..rb, and the parts outside it of those reaching in: lt, lb end at ra-1 (by their last height, a column's
  // runs each having their own), rt, rb end at rb+1 (by their first). All as plain arrays again, to grow
  const keepT=[], keepB=[], lt=new Map(), lb=new Map(), rt=new Map(), rbm=new Map(), newT=[], newB=[];
  const slice=(C,s,e,top)=>{ const o={a:C.a+s, y:Array.from(C.y.subarray(s,e+1))}; if(top){ o.p=Array.from(C.p.subarray(s,e+1)); o.t0=Array.from(C.t0.subarray(s,e+1)); } return o; };
  const cut=(list,keep,L,R,top)=>{ for(const C of list){
    if(C.b<ra-1||C.a>rb+1){ keep.push(C); continue; }
    if(C.a<=ra-1){ const P=slice(C,0,ra-1-C.a,top); L.set(P.y[P.y.length-1],P); }
    if(C.b>=rb+1){ const P=slice(C,rb+1-C.a,C.b-C.a,top); R.set(P.y[0],P); } } };
  cut(geo.tops,keepT,lt,rt,true); cut(geo.bots,keepB,lb,rbm,false);
  // the chains column ra-1's runs are on, to carry on from
  const pT=[], pB=[]; if(ra>0){ const c=cols[ra-1]; for(let k=0;k<c.length;k+=RS){ pT[k/RS]=lt.get(c[k]); if(!pT[k/RS]) return buildGeo(); if(c[k+1]<Infinity){ pB[k/RS]=lb.get(c[k+1]); if(!pB[k/RS]) return buildGeo(); } } }
  const [cT,cB]=geoRun(ra,rb,pT,pB,newT,newB);
  // column rb+1's runs join back onto column rb's chains where the two still meet, as the walk would have joined them
  if(rb<W-1){ const c=cols[rb+1], p=cols[rb], grow=(T,P,top)=>{ for(let i=0;i<P.y.length;i++){ T.y.push(P.y[i]); if(top){ T.p.push(P.p[i]); T.t0.push(P.t0[i]); } } };
    for(let k=0;k<c.length;k+=RS){ const t=c[k], b=c[k+1], R=rt.get(t); if(!R) return buildGeo();
      let it=overUp(p,t,b); if(it>=0&&overUp(c,p[it],p[it+1])!==k) it=-1;
      if(it>=0){ grow(cT[it/RS],R,true); rt.delete(t); }
      if(b<Infinity){ const RB=rbm.get(b); if(!RB) return buildGeo(); let ib=overDn(p,t,b); if(ib>=0&&overDn(c,p[ib],p[ib+1])!==k) ib=-1;
        const B=ib>=0?cB[ib/RS]:null; if(B){ grow(B,RB,false); rbm.delete(b); } } } }
  const tops=keepT.concat([...lt.values()],[...rt.values()],newT), bots=keepB.concat([...lb.values()],[...rbm.values()],newB), byA=(u,v)=>u.a-v.a||u.y[0]-v.y[0];
  for(const C of lt.values()) finT(C); for(const C of rt.values()) finT(C); newT.forEach(finT);
  for(const C of lb.values()) finB(C); for(const C of rbm.values()) finB(C); newB.forEach(finB);
  tops.sort(byA); bots.sort(byA); // the order a whole build gives: by first column, then top down
  const sides=[]; for(let i=0;i<geo.sides.length;i+=3){ const x=geo.sides[i]; if(x<ra-1||x>rb+1) sides.push(x,geo.sides[i+1],geo.sides[i+2]); }
  for(let x=Math.max(0,ra-1);x<=Math.min(W-1,rb+1);x++) sidesAt(x,sides);
  geo={tops,bots,sides,w:W};
}
// walks columns x0..x1 joining each run onto the chain of the run before it that it carries on (pT, pB: the chains column x0-1's
// runs are on, by run), starting new chains into tops and bots; gives back column x1's
function geoRun(x0,x1,pT,pB,tops,bots){
  for(let x=x0;x<=x1;x++){
    const c=cols[x], p=x?cols[x-1]:null, cT=[], cB=[];
    for(let k=0;k<c.length;k+=RS){
      const t=c[k], b=c[k+1];
      let it=-1, ib=-1;
      if(p){ it=overUp(p,t,b); if(it>=0&&overUp(c,p[it],p[it+1])!==k) it=-1;
        ib=overDn(p,t,b); if(ib>=0&&overDn(c,p[ib],p[ib+1])!==k) ib=-1; }
      let T=it>=0?pT[it/RS]:null;
      if(!T){ T={a:x,y:[],p:[],t0:[]}; tops.push(T); }
      T.y.push(t); T.p.push(c[k+2]); T.t0.push(c[k+3]); cT[k/RS]=T;
      if(b<Infinity){ let B=ib>=0?pB[ib/RS]:null; if(!B){ B={a:x,y:[]}; bots.push(B); } B.y.push(b); cB[k/RS]=B; }
    }
    pT=cT; pB=cB;
  }
  return [pT,pB];
}
// the sides at column x: where one of its runs starts a surface (nothing it carries on in the column before), down the run's
// whole height at a tip, or across to the run above where a cave or a hole starts; and the same where a run ends one (nothing
// carries it on in the column after)
function sidesAt(x,out){
  const c=cols[x], deep=worldH+10, p=x?cols[x-1]:null, d=x<WORLD_W-1?cols[x+1]:null;
  if(p) for(let k=0;k<c.length;k+=RS){ const it=overUp(p,c[k],c[k+1]); if(it>=0&&overUp(c,p[it],p[it+1])===k) continue;
    if(it<0) out.push(x,c[k],Math.min(c[k+1],deep)); else if(k) out.push(x,c[k-RS+1],c[k]); }
  if(d) for(let i=0;i<c.length;i+=RS){ const k=overUp(d,c[i],c[i+1]); if(k>=0&&overUp(c,d[k],d[k+1])===i) continue;
    if(k<0) out.push(x,c[i],Math.min(c[i+1],deep)); else if(i) out.push(x,c[i-RS+1],c[i]); }
}
// the ground's solid shape over columns a..b, for filling or clipping. Where neighbouring columns each hold one run and the two
// overlap (nearly everywhere), one strip follows the top along and the bottom back; elsewhere a quad joins each pair of
// overlapping runs (they overlap each other where runs fork or join, which a nonzero fill doesn't mind). Ground reaching
// down forever stops just below the world
function fillPath(a,b){
  const P=new Path2D(), deep=worldH+10; let top=null, bot=null;
  const flush=()=>{ if(!top) return; P.moveTo(top[0],top[1]); for(let i=2;i<top.length;i+=2) P.lineTo(top[i],top[i+1]); for(let i=bot.length-2;i>=0;i-=2) P.lineTo(bot[i],bot[i+1]); P.closePath(); top=bot=null; };
  for(let x=a;x<=b;x++){ const c=cols[x], d=x<WORLD_W-1?cols[x+1]:null;
    if(d&&c.length===RS&&d.length===RS&&d[0]<c[1]&&c[0]<d[1]){ if(!top){ top=[x,c[0]]; bot=[x,Math.min(c[1],deep)]; } top.push(x+1,d[0]); bot.push(x+1,Math.min(d[1],deep)); continue; }
    flush();
    for(let i=0;i<c.length;i+=RS){ const t=c[i], bt=Math.min(c[i+1],deep);
      if(!d){ P.rect(x,t,1,bt-t); continue; } // the last column: out to the world's edge
      for(let j=0;j<d.length;j+=RS) if(d[j]<c[i+1]&&c[i]<d[j+1]){ P.moveTo(x,t); P.lineTo(x+1,d[j]); P.lineTo(x+1,Math.min(d[j+1],deep)); P.lineTo(x,bt); P.closePath(); } } }
  flush();
  return P;
}
// the surfaces over a..b as one path, dy below them (the blast light's lip)
function topsPath(a,b,dy=0){
  const P=new Path2D();
  for(const C of geo.tops){ const s=Math.max(a,C.a), e=Math.min(b,C.b); if(s>e) continue;
    P.moveTo(s,C.y[s-C.a]+dy); for(let x=s+1;x<=e;x++) P.lineTo(x,C.y[x-C.a]+dy); }
  return P;
}
// the chain being painted, and its height, debris and sun step at x (held to its ends)
let CH=null;
const cy=x=>CH.y[clamp(x,CH.a,CH.b)-CH.a], cp=x=>CH.p[clamp(x,CH.a,CH.b)-CH.a], cL=x=>CH.L[clamp(x,CH.a,CH.b)-CH.a];

// points along x at irregular steps, fixed for the whole world so repainting part of it never shifts them. Laid out again for
// each map (genTerrain), as far as its width reaches
function xLattice(x0,step){ const a=[]; for(let x=x0;x<WORLD_W;x+=step(x)) a.push(x); return a; }
let DRIP_X, CLOD_X, FLECK_X, TOOTH_X, ROOT_X;
function buildLattices(){ DRIP_X=xLattice(6,x=>17+((x*7)%11)); CLOD_X=xLattice(5,x=>9+(x*13)%9); FLECK_X=xLattice(1,x=>3+(x*7)%4); TOOTH_X=xLattice(9,x=>19+((x*7)%17)); ROOT_X=xLattice(13,x=>31+((x*11)%23)); }
buildLattices();
function firstAt(A,v){ let l=0,h=A.length; while(l<h){ const m=(l+h)>>1; if(A[m]<v) l=m+1; else h=m; } return l; } // first index with A[i]>=v
// what hangs under floating ground in each biome: rock teeth in the soil's colours, icicles, crystals
function toothTones(B){ return B===BIOMES.snow?{hi:'#ffffff',mid:'#d7eaf8',lo:'#9dbcdc'}:B.crystal?B.crystal:{hi:B.soil.mid,mid:B.soil.deep,lo:mixHex(B.soil.deep,'#10121e',0.35)}; }
// Repaints world x da..db of the tile (all of it by default). Only those canvas columns, on whole device pixels, are cleared and
// drawn; what is drawn is everything that reaches into them (TILE_M covers the widest stroke and taper), on the same even-x
// lattice as a whole repaint, so the new strip meets the pixels either side of it seamlessly.
function paintTile(T,S,da=-Infinity,db=Infinity){
  if(da===-Infinity&&db===Infinity) T.time=SCENE.time; // (the stage it is painted at: asTerrainTime has it in SCENE.time)
  const c=T.cv.getContext('2d'), px=T.px, L0=Math.max(0,Math.ceil(T.x0/2)*2), H0=Math.min(WORLD_W-2,Math.floor((T.x0+T.w)/2)*2);
  const p0=Math.max(0,Math.floor((da-T.x0)*px)), p1=Math.min(T.cv.width,Math.ceil((db-T.x0)*px)); if(p1<=p0) return;
  const lo=Math.max(L0,Math.floor((T.x0+p0/px-TILE_M)/2)*2), hi=Math.min(H0,Math.ceil((T.x0+p1/px+TILE_M)/2)*2);
  const from=C=>{ const a=Math.max(C.a,L0-2); return a+Math.max(0,(lo-2-a)&~1); }; // where a whole repaint's stroke along C would pass lo-2
  c.setTransform(1,0,0,1,0,0); c.clearRect(p0,0,p1-p0,T.cv.height); c.save(); c.beginPath(); c.rect(p0,0,p1-p0,T.cv.height); c.clip();
  c.setTransform(px,0,0,px,-T.x0*px,0);
  const cut=R=>R.filter(([a,b])=>b>=lo&&a<=hi).map(([a,b])=>[Math.max(a,lo),Math.min(b,hi)]); // this tile's share of each run
  const B=SCENE.biome, T0=SCENE.time, ink=inkColor();
  const tops=geo.tops.filter(C=>C.b>=lo-2&&C.a<=hi+2), bots=geo.bots.filter(C=>C.b>=lo-2&&C.a<=hi+2);
  caveWalls(c,lo-2,hi+2,B.soil);
  c.save(); c.clip(fillPath(Math.max(0,(lo>L0?lo:Math.floor(T.x0))-1),Math.min(WORLD_W-1,(hi<H0?hi:Math.ceil(T.x0+T.w))+1)));
  c.drawImage(S.cv,S.x0,0,S.w,S.h);
  c.lineJoin='round'; c.lineCap='round';
  // sunlit and shaded slopes: cel steps along the surface (L), a cool band under slopes turned from the sun, faint by moonlight
  const nt=T0.nt??(T0.moon?0.4:1), P=B.soil, shade=mixHex(P.deep,'#1c2350',0.4), lit=(a,k)=>mixHex(a,'#fff4d6',k);
  const band=(a,b)=>{ c.fillStyle=shade; c.globalAlpha=0.36*nt; shadeSteps(c,a,b,-1,22); shadeSteps(c,a,b,-2,12); c.globalAlpha=1; };
  // undersides: a band of deep soil going darker toward the edge, in the shade whatever the sun does
  for(const C of bots){ CH=C; const a=from(C), b=Math.min(C.b,hi+2); if(a>b) continue;
    c.strokeStyle=P.deep; c.lineWidth=26; strokeSurface(c,a,b); c.globalAlpha=0.55; c.strokeStyle=shade; c.lineWidth=12; strokeSurface(c,a,b); c.globalAlpha=1; }
  // freshly dug ground gets a dark rim; untouched ground keeps its top layer, in flat bands, with drips
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[1])){ band(a,b); c.strokeStyle=P.deep; c.lineWidth=7; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.strokeStyle=mixHex(P.base,P.speckLight,0.5); c.lineWidth=4; strokeSteps(c,a,b,1);
    c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.8),0.2); c.lineWidth=2; strokeSteps(c,a,b,2); c.globalAlpha=1; c.lineCap='round'; } }
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[0])){
    c.globalAlpha=0.45; c.strokeStyle=P.deep; c.lineWidth=24; strokeSurface(c,a,b); c.globalAlpha=1;
    band(a,b);
    c.strokeStyle=B.cap.lo; c.lineWidth=16; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.mid; c.lineWidth=11; strokeSurface(c,a,b);
    c.strokeStyle=B.cap.hi; c.lineWidth=4; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt;
    c.lineWidth=11; c.strokeStyle=mixHex(B.cap.mid,B.cap.lo,0.45); strokeSteps(c,a,b,-2);
    c.lineWidth=4; c.strokeStyle=mixHex(B.cap.hi,B.cap.mid,0.65); strokeSteps(c,a,b,-1);
    c.lineWidth=10; c.strokeStyle=lit(B.cap.hi,0.15); strokeSteps(c,a,b,1);
    c.lineWidth=4; c.strokeStyle=lit(B.cap.hi,0.5); strokeSteps(c,a,b,2);
    c.globalAlpha=1; c.lineCap='round';
    c.fillStyle=B.cap.lo;
    for(let j=firstAt(DRIP_X,a+6);DRIP_X[j]<b-6;j++){ const x=DRIP_X[j], r=2+((x*13)%3); c.beginPath(); c.arc(x,cy(x)+7,r,0,Math.PI); c.fill(); }
  } }
  // loose debris: turned soil down to the old surface it sits on, lit along the top, flecked lighter. The top layer it
  // buried is wiped back to bare soil, deeper where the heap is thicker, so it dives under the heap instead of riding over it.
  const loose=[];
  for(const C of tops){ CH=C; for(const [a,b] of cut(C.runs[2])){ loose.push([C,a,b]);
    c.save(); c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)-2); for(let x=b;x>=a;x-=2) c.lineTo(x,cy(x)+cp(x)+Math.min(14,cp(x)*4)); c.closePath();
    c.clip(); c.drawImage(S.cv,S.x0,0,S.w,S.h); c.restore();
    c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)-2); for(let x=b;x>=a;x-=2) c.lineTo(x,cy(x)+cp(x)); c.closePath();
    c.fillStyle=mixHex(P.base,P.mid,0.4); c.fill();
    c.strokeStyle=P.deep; c.lineWidth=2.2; c.beginPath(); for(let x=a;x<=b;x+=2) c.lineTo(x,cy(x)+cp(x)); c.stroke();
    band(a,b);
    c.strokeStyle=mixHex(P.base,P.speckLight,0.45); c.lineWidth=5; strokeSurface(c,a,b);
    c.lineCap='butt'; c.globalAlpha=nt; c.lineWidth=5; c.strokeStyle=mixHex(P.base,P.mid,0.4); strokeSteps(c,a,b,-1);
    c.lineWidth=8; c.strokeStyle=mixHex(P.base,P.speckLight,0.45); strokeSteps(c,a,b,1);
    c.lineWidth=4; c.strokeStyle=lit(mixHex(P.base,P.speckLight,0.75),0.2); strokeSteps(c,a,b,2); c.globalAlpha=1; c.lineCap='round';
    for(let j=firstAt(FLECK_X,a+1);FLECK_X[j]<b;j++){ const x=FLECK_X[j], p=cp(x); if(p<3) continue;
      c.fillStyle=(x*5)%3?P.speckLight:P.deep; c.beginPath(); c.arc(x,cy(x)+2.5+(p-3.5)*(((x*37)%10)/10),0.7+((x*11)%5)*0.2,0,7); c.fill(); }
  } }
  // time-of-day wash so the ground sits in the backdrop's light
  if(T0.fg){ c.globalCompositeOperation='multiply'; c.fillStyle=T0.fg; c.fillRect(T.x0,0,T.w,worldH); c.globalCompositeOperation='source-over'; }
  c.restore();
  // what hangs under floating ground: rock teeth (icicles on snow, crystals in slate), and roots under grassland. Placed by x,
  // on the flatter stretches of an underside, away from its ends
  const TT=toothTones(B), tw=T0.fg?(h=>fgColor(h)):(h=>h);
  for(const C of bots){ CH=C; const a=Math.max(C.a+8,lo-24), b=Math.min(C.b-8,hi+24);
    if(B===BIOMES.grass){ c.strokeStyle=tw('#6b4a2e'); c.lineCap='round';
      for(let j=firstAt(ROOT_X,a);ROOT_X[j]<=b;j++){ const x=ROOT_X[j], y=cy(x)-1, h=12+((x*7)%15), s=((x*3)%2)?1:-1;
        c.lineWidth=OW*1.6; c.strokeStyle=ink; c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x+s*5,y+h*0.35,x-s*4,y+h*0.65,x+s*3,y+h); c.stroke();
        c.lineWidth=1.3; c.strokeStyle=tw('#8a6440'); c.stroke(); } }
    for(let j=firstAt(TOOTH_X,a);TOOTH_X[j]<=b;j++){ const x=TOOTH_X[j], w=3+((x*5)%3), l=cy(x-w), r=cy(x+w);
      if(Math.abs(l-r)>7) continue; // too steep a stretch to hang from
      const len=(B.crystal?7:5)+((x*13)%9)*(B===BIOMES.snow?1.3:1), tip=[x+((x%3)-1)*1.5,Math.max(l,r)+len];
      c.beginPath(); c.moveTo(x-w,l-1); c.lineTo(tip[0],tip[1]); c.lineTo(x+w,r-1); c.closePath();
      c.lineJoin='round'; c.lineWidth=OW*1.4; c.strokeStyle=ink; c.stroke(); c.fillStyle=tw(TT.mid); c.fill();
      c.fillStyle=tw(TT.hi); c.beginPath(); c.moveTo(x-w*0.6,Math.min(l,r)); c.lineTo(tip[0]-0.3,tip[1]-len*0.35); c.lineTo(x-w*0.1,Math.min(l,r)); c.closePath(); c.fill(); }
  }
  // the ink outline: surfaces, undersides and the sides between them
  c.strokeStyle=ink; c.lineWidth=OW*2; c.lineJoin='round';
  for(const C of tops){ CH=C; const a=from(C), b=Math.min(C.b,hi+2); if(a<=b) strokeSurface(c,a,b,true); }
  for(const C of bots){ CH=C; const a=from(C), b=Math.min(C.b,hi+2); if(a<=b) strokeSurface(c,a,b,true); }
  c.beginPath(); for(let i=0;i<geo.sides.length;i+=3){ const x=geo.sides[i]; if(x<lo-4||x>hi+4) continue; c.moveTo(x,geo.sides[i+1]); c.lineTo(x,geo.sides[i+2]); } c.stroke();
  // clods resting on the loose heaps, placed by x so repaints don't shuffle them
  c.lineWidth=OW*1.2; const cc=B.chunks.map(fgColor);
  for(const [C,a,b] of loose){ CH=C; for(let j=firstAt(CLOD_X,a+5);CLOD_X[j]<b-4;j++){ const x=CLOD_X[j]; if(cp(x)<3||Math.abs(cy(x+3)-cy(x-3))>7) continue; // none on steep walls
    const k=2+((x*11)%5)*0.4, r=x*2.3, ux=Math.cos(r)*k, uy=Math.sin(r)*k, y=cy(x)-k*0.35;
    const A=[x-ux+uy*0.6,y-uy-ux*0.6], Bq=[x+ux*0.8+uy*0.8,y+uy*0.8-ux*0.8];
    c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x+ux-uy*0.5,y+uy+ux*0.5); c.lineTo(x-ux*0.5-uy*0.7,y-uy*0.5+ux*0.7); c.closePath();
    c.fillStyle=cc[(x*7)%3]; c.stroke(); c.fill();
    c.fillStyle='rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(A[0],A[1]); c.lineTo(Bq[0],Bq[1]); c.lineTo(x,y); c.fill(); } }
  c.restore();
}
// draws the cached terrain for world x xa..xb onto c (already in world space). Each tile gives only its own core, clipped
// at seams snapped to whole device pixels so no background shows through a half-covered column. (A clip, not a source
// rect: some browsers copy the source rect out of the tile every frame.)
// A tile painted at one stage of the day (T.time) while the blend is on another step: the step's wash is laid on here instead of
// repainting, a multiply by the step's share of the stage's (which is what the tile holds), over the ground's own shape as the
// repaint would, so a blend repaints the tiles once, not at every step. The blend's stage is picked so the share never passes 1
// (tickDay, scene.js); on a tile from the other stage it would, so it is held at 1: that tile shows its own stage for the frame
// or two until its repaint
let tintVer=-1; const tintBy={};
function terrainTint(T){
  if(tintVer!==dayVer){ tintVer=dayVer; for(const k in tintBy) delete tintBy[k]; }
  const L=T.time?T.time.label:''; if(L in tintBy) return tintBy[L];
  const f=SCENE.time.fg, g=T.time&&T.time.fg, ch=(h,i)=>h?parseInt(h.slice(i,i+2),16):255; let white=true;
  const v=[1,3,5].map(i=>{ const m=Math.min(255,Math.round(255*ch(f,i)/Math.max(1,ch(g,i)))); if(m<255) white=false; return m; });
  return tintBy[L]=white?null:`rgb(${v.join(',')})`;
}
// the bytes the terrain's canvases take, tiles and soil (for the memory budget, loading.js)
function terrainBytes(){ let b=0; for(const L of [terrainTiles,soilTiles]) for(const T of L) if(T) b+=T.cv.width*T.cv.height*4; return b; }
function drawTerrain(c,xa=0,xb=WORLD_W){
  const M=c.getTransform(), snap=x=>(Math.round(M.a*x+M.e)-M.e)/M.a, n=terrainTiles.length;
  terrainTiles.forEach((T,i)=>{ if(T.ckey!==terrainCKey) return; const c0=i*TILE_W, c1=c0+TILE_W; if(c1<xa||c0>xb) return; // (another map's: nothing yet)
    const a=i?snap(c0):T.x0, b=i<n-1?snap(c1):T.x0+T.w, tint=terrainTint(T); c.save(); c.beginPath(); c.rect(a,-1,b-a,T.h+2); c.clip();
    c.drawImage(T.cv,T.x0,0,T.w,T.h);
    if(tint){ c.clip(fillPath(clamp(Math.floor(Math.max(a,xa))-1,0,WORLD_W-1),clamp(Math.ceil(Math.min(b,xb))+1,0,WORLD_W-1))); c.globalCompositeOperation='multiply'; c.fillStyle=tint; c.fillRect(a,-1,b-a,T.h+2); }
    c.restore(); });
}
// the x ranges (even x) along surface C of one kind of surface: 0 as generated, 1 dug below it (or opened up by a blast), 2 covered in loose debris
function surfaceRuns(C,kind){
  const out=[]; let s=-1, a=Math.ceil(C.a/2)*2, b=Math.min(WORLD_W-2,Math.floor(C.b/2)*2);
  for(let x=a;x<=b;x+=2){ const i=x-C.a, ok=(C.p[i]>0.8?2:!(C.y[i]-C.t0[i]<1.5)?1:0)===kind; if(ok&&s<0) s=x; if(!ok&&s>=0){ out.push([s,x]); s=-1; } }
  if(s>=0) out.push([s,b]); return out;
}
// how squarely each point of surface C faces the sun, in cel steps -2..2. The light comes from the sun's side (as on the
// vehicles), flatter the lower the sun sits; steep faces run a little darker.
function chainSun(C){
  const n=C.y.length, L=new Int8Array(n), hk=clamp(SUN.y/worldH*2.4,0.4,0.9), vk=-Math.sqrt(1-hk*hk);
  for(let i=0;i<n;i++){ const a=Math.max(0,i-6), b=Math.min(n-1,i+6), dy=C.y[b]-C.y[a], ln=Math.hypot(b-a,dy)||1, x=C.a+i;
    const d=dy/ln*clamp((SUN.x-x)/90,-1,1)*hk+(1-(b-a)/ln)*vk*0.3;
    L[i]=d>0.32?2:d>0.1?1:d<-0.32?-2:d<-0.1?-1:0; }
  return L;
}
// strokes the stretches of the chain's a..b whose step is at least k (at most k if k<0)
function strokeSteps(c,a,b,k){
  c.beginPath(); let on=false;
  for(let x=a;x<=b;x+=2){ const ok=k>0?cL(x)>=k:cL(x)<=k;
    if(ok){ if(on) c.lineTo(x,cy(x)); else { const x0=Math.max(a,x-1); c.moveTo(x0,cy(x0)); c.lineTo(x,cy(x)); on=true; } }
    else if(on){ c.lineTo(x-1,cy(x-1)); on=false; } }
  c.stroke();
}
// fills a band d deep under the stretches of the chain's a..b whose step is at most k (k<0), tapering off at their ends
function shadeSteps(c,a,b,k,d){
  for(let x=a;x<=b;x+=2){ if(cL(x)>k) continue; let e=x; while(e+2<=b&&cL(e+2)<=k) e+=2;
    if(e-x<8){ x=e; continue; } // too short to read as a shadow
    c.beginPath(); for(let i=x;i<=e;i+=2) c.lineTo(i,cy(i)-2); for(let i=e;i>=x;i-=2) c.lineTo(i,cy(i)+d*Math.min(1,(i-x+2)/14,(e-i+2)/14)); c.fill(); x=e; }
}
// strokes the chain from a to b every 2 (every 1 for the outline, whole, so its ends meet the sides)
function strokeSurface(c,a,b,whole){ c.beginPath(); const st=whole?1:2; for(let x=a;x<=b;x+=st){ if(x===a) c.moveTo(x,cy(x)); else c.lineTo(x,cy(x)); } if(whole&&(b-a)%st) c.lineTo(b,cy(b)); c.stroke(); }
