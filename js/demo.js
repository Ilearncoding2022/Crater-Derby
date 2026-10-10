// Shot films: tapping a vehicle's card in the menu's gallery opens a panel under its row, a row per weapon: a short stop-motion
// film of the shot beside its name, what it does and the damage it deals. The films are shot on the spot with the game itself:
// a small made-up battlefield (noon, grassland), the vehicle firing at a tank with the aim the computer would solve for, a
// picture every few game frames, played back on a loop at DEMO.FPS. The engine is one shared world, so they're made one at a
// time, a few milliseconds a slice, and only while the menu is up: a match started meanwhile takes the world over, and the film
// it interrupted starts again the next time the menu shows. A vehicle's films are kept once made.
'use strict';

// a picture is W x H px, showing SPAN world units across at zoom 1 (it zooms out as far as ZMIN to keep a high or long shot in);
// FPS pictures a second of game time; HOLD pictures the last one is held before the film loops; WORLD: the battlefield's width, the
// vehicle standing at X0; SOIL: world units of ground under the surface at the foot of the picture; MAX_S: seconds a film may run
const DEMO={W:600,H:270,SPAN:760,ZMIN:0.5,FPS:8,HOLD:10,WORLD:3000,X0:800,SOIL:70,MAX_S:14,SLICE_MS:10,AIM_F:18,MORE:200,FLY_W:12000,DIG_IN:240};
// each weapon's stage: d, how far off the target tank stands (default 620); ground: flat (a gentle roll), ridge (a narrow crest
// between them), hill (a broad one), down (the vehicle up a slope, the target at its foot), up (the other way) or ledge (a drop
// just past the target); wind, blowing toward the target; more: extra tanks further on, DEMO.MORE apart; linger: seconds more it runs once the dust has settled (a stink cloud spreading)
const DEMO_SETUP={
  heavy:{d:640}, sabot:{d:620,ground:'ridge'}, salvo:{d:640},
  splitter:{d:680}, scatter:{d:300}, cluster:{d:720},
  bouncer:{d:560}, roller:{d:520,ground:'down'}, buster:{d:560},
  booster:{d:600}, swarm:{d:560}, airstrike:{d:600},
  chute:{d:640,wind:5}, anchor:{d:460,ground:'ledge'}, storm:{d:540,wind:3},
  carapace:{d:380}, withdraw:{d:560}, rise:{d:420}, triplehop:{d:420}, staff:{d:260},
  flop:{d:500}, tongue:{d:340,ground:'up'}, spawn:{d:520},
  stink:{d:560,wind:3,linger:1}, musk:{d:180}, bigstink:{d:560,wind:2,linger:1.2},
  snap:{d:600}, jets:{d:560,ground:'hill'}, boil:{d:560,ground:'hill'},
  feather:{d:600,wind:6}, ball:{d:600,wind:5}, chain:{d:380,wind:7,more:2},
  volley:{d:400}, burr:{d:560}, qstorm:{d:420},
  dung:{d:540,ground:'down'}, shellroll:{d:260,ground:'up',more:1}, boulder:{d:500},
  wbomb:{d:620}, mud:{d:520}, deathroll:{d:300},
  drill:{d:560,ground:'ridge'}, rivets:{d:520}, cavein:{d:560},
  fireball:{d:560,ground:'down',linger:1.4}, breath:{d:360}, dragonfire:{d:620,linger:1},
  icicle:{d:600}, frostmine:{d:520}, glacier:{d:560,linger:1},
  spit:{d:560,linger:1}, ember:{d:540}, emberrain:{d:600,linger:1},
  ricochet:{d:620}, mg:{d:420}, rack:{d:600},
  kite:{d:520,wind:3}, gustball:{d:520}, twister:{d:420,wind:4},
  rock:{d:600}, berm:{d:540}, dig:{d:200,linger:0.5}
};
const realNow=performance.now.bind(performance); // the wall clock (a slice runs the game on its own clock: demoT)
let demoOn=false, demoT=0; // a slice is running (the minimap and the enemy arrow stay off its pictures); its game clock, in seconds
const demoCache={}; // per vehicle: {cap: each weapon's long-flight bonus at most (0..1), films: each weapon's {pics, hit}}

