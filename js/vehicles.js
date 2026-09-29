// Vehicle artwork and animation (suspension, treads, gears, propeller, lamps, antennas, muzzle flash, hit flash) and the team flags, shared by the battlefield, menu previews and results screen
'use strict';

// Each vehicle is a list of parts. Drawing strokes every part thick in the outline colour first, then fills
// them in order, so only the outer silhouette keeps the heavy outline. Parts are in local units, facing right, standing on y 9.
// Detail parts (det) skip the heavy outline, since at this size it would swallow them: rims, plates, badges.
// Seams and bolts are ink marks that only show where the vehicle is drawn big enough to read them.
const rrP=(x,y,w,h,r)=>{ const p=new Path2D(); p.roundRect(x,y,w,h,r); return p; };
const circP=(x,y,r)=>{ const p=new Path2D(); p.arc(x,y,r,0,7); return p; };
const ellP=(x,y,a,b)=>{ const p=new Path2D(); p.ellipse(x,y,a,b,0,0,7); return p; };
const polyP=pts=>{ const p=new Path2D(); pts.forEach((q,k)=>k?p.lineTo(q[0],q[1]):p.moveTo(q[0],q[1])); p.closePath(); return p; };
// a length of tube from a pivot along angle ang: s0..s1 out from it, w thick, o off the axis
function segP(x,y,ang,s0,s1,w,o=0,r=w/2.2){ const p=new Path2D(); r=Math.min(r,(s1-s0)/2);
  p.addPath(rrP(s0,o-w/2,s1-s0,w,r),new DOMMatrix().translate(x,y).rotate(ang*180/Math.PI)); return p; }
// points given in a frame turned by a about (x,y)
const turn=(x,y,a,pts)=>{ const c=Math.cos(a), s=Math.sin(a); return pts.map(([u,v])=>[x+u*c-v*s,y+u*s+v*c]); };
// toothed gear turned by rot: n teeth d deep
function gearP(x,y,r,n,rot,d=1.1){ const pts=[], st=2*Math.PI/n;
  for(let k=0;k<n;k++){ const b=rot+k*st; for(const [f,R] of [[0,r-d],[0.18,r],[0.5,r],[0.68,r-d]]) pts.push([x+Math.cos(b+f*st)*R,y+Math.sin(b+f*st)*R]); }
  return polyP(pts); }
// a track belt hugging circles [x,y,r] listed clockwise: its path, plus the outline sampled with outward normals for the cleats
function beltP(C){
  const n=C.length, na=C.map((a,i)=>{ const b=C[(i+1)%n], dx=b[0]-a[0], dy=b[1]-a[1]; return Math.atan2(dy,dx)-Math.acos((a[2]-b[2])/Math.hypot(dx,dy)); });
  const p=new Path2D(), pts=[];
  C.forEach((c,i)=>{ const a0=na[(i+n-1)%n]; let a1=na[i]; while(a1<a0) a1+=2*Math.PI; p.arc(c[0],c[1],c[2],a0,a1);
    const m=Math.max(1,Math.ceil((a1-a0)*c[2])); for(let k=0;k<=m;k++){ const a=a0+(a1-a0)*k/m; pts.push([c[0]+Math.cos(a)*c[2],c[1]+Math.sin(a)*c[2],Math.cos(a),Math.sin(a)]); } });
  p.closePath();
  const cum=[0]; for(let i=1;i<=pts.length;i++){ const a=pts[i-1], b=pts[i%pts.length]; cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1])); }
  return {p,pts,cum};
}
// each vehicle's own paint (wreck debris flies off in it)
const PAINT={tank:'olive',buggy:'sun',mortar:'teal',rocket:'ivory',drifter:'wood',oak:'leaf',frog:'frog'};
// lamp brightness 0..1 from the clock: previews, reduced motion and wrecks hold steady (wrecks draw them dark anyway)
const lampL=(q,f)=>q.preview||reduceMotion||q.dead?1:f;
// whip antenna from (x,y): n links of length l, bending most near the tip by angle A (+ = tip forward)
function whipPts(x,y,A,n,l){ const pts=[[x,y]]; for(let k=1;k<=n;k++){ const th=A*Math.pow(k/n,1.5); x+=l*Math.sin(th); y-=l*Math.cos(th); pts.push([x,y]); } return pts; }
// the antenna's lean: q.ant is a spring angle (driveTick) leaning with the wind and the driving, plus a little idle sway
const antA=(q,t)=>q.preview?-0.1:(q.ant||0)*(reduceMotion?0.35:1)+(reduceMotion||q.dead?0:Math.sin(t*2.3+q.id*2)*0.05*(1+Math.abs(wind)*0.12));

