// Setup menu: the vehicle cards both sides pick from, the map options and their preview, plus the results screen's winner drawing
'use strict';

/* ---------- menu previews ---------- */
// each card gets the real in-game vehicle, facing into the arena
function drawPreviews(){
  const muted=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
  $$('.cards .card').forEach(card=>{
    let cv=card.querySelector('canvas.veh');
    if(!cv){ cv=document.createElement('canvas'); cv.className='veh'; cv.setAttribute('aria-hidden','true'); card.prepend(cv); }
    const r=cv.getBoundingClientRect(); if(r.width<1) return; // menu hidden
    const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
    const c=cv.getContext('2d'); const s=Math.min(r.width/150,r.height/118); // world units the card shows: the tallest vehicle plus the ground strip
    c.setTransform(d*s,0,0,d*s,0,0);
    const w=r.width/s, h=r.height/s;
    const type=card.dataset.veh, V=VEH[type];
    const q={preview:true,id:0,type,hp:V.hp,x:w/2-9,y:h-17,facing:1,angle:startAim(type),color:COLORS[0]};
    // a strip of ground to park on
    c.globalAlpha=0.3; c.strokeStyle=muted; c.lineWidth=2; c.lineCap='round';
    c.beginPath(); c.moveTo(q.x-58,q.y+13); c.lineTo(q.x+58,q.y+13); c.stroke(); c.globalAlpha=1;
    const main=ctx; ctx=c; try{ drawVehicle(q,0); } finally{ ctx=main; }
  });
}
window.addEventListener('resize',drawPreviews);
// results screen: the winner under its flag (or both wrecks) on a floating chunk of the battlefield's ground, cel-shaded and outlined like the terrain
function drawResult(){
  const cv=$('#overVeh'), r=cv.getBoundingClientRect(); if(r.width<1) return; // results hidden
  const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
  // the winners in a row facing the way their team started, each with its tag, or every wreck (team 0's on the left)
  const ws=overWin||players, n=ws.length, step=overWin?140:n<=2?116:88; // (winners far enough apart for their tags; two wrecks keep their old spacing)
  const H0=overWin?Math.max(150,...ws.map(q=>VEH_BOX[q.type].top+102)):128; // world units tall: the winners and their tags, or the wrecks
  const pw=overWin?62+(n-1)*step/2:Math.max(118,(n-1)*step/2+60), W0=2*pw+20, s=Math.min(r.height/H0,r.width/W0), H=r.height/s;
  const c=cv.getContext('2d'); c.setTransform(d*s,0,0,d*s,0,0);
  const cx=r.width/s/2, gy=(H+H0)/2-28, B=SCENE.biome, ink=inkColor(), at=i=>cx+(i-(n-1)/2)*step;
  const qs=overWin?ws.map((q,i)=>({preview:true,id:q.id,team:q.team,slot:q.slot,type:q.type,hp:q.hp,x:at(i),y:gy-8,facing:q.team?-1:1,angle:startAim(q.type)}))
    :ws.map((p,i)=>({preview:true,id:p.id,team:p.team,slot:p.slot,type:p.type,hp:0,dead:true,deathT:9,deathSpin:p.team?1:-1,x:at(i),y:gy-8,facing:p.team?-1:1,angle:45}));
  const P=new Path2D(); P.moveTo(cx-pw-2,gy); P.lineTo(cx+pw+2,gy); P.quadraticCurveTo(cx+pw+5,gy+4,cx+pw-5,gy+9); P.lineTo(cx+pw*0.35,gy+16);
  P.quadraticCurveTo(cx,gy+20,cx-pw*0.35,gy+16); P.lineTo(cx-pw+5,gy+9); P.quadraticCurveTo(cx-pw-5,gy+4,cx-pw-2,gy); P.closePath();
  c.lineJoin='round'; c.strokeStyle=ink; c.lineWidth=OW*2; c.stroke(P);
  // cap bands (lit, base, shade), then soil lit on the left and shaded on the right, over a deeper stratum
  c.save(); c.clip(P); const x0=cx-pw-9, W=pw*2+18, band=(col,x,y,w)=>{ c.fillStyle=fgColor(col); c.fillRect(x,gy+y,w,40); };
  band(B.cap.hi,x0,-1,W); band(B.cap.mid,x0,1.2,W); band(B.cap.lo,x0,3.6,W); band(B.soil.base,x0,5.2,W); band(B.soil.mid,cx+pw*0.2,5.2,pw); band(B.soil.deep,x0,13,W);
  c.restore();
  const main=ctx; ctx=c; try{ for(const q of qs){ drawVehicle(q,0); if(overWin) drawTag(q,0); } } finally{ ctx=main; }
}
window.addEventListener('resize',()=>{ if(!$('#over').classList.contains('hidden')) drawResult(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',drawPreviews);

/* ---------- teams and vehicle picks ---------- */
// Each team has setup.teamSize slots, each a row: its number and vehicle (tap it to pick for it), a Random switch and a player /
// CPU switch (against the computer, its whole team is CPU). One set of cards for everyone: a tap gives the card to the slot being
// picked for (switching its Random off), then moves on to the next slot, team 0's then team 1's, past the computer's random ones.
// A card wears a ring in the colour of each team that picked it, and that side's tag, with a count when it has it more than once.
let picking={t:0,s:0};
const sideTags=()=>setup.mode==='ai'?['You','CPU']:['P1','P2'];
function buildTeams(){
  $('#teams').innerHTML=[0,1].map(t=>`<div class="team" data-team="${t}"><h3><b></b><span></span></h3>`+
    Array.from({length:TEAM_MAX},(_,s)=>`<div class="slot" data-s="${s}"><button class="pick"><i>${s+1}</i><span class="what"></span></button>`+
      `<button class="rnd">Random</button><button class="who"></button></div>`).join('')+'</div>').join('');
  $$('#teams .slot').forEach(row=>{ const t=+row.closest('.team').dataset.team, s=+row.dataset.s, S=setup.slots[t][s], ai=()=>setup.mode==='ai'&&t===1;
    row.querySelector('.pick').addEventListener('click',()=>{ picking={t,s}; showPicks(); });
    row.querySelector('.rnd').addEventListener('click',()=>{ if(ai()) S.cpuRnd=!S.cpuRnd; else S.rnd=!S.rnd; picking={t,s}; showPicks(); });
    row.querySelector('.who').addEventListener('click',()=>{ if(!ai()){ S.cpu=!S.cpu; showPicks(); } }); });
}
function showPicks(){
  const n=setup.teamSize, ai=setup.mode==='ai', tags=sideTags(), cnt=[{},{}];
  for(let t=0;t<2;t++) for(let s=0;s<n;s++) if(!slotRnd(t,s)){ const v=setup.slots[t][s].veh; cnt[t][v]=(cnt[t][v]||0)+1; }
  $$('.card').forEach(c=>{ const v=c.dataset.veh; for(const t of [0,1]){ const k=cnt[t][v]||0; c.classList.toggle('p'+t,k>0); c.querySelector('.tags .t'+t).textContent=tags[t]+(k>1?' ×'+k:''); } });
  $('#teams').classList.toggle('solo',n===1);
  $$('#teams .team').forEach(T=>{ const t=+T.dataset.team; T.querySelector('h3 span').textContent=teamName(t);
    T.querySelectorAll('.slot').forEach(row=>{ const s=+row.dataset.s, S=setup.slots[t][s], on=picking.t===t&&picking.s===s, rnd=slotRnd(t,s), cpu=slotCPU(t,s);
      row.classList.toggle('hidden',s>=n); row.classList.toggle('on',on);
      const pk=row.querySelector('.pick'), what=rnd?'Random':VEH[S.veh].name;
      pk.querySelector('.what').textContent=what; pk.setAttribute('aria-pressed',on); pk.setAttribute('aria-label',teamName(t)+(n>1?' vehicle '+(s+1):'')+': '+what+(on?', picking':''));
      const r=row.querySelector('.rnd'); r.classList.toggle('on',rnd); r.setAttribute('aria-pressed',rnd);
      const w=row.querySelector('.who'); w.textContent=cpu?'CPU':tags[t]; w.classList.toggle('cpu',cpu); w.disabled=ai&&t===1;
      w.setAttribute('aria-label',cpu?'Computer drives it':'A player drives it'); w.title=ai&&t===1?'The computer drives its whole team':'Who drives it: tap to switch'; }); });
  const {t,s}=picking;
  $('#pickHint').textContent=n===1?'Tap a vehicle for '+(ai&&!t?'yourself':teamName(t)):'Tap a card to pick '+(ai&&!t?'your':teamName(t)+"'s")+' vehicle '+(s+1);
}
// after a card tap: the next slot in order, team 0's then team 1's, past the computer's random ones
function nextSlot(){
  const o=[]; for(let t=0;t<2;t++) for(let s=0;s<setup.teamSize;s++) o.push({t,s});
  const i=o.findIndex(q=>q.t===picking.t&&q.s===picking.s);
  for(let k=1;k<=o.length;k++){ const q=o[(i+k)%o.length]; if(!(setup.mode==='ai'&&q.t===1&&slotRnd(q.t,q.s))){ picking=q; return; } }
}
$$('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{
  setup.mode=b.dataset.mode; $$('#modeSeg button').forEach(x=>x.classList.toggle('on',x===b));
  picking={t:0,s:0}; showPicks();
}));
$$('#sizeSeg button').forEach(b=>b.addEventListener('click',()=>{
  setup.teamSize=+b.dataset.n; $$('#sizeSeg button').forEach(x=>{ x.classList.toggle('on',x===b); x.setAttribute('aria-pressed',x===b); });
  if(picking.s>=setup.teamSize) picking={t:picking.t,s:0};
  showPicks(); showMapView(); // big teams get a bigger map
}));
$$('.card').forEach(c=>c.addEventListener('click',()=>{
  const {t,s}=picking, S=setup.slots[t][s]; S.veh=c.dataset.veh;
  if(setup.mode==='ai'&&t===1) S.cpuRnd=false; else S.rnd=false;
  nextSlot(); showPicks();
}));
// each card lists the vehicle's other weapon, its ultimate (ARMS in core.js) and the angles it can aim at, and has a tag per team
$$('.card').forEach(c=>{ const A=ARMS[c.dataset.veh], V=VEH[c.dataset.veh], d=document.createElement('span'); d.className='arms';
  d.innerHTML=`Also <b>${A[1].name}</b> · Ultimate <b>${A[2].name}</b><br>Aims <b>${V.aimC}° ± ${V.aimS}°</b> off the hull`; c.appendChild(d);
  const g=document.createElement('span'); g.className='tags'; g.innerHTML='<i class="t0"></i><i class="t1"></i>'; c.appendChild(g); });
buildTeams(); showPicks();

/* ---------- map options ---------- */
// a time of day and a ground (or Random), and the hills slider, whose own Random button it switches off when moved
$$('#mapOpts .seg[data-key]').forEach(s=>s.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
  setup.map[s.dataset.key]=b.dataset.v; s.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); showMapView();
})));
function setHills(v){
  setup.map.hills=v; const rnd=v==='random', name=rnd?'Random':HILL_NAMES[v];
  $('#hillsRnd').classList.toggle('on',rnd); $('.slider').classList.toggle('rand',rnd);
  $('#hillsName').textContent=name; $('#hills').setAttribute('aria-valuetext',name); showMapView();
}
['click','input'].forEach(e=>$('#hills').addEventListener(e,()=>setHills(+$('#hills').value)));
$('#hillsRnd').addEventListener('click',()=>setHills('random'));

