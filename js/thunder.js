// The Thunderbird's wind and lightning: its arcs reach a little way upwind but far downwind (more, the stronger the wind), so the
// wind both carries its shots and aims its lightning. Ball Lightning arcs to each vehicle it passes; Chain Lightning jumps on from
// where it strikes, only downwind; a Gale Feather's gust reaches farther downwind and pushes vehicles that way (impact in combat.js).
// Its lightning is gold, where the weather's and the Thunderhead's are blue, and it never hurts the Thunderbird that called it;
// it does hurt teammates, as blasts and stink do.
'use strict';

// arc reach: ARC_UP world units upwind (and in a calm), plus ARC_W per unit of wind downwind (so up to 200 at wind 10)
const ARC_UP=40, ARC_W=16, ARC_DMG=14; // (ARC_DMG: what a Ball Lightning arc costs each vehicle it reaches, once a flight)
// Chain Lightning: its jumps reach CHAIN_K times as far as an arc, each one CHAIN_WAIT frames after the last, costing CHAIN_DMG
const CHAIN_K=1.6, CHAIN_WAIT=10, CHAIN_DMG=24;
// Gale Feather's gust: its blast reaches 1 + GUST_DOWN per unit of wind times as far downwind, 1 - GUST_UP per unit as far upwind
// (about three times as far one way as the other at wind 10); GUST_SHOVE sizes its push (shove in combat.js)
const GUST_DOWN=0.1, GUST_UP=0.035, GUST_SHOVE=34;
const GOLD_TXT='#ffe27a';

// how far an arc reaches toward something dx away (+ = to the right) in wind w
function arcReach(dx,w){ return ARC_UP+(w&&Math.sign(dx)===Math.sign(w)?Math.abs(w)*ARC_W:0); }
// is vehicle q within k times an arc's reach of (x,y), in wind w? Measured to its hull, not its middle
function inArc(x,y,q,w,k=1){
  const b=VEH_BOX[q.type], cx=q.x, cy=q.y-b.cy;
  return Math.max(0,Math.hypot(cx-x,cy-y)-b.rx*0.6)<=arcReach(cx-x,w)*k;
}
// a jagged channel from (x0,y0) to (x1,y1) in any direction, zig-zagging up to j either side of the straight line; r: a random source
function arcPath(x0,y0,x1,y1,j,r=Math.random){
  const L=Math.hypot(x1-x0,y1-y0), n=Math.max(3,Math.ceil(L/14)), nx=-(y1-y0)/(L||1), ny=(x1-x0)/(L||1), pts=[[x0,y0]];
  for(let i=1;i<n;i++){ const u=i/n, o=(r()*2-1)*j*Math.sin(u*Math.PI); pts.push([x0+(x1-x0)*u+nx*o,y0+(y1-y0)*u+ny*o]); }
  pts.push([x1,y1]); return pts;
}
// a gold bolt between two points (drawn by fx.js), w times as thick, with sparks where it lands
function goldZap(x0,y0,x1,y1,life=0.26,w=1){
  effects.push({kind:'zap',gold:true,w,pts:arcPath(x0,y0,x1,y1,Math.min(14,Math.hypot(x1-x0,y1-y0)*0.12)),life,max:life});
  for(let i=0;i<5;i++){ const a=Math.random()*Math.PI*2, sp=1+Math.random()*2.5;
    particles.push({x:x1,y:y1,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-1,life:0.25+Math.random()*0.2,s:1.6,kind:'spark',c:'#ffd84a'}); }
}
// lightning striking vehicle q from (x,y): a gold bolt to its hull (w times as big: a jump's is bigger), its flash there, and dmg
// (twice that once double damage is on), with its owner's affinity (affinity.js)
function zapVehicle(pr,q,x,y,dmg,w=1){
  const b=VEH_BOX[q.type], tx=q.x+(Math.random()*2-1)*b.rx*0.3, ty=q.y-b.cy+(Math.random()*2-1)*b.ry*0.3;
  goldZap(x,y,tx,ty,0.26*Math.sqrt(w),w); strikeFx(tx,ty,w);
  damage(q,Math.round(dmg*(doubleOn?2:1)*affK(pr.owner,q)),GOLD_TXT,x,undefined,pr.owner);
  if(!reduceMotion){ cam.bump=Math.max(cam.bump,0.05); shake=Math.max(shake,3); }
}

