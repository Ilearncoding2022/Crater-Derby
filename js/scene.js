// The random time of day and biome looks, plus the backdrop they generate (clouds, stars, tufts, motes, sun), each spread over the span its layer can show
'use strict';

let clouds=[];
const MOTE_W=VIEW_W+20; // the strip the motes wrap in
const SUN={x:600,y:180};
const TIMES={
  dawn:{label:'Dawn', fg:'#eed8e6', inkNight:0.15, sky:['#2b2f5e','#6e5a8c','#d98f8e','#f4bb85','#fbe4b4'], sun:'#fff3d6', sunGlow:'255,210,170', moon:false,
        hills:['rgba(120,90,150,.5)','rgba(95,65,120,.7)','rgba(100,70,120,.75)','rgba(60,40,85,.9)'], haze:'255,200,180', cloud:['255,235,230','245,190,200'],
        grade:['rgba(60,70,150,.14)','rgba(120,80,110,.05)','rgba(255,170,120,.12)'], hud:['#3a3568','#2b2a52']},
  noon:{label:'Noon', fg:null, inkNight:0, sky:['#3d8ad4','#5ea6e2','#95c8ee','#c8e3f6','#e9f3fa'], sun:'#fffbe6', sunGlow:'255,250,220', moon:false,
        hills:['rgba(90,140,170,.45)','rgba(70,115,150,.6)','rgba(60,105,140,.7)','rgba(40,80,120,.85)'], haze:'225,240,250', cloud:['255,255,255','225,238,250'],
        grade:['rgba(60,120,200,.08)','rgba(120,150,180,.03)','rgba(255,235,190,.07)'], hud:['#2f6faf','#245a90']},
  dusk:{label:'Dusk', fg:'#f2d0c8', inkNight:0.2, sky:['#1d2b5a','#5a4f86','#b56d84','#f2a56b','#f8d39a'], sun:'#fff1c8', sunGlow:'255,225,170', moon:false,
        hills:['rgba(120,90,140,.55)','rgba(90,60,110,.75)','rgba(95,70,110,.75)','rgba(60,45,80,.9)'], haze:'255,200,160', cloud:['255,240,235','240,200,210'],
        grade:['rgba(40,60,140,.16)','rgba(120,80,110,.05)','rgba(255,150,80,.12)'], hud:['#3b2f5e','#27214a']},
  night:{label:'Night', fg:'#7f8fc4', inkNight:0.55, sky:['#04060e','#0a1230','#152049','#22305e','#2e3d6e'], sun:'#e8eefc', sunGlow:'190,210,255', moon:true,
        hills:['rgba(40,55,100,.6)','rgba(25,35,70,.8)','rgba(30,40,80,.8)','rgba(15,22,50,.95)'], haze:'70,90,150', cloud:['150,170,210','90,105,150'],
        grade:['rgba(20,30,90,.28)','rgba(30,40,90,.12)','rgba(60,70,140,.10)'], hud:['#141c3a','#0d1328']}
};
// Foreground palettes (terrain cross-section, debris, tufts). soil: base, deeper strata, speckles; cap: the top layer, lit/base/shade. far: skyline tint and its strength.
// vegCap: the top layer is plant cover, so a blast throws it as grass blades rather than as chunks (explode in effects.js).
const BIOMES={
  grass:{label:'Grassland', soil:{base:'#8a6440',mid:'#724f33',deep:'#553826',speck:'#654529',speckLight:'#a88058'}, cap:{hi:'#c8ec8a',mid:'#7cc456',lo:'#4d8f3c'},
         ink:'#2a1c14', scorch:'#3a2618', tuft:['#9ad66a','#6fb04e'], tuftH:1, mote:{c:'255,233,196',s:1,a:0.2,fall:0}, chunks:['#8a6440','#724f33','#7cc456'], vegCap:true, far:{c:'#5f8f5c',k:0.9}},
  desert:{label:'Desert', soil:{base:'#d9a863',mid:'#c08a4a',deep:'#96643a',speck:'#b9854a',speckLight:'#f0cd8e'}, cap:{hi:'#fff0bf',mid:'#f2d48c',lo:'#d2a55e'},
         ink:'#3a2414', scorch:'#6e4526', tuft:['#c9b06a','#9c8544'], tuftH:0.7, mote:{c:'255,225,170',s:1.2,a:0.28,fall:0}, chunks:['#d9a863','#c08a4a','#f2d48c'], far:{c:'#cf8a58',k:1.45}},
  snow:{label:'Snowfield', soil:{base:'#9dbfdd',mid:'#80a4cc',deep:'#5c7db1',speck:'#86a8cf',speckLight:'#d8e9f7'}, cap:{hi:'#ffffff',mid:'#e2f0fb',lo:'#b3cbe5'},
         ink:'#15203a', scorch:'#4a5d86', tuft:['#8fa4bd','#6c8098'], tuftH:0.6, mote:{c:'255,255,255',s:2.2,a:0.7,fall:0.35}, chunks:['#e2f0fb','#9dbfdd','#80a4cc'], far:{c:'#a9c0e0',k:0.8}},
  slate:{label:'Slate crater', soil:{base:'#5978a4',mid:'#4a6590',deep:'#364b72',speck:'#3f5883',speckLight:'#7d99c4'}, cap:{hi:'#baf5e3',mid:'#51d2b3',lo:'#2f9c8f'},
         ink:'#1a2236', scorch:'#28324e', tuft:['#7fe6c9','#3fbfa0'], tuftH:0.9, mote:{c:'200,255,240',s:1,a:0.25,fall:0}, chunks:['#5978a4','#4a6590','#51d2b3'], vegCap:true, far:{c:'#485c8e',k:1},
         rocks:true, crystal:{hi:'#e2f8ff',mid:'#62c4f5',lo:'#2f73c9'}}
};
let SCENE={time:TIMES.dawn, biome:BIOMES.grass, stars:[]};

