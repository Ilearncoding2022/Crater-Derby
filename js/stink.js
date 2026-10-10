// The Skunk's gas: stink clouds (Stink Bomb, Big Stink) that stay on the field between turns, drifting with each turn's wind and
// hurting a vehicle that starts its turn inside, and Musk Spray, a burst all round the Skunk that hurts and blows away what it
// reaches and leaves it reeking: the reek follows the vehicle and hurts it at the start of its next turns. Every vehicle suffers, teammates too, as blasts hurt them, but Skunks less (VEH stinkK), and never from their own.
'use strict';

// A cloud ages at the same turn changes as the weather (stormTick in storms.js: every turn in 1v1, twice a round of play with more),
// sliding STINK_DRIFT world units downwind per unit of wind each time (stinkDrift), settling on whatever ground it drifts over and
// stopping against a wall; over the hazard (no ground under it above the surface: stinkWet) it fades.
// It hangs about a third of its width high (STINK_H0 to STINK_H1) and hugs the ground under it: at each x it rests on the surface
// there (stinkFloorAt), sinking into dips (down to STINK_SINK of its height below its floor) and climbing rises; ground rising more
// than its height is a wall it stops against. A vehicle is in it when its hull is within the cloud's width and it stands no higher
// than the cloud's top where it is, nor more than STINK_UNDER below the floor there
const STINK_DRIFT=8, STINK_H0=60, STINK_H1=120, STINK_UNDER=40, STINK_SINK=1.2;
const REEK_TURNS=2, REEK_DMG=8; // Musk Spray: the reek lasts its target's next REEK_TURNS turns and costs up to REEK_DMG at the start of each
// Musk Spray: it spreads from the Skunk's middle out to MUSK_R[0] uncharged, MUSK_R[1] at full charge, over MUSK_F frames, catching
// each vehicle as it reaches its hull. Its strength k falls from 1 at the tightest to MUSK_WEAK at the widest, and within it each vehicle
// gets less the further out it stands (down to MUSK_EDGE at the rim). At strength 1: its dmg (ARMS), a push of MUSK_PUSH away from the
// Skunk, and REEK_DMG a turn of reek
const MUSK_R=[90,320], MUSK_F=22, MUSK_WEAK=0.3, MUSK_EDGE=0.6, MUSK_PUSH=140;
const STINK_C={hi:'#eef7b8',mid:'#c3d86a',lo:'#8ea540'}, STINK_TXT='#d4ec7a'; // cloud tones; the damage text
let stinks=[], stinkN=0, stinkCv=null; // live clouds: {id,x,y,w,h,left,age,dmg,grow,owner,dx,dy,a,dying}; dx, dy ease after x, y on screen

