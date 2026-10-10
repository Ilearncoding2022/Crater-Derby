// HUD: player bars, wind gauge, turn banner, control state, weapon chips and the per-frame readouts
'use strict';

const BANNER_TONE={"Time's up":'#e3e8f4','Turn passed':'#e3e8f4','Sudden Death':TONES.red.mid,'Final whistle':'#ffd23f'}; // neutral / warning / King of the Hill's end; turn banners take the team colour
function banner(t,s,ms){
  const b=$('#banner'), h=b.querySelector('b'), c=BANNER_TONE[t]||COLORS[players[cur].team];
  h.textContent=t; h.dataset.t=t; b.querySelector('span').textContent=s||'';
  b.style.setProperty('--bc',c); b.style.setProperty('--bhi',mixHex(c,'#ffffff',0.7)); b.style.setProperty('--bink',inkColor());
  clearTimeout(banner.tm); clearTimeout(banner.tm2);
  b.classList.remove('hidden','out','in'); void b.offsetWidth; b.classList.add('in'); // reflow restarts the pop
  banner.tm=setTimeout(()=>{ b.classList.replace('in','out'); banner.tm2=setTimeout(()=>b.classList.add('hidden'),240); }, ms||1100);
}
function setControls(on){ $$('#controls button').forEach(b=>b.classList.toggle('disabled',!on)); }
// the weapon chips: the side to move's three weapons, the picked one lit; the ultimate shows its charges, or the turns to the next
function updateArms(){
  const p=players[cur]; if(!p) return;
  $$('#arms button').forEach((b,i)=>{
    const A=ARMS[p.type][i], ok=armOK(p,i), left=ULT_EVERY-p.turns%ULT_EVERY;
    b.querySelector('b').textContent=A.name; b.title=A.tip;
    const fl=A.morph?formLeft(p):0; // (the Turtle's switch: ready, or the turns till it is, turtle.js)
    b.querySelector('small').innerHTML=!A.ult?(ok?'Standard':'Snared'):'<span class="k">Ultimate · </span>'+(A.morph?(ok?'Ready':'in '+fl+(fl===1?' turn':' turns')):ok?'●'.repeat(p.ults)+'○'.repeat(ULT_MAX-p.ults)
      :'in '+left+(left===1?' turn':' turns')); // the prefix drops on a phone on its side, where the gold rim says it
    b.classList.toggle('on',i===(p.wpn||0)); b.setAttribute('aria-checked',i===(p.wpn||0)); b.classList.toggle('locked',!ok);
  });
  updateModes();
}
function selectArm(i){ const p=players[cur]; if(!canAct()||charging||!armOK(p,i)) return; switchArm(p,i); updateArms(); }
// p takes weapon i. One that aims over a range of its own (Deep Dig, down into the ground) swaps the aim over: p keeps the aim it
// last had in each range (aims), and takes it back when it returns to it
function switchArm(p,i){
  const was=armOf(p); p.wpn=i; const A=armOf(p), key=X=>X.aimC!==undefined?X.id:'';
  if(key(was)===key(A)) return;
  (p.aims??={})[key(was)]=p.angle; p.angle=aimClamp(p.type,p.aims[key(A)]??(A.aimC!==undefined?A.aimC:startAim(p.type)),A);
}
$$('#arms button').forEach(b=>b.addEventListener('click',()=>selectArm(+b.dataset.w)));
// how Fire sets the strength, per team (#modes, kept on this device): hold, charging while it's held, or drag, the strength following the
// pointer along the gauge (input.js). Space charges by holding either way
const MODE_KEY='craterDerby.shootMode', FIRE_HINT={hold:'Hold to charge, release to shoot',drag:'Drag to the strength, release to shoot'};
let shootMode=Array(TEAMS_MAX).fill('hold');
try{ const s=JSON.parse(localStorage.getItem(MODE_KEY)); if(Array.isArray(s)) shootMode=shootMode.map((_,t)=>s[t]==='drag'?'drag':'hold'); } catch(e){}
const dragMode=()=>shootMode[players[cur].team]==='drag';
function updateModes(){
  const m=shootMode[players[cur].team];
  $$('#modes button').forEach(b=>{ const on=b.dataset.mode===m; b.classList.toggle('on',on); b.setAttribute('aria-checked',on); });
  $('#fire small').textContent=FIRE_HINT[m]; $('#fire').classList.toggle('drag',m==='drag');
}
function selectMode(m){
  if(!canAct()||charging) return; shootMode[players[cur].team]=m; updateModes();
  try{ localStorage.setItem(MODE_KEY,JSON.stringify(shootMode)); } catch(e){}
}
$$('#modes button').forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode)));
function applyHudTheme(){ const pl=$('#play'); pl.style.setProperty('--hud1',SCENE.time.hud[0]); pl.style.setProperty('--hud2',SCENE.time.hud[1]); }
// the team panels (teams 0 and 2 on the left, 1 and 3 on the right, the ones not playing hidden): names, and a chip per
// vehicle (its number as its tag shows it, a picture of it facing into the arena, its kind, HP and share of its full health, that
// as a bar too, a ring round the one to move, greyed once it's gone). Then the wind gauge.
// Called on every hit (several in one frame, or a grind's every few frames), so the markup is rebuilt as text and only what
// changed goes into the page (each element keeps what it was last given)
const setText=(el,v)=>{ if(el._t!==v){ el._t=v; el.textContent=v; } }, setHtml=(el,v)=>{ if(el._h!==v){ el._h=v; el.innerHTML=v; } };
const hudMid=$('.mid'); // (the HUD's middle: its wr class puts the wind gauge right of the clock)
const setVar=(el,k,v)=>{ const c=el._v||(el._v={}); if(c[k]!==v){ c[k]=v; el.style.setProperty(k,v); } };
function updateHud(){
  if(!players.length) return;
  for(let t=0;t<TEAMS_MAX;t++){
    const h=$('#hud'+t), T=players.filter(q=>q.team===t); h.classList.toggle('hidden',!T.length); if(!T.length) continue;
    setText(h.querySelector('.who'),teamName(t)); setVar(h,'--tc',COLORS[t]); setVar(h,'--tct',TEAM_TXT[t]);
    setText(h.querySelector('.pts'),kothOn()?String(koth.pts[t]):''); // King of the Hill: its points (koth.js)
    h.classList.toggle('hot',players[cur].team===t); h.classList.toggle('dead',!kothOn()&&!teamAlive(t)); // (in King of the Hill nobody is ever out)
    setHtml(h.querySelector('.roster'),T.map(q=>{ const hp=clamp(q.hp/VEH[q.type].hp,0,1), gone=q.hp<=0, nm=VEH[q.type].name, n=setup.teamSize>1?q.slot+1:t+1;
      const st=gone?'Destroyed':Math.ceil(q.hp)+' HP · '+Math.ceil(hp*100)+'%'; // (rounded up: a vehicle still in it never reads 0)
      return `<i class="c${q===players[cur]&&!gone?' hot':''}${gone?' dead':''}" style="--hp:${hp.toFixed(3)}" title="${nm} ${n}: ${gone?'destroyed':st}"><span class="pic"><img src="${vehThumb(q.type,t%2?-1:1)}" alt=""><b>${n}</b></span><span class="t"><em>${nm}</em><u>${st}</u></span><s></s></i>`; }).join(''));
  }
  // wind: the number over an arrow as long as the wind is strong, both going from calm
  // white to gale red, on the side of the clock the wind blows to (calm: where it was). A turn of direction, or a change of
  // WIND_ALERT or more, pops the gauge up big and blinks it.
  if(wind) hudMid.classList.toggle('wr',wind>0);
  const w=$('#wind'), a=Math.abs(wind), ink=inkColor(), col=windColor(a);
  const dir=wind<0?-1:1, len=10+a*4.4, x0=40-dir*len/2, x1=40+dir*len/2, hx=x1-dir*9;
  const arrow=a===0?`<circle cx="40" cy="16" r="5" fill="#fff" stroke="${ink}" stroke-width="2.4"/>`
    :`<line x1="${x0}" y1="16" x2="${hx}" y2="16" stroke="${ink}" stroke-width="9" stroke-linecap="round"/><polygon points="${x1+dir*2},16 ${hx},7 ${hx},25" fill="${col}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/><line x1="${x0}" y1="16" x2="${hx}" y2="16" stroke="${col}" stroke-width="4.6" stroke-linecap="round"/>`;
  setVar(w,'--wc',col);
  setHtml(w,`<span style="color:${col}">${a}</span><svg viewBox="0 4 80 24">${arrow}</svg>`); w.setAttribute('aria-label',a?'Wind '+a+(wind<0?' to the left':' to the right'):'Calm');
  const prev=w._wind, same=w._m===players[0]; // (a new match starts quietly)
  if(same&&prev!==undefined&&prev!==wind&&(Math.sign(prev)*Math.sign(wind)<0||Math.abs(wind-prev)>=WIND_ALERT)){
    w.classList.remove('alert'); void w.offsetWidth; w.classList.add('alert'); } // reflow restarts the animation
  w._wind=wind; w._m=players[0];
}
const WIND_ALERT=3;
function windColor(a){ const k=clamp(a/10,0,1); return k<0.5?mixHex('#ffffff','#ffc23a',k*2):mixHex('#ffc23a','#ff4a3a',k*2-1); } // calm white, gold, gale red
// the last shot's mark on the Fire gauge (#lastTick): where its power was, and a tag on it with the wind it was fired in (an arrow
// the way it blew and its strength, coloured as on the wind gauge) over the angle it was fired at (the launch angle as the dial
// shows it, never past 90°), turned inward near either end of the gauge so it stays on it
function lastShotTick(p){
  const lt=$('#lastTick'); if(p.lastPower===undefined){ lt.classList.add('hidden'); return; }
  const a=Math.abs(p.lastWind||0), pw=p.lastPower, ang=Math.round(shownAim(p.lastAngle));
  lt.style.left=pw+'%'; lt.classList.remove('hidden'); lt.classList.toggle('l',pw<12); lt.classList.toggle('r',pw>88);
  lt.innerHTML=`<em class="lw" style="--wc:${windColor(a)}"><span class="w${p.lastWind<0?' west':''}">${a?'<svg viewBox="0 0 18 10" aria-hidden="true"><path d="M2 5H15M11 1.5L15.5 5L11 8.5"/></svg>'+a:'calm'}</span><span class="a">${ang}°</span></em>`;
  lt.title='Last shot: '+Math.round(pw)+'% power, '+ang+'°, wind '+(a?(p.lastWind<0?'← ':'→ ')+a:'calm');
}
$('#wind').addEventListener('animationend',e=>{ if(e.animationName===(reduceMotion?'windBlink':'windZoom')) $('#wind').classList.remove('alert'); });

