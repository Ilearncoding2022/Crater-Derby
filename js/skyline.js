// Far backdrop silhouettes: three painterly layers per biome (hills and pines, mesas and dunes, ice peaks, crystal rim), built per map
'use strict';

// Contract with backdrop.js: SKYLINE_COUNT layers, 0 = farthest. buildSkyline() makes new shapes (called by buildScene),
// paintSkylineLayer(c,i) paints layer i in world units on a context already transformed to world space,
// remapSkyline(k) stretches the shapes vertically when the world height changes.
// Every y is stored as a fraction of worldH, so a stretch is free. Each layer fills down to worldH and spans 0..WORLD_W, though
// backdrop.js only paints the part its depth can show. Sizes and counts are per tile width (TILE_W).
const skN=()=>WORLD_W/TILE_W; // one tile's worth of features, times the tiles across the world
const SKYLINE_COUNT=3, SKY_DX=2;
// per layer: p = top edge every SKY_DX, shapes = extra clockwise polygons in the body (trees, hoodoos, boulders), blobs = round tree crowns,
// arch, faces = shade-side facet polygons {cx, l, r}, caps = snow caps, strata = rock bands, crystals
let skyline=[];
const skR=(a,b)=>a+Math.random()*(b-a);
// smooth random wiggle along the world, with cells control points per view width (lin: straight between them)
function skNoise(cells,lin){ cells=Math.max(1,Math.round(cells*skN())); const v=Array.from({length:cells+2},()=>Math.random()*2-1);
  return x=>{ const u=clamp(x/WORLD_W,0,1)*cells, i=Math.min(cells,Math.floor(u)), t=u-i, s=lin?t:t*t*(3-2*t); return v[i]+(v[i+1]-v[i])*s; }; }
function skLine(fn){ const p=[]; for(let x=0;x<=WORLD_W;x+=SKY_DX) p.push(fn(x)); return p; }
const skAt=(p,x)=>p[clamp(Math.round(x/SKY_DX),0,p.length-1)];
// local summits of a profile (smallest y) with the valleys either side, dropping ones less prominent than prom
function skApexes(p,win,prom){
  const a=[]; for(let j=1;j<p.length-1;j++){ let m=true; for(let k=Math.max(0,j-win);k<=Math.min(p.length-1,j+win)&&m;k++) if(p[k]<p[j]||(p[k]===p[j]&&k<j)) m=false; if(m) a.push(j); }
  const val=(i,j)=>{ let b=i; for(let k=i;k<=j;k++) if(p[k]>p[b]) b=k; return b; };
  return a.map((j,n)=>({a:j,l:val(n?a[n-1]:0,j),r:val(j,n<a.length-1?a[n+1]:p.length-1)})).filter(q=>Math.min(p[q.l],p[q.r])-p[q.a]>prom);
}
// shade facets: from each summit a jagged ridge runs down; the side away from the sun gets the face polygon
function skFacets(L,win,prom,depthK,drift,jit){
  const p=L.p;
  for(const q of skApexes(p,win,prom)){
    const ax=q.a*SKY_DX, ay=p[q.a], d=(Math.max(p[q.l],p[q.r])-ay)*depthK, ex=ax+skR(-drift,drift)*(q.r-q.l)*SKY_DX, rg=[[ax,ay]];
    for(let k=1;k<=5;k++){ const t=k/5; rg.push([ax+(ex-ax)*t+(k<5?skR(-jit,jit):0),ay+d*t]); }
    const l=[], r=[]; for(let j=q.l;j<=q.a;j++) l.push([j*SKY_DX,p[j]]); l.push(...rg.slice(1));
    for(let j=q.a;j<=q.r;j++) r.push([j*SKY_DX,p[j]]); r.push(...rg.slice(1).reverse());
    L.faces.push({cx:ax,l,r,y:ay,d:d+0.01});
  }
}
// snow caps: a toothed snowline below each high summit
function skCaps(L,minH,k0,k1){
  const p=L.p;
  for(const q of skApexes(p,6,minH)){
    const ay=p[q.a], dep=(Math.max(p[q.l],p[q.r])-ay)*skR(k0,k1), lx=q.l*SKY_DX, rx=q.r*SKY_DX, pts=[[rx,ay-0.05],[lx,ay-0.05]];
    for(let x=lx,t=0;x<=rx;x+=skR(3,8),t++) pts.push([x,ay+dep*(t%2?skR(0.75,1):skR(1.05,1.5))]);
    pts.push([rx,ay+dep]); L.caps.push(pts);
  }
}
function skPine(L,x,y,h){ // three drooping tiers, clockwise (y, h as fractions of worldH)
  const w=h*worldH*skR(0.28,0.36), rt=[[x+w*0.55,y-h*0.58],[x+w*0.22,y-h*0.62],[x+w*0.8,y-h*0.3],[x+w*0.3,y-h*0.34],[x+w,y]];
  L.shapes.push([[x,y-h],...rt,[x+w*0.1,y+0.01],[x-w*0.1,y+0.01],...rt.slice().reverse().map(([px,py])=>[2*x-px,py])]);
}

