// The Turtle, set up in matches opened from disk in headless Chrome (the wifi tests' harness): its switch to the Turtle Warrior and back
// (no charge, the turn going on, then no switching for two of its turns), Withdraw halving what it takes, a Carapace Run blowing up
// against the first vehicle it meets (or 100 back from where it stops) and turning back at walls, never up over them, a Staff Leap's
// sweep (never through ground) and its far-end blast (none off the world), a Triple Hop's three landings and their shafts, King of the
// Hill bringing a Warrior back as the Turtle, the computer's Turtle withdrawing when its run can't reach, and whole matches of it,
// every vehicle the computer's, with no errors. Run: node tools/test-turtle.mjs   (about 40 s)
import {browser,check,finish,noErrors,fileURL,LAPTOP,steppedInit,DRIVER} from './wifi-test/harness.mjs';
const br=await browser();
const T=await br.tab(fileURL,LAPTOP,steppedInit(11));
await T.ev(DRIVER);
async function match(teams,size,slots,cpu=false){
  await T.ev(`unpause(); showScreen('menu'); setup.mode='dm'; setup.teams=${teams}; setup.teamSize=${size}; setup.cpu=setup.cpu.map(()=>${cpu});
    ${JSON.stringify(slots)}.forEach((ts,t)=>ts.forEach((v,s)=>{ setup.slots[t][s].veh=v; setup.slots[t][s].cpu=${cpu}; })); newMatch(); true`);
  for(let i=0;i<200;i++){ const ph=await T.ev("phase==='loading'?(loadJob=null,loadWait=null,update(1/60),phase):phase"); if(ph!=='loading') break; }
}
// a flat stretch L wide, the vehicles put on it, everything still, it p's turn to aim; fly(): steps the shot out
await T.ev(`window.flat=L=>{ const x0=Math.round(clamp(players[0].x,60,WORLD_W-L-60)); for(let x=x0-40;x<=x0+L+40;x++){ cols[x]=cols[x0].slice(); syncCol(x); } gTop=ground.reduce((m,v)=>Math.min(m,v),worldH); return x0; };
  window.raise=(a,b,dy)=>{ for(let x=a;x<=b;x++){ cols[x][0]-=dy; syncCol(x); } gTop=ground.reduce((m,v)=>Math.min(m,v),worldH); };
  window.slideYs=()=>{ const ys=[]; for(let i=0;i<1500&&(projectiles.length||players.some(q=>q.shove||q.fall));i++){ const s=projectiles.find(pr=>pr.slide); if(s) ys.push(s.y); stepProjectiles(); stepShoves(1/60); stepFalls(1/60); } return ys; };
  window.put=(q,x)=>{ q.x=x; q.y=restY(q,x); q.fall=null; q.shove=null; q.air=false; };
  window.aimAt=p=>{ cur=p.id; phase='aim'; projectiles=[]; charging=false; for(const q of players) q.isAI=false; };
  window.fly=()=>{ for(let i=0;i<1500&&(projectiles.length||players.some(q=>q.shove||q.fall));i++){ stepProjectiles(); stepShoves(1/60); stepFalls(1/60); } };
  window.booms=[]; const imp=impact; impact=pr=>{ booms.push({x:pr.x,id:pr.arm.id}); return imp(pr); }; true`);

/* 1. the switch */
await match(2,1,[['turtle'],['tank']]);
const sw=JSON.parse(await T.ev(`(()=>{
  const [p]=players; aimAt(p); p.turns=4; const shots=p.shots;
  switchArm(p,2); fire(p,30);
  const after={type:p.type, phase, wpn:p.wpn, shots:p.shots-shots, lock:armOK(p,2), names:ARMS[p.type].map(A=>A.name)};
  const locks=[5,6,7].map(n=>{ p.turns=n; return armOK(p,2); });
  p.turns=7; switchArm(p,2); fire(p,30);
  return JSON.stringify({after, locks, back:p.type, hp:p.hp});
})()`));
console.log('      switch:',JSON.stringify(sw));
check(sw.after.type==='ninja'&&sw.after.phase==='aim'&&sw.after.wpn===0,'1: Warrior Stance stands it up as the Turtle Warrior, its turn going on with its first shot picked');
check(sw.after.shots===0&&!sw.after.lock,'1: it fires nothing, and the switch is locked straight after');
check(sw.locks[0]===false&&sw.locks[1]===false&&sw.locks[2]===true,'1: locked for its next two turns, ready on the third');
check(sw.back==='turtle'&&sw.hp===230,'1: Shell Stance takes it back down, its health carried over');

