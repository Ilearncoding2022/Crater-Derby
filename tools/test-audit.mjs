// Fixes from the bug audit of 2026-10-09, each set up in a match opened from disk in headless Chrome (the wifi tests' harness):
// the computer's Twister and Flame Breath seeing a teammate in their way, crates and ice walls moving with the ground on a resize,
// what a shell throws out starting in the cave when it goes off on the cave's roof, a knock into the hazard counting as a KO, and a
// one-on-one King of the Hill draw's title; and the Stink Bomb's cloud (in the cave under a roof it burst on, stopping at a wall, fading
// over the hazard, its sting no knock for a KO). Run: node tools/test-audit.mjs   (about 20 s)
import {browser,check,finish,noErrors,fileURL,LAPTOP,steppedInit,DRIVER} from './wifi-test/harness.mjs';
const br=await browser();
const T=await br.tab(fileURL,LAPTOP,steppedInit(7));
await T.ev(DRIVER);
// a match with the given teams' vehicles, loaded and at its first turn
async function match(mode,teams,size,slots){
  await T.ev(`unpause(); showScreen('menu'); setup.mode='${mode}'; setup.teams=${teams}; setup.teamSize=${size}; setup.cpu=setup.cpu.map(()=>false);
    ${JSON.stringify(slots)}.forEach((ts,t)=>ts.forEach((v,s)=>{ setup.slots[t][s].veh=v; setup.slots[t][s].cpu=true; })); newMatch(); true`);
  for(let i=0;i<200;i++){ const ph=await T.ev("phase==='loading'?(loadJob=null,loadWait=null,update(1/60),phase):phase"); if(ph!=='loading') break; }
  return T.ev("phase");
}

// a flat stretch L wide from where the first vehicle started: that column's ground copied across it
await T.ev(`window.flat=L=>{ const x0=Math.round(clamp(players[0].x,60,WORLD_W-L-60)); for(let x=x0-40;x<=x0+L+40;x++){ cols[x]=cols[x0].slice(); syncCol(x); } gTop=ground.reduce((m,v)=>Math.min(m,v),worldH); return x0; }; true`);
/* 1. the computer's Twister and Flame Breath see a teammate in their way */
await match('dm',2,2,[['dragon','tank'],['tank','tank']]);
const breath=await T.ev(`(()=>{
  // a flat stretch 420 wide
  const x0=flat(420);
  const [p,mate,foe,foe2]=players, put=(q,x)=>{ q.x=x; q.y=restY(q,x); q.fall=null; q.shove=null; q.air=false; };
  put(p,x0); put(foe,x0+160); put(mate,x0+300); put(foe2,x0+900); p.facing=1; p.wpn=1; cur=p.id;
  const a=4, l=simulate(p,a,100,0), lAll=simulateAll(p,a,100,0);
  const names=l&&l.caught?l.caught.map(q=>q===mate?'mate':q===foe?'foe':'other'):[];
  return JSON.stringify({caught:names, hurts:!!l&&hurtsTeam(p,l), hurtsAll:lAll.some(x=>hurtsTeam(p,x))});
})()`);
console.log('      breath:',breath);
const B=JSON.parse(breath);
check(B.caught.includes('foe')&&B.caught.includes('mate'),'1: the computer\'s Flame Breath sees both the enemy and the teammate behind it in its cone');
check(B.hurts&&B.hurtsAll,'1: and so won\'t breathe it');

await match('dm',2,2,[['yacht','tank'],['tank','tank']]);
const tw=await T.ev(`(()=>{
  const x0=flat(1500);
  const [p,mate,foe,foe2]=players, put=(q,x)=>{ q.x=x; q.y=restY(q,x); q.fall=null; q.shove=null; q.air=false; };
  put(p,x0); put(foe,x0+250); put(mate,x0+420); put(foe2,x0+1400); p.facing=1; p.wpn=2; p.ults=1; cur=p.id; wind=6;
  // a Twister landing just short of the enemy, running on downwind past it into the teammate
  let best=null; for(let a=10;a<=80&&!best;a+=2) for(let w=10;w<=100;w+=2){ const l=simulate(p,a,w,6); if(l&&l.hit===foe){ best={a,w,l}; break; } }
  if(!best) return 'no twister reaches the enemy';
  const names=best.l.caught.map(q=>q===mate?'mate':q===foe?'foe':'other');
  return JSON.stringify({caught:names, hurts:hurtsTeam(p,best.l)});
})()`);
console.log('      twister:',tw);
const W=JSON.parse(tw);
check(W.caught.includes('foe')&&W.caught.includes('mate'),'1: the computer\'s Twister sees the teammate further along its run');
check(W.hurts,'1: and so won\'t send it that way');