/* ---------- the battlefield ---------- */
// the game canvas, sized for the films: a picture is cropped from its middle, and it shows VIEW_W units across at zoom 1 like the
// stage does, so it's VIEW_W/SPAN pictures wide (and as many tall). newMatch's resize puts it back
function demoCanvas(){
  const A=DEMO.W/DEMO.SPAN; dpr=1; scale=A;
  const w=Math.round(VIEW_W*A), h=Math.round(w*DEMO.H/DEMO.W); if(canvas.width!==w||canvas.height!==h){ canvas.width=w; canvas.height=h; }
  worldH=viewH=h/A;
}
// the ground's top at each x for a stage: base level gy, the vehicle at x0 and its target at x1
function demoTop(kind,x0,x1,gy,W){
  const top=new Float32Array(W), bump=(x,c,h,w)=>h*Math.exp(-(((x-c)/w)**2)), ease=u=>{ u=clamp(u,0,1); return u*u*(3-2*u); };
  for(let x=0;x<W;x++){
    let y=gy+Math.sin(x/97)*4+Math.sin(x/41+1)*2;
    if(kind==='ridge') y-=bump(x,(x0+x1)/2,95,38);
    else if(kind==='hill') y-=bump(x,(x0+x1)/2,80,70);
    else if(kind==='down') y-=110*(1-ease((x-x0-40)/(x1-x0-140)));
    else if(kind==='up') y-=90*ease((x-x0-140)/(x1-x0-200));
    else if(kind==='ledge'&&x>x1+90) y+=150;
    top[x]=y; }
  return top;
}
// a world of one piece of ground, grounded all the way down, whose top is top[x] (as genTerrain leaves it)
function demoGround(top){
  const W=top.length; WORLD_W=W; MAP_K=Math.ceil(W/TILE_W); buildLattices();
  Object.assign(terra,{float:false,layout:'one',hazard:false,spawnHow:'strict',caves:[]});
  cols=Array.from(top,t=>[t,Infinity,0,t]); diamonds=[];
  ground=new Float32Array(W); pile=new Float32Array(W); for(let x=0;x<W;x++) syncCol(x);
  base0=new Float32Array(W).fill(Infinity); ground0=ground.slice(); craters=[]; gTop=ground.reduce((a,b)=>Math.min(a,b),worldH);
  terra.pieces=[{xa:0,xb:W-1,top:Float32Array.from(top),bot:new Float32Array(W).fill(Infinity),wallL:true,wallR:true}];
  terrainSeed=Math.floor(Math.random()*2e9)+1; markTerrain(); // (a new seed repaints the soil, scorch marks and all)
}
// grassland at noon, whatever the menu's picks
function demoScene(){
  const keep=setup.map.biome; setup.map.biome='grass';
  try{ buildScene('noon'); } finally{ setup.map.biome=keep; }
  matchT=0;
}
function demoVeh(type,team,x,facing){
  const V=VEH[type];
  return {id:0,team,slot:0,type,hp:V.hp,x,y:restY({type},x),facing,angle:startAim(type),moves:V.move,isAI:false,aiShots:0,shots:0,dealt:0,kos:0,wpn:0,turns:1,ults:0,name:teamName(team)};
}
// a clean turn, as newMatch leaves one
function demoReset(){
  projectiles=[]; particles=[]; texts=[]; effects=[]; shake=0; slowT=0; hitStopT=0; killCam=null; cam.bump=0; acc=0; matchT=0; doubleOn=false;
  charging=false; power=0; ai=null; planner=null; resetStorms(); resetStinks(); resetLava(); resetSnow(); resetCrates(); clearHolds(); clearProps(players);
  phase='aim'; endT=0; turnT=TURN_S; cur=0; turnTeam=0;
}