/* 2. Withdraw */
const wd=JSON.parse(await T.ev(`(()=>{
  const [p]=players; aimAt(p); p.type='turtle'; switchArm(p,1); fire(p,40); fly(); const hp0=p.hp;
  damage(p,20,'#fff'); const tucked=hp0-p.hp; p.tucked=false; damage(p,20,'#fff'); const open=hp0-tucked-p.hp;
  return JSON.stringify({tucked,open,shots:projectiles.length});
})()`));
console.log('      withdraw:',JSON.stringify(wd));
check(wd.tucked===10&&wd.open===20,'2: withdrawn, it takes half damage; out of its shell, all of it');

/* 3. Carapace Run */
const cr=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; put(p,x0+100); put(t,x0+500); p.facing=1; p.type='turtle'; p.hp=230; t.hp=240; aimAt(p); booms=[];
  switchArm(p,0); fire(p,100); fly();
  const shell=booms.find(b=>b.id==='carapace');
  return JSON.stringify({tank:240-t.hp, bx:shell?Math.round(shell.x):null, tx:Math.round(t.x), turtle:230-p.hp});
})()`));
console.log('      carapace:',JSON.stringify(cr));
check(cr.tank>=14+28,'3: the Carapace Run bumps the tank it runs into, and its blast hits it too');
check(cr.bx!==null&&Math.abs(cr.tx-cr.bx)<60,'3: it blows up against the tank, not 100 back');
check(cr.turtle===0,'3: its own shell never hurts the Turtle');
const cr2=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; put(p,x0+100); put(t,x0+850); p.facing=1; t.hp=240; aimAt(p); booms=[];
  switchArm(p,0); fire(p,0); fly();
  const shell=booms.find(b=>b.id==='carapace');
  return JSON.stringify({tank:240-t.hp, run:shell?Math.round(shell.x-p.x):null});
})()`));
console.log('      carapace, short:',JSON.stringify(cr2));
check(cr2.tank===0&&cr2.run>40&&cr2.run<130,'3: a light charge runs its shortest (150), then comes back 100 before it blows');
const cw=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; put(p,x0+100); put(t,x0+800); p.facing=1; p.type='turtle'; p.hp=230; aimAt(p);
  const g=p.y+8; raise(x0+128,x0+600,200); booms=[]; switchArm(p,0); fire(p,50); const ys=slideYs();
  const shell=booms.find(b=>b.id==='carapace');
  const front={top:Math.round(Math.min(...ys)), ground:Math.round(g), bx:shell?Math.round(shell.x-p.x):null};
  const x1=flat(900); put(p,x1+100); put(t,x1+850); p.hp=230; aimAt(p);
  const g1=p.y+8; raise(x1+200,x1+260,-150); raise(x1+261,x1+700,150); booms=[]; switchArm(p,0); fire(p,100); const ys1=slideYs();
  let rise=0; for(let i=1;i<ys1.length;i++) rise=Math.max(rise,ys1[i-1]-ys1[i]);
  return JSON.stringify({front, pit:{top:Math.round(Math.min(...ys1)), ground:Math.round(g1), rise:Math.round(rise)}});
})()`));
console.log('      carapace, walls:',JSON.stringify(cw));
check(cw.front.top>cw.front.ground-30&&cw.front.bx!==null&&cw.front.bx<0,'3: a wall in front of the Turtle turns its shell straight back (never up on top of it)');
check(cw.pit.top>cw.pit.ground-30&&cw.pit.rise<20,'3: a cliff met mid-fall turns it back too, never up over it');

/* 4. Staff Leap */
const st=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; p.type='ninja'; put(p,x0+100); put(t,x0+330); p.facing=1; p.hp=230; t.hp=240; aimAt(p); booms=[];
  switchArm(p,1); fire(p,30); fly();
  const end=booms.find(b=>b.id==='staffend');
  return JSON.stringify({moved:Math.round(p.x-x0-100), tank:240-t.hp, end:end?Math.round(end.x-p.x):null, warrior:230-p.hp});
})()`));
console.log('      staff:',JSON.stringify(st));
check(st.moved>60&&st.moved<160,'4: a Staff Leap jumps the Warrior ahead as far as its charge sets');
check(st.tank>=20,'4: its sweep hits the tank in front');
check(st.end!==null&&Math.abs(st.end-150)<6&&st.warrior===0,'4: and the staff\\\'s far end blows up 150 ahead, clear of the Warrior');
const sb=JSON.parse(await T.ev(`(()=>{
  const sweeps=q=>{ let n=0; const ti=turtleImpact; turtleImpact=pr=>{ const dm=damage, ip=impact; let depth=0;
    damage=(v,...a)=>{ if(v===q&&!depth) n++; return dm(v,...a); }; impact=pr2=>{ depth++; try{ return ip(pr2); } finally{ depth--; } };
    try{ ti(pr); } finally{ damage=dm; impact=ip; } }; return ()=>{ turtleImpact=ti; return n; }; }; // (the sweep's hits on q, not the far end's)
  const x0=flat(900), [p,t]=players; p.type='ninja'; put(p,x0+100); p.facing=1; p.hp=230; t.hp=240; aimAt(p);
  raise(x0+262,x0+292,90); put(t,x0+330); let done=sweeps(t); switchArm(p,1); fire(p,30); fly(); const behind=done();
  const x1=flat(900); put(p,x1+100); put(t,x1+330); p.hp=230; aimAt(p); done=sweeps(t); switchArm(p,1); fire(p,30); fly(); const open=done();
  p.hp=230; put(p,WORLD_W-70); put(t,200); p.facing=1; aimAt(p); booms=[]; switchArm(p,1); fire(p,0); fly();
  return JSON.stringify({behind, open, edge:{hurt:230-p.hp, ends:booms.filter(b=>b.id==='staffend').length}});
})()`));
console.log('      staff, ground and edge:',JSON.stringify(sb));
check(sb.open===1&&sb.behind===0,'4: the sweep hits a tank in the open, never one behind a hill');
check(sb.edge.ends===0&&sb.edge.hurt===0,'4: at the edge of the world there is no far-end blast, and the Warrior is unhurt');