function resetStinks(){ stinks=[]; }
const stinkH=w=>clamp(w*0.36,STINK_H0,STINK_H1);
// the floor at x of a cloud h high whose own floor is y0: the ground there, held to STINK_SINK times h below y0 (it hangs over deeper
// holes, and over open air stays level); null where the ground rises more than h over y0 (a wall)
function stinkFloorAt(x,y0,h){ const g=surfAt(x,y0-h); return !(g<Infinity)?y0:g<y0-h+1?null:Math.min(g,y0+h*STINK_SINK); }
// drifts cloud c d along: a few units at a time, settling on the ground as it goes (down slopes, over dips, up rises no taller than
// itself), and stopping against a wall (stinkFloorAt: null), never landing on the ground on top of it
function stinkDrift(c,d){
  const n=Math.ceil(Math.abs(d)/4);
  for(let i=0;i<n;i++){ const x=c.x+d/n, f=stinkFloorAt(x,c.y,c.h); if(f===null) break; c.x=x; c.y=f; }
}
// is cloud c over the hazard: no ground under it above the hazard's surface (hanging over open water, or sunk into it)
const stinkWet=c=>hazardOn()&&!(surfAt(c.x,c.y-1)<hazardY());
// the Stink Bomb or Big Stink has burst: its cloud, on the ground under the burst. One that burst on a cave's roof settles in the
// cave, under the air it came out of (advance in combat.js: pr.roof), not on the ground on top of the rock. Over the hazard it fades
function addStink(pr){
  const S=pr.arm.stink, h=stinkH(S.w), o=pr.roof||pr, g=pr.roof?surfAt(o.x,o.y):surfAt(o.x,o.y-12), y=g<Infinity&&g-o.y<200?g:o.y;
  const c={id:++stinkN,x:o.x,y,w:S.w,h,left:S.turns,age:0,dmg:S.dmg,grow:S.grow,owner:pr.owner,dx:o.x,dy:y,a:0,dying:false};
  if(stinkWet(c)) c.dying=true;
  stinks.push(c);
}
// is q (standing at x, y) in cloud c? Never in one of its own. pad widens the cloud (the computer steers clear by it)
function stinkIn(c,q,x=q.x,y=q.y,pad=0){
  if(c.dying||c.owner===q||Math.abs(x-c.x)>=c.w/2+VEH_BOX[q.type].rx*0.5+pad) return false;
  const f=stinkFloorAt(clamp(x,c.x-c.w/2,c.x+c.w/2),c.y,c.h); return f!==null&&y>f-c.h-pad&&y<f+STINK_UNDER;
}
// the cloud q stands in (at x, y), if any
function stinkAt(q,x=q.x,y=q.y,pad=0){ return stinks.find(c=>stinkIn(c,q,x,y,pad))||null; }
// what a cloud costs vehicle q starting its turn in it: more for each turn it has aged, if it grows, less for a Skunk (stinkK), double once
// double damage is on, and with its owner's affinity (affinity.js)
const stinkK=q=>VEH[q.type].stinkK??1;
const stinkDmg=(c,q)=>Math.round((c.dmg+c.grow*Math.max(0,c.age-1))*stinkK(q)*(doubleOn?2:1)*affK(c.owner,q));
// of the clouds q stands in, the one that stings it worst (only one stings a turn: clouds piled on one spot hurt no more than the worst
// of them), or null
function stinkWorst(q){ let w=null, n=-1; for(const c of stinks){ if(!stinkIn(c,q)) continue; const d=stinkDmg(c,q); if(d>n){ w=c; n=d; } } return w; }
// soaked by Musk Spray: it reeks for its next REEK_TURNS turns, n a turn (a fresh soaking starts them over)
function reek(q,by,n){
  if(q===by||q.hp<=0) return; // (its own musk never soaks a Skunk)
  if(!(q.reek>0)) tagText(q,'Reeking',STINK_TXT,1.4);
  q.reek=REEK_TURNS; q.reekBy=by; q.reekDmg=n;
}

/* ---------- Musk Spray ---------- */
// how far it reaches at charge f (0..1), and how strong it is there
const muskR=f=>MUSK_R[0]+(MUSK_R[1]-MUSK_R[0])*clamp(f,0,1);
const muskK=f=>1-(1-MUSK_WEAK)*clamp(f,0,1);
// how far the spray has to spread from p's middle to reach q's hull (an ellipse rx by ry round its middle)
function muskDist(p,q){ const b=VEH_BOX[q.type], dx=q.x-p.x, dy=(q.y-b.cy)-(p.y-VEH_BOX[p.type].cy), d=Math.hypot(dx,dy);
  return d?Math.max(0,d-b.rx*b.ry/Math.hypot(b.ry*dx/d,b.rx*dy/d)):0; }
