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
const VEH_ELEM={water:['frog','shrimp','croc','snowmobile'], fire:['rocket','buggy','dragon','salamander'], steel:['tank','porcupine','mole','halftrack'], sky:['drifter','thunderbird','skunk','yacht'], earth:['mortar','turtle','beetle','dozer']};
for(const e in VEH_ELEM) for(const v of VEH_ELEM[e]) VEH[v].el=e;
for(const v in VEH) if(VEH[v].hidden) VEH[v].el=VEH[VEH[v].form].el; // (a form shares its vehicle's element)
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
// the ring as a pentagon (SVG): each element in a disc at a corner, Water at the top and clockwise from there, an arrow from each to
// the one it beats with the word that hit shows beside it (inked like the icons), and the bonus in the middle. Each word is set off
// its arrow, the discs and the names by EP.gap, measured from the nearest edge of its box, and grows away from its arrow, so no line
// touches any text and no two texts touch; the viewBox fits everything drawn (text widths estimated at EP.em of their size)
const EP={R:108, r:24, bow:10, head:9, gap:6, word:14, name:13, em:.62};
function elemRingHtml(){
  const {R,r,bow,head,gap,word,name,em}=EP, f=v=>+v.toFixed(1), out=[], bb=[0,0,0,0], names=[];
  const grow=(x0,y0,x1,y1)=>{ bb[0]=Math.min(bb[0],x0); bb[1]=Math.min(bb[1],y0); bb[2]=Math.max(bb[2],x1); bb[3]=Math.max(bb[3],y1); };
  // a text's box from its anchor point and baseline, and the text itself (returns the box)
  const tbox=(x,y,s,size,anchor)=>{ const w=s.length*size*em, x0=anchor==='start'?x:anchor==='end'?x-w:x-w/2; return {x0,y0:y-size*.8,x1:x0+w,y1:y+size*.25}; };
  const text=(x,y,s,size,cls,anchor='middle',weight=500,attrs='')=>{ const b=tbox(x,y,s,size,anchor); grow(b.x0,b.y0,b.x1,b.y1);
    out.push(`<text class="${cls}" x="${f(x)}" y="${f(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"${attrs}>${s}</text>`); return b; };
  const apart=(a,b)=>Math.hypot(Math.max(a.x0-b.x1,b.x0-a.x1,0),Math.max(a.y0-b.y1,b.y0-a.y1,0));
  const P=ELEM_RING.map((e,i)=>{ const a=(72*i-90)*Math.PI/180; return {e,i,x:R*Math.cos(a),y:R*Math.sin(a)}; });
  for(const p of P){ // the disc, its icon, and its name on the outside: over the top one, beside the rest
    const k=r*1.12/24, side=Math.sign(Math.round(p.x));
    out.push(`<circle class="elDisc" cx="${f(p.x)}" cy="${f(p.y)}" r="${r}"/>`,
      `<path d="${ELEMS[p.e].icon}" transform="translate(${f(p.x-12*k)} ${f(p.y-12*k)}) scale(${f(k*100)/100})" fill="${ELEMS[p.e].c}"${ELEMS[p.e].evenodd?' fill-rule="evenodd"':''} stroke="#1b2540" stroke-width="1.6" stroke-linejoin="round"/>`);
    grow(p.x-r,p.y-r,p.x+r,p.y+r);
    names.push(text(side?p.x+side*(r+6):p.x,side?p.y+name*.35:p.y-r-8,ELEMS[p.e].name,name,'elName',side>0?'start':side<0?'end':'middle'));
  }
  for(const p of P){ // the arrow to the one it beats, trimmed clear of both discs and bowed outward, and its word
    const q=P[(p.i+1)%5], L=Math.hypot(q.x-p.x,q.y-p.y), ux=(q.x-p.x)/L, uy=(q.y-p.y)/L, t=r+7, E=ELEMS[p.e];
    const A={x:p.x+ux*t,y:p.y+uy*t}, B={x:q.x-ux*(t+head),y:q.y-uy*(t+head)}, mx=(A.x+B.x)/2, my=(A.y+B.y)/2, ml=Math.hypot(mx,my), nx=mx/ml, ny=my/ml;
    const C={x:mx+nx*bow,y:my+ny*bow}, tl=Math.hypot(B.x-C.x,B.y-C.y), tx=(B.x-C.x)/tl, ty=(B.y-C.y)/tl, T={x:B.x+tx*head,y:B.y+ty*head}, w=head*.62;
    out.push(`<path d="M${f(A.x)} ${f(A.y)}Q${f(C.x)} ${f(C.y)} ${f(B.x)} ${f(B.y)}" fill="none" stroke="${E.c}" stroke-width="3" stroke-linecap="round"/>`,
      `<path d="M${f(T.x)} ${f(T.y)}L${f(B.x-ty*w)} ${f(B.y+tx*w)}L${f(B.x+ty*w)} ${f(B.y-tx*w)}Z" fill="${E.c}"/>`);
    // the word beside the arrow's middle: anchored on the side away from the arrow, so only its height (and, centred, its width)
    // reaches back toward it; then moved further out until its box is clear of every disc and name by gap too
    const s=E.word, anchor=nx>.3?'start':nx<-.3?'end':'middle', hh=word*.53, m={x:.25*A.x+.5*C.x+.25*B.x,y:.25*A.y+.5*C.y+.25*B.y};
    let D=gap+Math.abs(ny)*hh+(anchor==='middle'?Math.abs(nx)*s.length*word*em/2:0);
    const at=()=>tbox(m.x+nx*D,m.y+ny*D+word*.275,s,word,anchor);
    while(!(b=>P.every(d=>apart(b,{x0:d.x,y0:d.y,x1:d.x,y1:d.y})>=r+gap)&&names.every(n=>apart(b,n)>=gap))(at())) D++;
    text(m.x+nx*D,m.y+ny*D+word*.275,s,word,'elWord',anchor,700,` fill="${E.c}" stroke="#1b2540" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke"`);
  }
  text(0,4,`+${Math.round(AFF_UP*100)}%`,30,'elBig','middle',700);
  text(0,24,'to the one it beats',12,'elSmall');
  text(0,40,`−${Math.round(AFF_DOWN*100)}% back from it`,12,'elSmall');
  const pad=4;
  return `<svg class="elPent" viewBox="${f(bb[0]-pad)} ${f(bb[1]-pad)} ${f(bb[2]-bb[0]+2*pad)} ${f(bb[3]-bb[1]+2*pad)}" aria-hidden="true">${out.join('')}</svg>`;
}
// an element's icon on canvas, centred on (x,y), r its half-width, with an ink outline lw wide
const elemPaths={};
function drawElemIcon(c,e,x,y,r,lw){
  const E=ELEMS[e], p=elemPaths[e]||(elemPaths[e]=new Path2D(E.icon)), k=r/12;
  c.save(); c.translate(x-12*k,y-12*k); c.scale(k,k);
  c.lineJoin='round'; c.lineWidth=lw/k; c.strokeStyle=VEH_INK; c.stroke(p); c.fillStyle=E.c; c.fill(p,E.evenodd?'evenodd':'nonzero');
  c.restore();
}