/* 5. Triple Hop */
const th=JSON.parse(await T.ev(`(()=>{
  const x0=flat(1400), [p,t]=players; p.type='ninja'; put(p,x0+60); put(t,x0+1390); p.facing=1; aimAt(p);
  const lands=[]; const hl=hopLand; hopLand=(pr,d,last)=>{ const g=surfAt(pr.x,pr.y-6); hl(pr,d,last); lands.push({x:Math.round(pr.x),last,deep:Math.round(surfAt(pr.x,g-5)-g)}); };
  switchArm(p,0); p.angle=45; fire(p,12); fly(); hopLand=hl;
  const gaps=lands.slice(1).map((l,i)=>l.x-lands[i].x);
  return JSON.stringify({start:x0+60, lands, gaps, stand:Math.round(restY(p)-p.y), air:p.air});
})()`));
console.log('      hop:',JSON.stringify(th));
check(th.lands.length===3&&th.lands[2].last,'5: a Triple Hop lands three times');
check(th.gaps.length===2&&th.gaps[0]>th.gaps[1]&&th.gaps[1]>0,'5: each hop after the leap is shorter, on the same way');
check(th.lands.every(l=>l.deep>40),'5: every landing bores a deep shaft');
check(th.stand===0&&!th.air,'5: the Warrior ends up standing on ground, not down its own shaft');
const up=JSON.parse(await T.ev(`(()=>{
  const x0=flat(400), [p]=players; for(let x=x0;x<=x0+300;x++){ cols[x][0]-=(x-x0)*0.5; syncCol(x); } gTop=ground.reduce((m,v)=>Math.min(m,v),worldH);
  p.type='ninja'; put(p,x0+150); const w=hullSlope(p), g=groundSlope(p); p.type='turtle'; const t=hullSlope(p);
  return JSON.stringify({warrior:w, ground:+g.toFixed(2), turtle:+t.toFixed(2)});
})()`));
console.log('      on a slope:',JSON.stringify(up));
check(up.warrior===0&&Math.abs(up.ground)>0.3&&Math.abs(up.turtle)>0.3,'5: on a slope the Warrior stands up straight (its feet on the slope), the Turtle tilts with it');