/* ---------- the time of day ---------- */
// Each match is set at one time of day, picked at random (DAY) and held for the whole match: SCENE.time is always one of TIMES
const DAY=['dawn','noon','dusk','night'];
const STAR_A={dawn:1, noon:0, dusk:0, night:1}; // how strongly the stars show
const sunY=T=>worldH*(T===TIMES.noon?0.16:T.moon?0.24:0.36); // the sun's (or moon's) height; the moon clears the far skyline
let dayKey='dawn', dayVer=0; // the TIMES key SCENE.time is, and a count of scenes built (caches keyed on the scene check it)

// tk: a TIMES key (the menu's films ask for noon), or a random one
function buildScene(tk){
  // the biome is the menu's pick, or 'random'; the time of day is random (there is no pick for it)
  const ks=Object.keys(BIOMES), bk=setup.map.biome in BIOMES?setup.map.biome:ks[Math.floor(Math.random()*ks.length)];
  tk=tk in TIMES?tk:DAY[Math.floor(Math.random()*DAY.length)];
  SCENE={time:TIMES[tk], biome:BIOMES[bk], stars:[]}; dayKey=tk; dayVer++;
  // the sky and the clouds pan less than the ground (backdrop.js), so each only needs its own span, at the old density per view
  const [s0,s1]=layerSpan(SKY_D), [c0,c1]=layerSpan(CLOUD_D);
  // stars fill the upper half of the sky, and on up as high as a drag can look (LOOK_UP, slid by the sky's depth)
  const sUp=SKY_D*LOOK_UP, sH=worldH*0.5+sUp;
  for(let i=0;i<Math.round(70*(s1-s0)/VIEW_W*sH/(worldH*0.5));i++) SCENE.stars.push({x:s0+Math.random()*(s1-s0),y:Math.random()*sH-sUp,s:0.6+Math.random()*1.2,ph:Math.random()*6});
  applyHudTheme();
  clouds=[];
  buildSkyline();
  for(let i=0;i<Math.round(4*(c1-c0)/VIEW_W);i++) clouds.push({x:c0+Math.random()*(c1-c0), y:30+Math.random()*worldH*0.28, s:0.7+Math.random()*0.8, sp:0.15+Math.random()*0.2});
  tufts=[]; for(let x=6;x<WORLD_W-6;x+=8+Math.random()*10) tufts.push({x, h:5+Math.random()*7, ph:Math.random()*6, lean:(Math.random()*2-1)*0.3, c0:SCENE.biome.tuft[Math.random()>0.5?0:1]});
  tufts.forEach(tf=>tf.c=fgColor(tf.c0));
  tufts.forEach(tf=>tf.h*=SCENE.biome.tuftH); tufts=tufts.filter(tf=>ground0[Math.round(tf.x)]<Infinity); // none over open air
  buildProps(); // flowers, cacti, rocks... (props.js)
  // motes live in one view-wide strip that repeats along the world (render.js), so their count and cost stay per view
  motes=[]; const mo=SCENE.biome.mote; for(let i=0;i<(mo.fall?40:26);i++) motes.push({x:Math.random()*MOTE_W, y:mo.fall?Math.random()*worldH:worldH*0.25+Math.random()*worldH*0.5, vx:(Math.random()*2-1)*0.2, f:0.6+Math.random()*1.2, ph:Math.random()*6, s:(1+Math.random()*1.6)*mo.s, a:(0.15+Math.random()*0.25)*mo.a/0.2});
  SUN.x=s0+(s1-s0)*(0.55+Math.random()*0.2); SUN.y=sunY(SCENE.time);
  markTerrain();
  resetWeather(); // last: it may draw from Math.random
}
// the time-of-day wash applied to a foreground colour drawn outside the cached terrain (tufts)
function fgColor(hex){ const f=SCENE.time.fg; if(!f) return hex; const a=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)), b=[1,3,5].map(i=>parseInt(f.slice(i,i+2),16));
  return '#'+a.map((v,i)=>Math.round(v*b[i]/255).toString(16).padStart(2,'0')).join(''); }
// every #rrggbb colour of palette o (a biome's soil, cap, crystal) through fgColor: the ground's colours in the time of day's light
function fgPal(o){ const r={}; for(const k in o) r[k]=typeof o[k]==='string'&&o[k][0]==='#'?fgColor(o[k]):o[k]; return r; }
function inkColor(){ return mixHex(SCENE.biome.ink,'#0b1026',SCENE.time.inkNight||0); } // foreground outline