/* 2. a resize mid-match takes crates and ice walls with the ground */
await match('dm',2,1,[['snowmobile'],['tank']]);
const rs=await T.ev(`(()=>{
  const c=dropCrate('repair'); if(!c) return 'no crate';
  for(let i=0;i<600&&c.chute;i++) tickCrates(1/60);
  const x=players[1].x+300; iceWall(x,gAt(x)); const W=iceWalls[0]; if(!W) return 'no wall';
  const i=W.base.findIndex(b=>b===b), wx=W.x0+i, off0=W.base[i]-surfAt(wx,W.base[i]+1e-3), cap0=W.cap;
  remapHeight(worldH*1.35);
  return JSON.stringify({crate:Math.abs(c.y-crateFloor(c)), wallBase:Math.abs(W.base[i]-ground0[wx]), wall:W.base[i], g0:ground0[wx], cap:W.cap, cap0, k:1.35});
})()`);
console.log('      resize:',rs);
const R=JSON.parse(rs);
check(R.crate<1,'2: a landed crate still sits on the ground after the world is resized ('+R.crate.toFixed(2)+' off)');
check(Math.abs(R.cap-R.cap0*1.35)<0.01&&R.wallBase<2,'2: an ice wall moves with the ground it was heaped on');

/* 3. pieces thrown out of a shell that goes off on a cave's roof start in the cave */
const caveOut=await T.ev(`(()=>{
  const out={};
  for(const [type,wpn] of [['mortar',0],['frog',2],['porcupine',1],['snowmobile',0]]){
    // a cave column: air with rock over it that has ground on top, far above
    let spot=null; for(let x=100;x<WORLD_W-100&&!spot;x+=3){ const c=cols[x]; for(let k=0;k+RS<c.length;k+=RS){ const bot=c[k+1], nextTop=c[k+RS]; if(nextTop-bot>40&&bot-c[k]>30){ spot={x,roofBot:bot,top:c[k],floor:nextTop}; break; } } }
    if(!spot) return 'no cave';
    const p=players[0]; p.type=type; p.wpn=wpn; p.ults=1;
    const pr=spawn(p,50); pr.x=pr.px=spot.x; pr.y=pr.py=spot.roofBot+15; pr.vx=0; pr.vy=-6; pr.age=99; pr.burn=0; pr.chute=false;
    let r='fly'; for(let i=0;i<200&&r==='fly';i++) r=advance(pr,0);
    const kids=pr.arm.burst?burstOf(pr):pr.arm.burr?burrOf(pr):pr.arm.shards?shardsOf(pr):pr.arm.spawn?hatch(pr):[];
    out[type]={r, n:kids.length, ys:kids.map(q=>Math.round(q.y)), roofBot:Math.round(spot.roofBot), top:Math.round(spot.top), floor:Math.round(spot.floor)};
  }
  return JSON.stringify(out);
})()`);
console.log('      cave roof:',caveOut);
const C=JSON.parse(caveOut);
for(const [k,v] of Object.entries(C)) check(v.r==='hit'&&v.n>0&&v.ys.every(y=>y>v.roofBot-6&&y<=v.floor+1),`3: ${k}: what it throws out starts in the cave (y ${v.ys.join(',')}; roof ${v.roofBot}, floor ${v.floor}, hill top ${v.top})`);

