// Computer opponent: picks a weapon, simulates shots and brackets its aim like a person would
'use strict';

// Planning simulates up to ~180 shots. Run in one go that froze the page for a third of a second,
// so planAI is a generator that the match loop advances a few milliseconds per frame during the turn banner.
const AI_BUDGET_MS=3;
let planner=null;
function startAI(p){ planner=p.isAI&&!p.remote?planAI(p):null; } // (remote: its own device thinks for it: sync.js)
function thinkAI(){
  if(!planner||players[cur].shove) return; // (it plans from where it stops: a Snowmobile's glide, or a knock, carries it on first)
  const end=performance.now()+AI_BUDGET_MS;
  for(;;){
    const r=planner.next();
    if(r.done){ ai=r.value; planner=null; return; }
    if(performance.now()>=end) return;
  }
}

// where the picked weapon's main shell does its work: where it lands (after rolling or digging in), where the airstrike's flare
// plants, or where the thunderhead's first bolt comes down. Splits are ignored: the middle bomblet falls where the shell would.
// Weather events fly in it too (advance); charged: the shell crossed lightning on the way, and brings a bolt down where it lands.
// A shell stops on the first vehicle in its way, as in flight (its own once clear of the barrel, unless it's the frog leaping):
// hit is that vehicle. splash: its blast's reach
function simulate(p,ang,pw,w){
  const save=p.angle; p.angle=ang; const pr=spawn(p,pw); p.angle=save; pr.splits=0;
  return flySim(p,pr,w,players.filter(q=>q.hp>0&&!q.sunk));
}
// flies shell pr (fired by p) through wind w until it does its work, among vehicles vs. kind: 'split' where a splitting shell
// comes apart (only when its splits are left on), 'call' for an airstrike's flare
// A stink cloud reaches past its blast (spread: its half width, plus a turn's drift), as do a gust (downwind) and Chain Lightning's
// jumps; a Snap Shot says how far along its reach it did its work (peak, 0..1: it hits hardest at 1); Ball Lightning lists the
// vehicles it arcs to on the way (arcs). A Twister and Flame Breath go on past the first vehicle they reach, catching every one in their
// way: caught lists them all (a Twister's hit is the first it reaches; Flame Breath ends where its flame does)
function flySim(p,pr,w,vs){
  const arcs=[], caught=[], spread=pr.arm.lava?(pr.lavaW??pr.arm.lava.w)/2+60:pr.arm.cave?pr.arm.cave/2:pr.arm.stink?pr.arm.stink.w/2+STINK_DRIFT*10:pr.arm.gust?pr.splash*BLAST_K*Math.abs(w)*GUST_DOWN:pr.arm.chain?arcReach(w,w)*CHAIN_K:0;
  const at=o=>({...o,charged:!!pr.charged,splash:pr.splash,spread,peak:pr.arm.peak?pr.dist/pr.reach:undefined,dist:pr.dist,arcs,caught});
  let twHit=null; // (a Twister's first vehicle: it goes on to the end of its run for the rest)
  for(let i=0;i<1500;i++){
    const r=advance(pr,w);
    if(pr.arm.arc&&r==='fly') for(const q of vs) if(q!==p&&!arcs.includes(q)&&inArc(pr.x,pr.y,q,w)) arcs.push(q);
    if(pr.breath){ for(const q of vs) if(q!==p&&!caught.includes(q)&&breathReaches(pr,q)>=0) caught.push(q); // everything the cone burns (dragon.js)
      if(r==='out') return at({x:pr.x,y:pr.y}); continue; }
    if(r==='out'||r==='gone') return twHit?at(twHit):null;
    if(r==='split') return at({x:pr.x,y:pr.y,kind:'split'});
    if(r==='hit'||r==='call'||r==='hatch') return at({x:pr.x,y:pr.y,kind:r});
    if(r==='zap') return at({x:pr.x,y:gSky(pr.x)});
    if(pr.tw){ for(const q of vs) if(q!==p&&!caught.includes(q)&&twisterCatches(pr,q)){ caught.push(q); if(!twHit) twHit={x:q.x,y:q.y-VEH_BOX[q.type].cy,hit:q}; } continue; } // a Twister: every vehicle on its run (yacht.js)
    if(pr.cloud||pr.dig||pr.cave||pr.dive) continue;
    if(pr.skipT>0) pr.skipT--;
    for(const q of vs){ if(q===p&&(pr.age<=OWN_AGE||pr.arm.leap||pr.arm.lunge||pr.arm.slide)||q===pr.skipQ&&pr.skipT>0) continue;
      const c=nearOnPath(pr,q.x,q.y-VEH_BOX[q.type].cy); if(!vehHit(q,c.x,c.y)) continue;
      if(pr.arm.cave&&!pr.cave){ const g=surfAt(c.x,c.y); if(g<Infinity){ pr.x=c.x; pr.y=g+2; startCave(pr); break; } } // a Cave-In tunnels on from under it (mole.js)
      if(pr.hopsLeft>0){ const b=VEH_BOX[q.type]; pr.x=c.x; pr.y=c.y; hopOff(pr,q.y-b.cy-b.ry); pr.skipQ=q; pr.skipT=24; break; } // a Water Bomb hops on off it, to burst further on (croc.js)
      if(pr.arm.twister){ pr.x=c.x; pr.y=c.y; startTwister(pr,w); break; } // a Twister striking a vehicle touches down under it and runs on (stepProjectiles)
      return at({...c,hit:q}); }
  }
  return twHit?at(twHit):null;
}
// everywhere one trigger pull does its work: each shell of a volley (pellets, a salvo, a swarm), each bomblet a split makes, a
// bouncer's two small bombs, and an airstrike's missiles (spread round the flare, as stepProjectiles drops them, less their jitter)
function simulateAll(p,ang,pw,w){
  const save=p.angle; p.angle=ang; const q=volleyOf(p,pw); p.angle=save;
  const vs=players.filter(o=>o.hp>0&&!o.sunk), out=[];
  for(const pr of q) pr.wait=0;
  for(let n=0;q.length&&n<40;n++){ const pr=q.pop(), l=flySim(p,pr,w,vs); if(!l) continue;
    if(l.kind==='split'){ q.push(...splitOf(pr)); continue; }
    out.push(l);
    if(pr.arm.burst&&!pr.small) q.push(...burstOf(pr));
    if(pr.arm.burr&&!pr.quill) q.push(...burrOf(pr)); // a Burr Bomb's ring of quills
    if(pr.arm.shards&&!pr.shard) q.push(...shardsOf(pr)); // an Icicle Lance's shards
    if(l.kind==='call'&&pr.arm.glacier){ out.push({x:pr.x,y:gSky(pr.x),splash:pr.splash,spread:GLACIER_W/2}); continue; } // Glacier Drop's block, and its wall
    if(l.kind==='call') for(let i=0;i<pr.arm.flare;i++){ const x=pr.x+(i-(pr.arm.flare-1)/2)*60; out.push({x,y:gSky(x),splash:pr.splash,spread:12}); } }
  return out;
}
// would a shot doing its work at l hurt p's own side: striking a teammate (or itself), or going off where its blast reaches
// one (with room for a long flight's bigger blast, a hull's width and l's own spread). A leaping frog lands there itself, so it doesn't count.
// selfOk: only its teammates count (a last resort, when every shot at the enemy would catch itself too)
function hurtsTeam(p,l,selfOk){
  if(l.hit&&l.hit.team===p.team&&!(selfOk&&l.hit===p)) return true; // (a direct hit on an enemy still blasts whoever stands beside it)
  if(l.arcs&&l.arcs.some(q=>q.team===p.team)) return true; // Ball Lightning arcing to a teammate (never its own Phoenix)
  if(l.caught&&l.caught.some(q=>q.team===p.team&&!(selfOk&&q===p))) return true; // a Twister's run or Flame Breath's cone catching a teammate
  const A=ARMS[p.type][p.wpn], R=(l.splash||0)*1.5+40+(l.spread||0), leap=!!(A.leap||A.dive||A.slide); // (Deep Dig's cave never hurts the bulldozer, nor a Carapace Run the Turtle)
  const Rp=A.stink?(l.splash||0)*1.5+40:R; // (a Skunk's own cloud never hurts it: for itself, only the burst counts. stink.js)
  return players.some(q=>q.team===p.team&&q.hp>0&&!((leap||selfOk)&&q===p)&&Math.hypot(q.x-l.x,q.y-VEH_BOX[q.type].cy-l.y)<(q===p?Rp:R));
}
// may the computer drive on in dir: not over a drop or into the hazard, not into a stink cloud it's clear of, and not right up to
// the enemy it's after (away: backing off from one too close to shoot at safely, until it's AI_CLOSE off; escape: getting out of a
// stink cloud, wherever its target is; hill: King of the Hill, making for the summit, wherever its target is). In King of the Hill it
// never drives out of the zone after an enemy, or away from one (koth.js)
const AI_CLOSE=500, AI_STINK_PAD=30, AI_BRAVE=0.35; // (AI_STINK_PAD: how far clear of a cloud's edge it keeps, or drives to get; AI_BRAVE: the share of its health it needs to drive for King of the Hill's zone through stink or lava)
function aiCanDrive(p,dir,away,escape,hill){
  const t=targetOf(p); if(t&&!escape&&!hill){ const d=Math.abs(t.x-p.x); if(away?d>=AI_CLOSE:d<AI_CLOSE) return false; }
  if(!escape&&!hill&&kothIn(p)&&!kothInX(p.x+dir*48)) return false;
  const drop=!(hill&&!hazardOn()); // (making for the hill over a map with no hazard, a drop into a crater is no harm: falls don't hurt)
  const brave=!escape&&hill&&p.hp>=VEH[p.type].hp*AI_BRAVE; // (and it drives through stink and lava on its way while it has the health for it)
  for(const d of [16,32,48]){ const g=restY(p,p.x+dir*d); if(!(g<Infinity)||drop&&g-p.y>d*0.9+6||hazardOn()&&g>hazardY()-30) return false;
    if(!escape&&!brave&&stinkAt(p,p.x+dir*d,g,AI_STINK_PAD)&&!stinkAt(p,p.x,p.y,AI_STINK_PAD)) return false;
    if(!escape&&!brave&&lavaAt(p,p.x+dir*d,g,AI_STINK_PAD)&&!lavaAt(p,p.x,p.y,AI_STINK_PAD)) return false; // (nor into lava: dragon.js)
    if(!escape&&mines.length&&mineAt(p,p.x+dir*d,g,AI_STINK_PAD)) return false; } // (nor onto a Frost Mine: snowmobile.js)
  return true;
}
// which weapon to take this turn: the ultimate about half the time once it's ready (most turns in Sudden Death, when every turn
// charges it), else the second weapon where it suits
const AI_ULT=0.55, AI_ULT_SD=0.85;
function pickArm(p){
  const tgt=targetOf(p), R=Math.random, uk=doubleOn?AI_ULT_SD:AI_ULT;
  if(VEH[p.type].form) return turtleArm(p,tgt); // the Turtle, either form (turtle.js)
  if(p.type==='croc'){ if(ultReady(p)&&lungeFor(p,tgt)!==null&&R()<Math.max(0.8,uk)) return 2; return !tgt.mud&&R()<0.3?1:0; } // the roll only when it can reach; mud now and then
  if(p.type==='dozer'&&ultReady(p)) return Math.abs(tgt.x-p.x)<420&&R()<Math.max(0.8,uk)?2:R()<0.2?1:0; // Deep Dig only with the target near (planAI checks it reaches)
  if(ultReady(p)&&R()<uk) return 2;
  if(p.type==='buggy') return Math.abs(tgt.x-p.x)<750&&R()<0.7?1:0; // the scattergun, when it can reach
  if(p.type==='mortar') return tgt.y-p.y>40&&R()<0.6?1:0; // the roller, when the target sits lower
  if(p.type==='drifter') return ledgeBeyond(p,tgt)&&R()<0.7||R()<0.12?1:0; // the anchor, mostly when it could drag the target over an edge into the hazard
  if(p.type==='frog') return p.snaredNow||Math.abs(tgt.x-p.x)<560&&R()<0.75?1:0; // the tongue when it can reach (or can't leap), else flop at it
  if(p.type==='skunk') return muskFor(p,tgt)!==null&&(Math.abs(tgt.x-p.x)<AI_CLOSE||R()<0.6)?1:0; // the musk when it reaches them (always when they're close) without catching a teammate, else a stink bomb
  if(p.type==='shrimp') return R()<0.3?1:0; // mostly the straight snap (with no clear line, its solve turns to the jets)
  if(p.type==='porcupine') return tgt.quills>=3&&R()<0.8||Math.abs(tgt.x-p.x)>1100||R()<0.2?1:0; // the burr to cash in quills, or past the volley's reach
  if(p.type==='beetle') return curlFor(p,tgt)!==null&&(Math.abs(tgt.x-p.x)<AI_CLOSE||tgt.y-p.y<-30||R()<0.5)?1:0; // the Shell Roll when it reaches (always when close, or uphill, where a dung ball won't roll to it)
  if(p.type==='thunderbird') return Math.abs(wind)>=4&&R()<0.6||R()<0.2?1:0; // ball lightning mostly in a good wind, whose arcs reach far
  if(p.type==='mole') return Math.abs(tgt.x-p.x)<1400&&R()<0.35?1:0; // rivets now and then, within their reach
  if(p.type==='dragon') return Math.hypot(tgt.x-p.x,tgt.y-p.y)<520&&R()<0.65?1:0; // its breath when the target is close
  if(p.type==='snowmobile') return Math.abs(tgt.x-p.x)<900&&R()<0.15?1:0; // a Frost Mine now and then, near enough to land it on the target
  if(p.type==='salamander') return !(tgt.ember>0)&&R()<0.4?1:0; // a Sticky Ember on one not burning already
  if(p.type==='halftrack') return Math.abs(tgt.x-p.x)<950&&R()<0.6?1:0; // the MG within its reach
  if(p.type==='yacht') return R()<0.35?1:0; // the Gust Ball now and then
  if(p.type==='dozer') return R()<0.2?1:0; // a berm now and then
  return R()<0.35?1:0;
}
// is there an edge past tgt, within a grapple anchor's drag (the way p shoots, stopping at a wall as the drag does), with nothing
// under it but the hazard? Falls don't hurt, so only a drop into the hazard is worth the drag
function ledgeBeyond(p,tgt){
  if(VEH[tgt.type].hover||!hazardOn()) return false;
  for(let d=5,y=tgt.y;d<=TOW_D;d+=5){ const g=restY(tgt,tgt.x+p.facing*d);
    if(!(g<Infinity)||g>hazardY()-30) return true;
    if(g<y-TOW_V*1.5) return false; y=g; }
  return false;
}
// would a Deep Dig ending at l leave the bulldozer on ground, clear of the hazard (not out the bottom of floating ground)?
function diveSafe(l){ const g=surfAt(l.x,l.y-4); return g<Infinity&&!(hazardOn()&&g>hazardY()-30); }
// would the frog be safe landing at l: ground under it, clear of the hazard, and no drop of more than 70 within 40 either side
function safeLand(l){
  const g=surfAt(l.x,l.y-6); if(!(g<Infinity)||hazardOn()&&g>hazardY()-30) return false;
  for(const d of [-40,-20,20,40]){ const s=surfAt(l.x+d,g-10); if(!(s<Infinity)||s-g>70) return false; }
  return true;
}
// the most charge it ever asks for: the bar wraps round to 0 as it reaches 100 (match.js), so a full 100 would never fire
const AI_PW=96;
// distances below are in world units, which grew with the square of the shot speed (core.js)
const AI_K=SHOT_K*SHOT_K;
// Which enemy: it keeps working on the one it shot at last while its misses are closing in and it hasn't moved; otherwise
// it tries the nearest three with a coarse solve and takes the one it can hit best, leaning toward the weaker and the last, toward one
// its element beats and away from one whose element beats it (AI_AFF: what a whole 1.0 of affinity is worth, in world units of miss).
// AI_REACH: a best miss wider than this means that enemy is out of reach from here; AI_HIT: close enough for its blast to tell
const AI_REACH=100*AI_K, AI_HIT=40*AI_K, AI_KEEP=12, AI_AFF=300*AI_K, AI_ZONE=900; // (AI_KEEP: the best shots it keeps from a solve, to fall back on when one isn't safe)
function* planAI(p){
  const rnd=(a,b)=>a+Math.random()*(b-a);
  // its aim range, from the hull like the player's, for the weapon it holds (Deep Dig aims down); a1: the highest aim it tries: 80, or
  // all of a range that reaches back over the top (the Drifter's, the Half-track's)
  let mn, mx, a1; const rng=()=>{ [mn,mx]=aimRange(p.type,ARMS[p.type][p.wpn]); a1=mx>90?mx:Math.min(mx,80); }; rng();
  // the computer misreads the wind, sometimes badly; less so with a vehicle whose shots ride it hard (the Phoenix), so its misreading
  // costs it about what it costs a tank
  const wr=4*Math.min(1,1.5/VEH[p.type].wind); let perceived=wind+rnd(-wr,wr); if(Math.random()<0.1) perceived=-wind;
  const leap=()=>!!ARMS[p.type][p.wpn].leap, okLand=l=>leap()?safeLand(l):ARMS[p.type][p.wpn].dive?diveSafe(l):true; // a leap only where it can land safely, a dive only where it ends over ground
  const face=t=>{ p.facing=Math.sign(t.x-p.x)||p.facing; }; // it shoots its target's way (spawn fires along facing)
  // A shot's flight depends only on the weapon, the way it faces, its aim, power and wind (simulate is free of effects and
  // randomness), and one plan asks for the same ones again and again: for each enemy it weighs, the close look, the fine solve over
  // the coarse one, the fallbacks. Each is flown once a plan (flown: this one was, so the plan may yield its slice of time after it)
  const memo=new Map(); let flown=false;
  const sim=(a,w,wd,all)=>{ const k=(all?'v':'s')+p.wpn+','+p.facing+','+a+','+w+','+wd; flown=!memo.has(k);
    if(flown) memo.set(k,all?simulateAll(p,a,w,wd):simulate(p,a,w,wd)); return memo.get(k); };
  // the shot doing its work closest to tg (of those ok() accepts, never one that hurts its own side): a solve over its range,
  // every st degrees and st power. With all, its AI_KEEP best, best first.
  // A straight snap, or the frog's tongue, goes where its angle points whatever the power, which only sets how far it can get: so
  // every degree, each flown at full reach, with the power it needs to just get there (a Snap Shot hits hardest at the end of its
  // reach). A tongue does nothing but strike: one that misses its target is never near enough, however close it lands
  function* solve(tg,ok,st=5,all,selfOk){ rng(); const top=[], A=ARMS[p.type][p.wpn], S=A.snap||A.tongue, a0=A.dive?mn:Math.max(mn,-35);
    const keep=(a,w,l)=>{ if(!l||!ok(l)||hurtsTeam(p,l,selfOk)) return; let e=Math.hypot(l.x-tg.x,(l.y-tg.y)*(S?1:0.4))-(l.charged?30:0); // (a lob's height matters less)
      if(A.tongue&&l.hit!==tg) e+=AI_HIT;
      if(l.arcs&&l.arcs.includes(tg)||l.caught&&l.caught.includes(tg)) e=Math.min(e,AI_HIT*0.5); // Ball Lightning that arcs to it on the way, a Twister or Flame Breath that catches it, counts as near enough
      if(top.length<AI_KEEP||e<top[top.length-1].e){ top.push({a,w,e}); top.sort((x,y)=>x.e-y.e); if(top.length>AI_KEEP) top.pop(); } };
    if(S) for(let a=a0;a<=a1;a++){ const l=sim(a,100,perceived); if(flown) yield; if(l) keep(a,clamp(Math.ceil(l.dist/(S*POW_MAX)*100)+2,12,100),l); }
    else for(let a=a0;a<=a1;a+=st) for(let w=15;w<=100;w+=st){ const l=sim(a,w,perceived); if(flown) yield; keep(a,w,l); }
    return all?top:top[0]||null; }
  // is the shot safe for its own side, every piece of it, whichever way the wind it misread really blows: anywhere within its
  // misreading (every 2), or the other way entirely
  function* safe(a,w){ for(const wd of new Set([perceived,perceived-2,perceived+2,perceived-4,perceived+4,-perceived])){ const ls=sim(a,w,wd,true); if(flown) yield; if(ls.some(l=>hurtsTeam(p,l,selfOk))) return false; } return true; }
  let selfOk=false; // (set below when every shot that could hurt the enemy would catch itself too)
  const last=p.lastShot, land=p.lastLand, lt=last&&players[last.tid];
  // starting its turn in a stink cloud (or lava), it first drives out, the nearer way it can (then thinks again from there)
  if(!p.drove&&p.moves>0){ const c=stinkAt(p,p.x,p.y,AI_STINK_PAD)||lavaAt(p,p.x,p.y,AI_STINK_PAD);
    if(c){ const d0=Math.sign(p.x-c.x)||-p.facing; for(const d of [d0,-d0]) if(aiCanDrive(p,d,false,true)) return {drive:d,escape:true,t:0}; } }
  // King of the Hill: outside the zone, it makes for the summit first, stopping somewhere inside, short of the top (match.js)
  if(kothOn()&&!p.drove&&p.moves>0&&Math.abs(p.x-koth.cx)>koth.zw*0.75){ const d=Math.sign(koth.cx-p.x)||1;
    if(aiCanDrive(p,d,false,false,true)) return {drive:d,hill:true,stop:rnd(25,koth.zw*0.6),t:0}; }
  // a supply crate it can drive to this turn, and would use: it goes for it first (crates.js), but never out of King of the Hill's zone
  if(!p.drove&&p.moves>0&&!kothIn(p)){ const g=crateFor(p); if(g) return {drive:g.dir,crate:g.c,t:0}; }
  if(!foes(p).length) return {pass:true,t:0}; // (King of the Hill: every enemy is down, waiting to come back: nothing to shoot at, so it passes)
  let tgt, reach=0, others=[];
  // (in King of the Hill, it keeps on at its last target only while that one's in the zone or nobody is: koth.js)
  const zoneFoe=kothOn()&&foes(p).some(kothIn);
  if(lt&&lt.hp>0&&land&&Math.abs(p.x-last.px)<=20&&Math.abs(land.x-lt.x)<=260*AI_K&&!(zoneFoe&&!kothIn(lt))){ tgt=lt; others=foes(p).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x)).slice(0,3); }
  else {
    // (King of the Hill: those in the zone first, as if they stood AI_ZONE nearer)
    const hpF=q=>q.hp/VEH[q.type].hp, zk=q=>kothIn(q)?AI_ZONE:0, cand=foes(p).sort((a,b)=>Math.abs(a.x-p.x)+hpF(a)*400-zk(a)-Math.abs(b.x-p.x)-hpF(b)*400+zk(b)).slice(0,3);
    p.wpn=Math.max(0,ARMS[p.type].findIndex((A,i)=>!A.ult&&armOK(p,i))); // judged with its standard shot
    let best=null;
    for(const t of cand){ face(t); const b=yield* solve(t,okLand,10), e=b?b.e:1e9, sc=e+hpF(t)*60*AI_K-(t===lt?30*AI_K:0)-(affinity(p.type,t.type)-1)*AI_AFF-(kothIn(t)?60*AI_K:0);
      if(!best||sc<best.sc) best={t,sc,e}; }
    tgt=best.t; reach=best.e; others=cand;
  }
  p.tgt=tgt; face(tgt);
  // too close to hit without catching itself (a mortar can't lob that short)? Its best safe shot doesn't come within AI_HIT
  const close=Math.abs(tgt.x-p.x)<AI_CLOSE; let tooClose=false;
  if(close){ const b=yield* solve(tgt,okLand,10); tooClose=!b||b.e>AI_HIT; }
  // drive first (once a turn), then think again from where it stops (match.js): toward an enemy it can't reach from here, or
  // back off from one too close; if it can't back off, it takes a shot that may catch itself (never its teammates)
  if(!p.drove&&p.moves>0){
    if(!close&&reach>AI_REACH&&aiCanDrive(p,p.facing)) return {drive:p.facing,t:0};
    if(tooClose&&muskFor(p,tgt)===null&&curlFor(p,tgt)===null&&aiCanDrive(p,-p.facing,true)) return {drive:-p.facing,away:true,t:0}; } // (a Skunk that can musk it, or a Dung Beetle that can roll into it, stays put)
  selfOk=tooClose;
  p.wpn=pickArm(p); if(!armOK(p,p.wpn)) p.wpn=ARMS[p.type].findIndex((A,i)=>armOK(p,i)); updateArms(); // (snared or frozen: no leap or dive, as for a player: armOK in core.js)
  // a Death Roll: no aim, only how far, as long as nothing else is in the way first (croc.js)
  if(ARMS[p.type][p.wpn].lunge){ const C=ARMS[p.type][p.wpn].curl, pw=C?curlFor(p,tgt):lungeFor(p,tgt), l=!C&&pw!==null?simulate(p,p.angle,Math.min(100,pw+6),perceived):null; // (a Shell Roll: curlFor rolls it there already, and it passes its own side by: dung.js)
    if(C?pw!==null:l&&l.hit===tgt){ p.lastShot=null; p.lastLand=null; return {ang:p.angle,pw:Math.min(AI_PW,pw+rnd(2,10)),t:0,charging:false}; }
    p.wpn=0; updateArms(); }
  // Musk Spray: no aim, only how far, just past the target (stink.js)
  if(ARMS[p.type][p.wpn].musk){ const pw=muskFor(p,tgt);
    if(pw!==null){ p.lastShot=null; p.lastLand=null; return {ang:p.angle,pw:Math.min(AI_PW,pw+rnd(0,8)),t:0,charging:false}; }
    p.wpn=0; updateArms(); }
  // the Turtle: its switch and its Withdraw take no aim at all (it thinks again once it has switched: morph in turtle.js); a Carapace
  // Run only how far, when it reaches the target along the ground (else up as the Warrior if it can, else closer if it can drive,
  // else into its shell); a Staff Leap only how far, when its sweep reaches the target (else the Triple Hop)
  { const A=ARMS[p.type][p.wpn];
    if(A.slide){ const s=slideFor(p,tgt); if(s){ p.facing=s.dir; p.lastShot=null; p.lastLand=null; return {ang:p.angle,pw:Math.min(AI_PW,s.pw+rnd(0,6)),t:0,charging:false}; }
      if(armOK(p,2)){ p.wpn=2; updateArms(); }
      else if(!p.drove&&p.moves>0&&aiCanDrive(p,p.facing)) return {drive:p.facing,t:0}; // (facing its target: it thinks again from where it stops)
      else { p.wpn=ARMS[p.type].findIndex(B=>B.withdraw); updateArms(); } }
    else if(A.vault){ const pw=staffFor(p,tgt); if(pw!==null){ p.lastShot=null; p.lastLand=null; return {ang:p.angle,pw:clamp(pw+rnd(-4,4),2,AI_PW),t:0,charging:false}; }
      p.wpn=0; updateArms(); }
    if(ARMS[p.type][p.wpn].morph||ARMS[p.type][p.wpn].withdraw){ p.lastShot=null; p.lastLand=null; return {ang:p.angle,pw:rnd(15,30),t:0,charging:false}; } }
  // Deep Dig: only where its cave reaches the target (dozer.js)
  if(ARMS[p.type][p.wpn].dive){ const b=yield* solve(tgt,okLand,5,false,selfOk); if(!b||b.e>AI_HIT*0.8){ p.wpn=0; updateArms(); } }
  rng();
  let ang, pw;
  const lastMiss=(last&&land)?(land.x-tgt.x)*p.facing:0;
  // a different weapon or target flies differently: start over rather than correct from the last one's miss. A straight snap (or a
  // tongue) always starts over: it misses by its angle, not its power, and a fresh solve finds the line
  const isStraight=()=>{ const A=ARMS[p.type][p.wpn]; return !!(A.snap||A.tongue); };
  let straight=isStraight();
  const fresh=straight||selfOk||!last||!land||last.wpn!==p.wpn||last.tid!==tgt.id||Math.abs(tgt.x-last.tx)>80*AI_K||Math.abs(lastMiss)>260*AI_K||Math.abs(p.x-last.px)>20; // (a frog that leapt shoots from somewhere new)
  if(fresh){
    // first look: rough solve, then a wide scatter
    let best=(yield* solve(tgt,okLand,5,false,selfOk))||(yield* solve(tgt,okLand,5,false,true)); // with no safe shot, one that may catch itself
    // a straight snap or tongue with no clear line to its target: the other standard weapon may get there (the Twin Jets lob over
    // what's in the way; the frog leaps at it, unless snared)
    if(straight&&!ARMS[p.type][p.wpn].ult&&(!best||best.e>AI_HIT)){ const w0=p.wpn; p.wpn=ARMS[p.type].findIndex((A,i)=>i!==w0&&!A.ult&&armOK(p,i));
      const b2=p.wpn>=0?yield* solve(tgt,okLand,5,false,selfOk):null; if(b2&&(!best||b2.e<best.e)){ best=b2; updateArms(); straight=isStraight(); } else p.wpn=w0; }
    if(!best) best={a:aimClamp(p.type,50,ARMS[p.type][p.wpn]),w:60,e:0};
    if(straight){ ang=best.a+rnd(-1.5,1.5); pw=best.w+rnd(-2,6); } // (a hair long only loses a little; short, it pops before it arrives)
    else if(ARMS[p.type][p.wpn].hops){ ang=best.a+rnd(-3,3); pw=best.w+rnd(-6,6); } // (a Water Bomb's hops carry any error on: it takes more care)
    else { ang=best.a+rnd(-6,6); pw=best.w+rnd(-14,14); }
  } else {
    // bracket from the last miss like a person would: overcorrect, then undercorrect
    const miss=(land.x-tgt.x)*p.facing; // positive = overshoot
    const l1=simulate(p,last.ang,last.pw,perceived), l2=simulate(p,last.ang,Math.min(100,last.pw+8),perceived);
    let slope=(l1&&l2)?((l2.x-l1.x)*p.facing)/8:6*AI_K; if(!(slope>AI_K)) slope=6*AI_K;
    const gain=rnd(0.7,1.5);
    const corr=clamp(-miss/slope*gain,-30,30);
    pw=last.pw+corr+rnd(-5,5); ang=last.ang+rnd(-2,2);
    // out of power? change the angle instead, like a person would
    if(pw>96 && miss<0 && ang>45) ang-=rnd(6,10);
    if(pw<8 && miss>0) ang+=rnd(6,10);
  }
  // occasional blunder
  if(Math.random()<0.12){ if(Math.random()<0.5) ang+=(straight?rnd(3,6):rnd(10,20))*(Math.random()<0.5?-1:1); else pw+=rnd(20,35)*(Math.random()<0.5?-1:1); }
  const fit=b=>{ rng(); ang=clamp(b.a,mn<0?mn:Math.max(5,mn),mx>90?mx:Math.min(85,mx)); pw=clamp(b.w,5,AI_PW); }; // (a gun that swings back over the top may fire behind)
  fit({a:Math.round(ang),w:pw});
  // it never leaps where it would land near a drop or in the hazard (blunders included): the nearest safe leap instead, or with
  // none, the tongue. And never fires where it would hurt its own side (as it reads the wind): the nearest safe shot instead
  // (a Turtle Warrior's Triple Hop carries on twice past where it first lands, so any wind error grows: it wants a safe landing whichever
  // way the wind it misread really blows, and with none, it hops on the spot: turtle.js)
  const hops=!!ARMS[p.type][p.wpn].hop3;
  function* landsSafe(a,w){ for(const wd of hops?new Set([perceived,perceived-3,perceived+3,0,-perceived]):[perceived]){ const l=sim(a,w,wd); if(flown) yield; if(!l||!safeLand(l)) return false; } return true; }
  if(leap()&&!(yield* landsSafe(ang,pw))){ let b=null;
    for(const c of yield* solve(tgt,safeLand,5,true)) if(yield* landsSafe(c.a,c.w)){ b=c; break; }
    if(!b&&hops) b={a:mx,w:12};
    if(!b){ p.wpn=ARMS[p.type].findIndex((A,i)=>!A.leap&&armOK(p,i)); if(p.wpn<0) p.wpn=0; updateArms(); b=yield* solve(tgt,()=>true); }
    if(b) fit(b); }
  // not safe: its next best shots at this target, then at the others it looked at; with none safe, it takes its chances
  if(!(yield* safe(ang,pw))) search: for(const t of [tgt,...others.filter(o=>o!==tgt&&o.hp>0)]){ face(t);
    for(const b of yield* solve(t,okLand,5,true,selfOk)) if(yield* safe(b.a,b.w)){ fit(b); tgt=p.tgt=t; break search; } }
  face(tgt);
  p.lastShot={ang,pw,tx:tgt.x,tid:tgt.id,px:p.x,wpn:p.wpn}; p.lastLand=null;
  if(p.mudNow) ang=clamp(ang+rnd(-MUD_AI,MUD_AI),mn,mx); // muddied, it can't hold its aim (croc.js)
  return {ang,pw,t:0,charging:false};
}
