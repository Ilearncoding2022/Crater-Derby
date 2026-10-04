// The comparison sheet: the current Dragon and the three alternatives side by side, each drawn by the game's renderer three ways
// (a big live stage with wingbeats and a fire button, the menu card exactly as the gallery paints it, and the size it shows at mid-match)
'use strict';
(()=>{
const ALTS=[
  {k:null,name:'Current',tag:['Stocky','Die-cast finish'],note:'Today\'s Dragon, for reference.'},
  {k:'A',name:'Ember',tag:['Classic stocky','Die-cast finish'],
    note:'The same four-legged dragon, rebuilt as one smooth S from snout to tail: curved horns, a cheek frill, rounded back fins, a leaf-shaped tail spade and tapered wing bones with scalloped webs. Goggles and a small saddle pad; no rivets.',
    pros:['Closest to the current card, so players still recognise it','Keeps the roster\'s shared die-cast look','Least code to change; same proportions and hit area'],
    cons:['The glossy die-cast shine still reads a little like painted metal','The safest of the three, so the least distinctive']},
  {k:'B',name:'Cinder Wyvern',tag:['Sleek wyvern','Soft organic finish'],
    note:'A lean, long-necked wyvern whose wings are its arms. Deep crimson scales with a glowing ember belly, a neck crest, one long sweep of horn and bird-like talons. The goggles are pushed up on its brow, so you see its amber eye.',
    pros:['The most "creature" of the three: matte scales, sheen and texture','Predatory, fast silhouette that suits a fire attacker','The ember belly ties straight into its lava and fire attacks'],
    cons:['The soft finish is new, so it stands apart from the die-cast roster','Taller head (about 7 units higher), so the health tag sits higher','Scale texture costs a little more to draw on busy screens']},
  {k:'C',name:'Lantern Serpent',tag:['Serpentine','Cel finish'],
    note:'A long Eastern dragon that swims through the air in travelling waves. Vermilion with a cream-gold belly, a flickering mane of flame down its back, antler horns, a flame beard and trailing whiskers. No wings; four small clawed legs.',
    pros:['The smoothest body shape possible; always in motion','Looks like nothing else in the roster','Its flame mane says "Fire" at a glance, even at small sizes'],
    cons:['No wings, so it no longer matches "hovers on bat wings" in the card text','Cel shading and a bold ink line break from the roster\'s look the most','Longest body; it reads wider than its hit area']}
];
const $=s=>document.querySelector(s);
const grid=$('#mkGrid'), stages=[];
let playing=!reduceMotion, aim=startAim('dragon'), facing=1, t0=performance.now(), fireAt=-9;

for(const a of ALTS){
  const el=document.createElement('article'); el.className='mkAlt'+(a.k?'':' mkNow');
  el.innerHTML=`<header><span class="mkKey">${a.k||'Now'}</span><h2>${a.name}</h2></header>
    <div class="mkTags">${a.tag.map(x=>`<span>${x}</span>`).join('')}</div>
    <canvas class="mkStage" aria-label="${a.name} Dragon, animated"></canvas>
    <div class="mkSmall"><figure><canvas class="mkCard" aria-hidden="true"></canvas><figcaption>Menu card</figcaption></figure>
      <figure><canvas class="mkTiny" aria-hidden="true"></canvas><figcaption>Zoomed out</figcaption></figure></div>
    <p>${a.note}</p>
    ${a.pros?`<div class="mkPC"><div><h3>Pros</h3><ul>${a.pros.map(x=>`<li>${x}</li>`).join('')}</ul></div><div><h3>Cons</h3><ul>${a.cons.map(x=>`<li>${x}</li>`).join('')}</ul></div></div>`:''}`;
  grid.append(el);
  stages.push({a,stage:el.querySelector('.mkStage'),card:el.querySelector('.mkCard'),tiny:el.querySelector('.mkTiny'),
    q:{id:stages.length,type:'dragon',alt:a.k,hp:VEH.dragon.hp,hitAt:-99,odo:0,flap:0}});
}

// draws q onto canvas cv with s css px per world unit, standing on a floor line
function paint(cv,q,s,t,floor){
  const r=cv.getBoundingClientRect(); if(r.width<1) return; const d=window.devicePixelRatio||1, W=Math.round(r.width*d), H=Math.round(r.height*d);
  if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; }
  const c=cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,W,H); c.setTransform(d*s,0,0,d*s,0,0);
  const w=r.width/s, h=r.height/s; q.x=w/2+8*q.facing; q.y=h-Math.max(12,h*0.12);
  if(floor){ c.globalAlpha=0.3; c.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim(); c.lineWidth=1.5/s; c.lineCap='round';
    c.beginPath(); c.moveTo(q.x-w*0.42,q.y+13); c.lineTo(q.x+w*0.42,q.y+13); c.stroke(); c.globalAlpha=1; }
  c.translate(q.x,q.y+VEH_A); c.scale(1/VEH_SIZE,1/VEH_SIZE); c.translate(-q.x,-q.y-VEH_A);
  const keep=ctx; ctx=c; try{ drawVehicleNow(q,t); } finally{ ctx=keep; }
}
function still(){ // the menu cards, painted by the gallery's own painter
  for(const S of stages){ DRAGON_ALT=S.a.k; try{ paintVeh(S.card,'dragon',facing); } finally{ DRAGON_ALT=null; } }
}
function frame(now){
  const t=(now-t0)/1000;
  for(const S of stages){ const q=S.q, ft=t-fireAt;
    q.facing=facing; q.angle=aim; q.preview=!playing;
    q.flap=playing?t*2*Math.PI*1.15+S.q.id*0.6:0;
    q.recoil=ft>=0&&ft<1.4?6*Math.min(1,2.2*(1-ft/1.4)):0; q.muzT=ft>=0&&ft<0.3?0.07*(1-ft/0.3):0; // held open longer than in a match, to see the jaws
    const r=S.stage.getBoundingClientRect(); paint(S.stage,q,Math.min(r.width/150,r.height/118)*0.92,t,true);
    paint(S.tiny,Object.assign({},q,{preview:!playing}),0.62,t,false);
  }
  if(playing) requestAnimationFrame(frame);
}
const go=()=>{ still(); requestAnimationFrame(frame); };
$('#mkPlay').addEventListener('click',e=>{ playing=!playing; e.currentTarget.textContent=playing?'Pause':'Play'; e.currentTarget.setAttribute('aria-pressed',String(!playing)); go(); });
$('#mkPlay').textContent=playing?'Pause':'Play';
$('#mkAim').value=aim; $('#mkAimV').textContent=aim+'°';
$('#mkAim').addEventListener('input',e=>{ aim=+e.target.value; $('#mkAimV').textContent=aim+'°'; if(!playing) requestAnimationFrame(frame); });
$('#mkFire').addEventListener('click',()=>{ fireAt=(performance.now()-t0)/1000; if(!playing){ playing=true; $('#mkPlay').textContent='Pause'; go(); } });
$('#mkFace').addEventListener('click',e=>{ facing=-facing; e.currentTarget.textContent=facing>0?'Face left':'Face right'; go(); });
window.addEventListener('resize',()=>{ still(); if(!playing) requestAnimationFrame(frame); });
(document.fonts?document.fonts.ready:Promise.resolve()).then(go);
})();