// fired at charge f (spawn in combat.js): the shell is the spray's front, round the Skunk's middle
function muskOf(pr,p,f){ pr.x=pr.px=p.x; pr.y=pr.py=p.y-VEH_BOX[p.type].cy; pr.vx=pr.vy=0; pr.r=0; pr.musk={R:muskR(f),k:muskK(f),t:0,r:0,hit:new Set()}; }
// a frame of it: the front spreads out (fast, then easing), and each vehicle it reaches, teammates too, is hurt (less for a Skunk:
// stinkK), blown away and left reeking, all the more the nearer it stands. False once it has spread all the way
function muskStep(pr){
  const M=pr.musk, o=pr.owner; M.t++; const u=Math.min(1,M.t/MUSK_F), r=M.r=M.R*(1-(1-u)**2);
  if(!reduceMotion&&M.t%2===0) for(let i=0;i<5;i++){ const a=Math.random()*Math.PI*2, x=pr.x+Math.cos(a)*r, y=pr.y+Math.sin(a)*r*0.7;
    if(x>=0&&x<WORLD_W&&!solidAt(x,y)) effects.push({kind:'smoke',gas:true,x,y,r:4+M.k*5,vx:Math.cos(a)*0.8,vy:-0.3,life:0.6+Math.random()*0.4,max:1}); }
  for(const q of players){ if(q===o||q.hp<=0||q.sunk||M.hit.has(q)) continue;
    const d=muskDist(o,q); if(d>r) continue; M.hit.add(q);
    const s=M.k*(1-(1-MUSK_EDGE)*d/M.R), dir=Math.sign(q.x-o.x)||o.facing;
    damage(q,Math.round(pr.dmg*s*stinkK(q)*(doubleOn?2:1)*affK(o,q)),STINK_TXT,o.x,undefined,o);
    if(q.hp>0) reek(q,o,Math.max(1,Math.round(REEK_DMG*s)));
    if(VEH[q.type].rooted) tagText(q,'Rooted','#c8ffb0',1.2); // Deep Roots: the musk only hurts
    else if(!q.air&&!q.towed&&!q.sunk){ q.shove={left:MUSK_PUSH*s*(VEH[q.type].slide??1),dir}; if(s>0.45) tagText(q,'Blown!',BLOW_TXT,1.2); }
    gasBurst(q.x,q.y-VEH_BOX[q.type].cy,4); }
  if(M.t<MUSK_F) return true;
  cam.hitX=pr.x; settle(); return false;
}
// the computer's (and the setup screen's film's) charge for a spray from p that just reaches tgt, or null: out of reach (past what
// the computer can charge: AI_PW in ai.js), or it would catch one of p's teammates on the way
function muskFor(p,tgt){
  if(!ARMS[p.type].some(A=>A.musk)||!tgt) return null;
  const d=muskDist(p,tgt), f=Math.max(0,(d+15-MUSK_R[0])/(MUSK_R[1]-MUSK_R[0])); if(f>AI_PW/100) return null;
  const R=muskR(f);
  if(players.some(q=>q!==p&&q.team===p.team&&q.hp>0&&!q.sunk&&muskDist(p,q)<=R+20)) return null;
  return Math.round(f*100);
}
// at each turn change (nextTurn, after the new wind): clouds age, drift and settle, then the stink and the reek act on the vehicle
// about to move. Returns the banner's news ('' for none)
function stinkTurn(p){
  if(stormTick()) for(const c of stinks){ if(c.dying) continue;
    if(--c.left<=0){ c.dying=true; continue; }
    c.age++; stinkDrift(c,wind*STINK_DRIFT);
    if(c.x<-c.w/2||c.x>WORLD_W+c.w/2||stinkWet(c)) c.dying=true; } // blown off the map, or over the hazard
  const news=[];
  if(p.hp>0){ const c=stinkWorst(p);
    if(c){ damage(p,stinkDmg(c,p),STINK_TXT,undefined,undefined,c.owner); news.push('In the stink'); gasBurst(p.x,p.y-VEH_BOX[p.type].cy,4); } }
  if(p.hp>0&&p.reek>0){ p.reek--; damage(p,Math.round((p.reekDmg??REEK_DMG)*stinkK(p)*(doubleOn?2:1)*affK(p.reekBy,p)),STINK_TXT,undefined,undefined,p.reekBy); if(!news.length) news.push('Reeking'); }
  return news.join(' · ');
}
function tickStinks(dt){
  const e=1-Math.exp(-dt*3);
  for(const c of stinks){ c.dx+=(c.x-c.dx)*e; c.dy+=(c.y-c.dy)*e; c.a=clamp(c.a+(c.dying?-dt:dt)*1.5,0,1); }
  if(stinks.some(c=>c.dying&&c.a<=0)) stinks=stinks.filter(c=>!(c.dying&&c.a<=0));
}
// a soft green burst of n puffs: a stink shell going off, a musk droplet splatting, a vehicle choking in a cloud
function gasBurst(x,y,n){
  for(let i=0;i<n;i++){ const a=-Math.PI/2+(Math.random()*2-1)*1.5, sp=0.4+Math.random()*(0.6+n*0.06);
    effects.push({kind:'smoke',gas:true,x:x+(Math.random()*2-1)*n,y:y-2,r:3+Math.random()*2+n*0.45,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-0.2,life:0.7+Math.random()*0.5,max:1.2}); }
}

