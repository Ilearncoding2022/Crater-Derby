// Vehicle artwork and animation (suspension, treads, lamps, antenna, muzzle flash, hit flash), shared by the battlefield, menu previews and results screen
'use strict';

// Each vehicle is a list of parts. Drawing strokes every part thick in the outline colour first, then fills
// them in order, so only the outer silhouette keeps the heavy outline. Parts are in local units, facing right.
const rrP=(x,y,w,h,r)=>{ const p=new Path2D(); p.roundRect(x,y,w,h,r); return p; };
const circP=(x,y,r)=>{ const p=new Path2D(); p.arc(x,y,r,0,7); return p; };
const ellP=(x,y,a,b)=>{ const p=new Path2D(); p.ellipse(x,y,a,b,0,0,7); return p; };
const polyP=pts=>{ const p=new Path2D(); pts.forEach((q,k)=>k?p.lineTo(q[0],q[1]):p.moveTo(q[0],q[1])); p.closePath(); return p; };
function tubeP(x,y,ang,len,w,tip){ // barrel, or just its muzzle band when tip is set
  const p=new Path2D(), m=new DOMMatrix().translate(x,y).rotate(ang*180/Math.PI);
  p.addPath(tip?rrP(len-5,-w/2-1.2,6,w+2.4,1.5):rrP(0,-w/2,len,w,w/2.2),m); return p;
}
// lamp brightness 0..1 from the clock: previews, reduced motion and wrecks hold steady (wrecks draw them dark anyway)
const lampL=(q,f)=>q.preview||reduceMotion||q.dead?1:f;
// wheels, hubs and the tank's track are gnd: they stay on the ground while the body bobs over them
function vehicleParts(q,phi,t){
  const P=[];
  const wheel=(x,r,y=3)=>{ P.push({p:circP(x,y,r),tone:'rubber',y0:y-r,y1:y+r,gnd:true}); P.push({p:circP(x,y,r*0.45),tone:'steel',hub:{x,y,r:r*0.45,R:r},gnd:true}); };
  const barrel=(x,y,len,w)=>{ P.push({p:tubeP(x,y,phi,len,w),tone:'steel',flat:true}); P.push({p:tubeP(x,y,phi,len,w,true),tone:'steel',flat:true});
    P.gun={x,y,tx:x+Math.cos(phi)*len,ty:y+Math.sin(phi)*len,phi}; };
  const lamp=(x,y,r,L,tone='lamp')=>P.push({p:circP(x,y,r),tone,lamp:{x,y,r,L}});
  if(q.type==='tank'){
    barrel(3,-15,24,5.5);
    P.push({p:rrP(-20,-2,40,11,5.5),tone:'rubber',y0:-2,y1:9,gnd:true,tread:true});
    for(const x of [-12,0,12]) P.push({p:circP(x,3.6,3.3),tone:'steel',hub:{x,y:3.6,r:3.3,R:4.5},gnd:true});
    P.push({p:polyP([[-18,-2],[-17,-12],[11,-12],[19,-5],[19,-2]]),tone:'team',y0:-12,y1:-2});
    P.push({p:rrP(-10,-20.5,18,9.5,3.5),tone:'team',y0:-20.5,y1:-11});
    P.push({p:rrP(-7,-23,8,3,1.5),tone:'steel',y0:-23,y1:-20});
    const ph=(t*0.8+q.id*0.37)%1; lamp(-15,-7,1.6,lampL(q,0.12+0.88*clamp((0.55-ph)*14,0,1)*clamp(ph*14,0,1))); // rear lamp blinks
  } else if(q.type==='buggy'){
    // whip antenna: q.ant is a spring angle (driveTick) leaning with the wind and the driving, plus a little idle sway; it bends most near the tip
    const A=q.preview?-0.1:(q.ant||0)*(reduceMotion?0.35:1)+(reduceMotion||q.dead?0:Math.sin(t*2.3+q.id*2)*0.05*(1+Math.abs(wind)*0.12));
    let ax=-14, ay=-9; const ant=[[ax,ay]];
    for(let k=1;k<=5;k++){ const th=A*Math.pow(k/5,1.5); ax+=2.7*Math.sin(th); ay-=2.7*Math.cos(th); ant.push([ax,ay]); }
    P.push({line:ant,w:0.8,ow:1.5,tone:'steel'}); P.push({p:circP(ax,ay,1.3),tone:'red',y0:ay-1.3,y1:ay+1.3});
    P.push({p:rrP(-15.8,-10.6,3.6,2,0.8),tone:'steel',flat:true});
    P.push({line:[[-9,-8],[-5,-18],[6,-18],[11,-8]],w:2.6,tone:'steel'});
    barrel(1,-18,19,4);
    P.push({p:polyP([[-17,-9],[13,-9],[18,-3],[16,2],[-17,2]]),tone:'team',y0:-9,y1:2});
    P.push({p:rrP(-15,-6,5,4,1),tone:'steel',y0:-6,y1:-2});
    lamp(16,-4,1.8,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id))); // headlamp breathes
    wheel(-11,6.5); wheel(11,6.5);
  } else if(q.type==='mortar'){
    barrel(5,-11,14,9);
    P.push({p:rrP(-19,-8,38,11,3),tone:'team',y0:-8,y1:3});
    P.push({p:rrP(-19,-19,14,11.5,3),tone:'team',y0:-19,y1:-7.5});
    P.push({p:rrP(-11,-17,5.5,5,1.5),tone:'glass',y0:-17,y1:-12});
    P.push({p:rrP(-2,-11.5,14,5,2),tone:'steel',y0:-11.5,y1:-6.5});
    wheel(-12,6); wheel(12,6);
  } else if(q.type==='rocket'){
    barrel(-8,-13,17,5);
    P.push({p:rrP(-18,-8,36,10,4),tone:'team',y0:-8,y1:2});
    P.push({p:rrP(2,-7,12,4.5,1.5),tone:'glass',y0:-7,y1:-2.5});
    P.push({p:rrP(-17,-17,15,8.5,2),tone:'steel',y0:-17,y1:-8.5});
    [-13.5,-9.5,-5.5].forEach((x,i)=>lamp(x,-12.8,1.6,lampL(q,0.18+0.82*Math.pow(Math.max(0,Math.cos(2*Math.PI*(t*1.1-i/3))),3)),'red')); // chase rear to front
    wheel(-11,6); wheel(11,6);
  } else if(q.type==='drifter'){
    // balloon: bobs, leans downwind and flutters (more in a stiff wind); a wreck's balloon goes slack and flops down beside it, lying flat
    const dd=q.dead?clamp(q.deathT/1.5,0,1):0, still=q.preview||reduceMotion||q.dead, fl=still?0:1+Math.abs(wind)*0.2;
    const R=q.dead?(1-Math.pow(1-Math.min(1,q.deathT/0.6),3))*q.deathSpin*1.25:0; // the wreck's roll, as drawVehicle turns it
    const bob=Math.sin(t*1.6+q.x)*2, lean=q.preview?0:wind*0.5*q.facing, sw=fl*Math.sin(t*6.3+q.id*2)*0.025;
    const rot=(fl*(Math.sin(t*4.7+q.id)*0.035+Math.sin(t*7.9+q.x)*0.015)+lean*0.03)*(1-dd)-dd*R*q.facing;
    const ba=8*(1+sw+dd*0.2), bb=9.5*(1-sw-dd*0.6), bx=lean+(q.facing*Math.sin(R)*9-lean)*dd, by=-30+bob+(Math.cos(R)*9+17-bob)*dd, tl=(bb-2.5)*(1-dd);
    const b=new Path2D(); b.ellipse(bx,by,ba,bb,rot,0,7);
    P.push({line:[[0,-13],[bx-Math.sin(rot)*tl,by+Math.cos(rot)*tl]],w:1,tone:'steel'});
    P.push({p:b,tone:'balloon',y0:by-bb,y1:by+bb});
    barrel(3,-10,15,4);
    P.push({p:ellP(0,-5,16,9),tone:'team',y0:-14,y1:4});
    P.push({p:ellP(6,-7,5,3.5),tone:'glass',y0:-10.5,y1:-3.5});
    wheel(-9,4.5,4); wheel(9,4.5,4);
  }
  return P;
}

