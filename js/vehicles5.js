// The fifth wave's artwork: the Snowmobile (Rescue Sled), the Fire Salamander (Magma Newt), the Half-track (Steel Viper), the Land
// Yacht (Wing Runner) and the Bulldozer (Site Dozer), picked from three designs each (tools/wave4-art). Each is a parts list like
// every branch of vehicleParts (vehicles.js, which hands these five to art5Parts), built with the same helpers gathered in a kit
'use strict';

// vehicleParts' own helpers as one object, plus a few the wave's designs share: bogies and belts, shapes in the gun's frame
function partKit(q,phi,t){
  const P=[], roll=(q.odo||0)*q.facing, K={P,roll,phi,t};
  K.part=(p,tone,y0,y1,o)=>P.push(Object.assign({p,tone,y0,y1},o));
  K.seam=(...pts)=>P.push({seam:pts});
  K.bolts=pts=>P.push({bolts:pts});
  K.line=(pts,w,tone,o)=>P.push(Object.assign({line:pts,w,tone},o));
  K.lamp=(x,y,r,L,tone='lamp')=>P.push({p:circP(x,y,r),tone,lamp:{x,y,r,L}});
  K.wheel=(x,y,r,n=5,rim='steel')=>{
    P.push({p:circP(x,y,r),tone:'rubber',y0:y-r,y1:y+r,gnd:true,tire:{x,y,r,rot:roll/r}});
    P.push({p:circP(x,y,r*0.62),tone:rim,y0:y-r*0.62,y1:y+r*0.62,gnd:true,det:true,rim:{x,y,r:r*0.62,n,rot:roll/r}});
    P.push({p:circP(x,y,r*0.22),tone:'brass',y0:y-r*0.22,y1:y+r*0.22,gnd:true,det:true});
  };
  // a bogie or idler inside a track: a spoked disc and a brass hub, turning with the track
  K.bogie=(x,y,r,n=5,tone='steel')=>{ P.push({p:circP(x,y,r),tone,y0:y-r,y1:y+r,gnd:true,det:true,rim:{x,y,r,n,rot:roll/(r+1)}});
    P.push({p:circP(x,y,r*0.34),tone:'brass',y0:y-r*0.34,y1:y+r*0.34,gnd:true,det:true}); };
  // a track belt round circles [x,y,r] listed clockwise
  K.belt=(C,tone='rubber')=>{ const B=beltP(C); let y0=Infinity, y1=-Infinity; for(const [,y,r] of C){ y0=Math.min(y0,y-r); y1=Math.max(y1,y+r); }
    P.push({p:B.p,tone,y0,y1,gnd:true,belt:B}); return B; };
  // the gun: tube sections [s0,s1,w,tone,offset,corner] from the pivot along angle a (the aim, unless the art holds it elsewhere)
  K.gun=(x,y,segs,tip,a=phi)=>{ for(const [s0,s1,w,tone,o,r] of segs) P.push({p:segP(x,y,a,s0,s1,w,o,r),tone,flat:true,ang:a});
    P.gun={x,y,tx:x+Math.cos(a)*tip,ty:y+Math.sin(a)*tip,phi:a}; };
  K.gpoly=(x,y,pts,tone,o)=>P.push(Object.assign({p:polyP(turn(x,y,phi,pts)),tone,flat:true,ang:phi},o)); // a shape in the gun's frame
  K.G=(x,y)=>(u,v)=>turn(x,y,phi,[[u,v]])[0]; // a point in the gun's frame
  K.blink=(k,ph)=>{ const f=(t*k+q.id*0.37+ph)%1; return 0.12+0.88*clamp((0.55-f)*14,0,1)*clamp(f*14,0,1); };
  K.live=!posed(q)&&!reduceMotion&&!q.dead;
  K.sway=(k,ph,a)=>K.live?Math.sin(t*k+q.id*1.3+ph)*a:0;
  K.yb=pts=>pts.reduce((m,p)=>[Math.min(m[0],p[1]),Math.max(m[1],p[1])],[Infinity,-Infinity]);
  K.shape=(pts,tone,o)=>{ const [a,b]=K.yb(pts); K.part(polyP(pts),tone,a,b,o); };
  K.smooth=(pts,tone,o,sharp)=>{ const [a,b]=K.yb(pts), p=smoothP(pts,sharp); K.part(p,tone,a,b,o); return p; };
  K.headL=()=>lampL(q,0.8+0.2*Math.sin(t*2.6+q.id)); // a headlamp breathing
  return K;
}
const ellR=(x,y,a,b,r)=>{ const p=new Path2D(); p.ellipse(x,y,a,b,r,0,7); return p; }; // an ellipse turned by r

