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
// Weather events fly in it too (advance); charged: the shell crossed lightning on the way, and brings a bolt down where it lands
function simulate(p,ang,pw,w){
  const save=p.angle; p.angle=ang; const pr=spawn(p,pw); p.angle=save; pr.splits=0;
  const tgt=targetOf(p);
  for(let i=0;i<1500;i++){
    const r=advance(pr,w);
    if(r==='out'||r==='gone') return null;
    if(r==='hit'||r==='call'||r==='hatch') return {x:pr.x,y:pr.y,charged:!!pr.charged};
    if(r==='zap') return {x:pr.x,y:gSky(pr.x)};
    if(pr.age>OWN_AGE&&!pr.cloud&&!pr.tun){ const c=nearOnPath(pr,tgt.x,tgt.y-VEH_BOX[tgt.type].cy); if(vehHit(tgt,c.x,c.y)) return {...c,charged:!!pr.charged}; }
  }
  return null;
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
function* planAI(p){
  p.tgt=nearestFoe(p); p.facing=Math.sign(p.tgt.x-p.x)||p.facing; // shoots its way (spawn fires along facing)
  const [mn,mx]=aimRange(p.type), tgt=p.tgt; // aims from the hull, like the player's
  const rnd=(a,b)=>a+Math.random()*(b-a);
  p.wpn=pickArm(p); updateArms();
  // the computer misreads the wind, sometimes badly
  let perceived=wind+rnd(-4,4); if(Math.random()<0.1) perceived=-wind;
  let ang, pw;
  const land=p.lastLand, last=p.lastShot, leap=()=>!!ARMS[p.type][p.wpn].leap;
  const angs=[]; for(let a=Math.max(mn,-35);a<=Math.min(mx,80);a+=5) angs.push(a); // its whole range, downward shots included
  // the shot landing closest to the target (of those ok() accepts): a rough solve over the whole range
  function* solve(ok){ let best=null;
    for(const a of angs) for(let w=15;w<=100;w+=5){ const l=simulate(p,a,w,perceived); yield;
      if(!l||!ok(l)) continue; const e=Math.hypot(l.x-tgt.x,(l.y-tgt.y)*0.4)-(l.charged?30:0); if(!best||e<best.e) best={a,w,e}; }
    return best; }
  const lastMiss=(last&&land)?(land.x-tgt.x)*p.facing:0;
  // a different weapon flies differently: start over rather than correct from the last one's miss
  const fresh=!last||!land||last.wpn!==p.wpn||Math.abs(tgt.x-last.tx)>80*AI_K||Math.abs(lastMiss)>260*AI_K||Math.abs(p.x-last.px)>20; // (a frog that leapt shoots from somewhere new)
  if(fresh){
    // first look: rough solve, then a wide scatter
    let best=yield* solve(l=>!leap()||safeLand(l)); // a leap only where it can land safely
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
  ang=clamp(Math.round(ang),mn<0?mn:Math.max(5,mn),Math.min(85,mx)); pw=clamp(pw,5,96);
  // it never leaps where it would land near a drop or in the hazard (blunders included): the nearest safe leap instead, or with
  // none, the tongue
  if(leap()){ const l=simulate(p,ang,pw,perceived); yield;
    if(!l||!safeLand(l)){ let b=yield* solve(safeLand);
      if(!b){ p.wpn=ARMS[p.type].findIndex((A,i)=>!A.leap&&armOK(p,i)); if(p.wpn<0) p.wpn=0; updateArms(); b=yield* solve(()=>true); }
      if(b){ ang=clamp(b.a,mn<0?mn:Math.max(5,mn),Math.min(85,mx)); pw=clamp(b.w,5,96); } } }
  p.lastShot={ang,pw,tx:tgt.x,px:p.x,wpn:p.wpn}; p.lastLand=null;
  return {ang,pw,t:0,charging:false};
}
