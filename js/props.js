// Ground props: a few small biome details (flowers, cacti, snowy rocks, crystals...) standing on the surface, for looks only
'use strict';

let props=[];
// flat cel tones for props (hi = lit, mid = base, lo = shadow); biome-coloured ones come from BIOMES
const PROP_TONES={
  leaf:{hi:'#b9e67c',mid:'#6fb04e',lo:'#3f7d39'}, cactus:{hi:'#b4dd8c',mid:'#68a75c',lo:'#3d7147'}, dry:{hi:'#ecd499',mid:'#bd9a5c',lo:'#86683c'},
  rock:{hi:'#c3cde0',mid:'#8b98b2',lo:'#5a6482'}, bark:{hi:'#9a857a',mid:'#65524a',lo:'#3f322e'},
  petal:[{hi:'#ffd3de',mid:'#ff7d9e',lo:'#d8496f'},{hi:'#fff3b0',mid:'#ffd23f',lo:'#e09a1a'},{hi:'#ffffff',mid:'#eef0ff',lo:'#b9bfe2'},{hi:'#e6d0ff',mid:'#b282f0',lo:'#7b4fc4'}]
};
// what each biome scatters, with weights and a cap on the big ones
const PROP_KINDS={grass:[['flowers',3],['bush',1,2]], desert:[['saguaro',1.1,2],['barrel',1.4],['shrub',1.3],['tumbleweed',0.7,2]],
  snow:[['rock',2.4],['deadTree',1,2]], slate:[['crystals',2],['pebbles',2]]};

