// Explosion, smoke, debris, splash drops, confetti and thunderhead-lightning drawing, blast light and cooling crater embers, plus the bloom/grading/vignette/grain post pass
'use strict';

// post: the menu toggle for the post-processing pass. tier: how much of it runs (main.js lowers it when frames run slow, before
// turning the pass off): 3 all of it, 2 without the grain, 1 without the bloom too (grading and vignette only)
const FX={post:true, tier:3};
let bloomCv=null, bloomBlurCv=null, grainCv=null, grainPat=null, vignetteCv=null;

// Soft round glows (sparks, blast flashes, shell halos, the bloom's lights) are painted once per look, rad pixels in radius,
// and then stamped with drawImage and globalAlpha, instead of building a fresh radial gradient for each of them every frame
// (a busy explosion has hundreds). stops: [offset, colour] as for a gradient. The looks come from a short fixed list (ember glows are held
// to a few steps of their cooling), so the cache stays small; a runaway set of looks just starts it over.
const glowSprites=new Map();
function glowSprite(key,rad,stops){
  let cv=glowSprites.get(key); if(cv) return cv;
  if(glowSprites.size>=160) glowSprites.clear();
  cv=document.createElement('canvas'); cv.width=cv.height=rad*2;
  const c=cv.getContext('2d'), g=c.createRadialGradient(rad,rad,0,rad,rad,rad); for(const [o,col] of stops) g.addColorStop(o,col);
  c.fillStyle=g; c.fillRect(0,0,rad*2,rad*2); glowSprites.set(key,cv); return cv;
}
// stamps glow sprite cv at (x,y), r in radius, on c (in whatever space c is drawing in)
function stampGlow(c,cv,x,y,r){ c.drawImage(cv,x-r,y-r,r*2,r*2); }
// The looks, each a sprite by its key (the ones every match meets are made while it loads: warmGlows in loading.js): a spark in
// colour c (hex); a blast flash tinted c (an rgb triple, hits.js) or untinted at this time of day (nk: nightK); the bloom's light
// in c; a hot shell's halo, or a cool one's (shells.js); the Phoenix's plasma in its palette's orb colours (thunder.js)
const sparkGlow=c=>glowSprite('spark'+c,32,[[0,'#fff6d0'],[0.5,c],[1,'rgba(255,150,60,0)']]);
const flashGlow=(c,nk)=>c?glowSprite('flash:'+c,128,[[0,'rgba(255,255,255,.95)'],[0.35,`rgba(${c},.8)`],[1,`rgba(${c},0)`]])
  :glowSprite('flash'+nk,128,[[0,`rgba(255,${255-15*nk|0},${230-50*nk|0},${0.85+0.15*nk})`],[0.35,'rgba(255,190,90,0.8)'],[1,'rgba(255,120,50,0)']]);
const bloomGlow=c=>glowSprite('bloom'+c,64,[[0,`rgb(${c})`],[0.5,`rgba(${c},0.35)`],[1,`rgba(${c},0)`]]);
const haloGlow=cool=>cool?glowSprite('haloCool',32,[[0,'rgba(200,240,255,.6)'],[0.45,'rgba(120,200,255,.22)'],[1,'rgba(255,150,80,0)']])
  :glowSprite('haloHot',32,[[0,'rgba(255,220,140,.5)'],[0.45,'rgba(255,160,80,.2)'],[1,'rgba(255,150,80,0)']]);
const orbGlow=O=>glowSprite('tOrb'+O[0],64,[[0,'rgba(255,255,255,1)'],[0.3,`rgba(${O[0]},.95)`],[0.6,`rgba(${O[1]},.6)`],[1,`rgba(${O[2]},0)`]]);
const nightK=()=>SCENE.time.inkNight/0.55; // 0 at noon, 1 at night: flash and ring stay subtle by day, and read after dark without blowing out to white

