// Signature hits: how each vehicle's shots go off. The animals' are not fire at all; the guns' (Tank, Rocket, Mortar, Buggy) are fire
// blasts (explode in effects.js), each with its own character: see 'the guns' below.
// A Pistol Shrimp's bubble collapses in a flash of light and a burst of spray, as a real pistol shrimp's does (a Boiling Bubble's in
// steam); an Oak's acorn cracks into splinters and leaves, and its roots whip up out of the ground; a Dung Beetle's ball splats,
// leaving a splat that draws flies, and its Boulder shatters into stone and dust; a Frog's belly flop throws a crown of muddy splash,
// its tongue smacks and its froglets pop in goo; a Porcupine's quills thwack in and its Burr Bomb bursts in quills and fur; and a
// Drifter's Thunderhead strikes in blue lightning, like the weather's. Each is put together from the shared pieces (blastPop,
// blastRing, blastWave, blastDebris, blastPuffs) plus its own bits (particles with bit set, drawn by drawBit) and 'hfx' effects
// (drawHfx; a splat is drawn on the ground under the vehicles, drawSplats). Called from impact in combat.js, after carve.
'use strict';

const WATER_POP=['#e9fbff','#7fd3f5','#ffffff'], BUBBLE_FILL='rgba(215,242,255,.35)';
// the ground's own dust, for puffs: [lit, base]
function dustCol(){ const c=SCENE.biome.chunks[0]; return [mixHex(c,'#ffffff',0.6),mixHex(c,'#ffffff',0.3)]; }
function hfx(type,x,y,o){ const e=Object.assign({kind:'hfx',type,x,y},o); e.max=e.life; effects.push(e); return e; }
// n drops of colours cs thrown out at about speed sp, spread radians either side of a0 (straight up by default), sized s
function hitSpray(x,y,n,cs,sp,spread=1.1,a0=-Math.PI/2,s=[1.4,3]){
  for(let i=0;i<n;i++){ const a=a0+(Math.random()*2-1)*spread, v=sp*(0.45+Math.random()*0.75);
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:0.5+Math.random()*0.5,s:s[0]+Math.random()*(s[1]-s[0]),kind:'drop',c:cs[i%cs.length]}); }
}
// n bits of a kind thrown out round straight up. o: cs (and bs, their backs) colours; sp: speed; spread: radians either side; s: [min,
// max] size; life; jx: how far apart they start; and how they move: fl flutters down (a leaf, fur), rise wobbles up (a bubble), hard
// bounces off the ground like a clod (a splinter, a shard), stick stays where it lands (goo). a0: the way they fly (straight up by
// default). each(q,i) sets anything else
function hitBits(kind,x,y,n,o){
  for(let i=0;i<n;i++){ const a=(o.a0??-Math.PI/2)+(Math.random()*2-1)*(o.spread??1.2), v=(o.sp??4)*(0.4+Math.random()*0.8);
    const q={bit:true,kind,x:x+(Math.random()*2-1)*(o.jx||0),y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:(o.life||1)*(0.7+Math.random()*0.6),
      s:o.s[0]+Math.random()*(o.s[1]-o.s[0]),c:o.cs[i%o.cs.length],b:o.bs&&o.bs[i%o.bs.length],rot:Math.random()*6,
      spin:reduceMotion?0:(Math.random()*2-1)*(o.spin??0.3),hard:o.hard,stick:o.stick,rise:o.rise,ph:Math.random()*6};
    if(o.fl){ q.fl=true; q.fp=Math.random()*6; q.fsp=reduceMotion?0:0.1+Math.random()*0.15; }
    if(o.each) o.each(q,i);
    particles.push(q); }
}
const hitBubbles=(x,y,n,s=[1.4,3.6])=>hitBits('bubble',x,y,n,{cs:['#e6f8ff'],sp:2,spread:Math.PI,s,life:1.2,rise:true,jx:6});
// n streaks of hot metal flying out along a0, give or take spread, at about speed sp
const hitStreaks=(x,y,n,sp,a0=-Math.PI/2,spread=Math.PI,cs=['#fff3c4','#ffd166','#ffae4a'])=>hitBits('streak',x,y,n,{cs,sp,a0,spread,s:[1.1,1.8],life:0.4});

