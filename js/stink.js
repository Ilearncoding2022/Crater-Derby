// The Skunk's gas: stink clouds (Stink Bomb, Big Stink) that stay on the field between turns, drifting with each turn's wind and
// hurting a vehicle that starts its turn inside, and reek (Musk Spray), which follows the vehicle it soaked and hurts it at the start
// of its next turns. Every vehicle suffers, teammates too, as blasts hurt them, but Skunks less (VEH stinkK), and never from their own.
'use strict';

// A cloud ages at the same turn changes as the weather (stormTick in storms.js: every turn in 1v1, once per vehicle a team with teams),
// sliding STINK_DRIFT world units downwind per unit of wind each time, and settles on whatever ground it drifts over.
// It hangs about a third of its width high (STINK_H0 to STINK_H1) and hugs the ground under it: at each x it rests on the surface
// there (stinkFloorAt), sinking into dips (down to STINK_SINK of its height below its floor) and climbing rises; ground rising more
// than its height is a wall it stops against. A vehicle is in it when its hull is within the cloud's width and it stands no higher
// than the cloud's top where it is, nor more than STINK_UNDER below the floor there
const STINK_DRIFT=8, STINK_H0=60, STINK_H1=120, STINK_UNDER=40, STINK_SINK=1.2;
const REEK_TURNS=2, REEK_DMG=8; // Musk Spray: the reek lasts its target's next REEK_TURNS turns and costs REEK_DMG at the start of each
const STINK_C={hi:'#eef7b8',mid:'#c3d86a',lo:'#8ea540'}, STINK_TXT='#d4ec7a'; // cloud tones; the damage text
let stinks=[], stinkN=0, stinkCv=null; // live clouds: {id,x,y,w,h,left,age,dmg,grow,owner,dx,dy,a,dying}; dx, dy ease after x, y on screen

function resetStinks(){ stinks=[]; }
const stinkH=w=>clamp(w*0.36,STINK_H0,STINK_H1);
// the ground a cloud rests on at x: the surface under its old floor (climbing a rise up to its own height), or where it was over open air
function stinkFloor(x,y,h){ const g=surfAt(x,y-h); return g<Infinity?g:y; }
// the floor at x of a cloud h high whose own floor is y0: the ground there, held to STINK_SINK times h below y0 (it hangs over deeper
// holes, and over open air stays level); null where the ground rises more than h over y0 (a wall)
function stinkFloorAt(x,y0,h){ const g=surfAt(x,y0-h); return !(g<Infinity)?y0:g<y0-h+1?null:Math.min(g,y0+h*STINK_SINK); }
// the Stink Bomb or Big Stink has burst: its cloud, on the ground under the burst
function addStink(pr){
  const S=pr.arm.stink, h=stinkH(S.w), g=surfAt(pr.x,pr.y-12), y=g<Infinity&&g-pr.y<200?g:pr.y;
  stinks.push({id:++stinkN,x:pr.x,y,w:S.w,h,left:S.turns,age:0,dmg:S.dmg,grow:S.grow,owner:pr.owner,dx:pr.x,dy:y,a:0,dying:false});
}
// the cloud q stands in (at x, y), if any; never one of its own. pad widens every cloud (the computer steers clear by it)
function stinkAt(q,x=q.x,y=q.y,pad=0){
  for(const c of stinks){ if(c.dying||c.owner===q) continue;
    if(Math.abs(x-c.x)>=c.w/2+VEH_BOX[q.type].rx*0.5+pad) continue;
    const f=stinkFloorAt(clamp(x,c.x-c.w/2,c.x+c.w/2),c.y,c.h); if(f!==null&&y>f-c.h-pad&&y<f+STINK_UNDER) return c; }
  return null;
}
// what a cloud costs vehicle q starting its turn in it: more for each turn it has aged, if it grows, less for a Skunk (stinkK), double once
// double damage is on, and with its owner's affinity (affinity.js)
const stinkK=q=>VEH[q.type].stinkK??1;
const stinkDmg=(c,q)=>Math.round((c.dmg+c.grow*Math.max(0,c.age-1))*stinkK(q)*(doubleOn?2:1)*affK(c.owner,q));
// soaked by Musk Spray: it reeks for its next REEK_TURNS turns (a fresh soaking starts them over)
function reek(q,by){
  if(q===by||q.hp<=0) return; // (its own musk never soaks a Skunk)
  if(!(q.reek>0)) tagText(q,'Reeking',STINK_TXT,1.4);
  q.reek=REEK_TURNS; q.reekBy=by;
}
// at each turn change (nextTurn, after the new wind): clouds age, drift and settle, then the stink and the reek act on the vehicle
// about to move. Returns the banner's news ('' for none)
function stinkTurn(p){
  if(stormTick()) for(const c of stinks){ if(c.dying) continue;
    if(--c.left<=0){ c.dying=true; continue; }
    c.age++; c.x+=wind*STINK_DRIFT; c.y=stinkFloor(c.x,c.y,c.h);
    if(c.x<-c.w/2||c.x>WORLD_W+c.w/2||hazardOn()&&c.y>=hazardY()) c.dying=true; } // blown off the map, or over the hazard
  const news=[];
  if(p.hp>0){ const c=stinkAt(p);
    if(c){ damage(p,stinkDmg(c,p),STINK_TXT,undefined,undefined,c.owner); news.push('In the stink'); gasBurst(p.x,p.y-VEH_BOX[p.type].cy,4); } }
  if(p.hp>0&&p.reek>0){ p.reek--; damage(p,Math.round(REEK_DMG*stinkK(p)*(doubleOn?2:1)*affK(p.reekBy,p)),STINK_TXT,undefined,undefined,p.reekBy); if(!news.length) news.push('Reeking'); }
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
    const haze=stinkGlow('haze','195,216,106',0.45), body=stinkGlow('body','195,216,106',0.95), shade=stinkGlow('shade','142,165,64',0.5), lit=stinkGlow('lit','238,247,184',0.6);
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
// a reeking vehicle: stink lines wafting off its back
function drawReek(q,t,ink){
  const b=VEH_BOX[q.type], y=q.y-b.cy-b.ry*0.6;
  for(let i=0;i<3;i++){ const ph=reduceMotion?0.4+i*0.2:((t*0.5+i/3+q.id*0.13)%1);
    stinkLine(q.x+(i-1)*b.rx*0.55,y-ph*18,16,Math.sin(ph*Math.PI),t*0.8+i*1.7,ink); }
}