// wheels, tyres, rims and tracks are gnd: they stay on the ground while the body bobs over them
function vehicleParts(q,phi,t){
  const P=[], roll=(q.odo||0)*q.facing; // distance rolled in the mirrored local frame, so wheels and treads turn the right way either side
  const part=(p,tone,y0,y1,o)=>P.push(Object.assign({p,tone,y0,y1},o));
  const seam=(...pts)=>P.push({seam:pts});
  const bolts=pts=>P.push({bolts:pts});
  const line=(pts,w,tone,o)=>P.push(Object.assign({line:pts,w,tone},o));
  const lamp=(x,y,r,L,tone='lamp')=>P.push({p:circP(x,y,r),tone,lamp:{x,y,r,L}});
  // tyre with tread blocks, a spoked rim and a brass hub
  const wheel=(x,y,r,n=5,rim='steel')=>{
    P.push({p:circP(x,y,r),tone:'rubber',y0:y-r,y1:y+r,gnd:true,tire:{x,y,r,rot:roll/r}});
    P.push({p:circP(x,y,r*0.62),tone:rim,y0:y-r*0.62,y1:y+r*0.62,gnd:true,det:true,rim:{x,y,r:r*0.62,n,rot:roll/r}});
    P.push({p:circP(x,y,r*0.22),tone:'brass',y0:y-r*0.22,y1:y+r*0.22,gnd:true,det:true});
  };
  // the gun: tube sections [s0,s1,w,tone,offset,corner] from the pivot along the aim, drawn with round cylinder shading
  const gun=(x,y,segs,tip)=>{ for(const [s0,s1,w,tone,o,r] of segs) P.push({p:segP(x,y,phi,s0,s1,w,o,r),tone,flat:true,ang:phi});
    P.gun={x,y,tx:x+Math.cos(phi)*tip,ty:y+Math.sin(phi)*tip,phi}; };
  const blink=(k,ph)=>{ const f=(t*k+q.id*0.37+ph)%1; return 0.12+0.88*clamp((0.55-f)*14,0,1)*clamp(f*14,0,1); };
  const aimAt=(x,y,tip)=>{ P.gun={x,y,tx:x+Math.cos(phi)*tip,ty:y+Math.sin(phi)*tip,phi}; }; // a gun with no tube of its own
  // idle life, still in previews: leaves sway, jaws twitch, the throat breathes
  const live=!q.preview&&!reduceMotion&&!q.dead, sway=(k,ph,a)=>live?Math.sin(t*k+q.id*1.3+ph)*a:0;
  const yb=pts=>pts.reduce((m,p)=>[Math.min(m[0],p[1]),Math.max(m[1],p[1])],[Infinity,-Infinity]); // top and bottom, for the lit and shaded bands
  const shape=(pts,tone,o)=>{ const [a,b]=yb(pts); part(polyP(pts),tone,a,b,o); };
  const ellR=(x,y,a,b,r)=>{ const p=new Path2D(); p.ellipse(x,y,a,b,r,0,7); return p; }; // an ellipse turned by r
  const moved=(p,m)=>{ const o=new Path2D(); o.addPath(p,m); return o; }; // a path drawn in another frame
  const at=(x,y,a)=>new DOMMatrix().translate(x,y).rotate(a*180/Math.PI); // the frame turned by a about (x,y)

  if(q.type==='tank'){
    // armoured crawler: riveted hull and skirt, big toothed sprocket, turret with a stowage crate, cupola and open hatch, banded cannon with a muzzle brake
    const aw=whipPts(-11.5,-20.5,antA(q,t),5,1.5), at=aw[5]; line(aw,0.7,'gun',{ow:1.5}); part(circP(at[0],at[1],1),'red',at[1]-1,at[1]+1);
    part(rrP(-15.8,-16.4,2.8,6,0.8),'gun',-16.4,-10.4); part(rrP(-16.4,-17.6,4,1.8,0.6),'gun',-17.6,-15.8); // exhaust stack
    part(polyP([[-19.5,-2],[-19,-9],[-16,-10.6],[9,-10.6],[20,-5.6],[20.6,-2]]),'olive',-10.6,-2,{side:true});
    seam([-6,-10.4],[-6,-3]); seam([9,-10.4],[9.4,-3]);
    part(rrP(-13.8,-11.8,6.4,1.4,0.5),'gun',-11.8,-10.4,{det:true}); seam([-12.2,-11.7],[-12.2,-10.6]); seam([-10.6,-11.7],[-10.6,-10.6]); seam([-9,-11.7],[-9,-10.6]); // engine grille
    part(circP(17.2,-7.3,1.9),'steel',-9.2,-5.4,{det:true}); lamp(17.2,-7.3,1.25,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id))); // headlamp in its guard
    lamp(-19.4,-6,1.2,lampL(q,blink(0.8,0)),'red'); // tail lamp blinks
    const B=beltP([[-17,2.2,5],[18,1.8,4.2],[12,5.4,3.6],[-11,5.4,3.6]]);
    P.push({p:B.p,tone:'rubber',y0:-3,y1:9,gnd:true,belt:B});
    P.push({p:gearP(-17,2.2,4.2,9,roll/5,1.2),tone:'gun',y0:-2,y1:6.4,gnd:true,det:true}); P.push({p:circP(-17,2.2,1.6),tone:'brass',y0:0.6,y1:3.8,gnd:true,det:true});
    P.push({p:circP(18,1.8,3.1),tone:'steel',y0:-1.3,y1:4.9,gnd:true,det:true,rim:{x:18,y:1.8,r:3.1,n:4,rot:roll/4.2}});
    for(const x of [-10.6,-5.3,0,5.3,10.6]){ P.push({p:circP(x,5.4,2.6),tone:'steel',y0:2.8,y1:8,gnd:true,det:true,rim:{x,y:5.4,r:2.6,n:5,rot:roll/3.6}}); P.push({p:circP(x,5.4,0.9),tone:'brass',y0:4.5,y1:6.3,gnd:true,det:true}); }
    part(polyP([[-20.2,-1.4],[16,-1.4],[20.8,0.7],[19.8,3.1],[-19.2,3.1],[-21,0.8]]),'olive',-1.4,3.1,{side:true}); // side skirt over the wheel tops
    bolts([-17,-13,-9,-5,-1,3,7,11,15].map(x=>[x,0.9]));
    part(rrP(-9.5,-12.2,17.5,2,0.8),'gun',-12.2,-10.2); // turret ring
    part(rrP(-19.8,-19,7.4,6.6,1),'wood',-19,-12.4); seam([-19.6,-15.7],[-12.6,-15.7]);
    part(rrP(-18.2,-19,1,6.6,0.3),'gun',-19,-12.4,{det:true}); part(rrP(-15,-19,1,6.6,0.3),'gun',-19,-12.4,{det:true}); // stowage crate and its straps
    part(polyP([[-14.4,-11],[-14.8,-16.6],[-10.6,-21.2],[4.4,-21.4],[10,-17.8],[10.8,-12.8],[8,-11]]),'olive',-21.4,-11,{side:true,gl:[-9,-20.4]});
    seam([-14.6,-14.6],[10.4,-14.8]); bolts([-12,-8,-4,0,4].map(x=>[x,-12.6]));
    part(polyP([[-7.4,-23.4],[-11,-26.8],[-10,-27.8],[-6.2,-24.2]]),'brass',-27.8,-23.4); // open hatch lid
    part(rrP(-7.4,-23.8,7.6,3,1.3),'gun',-23.8,-20.8); // cupola
    part(rrP(1.2,-23,2.4,1.8,0.4),'glass',-23,-21.2,{det:true}); // periscope
    line([[-1.6,-23.4],[-1.6,-25.2],[5.8,-25.8]],0.9,'gun',{ow:1.5}); // cupola machine gun
    part(rrP(6.6,-19.2,5.6,7.4,1.8),'gun',-19.2,-11.8); // gun mantlet
    gun(10,-15.6,[[-1,8,5,'gun'],[7,28,3.3,'steel'],[14,15.8,4.3,'gun'],[25,30,5.4,'gun',0,1]],30);
    P.push({seam:turn(10,-15.6,phi,[[27.5,-2.2],[27.5,2.2]])}); // slot in the muzzle brake
  } else if(q.type==='buggy'){
    // dune racer: roll cage, side pipe, racing stripe and badge, a whip antenna on the front fender, and a short one-shot rocket
    // tube on an A-frame over the rear deck
    const aw=whipPts(12.4,-5.6,antA(q,t),5,2.7), at=aw[5]; line(aw,0.8,'steel',{ow:1.5}); part(circP(at[0],at[1],1.3),'red',at[1]-1.3,at[1]+1.3);
    line([[-19.2,-8.4],[-17,-16.4]],1.4,'gun'); line([[-13.6,-8.8],[-16.6,-16.4]],1.4,'gun'); // A-frame legs
    line([[-12.6,-8],[-10,-19.6],[2.6,-19.6],[6.2,-6.4]],1.9,'steel'); line([[-10,-19.6],[-2.6,-8]],1.3,'steel'); // roll cage
    part(rrP(-12,-13.6,5.2,6.2,1.6),'rubber',-13.6,-7.4); // seat
    part(polyP([[-20,0],[-19.2,-8.6],[-9,-9.4],[-5,-6.6],[8,-6.6],[19.6,-3.4],[20.6,-0.4],[15,1.6],[-16,1.6]]),'sun',-9.4,1.6,{side:true,gl:[-17.4,-8.2]});
    part(polyP([[8,-6.6],[19.6,-3.4],[20.1,-1.9],[8,-5]]),'gun',-6.6,-1.9,{det:true}); // racing stripe
    seam([-5,-6.4],[-6,1.4]); bolts([[-17.5,-6.6],[-17.5,-1],[-8,-7.8]]);
    part(circP(-1.4,-2.4,2.6),'ivory',-5,0.2,{det:true}); part(polyP([[-1.2,-4.4],[-2.9,-2.1],[-1.6,-2.1],[-2,-0.4],[0.1,-2.9],[-1.2,-2.9]]),'red',-4.4,-0.4,{det:true}); // badge
    part(rrP(-16.5,-1.6,10.5,1.9,0.9),'steel',-1.6,0.3); part(rrP(-18.8,-2.1,2.6,2.9,0.8),'gun',-2.1,0.8); // side pipe
    part(rrP(-18.6,-18.4,3.4,2.8,0.7),'gun',-18.4,-15.6); // mount head
    // the tube: flared venturi at the back, a hazard band, a muzzle ring, and one rocket's red warhead poking out of the front
    const tx=-16.9, ty=-17.6;
    gun(tx,ty,[[-5,-2.4,4.6,'steel',0,1.2],[-3.4,8.6,3.4,'gun',0,1],[1.2,3.4,3.8,'sun'],[7.2,8.8,4,'steel']],12.2);
    P.push({p:polyP(turn(tx,ty,phi,[[8.6,-1.3],[10.4,-1.45],[12.2,0],[10.4,1.45],[8.6,1.3]])),tone:'red',flat:true,ang:phi});
    P.push({p:polyP(turn(tx,ty,phi,[[3.6,1.7],[5.2,1.7],[4.8,4.2],[3.8,4.2]])),tone:'gun',flat:true,ang:phi}); // grip
    lamp(19.2,-2.1,1.5,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id))); // headlamp breathes
    wheel(-10.5,1.8,7.2,6); wheel(11.5,2.8,6.2,5);
  } else if(q.type==='mortar'){
    // siege carrier: stubby banded mortar with a flared brass mouth on a turntable, an elevation gear that turns as it aims, ammo crate and a stabiliser leg
    line([[-16,-1],[-22.4,7.2]],2,'steel'); part(rrP(-25,7,5.6,2,0.8),'gun',7,9,{gnd:true});
    for(const x of [-17.4,-15.2,-13]) part(polyP([[x-0.9,-14.8],[x-0.9,-16.2],[x,-17.6],[x+0.9,-16.2],[x+0.9,-14.8]]),'brass',-17.6,-14.8); // shell noses
    part(rrP(-19.4,-15.4,8,6.2,1),'wood',-15.4,-9.2); seam([-19.2,-12.3],[-11.6,-12.3]); // ammo crate
    part(polyP([[-20,-2],[-19,-9.6],[19,-9.6],[21,-5.6],[20.2,2],[-19,2]]),'teal',-9.6,2,{side:true});
    seam([-18.6,-5.4],[20.4,-5.4]); bolts([-15,-11,-7,-3,1,5].map(x=>[x,-7.6]));
    part(polyP([[9,-9.4],[9,-18],[15,-18],[20.2,-12],[20.6,-9.4]]),'teal',-18,-9.4,{side:true,gl:[10.4,-17.2]}); // cab
    part(rrP(10.8,-16.4,5,2.2,0.8),'glass',-16.4,-14.2,{det:true}); seam([9.2,-12.4],[20.2,-12.4]);
    lamp(12,-19.1,1.1,lampL(q,blink(0.55,0.5))); // roof beacon
    part(rrP(-10,-12,17,2.6,1),'gun',-12,-9.4); // turntable
    P.push({p:gearP(-2,-14.6,4.6,10,-phi*1.6),tone:'brass',y0:-19.2,y1:-10}); // elevation gear
    part(polyP([[-7.6,-11.6],[-5.6,-17],[1.6,-17],[3.6,-11.6]]),'gun',-17,-11.6); // trunnion yoke
    gun(-2,-14.6,[[-4,2.6,8.6,'gun'],[2,13,7.4,'steel'],[4,5.6,8.8,'gun'],[9,10.6,8.8,'gun'],[12,15.6,9.8,'brass']],15.6);
    part(circP(-2,-14.6,1.6),'brass',-16.2,-13,{det:true});
    wheel(-11,3,6,6); wheel(12,3,6,6);
  } else if(q.type==='rocket'){
    // launcher truck: a box of rockets hinged at the back of the bed and lifted by a ram, hazard band, cab with a chase light bar
    const hx=-16, hy=-10, L=(u,v)=>turn(hx,hy,phi,[[u,v]])[0];
    part(rrP(-21,-4,42,3.6,1),'gun',-4,-0.4); // frame rail
    part(rrP(-20,-10,26,6.6,1.2),'ivory',-10,-3.4,{side:true,gl:[-17.4,-9.2]});
    part(rrP(-19,-7.4,24,2,0.4),'red',-7.4,-5.4,{det:true}); bolts([-17,-12,-7,-2,3].map(x=>[x,-4.4]));
    part(polyP([[6,-3.4],[6,-16],[13.6,-16],[20,-9],[20.6,-3.4]]),'ivory',-16,-3.4,{side:true,gl:[7.6,-15.2]}); // cab
    part(polyP([[13,-14.8],[18.4,-9.2],[13,-9.2]]),'glass',-14.8,-9.2,{det:true}); part(rrP(7.6,-14.6,3.8,4.6,0.8),'glass',-14.6,-10,{det:true});
    seam([12,-15.4],[12,-4]); part(rrP(18.6,-5,3.4,3,0.8),'gun',-5,-2);
    [8,10.6,13.2].forEach((x,i)=>lamp(x,-17.1,1.15,lampL(q,0.18+0.82*Math.pow(Math.max(0,Math.cos(2*Math.PI*(t*1.1-i/3))),3)),'red')); // chase rear to front
    lamp(20.3,-7.4,1.1,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id)));
    line([[-4,-9.4],L(11,0.4)],1.9,'steel'); // lifting ram
    for(const v of [-7,-4.25,-1.5]) P.push({p:polyP(turn(hx,hy,phi,[[21,v-1.15],[24,v-1.15],[26.4,v],[24,v+1.15],[21,v+1.15]])),tone:'red',flat:true,ang:phi}); // rocket noses
    P.push({p:polyP(turn(hx,hy,phi,[[0,0],[0,-8.5],[22,-8.5],[22,0]])),tone:'gun',flat:true,ang:phi}); // launcher box
    P.push({p:polyP(turn(hx,hy,phi,[[2,-8.5],[5.6,-8.5],[5.6,0],[2,0]])),tone:'sun',flat:true,ang:phi,det:true});
    seam(L(2.4,-2.6),L(5.2,-6.4)); seam(L(2.4,-6),L(4.4,-8.3)); seam(L(3.2,-0.2),L(5.2,-2.9)); // hazard stripes
    seam(L(10,-8.3),L(10,-0.2)); seam(L(16,-8.3),L(16,-0.2)); bolts([11.5,13.5,17.5,19.5].map(u=>L(u,-1.2)));
    P.gun={x:L(0,-4.25)[0],y:L(0,-4.25)[1],tx:L(26.4,-4.25)[0],ty:L(26.4,-4.25)[1],phi};
    wheel(-14,3.2,5.8,6); wheel(-3.4,3.2,5.8,6); wheel(12.6,3.2,5.8,6);
  } else if(q.type==='drifter'){
    // airship cart: a long striped, patched envelope on ropes over a plank gondola floating clear of the ground (no wheels: it hovers
    // level, bobbing, see drawVehicle), sandbags, a pusher propeller and a bell-mouthed mine launcher.
    // The balloon bobs, leans downwind and flutters (more in a stiff wind); a wreck's balloon goes slack and flops down beside it, lying flat
    const dd=q.dead?clamp(q.deathT/1.5,0,1):0, still=q.preview||reduceMotion||q.dead, fl=still?0:1+Math.abs(wind)*0.2;
    const R=q.dead?(1-Math.pow(1-Math.min(1,q.deathT/0.6),3))*q.deathSpin*1.25:0; // the wreck's roll, as drawVehicle turns it
    const bob=Math.sin(t*1.6+q.x)*0.4, lean=q.preview?0:wind*0.5*q.facing, sw=fl*Math.sin(t*6.3+q.id*2)*0.025;
    const rot=(fl*(Math.sin(t*4.7+q.id)*0.035+Math.sin(t*7.9+q.x)*0.015)+lean*0.03)*(1-dd)-dd*R*q.facing;
    const ba=19.2*(1+sw+dd*0.2), bb=11*(1-sw-dd*0.6), bx=lean+(q.facing*Math.sin(R)*10-lean)*dd, by=-35+bob+(Math.cos(R)*10+22-bob)*dd;
    const E=(u,v)=>turn(bx,by,rot,[[u*ba,v*bb]])[0], slack=1-dd;
    for(const [gx,u] of [[-11,-0.62],[0,0],[11,0.62]]) line([[gx,-10.6],E(u,Math.sqrt(1-u*u)*0.97)],0.8,'wood',{ow:1.3,hide:!slack}); // ropes
    const b=new Path2D(); b.ellipse(bx,by,ba,bb,rot,0,7);
    part(b,'canvas',by-bb,by+bb);
    const g=new Path2D(); g.ellipse(bx,by,ba,bb,rot,0,7); g.ellipse(bx,by,ba*0.56,bb,rot,0,7,true); // gores, alternately painted
    part(g,'plum',by-bb,by+bb,{det:true,clip:b}); P.push({seam:[E(0,-1),E(0,1)],clip:b});
    part(polyP([E(-0.42,0.02),E(-0.08,-0.04),E(-0.06,0.3),E(-0.4,0.34)]),'sun',by-bb,by+bb,{det:true}); // patch
    P.push({seam:[E(-0.42,0.02),E(-0.08,-0.04),E(-0.06,0.3),E(-0.4,0.34),E(-0.42,0.02)],dash:true});
    part(polyP([E(-0.3,0.93),E(0.3,0.93),E(0.2,1.12),E(-0.2,1.12)]),'plum',by+bb*0.9,by+bb*1.12); // skirt
    // pusher propeller: two blade pairs seen edge on, spinning faster in the wind
    const pa=still?0.6:t*(16+Math.abs(wind)*1.5);
    part(ellP(-23,-6.6,1.1,6*Math.abs(Math.cos(pa))+0.4),'wood',-12.6,-0.6,{det:true}); part(ellP(-23,-6.6,1.1,6*Math.abs(Math.sin(pa))+0.4),'wood',-12.6,-0.6,{det:true});
    part(rrP(-21.4,-9.8,5.4,6.4,1.4),'gun',-9.8,-3.4); part(circP(-23,-6.6,1.1),'brass',-7.7,-5.5,{det:true});
    part(polyP([[-16.4,-8.6],[16.4,-8.6],[14.5,-1],[10,2.6],[-10,2.6],[-14.5,-1]]),'wood',-8.6,2.6,{side:true,gl:[-12.4,-7.6]}); // gondola
    seam([-15.6,-5.6],[15.6,-5.6]); seam([-14.8,-2.6],[14.8,-2.6]); seam([-6,-8.4],[-6,2.4]); seam([6,-8.4],[6,2.4]);
    part(polyP([[-17.2,-11.2],[17.2,-11.2],[16.5,-8.4],[-16.5,-8.4]]),'plum',-11.2,-8.4,{side:true}); bolts([-13,-7,-1,5,11].map(x=>[x,-9.8])); // trim rail
    // the launcher sits on the front of the rail, in front of the planks, so it can fire down over the side
    part(rrP(10.4,-13.4,5,2.6,0.8),'gun',-13.4,-10.8); // launcher mount
    gun(12.9,-12.2,[[-1.6,7,4.2,'gun'],[3,4.2,5,'brass'],[6.6,10.6,6.4,'brass']],10.6);
    line([[-11.4,-8.6],[-11.4,-6.4]],0.6,'wood',{ow:1.2}); part(polyP([[-12.4,-6.6],[-10.4,-6.6],[-9.3,-3.6],[-10,-1.8],[-12.8,-1.8],[-13.5,-3.6]]),'canvas',-6.6,-1.8); // sandbag
  } else if(q.type==='oak'){
    // an old oak growing out of an iron-banded barrel on a plank cart: a bough lashed with rope is the catapult arm, with a
    // carved bucket at its tip; acorns hang under the crown and a lantern swings off a side branch
    const cartWheel=(x,y,r)=>{ P.push({p:circP(x,y,r),tone:'gun',y0:y-r,y1:y+r,gnd:true}); // iron tyre, wooden felloe and spokes, brass hub
      P.push({p:circP(x,y,r*0.8),tone:'wood',y0:y-r*0.8,y1:y+r*0.8,gnd:true,det:true,rim:{x,y,r:r*0.8,n:8,rot:roll/r}});
      P.push({p:circP(x,y,r*0.24),tone:'brass',y0:y-r*0.24,y1:y+r*0.24,gnd:true,det:true}); };
    // a leafy mass: n round bumps set round an ellipse, each bulging out about b, so it keeps one outline
    const scallop=(cx,cy,rx,ry,n,b,ph=0)=>{ const p=new Path2D();
      for(let i=0;i<=n;i++){ const a=ph+i/n*2*Math.PI, x=cx+Math.cos(a)*rx, y=cy+Math.sin(a)*ry;
        if(!i){ p.moveTo(x,y); continue; }
        const m=ph+(i-0.5)/n*2*Math.PI, k=b*(1+0.35*Math.sin(i*2.7+ph*5)); p.quadraticCurveTo(cx+Math.cos(m)*(rx+2*k),cy+Math.sin(m)*(ry+2*k),x,y); }
      p.closePath(); return p; };
    const lw=sway(1.1,0,0.5), bx=-16+sway(1.7,1,0.5); // the crown sways, the lantern swings
    part(scallop(-5+lw*0.6,-37,16.6,8.2,11,1.5,0.3),'leafdk',-47.4,-27); // back of the crown, in shade
    // gnarled trunk forking into two limbs, a side branch that holds the lantern, a knot hole
    part(polyP([[-10,-16.5],[-8.6,-20.6],[-9.4,-24.6],[-12.8,-29.6],[-10.4,-30.8],[-6.8,-27.4],[-5,-32.2],[-2.2,-31.8],[-2.6,-27],[0.4,-24.2],[2.2,-21.6],[2.2,-16.5]]),'bark',-32.2,-16.5,{side:true});
    seam([-6.2,-17],[-5.6,-21.6],[-6.6,-25.6]); seam([-2.4,-17],[-1.8,-21],[-0.4,-23.4]);
    line([[-8.8,-23.4],[-12.8,-24.8],[-16.4,-24.2]],1.3,'bark');
    part(ellP(-4.4,-20.4,0.9,1.3),'ink',-21.7,-19.1,{det:true});
    // the barrel planter: bulging staves, two iron hoops, roots spilling over the rim
    const bar=new Path2D(); bar.moveTo(-13.4,-4); bar.quadraticCurveTo(-16,-10.6,-13.4,-17.2); bar.lineTo(5.4,-17.2); bar.quadraticCurveTo(8,-10.6,5.4,-4); bar.closePath();
    part(bar,'wood',-17.2,-4,{side:true,gl:[-12.4,-15.6]});
    for(const x of [-9,-4,1]) seam([x,-16.9],[x-0.6,-10.6],[x,-4.3]);
    part(rrP(-17,-15.8,26,1.8,0.6),'gun',-15.8,-14,{det:true,clip:bar}); part(rrP(-17,-7.4,26,1.8,0.6),'gun',-7.4,-5.6,{det:true,clip:bar});
    bolts([[-12.2,-14.9],[4.2,-14.9],[-12.2,-6.5],[4.2,-6.5]]);
    line([[-9,-17],[-12.2,-16.6],[-14.4,-13.8],[-14.9,-10.4]],1.3,'bark'); line([[1.6,-17],[4.6,-16.8],[6.8,-13.6]],1.1,'bark'); line([[-3.4,-17.1],[-4.2,-15.4],[-3.2,-13.6]],0.8,'bark');
    // plank cart on iron-shod wheels
    part(rrP(-21.5,-4.4,43,4.6,1.2),'wood',-4.4,0.2,{side:true}); seam([-7,-4.2],[-7,0]); seam([7,-4.2],[7,0]); bolts([-19,-9,-5,5,9,19].map(x=>[x,-1.8]));
    cartWheel(-12.5,3.2,5.8); cartWheel(12.5,3.2,5.8);
    // front of the crown, lit, with lighter leaf clumps
    const F=scallop(-6.4+lw,-35.2,13.6,7.6,10,1.4,0.9); part(F,'leaf',-44.6,-26,{side:true,gl:[-12.6,-41.4]});
    for(const [x,y,r] of [[-13,-37.6,3.4],[-4.4,-40,3.8],[3.2,-36,3]]) part(scallop(x+lw,y,r,r*0.62,5,0.55,0.4),'leaflt',y-r,y+r*0.7,{det:true,clip:F});
    for(const [x,y] of [[-11.6,-27.6],[-1,-26.4],[5,-28]]){ const ax=x+lw; part(ellP(ax,y+2,1.5,2),'acorn',y,y+4,{det:true}); part(ellP(ax,y+0.5,1.9,1.1),'bark',y-0.6,y+1.6,{det:true}); } // acorns
    line([[-15.8,-24.3],[bx,-21.8]],0.5,'gun',{ow:1.1}); // the lantern on its chain
    part(rrP(bx-1.2,-22,2.4,1,0.3),'brass',-22,-21); lamp(bx,-19.5,1.5,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id))); part(rrP(bx-1.1,-18.2,2.2,1,0.3),'brass',-18.2,-17.2);
    // the catapult bough, lashed near the pivot, and a carved wooden bucket at its tip, hollow side up, bound with iron
    gun(2,-23.4,[[-2,13.6,3.4,'bark',0,1.5],[0.6,3.4,3.9,'canvas',0,0.5]],15.2);
    const R=at(2,-23.4,phi), bk=new Path2D(); bk.moveTo(10.2,-2.2); bk.bezierCurveTo(10.2,3,12.8,4.2,15,4.2); bk.bezierCurveTo(17.2,4.2,19.8,3,19.8,-2.2); bk.closePath();
    const bkT=moved(bk,R); P.push({p:bkT,tone:'wood',flat:true,ang:phi});
    P.push({p:moved(rrP(9,0.6,12,1.6,0.4),R),tone:'gun',flat:true,ang:phi,det:true,clip:bkT});
    P.push({p:moved(ellP(15,-2.2,4.9,1.4),R),tone:'wood',flat:true,ang:phi}); P.push({p:moved(ellP(15,-2.3,3.8,0.8),R),tone:'seed',flat:true,ang:phi,det:true});
  } else if(q.type==='frog'){
    // a chunky bullfrog sitting on its haunches, in brass flying goggles and a leather girth strap. It has no gun (it leaps
    // itself), so its eyes follow the aim. Sketched small, drawn K times bigger about the ground
    const K=1.22, F=([x,y])=>[x*K,9+(y-9)*K], fy=y=>9+(y-9)*K, S=p=>moved(p,new DOMMatrix([K,0,0,K,0,9-9*K]));
    const fpart=(p,tone,y0,y1,o={})=>part(S(p),tone,fy(y0),fy(y1),o.gl?Object.assign({},o,{gl:F(o.gl)}):o);
    const fshape=(pts,tone,o)=>shape(pts.map(F),tone,o), fline=(pts,w,tone,o)=>line(pts.map(F),w*K,tone,o);
    const th=1+sway(2.4,0,0.08); // the throat breathes
    fshape([[3.2,1.4],[6.4,1.4],[7.6,7.2],[10.6,8.6],[11.2,9.3],[4,9.3],[3.4,7]],'spot',{gnd:true}); // far arm, in shade
    const B=new Path2D(); B.moveTo(-15,5.5); B.bezierCurveTo(-20.5,-3,-14.4,-12.6,-4.4,-13.8); B.bezierCurveTo(1.4,-14.4,9,-14,13.6,-10.6);
    B.bezierCurveTo(16.4,-8.6,17,-5.4,14.6,-3); B.bezierCurveTo(13.2,0.6,10.8,3.4,6.4,5.2); B.bezierCurveTo(2,6.6,-9,6.8,-15,5.5); B.closePath();
    const Bs=S(B); part(Bs,'frog',fy(-14.2),fy(6.4),{side:true,gl:F([-10.4,-10.8])});
    fpart(ellP(4.6,4.4,11.4,6.2),'canvas',-1.8,10.6,{det:true,clip:Bs}); // pale belly
    for(const [x,y,a,b] of [[-9.6,-7.4,2.6,1.8],[-3.6,-11.2,2.2,1.4],[-13.4,-1.6,1.8,1.3],[1.8,-11.6,1.5,1],[-5.4,-4.6,1.5,1.1],[-11.8,-11,1.2,0.9]])
      fpart(ellP(x,y,a,b),'spot',y-b,y+b,{det:true,clip:Bs});
    fpart(polyP([[-8.2,-16],[-4.8,-16],[-2.6,8],[-6,8]]),'leather',-15,6.4,{det:true,clip:Bs}); // girth strap
    fpart(rrP(-7.8,-10.4,3.8,3.6,0.8),'brass',-10.4,-6.8,{det:true}); fpart(rrP(-6.8,-9.4,1.8,1.6,0.4),'leather',-9.4,-7.8,{det:true}); // buckle
    // near hind leg: the big folded thigh and a long webbed foot flat on the ground
    fpart(ellR(-9,0.2,8.8,6.1,-0.32),'frog',-6.4,6.8,{side:true});
    P.push({seam:[[-13.6,3.6],[-9.4,5.6],[-4,5.2]].map(F)});
    fshape([[-14.6,5.2],[-6,5.8],[-0.6,7],[2.8,8.4],[3.6,9.3],[0.6,8.9],[-0.4,9.6],[-3.2,9],[-4.6,9.6],[-6.6,9.1],[-14.6,9.3]],'frog',{gnd:true});
    // near arm and webbed hand
    fshape([[4.4,-0.6],[8,-0.2],[9.2,6.4],[7.6,7.2],[5.4,2.6]],'frog');
    fshape([[6.6,6.4],[9.6,6.6],[12.6,8.4],[13.4,9.3],[10.8,9.1],[9.8,9.6],[8,9],[6.2,9.4],[6.2,7.6]],'frog',{gnd:true});
    fpart(ellP(10.4,0.7,3.3*th,2.4*th),'throat',0.7-2.4*th,0.7+2.4*th); // puffed throat under the jaw
    fline([[16.2,-4.4],[12.8,-4.7],[9.2,-5.3],[6,-7]],0.6,'ink',{ow:0}); // the wide mouth
    fpart(circP(14.6,-8.6,0.45),'ink',-9.1,-8.1,{det:true}); // nostril
    // goggles over the bulging eyes: strap round the head, brass rims, gold eyes whose slot pupils look along the aim, a glint on the glass
    fline([[2,-16.2],[-2,-15.2],[-5.8,-12.6]],1.5,'leather');
    const eye=(x,y,r,far)=>{ fpart(circP(x-0.3,y+0.6,r+1),far?'spot':'frog',y+0.6-r-1,y+0.6+r+1);
      fpart(circP(x,y,r),'brass',y-r,y+r); fpart(circP(x,y,r*0.74),'sun',y-r*0.74,y+r*0.74,{det:true});
      const px=x+Math.cos(phi)*r*0.24, py=y+Math.sin(phi)*r*0.24; fpart(ellP(px,py,r*0.4,r*0.22),'ink',py-1,py+1,{det:true});
      fpart(circP(x-r*0.32,y-r*0.34,r*0.17),'ivory',y-r*0.5,y-r*0.2,{det:true}); };
    eye(4.6,-16.4,3.1,true); fline([[6.9,-16.1],[7.8,-15.9]],0.8,'brass',{ow:0.9}); eye(10,-15.2,3.5,false);
    aimAt(5*K,fy(-7),12*K);
  }
  return P;
}