function buildSkyline(){
  const H=worldH, V=Math.min(H,700), up=u=>V*u/H, kind=Object.keys(BIOMES).find(k=>BIOMES[k]===SCENE.biome)||'grass';
  skyline=[0,1,2].map(()=>({p:[],shapes:[],blobs:[],faces:[],caps:[],strata:[],crystals:[],arch:null}));
  const [F,M,N]=skyline, base=[0.445,0.5,0.56];
  const Y=(i,u)=>base[i]-up(u);
  if(kind==='grass'){
    const a=skNoise(3), b=skNoise(8), c=skNoise(5), d=skNoise(18), e=skNoise(4), g=skNoise(11), f=skNoise(6);
    F.p=skLine(x=>Y(0,0.1+0.055*a(x)+0.02*b(x)));
    M.p=skLine(x=>Y(1,0.065+0.04*c(x)+0.012*d(x)));
    N.p=skLine(x=>Y(2,0.04+0.028*e(x)+0.01*g(x)));
    // pines crowd the middle ridge in forest patches
    for(let x=skR(0,6);x<WORLD_W;x+=skR(3,7)) if(f(x)>-0.25||Math.random()<0.08) skPine(M,x,skAt(M.p,x)+up(0.004),up(skR(0.02,0.042)*(f(x)>0.2?1.15:0.9)));
    // near hills: a few clumps of round trees
    for(let k=0,n=(4+Math.floor(Math.random()*3))*skN();k<n;k++){ const cx=skR(30,WORLD_W-30), m=3+Math.floor(Math.random()*5);
      for(let t=0;t<m;t++){ const x=cx+skR(-1,1)*m*5, r=up(skR(0.009,0.017))*H, y=skAt(N.p,x)*H-r*skR(0.5,0.9);
        if(Math.random()<0.25) skPine(N,x,skAt(N.p,x)+up(0.004),up(skR(0.035,0.05))); else N.blobs.push({x,y:y/H,r},{x:x+r*0.6,y:(y+r*0.35)/H,r:r*0.75}); } }
    skFacets(F,30,up(0.025),0.8,0.3,4);
  } else if(kind==='desert'){
    // far mesas: flat caprock, a cliff, then a concave talus apron
    const ms=[]; for(let x=skR(-80,40);x<WORLD_W+40;x+=skR(120,260)){ const w=skR(40,170); ms.push({x0:x,x1:x+w,h:skR(0.07,0.14),cl:skR(0.3,0.45),cw:skR(3,7),tal:skR(14,34)}); x+=w; }
    const mUp=(m,x)=>{ const t=x<m.x0?m.x0-x:x>m.x1?x-m.x1:0; return t<m.cw?1-m.cl*t/m.cw:(1-m.cl)*Math.exp(-(t-m.cw)/m.tal); };
    const a=skNoise(4), r=skNoise(90,true);
    F.p=skLine(x=>{ let u=0.018+0.012*a(x); for(const m of ms) u=Math.max(u,m.h*mUp(m,x)+0.002*r(x)); return Y(0,u); });
    for(const m of ms){ const top=Y(0,m.h), sh=(side,x)=>[[x-side*2,top-0.01],[x+side*m.cw*1.4,top-0.01],[x+side*m.cw*1.8,top+up(m.h*m.cl)],[x-side*m.tal*0.4,Y(0,0)],[x-side*m.tal*3,1.02],[x-side*2,1.02]];
      F.faces.push({cx:(m.x0+m.x1)/2,l:sh(1,m.x0),r:sh(-1,m.x1),y:top,d:up(m.h)}); }
    for(let k=0;k<3;k++) F.strata.push({y:Y(0,0.11-k*0.032+skR(-0.006,0.006)),t:up(skR(0.012,0.02)),s:k%2?-1:1}); // a few wide, soft rock bands
    // middle: eroded buttes, hoodoo spires and one arch
    const bs=[]; for(let x=skR(-40,80);x<WORLD_W;x+=skR(110,240)){ const w=skR(22,70); bs.push({x0:x,x1:x+w,h:skR(0.06,0.11),cl:skR(0.45,0.7),cw:skR(2,5),tal:skR(10,22)}); x+=w; }
    const [m0,m1]=layerSpan(skylineDepth(1)), ax=m0+skR(0.15,0.8)*(m1-m0), aw=skR(34,56), aL=skR(10,16), ah=up(skR(0.055,0.075)), b=skNoise(6), c=skNoise(40,true);
    M.p=skLine(x=>{ let u=0.025+0.015*b(x)+0.003*c(x); for(const m of bs) u=Math.max(u,m.h*mUp(m,x)); if(Math.abs(x-ax-aw/2)<aw/2+aL+8) u=0.03; return Y(1,u); });
    const ab=Y(1,0.03); M.arch={x0:ax,x1:ax+aw,leg:aL,by:ab,top:ab-ah,th:ah*skR(0.25,0.35)};
    for(const m of bs){ const top=Y(1,m.h), sh=(side,x)=>[[x-side*2,top-0.01],[x+side*m.cw*1.6,top-0.01],[x+side*m.cw*2,Y(1,0.02)],[x-side*m.tal*3,1.02],[x-side*2,1.02]];
      M.faces.push({cx:(m.x0+m.x1)/2,l:sh(1,m.x0),r:sh(-1,m.x1),y:top,d:up(m.h)}); }
    for(let k=0,n=(4+Math.floor(Math.random()*5))*skN();k<n;k++){ const x=skR(10,WORLD_W-10); if(Math.abs(x-ax-aw/2)<aw) continue;
      const w=skR(4,9), h=up(skR(0.035,0.08)), y=skAt(M.p,x)+up(0.004), cap=skR(1.1,1.4);
      M.shapes.push([[x-w/2,y],[x-w*0.34,y-h*0.55],[x-w*0.25,y-h*0.8],[x-w*cap/2,y-h*0.86],[x-w*cap/2+0.6,y-h],[x+w*cap/2-0.6,y-h],[x+w*cap/2,y-h*0.86],[x+w*0.25,y-h*0.8],[x+w*0.34,y-h*0.55],[x+w/2,y]]); }
    for(let k=0;k<2;k++) M.strata.push({y:Y(1,0.075-k*0.03+skR(-0.005,0.005)),t:up(skR(0.01,0.016)),s:k%2?1:-1});
    // near dunes: long windward slope, sharp crest, steep slip face
    const dir=Math.random()<0.5?1:-1, ds=[], n=skNoise(5);
    for(let x=skR(-60,20);x<WORLD_W+80;x+=skR(90,170)) ds.push({x,h:skR(0.03,0.065),lw:skR(70,130),ll:skR(22,40)});
    N.p=skLine(x=>{ let u=0.012+0.01*n(x); for(const q of ds){ const dx=(x-q.x)*dir, t=dx<0?1+dx/q.lw:1-dx/q.ll; if(t>0) u=Math.max(u,q.h*(dx<0?Math.pow(t,1.3):t*t*(1.4-0.4*t))); } return Y(2,u); });
    skFacets(N,8,up(0.012),0.9,0.12,1.5);
  } else if(kind==='snow'){
    // far: jagged ice peaks with snow caps
    const cones=[]; for(let x=skR(-60,10);x<WORLD_W+80;x+=skR(55,130)) cones.push({x,h:skR(0.07,0.17),sl:skR(0.6,1.2)/V,sr:skR(0.6,1.2)/V});
    const cn=(cs,x)=>{ let u=0; for(const q of cs){ const dx=x-q.x; u=Math.max(u,q.h-Math.abs(dx)*(dx<0?q.sl:q.sr)); } return u; };
    const j1=skNoise(60,true), j2=skNoise(160,true), a=skNoise(5);
    F.p=skLine(x=>Y(0,Math.max(0.02,cn(cones,x))+0.012*a(x)+0.008*j1(x)+0.004*j2(x)));
    skCaps(F,up(0.04),0.32,0.5); skFacets(F,10,up(0.03),0.85,0.2,4);
    // middle: lower craggy ridges with patchy snow
    const cm=[]; for(let x=skR(-40,10);x<WORLD_W+60;x+=skR(40,90)) cm.push({x,h:skR(0.05,0.11),sl:skR(0.7,1.5)/V,sr:skR(0.7,1.5)/V});
    const k1=skNoise(80,true), k2=skNoise(200,true), b=skNoise(6);
    M.p=skLine(x=>Y(1,Math.max(0.025,cn(cm,x))+0.01*b(x)+0.008*k1(x)+0.004*k2(x)));
    skCaps(M,up(0.03),0.2,0.35); skFacets(M,8,up(0.02),0.8,0.25,3);
    // near: smooth wind-packed drifts
    const c=skNoise(4), d=skNoise(10), hs=[]; for(let x=skR(-40,40);x<WORLD_W+60;x+=skR(110,220)) hs.push({x,h:skR(0.015,0.035),w:skR(40,80)});
    N.p=skLine(x=>{ let u=0.035+0.02*c(x)+0.006*d(x); for(const q of hs) u+=q.h*Math.exp(-Math.pow((x-q.x)/q.w,2)); return Y(2,u); });
    skFacets(N,20,up(0.012),0.7,0.25,2);
  } else {
    // far: the crater rim, broken into angular pinnacles
    const vx=[]; for(let x=-40;x<WORLD_W+60;x+=skR(14,40)) vx.push([x,skR(0.05,0.1)]);
    const pl=x=>{ let k=0; while(k<vx.length-2&&vx[k+1][0]<x) k++; const [x0,u0]=vx[k], [x1,u1]=vx[k+1]; return u0+(u1-u0)*clamp((x-x0)/(x1-x0),0,1); };
    const pins=[]; for(let k=0,n=(6+Math.floor(Math.random()*5))*skN();k<n;k++) pins.push({x:skR(0,WORLD_W),w:skR(10,26),h:skR(0.05,0.13),o:skR(-0.3,0.3)});
    const pin=(ps,x)=>{ let u=0; for(const q of ps){ const ap=q.x+q.o*q.w, t=x<ap?(x-(q.x-q.w/2))/(ap-q.x+q.w/2):((q.x+q.w/2)-x)/(q.x+q.w/2-ap); if(t>0) u=Math.max(u,q.h*Math.min(1,t)); } return u; };
    const a=skNoise(3);
    F.p=skLine(x=>Y(0,pl(x)+0.03*a(x)+pin(pins,x)));
    skFacets(F,5,up(0.02),0.85,0.15,2.5);
    // middle: low jagged rock with crystal spires
    const b=skNoise(6), c=skNoise(70,true);
    M.p=skLine(x=>Y(1,0.03+0.018*b(x)+0.008*c(x)));
    for(let k=0,n=(5+Math.floor(Math.random()*4))*skN();k<n;k++){ const cx=skR(20,WORLD_W-20), m=2+Math.floor(Math.random()*4);
      for(let t=0;t<m;t++){ const x=cx+skR(-18,18), big=t===0; M.crystals.push({x,y:skAt(M.p,x)+up(0.006),w:skR(10,17)*(big?1.4:1),h:up(skR(0.045,0.08)*(big?1.6:1)),o:skR(-0.35,0.35)+(x-cx)*0.012}); } }
    M.crystals.sort((p,q)=>q.h-p.h);
    skFacets(M,6,up(0.012),0.8,0.2,2);
    // near: broken slabs of the rim and a few boulders
    const vn=[]; let u=0.04; for(let x=-30;x<WORLD_W+50;x+=skR(10,36)){ u=clamp(u+(Math.random()<0.3?skR(-0.03,0.03):skR(-0.008,0.008)),0.015,0.075); vn.push([x,u]); }
    const nl=x=>{ let k=0; while(k<vn.length-2&&vn[k+1][0]<x) k++; const [x0,u0]=vn[k], [x1,u1]=vn[k+1]; const t=clamp((x-x0)/(x1-x0),0,1); return u0+(u1-u0)*(t<0.2?t*2.5:0.5+(t-0.2)*0.625); };
    N.p=skLine(x=>Y(2,nl(x)));
    for(let k=0,n=(3+Math.floor(Math.random()*4))*skN();k<n;k++){ const x=skR(10,WORLD_W-10), r=skR(5,12), y=skAt(N.p,x)+up(0.003), s=[];
      for(let t=0;t<6;t++){ const g=Math.PI+t/5*Math.PI; s.push([x+Math.cos(g)*r*skR(0.8,1.2),y+Math.sin(g)*up(r/V*skR(0.7,1.2))]); } N.shapes.push(s); }
    skFacets(N,5,up(0.008),0.9,0.3,2);
  }
}

