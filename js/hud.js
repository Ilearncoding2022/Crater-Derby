// HUD: player bars, wind gauge, turn banner, control state and the per-frame readouts
'use strict';

function banner(t,s,ms){
  const b=$('#banner'); b.querySelector('b').textContent=t; b.querySelector('span').textContent=s||''; b.classList.remove('hidden');
  clearTimeout(banner.tm); banner.tm=setTimeout(()=>b.classList.add('hidden'), ms||1100);
}
function setControls(on){ $$('#controls button').forEach(b=>b.classList.toggle('disabled',!on)); }
function applyHudTheme(){ const pl=$('#play'); pl.style.setProperty('--hud1',SCENE.time.hud[0]); pl.style.setProperty('--hud2',SCENE.time.hud[1]); }
function updateHud(){
  players.forEach((q,i)=>{
    const h=$('#hud'+i); h.querySelector('.who').textContent=q.name;
    h.querySelector('.hpv').textContent=VEH[q.type].name+' '+q.hp+' HP';
    h.querySelector('.bar i').style.width=(q.hp/VEH[q.type].hp*100)+'%';
    h.querySelector('.bar i').classList.toggle('low',q.hp/VEH[q.type].hp<0.3);
    h.classList.toggle('hot',i===cur); h.classList.toggle('dead',q.hp<=0);
  });
  const w=$('#wind'); const a=Math.abs(wind);
  const len=6+a*1.1, dir=wind<0?-1:1;
  const arrow=a===0?'<circle cx="17" cy="17" r="3" fill="rgba(255,255,255,.8)"/>'
    :`<line x1="${17-dir*len}" y1="17" x2="${17+dir*len}" y2="17" stroke="#fff" stroke-width="3" stroke-linecap="round"/><polygon points="${17+dir*len},17 ${17+dir*(len-6)},12 ${17+dir*(len-6)},22" fill="#fff"/>`;
  w.innerHTML=`<svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="rgba(0,0,0,.28)" stroke="rgba(255,255,255,.35)"/><line x1="17" y1="5" x2="17" y2="8" stroke="rgba(255,255,255,.5)"/><line x1="17" y1="26" x2="17" y2="29" stroke="rgba(255,255,255,.5)"/>${arrow}</svg><span>${a}<small>wind${a===0?' calm':''}</small></span>`;
}

function tickHud(p){
  $('#angle').textContent=Math.round(p.angle)+'°';
  $('#moves').textContent=Math.round(p.moves);
  const ti=$('#timer i'); const frac=phase==='aim'&&!p.isAI?clamp(turnT/TURN_S,0,1):1;
  ti.style.width=(frac*100)+'%'; ti.classList.toggle('low',frac<0.34);
  $('#fire i').style.width=(charging?power:0)+'%';
  const m=Math.floor(matchT/60), s=Math.floor(matchT%60); $('#clock').textContent=m+':'+(s<10?'0':'')+s;
}