/* ---------- the hits ---------- */
// what impact (combat.js) calls once the crater is dug: true if pr's weapon has a hit of its own here (R: its crater's radius,
// splash: its blast's reach), false for the ordinary fire blast
function signatureHit(pr,R,splash){
  const A=pr.arm, x=pr.x, y=pr.y;
  if(A.cloud) stormHit(x,y,R,splash);
  else if(pr.froglet) frogletHit(x,y,R);
  else if(A.leap) bellyFlop(x,y,R,splash);
  else if(A.snap) (A.bore?boilHit:bubbleHit)(x,y,R);
  else if(A.id==='acorn') acornHit(x,y,R);
  else if(A.tunnel||A.uproot) rootHit(x,y,R,splash,!!A.uproot);
  else if(A.boulder) boulderHit(x,y,R);
  else if(A.grow) dungHit(x,y,R);
  else if(A.burr) burrHit(x,y,R);
  else if(pr.rivet) rivetHit(x,y,R); // a Drill Mole's rivet, and its bit bursting out of the ground (mole.js)
  else if(A.dig) drillHit(x,y,R);
  else if(A.hops) bubbleHit(x,y,R); // the Crocodile's Water Bomb bursts like a pistol shrimp's bubble
  else if(A.lava) fireballHit(x,y,R); // the Dragon's fire (dragon.js)
  else if(A.id==='heavy'||A.id==='salvo') heavyHit(x,y,R);
  else if(A.id==='sabot') sabotHit(x,y,R,Math.atan2(pr.vy||0,pr.vx||pr.owner.facing));
  else if(A.id==='booster'||A.id==='swarm'||pr.missile) rocketHit(x,y,R);
  else if(A.id==='bouncer'||A.id==='roller') boomHit(x,y,R,!!pr.small);
  else if(A.id==='buster') busterHit(x,y,R);
  else if(A.id==='splitter'||A.id==='cluster') junkHit(x,y,R);
  else if(A.id==='scatter') pelletHit(x,y,R,Math.atan2(pr.vy||0,pr.vx||pr.owner.facing),!!pr.direct);
  else return false;
  return true;
}
// Pistol Shrimp: the bubble collapses on itself, then a flash of light and a burst of spray, a ring of water and bubbles rising
function bubbleHit(x,y,R){
  hfx('implode',x,y,{life:0.12,r:R*1.1});
  blastFlash(x,y,R*2,'170,225,255',0.3,0.05);
  blastPop(x,y,clamp(R*1.1,16,28),{n:8,pal:WATER_POP,delay:0.05});
  blastRing(x,y,R*3.2,'200,240,255',0.05);
  hitSpray(x,y,22,[TONES.water.hi,TONES.water.mid,'#ffffff'],8,1.05,-Math.PI/2,[1.6,3.6]);
  hitBubbles(x,y,12);
  blastPuffs(x,y,R,3,{col:['#f4fcff','#c4e8f7'],r:R*0.35,life:0.8});
  blastWave(x,y,R,['#eefaff','#bfe3f3']);
  blastDebris(x,y,R,{n:0.6});
}
// a Twin Jet splashes down: a flash of spray, droplets thrown up, a ring of water and a little mist; it leaves no hole
function jetHit(x,y){
  blastFlash(x,y,26,'170,225,255',0.2,0.03);
  blastRing(x,y,34,'200,240,255',0.03);
  hitSpray(x,y,18,[TONES.water.hi,TONES.water.mid,'#ffffff'],7,0.9,-Math.PI/2,[1.4,3.2]);
  blastPuffs(x,y,10,2,{col:['#f4fcff','#c4e8f7'],r:5,life:0.6});
}
// a Boiling Bubble: the same collapse, but in a burst of steam and scalding spray
function boilHit(x,y,R){
  hfx('implode',x,y,{life:0.14,r:R*0.8});
  blastFlash(x,y,R*1.6,'255,236,220',0.3,0.06);
  blastPop(x,y,clamp(R*0.7,14,26),{n:9,pal:['#ffffff','#ffd7cc','#ffffff'],delay:0.06});
  blastRing(x,y,R*2.8,'255,240,232',0.06);
  hitSpray(x,y,24,[TONES.water.hi,'#ffffff',TONES.water.mid],8,1.1);
  hitBubbles(x,y,16,[1.6,4.2]);
  blastPuffs(x,y,R,9,{steam:true,r:R*0.4,up:1.1,life:1.6});
  blastWave(x,y,R,['#ffffff','#e3eef7']);
  blastDebris(x,y,R);
}
// Oak's acorn: it cracks open in a burst of sap-green light, wood splinters, its shell and cap, and leaves fluttering down
function acornHit(x,y,R){
  blastFlash(x,y,R*1.3,'215,245,140',0.3);
  blastPop(x,y,clamp(R*0.7,12,26),{n:9,pal:['#fbffd9','#b9dc5a','#fffbe0']});
  blastRing(x,y,R*2.4,'235,248,200');
  blastWave(x,y,R);
  blastDebris(x,y,R);
  hitBits('splinter',x,y,14,{cs:[TONES.wood.hi,TONES.acorn.mid,TONES.wood.mid],sp:7,s:[4,8],life:1.2,hard:true});
  hitBits('shell',x,y,3,{cs:[TONES.acorn.mid],sp:6,spread:0.8,s:[4,5],life:1.6,hard:true,each:(q,i)=>{ q.cap=i===0; }});
  hitBits('leaf',x,y,10,{cs:[TONES.leaf.mid,TONES.leaflt.mid,TONES.leaf.hi],bs:[TONES.leafdk.mid],sp:6,spread:1.1,s:[3.5,5.5],life:2,fl:true});
  blastPuffs(x,y,R,4,{col:dustCol(),r:R*0.35});
}
// Root Snare (and, big, Uproot): roots whip up out of the ground and sink back, in a spray of soil
function rootHit(x,y,R,splash,big){
  const g=surfAt(x,y-8), gy=g<Infinity&&Math.abs(g-y)<R*1.5+8?g:y, n=big?7:4;
  hfx('roots',x,gy,{life:big?0.9:0.7,roots:Array.from({length:n},(_,i)=>({dx:((i+0.5)/n-0.5)*splash*(big?1.4:0.9)+(Math.random()*2-1)*6,
    h:splash*(big?1.1:0.8)*(0.6+Math.random()*0.5),s:Math.random()<0.5?-1:1,w:(big?5:3.5)*(0.7+Math.random()*0.5),ph:Math.random()*6}))});
  blastPop(x,y,clamp(R*0.8,12,24),{n:7,pal:['#fff1d6','#c9a26e','#fff8ea'],sharp:0.4});
  blastRing(x,y,R*(big?3.2:2.4),'240,225,195');
  blastWave(x,y,big?R*1.6:R);
  blastDebris(x,y,R,{n:big?1.6:1.2});
  blastPuffs(x,y,R,big?6:3,{col:dustCol(),r:R*0.45,life:1.3});
  if(big) hitBits('leaf',x,gy,6,{cs:[TONES.leaf.mid,TONES.leaflt.mid],bs:[TONES.leafdk.mid],sp:6,s:[3.5,5],life:2,fl:true,jx:splash*0.5});
}
// Dung Beetle's ball: it splats, throwing dung that sticks where it lands, leaves a splat on the ground and draws a few flies
function dungHit(x,y,R){
  const g=surfAt(x,y-8), on=g<Infinity&&g-y<R*1.5;
  if(on) hfx('splat',x,g,{life:4,blobs:Array.from({length:7},(_,i)=>({dx:(i?(Math.random()*2-1)*R*1.1:0),r:R*(i?0.25+Math.random()*0.2:0.55)}))});
  blastPop(x,y,clamp(R*0.75,12,26),{n:8,pal:['#f3e3c2','#a07a4c','#f6ead2'],sharp:0.62});
  blastRing(x,y,R*2.4,'232,214,178');
  blastWave(x,y,R,[mixHex(TONES.dung.hi,'#ffffff',0.35),TONES.dung.hi]);
  hitBits('goo',x,y,14,{cs:[TONES.dung.mid,TONES.dung.lo,TONES.dung.hi],sp:6,spread:1.1,s:[2,4.5],life:1.2,hard:true,stick:true});
  blastDebris(x,y,R,{n:0.6});
  blastPuffs(x,y,R,4,{col:['#cdb98f','#8f7650'],r:R*0.35,life:1.4});
  if(on) hfx('flies',x,g-14,{life:3.2,n:3});
}
// the Boulder: it shatters into stone in a big cloud of dust
function boulderHit(x,y,R){
  blastFlash(x,y,R*1.1,'255,248,235',0.2);
  blastPop(x,y,clamp(R*0.6,14,26),{n:10,pal:['#ffffff','#d9d3c8','#ffffff'],sharp:0.4});
  blastRing(x,y,R*2.8,'235,230,222');
  blastWave(x,y,R*1.3);
  hitBits('shard',x,y,22,{cs:['#c9c3b9','#9a948b','#76716a'],sp:8,s:[3,7],life:1.4,hard:true});
  blastDebris(x,y,R,{n:0.7});
  blastPuffs(x,y,R,10,{col:dustCol(),r:R*0.4,life:1.8,up:0.4,vx:1});
}
// Frog's belly flop: a flat thud, a crown of muddy splash out both ways, a big shockwave flattening the grass
function bellyFlop(x,y,R,splash){
  const mud=[TONES.water.mid,'#6e9a5a',TONES.water.hi,SCENE.biome.soil.base];
  blastPop(x,y-4,clamp(R*1.7,24,36),{n:10,pal:['#f4ffd6','#a6d95a','#ffffff'],sy:0.55});
  blastRing(x,y,splash*2.1,'225,245,200');
  blastWave(x,y,Math.max(R,splash*0.7));
  for(const s of [-1,1]) hitSpray(x+s*8,y-2,18,mud,9.5,0.35,-Math.PI/2+s*0.8,[2,4.2]);
  blastDebris(x,y,R,{n:0.8,blades:2.5});
  for(const s of [-1,1]) blastPuffs(x+s*R,y,R,3,{col:dustCol(),r:R*0.6,life:1,vx:1.2,up:0.2});
}
// Tongue Lash: a pink smack and slime on a vehicle; a little dust off the ground
function tongueHit(x,y,direct){
  if(direct){ blastPop(x,y,14,{n:7,pal:['#fff0f4','#f39ab0','#ffffff']}); blastRing(x,y,40,'255,214,226');
    hitSpray(x,y,8,[TONES.pink.mid,TONES.pink.hi,'#e9fff0'],4,1.4,-Math.PI/2,[1.2,2.4]); }
  else blastPuffs(x,y,10,2,{col:dustCol(),r:5,life:0.7});
}
// a froglet pops in green goo
function frogletHit(x,y,R){
  blastPop(x,y,12,{n:7,pal:['#f4ffd6','#9ad04f','#ffffff']});
  blastRing(x,y,R*3,'215,240,185');
  hitBits('goo',x,y,8,{cs:[TONES.frog.mid,TONES.frog.hi,TONES.spot.mid],sp:4.5,spread:1.3,s:[1.6,3],life:1,hard:true,stick:true});
  hitBubbles(x,y,4,[1.2,2.4]);
  blastDebris(x,y,R,{n:0.5});
  blastPuffs(x,y,R,2,{col:['#effbd8','#b9dc8a'],r:6,life:0.8});
}
// a Porcupine's quill: a thwack and quill splinters on a vehicle; a kick of dust off the ground (quillThunk in quills.js)
function quillHit(x,y,direct){
  if(direct){ blastPop(x,y,9,{n:6,pal:['#fffaf0','#e9dcc0','#ffffff']});
    hitBits('splinter',x,y,3,{cs:[TONES.quill.mid,TONES.qtip.mid],sp:3.5,spread:1.5,s:[2.5,4],life:0.7,hard:true}); }
  else { blastPuffs(x,y,6,1,{col:dustCol(),r:4,life:0.6}); hitSpray(x,y,3,SCENE.biome.chunks,2.5,0.8,-Math.PI/2,[1,1.8]); }
}
// a Burr Bomb: a spiky burst of quills (its ring of quills flies out of it: burrOf in quills.js) and tufts of fur
function burrHit(x,y,R){
  blastPop(x,y,clamp(R*1.1,14,24),{n:12,pal:['#fffaf0','#e9dcc0','#ffffff'],sharp:0.32});
  blastRing(x,y,R*2.6,'245,236,215');
  blastWave(x,y,R);
  hitBits('fur',x,y,10,{cs:[TONES.pfur.hi,TONES.pfur.mid],sp:5,spread:1.4,s:[3,5],life:1.8,fl:true});
  hitBits('splinter',x,y,6,{cs:[TONES.quill.mid,TONES.quill.lo],sp:6,s:[3,5],life:1,hard:true});
  blastDebris(x,y,R,{n:0.8});
  blastPuffs(x,y,R,3,{col:dustCol(),r:R*0.4,life:1.1});
}
// a Thunderhead's strike: blue lightning bursting out where its bolt comes down, as the Thunderbird's gold does (thunder.js)
function stormHit(x,y,R,splash){
  const B=TPAL.blue, g=surfAt(x,y-4);
  tfx('sky',x,y,{life:0.16,a:0.14,pal:B});
  tfx('orb',x,y,{life:0.3,r:splash*0.5,pal:B});
  tfx('ring',x,y,{life:0.5,r:splash*1.3,pal:B});
  forks(x,y,6,splash,1,0.34,-Math.PI/2,2.6,B);
  if(g<Infinity&&g-y<40) tfx('crawl',x,g,{life:0.55,L:splash*1.4,pal:B});
  tfx('crackle',x,y,{life:0.7,r:splash*0.6,pal:B});
  for(let i=0;i<22;i++){ const a=Math.random()*Math.PI*2, v=6*(0.35+Math.random());
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1.5,life:0.35+Math.random()*0.45,s:1.6+Math.random()*1.6,kind:'spark',c:Math.random()<0.3?'#ffffff':'#bcd4ff'}); }
  blastWave(x,y,R,['#eef3ff','#b9c8ea']);
  blastDebris(x,y,R,{n:0.8});
  blastPuffs(x,y,R,3,{col:['#e8ecf7','#aab4cf'],r:R*0.4});
}