/* ---------- damage ---------- */
// the rows of a vehicle's panel, each [type, weapon]: its three, or for a vehicle with another form (the Turtle) its own two, the
// other form's two, then its ultimate (the switch); and each row's tag
const galleryShots=type=>{ const F=VEH[type].form; return F?[[type,0],[type,1],[F,0],[F,1],[type,2]]:[[type,0],[type,1],[type,2]]; };
const shotTag=(type,k)=>VEH[type].form?['Main shot','Second shot','Warrior: main','Warrior: second','Ultimate'][k]:SHOT_TAGS[k];
// the most a weapon's long-flight bonus can add (0..1): flown at full power at every aim it can take over a wide flat world, with
// impact counting each piece's flight where it does its work (and doing nothing else). A tongue that reaches nothing never does,
// so then the longest any piece flew counts. No yield while impact is swapped out: a match could start in between
function* flightCap(type,i){
  demoCanvas(); demoGround(new Float32Array(DEMO.FLY_W).fill(worldH-150));
  const p=demoVeh(type,0,400,1), [mn,mx]=aimRange(type,ARMS[type][i]), real=impact; let hit=0, air=0;
  players=[p]; demoReset(); p.wpn=i; p.ults=1;
  for(let a=Math.max(mn,-20);a<=mx;a+=5){
    p.angle=a; p.x=400; p.y=restY(p); projectiles=volleyOf(p,100); for(const pr of projectiles) pr.wait=0;
    impact=pr=>{ hit=Math.max(hit,pr.air); };
    try{ for(let n=0;projectiles.length&&n<2400;n++){ stepProjectiles(); for(const pr of projectiles) air=Math.max(air,pr.air); } }
    finally{ impact=real; }
    particles=[]; effects=[]; texts=[];
    yield; }
  projectiles=[];
  return Math.min(1,(hit||air)*AIR_RATE/T_MAX);
}
// a weapon's damage, as the panel words it: "DMG: lo-hi", the range on a direct hit (short to long flight, a snap's start to the end of
// its reach, a ball rolled no way to fully grown), then ", x n" for n shells to a shot. A pellet fades with distance (to 30%) faster
// than its flight bonus builds, so its best is close in, unbonused
function shotDamage(type,i,f){
  const A=ARMS[type][i], V=VEH[type], d=A.mine?MINE_DMG:A.dmg??V.dmg, r=Math.round; // (a Frost Mine: its sting)
  if(A.withdraw) return 'Half damage taken';
  if(A.morph) return 'Switches form';
  if(A.slide) return 'DMG: '+A.bump+' bump + '+r(d)+' blast'; // (the Turtle's: turtle.js)
  if(A.vault) return 'DMG: '+r(d)+' sweep + '+STAFF_END.dmg+' blast';
  if(A.hop3) return 'DMG: '+r(d)+'-'+r(d*1.5)+', x '+A.hop3;
  if(A.pellets||A.mine||A.twister||A.musk||A.lunge) f=0; // (a mine's sting, a twister's throws and a roll don't earn the long-flight bonus)
  let lo=d, hi=d*(1+f);
  if(A.peak) lo=d*SNAP_MIN;
  if(A.breath){ lo=BREATH_FAR; hi=d; } // (hardest up close; no long-flight bonus: dragon.js)
  if(A.musk) lo=d*MUSK_WEAK*MUSK_EDGE; // (at its widest, on the rim: stink.js)
  if(A.pellets) lo=d*0.3;
  if(A.grow) hi*=1+0.75*(GROW_MAX-1);
  const n=A.rivets||A.pellets||A.quills||A.salvo||A.swarm||A.mg||A.rack||A.rain||(A.glacier?1:A.flare)||A.cloud||A.spawn||(A.twin?2:A.split?3**A.split:1);
  return 'DMG: '+(r(lo)===r(hi)?r(lo):r(lo)+'-'+r(hi))+(n>1?', x '+n:'');
}

