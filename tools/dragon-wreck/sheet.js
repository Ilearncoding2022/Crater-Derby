// The wreck comparison: each option loops alive (1.2 s), destroyed and coiling (deathT), then settled; plus the settled wreck at
// menu size and zoomed out, and other vehicles' wrecks beside the settled coil
'use strict';
(()=>{
const OPTS=[
  {k:'rest',key:'1',name:'Resting on top',note:'Its chin rests on the top loop, jaws shut, goggles cracked. The whole face stays readable.',
    pros:['Easy to recognise as the Dragon at a glance','Tidy, compact pile; closest in size to the hit area','Calm, "fallen asleep" read that suits a mascot'],
    cons:['Its face stays the focal point, so a wreck still draws the eye','The least dramatic']},
  {k:'droop',key:'2',name:'Drooping over the side',note:'Its neck slides over the front of the coil and the head hangs limp to the ground, jaw slack.',
    pros:['The clearest "defeated" pose','Low and wide, so it reads well when zoomed out','Its long neck shows off the serpent shape'],
    cons:['Widest wreck; the head lies outside the hit area','Facing matters: the head hangs toward the enemy side']},
  {k:'tuck',key:'3',name:'Tucked into the coil',note:'Its head hides behind the coil; only the antler tips and a whisker poke out over the top.',
    pros:['The neatest, most compact pile','Reads as a curled-up, hiding creature','Nothing sticks out past the coil'],
    cons:['No face, so it is harder to tell it is the Dragon','Looks most like a generic grey heap when zoomed out']}
];
const $=s=>document.querySelector(s), grid=$('#mkGrid'), cards=[];
let playing=!reduceMotion, facing=1, t0=performance.now();
for(const o of OPTS){
  const el=document.createElement('article'); el.className='mkAlt';
  el.innerHTML=`<header><span class="mkKey">${o.key}</span><h2>${o.name}</h2></header>
    <canvas class="mkStage" aria-label="${o.name}: the Dragon dying and coiling up, looping"></canvas>
    <div class="mkSmall"><figure><canvas aria-hidden="true"></canvas><figcaption>Settled wreck</figcaption></figure>
      <figure><canvas aria-hidden="true"></canvas><figcaption>Zoomed out</figcaption></figure></div>
    <p>${o.note}</p>
    <div class="mkPC"><div><h3>Pros</h3><ul>${o.pros.map(x=>`<li>${x}</li>`).join('')}</ul></div><div><h3>Cons</h3><ul>${o.cons.map(x=>`<li>${x}</li>`).join('')}</ul></div></div>`;
  grid.append(el); const cv=el.querySelectorAll('canvas');
  cards.push({o,stage:cv[0],still:cv[1],tiny:cv[2],id:cards.length});
}
const REF=[['dragon','Dragon (option 1)'],['thunderbird','Thunderbird'],['croc','Crocodile'],['tank','Tank']], refs=[];
for(const [type,label] of REF){ const f=document.createElement('figure'); f.innerHTML=`<canvas aria-hidden="true"></canvas><figcaption>${label}</figcaption>`; $('#mkRef').append(f); refs.push({type,cv:f.querySelector('canvas')}); }

// draws q on cv at s css px per world unit, on a floor line
function paint(cv,q,s,t,mode){
  const r=cv.getBoundingClientRect(); if(r.width<1) return; const d=window.devicePixelRatio||1, W=Math.round(r.width*d), H=Math.round(r.height*d);
  if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; }
  const c=cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,W,H); c.setTransform(d*s,0,0,d*s,0,0);
  const w=r.width/s, h=r.height/s; q.x=w/2+(q.type==='dragon'?7:0)*q.facing; q.y=h-Math.max(16,h*0.16);
  c.globalAlpha=0.3; c.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim(); c.lineWidth=1.5/s; c.lineCap='round';
  c.beginPath(); c.moveTo(q.x-w*0.42,q.y+13); c.lineTo(q.x+w*0.42,q.y+13); c.stroke(); c.globalAlpha=1;
  c.translate(q.x,q.y+VEH_A); c.scale(1/VEH_SIZE,1/VEH_SIZE); c.translate(-q.x,-q.y-VEH_A);
  const keep=ctx, kw=DRAGON_WRECK; ctx=c; DRAGON_WRECK=mode||kw; try{ drawVehicleNow(q,t); } finally{ ctx=keep; DRAGON_WRECK=kw; }
}
const wreck=(type,id)=>({type,id,hp:0,dead:true,deathT:9,deathSpin:id%2?1:-1,hitAt:-99,odo:0,facing,angle:startAim(type)});
function settled(){
  for(const C of cards){ const q=wreck('dragon',C.id); let r=C.still.getBoundingClientRect(); paint(C.still,q,Math.min(r.width/150,r.height/118),0,C.o.k); paint(C.tiny,q,0.6,0,C.o.k); }
  refs.forEach((R,i)=>{ const r=R.cv.getBoundingClientRect(); paint(R.cv,wreck(R.type,i),Math.min(r.width/150,r.height/118)*0.72,0,'rest'); });
}
const LOOP=5.2, ALIVE=1.2;
function frame(now){
  const t=(now-t0)/1000, lt=playing?t%LOOP:LOOP-0.1;
  for(const C of cards){ const alive=lt<ALIVE;
    const q={type:'dragon',id:C.id,hp:alive?190:0,dead:!alive,deathT:alive?0:lt-ALIVE,deathSpin:1,hitAt:-99,odo:0,facing,angle:startAim('dragon'),flap:t*2*Math.PI,preview:!playing&&alive};
    const r=C.stage.getBoundingClientRect(); paint(C.stage,q,Math.min(r.width/150,r.height/118)*0.82,t,C.o.k); }
  raf=playing?requestAnimationFrame(frame):0;
}
let raf=0;
const go=()=>{ settled(); if(!raf) raf=requestAnimationFrame(frame); };
$('#mkPlay').textContent=playing?'Pause':'Play';
$('#mkPlay').addEventListener('click',e=>{ playing=!playing; e.currentTarget.textContent=playing?'Pause':'Play'; e.currentTarget.setAttribute('aria-pressed',String(!playing)); go(); });
$('#mkReplay').addEventListener('click',()=>{ t0=performance.now(); if(!playing){ playing=true; $('#mkPlay').textContent='Pause'; } go(); });
$('#mkFace').addEventListener('click',e=>{ facing=-facing; e.currentTarget.textContent=facing>0?'Face left':'Face right'; go(); });
window.addEventListener('resize',go);
(document.fonts?document.fonts.ready:Promise.resolve()).then(go);
})();
