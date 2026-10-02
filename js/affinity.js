// Affinities: each vehicle's element, which element beats which (+AFF_UP damage to the one it beats, -AFF_DOWN to the one that
// beats it), the word a hit shows, and the element icons (SVG for the menus, the same paths on canvas for the health tags)
'use strict';

const AFF_UP=0.1, AFF_DOWN=0.1;
// the ring, in order: each element beats the next, and the last beats the first. word: what a hit on the element it beats shows
const ELEMS={
  water:{name:'Water', c:'#2fc4d8', word:'Doused!', icon:'M12 2.5C12 2.5 5.5 10.6 5.5 15a6.5 6.5 0 0 0 13 0C18.5 10.6 12 2.5 12 2.5z'},
  fire: {name:'Fire',  c:'#ff8a2a', word:'Melted!', icon:'M12 2C13 6.2 18.5 8.6 18.5 14.5a6.5 6.5 0 0 1-13 0c0-3.2 1.9-5.4 3.3-6.5.1 2.1 1 3.4 2.2 3.9C10.9 8.6 10.6 5.4 12 2z'},
  steel:{name:'Steel', c:'#b9c6d4', word:'Shot down!', icon:'M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 8.6a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8z', evenodd:true},
  sky:  {name:'Sky',   c:'#b7a3ff', word:'Eroded!', icon:'M7.2 18.5a4.2 4.2 0 0 1-.7-8.35A5.8 5.8 0 0 1 17.6 8.8a4.85 4.85 0 0 1-.1 9.7z'},
  earth:{name:'Earth', c:'#d39a55', word:'Dammed!', icon:'M1.8 19.5L8.6 7l4.2 6.4 2.6-3.7 6.8 9.8z'}
};
const ELEM_RING=Object.keys(ELEMS);
const elemBeats=e=>ELEM_RING[(ELEM_RING.indexOf(e)+1)%ELEM_RING.length]; // the element e beats
const elemBeatenBy=e=>ELEM_RING[(ELEM_RING.indexOf(e)+ELEM_RING.length-1)%ELEM_RING.length]; // the element that beats e
const VEH_ELEM={water:['frog','shrimp'], fire:['rocket','buggy'], steel:['tank','porcupine'], sky:['drifter','thunderbird','skunk'], earth:['mortar','oak','beetle']};
for(const e in VEH_ELEM) for(const v of VEH_ELEM[e]) VEH[v].el=e;
// 1 + AFF_UP if a's element beats t's, 1 - AFF_DOWN if t's beats a's, else 1 (vehicle types)
function affinity(a,t){ const ea=VEH[a]?.el, et=VEH[t]?.el; return !ea||!et?1:elemBeats(ea)===et?1+AFF_UP:elemBeats(et)===ea?1-AFF_DOWN:1; }
// what by's weapons do to vehicle q, as a multiplier: 1 with no attacker (falls, the hazard, the weather), and in the setup
// screen's films (demo.js), whose damage lines and pictures show an even matchup
const affK=(by,q)=>!by||typeof demoOn!=='undefined'&&demoOn?1:affinity(by.type,q.type);
const AFF_RESIST='#aeb4c2';
// the word over q when by's hit counts: the attacker's element word in its colour, or Resisted in grey; once per vehicle while one shows
function affTag(q,by){
  const k=affK(by,q); if(k===1||texts.some(x=>x.over===q&&x.aff)) return;
  const E=ELEMS[VEH[by.type].el], tx=k>1?tagText(q,E.word,E.c,1.3):tagText(q,'Resisted',AFF_RESIST,1.3); tx.aff=true;
}
// an element's icon as inline SVG (menus), size in CSS pixels
const elemSvg=(e,size=18)=>`<svg class="elIcon" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${ELEMS[e].icon}" fill="${ELEMS[e].c}"${ELEMS[e].evenodd?' fill-rule="evenodd"':''} stroke="#1b2540" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
// the ring as a row: each element, an arrow to the one it beats, and the first again at the end to close it
function elemRingHtml(){
  const cell=e=>`<span class="elCell" title="${ELEMS[e].name} beats ${ELEMS[elemBeats(e)].name}">${elemSvg(e,22)}<small>${ELEMS[e].name}</small></span>`;
  return '<div class="elChain">'+ELEM_RING.map(cell).join('<i class="elArrow" aria-hidden="true">›</i>')+'<i class="elArrow" aria-hidden="true">›</i>'+cell(ELEM_RING[0])+'</div>'+
    `<p class="elNote">Each beats the next: +${Math.round(AFF_UP*100)}% damage to the one it beats, −${Math.round(AFF_DOWN*100)}% to the one that beats it.</p>`;
}
// an element's icon on canvas, centred on (x,y), r its half-width, with an ink outline lw wide
const elemPaths={};
function drawElemIcon(c,e,x,y,r,lw){
  const E=ELEMS[e], p=elemPaths[e]||(elemPaths[e]=new Path2D(E.icon)), k=r/12;
  c.save(); c.translate(x-12*k,y-12*k); c.scale(k,k);
  c.lineJoin='round'; c.lineWidth=lw/k; c.strokeStyle=VEH_INK; c.stroke(p); c.fillStyle=E.c; c.fill(p,E.evenodd?'evenodd':'nonzero');
  c.restore();
}