// muzzle flash per vehicle: t = seconds on screen (2-3 frames), L/W = starburst length/width, n = spikes,
// smoke = puffs, rise = extra lift for them, glow = bloom flash radius; the rocket's backblast leaves the rear of the launcher instead
const MUZ={
  tank:{t:0.06,L:15,W:9,n:7,smoke:4,sr:5,rise:0,glow:16},
  buggy:{t:0.04,L:8,W:5,n:5,smoke:2,sr:3,rise:0,glow:10},
  mortar:{t:0.06,L:17,W:6.5,n:6,smoke:5,sr:4.5,rise:0.6,glow:15},
  rocket:{t:0.07,L:13,W:7,n:6,smoke:5,sr:4.5,rise:0.3,glow:16,back:true},
  drifter:{t:0.04,L:6,W:5.5,n:6,smoke:2,sr:3,rise:0.2,glow:9},
  oak:{t:0.06,L:12,W:8,n:6,smoke:3,sr:4,rise:0.2,glow:12},
  frog:{t:0.04,L:6,W:5,n:5,smoke:2,sr:3,rise:0,glow:8}
};
// aim angle is in world space; turn it into the vehicle's tilted, mirrored frame
function localAim(q,a,slope){ const th=Math.atan2(-Math.sin(a),q.facing*Math.cos(a))-slope; return Math.atan2(Math.sin(th),q.facing*Math.cos(th)); }
// world position and outward direction of the drawn muzzle (or the rocket's rear, unless front is set) for shells, smoke and glow
// (building a vehicle's parts is costly and the AI asks hundreds of times a turn, so the gun's local geometry is cached per aim)
const tipCache=new Map();
function gunAt(q){
  const xi=clamp(Math.round(q.x),5,WORLD_W-6), slope=ground&&!VEH[q.type].hover?Math.atan2(ground[xi+4]-ground[xi-4],8):0, a=q.angle*Math.PI/180, phi=localAim(q,a,slope);
  const key=q.type+':'+phi.toFixed(4); let g=tipCache.get(key);
  if(!g){ if(tipCache.size>400) tipCache.clear(); g=vehicleParts({type:q.type,id:0,facing:1,x:0,preview:true},phi,0).gun; tipCache.set(key,g); }
  // a point (X,Y) of the gun's local frame in the world
  const at=(X,Y)=>{ X*=q.facing; const rx=Math.cos(slope)*X-Math.sin(slope)*Y, ry=Math.sin(slope)*X+Math.cos(slope)*Y; return {x:q.x+VEH_S*rx, y:q.y+VEH_A+VEH_S*(ry-VEH_A)}; };
  return {g,a,at};
}
function muzzleTip(q,front){
  const {g,a,at}=gunAt(q), back=MUZ[q.type].back&&!front, m=back?at(g.x,g.y):at(g.tx,g.ty), s=back?-1:1;
  return {x:m.x, y:m.y, dx:s*q.facing*Math.cos(a), dy:-s*Math.sin(a)};
}
// world position of the gun's pivot, and how far out its tip reaches (the aim dial rings it: render.js)
function gunPivot(q){ const {g,at}=gunAt(q), o=at(g.x,g.y); o.len=VEH_S*Math.hypot(g.tx-g.x,g.ty-g.y); return o; }
// flat cel starburst in lamp tones, pointing along +x; k shrinks it as the flash dies, odd frames turn it half a spike
function drawBurst(M,k,ink,odd){
  const star=f=>{ ctx.beginPath(); for(let i=0;i<M.n*2;i++){ const a=(i+(odd?1:0))*Math.PI/M.n, r=(i%2?0.42:1)*f;
    const x=Math.cos(a)*r*(Math.cos(a)>0?M.L:M.L*0.35), y=Math.sin(a)*r*M.W; i?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.closePath(); };
  ctx.save(); ctx.translate(M.L*0.22*k,0); const f=0.55+0.45*k;
  star(f); ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=OW*2/VEH_S; ctx.stroke(); ctx.fillStyle=TONES.lamp.lo; ctx.fill();
  star(f*0.7); ctx.fillStyle=TONES.lamp.mid; ctx.fill(); star(f*0.4); ctx.fillStyle=TONES.lamp.hi; ctx.fill();
  ctx.restore();
}
// a tone darkened by damage (cached, since every part of a hurt vehicle asks every frame)
const hurtT={};
function hurtTone(tn,k){ const key=tn.mid+k; return hurtT[key]||(hurtT[key]={hi:mixHex(tn.hi,'#2a2230',k),mid:mixHex(tn.mid,'#2a2230',k),lo:mixHex(tn.lo,'#2a2230',k)}); }

function drawVehicle(q,t){
  const V=VEH[q.type]; const xi=clamp(Math.round(q.x),5,WORLD_W-6);
  // menu previews (q.preview) stand level and in still air, whatever the last match left behind
  const slope=ground&&!q.preview&&!V.hover&&!q.air?Math.atan2(ground[xi+4]-ground[xi-4],8):0; // a hovering vehicle stays level, and so does one in the air
  const recoil=q.recoil||0, live=!q.preview&&!reduceMotion;
  // squash on firing: squat then overshoot into a little stretch as the recoil dies away
  const rk=recoil/6, sq=live?0.09*rk*Math.cos((1-rk)*Math.PI*1.5):0;
  // knockback: a springy shove away from the blast plus a tip onto the far wheel, for looks only (q.x/q.y never move)
  const ku=q.kickT>0?1-q.kickT/0.4:1, kw=live&&ku<1?Math.exp(-4*ku)*Math.sin(2*Math.PI*ku)*2.25:0, kick=(q.kick||0)*kw;
  const frac=q.hp/V.hp; const dead=!!q.dead;
  const dk=dead?Math.min(1,q.deathT/0.6):0; const ease=dk<1?1-Math.pow(1-dk,3):1; // flip onto its side
  const ls=Math.sign(SUN.x-q.x)||1;
  ctx.save(); ctx.translate(q.x,q.y+VEH_A); ctx.scale(VEH_S,VEH_S); ctx.translate(-q.x,-q.y-VEH_A);
  // contact shadow and a long cast shadow away from the sun, soft to match the backdrop lighting
  if(!q.air){ // (off the ground, the leap or the throw draws its own shadow)
    const sh=ctx.createRadialGradient(q.x,q.y+7,2,q.x,q.y+7,V.w*0.7);
    sh.addColorStop(0,'rgba(16,14,40,.45)'); sh.addColorStop(1,'rgba(16,14,40,0)');
    ctx.fillStyle=sh; ctx.save(); ctx.translate(q.x,q.y+7); ctx.scale(1,0.35); ctx.beginPath(); ctx.arc(0,0,V.w*0.7,0,7); ctx.fill(); ctx.restore();
    { const cs=ctx.createRadialGradient(0,0,2,0,0,V.w*0.9); cs.addColorStop(0,'rgba(16,14,40,.3)'); cs.addColorStop(1,'rgba(16,14,40,0)');
      ctx.save(); ctx.translate(q.x-ls*V.w*0.5,q.y+6); ctx.scale(1,0.2); ctx.fillStyle=cs; ctx.beginPath(); ctx.arc(0,0,V.w*0.9,0,7); ctx.fill(); ctx.restore(); }
  }
  // body frame: tilt with the slope (plus the death spin), then mirror so parts always face right
  const rot=slope+(dead?ease*q.deathSpin*1.25:0);
  // the body bobs over planted wheels: a slow idle float, plus suspension bounce tied to distance driven (q.drv fades it in and out)
  const od=q.odo||0, bob=dead?0:(V.hover?Math.sin(t*1.7+q.x)*0.24:Math.sin(t*3+q.x)*0.4)+(live&&q.drv?q.drv*(BOUNCE[q.type]||0.7)*(Math.sin(od*0.42)*0.7+Math.sin(od*1.13+1)*0.3):0);
  ctx.save(); ctx.translate(q.x-q.facing*recoil+kick*7,q.y+(dead?ease*(V.hover?7:3):0)); ctx.rotate(rot); // a dead balloon's gondola drops to the ground
  if(kick){ const px=Math.sign(kick)*V.w*0.4; ctx.translate(px,9); ctx.rotate(kick*0.1); ctx.translate(-px,-9); }
  if(sq){ ctx.translate(0,9); ctx.scale(1+sq*0.6,1-sq); ctx.translate(0,-9); } // anchored at the wheels
  if(dead) ctx.translate(0,-ease*4);
  ctx.scale(q.facing,1);
  // a wreck's barrel drops
  const a=dead?(q.angle*Math.PI/180)*(1-ease)+ease*0.1:q.angle*Math.PI/180;
  const phi=localAim(q,a,slope);
  const P=vehicleParts(q,phi,t);
  const ink=dead?'#1c1c24':VEH_INK;
  const hurt=dead?0:(frac<0.3?0.3:(frac<0.6?0.12:0)); // damaged hulls darken
  const sunSide=ls*q.facing;
  // how big a local unit is on screen, in device pixels: seams need about 2, bolts about 3, or they turn to noise
  const M0=ctx.getTransform(), lod=Math.hypot(M0.a,M0.b);
  const up=p=>{ const b=p.gnd?0:bob; if(b) ctx.translate(0,b); return b; };
  ctx.lineJoin='round'; ctx.lineCap='round';
  // outline pass: silhouette only, since the fills below cover the inner half of every stroke
  ctx.strokeStyle=ink;
  for(const p of P){ if(p.det||p.seam||p.bolts||p.hide) continue; const b=up(p); if(p.line){ ctx.lineWidth=p.w+(p.ow||OW*2/VEH_S); strokeLine(p.line); } else { ctx.lineWidth=OW*2/VEH_S; ctx.stroke(p.p); } if(b) ctx.translate(0,-b); }
  // fill pass: flat base, then lit top band and shadow bottom band clipped to the part
  for(const p of P){
    if(p.hide) continue;
    const b=up(p);
    if(p.seam){ if(lod>=2){ ctx.save(); if(p.clip) ctx.clip(p.clip); ctx.strokeStyle=ink; ctx.globalAlpha=0.75; ctx.lineWidth=0.45; if(p.dash) ctx.setLineDash([0.9,0.9]); strokeLine(p.seam); ctx.restore(); } if(b) ctx.translate(0,-b); continue; }
    if(p.bolts){ if(lod>=3) for(const [x,y] of p.bolts){ ctx.fillStyle='rgba(28,22,36,.6)'; ctx.beginPath(); ctx.arc(x,y,0.55,0,7); ctx.fill(); ctx.fillStyle='rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(x-0.18,y-0.2,0.24,0,7); ctx.fill(); } if(b) ctx.translate(0,-b); continue; }
    let tn=dead&&p.tone!=='rubber'?TONES.dead:TONES[p.tone];
    if(hurt&&p.tone!=='lamp'&&p.tone!=='glass') tn=hurtTone(tn,hurt);
    if(p.line){ ctx.strokeStyle=tn.mid; ctx.lineWidth=p.w; strokeLine(p.line); if(b) ctx.translate(0,-b); continue; }
    if(p.clip){ ctx.save(); ctx.clip(p.clip); }
    const dim=p.lamp&&!dead&&p.lamp.L<1?mixHex(mixHex(tn.lo,'#2a2230',0.45),tn.mid,p.lamp.L):null; // a lamp between blinks
    ctx.fillStyle=dim||tn.mid; ctx.fill(p.p);
    ctx.save(); ctx.clip(p.p);
    // round shading across a tube: lit edge, base, a soft shadow along the underside (offsets taken square to its axis)
    if(p.flat){ const a=p.ang||0, nx=-Math.sin(a)*(Math.cos(a)<0?-1:1), ny=Math.abs(Math.cos(a))+0.35, l=Math.hypot(nx,ny), ox=nx/l, oy=ny/l;
      ctx.fillStyle=tn.hi; ctx.fill(p.p); ctx.translate(ox*1.2,oy*1.2); ctx.fillStyle=tn.mid; ctx.fill(p.p); ctx.translate(ox*2.4,oy*2.4); ctx.fillStyle=tn.lo; ctx.globalAlpha=0.5; ctx.fill(p.p); ctx.globalAlpha=1; }
    else if(p.lamp){ if(!dead){ ctx.globalAlpha=p.lamp.L; ctx.fillStyle=tn.hi; ctx.beginPath(); ctx.arc(p.lamp.x-p.lamp.r*0.3,p.lamp.y-p.lamp.r*0.3,p.lamp.r*0.5,0,7); ctx.fill(); } }
    else { const h=p.y1-p.y0;
      ctx.fillStyle=tn.lo; ctx.fillRect(-60,p.y0+h*0.62,120,h);
      ctx.fillStyle=tn.hi; ctx.fillRect(-60,p.y0-1,120,h*0.26+1);
      if(p.side){
        // the side facing the sun catches light, the far side falls into shade
        ctx.globalAlpha=0.55; ctx.fillStyle=tn.hi; ctx.fillRect(sunSide>0?V.w/2-6:-V.w/2-34,p.y0,40,h*0.62);
        ctx.globalAlpha=0.35; ctx.fillStyle=tn.lo; ctx.fillRect(sunSide>0?-V.w/2-34:V.w/2-6,p.y0,40,h); ctx.globalAlpha=1;
        if(p.gl&&!dead){ ctx.fillStyle='rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(p.gl[0],p.gl[1],4.4,1.5,0.75); ctx.fill(); }
      }
      if(p.tire){ const {x,y,r,rot}=p.tire, n=Math.round(r*2.2); ctx.strokeStyle=ink; ctx.lineWidth=0.75; ctx.beginPath(); // tread blocks
        for(let i=0;i<n;i++){ const c=Math.cos(rot+i*2*Math.PI/n), s=Math.sin(rot+i*2*Math.PI/n); ctx.moveTo(x+c*r,y+s*r); ctx.lineTo(x+c*(r-1.3),y+s*(r-1.3)); } ctx.stroke(); }
      if(p.rim){ const {x,y,r,n,rot}=p.rim; ctx.strokeStyle=tn.lo; ctx.lineWidth=Math.min(0.9,r*0.3); ctx.beginPath(); // spokes
        for(let i=0;i<n;i++){ const c=Math.cos(rot+i*2*Math.PI/n), s=Math.sin(rot+i*2*Math.PI/n); ctx.moveTo(x,y); ctx.lineTo(x+c*r,y+s*r); } ctx.stroke();
        ctx.lineWidth=0.5; ctx.strokeStyle=tn.hi; ctx.beginPath(); ctx.arc(x,y,r*0.8,Math.PI*1.1,Math.PI*1.7); ctx.stroke(); }
      if(p.belt) treadCleats(p.belt,roll(q),ink);
    }
    ctx.restore();
    if(!p.rim||p.det){ ctx.strokeStyle=ink; ctx.lineWidth=OW*0.7/VEH_S; ctx.stroke(p.p); } // thin inner line between parts
    if(p.clip) ctx.restore();
    if(b) ctx.translate(0,-b);
  }
  ctx.translate(0,bob); // the rest rides on the body
  // after dark lit lamps throw a small soft glow (a purely decorative extra, so it goes with the post pass)
  const nk=q.preview?0:SCENE.time.inkNight/0.55;
  if(FX.post&&!dead&&nk>0.2){ ctx.globalCompositeOperation='lighter';
    for(const p of P) if(p.lamp){ const l=p.lamp, c=p.tone==='red'?'255,90,70':'255,210,110', g=ctx.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r*4.5);
      g.addColorStop(0,`rgba(${c},${0.45*nk*l.L})`); g.addColorStop(1,`rgba(${c},0)`); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(l.x,l.y,l.r*4.5,0,7); ctx.fill(); }
    ctx.globalCompositeOperation='source-over'; }
  // flat scorch blotches and a glowing crack as HP drops
  if(frac<0.6||dead){
    const n=dead?6:(frac<0.3?5:3); ctx.fillStyle='rgba(38,24,30,.7)';
    for(let i=0;i<n;i++){ ctx.beginPath(); ctx.ellipse(Math.sin(i*2.1+q.id*3)*V.w*0.32,-3-((i*7+q.id*5)%9),2.4+(i%3),1.6+(i%2),i,0,7); ctx.fill(); }
    if(frac<0.3||dead){ ctx.strokeStyle='#ff9a3c'; ctx.lineWidth=0.9; ctx.beginPath(); ctx.moveTo(-6,-3); ctx.lineTo(-2,-8); ctx.lineTo(1,-4); ctx.lineTo(5,-9); ctx.stroke(); }
  }
  // hit flash: the whole silhouette goes white inside its outline for 80 ms (real time, so hit slow-mo doesn't drag it out), then fades
  const hf=q.preview?0:clamp(1-((t-q.hitAt)-0.08)/0.07,0,1)*(reduceMotion?0.45:1); // reduced motion: a soft pale wash, not a white flash
  if(hf>0){ ctx.globalAlpha=hf; ctx.fillStyle=ctx.strokeStyle='#fff';
    for(const p of P){ if(p.seam||p.bolts||p.hide) continue; if(p.gnd) ctx.translate(0,-bob); if(p.line){ ctx.lineWidth=p.w; strokeLine(p.line); } else ctx.fill(p.p); if(p.gnd) ctx.translate(0,bob); } ctx.globalAlpha=1; }
  const M=MUZ[q.type];
  if(q.muzT>0&&!dead&&P.gun){ const g=P.gun; ctx.save(); ctx.translate(M.back?g.x:g.tx,M.back?g.y:g.ty); ctx.rotate(g.phi+(M.back?Math.PI:0));
    drawBurst(M,clamp(q.muzT/M.t,0,1),ink,!reduceMotion&&Math.round(q.muzT*60)%2); ctx.restore(); }
  ctx.restore();
  ctx.restore();
}
// roots curling up round a snared vehicle's base (Root Snare): it can't drive on its next turn
function drawSnare(q,t,ink){
  const b=VEH_BOX[q.type], gy=restY(q)+8, w=b.rx*0.9, sw=reduceMotion?0:Math.sin(t*2+q.id)*0.6;
  ctx.lineCap='round'; ctx.lineJoin='round';
  for(const pass of [0,1]) for(let k=0;k<5;k++){ const x=q.x+(k-2)*w*0.45, h=12+((k*7)%3)*5, s=k%2?1:-1;
    ctx.strokeStyle=pass?TONES.bark.mid:ink; ctx.lineWidth=pass?2.2:2.2+OW*2; ctx.beginPath(); ctx.moveTo(x,gy+2);
    ctx.quadraticCurveTo(x+s*6,gy-h*0.5,x+s*(2+sw),gy-h); ctx.stroke(); }
}
const roll=q=>(q.odo||0)*q.facing;
// track cleats: ticks set round the belt's outline (see beltP), scrolled by the distance rolled
function treadCleats(B,s,c){
  const {pts,cum}=B, per=cum[cum.length-1], n=Math.round(per/2.3); ctx.strokeStyle=c; ctx.lineWidth=0.75; ctx.beginPath();
  let j=0;
  for(let i=0;i<n;i++){ const u=((i*per/n+s)%per+per)%per;
    while(j>0&&cum[j]>u) j--; while(cum[j+1]<u) j++;
    const a=pts[j], b=pts[(j+1)%pts.length], f=(u-cum[j])/((cum[j+1]-cum[j])||1);
    const x=a[0]+(b[0]-a[0])*f, y=a[1]+(b[1]-a[1])*f, nx=a[2]+(b[2]-a[2])*f, ny=a[3]+(b[3]-a[3])*f, l=Math.hypot(nx,ny)||1;
    ctx.moveTo(x,y); ctx.lineTo(x-nx/l*1.8,y-ny/l*1.8); }
  ctx.stroke();
}
// suspension bounce while driving, per vehicle (world units before the draw scale)
const BOUNCE={tank:0.4,buggy:0.9,mortar:0.6,rocket:0.6,drifter:0.06,oak:0.3,frog:1.1};
// per frame, from tickEffects: d = distance driven this frame. q.drv eases the bounce in and out; the buggy's and tank's antennas
// are a damped spring (q.ant, radians, + = tip forward) leaning into the wind, dragged back while driving and flicked by recoil and knockback
function driveTick(q,d,dt){
  q.drv=d?Math.min(1,(q.drv||0)+dt*10):Math.max(0,(q.drv||0)-dt*6);
  if(q.type!=='buggy'&&q.type!=='tank') return;
  const dir=Math.sign(d)*q.facing, tgt=clamp(wind*0.025*q.facing,-0.25,0.25)-dir*(0.6+Math.sin((q.odo||0)*0.42)*0.15);
  let v=q.antV||0; const k=reduceMotion?0.4:1;
  if((q.recoil||0)>(q.rc0||0)+1) v+=9*k; // body jerks back, tip lags forward
  if((q.kickT||0)>(q.kt0||0)) v-=Math.sign(q.kick||0)*q.facing*7*k;
  q.rc0=q.recoil||0; q.kt0=q.kickT||0;
  v+=((tgt-(q.ant||0))*170-v*(reduceMotion?14:3.2))*dt; q.antV=v; q.ant=clamp((q.ant||0)+v*dt,-1,1);
}
function strokeLine(pts){ ctx.beginPath(); pts.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.stroke(); }

// Team flag floating over a vehicle: a short pole with a brass knob and a cloth in the team's red or blue, numbered,
// streaming downwind. The side whose turn it is gets a bouncing marker over it; a wreck's flag hangs limp and faded.
// Drawn FLAG_S times its local units about the foot of the pole, which stands FLAG_UP above the roof; outlines keep their world weight.
const FLAG_S=1.3, FLAG_UP=22;
function drawFlag(q,t){
  const T=TEAM[q.id]||TEAM[0], ink=VEH_INK, dead=!!q.dead, still=reduceMotion||dead;
  const hot=!dead&&q===players[cur]&&(phase==='aim'||phase==='banner');
  ctx.save(); ctx.translate(q.x-q.facing*VEH_BOX[q.type].fx,q.y-VEH_BOX[q.type].top-FLAG_UP+(still?0:Math.sin(t*2+q.id*1.7)*1.6)); ctx.scale(FLAG_S,FLAG_S);
  const ow=OW/FLAG_S, x=0, base=0, top=base-20, dir=wind?Math.sign(wind):-q.facing;
  const W=15, H=10, wave=u=>still?u*u*4:Math.sin(t*7-u*4.5+q.id)*u*2.2, droop=dead?0.75:0;
  const pts=[]; for(let k=0;k<=6;k++){ const u=k/6; pts.push([x+dir*u*W*(1-droop*0.5),top+wave(u)+u*u*droop*H*1.2]); }
  const tail=[x+dir*W*0.78*(1-droop*0.5),top+H*0.5+wave(0.8)+droop*H*0.6];
  const cloth=new Path2D(); pts.forEach((p,k)=>k?cloth.lineTo(p[0],p[1]):cloth.moveTo(p[0],p[1])); cloth.lineTo(...tail);
  for(let k=6;k>=0;k--){ const p=pts[k]; cloth.lineTo(p[0],p[1]+H*(1-droop*0.4)); } cloth.closePath();
  ctx.save(); if(dead) ctx.globalAlpha=0.5;
  ctx.lineJoin='round'; ctx.lineCap='round'; ctx.strokeStyle=ink;
  ctx.lineWidth=1.2+ow*1.4; ctx.beginPath(); ctx.moveTo(x,base); ctx.lineTo(x,top-1); ctx.stroke();
  ctx.lineWidth=ow*1.6; ctx.stroke(cloth); ctx.beginPath(); ctx.arc(x,top-2,2,0,7); ctx.stroke();
  ctx.lineWidth=1.2; ctx.strokeStyle=TONES.steel.mid; ctx.beginPath(); ctx.moveTo(x,base); ctx.lineTo(x,top-1); ctx.stroke();
  const tn=dead?TONES.dead:T;
  ctx.fillStyle=tn.mid; ctx.fill(cloth); ctx.save(); ctx.clip(cloth);
  ctx.fillStyle=tn.hi; ctx.fillRect(x-W-2,top-6,2*W+4,H*0.3+5); ctx.fillStyle=tn.lo; ctx.fillRect(x-W-2,top+H*0.68,2*W+4,H+6); ctx.restore();
  ctx.fillStyle=TONES.brass.mid; ctx.beginPath(); ctx.arc(x,top-2,2,0,7); ctx.fill(); ctx.fillStyle=TONES.brass.hi; ctx.beginPath(); ctx.arc(x-0.6,top-2.6,0.8,0,7); ctx.fill();
  // the player's number on a white disc, so the sides read without colour too
  const cx=x+dir*W*0.4, cy=top+H*0.5+wave(0.4);
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(cx,cy,3.3,0,7); ctx.fill();
  ctx.fillStyle=ink; ctx.font='700 5.6px Fredoka, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(String(q.id+1),cx,cy+0.3);
  ctx.restore();
  if(hot){ const y=top-9-(reduceMotion?0:Math.abs(Math.sin(t*4))*4); ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-5.5,y-8); ctx.lineTo(x+5.5,y-8); ctx.closePath();
    ctx.lineJoin='round'; ctx.strokeStyle=ink; ctx.lineWidth=ow*1.4; ctx.stroke(); ctx.fillStyle=T.mid; ctx.fill(); ctx.fillStyle=T.hi; ctx.beginPath(); ctx.moveTo(x-3.6,y-6.8); ctx.lineTo(x+3.6,y-6.8); ctx.lineTo(x+2.4,y-5.2); ctx.lineTo(x-2.4,y-5.2); ctx.fill(); }
  ctx.restore();
}