/* ---------- Fire Salamander ---------- */
// one leg's pose from the distance walked (roll), half a stride apart for diagonal pairs: sprawled out, low, the foot lifting as it
// swings forward (only while it walks, q.drv). Legs stand on the ground as drawn; the rest is lowered onto them (salLower)
function salLeg(K,q,x,ph,tone,front,o={}){
  const a=K.roll*0.34+ph*Math.PI, s=Math.sin(a), lift=Math.max(0,Math.cos(a))*1.5*(q.drv||0);
  const S=[x,3.4], E=front?[x-2.6+s*0.4,5.6-lift*0.4]:[x+2.6+s*0.4,5.4-lift*0.4], F=[x+s*1.8+(front?0.8:-0.4),8.3-lift];
  K.shape(limbPts([S,E,F],3.4,2),tone,Object.assign({gnd:true,leg:true},o));
  for(const d of [-1.3,0.2,1.7]) K.line([[F[0],F[1]],[F[0]+d+0.8,F[1]+0.8]],0.85,o.toe||tone,{gnd:true,det:true,leg:true,ow:o.cel?0:0.9});
}
// the body, tail and head sit SAL_LOW lower than drawn, close over the sprawled legs
const SAL_LOW=2.4;
function salLower(K){ const M=new DOMMatrix().translate(0,SAL_LOW), g=K.P.gun; moveParts(K.P.filter(p=>!p.leg),M); if(g){ g.y+=SAL_LOW; g.ty+=SAL_LOW; } }
// the body and tail: one tube along a spine whose tail end swishes up and down (sw), k as plump
function salTube(sw,k=1){
  const pts=[[-32,2.2+sw],[-25,1.6+sw*0.6],[-18,0.2+sw*0.25],[-11,-1.2],[-3,-1.8],[5,-1.8],[11.6,-2.2]];
  return tubeOf(pts,easeProf([[0,0.6],[0.3,3.6],[0.55,7.6*k],[0.8,8.4*k],[1,6.8]]),6);
}
// a point a share v of the half-width above (v<0: below) the spine at u
const salOn=(T,u,v)=>{ const s=T.at(u); return [s.x-s.nx*s.w*v,s.y-s.ny*s.w*v]; };
// the head lifts this share of the aim (all of it would rear the animal up); the shot still leaves the mouth along the aim
const SAL_NOD=0.55;
// how far the jaws hang open: a little at rest, wider as the shot charges, gaping as it fires
function salJaw(q){ const still=posed(q)||reduceMotion||q.dead, rk=clamp((q.recoil||0)/6,0,1), mine=!still&&q===players[cur];
  return still?0.03:Math.max(rk*0.6,mine&&charging?0.06+0.24*power/100:0.03); }

/* ---------- Half-track and Bulldozer running gear ---------- */
// a track behind (rear idler, four road wheels, a drive sprocket at its front)
function htTrack(K,road='steel'){
  K.belt([[-20,3.8,4.2],[-1.4,3.6,4],[-4.4,6.6,2.4],[-16.6,6.6,2.4]]);
  K.bogie(-20,3.8,3,6,road); for(const x of [-16.6,-12.6,-8.6,-4.4]) K.bogie(x,6.6,2.1,4,road);
  K.part(gearP(-1.4,3.6,3.2,9,K.roll/4,1),'gun',0.4,6.8,{gnd:true,det:true}); K.part(circP(-1.4,3.6,1.1),'brass',2.5,4.7,{gnd:true,det:true});
}
// a long track, a raised drive sprocket at the back, road wheels, an idler at the front
function dzTrack(K){
  K.belt([[-18.6,2.6,5.2],[12.6,3.2,4.6],[9,6.6,2.4],[-14.6,6.6,2.4]]);
  K.part(gearP(-18.6,2.6,4.2,10,K.roll/5.2,1.2),'gun',-3,8,{gnd:true,det:true}); K.part(circP(-18.6,2.6,1.4),'brass',0,4,{gnd:true,det:true});
  K.bogie(12.6,3.2,3.4,6); for(const x of [-10.4,-5,0.4,5.6]) K.bogie(x,6.6,2.1,4);
}