// colours: the old hill tones over the horizon sky, pulled toward a biome tint, and toward the haze with distance
const skRGB=s=>s[0]==='#'?[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)).concat(1):s.match(/[\d.]+/g).map(Number).concat(1).slice(0,4);
const skMix=(a,b,t)=>[0,1,2].map(i=>a[i]+(b[i]-a[i])*t);
const skCss=(a,al)=>`rgba(${a.slice(0,3).map(Math.round).join(',')},${al===undefined?1:al})`;
const skOver=(s,bg)=>{ const c=skRGB(s); return skMix(bg,c,c[3]); };
const skLum=a=>a[0]*0.3+a[1]*0.59+a[2]*0.11;
const skTint=(a,t,k)=>skMix(a,t.map(v=>Math.min(255,v*skLum(a)/Math.max(1,skLum(t)))),k); // recolour toward t, keeping the lightness
function skPal(i){
  const T=SCENE.time, B=SCENE.biome, nt=T.inkNight||0, d=[1,0.5,0][i], sky=skRGB(T.sky[3]), haze=skRGB(T.haze);
  // each nearer layer is the next hill tone laid over the one behind it: far = lightest and closest to the sky
  const far=skMix(skOver(T.hills[0],sky),haze,0.12), mid=skOver(T.hills[2],far), near=skMix(skOver(T.hills[2],mid),skOver(T.hills[3],mid),0.35);
  let top=skTint([far,mid,near][i],skRGB(B.far.c),Math.min(0.95,(0.78-nt*0.4)*(1-d*0.3)*B.far.k)), bot=skMix(top,skOver(T.hills[3],top),0.6), shade=skMix(top,skRGB(T.sky[0]),0.45);
  // noon desert: the blue noon hill tones leave the tinted layers grey-mauve, so lay them toward sand (paler into the haze with distance)
  if(T===TIMES.noon&&B===BIOMES.desert){ const sand=skMix(skRGB(B.far.c),skRGB(B.cap.mid),0.45);
    top=skMix(top,skMix(skMix(sand,skRGB(B.soil.mid),0.5*(1-d)),haze,0.15*d),0.72); bot=skMix(top,skRGB(B.soil.mid),0.45); shade=skMix(top,skRGB(B.soil.deep),0.4); }
  return {top, bot, mist:skMix(top,haze,0.2-nt*0.1), lit:skMix(top,skRGB(T.sunGlow),0.5-nt*0.2), shade, glow:skRGB(T.sunGlow),
    cap:skMix(skMix(skRGB(T.cloud[0]),top,0.3+d*0.2-nt*0.1),haze,0.1*d), d, nt};
}
function skPoly(path,pts,H){ path.moveTo(pts[0][0],pts[0][1]*H); for(let k=1;k<pts.length;k++) path.lineTo(pts[k][0],pts[k][1]*H); path.closePath(); }

