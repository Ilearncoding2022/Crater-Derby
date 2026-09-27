// Random time-of-day and biome looks, plus the backdrop they generate (hills, clouds, stars, tufts, motes, sun)
'use strict';

let hills=[], clouds=[];
const SUN={x:600,y:180};
const TIMES={
  dawn:{label:'Dawn', sky:['#2b2f5e','#6e5a8c','#d98f8e','#f4bb85','#fbe4b4'], sun:'#fff3d6', sunGlow:'255,210,170', moon:false,
        hills:['rgba(120,90,150,.5)','rgba(95,65,120,.7)','rgba(100,70,120,.75)','rgba(60,40,85,.9)'], haze:'255,200,180', cloud:['255,235,230','245,190,200'],
        grade:['rgba(60,70,150,.14)','rgba(120,80,110,.05)','rgba(255,170,120,.12)'], hud:['#3a3568','#2b2a52']},
  noon:{label:'Noon', sky:['#3d8ad4','#5ea6e2','#95c8ee','#c8e3f6','#e9f3fa'], sun:'#fffbe6', sunGlow:'255,250,220', moon:false,
        hills:['rgba(90,140,170,.45)','rgba(70,115,150,.6)','rgba(60,105,140,.7)','rgba(40,80,120,.85)'], haze:'225,240,250', cloud:['255,255,255','225,238,250'],
        grade:['rgba(60,120,200,.08)','rgba(120,150,180,.03)','rgba(255,235,190,.07)'], hud:['#2f6faf','#245a90']},
  dusk:{label:'Dusk', sky:['#1d2b5a','#5a4f86','#b56d84','#f2a56b','#f8d39a'], sun:'#fff1c8', sunGlow:'255,225,170', moon:false,
        hills:['rgba(120,90,140,.55)','rgba(90,60,110,.75)','rgba(95,70,110,.75)','rgba(60,45,80,.9)'], haze:'255,200,160', cloud:['255,240,235','240,200,210'],
        grade:['rgba(40,60,140,.16)','rgba(120,80,110,.05)','rgba(255,150,80,.12)'], hud:['#3b2f5e','#27214a']},
  night:{label:'Night', sky:['#04060e','#0a1230','#152049','#22305e','#2e3d6e'], sun:'#e8eefc', sunGlow:'190,210,255', moon:true,
        hills:['rgba(40,55,100,.6)','rgba(25,35,70,.8)','rgba(30,40,80,.8)','rgba(15,22,50,.95)'], haze:'70,90,150', cloud:['150,170,210','90,105,150'],
        grade:['rgba(20,30,90,.28)','rgba(30,40,90,.12)','rgba(60,70,140,.10)'], hud:['#141c3a','#0d1328']}
};
const BIOMES={
  grass:{label:'Grassland', soil:['#7c5a38','#5d4028','#2e1e12'], blobs:['rgba(30,18,10,.22)','rgba(170,120,80,.16)'], top:['#a8d27a','#5f9a4c'], band:'rgba(60,110,50,.7)', edge:'rgba(235,255,200,.35)',
         tuft:['#b6df84','#7db65f'], tuftH:1, mote:{c:'255,233,196',s:1,a:0.2,fall:0}, chunks:['#6b4a2e','#8a6540','#4a3220']},
  desert:{label:'Desert', soil:['#dcae6a','#b8853f','#6a4820'], blobs:['rgba(90,55,20,.18)','rgba(255,225,170,.18)'], top:['#f1d693','#c9a25e'], band:'rgba(160,115,55,.6)', edge:'rgba(255,245,210,.4)',
         tuft:['#c9b06a','#8f7a3f'], tuftH:0.7, mote:{c:'255,225,170',s:1.2,a:0.28,fall:0}, chunks:['#b8853f','#d4a566','#7a5a2a']},
  snow:{label:'Snowfield', soil:['#eef3f9','#b9c9dc','#4f6180'], blobs:['rgba(90,110,150,.16)','rgba(255,255,255,.35)'], top:['#ffffff','#cfdcea'], band:'rgba(150,175,205,.6)', edge:'rgba(255,255,255,.6)',
         tuft:['#8fa4bd','#6c8098'], tuftH:0.6, mote:{c:'255,255,255',s:2.2,a:0.7,fall:0.35}, chunks:['#dfe8f2','#b6c6d8','#7f93ac']}
};
let SCENE={time:TIMES.dusk, biome:BIOMES.grass, stars:[]};

function buildScene(){
  const tk=Object.keys(TIMES)[Math.floor(Math.random()*4)], bk=Object.keys(BIOMES)[Math.floor(Math.random()*3)];
  SCENE={time:TIMES[tk], biome:BIOMES[bk], stars:[]};
  if(SCENE.time.moon||tk==='dawn') for(let i=0;i<70;i++) SCENE.stars.push({x:Math.random()*WORLD_W,y:Math.random()*worldH*0.5,s:0.6+Math.random()*1.2,ph:Math.random()*6});
  applyHudTheme();
  hills=[]; clouds=[];
  for(let layer=0;layer<2;layer++){
    const pts=[]; const base=worldH*(0.42+layer*0.09); const a1=18+Math.random()*16, a2=6+Math.random()*8, k1=0.006+Math.random()*0.004, k2=0.02+Math.random()*0.01, ph=Math.random()*9;
    for(let x=0;x<=WORLD_W;x+=12) pts.push(base+Math.sin(x*k1+ph)*a1+Math.sin(x*k2)*a2);
    hills.push(pts);
  }
  for(let i=0;i<4;i++) clouds.push({x:Math.random()*WORLD_W, y:30+Math.random()*worldH*0.28, s:0.7+Math.random()*0.8, sp:0.15+Math.random()*0.2});
  tufts=[]; for(let x=6;x<WORLD_W-6;x+=8+Math.random()*10) tufts.push({x, h:5+Math.random()*7, ph:Math.random()*6, lean:(Math.random()*2-1)*0.3, c:SCENE.biome.tuft[Math.random()>0.5?0:1]});
  tufts.forEach(tf=>tf.h*=SCENE.biome.tuftH);
  motes=[]; const mo=SCENE.biome.mote; for(let i=0;i<(mo.fall?40:26);i++) motes.push({x:Math.random()*WORLD_W, y:mo.fall?Math.random()*worldH:worldH*0.25+Math.random()*worldH*0.5, vx:(Math.random()*2-1)*0.2, f:0.6+Math.random()*1.2, ph:Math.random()*6, s:(1+Math.random()*1.6)*mo.s, a:(0.15+Math.random()*0.25)*mo.a/0.2});
  SUN.x=WORLD_W*(0.55+Math.random()*0.2); SUN.y=worldH*(SCENE.time===TIMES.noon?0.16:0.36);
  terrainDirty=true;
}