/* ---------- Ball Lightning ---------- */
// in flight: an arc to each vehicle it comes within reach of, once each (never its own Thunderbird)
function ballArcs(pr){
  const z=pr.zapped||(pr.zapped={});
  for(const q of players){ if(q===pr.owner||q.hp<=0||q.sunk||z[q.id]) continue;
    if(inArc(pr.x,pr.y,q,wind)){ z[q.id]=true; zapVehicle(pr,q,pr.x,pr.y,ARC_DMG); } }
}

/* ---------- Chain Lightning ---------- */
// where it strikes (its thunderclap: thunderImpact), the jumps start. The vehicle it struck head-on has had its share
function chainOf(pr){
  const hit={}; if(pr.direct) hit[pr.direct.id]=true;
  return {x:pr.x,y:pr.y,px:pr.x,py:pr.y,owner:pr.owner,arm:pr.arm,look:'chain',chain:{hit,left:pr.arm.chain,t:CHAIN_WAIT},dmg:0,splash:0,crater:0,windF:0,splits:0,r:1,
    age:OWN_AGE,air:0,trail:[],bounces:0,chute:false,burn:0,pierce:0,wait:0,gun:false,vx:0,vy:0};
}
// one frame of the chain: when its pause is up it jumps to the nearest vehicle downwind within reach that it hasn't struck yet (never
// its own Thunderbird). In a calm there is no downwind, so it never jumps. False once it's done
function chainStep(pr){
  const c=pr.chain; pr.age++;
  if(--c.t>0) return true;
  let q=null, qd=Infinity;
  if(wind) for(const o of players){ if(o===pr.owner||o.hp<=0||o.sunk||c.hit[o.id]) continue;
    const dx=o.x-pr.x; if(Math.sign(dx)!==Math.sign(wind)||!inArc(pr.x,pr.y,o,wind,CHAIN_K)) continue;
    const d=Math.abs(dx); if(d<qd){ q=o; qd=d; } }
  if(!q) return false;
  c.hit[q.id]=true; c.left--; c.t=CHAIN_WAIT;
  const y=q.y-VEH_BOX[q.type].cy; zapVehicle(pr,q,pr.x,pr.y,CHAIN_DMG,1.7);
  pr.px=pr.x; pr.py=pr.y; pr.x=q.x; pr.y=y; cam.hitX=q.x;
  return c.left>0;
}

/* ---------- hit effects ---------- */
// The Thunderbird's hits are lightning, not fire: a white-gold plasma flash, forked bolts bursting out of it, arcs crawling over the
// ground, gold shock rings, a flash over the whole sky for the big ones and static that crackles on after; the feather's gust adds a
// whirl of wind tearing off downwind and loose gold down. Each piece is a 'tfx' effect (drawTfx, from fx.js). Forks, crawls and the
// thunderclap's column pick a new path every couple of frames, so they flicker; reduced motion holds them still and drops the crackle
const TFX_GOLD='#ffd84a', TFX_HALO='rgba(255,196,70,.5)', TFX_CORE='#fffbe8';
// the lightning's colours: the Thunderbird's gold, and the blue of the weather's and a Drifter's Thunderhead's (stormHit in hits.js,
// via tfx's pal). line, halo, core: a bolt's body, glow and white heart; glow, sky: bloom and sky-flash 'r,g,b'; orb: the flash's three rings
const TPAL={gold:{line:TFX_GOLD,halo:TFX_HALO,core:TFX_CORE,glow:'255,205,90',sky:'255,214,130',orb:['255,248,210','255,214,90','255,180,60']},
  blue:{line:'#dfe8ff',halo:'rgba(140,170,255,.45)',core:'#ffffff',glow:'170,195,255',sky:'170,195,255',orb:['228,238,255','150,185,255','110,140,255']}};