function drawEffects(glows,ink){
  const W=canvas.width, H=canvas.height;
  // smoke behind, then chunks, then flash and ring on top. Smoke is cartoon puffs: outline, base, lit top-left.
  // outline every puff first, then fill them, so a cluster of puffs reads as one cloud
  const puffs=[], M=ctx.getTransform(), off=(x,y,r)=>{ const sx=M.a*x+M.e, sy=M.d*y+M.f, sr=M.a*r; return sx+sr<0||sx-sr>W||sy+sr<0||sy-sr>H; }; // out of view
  for(const e of effects){ if(e.kind!=='smoke'||e.delay>0||off(e.x,e.y,e.r*1.7)) continue; const f=1-clamp(e.life/e.max,0,1);
    const fire=e.fire&&f<0.38;
    const col=e.col&&!fire?e.col:fire?(f<0.12?['#fffbe0','#ffe27a']:f<0.25?['#ffe27a','#ffb02e']:['#ffb02e','#f0632a']):e.dark?['#6e6a7a','#46424f']:e.gas?['#e6f2a8','#a9c25a']:e.steam?['#ffffff','#dfe9f4']:['#dde0ea','#a3a8be'];
    if(fire) glows.push({x:e.x,y:e.y,r:e.r*1.6,c:'255,170,80',a:0.5*(1-f/0.38)});
    const r=e.r*(f>0.75?1-(f-0.75)*3.2:1); if(r>0.3) puffs.push({x:e.x,y:e.y,r,col,a:Math.min(1,e.life*2)*(e.dark?0.9:0.85),faint:e.faint}); }
  for(const e of effects) if(e.kind==='gwave'&&!(e.delay>0)) wavePuffs(e,puffs);
  // smoke from damaged vehicles is drawn solid on its own layer, then laid over the frame at 25%,
  // so each puff's outline doesn't show through its fill. Each cluster of puffs (FAINT_GAP apart) gets a layer of its own, covering
  // only its puffs, rather than one stretched over every damaged vehicle on screen (it runs most frames once vehicles are hurt)
  const faint=puffs.filter(u=>u.faint).sort((a,b)=>a.x-b.x);
  for(let i=0,n=0;i<faint.length;n++){ let j=i+1; while(j<faint.length&&faint[j].x-faint[j-1].x<FAINT_GAP) j++;
    faintLayer(faint.slice(i,j),n,M,W,H,ink); i=j; }
  drawPuffs(ctx,puffs.filter(u=>!u.faint),ink);
  ctx.globalAlpha=1;
  for(const q of particles){ if(off(q.x,q.y,(q.s||4)*2.5+18)) continue; // (reach: a ribbon or feather is about 2 sizes long)
    ctx.globalAlpha=clamp(q.life,0,1);
    if(q.kind==='dirt'){ // a lumpy clod: six corners at their own reach (from its size, so each keeps its shape), then a lit top
      ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); const k=q.s;
      ctx.beginPath(); for(let i=0;i<6;i++){ const a=i*Math.PI/3, r=k*(0.72+0.4*emberHash(q.s*97,i)); i?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r*0.85):ctx.moveTo(r,0); } ctx.closePath();
      ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*1.4; ctx.stroke(); ctx.fillStyle=q.c; ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(-k*0.2,-k*0.3,k*0.45,k*0.28,-0.3,0,7); ctx.fill(); ctx.restore();
    } else if(q.kind==='blade'){ // a grass blade, tumbling (scaleY=cos) as it flutters down
      const fl=Math.cos(q.fp), L=q.s; ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); ctx.scale(1,Math.abs(fl)<0.2?(fl<0?-0.2:0.2):fl);
      ctx.beginPath(); ctx.moveTo(-L,L*0.2); ctx.quadraticCurveTo(0,-L*0.5,L,-L*0.1); ctx.restore();
      ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=1.5+OW*2; ctx.stroke(); ctx.strokeStyle=q.c; ctx.lineWidth=1.5; ctx.stroke();
    } else if(q.kind==='confetti'){ // paper bit: spin, flip (scaleY=cos) to show its darker back, then outline at full weight
      const fl=Math.cos(q.fp), k=q.s; ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); ctx.scale(1,Math.abs(fl)<0.15?(fl<0?-0.15:0.15):fl); ctx.beginPath();
      if(q.rib){ const b=Math.sin(q.ph*2)*k; ctx.moveTo(-k*1.9,-k*0.35); ctx.quadraticCurveTo(0,b-k*0.35,k*1.9,-k*0.35); ctx.lineTo(k*1.9,k*0.35); ctx.quadraticCurveTo(0,b+k*0.35,-k*1.9,k*0.35); ctx.closePath(); }
      else ctx.rect(-k,-k*0.65,k*2,k*1.3);
      ctx.restore(); ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW; ctx.stroke(); ctx.fillStyle=fl<0?q.b:q.c; ctx.fill();
    } else if(q.kind==='plume') drawPlume(q,ink); // a loose gold feather (thunder.js)
    else if(q.kind==='drop'){ ctx.beginPath(); ctx.arc(q.x,q.y,q.s,0,7); ctx.lineWidth=OW; ctx.strokeStyle=ink; ctx.stroke(); ctx.fillStyle=q.c; ctx.fill();
    } else if(q.bit) drawBit(q,ink); // splinters, leaves, bubbles, goo... (hits.js)
    else stampGlow(ctx,sparkGlow(q.c),q.x,q.y,q.s);
  }
  ctx.globalAlpha=1;
  const nk=nightK();
  for(const e of effects){ if(e.delay>0) continue; // (not gone off yet)
    const f=clamp(e.life/e.max,0,1);
    if(e.kind==='flash'){ const r=e.r*(1.3-f*0.6); glows.push({x:e.x,y:e.y,r:r*1.2,c:e.c||'255,210,140',a:f*(0.8-0.25*nk)});
      ctx.globalAlpha=f; stampGlow(ctx,flashGlow(e.c,nk),e.x,e.y,r); ctx.globalAlpha=1; } // (tinted, or the time of day's)
    else if(e.kind==='ring'){ // a shock ring snapping out fast and easing off, its pale band on a faint ink edge
      const g=1-f, r=e.r*(0.2+0.8*(1-(1-g)**3)), w=2+5*f, a=f*(0.55+0.3*nk);
      ctx.save(); ctx.translate(e.x,e.y); ctx.scale(1,0.45); ctx.beginPath(); ctx.arc(0,0,r,0,7);
      ctx.strokeStyle=ink; ctx.globalAlpha=a*0.45; ctx.lineWidth=w+OW*2; ctx.stroke();
      ctx.strokeStyle=e.col?`rgb(${e.col})`:`rgb(${245+10*nk|0},${228-15*nk|0},${190-30*nk|0})`; ctx.globalAlpha=a; ctx.lineWidth=w; ctx.stroke(); ctx.restore(); ctx.globalAlpha=1; }
    else if(e.kind==='pop') drawPop(e,f,ink);
    else if(e.kind==='zap'){ // a bolt: ink edge, blue halo, white core, flickering out (the Phoenix's are gold: thunder.js)
      const a=f*(0.6+0.4*Math.sin(e.life*90)), P=e.pts, line=(w,c)=>{ ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); P.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); };
      ctx.lineJoin='round'; ctx.lineCap='round'; ctx.globalAlpha=a;
      if(e.gold){ const w=e.w||1; line(6*w,'rgba(255,196,70,.5)'); line(2.6*w+OW,ink); line(2.6*w,'#ffd84a'); line(w,'#fffbe8'); }
      else { line(7,'rgba(140,170,255,.45)'); line(3.4+OW,ink); line(3.4,'#dfe8ff'); line(1.4,'#ffffff'); }
      ctx.globalAlpha=1;
      const [gx,gy]=P[P.length-1]; glows.push(e.gold?{x:gx,y:gy,r:40*(e.w||1),c:'255,205,90',a:0.85*f}:{x:gx,y:gy-30,r:70,c:'190,205,255',a:0.9*f}); }
    else if(e.kind==='tfx') drawTfx(e,glows,ink); // the Phoenix's lightning hits (thunder.js)
    else if(e.kind==='qstick') drawQuillStick(e,ink); // a Porcupine's quill standing in the ground (quills.js)
    else if(e.kind==='hfx') drawHfx(e,f,glows,ink); // the animals' own hits (hits.js)
  }
}
// A blast's first instant (blastPop in effects.js): an ink-edged star burst that snaps out past full size and shrinks away,
// with rays shooting out round it. It gives a small blast the punch a shrunken fireball can't. Fire's is gold; e.pal: [rays, body,
// core] for another (hits.js), e.sharp: how far in its inner points sit, e.sy: squashed flat
const POP_PAL=['#fff3c4','#ffd45a','#fffbe8'];
function drawPop(e,f,ink){
  const g=1-f, s=g<0.3?0.6+g/0.3*0.55:1.15*(1-(g-0.3)/0.7), R=e.r*s, P=e.pal||POP_PAL, ins=e.sharp||0.48; if(R<0.5) return;
  ctx.save(); ctx.translate(e.x,e.y); if(e.sy) ctx.scale(1,e.sy); ctx.rotate(e.rot); ctx.lineJoin='round'; ctx.lineCap='round';
  const r0=e.r*(0.8+0.9*g), r1=r0+e.r*(0.9-0.6*g);
  for(const pass of [0,1]){ ctx.globalAlpha=f<0.4?f/0.4:1; ctx.strokeStyle=pass?P[0]:ink; ctx.lineWidth=pass?2:2+OW*2; ctx.beginPath();
    for(let i=0;i<e.n;i++){ const a=(i+0.5)/e.n*Math.PI*2; ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0); ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1); } ctx.stroke(); }
  const star=(o,k)=>{ ctx.beginPath(); for(let i=0;i<e.n*2;i++){ const a=i/e.n*Math.PI, r=(i%2?R*ins:R)*k+o; i?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(r,0); } ctx.closePath(); };
  ctx.globalAlpha=1; ctx.fillStyle=ink; star(OW*1.2,1); ctx.fill(); ctx.fillStyle=P[1]; star(0,1); ctx.fill(); ctx.fillStyle=P[2]; star(0,0.55); ctx.fill();
  ctx.restore();
}
// A blast's dust wave: on each side, three puffs in the ground's own dust colour (or e.col) racing out along the surface and
// settling. Added to the smoke's puffs (drawEffects), so they share its outline
function wavePuffs(e,puffs){
  const g=1-clamp(e.life/e.max,0,1), ez=1-(1-g)**3, a=(g<0.55?1:(1-g)/0.45)*0.85, c=SCENE.biome.chunks[0], col=e.col||[mixHex(c,'#ffffff',0.7),mixHex(c,'#ffffff',0.4)];
  for(const s of [-1,1]) for(let i=0;i<3;i++){ const px=e.x+s*e.R*(0.7+1.7*ez-i*0.28), py=surfAt(px,e.y-e.R);
    if(!(py<Infinity)||Math.abs(py-e.y)>e.R) continue;
    const r=e.R*(0.2-i*0.045)*(0.5+0.9*ez); puffs.push({x:px,y:py-r*0.55,r,col,a,faint:false}); }
}
// one cluster of faint puffs drawn solid on layer n (each cluster its own, so none waits on another's), laid on at 25%
const FAINT_GAP=120, faintCvs=[];
function faintLayer(list,n,M,W,H,ink){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const u of list){ const r=u.r+OW+1; x0=Math.min(x0,u.x-r); y0=Math.min(y0,u.y-r); x1=Math.max(x1,u.x+r); y1=Math.max(y1,u.y+r); }
  const dx=clamp(Math.floor(M.a*x0+M.e)-1,0,W), dy=clamp(Math.floor(M.d*y0+M.f)-1,0,H), dw=clamp(Math.ceil(M.a*x1+M.e)+1,0,W)-dx, dh=clamp(Math.ceil(M.d*y1+M.f)+1,0,H)-dy;
  if(dw<=0||dh<=0) return;
  const cv=faintCvs[n]=scratchCv(faintCvs[n],dw,dh);
  const fc=cv.getContext('2d'); fc.setTransform(1,0,0,1,0,0); fc.clearRect(0,0,dw,dh); fc.setTransform(M.a,M.b,M.c,M.d,M.e-dx,M.f-dy);
  drawPuffs(fc,list,ink);
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalAlpha=0.25; ctx.drawImage(cv,0,0,dw,dh,dx,dy,dw,dh); ctx.restore();
}
function postFX(glows,W,H){
  // bloom: quarter-res additive pass, skipped when no glow reaches the view (or at tier 1)
  if(!bloomCv) bloomCv=document.createElement('canvas');
  const bw=Math.max(1,W>>2), bh=Math.max(1,H>>2);
  if(bloomCv.width!==bw||bloomCv.height!==bh){ bloomCv.width=bw; bloomCv.height=bh; }
  let lit=0;
  if(FX.tier>=2){
    const b=bloomCv.getContext('2d'); b.setTransform(1,0,0,1,0,0); b.clearRect(0,0,bw,bh);
    for(const g of glows){ if(!(Math.abs(g.x)+Math.abs(g.y)+g.r<Infinity)||g.a<0.01) continue; camTransform(b,0.25,g.d||1); /* a stray glow never stops the frame */
      const M=b.getTransform(), x=M.a*g.x+M.e, y=M.d*g.y+M.f, r=M.a*g.r; if(x+r<0||x-r>bw||y+r<0||y-r>bh) continue; // out of view
      b.globalAlpha=g.a; stampGlow(b,bloomGlow(g.c),g.x,g.y,g.r); lit++; }
    b.globalAlpha=1;
  }
  ctx.save(); ctx.setTransform(1,0,0,1,0,0);
  if(lit){
    // blur at quarter size (16x fewer pixels than blurring the full-size draw); upscaling softens it further
    let src=bloomCv; const b=bloomCv.getContext('2d');
    if('filter' in b){
      if(!bloomBlurCv) bloomBlurCv=document.createElement('canvas');
      if(bloomBlurCv.width!==bw||bloomBlurCv.height!==bh){ bloomBlurCv.width=bw; bloomBlurCv.height=bh; }
      const bb=bloomBlurCv.getContext('2d'); bb.clearRect(0,0,bw,bh); bb.filter='blur(1.5px)'; bb.drawImage(bloomCv,0,0); bb.filter='none';
      src=bloomBlurCv;
    }
    ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.55;
    ctx.drawImage(src,0,0,W,H);
    ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over';
  }
  // grading: cool top, warm bottom
  const gr=ctx.createLinearGradient(0,0,0,H); const G3=SCENE.time.grade; gr.addColorStop(0,G3[0]); gr.addColorStop(0.6,G3[1]); gr.addColorStop(1,G3[2]);
  ctx.globalCompositeOperation='soft-light'; ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='source-over';
  // vignette: painted once per canvas size at quarter res (it's that smooth), then stretched
  if(!vignetteCv||vignetteCv.key!==W+'x'+H){ vignetteCv=vignetteCv||document.createElement('canvas'); vignetteCv.key=W+'x'+H; vignetteCv.width=bw; vignetteCv.height=bh;
    const v=vignetteCv.getContext('2d'); v.scale(bw/W,bh/H);
    const vg=v.createRadialGradient(W/2,H/2,Math.min(W,H)*0.45,W/2,H/2,Math.max(W,H)*0.78);
    vg.addColorStop(0,'rgba(15,8,25,0)'); vg.addColorStop(1,'rgba(15,8,25,.5)');
    v.fillStyle=vg; v.fillRect(0,0,W,H); }
  ctx.drawImage(vignetteCv,0,0,W,H);
  // grain (tier 3 only: an overlay blend over the whole canvas, the dearest of these on a GPU)
  if(FX.tier>=3){
    if(!grainCv){ grainCv=document.createElement('canvas'); grainCv.width=grainCv.height=160; const g=grainCv.getContext('2d'); const im=g.createImageData(160,160);
      for(let i=0;i<im.data.length;i+=4){ const v=128+Math.round((Math.random()*2-1)*60); im.data[i]=im.data[i+1]=im.data[i+2]=v; im.data[i+3]=255; } g.putImageData(im,0,0); }
    grainPat=grainPat||ctx.createPattern(grainCv,'repeat'); ctx.globalCompositeOperation='overlay'; ctx.globalAlpha=0.07;
    ctx.translate(Math.floor(Math.random()*160),Math.floor(Math.random()*160)); ctx.fillStyle=grainPat; ctx.fillRect(-160,-160,W+160,H+160);
  }
  ctx.restore();
}
function drawPuffs(c,puffs,ink){ // outline pass, base pass, lit top-left pass
  for(const pass of [0,1,2]) for(const u of puffs){
    c.globalAlpha=u.a; c.fillStyle=pass===0?ink:u.col[pass===1?1:0]; c.beginPath();
    if(pass===2) c.arc(u.x-u.r*0.22,u.y-u.r*0.24,u.r*0.66,0,7); else c.arc(u.x,u.y,pass===0?u.r+OW:u.r,0,7); c.fill(); }
  c.globalAlpha=1;
}

