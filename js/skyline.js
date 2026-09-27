// Far backdrop silhouettes: the hill layers behind the battlefield, generated per map and painted one layer at a time
'use strict';

// Contract with backdrop.js: SKYLINE_COUNT layers, 0 = farthest. buildSkyline() makes new shapes (called by buildScene),
// paintSkylineLayer(c,i) paints layer i in world units on a context already transformed to world space,
// remapSkyline(k) stretches the shapes vertically when the world height changes.
const SKYLINE_COUNT=2;
let hills=[];
function buildSkyline(){
  hills=[];
  for(let layer=0;layer<2;layer++){
    const pts=[]; const base=worldH*(0.42+layer*0.09); const a1=18+Math.random()*16, a2=6+Math.random()*8, k1=0.006+Math.random()*0.004, k2=0.02+Math.random()*0.01, ph=Math.random()*9;
    for(let x=0;x<=WORLD_W;x+=12) pts.push(base+Math.sin(x*k1+ph)*a1+Math.sin(x*k2)*a2);
    hills.push(pts);
  }
}
function paintSkylineLayer(c,i){
  const T=SCENE.time, pts=hills[i];
  const hg=c.createLinearGradient(0,worldH*0.4,0,worldH);
  if(i===0){ hg.addColorStop(0,T.hills[0]); hg.addColorStop(1,T.hills[1]); }
  else { hg.addColorStop(0,T.hills[2]); hg.addColorStop(1,T.hills[3]); }
  c.fillStyle=hg; c.beginPath(); c.moveTo(0,worldH);
  pts.forEach((y,j)=>c.lineTo(j*12,y)); c.lineTo(WORLD_W,worldH); c.fill();
}
function remapSkyline(k){ hills=hills.map(pts=>pts.map(y=>y*k)); }