function tfx(type,x,y,o){ const e=Object.assign({kind:'tfx',type,x,y,life:0.4},o); e.max=e.life; effects.push(e); return e; }
// n forked bolts bursting from (x,y), about len long and w thick, fanned spread radians round a0: by default up and out (the ground
// takes the rest)
function forks(x,y,n,len,w=1,life=0.32,a0=-Math.PI/2,spread=2.6,pal){
  tfx('forks',x,y,{life,w,pal,bolts:Array.from({length:n},(_,i)=>({a:a0+(n>1?i/(n-1)-0.5:0)*spread+(Math.random()*2-1)*0.25,L:len*(0.6+Math.random()*0.5)}))});
}
function goldSparks(x,y,n,sp){
  for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2, v=sp*(0.35+Math.random());
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1.5,life:0.35+Math.random()*0.45,s:1.6+Math.random()*1.6,kind:'spark',c:Math.random()<0.3?TFX_CORE:TFX_GOLD}); }
}
// a gold feather torn loose, fluttering down on the wind like confetti (flutter in effects.js) and lying a moment where it lands
function plume(x,y,d){
  particles.push({kind:'plume',x:x+(Math.random()*2-1)*8,y,vx:(Math.random()*2-1)*4+d*2.5,vy:-3-Math.random()*5,life:2.6+Math.random(),s:4+Math.random()*2.5,
    rot:Math.random()*6,spin:reduceMotion?0:(Math.random()*2-1)*0.2,fp:Math.random()*6,fsp:reduceMotion?0:0.1+Math.random()*0.15,ph:Math.random()*6});
}
// a shot of the Thunderbird's has gone off at pr (impact in combat.js, after the crater and its debris)
function thunderImpact(pr,splash){
  const x=pr.x, y=pr.y, g=surfAt(x,y-4), gy=g<Infinity&&g-y<40?g:null, A=pr.arm;
  if(A.gust){ // Gale Feather: a whirl of wind tearing off downwind with lightning riding it, a shock ring stretched that way, static,
    // and loose gold down
    const d=Math.sign(wind), k=Math.abs(wind)/10;
    tfx('sky',x,y,{life:0.14,a:0.12});
    tfx('orb',x,y,{life:0.26,r:splash*0.4});
    if(d) forks(x,y-6,3,splash*(0.9+k*1.6),1.1,0.4,d>0?-0.18:Math.PI+0.18,0.6); // the crack riding the gust downwind, low over the ground
    tfx('ring',x,y,{life:0.5,r:splash*1.1,sx:1+k*0.9,dx:d*splash*0.6*k});
    tfx('gust',x,y-16,{life:0.8,d,L:70+k*230,r:splash*0.55});
    forks(x,y,5,splash*0.7,0.75,0.26);
    if(gy!==null) tfx('crawl',x,gy,{life:0.45,L:splash*0.9});
    tfx('crackle',x,y,{life:0.6,r:splash*0.5});
    for(let i=0;i<16;i++) plume(x,y-6,d);
    for(let i=0;i<9;i++){ const s=d||(i%2?1:-1), sp=1.6+k*3+Math.random()*1.5; // puffs of air streaking off downwind (both ways in a calm)
      effects.push({kind:'smoke',x:x+(Math.random()*2-1)*10,y:y-6-Math.random()*16,r:5+Math.random()*4,vx:s*sp,vy:-0.3-Math.random()*0.4,life:0.5+Math.random()*0.3,max:0.8}); }
    goldSparks(x,y,16,4);
    return; }
  if(A.arc){ // Ball Lightning: the ball bursts into plasma
    tfx('sky',x,y,{life:0.2,a:0.18});
    tfx('orb',x,y,{life:0.34,r:splash*0.55});
    tfx('ring',x,y,{life:0.5,r:splash*1.4});
    forks(x,y,8,splash*1.15,1,0.38);
    if(gy!==null) tfx('crawl',x,gy,{life:0.65,L:splash*1.7});
    tfx('crackle',x,y,{life:1,r:splash*0.8});
    goldSparks(x,y,28,6);
    return; }
  // Chain Lightning: a thunderclap, lightning leaping up from the strike into the sky, before it jumps on
  tfx('sky',x,y,{life:0.32,a:0.32});
  tfx('pillar',x,gy??y,{life:0.5});
  tfx('orb',x,y,{life:0.42,r:splash*0.7});
  tfx('ring',x,y,{life:0.55,r:splash*1.6}); tfx('ring',x,y,{life:0.8,r:splash*2.5,thin:true});
  forks(x,y,8,splash*1.35,1.25,0.42);
  if(gy!==null) tfx('crawl',x,gy,{life:0.75,L:splash*2.3});
  tfx('crackle',x,y,{life:1.2,r:splash});
  goldSparks(x,y,44,8);
  if(!reduceMotion){ cam.bump=Math.max(cam.bump,0.14); slowT=Math.max(slowT,0.3); shake=Math.max(shake,10); }
}
// where lightning strikes a vehicle (an arc or a jump): a flash, a few forks and sparks on its hull; w sizes it (a jump is bigger)
function strikeFx(x,y,w){
  tfx('orb',x,y,{life:0.2+0.06*w,r:6+8*w});
  forks(x,y,2+Math.round(2*w),16+18*w,0.6+0.25*w,0.22);
  if(w>1){ tfx('ring',x,y,{life:0.4,r:40*w}); tfx('sky',x,y,{life:0.12,a:0.12}); }
  goldSparks(x,y,8+Math.round(8*w),3+2*w);
}