// Blast light and cooling craters. explode() calls blastLight() right after carve(): a short 'light' effect, plus
// 'embers' along the fresh crater floor. Both are plain effects, so tickEffects ages and drops them.
const EMBER=[[255,228,130],[255,196,84],[244,112,40],[168,40,26],[96,22,22]]; // hot to cold, evenly spaced
function emberRGB(f){ const i=Math.min(3,Math.floor(f*4)), u=f*4-i, A=EMBER[i], B=EMBER[i+1]; return A.map((v,j)=>Math.round(v+(B[j]-v)*u)).join(','); }
const emberHash=(x,i)=>{ const s=Math.sin(x*12.9898+i*78.233)*43758.5453; return s-Math.floor(s); }; // cosmetic, keeps Math.random's sequence untouched
function blastLight(x,y,R){
  if(!mergeLook('light',x,y,R*3.6)) effects.push({kind:'light',x,y,r:R*3.6,life:0.5,max:0.5}); // (effects.js)
  // columns this crater dug: carve() left them exactly on its circle
  const dug=px=>{ const dx=px-x; return px>=0&&px<WORLD_W&&Math.abs(dx)<R&&Math.abs(surfAt(px,y)-Math.min(worldH-12,y+Math.sqrt(R*R-dx*dx)))<0.6; };
  // older embers on ground this crater dug away are gone; its own embers take over
  for(const e of effects) if(e.kind==='embers'){ e.pts=e.pts.filter(px=>!dug(px)); e.specks=e.specks.filter(s=>!dug(s.x)); if(!e.pts.length&&!e.specks.length) e.life=0; }
  const pts=[]; for(let px=Math.ceil(x-R);px<=x+R;px+=2) if(dug(px)) pts.push(px);
  if(pts.length<3) return;
  const specks=[]; for(let i=0;i<Math.min(6,2+Math.round(R/10));i++) specks.push({x:pts[Math.floor(emberHash(x,i)*pts.length)],off:-0.8+emberHash(y,i)*5.5,s:0.9+emberHash(x+y,i)*1.5,ph:emberHash(i,x)*6});
  effects.push({kind:'embers',x,y,R,pts,specks,life:2.8,max:2.8});
  let n=0; for(let i=effects.length-1;i>=0;i--) if(effects[i].kind==='embers'&&++n>6) effects[i].life=0; // bounded
}
// glowing seam and specks on crater floors, cooling yellow, orange, deep red, gone. Positions follow the ground as it changes.
function drawEmbers(glows,ink,t){
  const [v0,v1]=viewSpan();
  for(const e of effects){ if(e.kind!=='embers'||e.life<=0||e.x+e.R<v0-10||e.x-e.R>v1+10) continue;
    const f=1-clamp(e.life/e.max,0,1), a=f<0.55?1:(1-f)/0.45, c=emberRGB(f);
    const seam=new Path2D(); let prev=-9; for(const px of e.pts){ const y=surfAt(px,e.y)+1.4; if(!(y<Infinity)){ prev=-9; continue; } if(px-prev>3) seam.moveTo(px,y); else seam.lineTo(px,y); prev=px; }
    ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.strokeStyle=`rgba(${c},${a*0.3})`; ctx.lineWidth=4.5; ctx.save(); ctx.translate(0,1.2); ctx.stroke(seam); ctx.restore();
    ctx.strokeStyle=`rgba(${c},${a})`; ctx.lineWidth=1.5; ctx.stroke(seam);
    const cs=emberRGB(f*0.85);
    for(const s of e.specks){ const y=surfAt(s.x,e.y)+s.off; if(!(y<Infinity)) continue; const r=s.s*(reduceMotion?1:0.85+0.15*Math.sin(t*11+s.ph));
      ctx.globalAlpha=a; ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(s.x,y,r+OW*0.7,0,7); ctx.fill();
      ctx.fillStyle=`rgb(${cs})`; ctx.beginPath(); ctx.arc(s.x,y,r,0,7); ctx.fill(); }
    ctx.globalAlpha=1;
    const gy=surfAt(e.x,e.y); if(f<0.6&&gy<Infinity) glows.push({x:e.x,y:gy,r:e.R*1.1,c:emberRGB(Math.round(f*20)/20),a:0.5*(1-f/0.6)}); // cools in steps, so the bloom keeps few looks
  }
}
// Warm light from blasts (and a little from fiery smoke) on the ground and on the vehicle sides facing it. It adds the
// surface's own colour times a light map drawn on black, so the sky gets nothing and dark outlines next to nothing.
// While no light is live nothing is drawn and no scratch canvas is touched.
let lightCv=null, albedoCv=null, rimCv=null;
// grows only, and then a SCRATCH_STEP px at a time: a size change is new GPU memory, and growing a pixel at a time (a vehicle's
// box as it turns) made one every few seconds. Callers draw within their own w x h of it
const SCRATCH_STEP=128;
function scratchCv(cv,w,h){ cv=cv||document.createElement('canvas'); const up=n=>Math.ceil(n/SCRATCH_STEP)*SCRATCH_STEP;
  if(cv.width<w||cv.height<h){ cv.width=Math.max(up(w),cv.width); cv.height=Math.max(up(h),cv.height); } return cv; }
