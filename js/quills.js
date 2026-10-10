// The Porcupine's quills. A quill that hits a vehicle sticks in it (up to QUILL_MAX, drawn standing out of its hull), and the next blast
// to hit that vehicle (anyone's, but not another quill) does QUILL_DMG more for each one and knocks them all out, so teammates can cash
// in a Porcupine's quills too. A Burr Bomb's burst cashes in what's stuck, then throws a ring of quills that stick in turn. Quills that
// miss stand in the ground a while (effect 'qstick', drawn by fx.js)
'use strict';

// the most a vehicle carries, and each one's bonus; a Burr Bomb's ring quills: their damage and blast, and how fast they fly out (times SHOT_K)
const QUILL_MAX=6, QUILL_DMG=2, RING_DMG=6, RING_SPLASH=14, RING_V=3.6;

function stickQuill(q){ if(q.hp>0) q.quills=Math.min(QUILL_MAX,(q.quills||0)+1); }
// a blast drives q's stuck quills home: returns their bonus (before double damage and the long-flight bonus), with broken quill bits
// flying off and a note of it
function cashQuills(q){
  const n=q.quills, b=VEH_BOX[q.type]; q.quills=0;
  tagText(q,n+(n>1?' quills':' quill')+' +'+n*QUILL_DMG,'#f1ead8',1.4);
  for(let i=0;i<n*2;i++){ const a=-Math.PI/2+(Math.random()*2-1)*1.3, sp=2+Math.random()*4;
    particles.push({x:q.x+(Math.random()*2-1)*b.rx*0.5,y:q.y-b.cy-b.ry*0.4,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.6+Math.random()*0.5,s:1.4+Math.random(),kind:'dirt',
      rot:Math.random()*6,spin:(Math.random()*2-1)*0.4,c:i%2?TONES.quill.mid:TONES.qtip.mid}); }
  return n*QUILL_DMG;
}
// a Burr Bomb's ring: quills thrown out of its burst every way over the top, each a short flight of its own. Free of randomness: the
// computer's simulation throws them too (simulateAll in ai.js)
function burrOf(pr){
  const n=pr.arm.burr, out=[], {x,y}=outAt(pr), sp=RING_V*SHOT_K; // (outAt: under a cave's roof it broke on, combat.js)
  for(let i=0;i<n;i++){ const a=-Math.PI+0.3+(Math.PI-0.6)*i/(n-1);
    out.push({...pr,quill:true,piece:true,look:'quill',roof:null,x,y,px:x,py:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,dmg:RING_DMG,splash:RING_SPLASH,crater:0,windF:0.4,r:2.4,
      age:OWN_AGE,air:0,rose:false,bounces:0,trail:[],direct:null,safe:4,burn:0,thrust:0,charged:false,bolted:false}); }
  return out;
}
// a quill thuds in: no fire or crater, a puff, and a quill left standing at the angle it came in, if it found ground and no vehicle
function quillThunk(pr){
  quillHit(pr.x,pr.y,!!pr.direct); // a thwack on a hull, a kick of dust off the ground (hits.js)
  if(pr.direct) return;
  const g=surfAt(pr.x,pr.y-6); if(!(g<Infinity)||Math.abs(g-pr.y)>12) return;
  effects.push({kind:'qstick',x:pr.x,y:g,a:Math.atan2(pr.vy,pr.vx),life:4,max:4});
}

/* ---------- drawing ---------- */
// one quill from (x,y) out along a, L long: a cream shaft with its dark tip at the far end (tipOut) or buried at (x,y)
function drawQuillAt(x,y,a,L,ink,tipOut){
  const c=Math.cos(a), s=Math.sin(a), ex=x+c*L, ey=y+s*L;
  ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=1.6+OW*1.4; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey); ctx.stroke();
  ctx.strokeStyle=TONES.quill.mid; ctx.lineWidth=1.6; ctx.stroke();
  const k=tipOut?0.7:0, j=tipOut?1:0.25; ctx.strokeStyle=TONES.qtip.mid; ctx.lineWidth=1.4; ctx.beginPath(); ctx.moveTo(x+c*L*k,y+s*L*k); ctx.lineTo(x+c*L*j,y+s*L*j); ctx.stroke();
}
// the quills stuck in q, standing out of the top of its hull where they went in (the same spots each time for each vehicle)
function drawStuckQuills(q,ink){
  const b=VEH_BOX[q.type], cy=q.y-b.cy;
  for(let i=0;i<q.quills;i++){ const th=-Math.PI/2+(sHash(q.id*13+i,1)-0.5)*2.6, a=th+(sHash(q.id*13+i,2)-0.5)*0.6, L=10+sHash(q.id*13+i,3)*5;
    drawQuillAt(q.x+Math.cos(th)*b.rx*0.62,cy+Math.sin(th)*b.ry*0.7,a,L,ink,false); }
}
// a quill that missed, standing in the ground: it went in along a, so its shaft sticks back out the way it came; it fades at the end
function drawQuillStick(e,ink){
  ctx.save(); ctx.globalAlpha=clamp(e.life,0,1); drawQuillAt(e.x+Math.cos(e.a)*3,e.y+Math.sin(e.a)*3,e.a+Math.PI,13,ink,false); ctx.restore();
}