// 6-11 props per view width, spaced out and off steep slopes (clearProps then moves them off the start spots). Seeded
// from the map, so the match's own random sequence (spawns, wind) is untouched.
function buildProps(){
  props=[]; propTones=[]; const bk=Object.keys(BIOMES).find(k=>BIOMES[k]===SCENE.biome), kinds=PROP_KINDS[bk]||[], B=SCENE.biome;
  let r=(terrainSeed*48271)%2147483647||1; const rnd=()=>{ r=(r*16807)%2147483647; return r/2147483647; };
  const W=o=>{ const T=washTone({src:o}); propTones.push(T); return T; }, used={}, tot=kinds.reduce((a,k)=>a+k[1],0);
  const tiles=WORLD_W/TILE_W, n=(6+Math.floor(rnd()*6))*tiles;
  for(let tries=0;props.length<n&&tries<200*tiles;tries++){
    const x=40+rnd()*(WORLD_W-80);
    if(props.some(p=>Math.abs(p.x-x)<22)||!(Math.abs(ground0[Math.round(x)+6]-ground0[Math.round(x)-6])<=8)||!(ground0[Math.round(x)+14]<Infinity&&ground0[Math.round(x)-14]<Infinity)) continue; // (and clear of a tip)
    let q=rnd()*tot, k=kinds[0]; for(const kk of kinds){ if((q-=kk[1])<0){ k=kk; break; } }
    if(k[2]&&(used[k[0]]||0)>=k[2]*tiles) continue; used[k[0]]=(used[k[0]]||0)+1;
    const p={x, kind:k[0], ph:rnd()*6, flip:rnd()<0.5?-1:1, s:0.85+rnd()*0.3, bits:[]};
    PROP_MAKE[k[0]](p,rnd,W,B); props.push(p);
  }
}
// a prop tone under the time of day's wash, from its own colours (src); recolorProps washes them again as the day moves on
function washTone(T){ const o=T.src; T.hi=fgColor(o.hi); T.mid=fgColor(o.mid); T.lo=fgColor(o.lo); return T; }
let propTones=[]; // every tone the props were given, to wash again
function recolorProps(){ propTones.forEach(washTone); }
// each maker fills p.parts (outlined together: {p:Path2D,T} fills and {line,w,T} strokes, base at 0,0, up is -y),
// p.w (footprint, for scrubbing), p.sway (how much wind bends it), p.tilt (sits along the slope) and p.c (colour of its bits)
const PROP_MAKE={
  flowers(p,rnd,W){ p.parts=[]; p.w=12; p.sway=1; const m=2+Math.floor(rnd()*2), stem=W(PROP_TONES.leaf);
    for(let i=0;i<m;i++){ const x=(i-(m-1)/2)*4+(rnd()-0.5)*2, h=7+rnd()*5, pt=PROP_TONES.petal[Math.floor(rnd()*4)], T=W(pt), pp=new Path2D(), r=1.7+rnd()*0.5;
      p.parts.push({line:[[x,0],[x+(rnd()-0.5)*1.5,-h]],w:0.9,T:stem});
      for(let k=0;k<5;k++){ const a=k/5*6.283+i; pp.moveTo(x+Math.cos(a)*r*1.1+r*0.8,-h+Math.sin(a)*r*1.1); pp.arc(x+Math.cos(a)*r*1.1,-h+Math.sin(a)*r*1.1,r*0.8,0,7); }
      p.parts.push({p:pp,T,k:0.9}); const cc=new Path2D(); cc.arc(x,-h,r*0.55,0,7); p.parts.push({p:cc,T:W(TONES.lamp),k:0.4}); if(!i) p.c=pt.mid; } },
  bush(p,rnd,W){ const T=W(PROP_TONES.leaf), pp=new Path2D(); p.w=20; p.sway=0.35; p.c=PROP_TONES.leaf.mid;
    [[-6,-4.5,4.6],[5.5,-4,4.8],[0,-8,6]].forEach(([x,y,r])=>{ r*=0.9+rnd()*0.2; pp.moveTo(x+r,y); pp.arc(x,y,r,0,7); }); pp.rect(-7,-4,14,4);
    p.parts=[{p:pp,T,k:2.2}]; const b=W(PROP_TONES.petal[Math.floor(rnd()*2)]);
    for(let i=0;i<3;i++){ const d=new Path2D(); d.arc(-5+i*5+(rnd()-0.5)*2,-5-rnd()*5,1.1,0,7); p.parts.push({p:d,T:b,k:0.3,inner:true}); } },
  saguaro(p,rnd,W){ const T=W(PROP_TONES.cactus), h=20+rnd()*8, a=h*(0.38+rnd()*0.12); p.w=16; p.sway=0; p.c=PROP_TONES.cactus.mid;
    p.parts=[{line:[[0,0],[0,-h]],w:5,T},{line:[[0,-a],[6,-a],[6,-a-7-rnd()*4]],w:3.4,T}];
    if(rnd()<0.7){ const b=a+3+rnd()*4; p.parts.push({line:[[0,-b],[-5.5,-b],[-5.5,-b-5-rnd()*3]],w:3.2,T}); } },
  barrel(p,rnd,W){ const T=W(PROP_TONES.cactus), pp=new Path2D(); p.w=12; p.sway=0; p.c=PROP_TONES.cactus.mid;
    pp.ellipse(0,-4.6,5.6,5.2,0,0,7); p.parts=[{p:pp,T,k:1.8,ribs:[-2.8,0,2.8]}];
    const f=new Path2D(); f.arc(-0.7,-9.8,1.6,0,7); f.moveTo(2.6,-9.6); f.arc(1.2,-9.6,1.4,0,7); p.parts.push({p:f,T:W(PROP_TONES.petal[rnd()<0.5?0:1]),k:0.4}); },
  shrub(p,rnd,W){ const T=W(PROP_TONES.dry); p.w=14; p.sway=0.7; p.c=PROP_TONES.dry.mid; p.parts=[];
    for(let i=0;i<5;i++){ const a=-1.57+(i-2)*0.42+(rnd()-0.5)*0.2, l=6+rnd()*4, ex=Math.cos(a)*l, ey=Math.sin(a)*l;
      p.parts.push({line:[[0,0],[ex*0.55,ey*0.55],[ex,ey]],w:1,T}); p.parts.push({line:[[ex*0.55,ey*0.55],[ex*0.55+Math.cos(a+0.6*Math.sign(i-2||1))*3,ey*0.55+Math.sin(a+0.6*Math.sign(i-2||1))*3]],w:0.8,T}); } },
  tumbleweed(p,rnd,W){ const T=W(PROP_TONES.dry), R=5.6+rnd()*1.4, pp=new Path2D(); p.w=14; p.sway=0.15; p.c=PROP_TONES.dry.mid;
    pp.arc(0,-R+0.6,R,0,7); p.parts=[{p:pp,T,k:1.2,scrib:R}]; },
  rock(p,rnd,W,B){ const T=W(PROP_TONES.rock), wd=8+rnd()*5, h=7+rnd()*5, pts=[]; p.w=wd*2; p.sway=0; p.tilt=1; p.c=PROP_TONES.rock.mid;
    for(let k=0;k<=6;k++){ const a=Math.PI+k/6*Math.PI; pts.push([Math.cos(a)*wd*(0.85+rnd()*0.2),Math.min(0,Math.sin(a)*h*(0.8+rnd()*0.3))+1]); }
    const pp=new Path2D(); pts.forEach((q,k)=>k?pp.lineTo(q[0],q[1]):pp.moveTo(q[0],q[1])); pp.closePath();
    const cap=new Path2D(), cy=-h*(0.5+rnd()*0.12); cap.moveTo(-wd*1.2,-h*1.3); cap.lineTo(wd*1.2,-h*1.3);
    for(let x=wd*1.2;x>=-wd*1.2;x-=2) cap.lineTo(x,cy+Math.sin(x*0.9+p.ph)*1.1+Math.sin(x*2.3)*0.5); cap.closePath();
    p.parts=[{p:pp,T,k:2},{p:cap,T:W(B.cap),k:1.4,clip:pp}]; },
  deadTree(p,rnd,W){ const T=W(PROP_TONES.bark), h=26+rnd()*8, lean=(rnd()-0.5)*3; p.w=18; p.sway=0.25; p.c=PROP_TONES.bark.mid;
    p.parts=[{line:[[0,0],[lean*0.5,-h*0.55],[lean,-h]],w:2.8,T}];
    for(let i=0;i<4;i++){ const y=-h*(0.45+i*0.14), sd=i%2?1:-1, l=(7-i)*(0.8+rnd()*0.4), bx=lean*(0.45+i*0.14), ex=bx+sd*l, ey=y-l*0.7;
      p.parts.push({line:[[bx,y],[bx+sd*l*0.5,y-l*0.2],[ex,ey]],w:1.3,T}); p.parts.push({line:[[bx+sd*l*0.5,y-l*0.2],[bx+sd*l*0.6,y-l*0.2-3]],w:0.8,T}); } },
  crystals(p,rnd,W,B){ const C=W(B.crystal); p.w=16; p.sway=0; p.tilt=0.6; p.c=B.crystal.mid; p.parts=[];
    const m=3+Math.floor(rnd()*2);
    for(let k=0;k<m;k++){ const o=k-(m-1)/2; p.parts.push({shard:[o*4.2,1,10+rnd()*6-Math.abs(o)*2.6,2.3+rnd()*0.9,-1.57+o*0.42+(rnd()-0.5)*0.2],C}); }
    const mid=p.parts.splice(Math.floor(m/2),1)[0]; mid.shard[2]+=4; p.parts.push(mid); }, // tallest in front
  pebbles(p,rnd,W,B){ const P=B.soil, T=W({hi:mixHex(P.speckLight,'#ffffff',0.5),mid:P.speckLight,lo:P.base}); p.w=18; p.sway=0; p.tilt=1; p.c=P.speckLight; p.each=true; p.parts=[];
    [[-5.6,-2,3.2],[5,-1.9,3],[0,-2.2,3.6],[-2.5,-5.8,2.6],[3,-6,2.3]].slice(0,3+Math.floor(rnd()*3)).forEach(([x,y,s])=>{
      const pp=new Path2D(); pp.ellipse(x,y,s*(1+rnd()*0.3),s*0.78,(rnd()-0.5)*0.6,0,7); p.parts.push({p:pp,T,k:1}); }); }
};
const PROP_BOX=new Path2D(); PROP_BOX.rect(-40,-60,80,80);
// one part's flat fill: base tone, a lit crescent toward the sun (ls) and a shaded one away from it
function propCel(c,q,ls){
  const T=q.T, k=q.k||1;
  if(q.line){ const sh=d=>q.line.map(([x,y])=>[x+d*q.w,y]); strokePropLine(c,q.line,q.w,T.mid); if(q.w>=2) strokePropLine(c,sh(-ls*0.26),q.w*0.3,T.lo); strokePropLine(c,sh(ls*0.22),q.w*0.35,T.hi); return; }
  c.save(); if(q.clip) c.clip(q.clip); c.clip(q.p); c.fillStyle=T.mid; c.fill(q.p);
  const cut=(dx,dy,col)=>{ const h=new Path2D(PROP_BOX); h.addPath(q.p,new DOMMatrix([1,0,0,1,dx,dy])); c.fillStyle=col; c.fill(h,'evenodd'); };
  cut(-ls*k,k*0.8,T.hi); cut(ls*k,-k*0.5,T.lo); c.restore();
}
function strokePropLine(c,pts,w,col){ c.strokeStyle=col; c.lineWidth=w; c.beginPath(); pts.forEach((q,k)=>k?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])); c.stroke(); }
// live, like the tufts: they ride the ground (debris heaps included), bend in the wind, and hide where the ground turned into a cliff or a crater lip.
// Each is drawn once into its own little sprite at screen resolution, so a frame costs one image per prop.
const PROP_BOUND=[-26,-44,52,50]; // local box every prop fits in, outlines included
function drawProps(t,ink){
  if(!props.length) return;
  const sz=1.2*clamp(worldH/680,1,1.3), B=PROP_BOUND, [v0,v1]=viewSpan(); // a touch bigger on tall (portrait) worlds, where everything draws small
  for(const p of props){ if(p.x<v0-40||p.x>v1+40) continue;
    const sl=(gAt(p.x+5)-gAt(p.x-5))/10, g=gAt(p.x); if(!(Math.abs(sl)<=1)||!(gAt(p.x-p.w*0.4)+gAt(p.x+p.w*0.4)-g*2<=4)) continue; // too steep, hanging over a crater lip or open air
    const k=sz*p.s, R=dpr*scale*k, ls=Math.sign(SUN.x-p.x)||1, sw=p.sway?((reduceMotion?0:Math.sin(t*2.2+p.ph)*(0.6+Math.abs(wind)*0.25))+wind*0.45)*p.sway:0;
    if(!p.cv||p.key!==R+ink+ls) paintProp(p,R,k,ink,ls);
    ctx.save(); ctx.translate(p.x,g+Math.abs(sl)*p.w*0.3*(1-(p.tilt||0))+0.8); ctx.scale(k,k);
    if(p.tilt) ctx.rotate(Math.atan(sl)*p.tilt);
    if(sw) ctx.transform(1,0,-sw*0.05,1,0,0);
    ctx.drawImage(p.cv,B[0],B[1],B[2],B[3]); ctx.restore();
  }
}
function paintProp(p,R,k,ink,ls){
  const B=PROP_BOUND, ow=OW*1.4/k, lsf=ls*p.flip;
  if(!p.cv) p.cv=document.createElement('canvas');
  p.cv.width=Math.ceil(B[2]*R); p.cv.height=Math.ceil(B[3]*R); p.key=R+ink+ls;
  const c=p.cv.getContext('2d'); c.setTransform(p.flip*p.cv.width/B[2],0,0,p.cv.height/B[3],-B[0]*p.cv.width/B[2],-B[1]*p.cv.height/B[3]);
  c.lineCap='round'; c.lineJoin='round';
  if(p.each||p.parts[0].shard){ for(const q of p.parts){ if(q.shard){ const s=q.shard; shard(c,s[0],s[1],s[2],s[3],s[4],q.C,ink); continue; }
    c.strokeStyle=ink; c.lineWidth=ow; c.stroke(q.p); propCel(c,q,lsf); } return; }
  // outline pass (silhouette), then the fills over it
  c.strokeStyle=ink;
  for(const q of p.parts){ if(q.clip||q.inner) continue; if(q.line) strokePropLine(c,q.line,q.w+ow,ink); else { c.lineWidth=ow; c.stroke(q.p); } }
  for(const q of p.parts){ propCel(c,q,lsf);
    if(q.clip){ c.save(); c.clip(q.clip); c.strokeStyle=ink; c.lineWidth=ow*0.5; c.stroke(q.p); c.restore(); } // snow line
    if(q.ribs){ c.strokeStyle=ink; c.lineWidth=ow*0.35; for(const x of q.ribs){ c.beginPath(); c.moveTo(x,-1); c.quadraticCurveTo(x*1.5,-4.6,x,-9); c.stroke(); } }
    if(q.scrib){ const r=q.scrib; c.strokeStyle=ink; c.lineWidth=ow*0.35; c.beginPath(); for(let i=0;i<4;i++) c.arc(Math.cos(i*1.7)*r*0.3,-r+0.6+Math.sin(i*1.7)*r*0.3,r*0.55,i,i+2.6); c.stroke(); } }
}
// props standing where the vehicles start are taken away (vehicles are drawn over them, so they'd only poke out)
function clearProps(qs){ props=props.filter(p=>qs.every(q=>Math.abs(p.x-q.x)>p.w*0.5+44)); }
// an explosion clears the props it dug out, each throwing a couple of bits of itself
function scrubProps(x,R){
  props=props.filter(p=>{ if(Math.abs(p.x-x)>R*1.05+p.w*0.3) return true;
    for(let i=0;i<2;i++) particles.push({x:p.x,y:gAt(p.x)-4,vx:(Math.random()*2-1)*3,vy:-3-Math.random()*4,life:0.6+Math.random()*0.4,s:1.5+Math.random()*1.5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:p.c});
    return false; });
}