// muzzle flash per vehicle: t = seconds on screen (2-3 frames), L/W = starburst length/width, n = spikes,
// smoke = puffs, rise = extra lift for them, glow = bloom flash radius; the rocket's backblast leaves the rear of the launcher instead
const MUZ={
  tank:{t:0.06,L:15,W:9,n:7,smoke:4,sr:5,rise:0,glow:16},
  buggy:{t:0.04,L:8,W:5,n:5,smoke:2,sr:3,rise:0,glow:10},
  mortar:{t:0.06,L:17,W:6.5,n:6,smoke:5,sr:4.5,rise:0.6,glow:15},
  rocket:{t:0.07,L:13,W:7,n:6,smoke:5,sr:4.5,rise:0.3,glow:16,back:true},
  drifter:{t:0.04,L:6,W:5.5,n:6,smoke:2,sr:3,rise:0.2,glow:9}
};
// aim angle is in world space; turn it into the vehicle's tilted, mirrored frame
function localAim(q,a,slope){ const th=Math.atan2(-Math.sin(a),q.facing*Math.cos(a))-slope; return Math.atan2(Math.sin(th),q.facing*Math.cos(th)); }
// world position and outward direction of the drawn muzzle (or the rocket's rear) for smoke and glow
function muzzleTip(q){
  const xi=clamp(Math.round(q.x),5,WORLD_W-6), slope=ground?Math.atan2(ground[xi+4]-ground[xi-4],8):0, a=q.angle*Math.PI/180;
  const g=vehicleParts(q,localAim(q,a,slope),0).gun, back=MUZ[q.type].back, X=q.facing*(back?g.x:g.tx), Y=back?g.y:g.ty;
  const rx=Math.cos(slope)*X-Math.sin(slope)*Y, ry=Math.sin(slope)*X+Math.cos(slope)*Y, s=back?-1:1;
  return {x:q.x+1.3*rx, y:q.y+2+1.3*(ry-2), dx:s*q.facing*Math.cos(a), dy:-s*Math.sin(a)};
}
// flat cel starburst in lamp tones, pointing along +x; k shrinks it as the flash dies, odd frames turn it half a spike
function drawBurst(M,k,ink,odd){
  const star=f=>{ ctx.beginPath(); for(let i=0;i<M.n*2;i++){ const a=(i+(odd?1:0))*Math.PI/M.n, r=(i%2?0.42:1)*f;
    const x=Math.cos(a)*r*(Math.cos(a)>0?M.L:M.L*0.35), y=Math.sin(a)*r*M.W; i?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.closePath(); };
  ctx.save(); ctx.translate(M.L*0.22*k,0); const f=0.55+0.45*k;
  star(f); ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*2/1.3; ctx.stroke(); ctx.fillStyle=TONES.lamp.lo; ctx.fill();
  star(f*0.7); ctx.fillStyle=TONES.lamp.mid; ctx.fill(); star(f*0.4); ctx.fillStyle=TONES.lamp.hi; ctx.fill();
  ctx.restore();
}

function drawVehicle(q,t){
  const V=VEH[q.type]; const xi=clamp(Math.round(q.x),5,WORLD_W-6);
  // menu previews (q.preview) stand level and in still air, whatever the last match left behind
  const slope=ground&&!q.preview?Math.atan2(ground[xi+4]-ground[xi-4],8):0;
  const hot=q===players[cur]&&(phase==='aim'||phase==='banner');
  const recoil=q.recoil||0, live=!q.preview&&!reduceMotion;
  // squash on firing: squat then overshoot into a little stretch as the recoil dies away
  const rk=recoil/6, sq=live?0.09*rk*Math.cos((1-rk)*Math.PI*1.5):0;
  // knockback: a springy shove away from the blast plus a tip onto the far wheel, for looks only (q.x/q.y never move)
  const ku=q.kickT>0?1-q.kickT/0.4:1, kw=live&&ku<1?Math.exp(-4*ku)*Math.sin(2*Math.PI*ku)*2.25:0, kick=(q.kick||0)*kw;
  const frac=q.hp/V.hp; const dead=!!q.dead;
  const dk=dead?Math.min(1,q.deathT/0.6):0; const ease=dk<1?1-Math.pow(1-dk,3):1; // flip onto its side
  const ls=Math.sign(SUN.x-q.x)||1;
  ctx.save(); ctx.translate(q.x,q.y+2); ctx.scale(1.3,1.3); ctx.translate(-q.x,-q.y-2);
  // contact shadow and a long cast shadow away from the sun, soft to match the backdrop lighting
  const sh=ctx.createRadialGradient(q.x,q.y+7,2,q.x,q.y+7,V.w*0.7);
  sh.addColorStop(0,'rgba(16,14,40,.45)'); sh.addColorStop(1,'rgba(16,14,40,0)');
  ctx.fillStyle=sh; ctx.save(); ctx.translate(q.x,q.y+7); ctx.scale(1,0.35); ctx.beginPath(); ctx.arc(0,0,V.w*0.7,0,7); ctx.fill(); ctx.restore();
  { const cs=ctx.createRadialGradient(0,0,2,0,0,V.w*0.9); cs.addColorStop(0,'rgba(16,14,40,.3)'); cs.addColorStop(1,'rgba(16,14,40,0)');
    ctx.save(); ctx.translate(q.x-ls*V.w*0.5,q.y+6); ctx.scale(1,0.2); ctx.fillStyle=cs; ctx.beginPath(); ctx.arc(0,0,V.w*0.9,0,7); ctx.fill(); ctx.restore(); }
  // body frame: tilt with the slope (plus the death spin), then mirror so parts always face right
  const rot=slope+(dead?ease*q.deathSpin*1.25:0);
  // the body bobs over planted wheels: a slow idle float, plus suspension bounce tied to distance driven (q.drv fades it in and out)
  const od=q.odo||0, bob=dead?0:Math.sin(t*3+q.x)*0.4+(live&&q.drv?q.drv*(BOUNCE[q.type]||0.7)*(Math.sin(od*0.42)*0.7+Math.sin(od*1.13+1)*0.3):0);
  ctx.save(); ctx.translate(q.x-q.facing*recoil+kick*7,q.y+(dead?ease*3:0)); ctx.rotate(rot);
  if(kick){ const px=Math.sign(kick)*V.w*0.4; ctx.translate(px,9); ctx.rotate(kick*0.1); ctx.translate(-px,-9); }
  if(sq){ ctx.translate(0,9); ctx.scale(1+sq*0.6,1-sq); ctx.translate(0,-9); } // anchored at the wheels
  if(dead) ctx.translate(0,-ease*4);
  ctx.scale(q.facing,1);
  // a wreck's barrel drops
  const a=dead?(q.angle*Math.PI/180)*(1-ease)+ease*0.1:q.angle*Math.PI/180;
  const phi=localAim(q,a,slope);
  const P=vehicleParts(q,phi,t);
  const team=TEAM[q.id]||TEAM[0], ink=dead?'#1c1c24':team.ink;
  const hurt=dead?0:(frac<0.3?0.3:(frac<0.6?0.12:0)); // damaged hulls darken
  const teamTone=dead?TONES.dead:hurt?{hi:mixHex(team.hi,'#2a2230',hurt),mid:mixHex(team.mid,'#2a2230',hurt),lo:mixHex(team.lo,'#2a2230',hurt)}:team;
  const sunSide=ls*q.facing, roll=od*q.facing; // distance rolled in the mirrored local frame, so wheels and treads turn the right way either side
  const up=p=>{ const b=p.gnd?0:bob; if(b) ctx.translate(0,b); return b; };
  ctx.lineJoin='round'; ctx.lineCap='round';
  // outline pass: silhouette only, since the fills below cover the inner half of every stroke
  ctx.strokeStyle=ink;
  for(const p of P){ const b=up(p); if(p.line){ ctx.lineWidth=p.w+(p.ow||OW*2/1.3); strokeLine(p.line); } else { ctx.lineWidth=OW*2/1.3; ctx.stroke(p.p); } if(b) ctx.translate(0,-b); }
  // fill pass: flat base, then lit top band and shadow bottom band clipped to the part
  for(const p of P){
    const tn=p.tone==='team'?teamTone:(dead&&p.tone!=='rubber'?TONES.dead:TONES[p.tone]), b=up(p);
    if(p.line){ ctx.strokeStyle=tn.mid; ctx.lineWidth=p.w; strokeLine(p.line); if(b) ctx.translate(0,-b); continue; }
    const dim=p.lamp&&!dead&&p.lamp.L<1?mixHex(mixHex(tn.lo,'#2a2230',0.45),tn.mid,p.lamp.L):null; // a lamp between blinks
    ctx.fillStyle=dim||tn.mid; ctx.fill(p.p);
    ctx.save(); ctx.clip(p.p);
    if(p.flat){ ctx.fillStyle=tn.hi; ctx.fill(p.p); ctx.translate(0,1.4); ctx.fillStyle=tn.mid; ctx.fill(p.p); }
    else if(p.hub){ ctx.translate(p.hub.x,p.hub.y); ctx.rotate(roll/p.hub.R); ctx.strokeStyle=tn.lo; ctx.lineWidth=0.9;
      ctx.beginPath(); ctx.moveTo(-p.hub.r,0); ctx.lineTo(p.hub.r,0); ctx.moveTo(0,-p.hub.r); ctx.lineTo(0,p.hub.r); ctx.stroke(); }
    else if(p.lamp){ if(!dead){ ctx.globalAlpha=p.lamp.L; ctx.fillStyle=tn.hi; ctx.beginPath(); ctx.arc(p.lamp.x-p.lamp.r*0.3,p.lamp.y-p.lamp.r*0.3,p.lamp.r*0.5,0,7); ctx.fill(); } }
    else { const h=p.y1-p.y0;
      ctx.fillStyle=tn.lo; ctx.fillRect(-40,p.y0+h*0.62,80,h);
      ctx.fillStyle=tn.hi; ctx.fillRect(-40,p.y0-1,80,h*0.26+1);
      if(p.tone==='team'){
        // the side facing the sun catches light, the far side falls into shade
        ctx.globalAlpha=0.55; ctx.fillStyle=tn.hi; ctx.fillRect(sunSide>0?V.w/2-6:-V.w/2-34,p.y0,40,h*0.62);
        ctx.globalAlpha=0.35; ctx.fillStyle=tn.lo; ctx.fillRect(sunSide>0?-V.w/2-34:V.w/2-6,p.y0,40,h); ctx.globalAlpha=1;
        if(h>6&&!dead){ ctx.fillStyle='rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(-12,p.y0+h*0.1,5,1.8,0.9); ctx.fill(); }
      }
      if(p.tread) treadCleats(roll,ink);
    }
    ctx.restore();
    if(!p.hub){ ctx.strokeStyle=ink; ctx.lineWidth=OW*0.7/1.3; ctx.stroke(p.p); } // thin inner line between parts
    if(b) ctx.translate(0,-b);
  }
  ctx.translate(0,bob); // the rest rides on the body
  // after dark lit lamps throw a small soft glow (a purely decorative extra, so it goes with the post pass)
  const nk=q.preview?0:SCENE.time.inkNight/0.55;
  if(FX.post&&!dead&&nk>0.2){ ctx.globalCompositeOperation='lighter';
    for(const p of P) if(p.lamp){ const l=p.lamp, c=p.tone==='red'?'255,90,70':'255,210,110', g=ctx.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r*4.5);
      g.addColorStop(0,`rgba(${c},${0.45*nk*l.L})`); g.addColorStop(1,`rgba(${c},0)`); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(l.x,l.y,l.r*4.5,0,7); ctx.fill(); }
    ctx.globalCompositeOperation='source-over'; }
  // flat scorch blotches and a glowing crack as HP drops
  if(frac<0.6||dead){
    const n=dead?5:(frac<0.3?4:2); ctx.fillStyle='rgba(38,24,30,.7)';
    for(let i=0;i<n;i++){ ctx.beginPath(); ctx.ellipse(Math.sin(i*2.1+q.id*3)*V.w*0.3,-5-((i*7+q.id*5)%8),2.6+(i%3),1.8+(i%2),i,0,7); ctx.fill(); }
    if(frac<0.3||dead){ ctx.strokeStyle='#ff9a3c'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(-6,-3); ctx.lineTo(-2,-8); ctx.lineTo(1,-4); ctx.lineTo(5,-10); ctx.stroke(); }
  }
  // hit flash: the whole silhouette goes white inside its outline for 80 ms (real time, so hit slow-mo doesn't drag it out), then fades
  const hf=q.preview?0:clamp(1-((t-q.hitAt)-0.08)/0.07,0,1)*(reduceMotion?0.45:1); // reduced motion: a soft pale wash, not a white flash
  if(hf>0){ ctx.globalAlpha=hf; ctx.fillStyle=ctx.strokeStyle='#fff';
    for(const p of P){ if(p.gnd) ctx.translate(0,-bob); if(p.line){ ctx.lineWidth=p.w; strokeLine(p.line); } else ctx.fill(p.p); if(p.gnd) ctx.translate(0,bob); } ctx.globalAlpha=1; }
  const M=MUZ[q.type];
  if(q.muzT>0&&!dead&&P.gun){ const g=P.gun; ctx.save(); ctx.translate(M.back?g.x:g.tx,M.back?g.y:g.ty); ctx.rotate(g.phi+(M.back?Math.PI:0));
    drawBurst(M,clamp(q.muzT/M.t,0,1),ink,!reduceMotion&&Math.round(q.muzT*60)%2); ctx.restore(); }
  ctx.restore();
  if(hot&&!dead){ const pulse=0.6+Math.sin(t*4)*0.3; ctx.globalAlpha=pulse; ctx.beginPath(); ctx.moveTo(q.x,q.y-36); ctx.lineTo(q.x-6,q.y-46); ctx.lineTo(q.x+6,q.y-46); ctx.closePath();
    ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*1.4/1.3; ctx.stroke(); ctx.fillStyle=team.mid; ctx.fill(); ctx.globalAlpha=1; }
  ctx.restore();
}
// tank track cleats: ticks set round the belt (a stadium: two straight runs, two half-circle ends), scrolled by the distance rolled
function treadCleats(s,c){
  const L=29, R=5.5, E=Math.PI*R, per=2*L+2*E, n=20; ctx.strokeStyle=c; ctx.lineWidth=0.8; ctx.beginPath();
  for(let i=0;i<n;i++){ let u=((i*per/n+s)%per+per)%per, x, y, nx, ny;
    if(u<L){ x=-14.5+u; y=-2; nx=0; ny=-1; }
    else if((u-=L)<E){ const a=-Math.PI/2+u/R; nx=Math.cos(a); ny=Math.sin(a); x=14.5+nx*R; y=3.5+ny*R; }
    else if((u-=E)<L){ x=14.5-u; y=9; nx=0; ny=1; }
    else { const a=Math.PI/2+(u-L)/R; nx=Math.cos(a); ny=Math.sin(a); x=-14.5+nx*R; y=3.5+ny*R; }
    ctx.moveTo(x,y); ctx.lineTo(x-nx*2.2,y-ny*2.2); }
  ctx.stroke();
}
// suspension bounce while driving, per vehicle (world units before the 1.3 draw scale)
const BOUNCE={tank:0.5,buggy:1,mortar:0.7,rocket:0.7,drifter:0.8};
// per frame, from tickEffects: d = distance driven this frame. q.drv eases the bounce in and out; the buggy's antenna
// is a damped spring (q.ant, radians, + = tip forward) leaning into the wind, dragged back while driving and flicked by recoil and knockback
function driveTick(q,d,dt){
  q.drv=d?Math.min(1,(q.drv||0)+dt*10):Math.max(0,(q.drv||0)-dt*6);
  if(q.type!=='buggy') return;
  const dir=Math.sign(d)*q.facing, tgt=clamp(wind*0.025*q.facing,-0.25,0.25)-dir*(0.6+Math.sin((q.odo||0)*0.42)*0.15);
  let v=q.antV||0; const k=reduceMotion?0.4:1;
  if((q.recoil||0)>(q.rc0||0)+1) v+=9*k; // body jerks back, tip lags forward
  if((q.kickT||0)>(q.kt0||0)) v-=Math.sign(q.kick||0)*q.facing*7*k;
  q.rc0=q.recoil||0; q.kt0=q.kickT||0;
  v+=((tgt-(q.ant||0))*170-v*(reduceMotion?14:3.2))*dt; q.antV=v; q.ant=clamp((q.ant||0)+v*dt,-1,1);
}
function strokeLine(pts){ ctx.beginPath(); pts.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.stroke(); }