/* 4. a vehicle knocked into the hazard is its knocker's KO, the turn it happened */
const ko=await T.ev(`(()=>{
  const [a,b]=players; a.kos=0; b.hp=50; b.dead=false; b.sunk=false; b.knockBy=null;
  const pr=spawn(a,50); pr.x=b.x+10; pr.y=b.y-10; pr.direct=null; impact(pr); // a blast beside it: knocked, not finished
  const knocked=b.knockBy===a, hpLeft=b.hp>0;
  sinkVehicle(b);
  const first=a.kos;
  // the next turn it was knocked nothing: drowning on its own is nobody's KO
  const c=players[1]; c.sunk=false; c.dead=false; c.hp=40; c.knockBy=null; sinkVehicle(c);
  return JSON.stringify({knocked,hpLeft,first,after:a.kos});
})()`);
console.log('      ko:',ko);
const K=JSON.parse(ko);
check(K.knocked&&K.hpLeft&&K.first===1,'4: knocked by an enemy\'s blast, then lost to the hazard: the enemy\'s KO');
check(K.after===1,'4: lost to the hazard with nobody knocking it: no KO');

/* 5. a one-on-one King of the Hill draw */
await match('koth',2,1,[['tank'],['tank']]);
const title=await T.ev("koth.pts[0]=koth.pts[1]=3; players.forEach(q=>q.hp=VEH[q.type].hp); gameOver(); $('#winner').textContent");
check(title==='Draw','5: a one-on-one King of the Hill level on points is titled "'+title+'"');
const dm=await match('dm',2,1,[['tank'],['tank']]).then(()=>T.ev("players.forEach(q=>{ q.hp=0; q.dead=true; }); gameOver(); $('#winner').textContent"));
check(dm==='Both destroyed','5: a one-on-one deathmatch with both gone is still "'+dm+'"');
/* 6. the Stink Bomb's cloud: settles in the cave under a roof it burst on, stops against a wall, fades over the hazard, and its
   turn-start sting is no knock (a vehicle that then drives into the hazard is nobody's KO) */
await T.ev("setup.map.base='float'; true"); // (floating ground: the hazard under it)
await match('dm',2,1,[['skunk'],['drifter']]);
const sk=JSON.parse(await T.ev(`(()=>{
  const out={}, s=players[0], q=players[1]; s.wpn=0;
  // a Stink Bomb rising into a cave's roof
  let spot=null; for(let x=100;x<WORLD_W-100&&!spot;x+=3){ const c=cols[x]; for(let k=0;k+RS<c.length;k+=RS){ const bot=c[k+1], nextTop=c[k+RS]; if(nextTop-bot>40&&bot-c[k]>30){ spot={x,roofBot:bot,floor:nextTop,top:c[k]}; break; } } }
  if(spot){ resetStinks(); const pr=spawn(s,50); pr.x=pr.px=spot.x; pr.y=pr.py=spot.roofBot+15; pr.vx=0; pr.vy=-6; pr.age=99;
    let r='fly'; for(let i=0;i<200&&r==='fly';i++) r=advance(pr,0); impact(pr); const c=stinks[0];
    out.cave={r, y:c&&Math.round(c.y), roof:Math.round(spot.roofBot), floor:Math.round(spot.floor), top:Math.round(spot.top)}; }
  // a cliff taller than the cloud, 40 downwind of it
  resetStinks(); const x0=flat(240); for(let x=x0+40;x<=x0+240;x++){ cols[x][0]-=150; syncCol(x); }
  const h=stinkH(130), c={id:++stinkN,x:x0,y:gAt(x0),w:130,h,left:6,age:0,dmg:10,grow:0,owner:s,dx:x0,dy:gAt(x0),a:1,dying:false}; stinks.push(c);
  stinkDrift(c,10*STINK_DRIFT); out.wall={x0, wallAt:x0+40, x:Math.round(c.x), floor:Math.round(gAt(x0)), y:Math.round(c.y)};
  // bursting on the Drifter hovering over open water
  if(hazardOn()){ let wx=-1; for(let x=200;x<WORLD_W-200;x+=5) if(!(gAt(x)<hazardY())){ wx=x; break; }
    if(wx>=0){ resetStinks(); q.x=wx; q.y=hazardY()-60; const pr=spawn(s,50); pr.x=q.x; pr.y=q.y-VEH_BOX[q.type].cy; pr.direct=q; impact(pr); out.wet={made:stinks.length, dying:!!stinks[0]&&stinks[0].dying}; } }
  // a cloud's sting at the start of the Drifter's turn, then the Drifter lost to the hazard on its own
  resetStinks(); q.x=x0+100; q.y=gAt(q.x)-80; q.y=restY(q,q.x); q.hp=VEH[q.type].hp; q.sunk=false; q.dead=false; s.kos=0; s.hp=VEH[s.type].hp;
  stinks.push({id:++stinkN,x:q.x,y:q.y,w:600,h:stinkH(600),left:6,age:0,dmg:10,grow:0,owner:s,dx:q.x,dy:q.y,a:1,dying:false});
  turnTeam=0; nextTurn(); out.sting={turn:cur===q.id, hurt:q.hp<VEH[q.type].hp}; sinkVehicle(q); out.sting.kos=s.kos;
  return JSON.stringify(out);
})()`));
console.log('      stink:',JSON.stringify(sk));
check(sk.cave&&sk.cave.r==='hit'&&sk.cave.y>sk.cave.roof&&sk.cave.y<=sk.cave.floor+1,'6: a Stink Bomb bursting on a cave\'s roof leaves its cloud in the cave');
check(sk.wall.x<=sk.wall.wallAt&&sk.wall.y===sk.wall.floor,'6: a drifting cloud stops against a wall taller than itself');
check(sk.wet&&sk.wet.dying,'6: a cloud made over open water fades');
check(sk.sting.turn&&sk.sting.hurt&&sk.sting.kos===0,'6: a cloud\'s sting, then drowning on its own: nobody\'s KO');
/* 7. two clouds over one vehicle: the worse one stings. The computer's Skunk bombs an enemy close by (its own cloud can't hurt it),
   but not one standing by its teammate */