/* ---------- filming ---------- */
// the shot the computer would take at tgt from p, aimed true: every aim and power it has, coarse then fine, scored like the
// computer scores them, a direct hit best, and among those the aim nearest the middle of its range (simulate's own flight; a Twin Jets'
// arc between its streams). A Drill Charge's film shows it drilling: only a shot that lands on the ground counts, scored by where it
// bursts back up, and it must land at least DEMO.DIG_IN short of the target, so its tunnel runs under whatever stands between. {a, pw, e: how far off}
function* demoAim(p,tgt,A){
  const [mn,mx]=aimRange(p.type,A), S=A.snap, ty=tgt.y-VEH_BOX[tgt.type].cy, a0=Math.max(mn,A.dive?mn:-35), a1=Math.min(mx,80), vs=players.filter(q=>q.hp>0);
  let best={a:startAim(p.type),pw:60,e:Infinity};
  if(A.musk){ const pw=muskFor(p,tgt); return {a:best.a,pw:pw===null?100:Math.min(100,pw+5),e:0}; } // Musk Spray: no aim, only how far (stink.js)
  if(A.morph||A.withdraw) return {a:best.a,pw:20,e:0}; // the Turtle's switch and Withdraw: no shot at all (turtle.js)
  if(A.slide){ const s=slideFor(p,tgt); return {a:best.a,pw:s?Math.min(100,s.pw+8):100,e:s?0:Infinity}; } // a Carapace Run: only how far
  if(A.vault){ const pw=staffFor(p,tgt); return {a:best.a,pw:pw??100,e:pw===null?Infinity:0}; } // a Staff Leap: only how far
  if(A.curl){ const far=players.filter(q=>q.team!==p.team).reduce((m,q)=>Math.abs(q.x-p.x)>Math.abs(m.x-p.x)?q:m,tgt), pw=curlFor(p,far); return {a:best.a,pw:pw===null?100:Math.min(100,pw+4),e:pw===null?Infinity:0}; } // a Shell Roll: through them all, then home (dung.js)
  const take=(a,pw)=>{ const save=p.angle; p.angle=a; const pr=spawn(p,pw,A); p.angle=save; pr.splits=0;
    const l=flySim(p,pr,wind,vs); if(!l) return;
    if(S) pw=clamp(Math.ceil(l.dist/(S*POW_MAX)*100)+2,12,100); // a snap's charge sets its reach: just enough to get there
    let e=(l.hit===tgt?0:Math.hypot(l.x-tgt.x,(l.y-ty)*(S?1:0.4)))+Math.abs(a-(mn+mx)/2)*0.02;
    if(A.dig){ const D=pr.dig; if(!D) return; e+=Math.max(0,DEMO.DIG_IN-Math.abs(D.cx-D.d*D.R*Math.sin(D.th)-tgt.x)); } // (where it landed: startDig in mole.js)
    if(e<best.e) best={a,pw,e}; };
  if(S){ for(let a=a0;a<=a1;a++){ take(a,100); if(a%4===0) yield; } return best; }
  for(let a=a0;a<=a1;a+=3){ for(let w=15;w<=100;w+=5) take(a,w); yield; }
  const b=best; for(let a=Math.max(a0,b.a-3);a<=Math.min(a1,b.a+3);a++){ for(let w=Math.max(12,b.pw-5);w<=Math.min(100,b.pw+5);w++) take(a,w); yield; }
  return best;
}
// the camera: everything in the shot (vehicles, live shells) in the picture, zoomed out as far as ZMIN for it, the foot of the
// picture SOIL under the ground's base (or a vehicle that fell lower); eased between pictures. stage: {gy}
let demoStage=null;
function demoCam(first){
  let a=Infinity, b=-Infinity, top=Infinity, bot=demoStage.gy+DEMO.SOIL;
  for(const q of players){ a=Math.min(a,q.x-80); b=Math.max(b,q.x+80); top=Math.min(top,q.y-VEH_BOX[q.type].top-40); bot=Math.max(bot,q.y+30); }
  for(const pr of projectiles){ if(pr.wait>0) continue; a=Math.min(a,pr.x-60); b=Math.max(b,pr.x+60); top=Math.min(top,pr.y-50); if(pr.x>=0&&pr.x<WORLD_W&&solidAt(pr.x,pr.y)) bot=Math.max(bot,pr.y+40); } // (one going deep through the ground stays in the picture)
  const H0=DEMO.SPAN*DEMO.H/DEMO.W;
  const z=clamp(Math.min(DEMO.SPAN/(b-a),H0/(bot-top)),DEMO.ZMIN,1), k=first?1:0.5;
  cam.z+=(z-cam.z)*k; cam.x+=((a+b)/2-cam.x)*k; cam.y=bot-H0/(2*cam.z);
}
// a picture: the middle of the canvas, as a compressed image (a promise of its blob)
function demoPic(){
  const c=document.createElement('canvas'); c.width=DEMO.W; c.height=DEMO.H;
  c.getContext('2d').drawImage(canvas,(canvas.width-DEMO.W)/2,(canvas.height-DEMO.H)/2,DEMO.W,DEMO.H,0,0,DEMO.W,DEMO.H);
  return new Promise(res=>c.toBlob(res,'image/webp',0.86));
}
// one weapon's film: the stage, the aim, then the turn played out: a moment aiming, the charge (the aim line grows with it), the
// shot, and on until the dust settles. A stage that needs its ground shape (a ridge to punch through, a ledge to drag off) falls back
// to flat ground if no good shot can be found on it. {pics: decoded images, hit: the picture where the first damage shows}
function* filmShot(type,i){
  const A=ARMS[type][i], S=DEMO_SETUP[A.id]||{}, d=S.d||620, x0=DEMO.X0, x1=x0+d;
  let p, T, aim;
  for(const kind of S.ground?[S.ground,'flat']:['flat']){
    demoCanvas(); demoStage={gy:worldH-150};
    demoGround(demoTop(kind,x0,x1,demoStage.gy,DEMO.WORLD)); demoScene(); wind=S.wind||0;
    p=demoVeh(type,0,x0,1); T=[demoVeh('tank',1,x1,-1)]; for(let k=1;k<=(S.more||0);k++) T.push(demoVeh('tank',1,x1+k*DEMO.MORE,-1));
    players=[p,...T]; players.forEach((q,k)=>{ q.id=k; }); demoReset(); p.wpn=i; p.ults=A.ult?1:0;
    aim=yield* demoAim(p,T[0],A); if(aim.e<60) break; }
  p.angle=aim.a; demoT=0; demoCam(true);
  const pics=[], hp0=T.map(q=>q.hp); let f=0, next=0, chargeAt=-1, hit=-1, firedAt=-1;
  for(;;){
    if(phase==='aim'){
      if(chargeAt<0&&f>=DEMO.AIM_F){ charging=true; chargeStart=performance.now(); chargeAt=f; }
      if(firedAt<0&&chargeAt>=0&&(f-chargeAt)/60*1000>=aim.pw/100*CHARGE_MS){ firedAt=f; fire(p,aim.pw); } } // (once: a switch's turn goes on)
    const dt=1/60;
    if(phase==='settle'){ matchT+=dt; stepShoves(dt); stepFalls(dt); endT-=dt; tickEffects(dt); tickStorms(dt); tickStinks(dt); tickLava(dt); tickMines(dt); tickCrates(dt); } // (update's own settle would start the next turn)
    else update(dt);
    cam.bump*=Math.exp(-6*dt); f++; demoT=f/60;
    if(hit<0&&T.some((q,k)=>q.hp<hp0[k])) hit=pics.length;
    if(f>=next){ next+=60/DEMO.FPS; demoCam(false); render(); pics.push(demoPic()); yield; }
    if(phase==='settle'&&endT<=-(S.linger||0)&&!players.some(q=>q.fall||q.shove)&&!debrisAirborne()||f>DEMO.MAX_S*60||phase==='aim'&&firedAt>=0&&f-firedAt>75) break;
  }
  const blobs=(yield Promise.all(pics)).filter(Boolean);
  const imgs=blobs.map(b=>{ const im=new Image(); im.src=URL.createObjectURL(b); return im; });
  yield Promise.all(imgs.map(im=>im.decode().catch(()=>{})));
  return {pics:imgs,hit:hit<0?imgs.length>>1:Math.min(hit,imgs.length-1)};
}
function* filmVehicle(type){
  const C=demoCache[type]||(demoCache[type]={cap:null,films:[]}), R=galleryShots(type);
  if(!C.cap){ const cap=[]; for(let k=0;k<R.length;k++) cap[k]=yield* flightCap(...R[k]); C.cap=cap; shotsText(type); }
  for(let k=0;k<R.length;k++) if(!C.films[k]){ C.films[k]=yield* filmShot(...R[k]); shotsReady(type,k); }
}
// The job in hand: {type, gen, wait: a promise it's waiting on, val: what that gave}. Each slice runs it for SLICE_MS on the game's
// own clock (render and the charge read performance.now) with teams of one (the tags), and puts all that back after
let demoJob=null, demoTimer=0;
const menuUp=()=>!$('#menu').classList.contains('hidden');
function demoKick(){ if(!demoTimer&&demoJob) demoTimer=setTimeout(demoSlice,0); }
function demoSlice(){
  demoTimer=0; const J=demoJob; if(!J||J.wait) return;
  if(!menuUp()){ J.gen=null; J.val=undefined; return; } // a match has the world: start over when the menu's back (showScreen)
  if(!J.gen) J.gen=filmVehicle(J.type);
  const end=realNow()+DEMO.SLICE_MS, was=performance.now, ts=setup.teamSize;
  performance.now=()=>demoT*1000; setup.teamSize=1; demoOn=true;
  try{
    for(;;){ const r=J.gen.next(J.val); J.val=undefined;
      if(r.done){ if(demoJob===J) demoJob=null; return; }
      if(r.value instanceof Promise){ J.wait=r.value; r.value.then(v=>{ J.val=v; J.wait=null; if(demoJob===J) demoKick(); }); return; }
      if(realNow()>=end) break; }
  } catch(e){ console.error(e); if(demoJob===J) demoJob=null; return; }
  finally{ performance.now=was; setup.teamSize=ts; demoOn=false; }
  demoKick();
}