/* ---------- the guns ---------- */
// Tank's Heavy Shell (and each Triple Salvo shell): a white-hot core, then the fireball with streaks of hot shrapnel, then a column
// of dark smoke rising out of it
function heavyHit(x,y,R){
  blastFlash(x,y,R*1.1,'255,255,240',0.12);
  explode(x,y,R,false,{smoke:0.7,pop:{n:10}});
  hitStreaks(x,y,10,9);
  for(let i=0;i<6;i++) effects.push({kind:'smoke',dark:true,x:x+(Math.random()*2-1)*R*0.2,y:y-R*0.3-i*R*0.12,r:R*(0.3+i*0.03),vx:(Math.random()*2-1)*0.2,
    vy:-1.1-i*0.08,life:2.2,max:2.6,delay:0.15+i*0.06});
}
// Sabot Round: no fireball, it's a dart: a cold flash, sparks and metal shards sprayed on along its flight (a), a kick of dust that way
function sabotHit(x,y,R,a){
  blastFlash(x,y,R*1.2,'235,242,255',0.15);
  blastPop(x,y,clamp(R,14,22),{n:6,pal:['#ffffff','#c9d3e6','#ffffff'],sharp:0.3});
  blastLight(x,y,R*0.6);
  hitStreaks(x,y,16,10,a,0.55);
  hitBits('shard',x,y,8,{cs:[TONES.steel.hi,TONES.steel.mid,TONES.gun.mid],sp:7,a0:a,spread:0.7,s:[2,4],life:1,hard:true});
  blastRing(x,y,R*2,'225,232,245');
  blastWave(x,y,R);
  blastDebris(x,y,R,{n:0.8});
  blastPuffs(x,y,R,4,{col:dustCol(),r:R*0.45,dx:Math.cos(a)*1.4,vx:0.3,up:0.3,life:1});
}
// Rocket's Booster and Swarm Pods (and an airstrike's missiles): a fast, bright fuel flash, thin streaks flying far, black oily smoke
function rocketHit(x,y,R){
  explode(x,y,R,false,{smoke:0.5,flash:1.25,pop:{n:8,sharp:0.36}});
  hitStreaks(x,y,14,11,-Math.PI/2,Math.PI*0.9,['#ffffff','#ffe27a','#ff9a3c']);
  blastPuffs(x,y,R,4,{dark:true,r:R*0.42,up:0.8,life:2,stagger:0.08});
}
// Mortar's Bouncer (its small bombs too) and Roller: the cartoon bomb's BOOM, a fat round star and a ring of puffs bursting out
function boomHit(x,y,R,small){
  explode(x,y,R,false,{pop:{n:12,sharp:0.64},popK:1.3,smoke:0.6});
  const n=small?6:9; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2;
    effects.push({kind:'smoke',col:['#ffffff','#d9dbe6'],x:x+Math.cos(a)*R*0.3,y:y-R*0.2+Math.sin(a)*R*0.2,r:R*(small?0.22:0.28),vx:Math.cos(a)*1.3,vy:Math.sin(a)*0.7-0.3,life:0.9,max:1.1}); }
}
// Bunker Buster: a muffled thump deep in the ground, then a column of earth thrown straight up out of the pit and its dust hanging
function busterHit(x,y,R){
  const B=SCENE.biome, cl=B.vegCap?[B.soil.base,B.soil.mid,B.soil.deep]:B.chunks;
  blastFlash(x,y,R*0.9,undefined,0.3);
  blastPop(x,y,clamp(R*0.5,14,26),{n:9,pal:['#fff1d6','#b8844f','#ffe0b0'],sharp:0.4});
  blastLight(x,y,R*0.7);
  blastRing(x,y,R*2.2,'240,222,190');
  blastWave(x,y,R*1.4);
  blastDebris(x,y,R,{n:1.3});
  for(let i=0;i<26;i++){ const a=-Math.PI/2+(Math.random()*2-1)*0.22, v=8+Math.random()*9;
    particles.push({x:x+(Math.random()*2-1)*R*0.3,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:1.2+Math.random()*0.6,s:3+Math.random()*5,kind:'dirt',rot:Math.random()*6,spin:(Math.random()*2-1)*0.3,c:cl[i%cl.length]}); }
  for(let i=0;i<7;i++) effects.push({kind:'smoke',col:dustCol(),x:x+(Math.random()*2-1)*R*(0.1+i*0.05),y:y-i*R*(0.3+Math.random()*0.1),r:R*(0.32-i*0.02)*(0.8+Math.random()*0.4),
    vx:(Math.random()*2-1)*(0.3+i*0.08),vy:-0.6-i*0.15,life:1.8,max:2.2,delay:i*0.05}); // (it billows wider as it goes up)
  blastPuffs(x,y,R,3,{fire:true,r:R*0.3,life:1.4});
}
// Buggy's Splitter and Cluster Storm bomblets: a small fire blast throwing scrap: nuts, bolts and springs
function junkHit(x,y,R){
  explode(x,y,R,false,{smoke:0.7});
  hitBits('junk',x,y,R<12?3:6,{cs:[TONES.steel.hi,TONES.gun.hi,TONES.brass.mid],sp:6,s:[2.4,3.6],life:1.4,hard:true,spin:0.4,each:(q,i)=>{ q.j=i%3; }});
}
// a Scattergun pellet: no fireball, it ricochets: sparks glancing off whatever it struck (back off a hull, on and up off the ground,
// a: the way it flew) and a kick of dust
function pelletHit(x,y,R,a,direct){
  const s=Math.sign(Math.cos(a))||1;
  blastPop(x,y,9,{n:5,pal:['#ffffff','#ffe27a','#ffffff'],sharp:0.3});
  hitStreaks(x,y,6,7,direct?-Math.PI/2-s*0.9:-Math.PI/2+s*0.7,0.6);
  blastDebris(x,y,R,{n:direct?0.3:0.6,blades:0.5});
  if(!direct) blastPuffs(x,y,R,2,{col:dustCol(),r:5,life:0.7,dx:s*0.6});
}