/* ---------- drawing the hit effects ---------- */
function tfxLine(P,w,ink,pal=TPAL.gold){
  const line=(lw,c)=>{ ctx.strokeStyle=c; ctx.lineWidth=lw; ctx.beginPath(); P.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); };
  line(w*2.6,pal.halo); line(w+OW,ink); line(w,pal.line); line(w*0.42,pal.core);
}
// along the ground from x both ways, about L each side, just over the surface (stopping at a drop or a wall)
function crawlPaths(e,L){
  return [-1,1].map(s=>{ const pts=[]; let py=e.y;
    for(let d=0;d<=L;d+=9){ const px=e.x+s*d; if(px<0||px>=WORLD_W) break; const g=surfAt(px,py-30); if(!(g<Infinity)||Math.abs(g-py)>28) break;
      py=g; pts.push([px,g-1.5-Math.random()*5]); }
    return pts; });
}
function drawTfx(e,glows,ink){
  const f=clamp(e.life/e.max,0,1), u=1-f, T=e.type, pal=e.pal||TPAL.gold, O=pal.orb;
  const fk=Math.floor(e.life*30), regen=e.paths===undefined||!reduceMotion&&e.fk!==fk; e.fk=fk; // a new path every couple of frames
  const flick=reduceMotion?1:0.55+0.45*Math.abs(Math.sin(e.life*70));
  ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round';
  if(T==='orb'){ // the plasma flash: swells fast, then fades as it shrinks back
    const r=e.r*(u<0.15?u/0.15:1-(u-0.15)*0.55);
    ctx.globalAlpha=f; stampGlow(ctx,glowSprite('tOrb'+O[0],64,[[0,'rgba(255,255,255,1)'],[0.3,`rgba(${O[0]},.95)`],[0.6,`rgba(${O[1]},.6)`],[1,`rgba(${O[2]},0)`]]),e.x,e.y,r*1.7);
    glows.push({x:e.x,y:e.y,r:e.r*3,c:pal.glow,a:f}); }
  else if(T==='ring'){ // a gold shock ring racing out, flattened like the blast rings (stretched and carried downwind by a gust)
    const r=e.r*(1-Math.pow(1-u,3)), w=(e.thin?1.8:4.5)*f+1, cx=e.x+(e.dx||0)*u, sx=e.sx||1;
    const ring=(lw,c)=>{ ctx.strokeStyle=c; ctx.lineWidth=lw; ctx.beginPath(); ctx.ellipse(cx,e.y,r*sx,r*0.42,0,0,7); ctx.stroke(); };
    ctx.globalAlpha=f; ring(w+OW*2,ink); ring(w,pal.line); ring(w*0.35,pal.core); }
  else if(T==='forks'){ // forked bolts growing out of the flash
    if(regen) e.paths=e.bolts.map(b=>{ const L=b.L, main=arcPath(e.x,e.y,e.x+Math.cos(b.a)*L,e.y+Math.sin(b.a)*L,L*0.16), m=main[Math.floor(main.length/2)], ba=b.a+(Math.random()<0.5?-0.7:0.7);
      return [main,arcPath(m[0],m[1],m[0]+Math.cos(ba)*L*0.45,m[1]+Math.sin(ba)*L*0.45,L*0.08)]; });
    const grow=Math.min(1,u/0.2); ctx.globalAlpha=f*flick;
    for(const [main,br] of e.paths){ const n=Math.max(2,Math.ceil(main.length*grow)); tfxLine(main.slice(0,n),2.9*e.w,ink,pal); if(grow>0.6) tfxLine(br,1.4*e.w,ink,pal); }
    glows.push({x:e.x,y:e.y,r:e.bolts[0].L*1.2,c:pal.glow,a:0.7*f}); }
  else if(T==='crawl'){ // arcs crawling out over the ground both ways
    if(regen) e.paths=crawlPaths(e,e.L);
    const grow=Math.min(1,u/0.3); ctx.globalAlpha=f*flick;
    for(const P of e.paths){ const n=Math.ceil(P.length*grow); if(n>1){ tfxLine(P.slice(0,n),1.3,ink,pal); const [ex,ey]=P[n-1]; glows.push({x:ex,y:ey,r:22,c:pal.glow,a:0.6*f}); } } }
  else if(T==='pillar'){ // the thunderclap: lightning leaping up out of the strike into the sky, branching as it goes
    if(regen){ const top=viewTop(), main=boltPath(e.x+(Math.random()*2-1)*40,top,e.x,e.y,18,Math.random), br=[];
      for(let i=0;i<4;i++){ const p=main[1+Math.floor(Math.random()*(main.length-2))], s=Math.random()<0.5?-1:1; br.push(arcPath(p[0],p[1],p[0]+s*(30+Math.random()*50),p[1]-40-Math.random()*60,10)); }
      e.paths=[main,...br]; }
    ctx.globalAlpha=f*flick; e.paths.forEach((P,i)=>tfxLine(P,i?2:4.6,ink));
    const M=e.paths[0]; for(let i=0;i<M.length;i+=4) glows.push({x:M[i][0],y:M[i][1],r:50,c:'255,210,110',a:0.55*f});
    glows.push({x:e.x,y:e.y,r:130,c:'255,215,120',a:f}); }
  else if(T==='crackle'){ // static crackling on over the blast: tiny sparks of lightning here and there
    if(!reduceMotion){ ctx.globalAlpha=f;
      for(let i=0;i<3;i++){ const cx=e.x+(Math.random()*2-1)*e.r, cy=e.y-Math.random()*e.r*0.8, a=Math.random()*Math.PI*2, L=8+Math.random()*14;
        tfxLine(arcPath(cx,cy,cx+Math.cos(a)*L,cy+Math.sin(a)*L,4),0.8,ink,pal); } } }
  else if(T==='gust'){ // a whirl of wind streaks spinning off downwind (spreading out where it is, in a calm)
    const cx=e.x+e.d*e.L*(1-Math.pow(1-u,2)), cy=e.y-u*18, w=2.4*f+0.8;
    const arc=(r,a0,lw,c)=>{ ctx.strokeStyle=c; ctx.lineWidth=lw; ctx.beginPath(); ctx.arc(cx,cy,r,a0,a0+2); ctx.stroke(); };
    for(let i=0;i<5;i++){ const r=(e.r*0.3+i*e.r*0.18)*(0.6+u*0.9), a0=i*1.25+u*7*(e.d||1);
      ctx.globalAlpha=f*0.6; arc(r,a0,w+OW*1.4,ink); ctx.globalAlpha=f; arc(r,a0,w,'#fff8de'); }
    if(e.d) for(let j=0;j<3;j++){ const y=cy-12+j*12, x1=cx+e.d*(10-j*8), x0=x1-e.d*(50+j*18);
      ctx.strokeStyle='#fff8de'; ctx.lineWidth=w*0.8; ctx.globalAlpha=f*0.8; ctx.beginPath(); ctx.moveTo(x0,y); ctx.quadraticCurveTo((x0+x1)/2,y-4,x1,y); ctx.stroke(); } }
  else if(T==='sky'){ // the whole sky flashes gold for an instant
    ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation='lighter';
    ctx.fillStyle=`rgba(${pal.sky},${(e.a||0.2)*f*f*(reduceMotion?0.3:1)})`; ctx.fillRect(0,0,canvas.width,canvas.height); }
  ctx.restore();
}
// a loose gold feather (plume above), turning over as it flutters: its underside darker
function drawPlume(q,ink){
  const fl=Math.cos(q.fp), k=q.s; ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); ctx.scale(1,Math.abs(fl)<0.2?(fl<0?-0.2:0.2):fl);
  ctx.beginPath(); ctx.moveTo(-k*1.9,0); ctx.quadraticCurveTo(0,-k*1.1,k*1.9,0); ctx.quadraticCurveTo(0,k*0.8,-k*1.9,0);
  ctx.restore(); ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW; ctx.stroke(); ctx.fillStyle=fl<0?TONES.golddk.mid:TONES.gold.hi; ctx.fill();
}