// the moves left as a fuel gauge between the move buttons: full at the vehicle's own move, its five segments red at E to green at F
// (play.css), with the moves left as a number in its middle; a crate's boost tops it past full, which shows as a gold glow
function fuelGauge(p){
  const f=p.moves/VEH[p.type].move, k=clamp(f,0,1), n=Math.max(0,Math.round(p.moves)), G=$('#fuel');
  if(G._k===k&&G._b===f>1&&G._n===n) return; G._k=k; G._b=f>1; G._n=n;
  G.style.setProperty('--fuel',k); G.classList.toggle('boost',f>1); G.querySelector('b').textContent=n;
  G.setAttribute('aria-valuenow',Math.round(f*100)); G.setAttribute('aria-valuetext',Math.round(p.moves)+' moves left');
}
// every frame: each readout is written only when it changes, and the turn timer shrinks by transform, which needs no layout
const HUD_EL={timer:$('#timer i'), fire:$('#fire'), clock:$('#clock'), sd:$('#dbl'), hud:$('#hud')};
function tickHud(p){
  fuelGauge(p);
  const ti=HUD_EL.timer, frac=phase==='aim'&&!p.isAI?clamp(turnT/TURN_S,0,1):1;
  if(ti._f!==frac){ ti._f=frac; ti.style.transform=frac<1?`scaleX(${frac})`:''; ti.classList.toggle('low',frac<0.34); }
  setVar(HUD_EL.fire,'--pw',String(charging?power:0));
  setText(HUD_EL.clock,clockText(matchT));
  sdChip();
  touchTick(p); // the touch screen's drive buttons and aim slider (input.js)
  const bl=!reduceMotion&&performance.now()%1000>=500; if(HUD_EL.hud._bl!==bl){ HUD_EL.hud._bl=bl; HUD_EL.hud.classList.toggle('tick',bl); } // the side to move blinks (play.css)
}
const clockText=t=>{ const m=Math.floor(t/60), s=Math.floor(t%60); return m+':'+(s<10?'0':'')+s; };
// the chip under the clock: how far off Sudden Death is, by the clock and by turns (whichever comes first starts it: sdLeft in
// match.js), on two lines, lit amber in its last minute or last turn; then, red, that it's on
// King of the Hill counts down to Sudden Death by the clock alone, then (still red) to the final whistle
function sdChip(){
  const el=HUD_EL.sd;
  if(kothOn()){ const s=Math.ceil((doubleOn?KOTH_T:SD_T)-matchT), what=doubleOn?'Final whistle':'Sudden Death';
    setText(el,s<=0?what+'\nafter this turn':what+' in\n'+clockText(s)); const near=!doubleOn&&s<=60; if(el.classList.contains('near')!==near) el.classList.toggle('near',near); return; }
  if(doubleOn){ setText(el,'Sudden Death'); return; }
  const L=sdLeft(), n=Math.ceil(L.n);
  setText(el,L.due?'Sudden Death\nafter this turn':'Sudden Death in\n'+clockText(Math.ceil(L.s))+' | '+n+(n===1?' turn':' turns'));
  const near=L.s<=60||n<=1; if(el.classList.contains('near')!==near) el.classList.toggle('near',near);
}