/* ---------- drawing ---------- */
// Each cloud is a row of soft lobes resting on its floor, swelling, settling and swaying a little, with wavy stink lines rising out of
// it. A lobe is a stack of soft glows fading out to nothing (a wide faint haze, the body, a shaded underside and a lit crown), so the
// cloud has no hard edge anywhere. The clouds are built on their own layer, where overlapping lobes thicken toward the middle, and laid
// over the frame see-through
const STINK_A=0.88;
const stinkGlow=(key,rgb,mid)=>glowSprite('stink'+key,64,[[0,`rgba(${rgb},1)`],[0.55,`rgba(${rgb},${mid})`],[1,`rgba(${rgb},0)`]]);
// the four, by name (made while a match with a Skunk loads: warmGlows in loading.js)
const stinkLooks=()=>({haze:stinkGlow('haze','195,216,106',0.45), body:stinkGlow('body','195,216,106',0.95), shade:stinkGlow('shade','142,165,64',0.5), lit:stinkGlow('lit','238,247,184',0.6)});
function stinkLobes(c,t){
  const n=Math.max(5,Math.round(c.w/24)), sp=c.w/Math.max(4,Math.round(c.w/34)), out=[], still=reduceMotion?0:1; // lobes close together, to follow the ground
  for(let i=0;i<n;i++){ const u=(i+0.5)/n, e=Math.sin(u*Math.PI); // taller toward the middle
    const r=sp*0.72*(0.8+0.35*sHash(c.id,i))*(1+0.05*still*Math.sin(t*1.3+i*1.7+c.id));
    const x=c.dx-c.w/2+u*c.w, f=stinkFloorAt(x,c.dy,c.h); if(f===null) continue; // against a wall: none here
    out.push([x+still*Math.sin(t*0.6+i*2.1+c.id)*r*0.1,f-r*0.55-e*(c.h-r*1.6)*0.55*(0.85+0.3*sHash(c.id,i+9)),r]); }
  return out;
}
function drawStinks(t,ink){
  if(!stinks.length) return;
  const [v0,v1]=viewSpan(), vis=stinks.filter(c=>c.a>0.01&&c.dx+c.w/2>v0-40&&c.dx-c.w/2<v1+40); if(!vis.length) return;
  // the layer covers only the clouds: every stamp below lies within 2.5 r of its lobe (the haze: 2.1 r across, 0.1 r down)
  const W=canvas.width, H=canvas.height, M=ctx.getTransform(), lobes=vis.map(c=>stinkLobes(c,t));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const L of lobes) for(const [x,y,r] of L){ const e=r*2.5; x0=Math.min(x0,x-e); y0=Math.min(y0,y-e); x1=Math.max(x1,x+e); y1=Math.max(y1,y+e); }
  const dx=clamp(Math.floor(M.a*x0+M.e)-1,0,W), dy=clamp(Math.floor(M.d*y0+M.f)-1,0,H), dw=clamp(Math.ceil(M.a*x1+M.e)+1,0,W)-dx, dh=clamp(Math.ceil(M.d*y1+M.f)+1,0,H)-dy;
  if(dw>0&&dh>0){
    stinkCv=scratchCv(stinkCv,dw,dh);
    const g=stinkCv.getContext('2d'); g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,dw,dh); g.setTransform(M.a,M.b,M.c,M.d,M.e-dx,M.f-dy);
    const main=ctx; ctx=g;
    const {haze,body,shade,lit}=stinkLooks();
    try{ vis.forEach((c,i)=>{ const L=lobes[i], pass=(cv,a,k,dx,dy)=>{ ctx.globalAlpha=c.a*a; for(const [x,y,r] of L) stampGlow(ctx,cv,x+dx*r,y+dy*r,r*k); };
        pass(haze,0.5,2.1,0,0.1); // the faint haze it trails off into
        pass(body,1,1.45,0,0);
        pass(shade,0.4,0.95,0,0.4); // its shaded underside
        pass(lit,0.75,0.8,-0.15,-0.35); }); // lit crowns
    } finally{ ctx=main; }
    ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha=STINK_A; ctx.drawImage(stinkCv,0,0,dw,dh,dx,dy,dw,dh); ctx.restore();
  }
  for(const c of vis){ const n=Math.max(2,Math.round(c.w/70)); // stink lines wafting up out of it
    for(let i=0;i<n;i++){ const u=(i+0.5)/n, x=c.dx-c.w/2+u*c.w, ph=reduceMotion?0.5:((t*0.3+sHash(c.id,i+30))%1);
      const f=stinkFloorAt(x,c.dy,c.h); if(f!==null) stinkLine(x,f-c.h*(0.5+ph*0.45),18,c.a*Math.sin(ph*Math.PI),t*0.7+i*2.3,ink); } }
}
// one wavy stink line, s tall, rising from (x,y), faded to alpha a
function stinkLine(x,y,s,a,t,ink){
  if(a<0.02) return; const w=reduceMotion?0:Math.sin(t*3)*s*0.08, k=s*0.3;
  const path=()=>{ ctx.beginPath(); ctx.moveTo(x,y); ctx.bezierCurveTo(x+k+w,y-s*0.2,x+k+w,y-s*0.45,x+w,y-s*0.5); ctx.bezierCurveTo(x-k+w,y-s*0.55,x-k+w,y-s*0.8,x+w,y-s); };
  ctx.save(); ctx.globalAlpha=a; ctx.lineCap='round';
  path(); ctx.strokeStyle=ink; ctx.lineWidth=2.6+OW*1.4; ctx.stroke(); path(); ctx.strokeStyle=STINK_C.mid; ctx.lineWidth=2.6; ctx.stroke();
  ctx.restore();
}
// Musk Spray's front: a wavy inked band spreading round the Skunk with soft green puffs along it (both only where it's out in the
// air, not through ground), over a faint haze filling it, thicker the stronger the spray, fading out as it ends
function drawMuskBursts(ink){
  for(const pr of projectiles){ const M=pr.musk; if(!M||M.r<2) continue;
    const u=M.t/MUSK_F, a=u<0.6?1:1-(u-0.6)/0.4, w=3+5*M.k, n=Math.max(24,Math.round(M.r/5)), pts=[];
    for(let i=0;i<=n;i++){ const th=i/n*Math.PI*2, rr=M.r+Math.sin(th*7+M.t*0.4)*w*0.4, x=pr.x+Math.cos(th)*rr, y=pr.y+Math.sin(th)*rr;
      pts.push([x,y,x>=0&&x<WORLD_W&&!solidAt(x,y)]); }
    const band=()=>{ ctx.beginPath(); let on=false; for(const [x,y,air] of pts){ if(!air){ on=false; continue; } if(on) ctx.lineTo(x,y); else ctx.moveTo(x,y); on=true; } };
    const {haze,body}=stinkLooks();
    ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.globalAlpha=a*0.3; stampGlow(ctx,haze,pr.x,pr.y,M.r*1.15);
    ctx.globalAlpha=a*0.8; for(let i=0;i<n;i+=3){ const [x,y,air]=pts[i]; if(air) stampGlow(ctx,body,x,y,w*2.6*(0.8+0.4*sHash(i,7))); }
    ctx.globalAlpha=a; band(); ctx.strokeStyle=ink; ctx.lineWidth=w+OW*2; ctx.stroke();
    band(); ctx.strokeStyle=STINK_C.mid; ctx.lineWidth=w; ctx.stroke();
    band(); ctx.strokeStyle=STINK_C.hi; ctx.lineWidth=Math.max(1,w*0.35); ctx.stroke();
    ctx.restore(); }
}
// while aiming Musk Spray: the dial greyed out (the aim plays no part), and a dashed ring out to where the charge would spread it,
// thicker the stronger it would be
function drawMuskReach(p,ink){
  const D=aimDial(p); ctx.save(); ctx.globalAlpha=0.35; const tc=COLORS[p.team]; COLORS[p.team]='#8a8f9c';
  try{ drawDialArc(p,D,ink); } finally{ COLORS[p.team]=tc; } ctx.restore();
  const f=(charging?power:0)/100, R=muskR(f), x=p.x, y=p.y-VEH_BOX[p.type].cy, w=2+3*muskK(f);
  ctx.save(); ctx.setLineDash([10,8]); ctx.lineCap='round';
  ctx.beginPath(); ctx.arc(x,y,R,0,7); ctx.strokeStyle=ink; ctx.lineWidth=w+OW*1.6; ctx.globalAlpha=0.6; ctx.stroke();
  ctx.strokeStyle=STINK_C.hi; ctx.lineWidth=w; ctx.globalAlpha=0.9; ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle=STINK_C.mid; ctx.globalAlpha=0.08+0.1*muskK(f); ctx.fill();
  ctx.restore();
}
// a reeking vehicle: stink lines wafting off its back
function drawReek(q,t,ink){
  const b=VEH_BOX[q.type], y=q.y-b.cy-b.ry*0.6;
  for(let i=0;i<3;i++){ const ph=reduceMotion?0.4+i*0.2:((t*0.5+i/3+q.id*0.13)%1);
    stinkLine(q.x+(i-1)*b.rx*0.55,y-ph*18,16,Math.sin(ph*Math.PI),t*0.8+i*1.7,ink); }
}