/* 6. King of the Hill brings a Warrior back as the Turtle, its switch ready */
const kr=JSON.parse(await T.ev(`(()=>{
  const [p]=players; p.type='ninja'; p.wpn=1; p.formAt=p.turns; p.hp=0; p.dead=true; p.home=p.x; kothRespawn(p);
  return JSON.stringify({type:p.type, wpn:p.wpn, ready:formReady(p), hp:p.hp});
})()`));
console.log('      koth respawn:',JSON.stringify(kr));
check(kr.type==='turtle'&&kr.wpn===0&&kr.ready&&kr.hp===230,'6: a destroyed Warrior comes back as the Turtle, whole, its switch ready');

/* 7. the computer's Turtle, its Carapace Run blocked and its switch locked, withdraws */
const aw=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; p.type='turtle'; p.wpn=0; put(p,x0+100); put(t,x0+700); p.facing=1; p.hp=230; t.hp=240; aimAt(p);
  raise(x0+400,x0+430,200); p.formAt=p.turns; p.drove=true; p.isAI=true; p.lastShot=null; p.lastLand=null;
  const g=planAI(p); let r=null; for(let i=0;i<1e6;i++){ const s=g.next(); if(s.done){ r=s.value; break; } }
  p.isAI=false; return JSON.stringify({arm:armOf(p).id, drive:!!(r&&r.drive)});
})()`));
console.log('      computer, blocked:',JSON.stringify(aw));
check(aw.arm==='withdraw'&&!aw.drive,'7: with no run to its target, its switch locked and its drive spent, the computer withdraws');

/* 8. whole matches, the computer driving every vehicle */
const rosters=[[['turtle'],['tank']],[['turtle'],['frog']],[['turtle','turtle'],['dozer','croc']],[['turtle'],['thunderbird']]];
let forms=0, kinds=new Set();
for(const R of rosters){
  await match(R.length,R[0].length,R,true);
  await T.ev(`window.__seen={forms:0,arms:new Set()}; window.__beforeStep=()=>{ const p=players[cur]; if(VEH[p.type].form&&phase==='aim') __seen.arms.add(p.type+':'+armOf(p).id); }; true`);
  let ph='';
  for(let i=0;i<120&&ph!=='over';i++) ph=await T.ev('__drive(1/30,240)');
  const s=JSON.parse(await T.ev(`JSON.stringify({arms:[...__seen.arms], over:phase==='over', turns:turnNo, switched:players.filter(q=>q.formAt!==undefined).length})`));
  console.log('      match',R.flat().join(' v '),JSON.stringify(s));
  forms+=s.switched; s.arms.forEach(a=>kinds.add(a));
}
check(forms>0,'8: the computer switches the Turtle to the Warrior');
check([...kinds].some(k=>k.startsWith('turtle:carapace'))&&[...kinds].some(k=>k.startsWith('ninja:')),'8: and uses the shots of both forms');
noErrors(br);
finish();
