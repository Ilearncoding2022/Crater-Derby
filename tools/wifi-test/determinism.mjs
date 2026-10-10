// The same linked match in two tabs (no relay): one laptop-shaped at 60 frames a second, one phone-shaped at 144, each with its own
// Math.random, the same shots fired. Every turn change must find the two identical: the map made from the seed at one height, the
// match's own random numbers, its fixed clock (core.js). Five matches cover all twenty vehicles, then three teams on floating tiers
// and King of the Hill. NEG=1 breaks it on purpose in one tab (its gameplay drawing from Math.random), to show the test can fail
import {browser,check,finish,noErrors,fileURL,LAPTOP,PHONE,steppedInit,QUICK} from './harness.mjs';
const TURNS=QUICK?15:40;
const br=await browser();
const A=await br.tab(fileURL,LAPTOP,steppedInit(12345)), B=await br.tab(fileURL,PHONE,steppedInit(987654));
// in the page: a checksum of what makes the match, logged at each turn change; a match played with scripted shots
const harness=`(()=>{
  const r=v=>typeof v==='number'?(Number.isFinite(v)?Math.round(v*1000)/1000:String(v)):v;
  window.__sum=()=>JSON.stringify({p:players.map(q=>[q.x,q.y,q.hp,q.facing,q.dead?1:0,q.sunk?1:0,q.moves,q.ults,q.turns,q.wait||0,q.snared?1:0,q.frozen?1:0,q.mud?1:0,q.boostNext?1:0].map(r)),
    g:colsSum(), w:wind, tt:turnTeam, cur, sd:doubleOn, rs:gState,
    st:storms.filter(c=>!c.dying).map(c=>[c.kind,c.x,c.w,c.left].map(r)),
    cr:crates.filter(c=>!c.gone).map(c=>[c.kind,c.x1,c.land,c.chute?'air':c.y].map(r)), // (one still coming down: how far it's got is the turn change's timing, the host's in a real match)
    sk:stinks.filter(c=>!c.dying).map(c=>[c.x,c.y,c.w,c.left].map(r)), lv:lavas.filter(c=>!c.dying).map(c=>[c.x,c.y,c.w,c.left].map(r)),
    mn:mines.map(m=>[m.x,m.y,m.left].map(r)), iw:iceWalls.length, dm:diamonds.length, kp:koth.pts.slice()});
  window.__log=[];
  const nt=nextTurn; nextTurn=function(){ __log.push(__sum()); return nt.apply(this,arguments); };
  window.__play=(o,dt,turns)=>{
    Object.assign(setup,o.setup); setup.map=Object.assign({},o.setup.map); __log=[];
    newMatch({roster:o.roster, seed:o.seed, viewH:o.viewH, lock:true}); loadJob=null; loadWait=null;
    let shot=-1, n=0;
    for(let i=0;i<4e5;i++){ update(dt);
      if(phase==='aim'&&shot!==__log.length){ shot=__log.length; const p=players[cur], k=__log.length;
        let w=[0,1,2,1,0][k%5]; if(w===2) p.ults=Math.max(p.ults,1); if(!armOK(p,w)) w=0; switchArm(p,w);
        const [mn,mx]=aimRange(p.type,armOf(p)); p.angle=mn+(mx-mn)*((k*0.37)%1); fire(p,25+(k*41)%75); n++; }
      if(phase==='over'||__log.length>turns) break; }
    __log.push(__sum());
    return {shots:n, worldH, viewH, made:terra.H0, W:WORLD_W, scene:SCENE.time.label+' '+SCENE.biome.label};
  };
})(); true`;
await A.ev(harness); await B.ev(harness);
if(process.env.NEG) await B.ev('gRand=Math.random; true');

const V=Object.keys(await A.ev('VEH')), anyMap={biome:'random',hills:'random',size:'random',base:'random',layout:'random'}, games=[];
for(let i=0;i<V.length;i+=4) games.push({setup:{mode:'dm',teams:2,teamSize:2,map:anyMap}, roster:[0,1,2,3].map(j=>({team:j>>1,slot:j&1,type:V[(i+j)%V.length],human:true})), seed:1000+i*7919, viewH:640});
games.push({setup:{mode:'dm',teams:3,teamSize:2,map:{biome:'snow',hills:0,size:'small',base:'float',layout:'tiers'}},
  roster:['dragon','salamander','mole','skunk','croc','snowmobile'].map((type,j)=>({team:j>>1,slot:j&1,type,human:true})), seed:424242, viewH:700});
games.push({setup:{mode:'koth',teams:2,teamSize:2,map:{...anyMap,biome:'desert'}}, roster:['tank','yacht','turtle','beetle'].map((type,j)=>({team:j>>1,slot:j&1,type,human:true})), seed:777, viewH:600});

for(const g of process.env.NEG?games.slice(0,1):QUICK?[games[0],games[5],games[6]]:games){
  const a=JSON.parse(await A.ev(`JSON.stringify(__play(${JSON.stringify(g)},1/60,${TURNS}))`)), b=JSON.parse(await B.ev(`JSON.stringify(__play(${JSON.stringify(g)},1/144,${TURNS}))`));
  const la=await A.ev('__log'), lb=await B.ev('__log');
  let first=-1; for(let i=0;i<Math.min(la.length,lb.length);i++) if(la[i]!==lb[i]){ first=i; break; }
  check(a.viewH!==b.viewH&&a.made===g.viewH&&b.made===g.viewH&&a.worldH===b.worldH,`${g.setup.mode} ${g.roster.map(r=>r.type).join(',')}: made for one height (${g.viewH}), each tab viewing its own (${a.viewH.toFixed(0)}, ${b.viewH.toFixed(0)})`);
  check(a.scene===b.scene&&a.W===b.W,`  the same scene and width: ${a.scene}, ${a.W}`);
  check(first<0&&la.length===lb.length,`  ${la.length} turn changes, ${a.shots} shots, identical`+(first>=0?` -- first difference at ${first}`:'')+(la.length!==lb.length?` -- ${la.length} against ${lb.length}`:''));
  if(first>=0){ const x=JSON.parse(la[first]), y=JSON.parse(lb[first]); for(const k in x) if(JSON.stringify(x[k])!==JSON.stringify(y[k])) console.log('     ',k,JSON.stringify(x[k]).slice(0,300),'\n      vs',JSON.stringify(y[k]).slice(0,300)); }
}
noErrors(br); finish();
