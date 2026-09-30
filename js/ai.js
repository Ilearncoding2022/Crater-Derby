// Computer opponent: picks a weapon, simulates shots and brackets its aim like a person would
'use strict';

// Planning simulates up to ~180 shots. Run in one go that froze the page for a third of a second,
// so planAI is a generator that the match loop advances a few milliseconds per frame during the turn banner.
const AI_BUDGET_MS=3;
let planner=null;
function startAI(p){ planner=p.isAI?planAI(p):null; }
function thinkAI(){
  if(!planner) return;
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
function flySim(p,pr,w,vs){
  const at=o=>({...o,charged:!!pr.charged,splash:pr.splash});
  for(let i=0;i<1500;i++){
    const r=advance(pr,w);
    if(r==='out'||r==='gone') return null;
    if(r==='split') return at({x:pr.x,y:pr.y,kind:'split'});
    if(r==='hit'||r==='call'||r==='hatch') return at({x:pr.x,y:pr.y,kind:r});
    if(r==='zap') return at({x:pr.x,y:gSky(pr.x)});
    if(pr.cloud||pr.tun) continue;
    for(const q of vs){ if(q===p&&(pr.age<=OWN_AGE||pr.arm.leap)) continue;
      const c=nearOnPath(pr,q.x,q.y-VEH_BOX[q.type].cy); if(vehHit(q,c.x,c.y)) return at({...c,hit:q}); }
  }
  return null;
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
    if(l.kind==='call') for(let i=0;i<pr.arm.flare;i++){ const x=pr.x+(i-(pr.arm.flare-1)/2)*60; out.push({x,y:gSky(x),splash:pr.splash,spread:12}); } }
  return out;
}
// would a shot doing its work at l hurt p's own side: striking a teammate (or itself), or going off where its blast reaches
// one (with room for a long flight's bigger blast, a hull's width and l's own spread). A leaping frog lands there itself, so it doesn't count.
// selfOk: only its teammates count (a last resort, when every shot at the enemy would catch itself too)
function hurtsTeam(p,l,selfOk){
  if(l.hit&&l.hit.team===p.team&&!(selfOk&&l.hit===p)) return true; // (a direct hit on an enemy still blasts whoever stands beside it)
  const R=(l.splash||0)*1.5+40+(l.spread||0), leap=!!ARMS[p.type][p.wpn].leap;
  return players.some(q=>q.team===p.team&&q.hp>0&&!((leap||selfOk)&&q===p)&&Math.hypot(q.x-l.x,q.y-VEH_BOX[q.type].cy-l.y)<R);
}
// may the computer drive on in dir: not over a drop or into the hazard, and not right up to the enemy it's after (away: backing
// off from one too close to shoot at safely, until it's AI_CLOSE off)
const AI_CLOSE=500;
function aiCanDrive(p,dir,away){
  const t=targetOf(p); if(t){ const d=Math.abs(t.x-p.x); if(away?d>=AI_CLOSE:d<AI_CLOSE) return false; }
  for(const d of [16,32,48]){ const g=restY(p,p.x+dir*d); if(!(g<Infinity)||g-p.y>d*0.9+6||hazardOn()&&g>hazardY()-30) return false; }
  return true;
}
// which weapon to take this turn: the ultimate about half the time once it's ready, else the second weapon where it suits
function pickArm(p){
  const tgt=targetOf(p), R=Math.random;
  if(ultReady(p)&&R()<0.55) return 2;
  if(p.type==='buggy') return Math.abs(tgt.x-p.x)<750&&R()<0.7?1:0; // the scattergun, when it can reach
  if(p.type==='mortar') return tgt.y-p.y>40&&R()<0.6?1:0; // the roller, when the target sits lower
  if(p.type==='drifter') return ledgeBeyond(p,tgt)&&R()<0.7||R()<0.12?1:0; // the anchor, mostly when it could drag the target off a ledge
  if(p.type==='frog') return p.snaredNow||Math.abs(tgt.x-p.x)<560&&R()<0.75?1:0; // the tongue when it can reach (or can't leap), else flop at it
  if(p.type==='oak') return ['buggy','frog','drifter'].includes(tgt.type)&&R()<0.5||R()<0.15?1:0; // the snare mostly for things that move a lot
  return R()<0.35?1:0;
}
// is there a drop past tgt, within a grapple anchor's drag (the way p shoots), steep enough to fall down and deep enough to hurt?
function ledgeBeyond(p,tgt){
  if(VEH[tgt.type].hover) return false;
  let fall=0;
  for(let d=0;d<TOW_D;d+=5){ const s=restY(tgt,tgt.x+p.facing*(d+5))-restY(tgt,tgt.x+p.facing*d); if(s>6) fall+=s; }
  return fall>40;
}
// would the frog be safe landing at l: ground under it, clear of the hazard, and no drop of more than 70 within 40 either side
function safeLand(l){
  const g=surfAt(l.x,l.y-6); if(!(g<Infinity)||hazardOn()&&g>hazardY()-30) return false;
  for(const d of [-40,-20,20,40]){ const s=surfAt(l.x+d,g-10); if(!(s<Infinity)||s-g>70) return false; }
  return true;
}
// distances below are in world units, which grew with the square of the shot speed (core.js)
const AI_K=SHOT_K*SHOT_K;
// Which enemy: it keeps working on the one it shot at last while its misses are closing in and it hasn't moved; otherwise
// it tries the nearest three with a coarse solve and takes the one it can hit best, leaning toward the weaker and the last.
// AI_REACH: a best miss wider than this means that enemy is out of reach from here; AI_HIT: close enough for its blast to tell
const AI_REACH=100*AI_K, AI_HIT=40*AI_K, AI_KEEP=12; // (AI_KEEP: the best shots it keeps from a solve, to fall back on when one isn't safe)
function* planAI(p){
  const [mn,mx]=aimRange(p.type), rnd=(a,b)=>a+Math.random()*(b-a); // aims from the hull, like the player's
  // the computer misreads the wind, sometimes badly
  let perceived=wind+rnd(-4,4); if(Math.random()<0.1) perceived=-wind;
  const leap=()=>!!ARMS[p.type][p.wpn].leap, okLand=l=>!leap()||safeLand(l); // a leap only where it can land safely
  const face=t=>{ p.facing=Math.sign(t.x-p.x)||p.facing; }; // it shoots its target's way (spawn fires along facing)
  // the shot doing its work closest to tg (of those ok() accepts, never one that hurts its own side): a solve over its range,
  // every st degrees and st power. With all, its AI_KEEP best, best first
  function* solve(tg,ok,st=5,all,selfOk){ const top=[];
    for(let a=Math.max(mn,-35);a<=Math.min(mx,80);a+=st) for(let w=15;w<=100;w+=st){ const l=simulate(p,a,w,perceived); yield;
      if(!l||!ok(l)||hurtsTeam(p,l,selfOk)) continue; const e=Math.hypot(l.x-tg.x,(l.y-tg.y)*0.4)-(l.charged?30:0);
      if(top.length<AI_KEEP||e<top[top.length-1].e){ top.push({a,w,e}); top.sort((x,y)=>x.e-y.e); if(top.length>AI_KEEP) top.pop(); } }
    return all?top:top[0]||null; }
  // is the shot safe for its own side, every piece of it, whichever way the wind it misread really blows: anywhere within its
  // misreading (every 2), or the other way entirely
  function* safe(a,w){ for(const wd of new Set([perceived,perceived-2,perceived+2,perceived-4,perceived+4,-perceived])){ const ls=simulateAll(p,a,w,wd); yield; if(ls.some(l=>hurtsTeam(p,l,selfOk))) return false; } return true; }
  let selfOk=false; // (set below when every shot that could hurt the enemy would catch itself too)
  const last=p.lastShot, land=p.lastLand, lt=last&&players[last.tid];
  let tgt, reach=0, others=[];
  if(lt&&lt.hp>0&&land&&Math.abs(p.x-last.px)<=20&&Math.abs(land.x-lt.x)<=260*AI_K){ tgt=lt; others=foes(p).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x)).slice(0,3); }
  else {
    const hpF=q=>q.hp/VEH[q.type].hp, cand=foes(p).sort((a,b)=>Math.abs(a.x-p.x)+hpF(a)*400-Math.abs(b.x-p.x)-hpF(b)*400).slice(0,3);
    p.wpn=Math.max(0,ARMS[p.type].findIndex((A,i)=>!A.ult&&armOK(p,i))); // judged with its standard shot
    let best=null;
    for(const t of cand){ face(t); const b=yield* solve(t,okLand,10), e=b?b.e:1e9, sc=e+hpF(t)*60*AI_K-(t===lt?30*AI_K:0);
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
    if(tooClose&&aiCanDrive(p,-p.facing,true)) return {drive:-p.facing,away:true,t:0}; }
  selfOk=tooClose;
  p.wpn=pickArm(p); updateArms();
  let ang, pw;
  const lastMiss=(last&&land)?(land.x-tgt.x)*p.facing:0;
  // a different weapon or target flies differently: start over rather than correct from the last one's miss
  const fresh=selfOk||!last||!land||last.wpn!==p.wpn||last.tid!==tgt.id||Math.abs(tgt.x-last.tx)>80*AI_K||Math.abs(lastMiss)>260*AI_K||Math.abs(p.x-last.px)>20; // (a frog that leapt shoots from somewhere new)
  if(fresh){
    // first look: rough solve, then a wide scatter
    let best=(yield* solve(tgt,okLand,5,false,selfOk))||(yield* solve(tgt,okLand,5,false,true)); // with no safe shot, one that may catch itself
    if(!best) best={a:aimClamp(p.type,50),w:60,e:0};
    ang=best.a+rnd(-6,6); pw=best.w+rnd(-14,14);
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
  if(Math.random()<0.12){ if(Math.random()<0.5) ang+=rnd(10,20)*(Math.random()<0.5?-1:1); else pw+=rnd(20,35)*(Math.random()<0.5?-1:1); }
  const fit=b=>{ ang=clamp(b.a,mn<0?mn:Math.max(5,mn),Math.min(85,mx)); pw=clamp(b.w,5,96); };
  fit({a:Math.round(ang),w:pw});
  // it never leaps where it would land near a drop or in the hazard (blunders included): the nearest safe leap instead, or with
  // none, the tongue. And never fires where it would hurt its own side (as it reads the wind): the nearest safe shot instead
  if(leap()){ const l=simulate(p,ang,pw,perceived); yield;
    if(!l||!safeLand(l)){ let b=yield* solve(tgt,safeLand);
      if(!b){ p.wpn=ARMS[p.type].findIndex((A,i)=>!A.leap&&armOK(p,i)); if(p.wpn<0) p.wpn=0; updateArms(); b=yield* solve(tgt,()=>true); }
      if(b) fit(b); } }
  // not safe: its next best shots at this target, then at the others it looked at; with none safe, it takes its chances
  if(!(yield* safe(ang,pw))) search: for(const t of [tgt,...others.filter(o=>o!==tgt&&o.hp>0)]){ face(t);
    for(const b of yield* solve(t,okLand,5,true,selfOk)) if(yield* safe(b.a,b.w)){ fit(b); tgt=p.tgt=t; break search; } }
  face(tgt);
  p.lastShot={ang,pw,tx:tgt.x,tid:tgt.id,px:p.x,wpn:p.wpn}; p.lastLand=null;
  return {ang,pw,t:0,charging:false};
}
