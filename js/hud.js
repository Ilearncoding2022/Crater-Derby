// HUD: player bars, wind gauge, turn banner, control state, weapon chips and the per-frame readouts
'use strict';

const BANNER_TONE={"Time's up":'#e3e8f4','Sudden Death':TONES.red.mid}; // neutral / warning; turn banners take the team colour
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
    b.querySelector('small').innerHTML=!A.ult?(ok?'Standard':'Snared'):'<span class="k">Ultimate · </span>'+(ok?'●'.repeat(p.ults)+'○'.repeat(ULT_MAX-p.ults)
      :'in '+left+(left===1?' turn':' turns')); // the prefix drops on a phone on its side, where the gold rim says it
    b.classList.toggle('on',i===(p.wpn||0)); b.setAttribute('aria-checked',i===(p.wpn||0)); b.classList.toggle('locked',!ok);
  });
  updateModes();
}
function selectArm(i){ const p=players[cur]; if(!canAct()||charging||!armOK(p,i)) return; p.wpn=i; updateArms(); }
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
// the team panels (teams 0 and 2 on the left, 1 and 3 on the right, the ones not playing hidden): names, and with teams a chip per
// vehicle (its number, its health as a bar, a ring round the one to move, greyed once it's gone); with one vehicle a team its health,
// kind and HP float over the vehicles only (drawTag in vehicles.js). Then the wind gauge.
// Called on every hit (several in one frame, or a grind's every few frames), so the markup is rebuilt as text and only what
// changed goes into the page (each element keeps what it was last given)
const setText=(el,v)=>{ if(el._t!==v){ el._t=v; el.textContent=v; } }, setHtml=(el,v)=>{ if(el._h!==v){ el._h=v; el.innerHTML=v; } };
const setVar=(el,k,v)=>{ const c=el._v||(el._v={}); if(c[k]!==v){ c[k]=v; el.style.setProperty(k,v); } };
function updateHud(){
  if(!players.length) return;
  for(let t=0;t<TEAMS_MAX;t++){
    const h=$('#hud'+t), T=players.filter(q=>q.team===t); h.classList.toggle('hidden',!T.length); if(!T.length) continue;
    setText(h.querySelector('.who'),teamName(t)); setVar(h,'--tc',COLORS[t]); setVar(h,'--tct',TEAM_TXT[t]);
    h.classList.toggle('hot',players[cur].team===t); h.classList.toggle('dead',!teamAlive(t));
    const R=h.querySelector('.roster'); R.classList.toggle('hidden',T.length<2);
    if(T.length>1) setHtml(R,T.map(q=>{ const hp=clamp(q.hp/VEH[q.type].hp,0,1), gone=q.hp<=0;
      return `<i class="c${q===players[cur]&&!gone?' hot':''}${gone?' dead':''}" style="--hp:${hp.toFixed(3)}" title="${VEH[q.type].name} ${q.slot+1}: ${gone?'destroyed':Math.ceil(q.hp)+' HP'}"><b>${q.slot+1}</b><s></s></i>`; }).join(''));
  }
  // wind: an arrow as long as the wind is strong, a pip per unit of strength under it, and the number, all going from calm
  // white to gale red. A turn of direction, or a change of WIND_ALERT or more, pops the gauge up big and blinks it.
  const w=$('#wind'), a=Math.abs(wind), ink=inkColor(), col=windColor(a);
  const dir=wind<0?-1:1, len=10+a*4.4, x0=40-dir*len/2, x1=40+dir*len/2, hx=x1-dir*9;
  const arrow=a===0?`<circle cx="40" cy="16" r="5" fill="#fff" stroke="${ink}" stroke-width="2.4"/>`
    :`<line x1="${x0}" y1="16" x2="${hx}" y2="16" stroke="${ink}" stroke-width="9" stroke-linecap="round"/><polygon points="${x1+dir*2},16 ${hx},7 ${hx},25" fill="${col}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/><line x1="${x0}" y1="16" x2="${hx}" y2="16" stroke="${col}" stroke-width="4.6" stroke-linecap="round"/>`;
  let pips=''; for(let i=0;i<10;i++){ const x=dir>0?13+i*6:67-i*6; pips+=`<rect x="${x-2}" y="30" width="4" height="5" rx="1.2" fill="${i<a?col:'rgba(255,255,255,.18)'}"/>`; }
  setVar(w,'--wc',col);
  setHtml(w,`<svg viewBox="0 0 80 36">${arrow}${pips}</svg><span style="color:${col}">${a}<small>${a===0?'calm':'wind'}</small></span>`);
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
const HUD_EL={timer:$('#timer i'), fire:$('#fire'), clock:$('#clock'), sd:$('#dbl')};
function tickHud(p){
  fuelGauge(p);
  const ti=HUD_EL.timer, frac=phase==='aim'&&!p.isAI?clamp(turnT/TURN_S,0,1):1;
  if(ti._f!==frac){ ti._f=frac; ti.style.transform=frac<1?`scaleX(${frac})`:''; ti.classList.toggle('low',frac<0.34); }
  setVar(HUD_EL.fire,'--pw',String(charging?power:0));
  setText(HUD_EL.clock,clockText(matchT));
  sdChip();
}
const clockText=t=>{ const m=Math.floor(t/60), s=Math.floor(t%60); return m+':'+(s<10?'0':'')+s; };
// the chip under the clock: how far off Sudden Death is, by the clock and by turns (whichever comes first starts it: sdLeft in
// match.js), lit amber in its last minute or last turn; then, red, that it's on
function sdChip(){
  const el=HUD_EL.sd; if(doubleOn){ setText(el,'Sudden Death'); return; }
  const L=sdLeft(), n=Math.ceil(L.n);
  setText(el,L.due?'Sudden Death after this turn':'Sudden Death in '+clockText(Math.ceil(L.s))+' or '+n+(n===1?' turn':' turns'));
  const near=L.s<=60||n<=1; if(el.classList.contains('near')!==near) el.classList.toggle('near',near);
}