// the five, facing right, standing on y 9
const ART5={
  // Rescue Sled: a tunnel and an orange hood with a raked windscreen and handlebar, a track behind and a ski on a coil spring in
  // front; a cryo cannon on the rear rack; a safety flag on a whip, streaming back and fluttering
  snowmobile(K,q,phi,t){
    const {part,seam,line,lamp,shape,P}=K;
    const aw=whipPts(-20.6,-6.4,antA(q,t),6,2.3), tp=aw[6], fl=K.sway(7.1,0,0.7);
    line(aw,0.55,'gun',{ow:1.1});
    shape([tp,aw[4],[tp[0]-6.4,(tp[1]+aw[4][1])/2+fl]],'sorange');
    // the track: rear idler, two bogies, a front idler and the drive sprocket up under the seat's front
    K.belt([[-19,4.6,4.4],[3.4,-0.4,3.2],[0.8,6.2,2.8]]);
    K.bogie(-19,4.6,3.1,6); K.bogie(-12.4,6.9,2.1,4); K.bogie(-6.4,6.9,2.1,4); K.bogie(0.8,6.2,1.9,4);
    part(gearP(3.4,-0.4,2.6,8,K.roll/3.2,0.9),'gun',-3,2.2,{gnd:true,det:true});
    // the ski on its strut and yellow coil spring
    line([[16.4,0],[17.2,6.6]],1.5,'steel');
    line(Array.from({length:8},(_,i)=>[15.2+(i%2?1.8:0)+i*0.12,0.2+i*0.66]),0.55,'sun',{ow:1});
    part(rrP(15.2,5.6,4,2,0.6),'steel',5.6,7.6,{gnd:true,det:true});
    shape([[10.2,7.3],[22.4,7.3],[25,6.4],[27.2,4],[28.4,4.4],[26.8,7.4],[24,9],[10.6,9],[9.6,8.2]],'gun',{gnd:true});
    line([[-21.8,-5.4],[-23.6,-4.6],[-23.4,-1],[-21.6,-0.2]],1,'steel'); // grab handle
    shape([[-22.4,-0.4],[-22.2,-5.8],[1.6,-5.8],[5.6,1.6],[-21.6,1.6]],'ivory',{side:true,gl:[-20,-5]}); // tunnel
    seam([-21.8,-2.6],[3.4,-2.6]); K.bolts([-19,-14,-9,-4].map(x=>[x,-0.6]));
    lamp(-22.2,-3.4,1,lampL(q,K.blink(0.8,0)),'red');
    // the hood, its black side vent and white flash, the headlamp in its housing
    shape([[1,-5.8],[4.4,-8.6],[9.4,-10.6],[15,-10.2],[21.4,-6],[25.6,-2.6],[25,0.6],[19.6,2.4],[6.4,2.4],[2.6,-0.4]],'sorange',{side:true,gl:[10.4,-9.6]});
    shape([[6.6,-3.6],[17.4,-4.6],[21.4,-2.8],[19.6,-1],[8,-1]],'gun',{det:true});
    shape([[9,-6.8],[18.4,-7.6],[19.8,-6.5],[10,-5.7]],'ivory',{det:true});
    seam([5.4,-8],[6.8,1.8]);
    shape([[19.2,-7.6],[22.8,-5.2],[22.4,-3.9],[18.8,-5.6]],'gun',{det:true}); lamp(20.9,-5.6,1.1,K.headL());
    part(rrP(24.4,-1.4,2.4,2.4,1),'gun',-1.4,1,{det:true}); // tow loop
    // the seat with a stitched seam, the rear rack and the cannon's post and yoke
    shape([[-17.6,-5.8],[-16.8,-8.8],[-1.2,-9.2],[2.4,-7.2],[2.2,-5.8]],'rubber');
    P.push({seam:[[-16.2,-7.6],[1.2,-7.8]],dash:true});
    line([[-21.4,-5.8],[-21.4,-9],[-17.6,-9]],0.9,'steel');
    line([[-14.6,-8.8],[-14.6,-12.4]],1.8,'gun');
    part(rrP(-17.2,-14.9,5.2,2.6,1),'gun',-14.9,-12.3);
    // the windscreen, raked back, and the handlebar
    shape([[8.8,-10.4],[5.6,-16.4],[7.4,-17.2],[14,-10.2]],'glass',{det:true}); line([[5.6,-16.4],[7.4,-17.2]],0.5,'gun',{ow:0.9});
    line([[6.4,-10],[4.4,-12.8],[2.6,-13.2]],1.1,'gun'); part(rrP(1.2,-14.1,2.8,1.7,0.7),'rubber',-14.1,-12.4);
    // the cryo cannon: a breech, a coolant canister slung under, a chrome barrel in three ice-blue coolant coils, a muzzle ring
    K.gun(-14.6,-13.6,[[-2.4,7.4,3.2,'glass',3.4,1.4],[6.4,8.2,2.2,'gun',3.4],[-4.4,3,5.6,'gun',0,1.6],[2,15.4,3,'steel'],
      [4.6,6,4.2,'glass'],[7.8,9.2,4.2,'glass'],[11,12.4,4.2,'glass'],[14,17,4.6,'gun',0,1]],17);
  },
  // Magma Newt, in the Dragon's cel finish: a chubby newt of cooling lava, a dark crust split by glowing cracks, an ember belly, golden
  // glowing eyes, three flickering gills of flame each side of its head and a flame at the tail's tip. Its head is the gun: it nods
  // with the aim and the jaws open to spit
  salamander(K,q,phi,t){
    const {part,line,P}=K, still=posed(q)||reduceMotion||q.dead, C={cel:true,ink:'#2a0806',shade:'rgba(90,20,0,.34)'};
    const cel=(pts,tone,o,sharp)=>K.smooth(pts,tone,Object.assign({},C,o),sharp);
    const fl=i=>still?1:1+0.2*Math.sin(t*9+i*1.7+q.id), sw=K.sway(1.5,0.3,1.2), T=salTube(sw,1.12);
    const flame=(pts,w0,tone)=>{ const k=taperOf(pts,w0); cel(k.out,tone,{det:true},[k.tip]); };
    const legO={toe:'ember',...C};
    salLeg(K,q,-8.4,1,'magmad',false,legO); salLeg(K,q,7.6,0,'magmad',true,legO); // far legs
    const tt=T.at(0.02); for(const [i,dy,len] of [[0,-2,5],[1,0,6.4],[2,2,4.6]]) flame([[tt.x+1,tt.y+dy*0.4],[tt.x-len*0.5*fl(i),tt.y+dy-1],[tt.x-len*fl(i),tt.y+dy*1.4-2]],2.2,i===1?'flame':'lava'); // the tail's flame
    const op=salJaw(q), hx=11.4, hy=-2.6, ha=phi*SAL_NOD, H=pts=>turn(hx,hy,ha,pts), J=pts=>H(turn(-1,1.4,op,pts.map(([x,y])=>[x+1,y-1.4])));
    const gill=(i,a,len,tone)=>{ const L=len*1.45*fl(i); flame(H([[-0.4,-1.2],[-0.4-L*0.5*Math.cos(a),-1.2-L*0.5*Math.sin(a)-1.2],[-0.4-L*Math.cos(a),-1.2-L*Math.sin(a)]]),2.8,tone); };
    for(const [i,a,len] of [[3,0.5,5.6],[4,1.05,6.4],[5,1.6,5.4]]) gill(i,a,len,'lava'); // far gills
    const B=cel(T.out,'magma',{side:true});
    const [bx,by]=salOn(T,0.66,-0.55); part(ellR(bx+1,by+0.6,13.4,3,0),'ember',by-2.4,by+3.6,{...C,det:true,clip:B}); // the belly
    for(const cr of [[[0.2,0.4],[0.26,0.1],[0.3,0.5]],[[0.42,0.2],[0.48,0.6],[0.53,0.2],[0.57,0.5]],[[0.62,0.6],[0.68,0.2],[0.74,0.55]],[[0.78,0.1],[0.84,0.5],[0.9,0.25]]])
      line(cr.map(([u,v])=>salOn(T,u,v)),0.75,'ember',{ow:0,det:true}); // glowing cracks down the back and tail
    cel(J([[-2,0.8],[5,1.2],[10.8,1.4],[10.8,2.8],[5,3.8],[-2,3.6]]),'magma'); // the lower jaw
    if(op>0.06) cel(H([[-1,1.4],[11,1.8],turn(-1,1.4,op,[[12,0]])[0]]),'lava');
    cel(H([[-3.4,-4],[2,-5.2],[7.4,-4.4],[10.8,-2.4],[12,0],[11,1.6],[5,1.8],[-3.4,2]]),'magma');
    line(H([[4.6,1.2],[8,1.6],[10.6,0.8]]),0.55,'ink',{ow:0,det:true}); // the smile
    line(H([[0,-3.6],[2.4,-4.2],[3.6,-2.6]]),0.6,'ember',{ow:0,det:true}); // a crack across the brow
    const [ex,ey]=H([[6,-3.2]])[0]; cel([[ex-2,ey],[ex,ey-2.1],[ex+2,ey],[ex,ey+2.1]],'magmad'); // a glowing golden eye
    K.lamp(ex,ey,1.5,lampL(q,0.85+0.15*Math.sin(t*3+q.id))); part(circP(ex+0.4,ey+0.2,0.6),'ink',ey-0.4,ey+0.8,{det:true});
    for(const [i,a,len] of [[0,0.35,6],[1,0.95,7.2],[2,1.55,6]]) gill(i,a,len,'flame'); // near gills
    P.gun={x:hx,y:hy,tx:H([[12.2,0]])[0][0],ty:H([[12.2,0]])[0][1],phi};
    salLeg(K,q,-6,0,'magma',false,legO); salLeg(K,q,9.8,1,'magma',true,legO); // near legs
    salLower(K);
  },
  // Steel Viper: a graphite wedge with yellow hazard marks, a slat cage over the track, smoke launchers, a folded rocket pod on the
  // back deck, two whips, and a remote weapon station with twin barrels and a sensor head; its gun swings right over to fire behind
  halftrack(K,q,phi,t){
    const {part,seam,line,lamp,shape,P}=K;
    for(const x of [-18.6,-15.4]) line(whipPts(x,-12.6,antA(q,t)*(x<-17?1:0.8),5,2.4),0.45,'gun',{ow:0.9});
    htTrack(K);
    for(let x=-21.4;x<=-2.4;x+=2.1) line([[x,0.4],[x,6.4]],0.55,'gun',{ow:0.9}); // the slat cage: bars and two rails
    line([[-22,1.6],[-1.8,1.6]],0.7,'gun',{ow:1}); line([[-22,5.4],[-1.8,5.4]],0.7,'gun',{ow:1});
    shape([[-22,-12.6],[-21.4,-16.8],[-13.6,-17.6],[-13,-12.6]],'gun'); // the rocket pod, folded on the back deck
    for(const [x,y] of [[-20,-15.6],[-17.6,-15.8],[-15.2,-16]]) part(circP(x,y,0.9),'red',y-0.9,y+0.9,{det:true});
    shape([[-22.6,0.6],[-22.4,-12],[-4,-12.6],[4,-12],[10.4,-8.6],[23.4,-5.4],[24,-0.4],[20,0.8],[-22,0.8]],'graph',{side:true,gl:[-20,-11]});
    seam([-22.2,-6.4],[10,-6.2]); seam([-6,-12.2],[-6,0.4]); K.bolts([-20,-16,-12,-8,-4,0,4].map(x=>[x,-1.2]));
    shape([[4.8,-11.4],[9.8,-8.4],[9.2,-7.4],[4.2,-10.2]],'glass',{det:true});
    shape([[-22.4,-4],[-19.6,-4],[-20.6,-2.6],[-22.4,-2.6]],'sun',{det:true}); shape([[20.8,-4.8],[23.4,-4.2],[23.6,-3],[21.4,-3.4]],'sun',{det:true});
    for(const x of [0.4,2,3.6]) line([[x,-12.4],[x+1.2,-14.2]],0.9,'gun',{ow:1.1}); // smoke launchers
    K.wheel(15.2,3.4,5.6,6,'gun');
    shape([[8.6,0.6],[11.2,-4.6],[19.2,-4.6],[22.6,-1],[22.6,0.8]],'graph',{side:true}); // the fender
    lamp(22.8,-1.8,0.9,K.headL()); lamp(12.4,-9.4,0.7,K.headL());
    lamp(-22.6,-6.4,0.9,lampL(q,K.blink(0.8,0)),'red');
    part(rrP(-9.6,-14,8,1.6,0.6),'gun',-14,-12.4); // the weapon station's ring
    const px=-5.6, py=-16.4, G=K.G(px,py);
    K.gun(px,py,[[3,16.4,1.2,'steel',-1.2],[3,14.6,1.2,'steel',1.3],[15.2,16.8,1.8,'gun',-1.2,0.5],[13.4,15,1.8,'gun',1.3,0.5]],16.8);
    K.gpoly(px,py,[[-4.2,-2.8],[3.6,-2.8],[4.8,-0.6],[4.8,2.6],[-4.2,2.6]],'graph');
    K.gpoly(px,py,[[-2,-6.4],[3.6,-6.4],[3.8,-3],[-2,-3]],'gun');
    const [lx,ly]=G(3.2,-4.7); lamp(lx,ly,0.9,lampL(q,0.7+0.3*Math.sin(t*1.9+q.id)),'red'); // the sensor's lens
    part(circP(px,py,1.1),'brass',py-1.1,py+1.1,{det:true});
  },
  // Wing Runner: a white teardrop pod with a lilac stripe on a frame over three glowing hover pads, a rigid wing sail ribbed and with a
  // lilac trailing flap, leaning with the wind, and a launch tube on the pod's back
  yacht(K,q,phi,t){
    const {part,line,lamp,shape,smooth,P}=K, lean=q.preview?0:wind*0.2*q.facing, sw=K.sway(1.1,0.2,0.4);
    line([[-2,-2],[3,2.4]],1.2,'gun'); part(ellP(4,3.4,4.4,1.4),'gun',2,4.8); lamp(4,4.4,1.6,lampL(q,0.7+0.3*Math.sin(t*3+1)),'glass'); // the far pad
    const W=smooth([[-7,-6],[-5.4+lean,-42],[0.6+lean,-43],[3.4,-6]],'ivory',{side:true,gl:[-4,-38]},[]); // the wing sail
    part(polyP([[-30,-60],[-2.4+lean*0.9+sw,-60],[-2+sw*0.4,-4],[-30,-4]]),'lilac',-43,-6,{det:true,clip:W});
    for(const y of [-14,-22,-30,-38]) P.push({seam:[[-8,y],[4,y]],clip:W});
    line([[-1.8,-6],[-0.4+lean,-44.4]],0.6,'gun',{ow:1});
    line([[-22,-1],[22,-1.6]],1.4,'gun'); line([[16,-1.6],[17.4,2]],1.2,'gun'); // the frame
    const B=smooth([[-12,-1],[-10,-7],[2,-9.4],[14,-7.6],[21,-3.6],[18,0],[4,1.4],[-8,1.2]],'ivory',{side:true,gl:[-8,-6.4]}); // the pod
    part(polyP([[-30,-3.4],[30,-4.6],[30,-3],[-30,-1.8]]),'lilac',-4.6,-1.8,{det:true,clip:B});
    shape([[2,-9],[8.6,-11.4],[14,-7.6],[4,-7]],'glass',{det:true});
    lamp(20,-3.2,0.9,K.headL()); lamp(-11.6,-3.6,0.8,lampL(q,K.blink(0.8,0)),'red');
    for(const x of [-16,17.4]){ part(ellP(x,3.6,4.6,1.5),'gun',2.1,5.1); lamp(x,4.6,1.7,lampL(q,0.7+0.3*Math.sin(t*3+x)),'glass'); } // the near pads
    line([[-16,-1],[-16,2.4]],1.2,'gun');
    part(rrP(-8.4,-9.6,5.2,2,0.8),'gun',-9.6,-7.6); // the launch tube
    K.gun(-5.8,-10.8,[[-3.6,9.4,3.4,'lilac',0,1.4],[7.6,9.8,4,'gun',0,0.8]],9.8);
    part(circP(-5.8,-10.8,1),'brass',-11.8,-9.8,{det:true});
  },
  // Site Dozer: safety yellow with hazard stripes on the push arms, a curved blade on a lift ram, a roll cage over the cab, an exhaust
  // stack, a ripper claw and an orange beacon; a rock cannon on the hood fed from a hopper of stones. Aimed down for Deep Dig, the
  // cannon holds its lowest aim and the dial rings the middle of the hull, where the dive starts
  dozer(K,q,phi,t){
    const {part,seam,line,lamp,shape,P}=K, dive=phi>0;
    line([[-21,-1],[-24.2,1.4]],1.6,'gun'); shape([[-24.8,0.4],[-23,0.6],[-22.6,6.6],[-24,8.4],[-24.6,6]],'gun'); // the ripper
    dzTrack(K);
    line([[9.6,-10],[9.6,-19.6]],1.6,'gun'); part(rrP(8.4,-21,3.2,1.4,0.5),'gun',-21,-19.6); // the exhaust stack
    shape([[-21,-2],[-21,-10.6],[-2,-10.8],[16,-9.6],[18.6,-6],[18.6,-1.4],[-21,-1]],'cat',{side:true,gl:[-18,-9.8]});
    for(const x of [6,8,10,12,14]) seam([x,-8.6],[x,-3.6]); seam([-2,-10.6],[-2,-1.4]); K.bolts([-18,-14,-10,-6].map(x=>[x,-3]));
    shape([[-19,-10.6],[-18.4,-21],[-4.4,-21],[-3,-10.6]],'glass',{det:true}); // the cab, in its roll cage
    line([[-19.4,-10.6],[-19.4,-22.4],[-3,-22.4],[-2.6,-10.6]],1.4,'cat'); line([[-11.2,-22.4],[-11.2,-10.6]],1,'cat');
    part(rrP(-20.4,-23.6,18.8,1.6,0.6),'cat',-23.6,-22,{det:true});
    lamp(-15,-24.6,1.1,lampL(q,K.blink(1.1,0)),'red'); // the beacon
    lamp(17.4,-7.6,0.9,K.headL()); lamp(-20.6,-6,0.9,lampL(q,K.blink(0.8,0.3)),'red');
    // the blade: its push arm and lift ram, the curved moldboard and its cutting edge; hazard stripes on the arm
    line([[-1,3],[20.6,3.6]],1.8,'gun');
    line([[12,-8],[16.7,-6.8]],1.9,'cat'); line([[16.7,-6.8],[21.4,-5.6]],0.9,'steel');
    K.smooth([[19,-12.6],[22.8,-12.8],[25.4,-7],[25.4,1.6],[24.4,7],[20.4,7],[21.6,1.6],[21.6,-6]],'cat',{side:true});
    shape([[20.2,6.6],[24.4,6.6],[24,8.6],[20.6,8.6]],'steel',{det:true});
    for(const x of [4,8,12,16]) shape([[x,2.2],[x+1.6,2.2],[x+0.4,4.6],[x-1.2,4.6]],'gun',{det:true});
    // the rock cannon on the hood: a hopper of stones behind a fat tube with a yellow band
    shape([[-1,-10.8],[-0.4,-15],[5,-15],[5.6,-10.8]],'gun');
    for(const [x,y,r] of [[0.8,-15.6,1.3],[3,-16,1.5],[4.8,-15.4,1.1]]) part(circP(x,y,r),'stone',y-r,y+r,{det:true});
    const px=9.4, py=-13.6, a=dive?-(VEH.dozer.aimC-VEH.dozer.aimS)*Math.PI/180:phi; // (diving: its lowest aim)
    part(rrP(6.6,-12.2,5.6,1.6,0.6),'gun',-12.2,-10.6);
    K.gun(px,py,[[-3,10.6,4.6,'gun',0,1.6],[2.6,4.6,5,'cat'],[9,11.4,5.6,'gun',0,1]],11.4,a);
    part(circP(px,py,1.2),'brass',py-1.2,py+1.2,{det:true});
    if(dive){ const cx=2, cy=-2; P.gun={x:cx,y:cy,tx:cx+Math.cos(phi)*DIVE_TIP,ty:cy+Math.sin(phi)*DIVE_TIP,phi}; } // (Deep Dig: from its middle, down along the aim)
  }
};
// how far out from the Bulldozer's middle a Deep Dig's aim line starts (its blade's reach)
const DIVE_TIP=22;
// one of the five's parts (vehicleParts hands them here)
function art5Parts(q,phi,t){ const K=partKit(q,phi,t); ART5[q.type](K,q,phi,t); return K.P; }