const lightK=()=>(0.45+SCENE.time.inkNight*4.3)*(reduceMotion?0.6:1); // weak at noon, strong at night
// The light goes with the post pass: none with it off, and its quality steps (main.js) thin it. It is added on in passes, one a
// unit of strength (nearly 5 at night), each a copy of the lit region: tier 3 has them all, tier 2 at most two, tier 1 one and
// no light on the vehicles
const lightPasses=()=>!FX.post?0:FX.tier>=3?Infinity:FX.tier;
function warmOnBlack(c,w,h){ // tints what's drawn on c toward the light's colour, so blue surfaces still read warm-lit, then backs it with black
  c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-atop'; c.fillStyle='rgba(255,130,40,.4)'; c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-over'; c.fillStyle='#000'; c.fillRect(0,0,w,h); c.globalCompositeOperation='source-over';
}
function addOn(cv,dx,dy,dw,dh,k){ // additive, k may exceed 1
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation='lighter';
  for(k=Math.min(k,lightPasses());k>0.01;k--){ ctx.globalAlpha=Math.min(1,k); ctx.drawImage(cv,0,0,dw,dh,dx,dy,dw,dh); }
  ctx.restore();
}
const LIGHT_MAX=4; // the most lights painted at once
// the ground's fill path over x0..x1, widened to whole LIGHT_SNAP steps so a growing light keeps the same one until the ground changes
const LIGHT_SNAP=64; let lightBodyK='', lightBodyP=null;
function lightBody(x0,x1){
  const a=clamp(Math.floor(x0/LIGHT_SNAP)*LIGHT_SNAP,0,WORLD_W-1), b=clamp(Math.ceil(x1/LIGHT_SNAP)*LIGHT_SNAP,a,WORLD_W-1), k=a+','+b+','+terrainVer+','+worldH;
  if(k!==lightBodyK){ lightBodyK=k; lightBodyP=fillPath(a,b); }
  return lightBodyP;
}
// lights the ground (call right after the terrain is drawn); returns the live lights for vehicleLight, or null
function groundLight(){
  if(!lightPasses()) return null;
  let L=null;
  for(const e of effects){ if(e.delay>0) continue; const f=clamp(e.life/e.max,0,1); let r,a,veh=true;
    if(e.kind==='light'){ r=e.r*(0.8+0.2*f); a=f*(2-f); }
    else if(e.kind==='flash'&&!e.lit){ r=e.r*2.5; a=f; }
    else if(e.kind==='smoke'&&e.fire&&FX.post){ const g=1-f; if(g>=0.38) continue; r=e.r*2.2; a=0.12*(1-g/0.38); veh=false; }
    else continue;
    if(a>0.005) (L||(L=[])).push({x:e.x,y:e.y,r,a,veh}); }
  if(!L) return null;
  if(L.length>LIGHT_MAX) L=L.sort((p,q)=>q.a*q.r-p.a*p.r).slice(0,LIGHT_MAX); // a salvo's worth of blasts: the strongest light the rest

  const M=ctx.getTransform(); let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const l of L){ x0=Math.min(x0,l.x-l.r); y0=Math.min(y0,l.y-l.r); x1=Math.max(x1,l.x+l.r); y1=Math.max(y1,l.y+l.r); }
  const dx=clamp(Math.floor(M.a*x0+M.e),0,canvas.width), dy=clamp(Math.floor(M.d*y0+M.f),0,canvas.height);
  const dw=clamp(Math.ceil(M.a*x1+M.e),0,canvas.width)-dx, dh=clamp(Math.ceil(M.d*y1+M.f),0,canvas.height)-dy;
  if(dw<1||dh<1) return L;
  lightCv=scratchCv(lightCv,dw,dh); albedoCv=scratchCv(albedoCv,dw,dh);
  // light map: warm gradients added on black at half strength (so overlapping lights don't saturate to white); the lip catches it
  // hardest from the blast's own light. Not from fiery smoke: a blast lights some 8 puffs, and stroking the lip (a point every column)
  // for each of them, every frame, was most of what the light cost the GPU, for a glow too faint to show on it
  const g=lightCv.getContext('2d'); g.setTransform(1,0,0,1,0,0); g.globalCompositeOperation='source-over'; g.fillStyle='#000'; g.fillRect(0,0,dw,dh);
  g.setTransform(M.a,0,0,M.d,M.e-dx,M.f-dy); g.globalCompositeOperation='lighter'; g.lineWidth=6; g.lineJoin='round';
  const body=lightBody(x0,x1); // the ground's shape (terrain.js), kept while the ground and the span stay the same
  for(const l of L){ const rg=g.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r);
    rg.addColorStop(0,`rgba(255,170,70,${l.a*0.5})`); rg.addColorStop(0.35,`rgba(255,130,50,${l.a*0.25})`); rg.addColorStop(1,'rgba(255,110,40,0)');
    g.fillStyle=rg; g.fillRect(l.x-l.r,l.y-l.r,l.r*2,l.r*2);
    if(l.veh){ g.strokeStyle=rg; g.stroke(topsPath(clamp(Math.floor(l.x-l.r),0,WORLD_W-1),clamp(Math.ceil(l.x+l.r),0,WORLD_W-1),3)); } } // the lip, only where this light reaches
  // times the ground's own colour (the cached terrain)
  const c=albedoCv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-over'; c.clearRect(0,0,dw,dh);
  c.setTransform(M.a,0,0,M.d,M.e-dx,M.f-dy); drawTerrain(c,x0,x1);
  warmOnBlack(c,dw,dh); c.globalCompositeOperation='multiply'; c.drawImage(lightCv,0,0,dw,dh,0,0,dw,dh); c.globalCompositeOperation='source-over';
  // first filter the lit ground warm (adding orange alone turns blue ground pink), then add the light
  const k=lightK(); ctx.save(); ctx.clip(body); ctx.globalCompositeOperation='multiply';
  for(const l of L){ if(!l.veh) continue; const m=Math.min(0.8,l.a*k*0.35), rg=ctx.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r);
    rg.addColorStop(0,`rgba(255,196,130,${m})`); rg.addColorStop(0.45,`rgba(255,215,160,${m*0.5})`); rg.addColorStop(1,'rgba(255,230,190,0)');
    ctx.fillStyle=rg; ctx.fillRect(l.x-l.r,l.y-l.r,l.r*2,l.r*2); }
  ctx.restore();
  addOn(albedoCv,dx,dy,dw,dh,k);
  return L;
}
// the side of each vehicle facing the nearest strong light (call after the vehicles are drawn). Only the RIM_MAX most brightly lit:
// each one redraws its vehicle and adds it on, every frame, and a blast in a crowd of eight (team battles) dropped frames
const RIM_MAX=3;
function vehicleLight(L,t){
  if(lightPasses()<2) return;
  const k=lightK()*0.75, lit=[];
  for(const q of players){ let best=0,bx=0,by=0;
    for(const l of L){ if(!l.veh) continue; const s=l.a*(1-Math.hypot(q.x-l.x,q.y-VEH_BOX[q.type].cy-l.y)/l.r); if(s>best){ best=s; bx=l.x; by=l.y; } }
    if(best*k>0.02) lit.push({q,bx,by,s:best*k}); }
  if(lit.length>RIM_MAX) lit.sort((a,b)=>b.s-a.s);
  for(const o of lit.slice(0,RIM_MAX)) rimLight(o.q,o.bx,o.by,o.s,t);
}
// the vehicle redrawn on a small scratch canvas, times a warm gradient from the light's side, added on
function rimLight(q,lx,ly,s,t){
  // a window round the drawn vehicle, barrel and flag included
  const M=ctx.getTransform(), V=VEH[q.type], Bx=VEH_BOX[q.type], hw=V.w*VEH_S*0.5+40, wx=q.x-hw, wy=q.y-Bx.top-30, ww=2*hw, wh=Bx.top+50;
  const dx=Math.floor(M.a*wx+M.e), dy=Math.floor(M.d*wy+M.f), dw=Math.ceil(M.a*ww)+2, dh=Math.ceil(M.d*wh)+2;
  rimCv=scratchCv(rimCv,dw,dh);
  const c=rimCv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-over'; c.clearRect(0,0,dw,dh);
  const S=q.spr; // the vehicle's own sprite, if it went onto the canvas from one this frame (vehicles.js): copied, not drawn again
  if(S&&S.t===t){ c.drawImage(S.cv,0,0,S.w,S.h,S.dx-dx,S.dy-dy,S.w,S.h); }
  else { c.setTransform(M.a,0,0,M.d,M.e-dx,M.f-dy); const keep=ctx; ctx=c; try{ drawVehicle(q,t); } finally{ ctx=keep; } }
  warmOnBlack(c,dw,dh); c.setTransform(M.a,0,0,M.d,M.e-dx,M.f-dy);
  const cx=q.x, cy=q.y-Bx.cy, d=Math.hypot(lx-cx,ly-cy)||1, ux=(lx-cx)/d, uy=(ly-cy)/d, R=V.w*VEH_S*0.7;
  const g=c.createLinearGradient(cx+ux*R,cy+uy*R,cx-ux*R*0.4,cy-uy*R*0.4);
  g.addColorStop(0,'rgb(255,190,110)'); g.addColorStop(0.3,'rgb(150,90,40)'); g.addColorStop(1,'rgb(10,5,0)');
  c.globalCompositeOperation='multiply'; c.fillStyle=g; c.fillRect(wx,wy,ww,wh); c.globalCompositeOperation='source-over';
  addOn(rimCv,dx,dy,dw,dh,s);
}