/* ---------- drawing ---------- */
// one bit (drawEffects in fx.js, with its fade already set)
function drawBit(q,ink){
  const K=q.kind, k=q.s;
  ctx.lineJoin='round'; ctx.lineCap='round';
  if(K==='streak'){ // hot metal: a line along its flight, its colour round a white core
    const v=Math.hypot(q.vx,q.vy)||1, L=Math.min(14,v*2), x1=q.x-q.vx/v*L, y1=q.y-q.vy/v*L;
    ctx.beginPath(); ctx.moveTo(q.x,q.y); ctx.lineTo(x1,y1); ctx.strokeStyle=q.c; ctx.lineWidth=k*1.8; ctx.stroke(); ctx.strokeStyle='#ffffff'; ctx.lineWidth=k*0.6; ctx.stroke(); return; }
  if(K==='junk'){ // scrap off a Buggy's bomblet: a nut, a bolt or a spring
    ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot);
    if(q.j===2){ ctx.beginPath(); for(let i=0;i<=6;i++){ const px=-k+i*k/3, py=i%2?-k*0.45:k*0.45; i?ctx.lineTo(px,py):ctx.moveTo(px,py); }
      ctx.strokeStyle=ink; ctx.lineWidth=1.3+OW*2; ctx.stroke(); ctx.strokeStyle=q.c; ctx.lineWidth=1.3; ctx.stroke(); }
    else { ctx.beginPath(); if(q.j===0) for(let i=0;i<6;i++){ const a=i*Math.PI/3; i?ctx.lineTo(Math.cos(a)*k,Math.sin(a)*k):ctx.moveTo(k,0); }
      else { ctx.rect(-k*0.6,-k*0.22,k*1.6,k*0.44); ctx.rect(-k*1.1,-k*0.55,k*0.5,k*1.1); }
      ctx.closePath(); ctx.strokeStyle=ink; ctx.lineWidth=OW*1.2; ctx.stroke(); ctx.fillStyle=q.c; ctx.fill();
      if(q.j===0){ ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(0,0,k*0.38,0,7); ctx.fill(); } }
    ctx.restore(); return; }
  if(K==='bubble'){ // a see-through bubble with a white glint
    ctx.beginPath(); ctx.arc(q.x,q.y,k,0,7); ctx.fillStyle=BUBBLE_FILL; ctx.fill(); ctx.lineWidth=OW; ctx.strokeStyle=ink; ctx.stroke();
    ctx.strokeStyle='#ffffff'; ctx.lineWidth=0.9; ctx.beginPath(); ctx.arc(q.x,q.y,k*0.68,-2.7,-1.3); ctx.stroke(); return; }
  if(K==='leaf'||K==='fur'){ // turning over as it flutters (scaleY=cos), then outlined at full weight
    const fl=Math.cos(q.fp); ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.rot); ctx.scale(1,Math.abs(fl)<0.2?(fl<0?-0.2:0.2):fl); ctx.beginPath();
    if(K==='leaf'){ ctx.moveTo(-k,0); ctx.quadraticCurveTo(0,-k*0.75,k,0); ctx.quadraticCurveTo(0,k*0.75,-k,0); ctx.restore();
      ctx.strokeStyle=ink; ctx.lineWidth=OW; ctx.stroke(); ctx.fillStyle=fl<0&&q.b?q.b:q.c; ctx.fill(); }
    else { ctx.moveTo(-k,0); ctx.bezierCurveTo(-k*0.3,-k*0.9,k*0.3,k*0.9,k,0); ctx.restore();
      ctx.strokeStyle=ink; ctx.lineWidth=1.8+OW*2; ctx.stroke(); ctx.strokeStyle=q.c; ctx.lineWidth=1.8; ctx.stroke(); }
    return; }
  ctx.save(); ctx.translate(q.x,q.y); ctx.rotate(q.stuck?0:q.rot); ctx.beginPath();
  if(K==='splinter'){ ctx.moveTo(-k,0); ctx.lineTo(-k*0.2,-k*0.17); ctx.lineTo(k,-k*0.04); ctx.lineTo(k*0.1,k*0.15); ctx.closePath(); }
  else if(K==='shard'){ for(let i=0;i<4;i++){ const a=i*Math.PI/2+emberHash(q.s*53,i)*0.9, r=k*(0.55+0.5*emberHash(q.s*31,i)); i?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r); } ctx.closePath(); }
  else if(K==='goo'){ if(q.stuck) ctx.ellipse(0,-k*0.35,k*1.35,k*0.5,0,0,7); else ctx.ellipse(0,0,k,k*0.85,0,0,7); }
  else if(K==='shell'){ if(q.cap) ctx.arc(0,0,k,Math.PI,0); else ctx.ellipse(0,0,k*0.62,k,0,-Math.PI/2,Math.PI/2); ctx.closePath(); }
  ctx.strokeStyle=ink; ctx.lineWidth=OW*1.2; ctx.stroke(); ctx.fillStyle=K==='shell'&&q.cap?TONES.bark.mid:q.c; ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.35)'; ctx.beginPath(); // a lit spot
  if(K==='goo') ctx.ellipse(-k*0.3,q.stuck?-k*0.55:-k*0.3,k*0.35,k*0.2,0,0,7);
  else if(K==='shell'&&q.cap){ ctx.arc(-k*0.35,-k*0.45,k*0.16,0,7); ctx.arc(k*0.3,-k*0.5,k*0.16,0,7); }
  else ctx.ellipse(-k*0.2,-k*0.12,k*0.4,k*0.1,0,0,7);
  ctx.fill(); ctx.restore();
}
// a hit effect (drawEffects in fx.js): f runs 1 down to 0 over its life
function drawHfx(e,f,glows,ink){
  const u=1-f, T=e.type;
  ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round';
  if(T==='implode'){ // the bubble collapsing on itself, faster and faster
    const r=e.r*Math.sqrt(f); if(r>0.5){ ctx.beginPath(); ctx.arc(e.x,e.y,r,0,7); ctx.fillStyle=BUBBLE_FILL; ctx.fill();
      ctx.lineWidth=1.6+OW; ctx.strokeStyle=ink; ctx.stroke(); ctx.lineWidth=1.6; ctx.strokeStyle='#ffffff'; ctx.stroke(); }
    glows.push({x:e.x,y:e.y,r:e.r*1.4,c:'170,225,255',a:0.5*u}); }
  else if(T==='roots'){ // roots whipping up out of the ground, curling at their tips, then sinking back: tapering, in bark
    const g=u<0.25?u/0.25:u<0.65?1:1-(u-0.65)/0.35, gr=1-(1-g)**2; ctx.globalAlpha=Math.min(1,f*4);
    const paths=[];
    for(const r of e.roots){ const bx=e.x+r.dx, by=surfAt(bx,e.y-30); if(!(by<Infinity)||Math.abs(by-e.y)>40) continue;
      const h=r.h*gr, ex=bx+r.s*r.h*0.35*(0.6+0.4*Math.sin(u*9+r.ph)), ey=by-h, cx=bx-r.s*r.h*0.15, cy=by-h*0.6, P=[];
      for(let i=0;i<=6;i++){ const t=i/6, m=1-t; P.push([m*m*bx+2*m*t*cx+t*t*ex,m*m*by+2*m*t*cy+t*t*ey]); }
      paths.push({P,w:r.w}); }
    for(const pass of [0,1,2]) for(const {P,w} of paths) for(let i=0;i<6;i++){ const lw=w*(1-i/6*0.75);
      if(pass===2&&i<2) continue; // the lit edge only near the tip
      ctx.strokeStyle=pass===0?ink:pass===1?TONES.bark.mid:TONES.bark.hi; ctx.lineWidth=pass===0?lw+OW*2:pass===1?lw:lw*0.35;
      ctx.beginPath(); ctx.moveTo(P[i][0],P[i][1]); ctx.lineTo(P[i+1][0],P[i+1][1]); ctx.stroke(); } }
  else if(T==='flies'){ // a few flies buzzing round a splat
    const tt=e.max-e.life; ctx.globalAlpha=f<0.3?f/0.3:1;
    for(let i=0;i<e.n;i++){ const a=tt*(5+i)*(i%2?1:-1)+i*2.1, fx=e.x+Math.cos(a)*18*(1+0.3*Math.sin(tt*3+i)), fy=e.y+Math.sin(a*1.3)*8;
      const wf=reduceMotion?1:0.4+0.6*Math.abs(Math.sin(tt*70+i));
      ctx.fillStyle='rgba(255,255,255,.8)'; ctx.strokeStyle=ink; ctx.lineWidth=OW*0.6; ctx.beginPath();
      ctx.ellipse(fx-1.8,fy-2.2,2.4,1.6*wf,-0.5,0,7); ctx.moveTo(fx+4.2,fy-2.2); ctx.ellipse(fx+1.8,fy-2.2,2.4,1.6*wf,0.5,0,7); ctx.fill(); ctx.stroke();
      ctx.fillStyle=ink; ctx.beginPath(); ctx.ellipse(fx,fy,2.4,1.8,0,0,7); ctx.fill(); } }
  ctx.restore(); // (a splat is drawn on the ground: drawSplats)
}
// splats on the ground, before the vehicles (render.js): blobs of dung lying along the surface, spreading out at once, fading at the end
function drawSplats(ink){
  let any=false; for(const e of effects) if(e.kind==='hfx'&&e.type==='splat'){ any=true; break; } if(!any) return;
  for(const e of effects){ if(e.kind!=='hfx'||e.type!=='splat') continue;
    const f=clamp(e.life/e.max,0,1), grow=Math.min(1,(e.max-e.life)/0.1), pts=[];
    for(const b of e.blobs){ const px=e.x+b.dx, py=surfAt(px,e.y-20); if(py<Infinity&&Math.abs(py-e.y)<30) pts.push([px,py,b.r*grow]); }
    ctx.globalAlpha=f<0.3?f/0.3:1;
    const tn=e.mud?TONES.mud:TONES.dung; // (the Crocodile's mud splats like dung)
    for(const pass of [0,1,2]){ ctx.fillStyle=pass===0?ink:pass===1?tn.mid:tn.hi; ctx.beginPath();
      for(const [px,py,r] of pts){ if(pass===2){ ctx.moveTo(px-r*0.2+r*0.4,py-r*0.25); ctx.ellipse(px-r*0.2,py-r*0.25,r*0.4,r*0.12,0,0,7); }
        else { const o=pass?0:OW; ctx.moveTo(px+r+o,py-1); ctx.ellipse(px,py-1,r+o,r*0.42+o,0,0,7); } }
      ctx.fill(); }
    ctx.globalAlpha=1; }
}