function paintSkylineLayer(c,i){
  const L=skyline[i]; if(!L) return;
  const H=worldH, P=skPal(i), p=L.p, n=p.length; let top=1; p.forEach(y=>{ if(y<top) top=y; });
  c.save();
  // extra = trees, hoodoos, boulders and the arch (refilled after the rim light so it never runs across them)
  const body=new Path2D(), ex=new Path2D(); body.moveTo(0,H); for(let j=0;j<n;j++) body.lineTo(j*SKY_DX,p[j]*H); body.lineTo(WORLD_W,H); body.closePath();
  L.shapes.forEach(s=>skPoly(ex,s,H)); L.blobs.forEach(b=>{ ex.moveTo(b.x+b.r,b.y*H); ex.arc(b.x,b.y*H,b.r,0,7); });
  const A=L.arch; if(A){ const x0=A.x0-A.leg, x1=A.x1+A.leg, r=A.leg; ex.moveTo(x0,A.by*H+2); ex.lineTo(x0+2,A.top*H+r); ex.quadraticCurveTo(x0+3,A.top*H,x0+r+3,A.top*H+1);
    ex.lineTo(x1-r,A.top*H-1); ex.quadraticCurveTo(x1-1,A.top*H,x1-1,A.top*H+r); ex.lineTo(x1,A.by*H+2); ex.closePath();
    ex.moveTo(A.x1,A.by*H+2); ex.ellipse((A.x0+A.x1)/2,A.by*H+2,(A.x1-A.x0)/2,(A.by-A.top-A.th)*H+2,0,0,Math.PI,true); ex.closePath(); }
  body.addPath(ex);
  // body: silhouette colour at the top, misting toward the haze lower down, deeper at the very bottom
  const g=c.createLinearGradient(0,(top-0.06)*H,0,H), y0=top-0.06;
  g.addColorStop(0,skCss(P.top)); g.addColorStop(clamp((top+0.03-y0)/(1-y0),0,1),skCss(P.top)); g.addColorStop(clamp((top+0.12-y0)/(1-y0),0.01,1),skCss(P.mist)); g.addColorStop(1,skCss(P.bot));
  // a faint halo of the silhouette colour softens the edge, then the body
  const edge=new Path2D(); edge.moveTo(0,p[0]*H); for(let j=1;j<n;j++) edge.lineTo(j*SKY_DX,p[j]*H);
  c.lineJoin='round'; c.strokeStyle=skCss(P.top,0.18); c.lineWidth=3.5; c.stroke(edge);
  c.fillStyle=g; c.fill(body);
  c.clip(body);
  // rock strata, snow caps, shade faces
  for(const s of L.strata){ const sg=c.createLinearGradient(0,s.y*H,0,(s.y+s.t)*H), col=s.s>0?P.lit:P.shade, a=0.2+0.08*(1-P.d);
    sg.addColorStop(0,skCss(col,0)); sg.addColorStop(0.3,skCss(col,a)); sg.addColorStop(0.7,skCss(col,a)); sg.addColorStop(1,skCss(col,0)); c.fillStyle=sg; c.fillRect(0,s.y*H,WORLD_W,s.t*H); }
  if(L.caps.length){ const cg=c.createLinearGradient(0,top*H,0,(top+0.12)*H); cg.addColorStop(0,skCss(P.cap)); cg.addColorStop(1,skCss(P.cap,0.75));
    c.fillStyle=cg; const cp=new Path2D(); L.caps.forEach(s=>skPoly(cp,s,H)); c.fill(cp); }
  for(const f of L.faces){ const pts=SUN.x>f.cx?f.l:f.r, fg=c.createLinearGradient(0,f.y*H,0,(f.y+f.d)*H), a=0.17+0.1*(1-P.d)-P.nt*0.06;
    fg.addColorStop(0,skCss(P.shade,a)); fg.addColorStop(1,skCss(P.shade,a*0.35)); c.fillStyle=fg; const fp=new Path2D(); skPoly(fp,pts,H); c.fill(fp); }
  // rim light on edges facing the sun (or moon)
  const rg=c.createLinearGradient(0,0,WORLD_W,0), st=4, ra=(0.75-P.nt*0.35)*(1-P.d*0.3);
  for(let j=0;j<n-st;j+=st){ const x=j*SKY_DX, dx=st*SKY_DX, dy=(p[j+st]-p[j])*H, ln=Math.hypot(dx,dy), nx=dy/ln, ny=-dx/ln, sx=SUN.x-x-dx/2, sy=SUN.y-(p[j]*H+dy/2), sl=Math.hypot(sx,sy)||1;
    const f=Math.max(0,(nx*sx+ny*sy)/sl)*0.8+Math.max(0,-ny)*0.2; rg.addColorStop(clamp((x+dx/2)/WORLD_W,0,1),skCss(P.lit,ra*Math.pow(f,1.4))); }
  c.strokeStyle=rg;
  c.globalAlpha=0.35; c.lineWidth=9; c.stroke(edge); c.globalAlpha=1; c.lineWidth=3; c.stroke(edge);
  c.fillStyle=g; c.fill(ex);
  c.restore();
  // crystal spires: two-tone faces pulled into the layer colour, soft glow at the tips
  if(L.crystals.length){ const K=SCENE.biome.crystal, k=0.58, cm=skMix(skRGB(K.mid),P.top,k), cl=skMix(skRGB(K.hi),P.top,k-0.1), cd=skMix(skRGB(K.lo),P.top,k);
    c.save();
    for(const q of L.crystals){ const y=q.y*H, h=q.h*H, tx=q.x+q.o*h, sh=h*0.78, side=SUN.x>q.x?1:-1;
      const pts=[[q.x-q.w/2,y],[q.x-q.w/2+q.o*sh,y-sh],[tx,y-h],[q.x+q.w/2+q.o*sh,y-sh],[q.x+q.w/2,y]];
      const cg=c.createLinearGradient(0,y-h,0,y); cg.addColorStop(0,skCss(cm)); cg.addColorStop(1,skCss(skMix(cd,P.mist,0.3)));
      c.fillStyle=cg; c.beginPath(); pts.forEach(([x,yy],j)=>j?c.lineTo(x,yy):c.moveTo(x,yy)); c.closePath(); c.fill();
      c.fillStyle=skCss(cl,0.55); c.beginPath(); c.moveTo(tx,y-h); c.lineTo(pts[side>0?3:1][0],y-sh); c.lineTo(pts[side>0?4:0][0],y); c.lineTo(q.x+q.o*h*0.1,y); c.closePath(); c.fill();
      const gr=c.createRadialGradient(tx,y-h,0,tx,y-h,q.w*1.3); gr.addColorStop(0,skCss(skRGB(K.hi),0.22+P.nt*0.2)); gr.addColorStop(1,skCss(skRGB(K.hi),0));
      c.fillStyle=gr; c.fillRect(tx-q.w*2,y-h-q.w*2,q.w*4,q.w*4); }
    c.restore(); }
}
function remapSkyline(k){} // shapes are stored as fractions of worldH, so they already stretch with it