await T.ev("setup.map.base='ground'; true");
await match('dm',2,2,[['skunk','tank'],['tank','tank']]);
const s7=JSON.parse(await T.ev(`(()=>{
  const out={}, [s,mate,foe,foe2]=players, x0=flat(700), put=(q,x)=>{ q.x=x; q.y=gAt(x)-80; q.y=restY(q,x); q.fall=null; q.shove=null; q.air=false; };
  put(s,x0); put(mate,x0+600); put(foe,x0+200); put(foe2,x0+690);
  // a weak cloud first in the list, a stronger one second, both over foe
  resetStinks(); const cloud=(dmg)=>({id:++stinkN,x:foe.x,y:foe.y,w:600,h:stinkH(600),left:6,age:0,dmg,grow:0,owner:s,dx:foe.x,dy:foe.y,a:1,dying:false});
  stinks.push(cloud(3),cloud(14)); const want=stinkDmg(stinks[1],foe), hp0=foe.hp;
  turnTeam=0; nextTurn(); out.overlap={turn:cur===foe.id, lost:hp0-foe.hp, want};
  resetStinks(); cur=s.id; s.wpn=0; s.facing=1;
  const shot=()=>{ for(let a=20;a<=80;a+=2) for(let w=10;w<=100;w+=2){ const l=simulate(s,a,w,0); if(l&&l.hit===foe) return l; } return null; };
  let l=shot(); out.near={found:!!l, hurts:l?hurtsTeam(s,l):null};
  put(mate,x0+230); l=shot(); out.mate={found:!!l, hurts:l?hurtsTeam(s,l):null};
  return JSON.stringify(out);
})()`));
console.log('      clouds and caution:',JSON.stringify(s7));
check(s7.overlap.turn&&s7.overlap.lost===s7.overlap.want,'7: in two clouds at once, the worse one stings ('+s7.overlap.lost+')');
check(s7.near.found&&s7.near.hurts===false,'7: the computer\'s Skunk will stink-bomb an enemy 200 away (its own cloud never hurts it)');
check(s7.mate.found&&s7.mate.hurts===true,'7: but not one standing beside its teammate');
check(await T.ev("ARMS.skunk[0].tip.startsWith('A small burst')"),'7: the Stink Bomb\'s tip mentions its burst');
noErrors(br); finish();