/* ---------- map preview ---------- */
// A small painting of the battlefield the options make: sky, sun or moon, clouds, far hills, then the ground in the chosen
// colours, shaped by the game's own recipe (makeLayout: the hills, grounded or floating, one piece, islands or tiers, over its
// hazard) on a seeded sequence, so only those settings reshape it.
// Options left on Random shuffle through examples every MAPV_SHUFFLE seconds (held still under reduced motion).
const MAPV_H=600, MAPV_SHUFFLE=1.8, mapSeed=Math.floor(Math.random()*2e9)+1;
const MAP_OPTS={time:Object.keys(TIMES), biome:Object.keys(BIOMES), size:Object.keys(MAP_SIZES), hills:HILLS.map((_,i)=>i), base:['ground','float'], layout:Object.keys(LAYOUT_NAMES)};
const BASE_NAMES={ground:'Grounded', float:'Floating'};
const mapShown={time:'dusk', biome:'grass', size:'medium', hills:2, base:'ground', layout:'one', rnd:[]}; // what the preview paints: the picks, with an example for each Random (listed in rnd)
const seeded=seed=>{ let r=seed%2147483647||1; return ()=>(r=r*16807%2147483647)/2147483647; };
function showMapView(shuffle){
  const was=mapShown.rnd; mapShown.rnd=[];
  for(const k in MAP_OPTS){
    if(setup.map[k]!=='random'){ mapShown[k]=setup.map[k]; continue; }
    mapShown.rnd.push(k);
    if(shuffle||!was.includes(k)){ const o=MAP_OPTS[k].filter(x=>x!==mapShown[k]); mapShown[k]=o[Math.floor(Math.random()*o.length)]; } // a new example, never the same twice running
  }
  const names=[TIMES[mapShown.time].label,BIOMES[mapShown.biome].label,BASE_NAMES[mapShown.base],LAYOUT_NAMES[mapShown.layout],MAP_SIZE_NAMES[mapShown.size]+(setup.teamSize>=3?' ('+mapGrownName(mapShown.size)+' for teams of '+setup.teamSize+')':''),HILL_NAMES[mapShown.hills]].join(' · ');
  $('#mapTag').textContent=(mapShown.rnd.length?'Random, e.g. ':'')+names;
  $('#mapSum').textContent=mapSummary();
  $('#mapView').setAttribute('aria-label','Map preview: '+(mapShown.rnd.length?'random, for example ':'')+names);
  drawMapView();
}
// the Battlefield dropdown's one line, closed: what's been picked, and whether the rest is random
function mapSummary(){
  const m=setup.map, big=setup.teamSize>=3, set=v=>v!=='random';
  const parts=[set(m.time)&&TIMES[m.time].label, set(m.biome)&&BIOMES[m.biome].label, set(m.base)&&BASE_NAMES[m.base], set(m.layout)&&LAYOUT_NAMES[m.layout],
    set(m.size)&&(big?MAP_SIZE_NAMES[m.size]+' → '+mapGrownName(m.size):MAP_SIZE_NAMES[m.size]), set(m.hills)&&HILL_NAMES[m.hills]].filter(Boolean);
  return !parts.length?'Everything random':parts.join(' · ')+(parts.length<6?' · the rest random':'');
}
$('#mapOpts').addEventListener('toggle',()=>{ if($('#mapOpts').open) drawMapView(); });
function drawMapView(){
  const cv=$('#mapView'), r=cv.getBoundingClientRect(); if(r.width<1) return; // menu hidden
  const d=window.devicePixelRatio||1; cv.width=Math.round(r.width*d); cv.height=Math.round(r.height*d);
  // MAPV_H world units tall and as wide as the canvas makes that; past the whole map's width, the top is cropped instead
  const WW=Math.round(TILE_W*4*mapWidthK(mapShown.size,setup.teamSize)), s=Math.max(r.height/MAPV_H,r.width/WW), W=r.width/s, H=MAPV_H, y0=H-r.height/s, c=cv.getContext('2d');
  c.setTransform(d*s,0,0,d*s,0,-y0*d*s);
  const T=TIMES[mapShown.time], B=BIOMES[mapShown.biome], rnd=seeded(mapSeed);
  const keep=SCENE; SCENE={time:T,biome:B,stars:[]}; // the colour helpers (fgColor, inkColor, skPal) read the scene
  try{
    // sky, stars, sun or moon (the moon's dark side is a disc of sky)
    const sky=c.createLinearGradient(0,0,0,H); [0,0.35,0.62,0.85,1].forEach((p,i)=>sky.addColorStop(p,T.sky[i]));
    c.fillStyle=sky; c.fillRect(0,y0,W,H-y0);
    if(T.moon||T===TIMES.dawn){ const sr=seeded(mapSeed+7); c.fillStyle='#fff';
      for(let i=0;i<W/14;i++){ const x=sr()*W, y=sr()*H*0.45, a=sr(); c.globalAlpha=(T.moon?0.4:0.2)+a*0.5; c.fillRect(x,y,2+a*2,2+a*2); } c.globalAlpha=1; }
    const sx=W*0.72, sy=H*(T===TIMES.noon?0.16:T.moon?0.24:0.36), gl=c.createRadialGradient(sx,sy,0,sx,sy,130);
    gl.addColorStop(0,`rgba(${T.sunGlow},.55)`); gl.addColorStop(1,`rgba(${T.sunGlow},0)`); c.fillStyle=gl; c.fillRect(sx-130,sy-130,260,260);
    c.fillStyle=T.sun; c.beginPath(); c.arc(sx,sy,24,0,7); c.fill();
    if(T.moon){ c.fillStyle=T.sky[1]; c.beginPath(); c.arc(sx+10,sy-7,21,0,7); c.fill(); }
    // clouds
    for(let i=0;i<Math.max(2,W/500);i++){ const x=rnd()*W, y=H*(0.08+rnd()*0.18), k=0.7+rnd()*0.6;
      c.fillStyle=`rgba(${T.cloud[1]},.7)`; c.beginPath(); c.ellipse(x,y+6*k,62*k,14*k,0,0,7); c.fill();
      c.fillStyle=`rgba(${T.cloud[0]},.85)`; c.beginPath(); c.ellipse(x-18*k,y,30*k,16*k,0,0,7); c.ellipse(x+14*k,y-6*k,34*k,22*k,0,0,7); c.fill(); }
    // far hills: two soft layers in the skyline's far and near colours
    for(const [i,base,amp] of [[0,0.5,0.07],[2,0.6,0.05]]){ const P=skPal(i), ph=[rnd()*6,rnd()*6,rnd()*6], g=c.createLinearGradient(0,H*(base-amp*2),0,H);
      g.addColorStop(0,skCss(P.top)); g.addColorStop(0.35,skCss(P.mist)); g.addColorStop(1,skCss(P.bot));
      c.fillStyle=g; c.beginPath(); c.moveTo(0,H);
      for(let x=0;x<=W+8;x+=8) c.lineTo(x,H*(base-amp*(Math.sin(x/260+ph[0])*0.6+Math.sin(x/97+ph[1])*0.3+Math.sin(x/41+ph[2])*0.1)));
      c.lineTo(W+8,H); c.closePath(); c.fill(); }
    // the ground: soil with flat strata and speckles, the top layer in three bands, then the ink outline
    const L=makeLayout(mapShown.hills,H,WW,rnd,mapShown.base==='float',mapShown.layout), P=B.soil, cap=B.cap, Ps=L.pieces;
    // islands and tiers: the view slides along the map to the first channel, or to the highest island, so it shows what the layout is
    let ox=0;
    if(mapShown.layout!=='one'&&WW>W){ let cx=W/2;
      if(mapShown.layout==='tiers'){ let best=H; for(const p of Ps){ const t=p.top[(p.xb-p.xa)>>1]; if(p.bot[0]<Infinity&&t<best){ best=t; cx=(p.xa+p.xb)/2; } } }
      else { const i=Ps.findIndex((p,i)=>i<Ps.length-1&&Ps[i+1].xa>p.xb+1); if(i>=0) cx=(Ps[i].xb+Ps[i+1].xa)/2; }
      ox=clamp(Math.round(cx-W/2),0,WW-Math.ceil(W)); }
    const xv=ox+Math.ceil(W)+4;
    let top=H; for(const p of Ps) for(const t of p.top) if(t<top) top=t;
    c.save(); c.translate(-ox,0);
    // each piece in view: its surface (the edge), and its body, over its underside or down past the bottom
    const edge=new Path2D(), body=new Path2D();
    for(const p of Ps){ const a=Math.max(p.xa,Math.floor((ox-8)/4)*4), e=Math.min(p.xb,xv); if(a>e) continue; const y=i=>p.top[i-p.xa];
      edge.moveTo(p.wallL&&a===p.xa?-4:a,y(a)); body.moveTo(p.wallL&&a===p.xa?-4:a,y(a)); for(let x=a;x<=e;x+=4){ edge.lineTo(x,y(x)); body.lineTo(x,y(x)); } edge.lineTo(e,y(e)); body.lineTo(e,y(e));
      if(p.bot[0]===Infinity){ body.lineTo(e,H+4); body.lineTo(p.wallL&&a===p.xa?-4:a,H+4); }
      else { for(let x=e;x>=a;x-=4) body.lineTo(x,p.bot[x-p.xa]); body.lineTo(a,p.bot[a-p.xa]); }
      body.closePath(); }
    c.save(); c.clip(body);
    c.fillStyle=fgColor(P.base); c.fillRect(ox,top,W,H-top);
    c.fillStyle=fgColor(P.mid); c.fillRect(ox,top+(H-top)*0.38,W,H);
    c.fillStyle=fgColor(P.deep); c.fillRect(ox,top+(H-top)*0.72,W,H);
    for(let i=0;i<W/6;i++){ c.fillStyle=fgColor(rnd()<0.5?P.speck:P.speckLight); c.fillRect(ox+rnd()*W,top+rnd()*(H-top),4,4); }
    c.lineJoin='round'; c.lineCap='round';
    for(const [col,w] of [[cap.lo,34],[cap.mid,24],[cap.hi,7]]){ c.strokeStyle=fgColor(col); c.lineWidth=w; c.stroke(edge); } // clipped: only the half below the surface shows
    c.restore();
    c.strokeStyle=inkColor(); c.lineWidth=2/s; c.stroke(body);
    if(L.hazard){ const Z=HAZARDS[mapShown.biome], hy=H-HAZ_D, sea=new Path2D(); sea.moveTo(ox-4,hy); for(let x=ox;x<=ox+W+8;x+=8) sea.lineTo(x,hy+Math.sin(x*0.021)*2.4+Math.sin(x*0.047)*1.3); // the hazard below
      const hg=c.createLinearGradient(0,hy,0,H); hg.addColorStop(0,fgColor(Z.top)); hg.addColorStop(0.4,fgColor(Z.mid)); hg.addColorStop(1,fgColor(Z.deep));
      const hb=new Path2D(sea); hb.lineTo(ox+W+8,H+4); hb.lineTo(ox-4,H+4); hb.closePath(); c.fillStyle=hg; c.fill(hb); c.stroke(sea); }
    c.restore();
    // the time of day's grade over it all
    const gr=c.createLinearGradient(0,0,0,H); T.grade.forEach((col,i)=>gr.addColorStop(i/2,col)); c.fillStyle=gr; c.fillRect(0,y0,W,H-y0);
    // the size: a minimap like the game's, as wide against the preview as this map is against a large one (wider when big teams grow it), with the part shown above boxed
    c.setTransform(d,0,0,d,0,0);
    const mw=r.width*0.4*mapWidthK(mapShown.size,setup.teamSize)/MAP_SIZES.large, mh=Math.min(26,r.height*0.14), mx=(r.width-mw)/2, my=8;
    c.fillStyle='rgba(10,14,30,.55)'; c.beginPath(); c.roundRect(mx-3,my-3,mw+6,mh+6,6); c.fill();
    const m=Math.ceil(mw), gi=i=>Math.min(WW-1,Math.round(i/m*(WW-1)));
    c.beginPath(); for(const p of Ps) for(let i=Math.ceil(p.xa/(WW-1)*m);i<=Math.floor(p.xb/(WW-1)*m);i++){ const k=gi(i)-p.xa; if(k<0||k>p.xb-p.xa) continue; c.rect(mx+i/m*mw,my+p.top[k]/H*mh,mw/m+0.4,(Math.min(p.bot[k],H)-p.top[k])/H*mh); }
    c.fillStyle=fgColor(cap.mid); c.fill();
    if(L.hazard){ c.fillStyle=fgColor(HAZARDS[mapShown.biome].mid); c.fillRect(mx,my+(H-HAZ_D)/H*mh,mw,HAZ_D/H*mh); }
    c.strokeStyle='rgba(255,255,255,.85)'; c.lineWidth=1.5; c.strokeRect(mx+ox/WW*mw+0.75,my+0.75,Math.min(1,W/WW)*mw-1.5,mh-1.5);
  } finally{ SCENE=keep; }
}
window.addEventListener('resize',drawMapView);
setInterval(()=>{ if(!reduceMotion&&mapShown.rnd.length&&!$('#menu').classList.contains('hidden')) showMapView(true); },MAPV_SHUFFLE*1000);
showMapView();

$('#fxToggle').addEventListener('change',e=>{ FX.post=e.target.checked; });
$('#start').addEventListener('click',newMatch);
$('#rematch').addEventListener('click',newMatch);
$('#menuBtn').addEventListener('click',()=>showScreen('menu'));