/* ---------- the panel ---------- */
// It spans the gallery's grid under the row of the card it's for, a notch pointing up at that card. The main and second shots sit
// side by side, each its film over its text, the ultimate on its own row under them, its film beside its text. Tapping the card again closes
// it; another card moves it there. Each row shows "Filming" until its film is made, then plays it on a loop (with reduced motion it
// holds on the hit; a tap plays it through once).
const SHOT_TAGS=['Main shot','Second shot','Ultimate'];
const shotsEl=document.createElement('div'); shotsEl.className='shots'; shotsEl.setAttribute('role','region');
let shotsFor=null, shotsCard=null, shotsRows=[], shotsTimer=0;
function toggleShots(card){ if(shotsCard===card) closeShots(); else openShots(card); }
function openShots(card){
  const type=card.dataset.veh; if(!VEH[type]) return;
  const was=shotsCard; shotsCard?.classList.remove('on'); shotsCard?.setAttribute('aria-expanded','false');
  shotsCard=card; shotsFor=type; card.classList.add('on'); card.setAttribute('aria-expanded','true');
  shotsEl.setAttribute('aria-label',VEH[type].name+"'s shots");
  shotsEl.innerHTML='<div class="shotsIn"><div class="shotsBox">'+galleryShots(type).map(([t,i],k)=>{ const A=ARMS[t][i];
    return `<div class="shot${A.ult?'':' half'}"><div class="film"><canvas width="${DEMO.W}" height="${DEMO.H}" role="img" aria-label="${A.name}: ${A.tip}"></canvas><span class="wait">Filming…</span></div>`+
    `<div class="txt"><h4>${A.name}<em class="${A.ult?'ult':''}">${shotTag(type,k)}</em><b class="dmg"></b></h4><p>${A.tip}</p></div></div>`; }).join('')+'</div></div>';
  const sameRow=was&&shotsEl.isConnected&&Math.abs(was.offsetTop-card.offsetTop)<4;
  if(!sameRow) shotsEl.classList.remove('open');
  placeShots();
  shotsRows=Array.from(shotsEl.querySelectorAll('.shot'),(el,i)=>{ const R={el,cv:el.querySelector('canvas'),k:0,hold:0,once:false};
    R.cv.addEventListener('click',()=>{ if(reduceMotion){ R.once=true; R.k=0; } }); return R; });
  shotsText(type); galleryShots(type).forEach((_,k)=>{ if(demoCache[type]?.films[k]) shotsReady(type,k); });
  if(!sameRow) requestAnimationFrame(()=>requestAnimationFrame(()=>{ shotsEl.classList.add('open'); setTimeout(()=>shotsEl.scrollIntoView({block:'nearest',behavior:reduceMotion?'auto':'smooth'}),300); }));
  if(!shotsTimer) shotsTimer=setInterval(playShots,1000/DEMO.FPS);
  if(demoJob?.type!==type){ const C=demoCache[type]; demoJob=C&&C.cap&&C.films.filter(Boolean).length===galleryShots(type).length?null:{type,gen:null}; }
  demoKick();
}
function closeShots(){
  shotsCard?.classList.remove('on'); shotsCard?.setAttribute('aria-expanded','false');
  shotsCard=null; shotsFor=null; shotsRows=[]; demoJob=null; clearInterval(shotsTimer); shotsTimer=0;
  shotsEl.classList.remove('open'); setTimeout(()=>{ if(!shotsCard) shotsEl.remove(); },300);
}
// after the last card in the open card's row, the notch over the card
function placeShots(){
  const card=shotsCard; if(!card) return;
  let last=card; for(const c of $$('.cards .card')) if(Math.abs(c.offsetTop-card.offsetTop)<4) last=c;
  if(last.nextElementSibling!==shotsEl) last.after(shotsEl);
  shotsEl.style.setProperty('--cx',card.offsetLeft+card.offsetWidth/2-shotsEl.offsetLeft+'px');
}
window.addEventListener('resize',placeShots);
// the damage, at the end of each shot's title row, once the long-flight bonus has been measured
function shotsText(type){
  if(shotsFor!==type) return; const C=demoCache[type];
  const G=galleryShots(type); shotsRows.forEach((R,k)=>{ R.el.querySelector('.dmg').textContent=C?.cap?shotDamage(...G[k],C.cap[k]):'DMG: …'; });
}
function shotsReady(type,i){
  if(shotsFor!==type||!shotsRows[i]) return; const R=shotsRows[i], F=demoCache[type].films[i];
  R.film=F; R.k=reduceMotion?F.hit:0; R.hold=0; R.el.querySelector('.wait').remove(); drawShot(R);
}
function drawShot(R){ const im=R.film.pics[R.k]; if(im&&im.complete) R.cv.getContext('2d').drawImage(im,0,0); }
// each film on a loop, the last picture held a while; with reduced motion, still on the hit unless tapped to play once
function playShots(){
  if(!menuUp()) return;
  for(const R of shotsRows){ if(!R.film) continue; const n=R.film.pics.length;
    if(reduceMotion&&!R.once) continue;
    if(R.k<n-1){ R.k++; drawShot(R); continue; }
    if(++R.hold<DEMO.HOLD) continue;
    R.hold=0; if(reduceMotion){ R.once=false; R.k=R.film.hit; } else R.k=0; drawShot(R); }
}
