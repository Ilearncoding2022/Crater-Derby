// HUD: player bars, wind gauge, turn banner, control state, weapon chips and the per-frame readouts
'use strict';

const BANNER_TONE={"Time's up":'#e3e8f4','Double damage':TONES.red.mid}; // neutral / warning; turn banners take the team colour
function banner(t,s,ms){
  const b=$('#banner'), h=b.querySelector('b'), c=BANNER_TONE[t]||COLORS[cur];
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
}
function selectArm(i){ const p=players[cur]; if(!canAct()||charging||!armOK(p,i)) return; p.wpn=i; updateArms(); }
$$('#arms button').forEach(b=>b.addEventListener('click',()=>selectArm(+b.dataset.w)));
function applyHudTheme(){ const pl=$('#play'); pl.style.setProperty('--hud1',SCENE.time.hud[0]); pl.style.setProperty('--hud2',SCENE.time.hud[1]); }
function updateHud(){
  players.forEach((q,i)=>{
    const h=$('#hud'+i), V=VEH[q.type], f=q.hp/V.hp, bar=h.querySelector('.bar'), fill=bar.querySelector('i'), ghost=bar.querySelector('b');
    h.querySelector('.who').textContent=q.name; h.style.setProperty('--tc',COLORS[i]);
    h.querySelector('.hpv').textContent=V.name+' '+q.hp+' HP';
    if(h._q!==q||q.hp>h._hp){ // new match (or a heal): snap both, no ghost from the old value
      bar.classList.add('snap'); fill.style.width=ghost.style.width=(f*100)+'%'; void bar.offsetWidth; bar.classList.remove('snap');
      h.classList.remove('hit','bighit');
    } else if(q.hp<h._hp){ // the ghost keeps the lost chunk, then drains (transition-delay in play.css)
      fill.style.width=ghost.style.width=(f*100)+'%';
      h.classList.remove('hit','bighit'); void h.offsetWidth; h.classList.add((h._hp-q.hp)/V.hp>0.2?'bighit':'hit');
    }
    h._q=q; h._hp=q.hp;
    fill.classList.toggle('low',f<0.3);
    h.classList.toggle('hot',i===cur); h.classList.toggle('dead',q.hp<=0);
  });
  const w=$('#wind'), a=Math.abs(wind), ink=inkColor(), col=mixHex('#ffffff','#ff8a2a',clamp(a/10,0,1)); // calm white -> gale orange
  const len=6+a*1.1, dir=wind<0?-1:1, x0=17-dir*len, x1=17+dir*(len-4);
  const arrow=a===0?`<circle cx="17" cy="17" r="3.4" fill="#fff" stroke="${ink}" stroke-width="1.8"/>`
    :`<line x1="${x0}" y1="17" x2="${x1}" y2="17" stroke="${ink}" stroke-width="6.4" stroke-linecap="round"/><polygon points="${17+dir*(len+1)},17 ${17+dir*(len-6)},11.5 ${17+dir*(len-6)},22.5" fill="${col}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke"/><line x1="${x0}" y1="17" x2="${x1}" y2="17" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`;
  w.innerHTML=`<svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="rgba(0,0,0,.28)" stroke="rgba(255,255,255,.35)"/><line x1="17" y1="5" x2="17" y2="8" stroke="rgba(255,255,255,.5)"/><line x1="17" y1="26" x2="17" y2="29" stroke="rgba(255,255,255,.5)"/>${arrow}</svg><span style="color:${col}">${a}<small>wind${a===0?' calm':''}</small></span>`;
}

function tickHud(p){
  $('#angle').textContent=Math.round(p.angle)+'°';
  $('#moves').textContent=Math.round(p.moves);
  const ti=$('#timer i'); const frac=phase==='aim'&&!p.isAI?clamp(turnT/TURN_S,0,1):1;
  ti.style.width=(frac*100)+'%'; ti.classList.toggle('low',frac<0.34);
  $('#fire i').style.width=(charging?power:0)+'%';
  const m=Math.floor(matchT/60), s=Math.floor(matchT%60); $('#clock').textContent=m+':'+(s<10?'0':'')+s;
}
