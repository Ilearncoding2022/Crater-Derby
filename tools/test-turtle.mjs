// The Turtle, set up in matches opened from disk in headless Chrome (the wifi tests' harness): its switch to the Turtle Warrior and back
// (no charge, the turn going on, then no switching for two of its turns), Withdraw halving what it takes, a Carapace Run bumping the
// first vehicle it meets and blowing up 100 back, a Staff Leap's sweep and its far-end blast, a Triple Hop's three landings and their
// shafts, and whole matches of it, every vehicle the computer's, with no errors. Run: node tools/test-turtle.mjs   (about 40 s)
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
check(cr.tank>=14,'3: the Carapace Run bumps the tank it runs into');
check(cr.bx!==null&&cr.tx-cr.bx>90&&cr.tx-cr.bx<200,'3: then slides back and blows up about 100 short of it');
check(cr.turtle===0,'3: its own shell never hurts the Turtle');
const cr2=JSON.parse(await T.ev(`(()=>{
  const x0=flat(900), [p,t]=players; put(p,x0+100); put(t,x0+850); p.facing=1; t.hp=240; aimAt(p); booms=[];
  switchArm(p,0); fire(p,0); fly();
  const shell=booms.find(b=>b.id==='carapace');
  return JSON.stringify({tank:240-t.hp, run:shell?Math.round(shell.x-p.x):null});
})()`));
console.log('      carapace, short:',JSON.stringify(cr2));
check(cr2.tank===0&&cr2.run>40&&cr2.run<130,'3: a light charge runs its shortest (150), then comes back 100 before it blows');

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

/* 6. whole matches, the computer driving every vehicle */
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
check(forms>0,'6: the computer switches the Turtle to the Warrior');
check([...kinds].some(k=>k.startsWith('turtle:carapace'))&&[...kinds].some(k=>k.startsWith('ninja:')),'6: and uses the shots of both forms');
noErrors(br);
finish();
