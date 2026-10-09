// Vehicle artwork and animation (suspension, treads, gears, propeller, lamps, antennas, muzzle flash, hit flash) and the team flags, shared by the battlefield, menu previews and results screen
'use strict';

// Each vehicle is a list of parts, painted in order with a die-cast finish (dieCast, below drawVehicle). Parts are in local units,
// facing right, standing on y 9. Detail parts (det: rims, plates, badges) sit flatter, so they cast a shorter shadow.
// Seams (panel gaps) and bolts (rivets) only show where the vehicle is drawn big enough to read them.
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
// a tapering limb along a polyline, smoothed (Chaikin, three passes): its outline, w0 thick at the start and w1 at the end
function limbPts(pts,w0,w1){
  for(let k=0;k<3;k++){ const o=[pts[0]]; for(let i=0;i<pts.length-1;i++){ const a=pts[i],b=pts[i+1];
    o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]); } o.push(pts[pts.length-1]); pts=o; }
  const L=[], R=[];
  pts.forEach((p,i)=>{ const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1, w=(w0+(w1-w0)*i/(pts.length-1))/2;
    L.push([p[0]-dy/l*w,p[1]+dx/l*w]); R.push([p[0]+dy/l*w,p[1]-dx/l*w]); });
  return L.concat(R.reverse());
}
// a Catmull-Rom curve through pts, n samples a span
function curvePts(pts,n=8){ const o=[];
  for(let i=0;i<pts.length-1;i++){ const p0=pts[Math.max(0,i-1)], p1=pts[i], p2=pts[i+1], p3=pts[Math.min(pts.length-1,i+2)];
    for(let k=0;k<n;k++){ const t=k/n, t2=t*t, t3=t2*t;
      o.push([0,1].map(j=>0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3))); } }
  o.push(pts[pts.length-1]); return o; }
// a width profile through keys [u,w] (u 0..1 along a tube), eased between them
const easeProf=keys=>u=>{ for(let i=1;i<keys.length;i++) if(u<=keys[i][0]){ const [a,wa]=keys[i-1], [b,wb]=keys[i], s=(u-a)/(b-a||1); return wa+(wb-wa)*s*s*(3-2*s); } return keys[keys.length-1][1]; };
// a spine from samples [x,y,u,width,depth]: each with its unit tangent t and normal n (+n is the left of travel, so down when the
// spine runs toward +x), its u, half-width w and depth d (+ toward the viewer)
function spineOf(S){ return S.map((p,i)=>{ const a=S[Math.max(0,i-1)], b=S[Math.min(S.length-1,i+1)], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1;
  return {x:p[0],y:p[1],u:p[2],w:p[3]/2,d:p[4]||0,nx:-dy/l,ny:dx/l,tx:dx/l,ty:dy/l}; }); }
// the outline of a spine's samples i0..i1, rounded off at both ends
function outlineOf(sp,i0=0,i1=sp.length-1){ const L=[], R=[];
  for(let i=i0;i<=i1;i++){ const s=sp[i]; L.push([s.x+s.nx*s.w,s.y+s.ny*s.w]); R.push([s.x-s.nx*s.w,s.y-s.ny*s.w]); }
  const e=sp[i1], b=sp[i0]; return L.concat([[e.x+e.tx*e.w*0.9,e.y+e.ty*e.w*0.9]],R.reverse(),[[b.x-b.tx*b.w*0.9,b.y-b.ty*b.w*0.9]]); }
const spAt=(sp,u)=>{ let i=0; while(i<sp.length-1&&sp[i+1].u<u) i++; return sp[i]; }; // the sample at u along a spine
// a body of varying width wf(u) along a smooth curve through pts (u by length along it): its outline and its spine
function tubeOf(pts,wf,n=8){
  const s=curvePts(pts,n), cum=[0]; for(let i=1;i<s.length;i++) cum.push(cum[i-1]+Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]));
  const T=cum[cum.length-1]||1, sp=spineOf(s.map((p,i)=>[p[0],p[1],cum[i]/T,wf(cum[i]/T)]));
  return {out:outlineOf(sp),sp,at:u=>spAt(sp,u)};
}
// a closed smooth outline through pts: corners rounded off, except the indices in sharp, which stay pointed
function smoothP(pts,sharp){ const p=new Path2D(), n=pts.length, S=new Set(sharp||[]), mid=i=>{ const a=pts[i%n], b=pts[(i+1)%n]; return [(a[0]+b[0])/2,(a[1]+b[1])/2]; };
  const m0=mid(n-1); p.moveTo(m0[0],m0[1]);
  for(let i=0;i<n;i++){ const c=pts[i], m=mid(i); if(S.has(i)){ p.lineTo(c[0],c[1]); p.lineTo(m[0],m[1]); } else p.quadraticCurveTo(c[0],c[1],m[0],m[1]); }
  p.closePath(); return p; }
// a curving taper along pts from w0 wide to a point (a horn, a claw, a flame): its outline and the index of its tip
function taperOf(pts,w0,n=4){ const t=tubeOf(pts,u=>w0*(1-u)+0.05,n); return {out:t.out,tip:t.sp.length}; }
// each vehicle's own paint (wreck debris flies off in it)
const PAINT={tank:'olive',buggy:'sun',mortar:'teal',rocket:'ivory',drifter:'wood',oak:'leaf',frog:'frog',skunk:'fur',shrimp:'shrimp',thunderbird:'gold',porcupine:'pfur',beetle:'rhino',croc:'croc',mole:'rust',dragon:'dragon',
  snowmobile:'sorange',salamander:'magma',halftrack:'graph',yacht:'lilac',dozer:'cat'};
// lamp brightness 0..1 from the clock: previews, reduced motion and wrecks hold steady (wrecks draw them dark anyway)
const lampL=(q,f)=>q.preview||reduceMotion||q.dead?1:f;
// a menu picture held still; a gallery card's vehicle drives on the spot (q.roam: menu.js), so it moves like one driving in the match
const posed=q=>q.preview&&!q.roam;
// whip antenna from (x,y): n links of length l, bending most near the tip by angle A (+ = tip forward)
function whipPts(x,y,A,n,l){ const pts=[[x,y]]; for(let k=1;k<=n;k++){ const th=A*Math.pow(k/n,1.5); x+=l*Math.sin(th); y-=l*Math.cos(th); pts.push([x,y]); } return pts; }
// the antenna's lean: q.ant is a spring angle (driveTick) leaning with the wind and the driving, plus a little idle sway
const antA=(q,t)=>posed(q)?-0.1:(q.ant||0)*(reduceMotion?0.35:1)+(reduceMotion||q.dead?0:Math.sin(t*2.3+q.id*2)*0.05*(1+Math.abs(wind)*0.12));

// wheels, tyres, rims and tracks are gnd: they stay on the ground while the body bobs over them
function vehicleParts(q,phi,t){
  if(ART5[q.type]) return art5Parts(q,phi,t); // the fifth wave's (vehicles5.js)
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
  // idle life, still in posed menu pictures: leaves sway, jaws twitch, the throat breathes
  const live=!posed(q)&&!reduceMotion&&!q.dead, sway=(k,ph,a)=>live?Math.sin(t*k+q.id*1.3+ph)*a:0;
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
    // the box is short enough that, lowered flat, its rocket noses stop clear of the cab (its back wall at x 6)
    line([[-4,-9.4],L(9,0.4)],1.9,'steel'); // lifting ram
    for(const v of [-7,-4.25,-1.5]) P.push({p:polyP(turn(hx,hy,phi,[[13,v-1.15],[16,v-1.15],[18.4,v],[16,v+1.15],[13,v+1.15]])),tone:'red',flat:true,ang:phi}); // rocket noses
    P.push({p:polyP(turn(hx,hy,phi,[[0,0],[0,-8.5],[14,-8.5],[14,0]])),tone:'gun',flat:true,ang:phi}); // launcher box
    P.push({p:polyP(turn(hx,hy,phi,[[1.5,-8.5],[4.2,-8.5],[4.2,0],[1.5,0]])),tone:'sun',flat:true,ang:phi,det:true});
    seam(L(1.8,-2.6),L(3.9,-6.4)); seam(L(1.8,-6),L(3.3,-8.3)); seam(L(2.4,-0.2),L(3.9,-2.9)); // hazard stripes
    seam(L(7.4,-8.3),L(7.4,-0.2)); seam(L(10.7,-8.3),L(10.7,-0.2)); bolts([8.4,9.7,11.7,13].map(u=>L(u,-1.2)));
    P.gun={x:L(0,-4.25)[0],y:L(0,-4.25)[1],tx:L(18.4,-4.25)[0],ty:L(18.4,-4.25)[1],phi};
    wheel(-14,3.2,5.8,6); wheel(-3.4,3.2,5.8,6); wheel(12.6,3.2,5.8,6);
  } else if(q.type==='drifter'){
    // airship cart: a long striped, patched envelope on ropes over a plank gondola floating clear of the ground (no wheels: it hovers
    // level, bobbing, see drawVehicle), sandbags, a pusher propeller and a bell-mouthed mine launcher.
    // The balloon bobs, leans downwind and flutters (more in a stiff wind); a wreck's balloon goes slack and flops down beside it, lying flat
    const dd=q.dead?clamp(q.deathT/1.5,0,1):0, still=posed(q)||reduceMotion||q.dead, fl=still?0:1+Math.abs(wind)*0.2;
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
    moveParts(P,new DOMMatrix().translate(0,HOVER_DROP.drifter)); // (the whole airship, nearer the ground)
  } else if(q.type==='oak'){
    // the oak is a trebuchet: an old tree on a timber sled, its crown leaning out over the front, with a rope-lashed limb pivoted
    // in a fork at the back as the throwing arm. Cocked, the arm lies back on a forked rest, its carved spoon holding an acorn; a
    // sack of stones hangs off its short end. When it throws, see oakArm
    const cartWheel=(x,y,r)=>{ P.push({p:circP(x,y,r),tone:'gun',y0:y-r,y1:y+r,gnd:true}); // iron tyre, wooden felloe and spokes, brass hub
      P.push({p:circP(x,y,r*0.8),tone:'wood',y0:y-r*0.8,y1:y+r*0.8,gnd:true,det:true,rim:{x,y,r:r*0.8,n:8,rot:roll/r}});
      P.push({p:circP(x,y,r*0.24),tone:'brass',y0:y-r*0.24,y1:y+r*0.24,gnd:true,det:true}); };
    // a leafy mass: n round bumps set round an ellipse, each bulging out about b, so it keeps one outline
    const scallop=(cx,cy,rx,ry,n,b,ph=0)=>{ const p=new Path2D();
      for(let i=0;i<=n;i++){ const a=ph+i/n*2*Math.PI, x=cx+Math.cos(a)*rx, y=cy+Math.sin(a)*ry;
        if(!i){ p.moveTo(x,y); continue; }
        const m=ph+(i-0.5)/n*2*Math.PI, k=b*(1+0.35*Math.sin(i*2.7+ph*5)); p.quadraticCurveTo(cx+Math.cos(m)*(rx+2*k),cy+Math.sin(m)*(ry+2*k),x,y); }
      p.closePath(); return p; };
    const A=oakArm(q,phi), [ax,ay]=OAK_PV;
    const lw=sway(1.1,0,0.5)+A.shake, bx=18.6+sway(1.7,1,0.5); // the crown sways (and shudders as the arm hits its stop), the lantern swings
    part(scallop(7+lw*0.6,-37,14.6,8.4,11,1.5,0.3),'leafdk',-47.8,-26.2); // back of the crown, in shade
    // the sled: a heavy beam with its sawn end at the front, on iron-shod wheels
    part(rrP(-23,-6.4,46,5.6,1.6),'wood',-6.4,-0.8,{side:true}); seam([-22.6,-3.6],[22.6,-3.6]); bolts([-20,-15,-5,5,15,20].map(x=>[x,-5]));
    part(ellP(22.6,-3.6,1.8,2.9),'wood',-6.5,-0.7,{det:true}); part(ellP(22.6,-3.6,0.9,1.5),'acorn',-5.1,-2.1,{det:true});
    cartWheel(-13,2.6,6.4); cartWheel(13,2.6,6.4);
    // the arm's rest at the back: a forked stick lashed to the beam
    line([[-21,-6.4],[-21.4,-14.4]],1.5,'bark'); line([[-21.4,-14],[-23.4,-16.6]],1,'bark'); line([[-21.4,-14],[-19.8,-16.8]],1,'bark');
    part(rrP(-22.5,-9.6,2.4,1.4,0.4),'canvas',-9.6,-8.2,{det:true});
    // the gnarled trunk, leaning forward, and the short back limb whose fork holds the arm's axle
    shape(limbPts([[-8,-5],[-8.6,-13],[-7,-21],[-2,-27],[4,-31]],10,4.2),'bark',{side:true,gl:[-12,-12]});
    shape(limbPts([[-8.4,-17],[-10.6,-21.4],[-12,-26]],4.8,2.6),'bark');
    seam([-10.6,-7],[-11,-13],[-9.6,-19]); seam([-5.6,-8],[-5.2,-14],[-3.8,-19.4]); part(ellP(-5.4,-11.6,0.9,1.3),'ink',-12.9,-10.3,{det:true});
    line([[-12.6,-6],[-16,-5.6],[-18,-2.6]],1.5,'bark'); line([[-4,-6],[-0.4,-5.6],[1.2,-2.6]],1.2,'bark'); line([[-8.4,-6],[-9,-2.8]],1,'bark'); // roots over the beam
    // the ratchet quadrant round the axle, and its brass pin set at the release (it moves round as the Treebuchet aims)
    const quad=new Path2D(); quad.arc(ax,ay,6.6,OAK_COCK-0.12,OAK_STOP+0.12); quad.arc(ax,ay,4.6,OAK_STOP+0.12,OAK_COCK-0.12,true); quad.closePath();
    part(quad,'gun',ay-6.6,ay+6.6,{det:true});
    const pin=[ax+Math.cos(A.rel)*5.6,ay+Math.sin(A.rel)*5.6]; part(circP(pin[0],pin[1],1),'brass',pin[1]-1,pin[1]+1,{det:true});
    // the lantern's branch, out under the front of the crown
    line([[1,-28.6],[9,-28.8],[15,-28],[18.4,-27]],1.3,'bark');
    // front of the crown, lit, with lighter leaf clumps and acorns hanging under it
    const F=scallop(6+lw,-35.4,12,7.2,10,1.4,0.9); part(F,'leaf',-44.6,-26.4,{side:true,gl:[-0.6,-41]});
    for(const [x,y,r] of [[0,-37.6,3.2],[8,-40.4,3.6],[14,-35.6,2.8]]) part(scallop(x+lw,y,r,r*0.62,5,0.55,0.4),'leaflt',y-r,y+r*0.7,{det:true,clip:F});
    for(const [x,y] of [[1.4,-28],[11.6,-28.4]]){ const X=x+lw; part(ellP(X,y+2,1.5,2),'acorn',y,y+4,{det:true}); part(ellP(X,y+0.5,1.9,1.1),'bark',y-0.6,y+1.6,{det:true}); }
    line([[18.4,-27],[bx,-24.6]],0.5,'gun',{ow:1.1}); // the lantern on its chain
    part(rrP(bx-1.2,-24.8,2.4,1,0.3),'brass',-24.8,-23.8); lamp(bx,-22.3,1.5,lampL(q,0.8+0.2*Math.sin(t*2.6+q.id))); part(rrP(bx-1.1,-21,2.2,1,0.3),'brass',-21,-20);
    // the counterweight: a sack of stones on a rope from the arm's short end, always hanging straight down
    const ca=Math.cos(A.a), sa=Math.sin(A.a), sx=ax-ca*5.2, sy=ay-sa*5.2;
    line([[sx,sy],[sx,sy+2.6]],0.6,'canvas',{ow:1}); part(ellP(sx,sy+4.6,2.3,2.5),'canvas',sy+2.1,sy+7.1); P.push({seam:[[sx-1.2,sy+3],[sx,sy+3.6],[sx+1.2,sy+3]]});
    // the arm, in its own frame turned by A.a: the bough, rope lashings, an iron band on the short end, and the carved spoon
    // near its tip, opening toward +v (the way the tip swings), so at the release it faces the aim
    const R=at(ax,ay,A.a), seg=(s0,s1,w,tone,r)=>P.push({p:segP(ax,ay,A.a,s0,s1,w,0,r),tone,flat:true,ang:A.a});
    seg(-5.8,20.6,3.8,'bark',1.8); seg(-5.8,-3.8,4.4,'gun',0.6); seg(-1.4,1.6,4.6,'canvas',0.6); seg(7.6,9.2,4.3,'canvas',0.5);
    const cup=new Path2D(); cup.moveTo(15.8,5.6); cup.bezierCurveTo(15.8,1.2,17.8,0.2,19.5,0.2); cup.bezierCurveTo(21.2,0.2,23.2,1.2,23.2,5.6); cup.closePath();
    const cupT=moved(cup,R); P.push({p:cupT,tone:'wood',flat:true,ang:A.a}); P.push({p:moved(rrP(15,2.4,9,1.4,0.4),R),tone:'gun',flat:true,ang:A.a,det:true,clip:cupT}); // iron band
    P.push({p:moved(ellP(19.5,5.6,3.9,1.1),R),tone:'wood',flat:true,ang:A.a}); P.push({p:moved(ellP(19.5,5.6,2.9,0.6),R),tone:'seed',flat:true,ang:A.a,det:true}); // its rim and dark hollow
    if(A.nut>0){ const k=A.nut, [nu,nv]=OAK_NUT; // the acorn in the spoon, cap outward (a new one grows in after each throw)
      P.push({p:moved(ellP(nu,nv-2.6*(1-k),2.2*k,2.6*k),R),tone:'acorn',flat:true,ang:A.a,det:true});
      P.push({p:moved(ellP(nu,nv+1.9*k-2.6*(1-k),2.5*k,1.3*k),R),tone:'bark',flat:true,ang:A.a,det:true}); }
    P.push({p:gearP(ax,ay,3.4,9,A.a),tone:'brass',y0:ay-3.4,y1:ay+3.4}); part(circP(ax,ay,1.2),'gun',ay-1.2,ay+1.2,{det:true}); // the axle's ratchet turns with the arm
    // the shell leaves from the acorn's place in the spoon at the release, along the aim. The aim dial rings that point, not the
    // axle: the shooting line starts there, so the dial's knob always sits on it (dial: its centre and reach, gunPivot). The point
    // swings round the axle as the Treebuchet aims, and the dial goes with it
    const [tx,ty]=turn(ax,ay,A.rel,[OAK_NUT])[0]; P.gun={x:ax,y:ay,tx,ty,phi,dial:{x:tx,y:ty,len:15}}; // (len: the old Oak's bough, so its ring is as big as before)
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
    // a goggle over the bulging eye: strap round the head, brass rim, a gold eye whose slot pupil looks along the aim, a glint on the glass
    fline([[7,-14.6],[2,-14.6],[-2,-14.2],[-5.8,-12.4]],1.5,'leather');
    const ex=10, ey=-15.2, er=3.5, px=ex+Math.cos(phi)*er*0.24, py=ey+Math.sin(phi)*er*0.24;
    fpart(circP(ex-0.3,ey+0.6,er+1),'frog',ey+0.6-er-1,ey+0.6+er+1);
    fpart(circP(ex,ey,er),'brass',ey-er,ey+er); fpart(circP(ex,ey,er*0.74),'sun',ey-er*0.74,ey+er*0.74,{det:true});
    fpart(ellP(px,py,er*0.4,er*0.22),'ink',py-1,py+1,{det:true});
    fpart(circP(ex-er*0.32,ey-er*0.34,er*0.17),'ivory',ey-er*0.5,ey-er*0.2,{det:true});
    aimAt(5*K,fy(-7),12*K);
  } else if(q.type==='skunk'){
    // a chubby skunk in a studded leather collar with a brass bell. Its big fluffy tail arches up over its back and is the gun: it
    // swings with the aim, and the stink leaves its tip. Its legs trot as it drives
    const trot=ph=>Math.sin(roll*0.3+ph)*1.5; // a leg's swing, by the distance driven
    const leg=(x,ph,tone)=>{ const s=trot(ph), p=new Path2D(); p.moveTo(x-2.6,1); p.lineTo(x+2.6,1); p.lineTo(x+2.2+s*0.6,6.4);
      p.bezierCurveTo(x+4.4+s,6.6,x+4.4+s,9.2,x+2+s,9.2); p.lineTo(x-1.8+s,9.2); p.bezierCurveTo(x-3+s,9.2,x-3+s,7,x-2.2+s*0.6,6.4); p.closePath();
      part(p,tone,1,9.2,{gnd:true}); };
    leg(-8.6,Math.PI,'furdk'); leg(9.6,0,'furdk'); leg(-12.8,0,'fur'); leg(5.2,Math.PI,'fur'); // far legs, then near, under the body
    const B=ellP(-1.5,-2.8,15.2,9.6); part(B,'fur',-12.4,6.8,{side:true,gl:[-12.6,-9.6]}); // body
    part(ellR(-2.4,-10.8,13.4,3.3,0.05),'stripe',-14,-7.4,{det:true,clip:B}); // the white stripe down its back
    part(ellR(10.6,-11.6,2.3,3,-0.35),'fur',-14.6,-8.6); part(ellR(10.7,-11.9,1,1.6,-0.35),'pink',-13.5,-10.3,{det:true}); // ear
    // head: a round crown tapering to a pointed snout, a white blaze down the middle, pink nose, bright eye
    const hd=new Path2D(); hd.moveTo(7.4,-9.6); hd.bezierCurveTo(8.8,-12.8,13.4,-13,15.6,-10.6); hd.bezierCurveTo(17.4,-8.6,19.6,-6.4,21.4,-4.8);
    hd.bezierCurveTo(22.6,-3.6,21.6,-1.8,19.6,-1.6); hd.bezierCurveTo(17,-1.3,15.6,0.6,12.6,0.8); hd.bezierCurveTo(10.2,1,8.2,0.2,7.2,-1.4); hd.closePath();
    part(hd,'fur',-12.4,1,{side:true,gl:[9.8,-11.4]});
    part(ellR(15,-8.8,6.2,1.35,0.62),'stripe',-12.6,-4.6,{det:true,clip:hd});
    const bh=new Path2D(); bh.addPath(B); bh.addPath(hd);
    part(polyP([[6.4,-11.4],[9.4,-12.2],[10.8,1.2],[7.4,2]]),'leather',-12.2,2,{det:true,clip:bh}); // collar
    bolts([[8,-8.6],[8.6,-4.6],[9.1,-0.8]]);
    part(circP(9.6,3.4,2.3),'brass',1.1,5.7); seam([8.2,3.9],[11,3.9]); part(circP(9.6,4.8,0.55),'ink',4.3,5.3,{det:true}); // bell
    part(circP(21.3,-3.9,1.35),'pink',-5.3,-2.5); // nose
    part(ellP(15.8,-6.5,1.1,1.35),'ink',-7.9,-5.2,{det:true}); part(circP(15.5,-7,0.42),'ivory',-7.4,-6.6,{det:true});
    // the tail: a plume swept back and up off the rump, round over the back and out along the aim; thin at the root, fluffy toward
    // the tip, a white stripe down its middle. Its tip is the muzzle
    const C=[-9+sway(1.4,0.5,0.4),-22.5], dx=Math.cos(phi), dy=Math.sin(phi), T=[C[0]+dx*14,C[1]+dy*14];
    const b0=[-14,-3.6], c1=[-26,-13], c2=[C[0]-dx*9,C[1]-dy*9], N=20, bez=(s,k)=>{ const u=1-s; return u*u*u*b0[k]+3*u*u*s*c1[k]+3*u*s*s*c2[k]+s*s*s*T[k]; };
    const plume=(rk,s0)=>{ const L=[], R=[]; let nx=0, ny=0, re=0;
      for(let i=0;i<=N;i++){ const s=s0+(1-s0)*i/N, x=bez(s,0), y=bez(s,1), e=0.002, tx=bez(Math.min(1,s+e),0)-bez(Math.max(0,s-e),0), ty=bez(Math.min(1,s+e),1)-bez(Math.max(0,s-e),1), l=Math.hypot(tx,ty)||1;
        nx=-ty/l; ny=tx/l; re=(3.6+3.8*clamp(s/0.75,0,1)**0.7)*(1+0.09*Math.sin(s*38+1))*rk; L.push([x+nx*re,y+ny*re]); R.push([x-nx*re,y-ny*re]); }
      const p=new Path2D(); L.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));
      const a=Math.atan2(ny,nx); p.arc(T[0],T[1],re,a,a-Math.PI,true); // round tip
      for(let i=R.length-1;i>=0;i--) p.lineTo(R[i][0],R[i][1]); p.closePath(); return p; };
    const tl=plume(1,0), ty0=Math.min(C[1],T[1])-8; part(tl,'fur',ty0,-2,{side:true});
    part(plume(0.36,0.12),'stripe',ty0,-2,{det:true,clip:tl});
    P.gun={x:C[0],y:C[1],tx:T[0],ty:T[1],phi};
  } else if(q.type==='shrimp'){
    // a pink pistol shrimp in a water-filled brass diving helmet, walking on thin legs, its tail fanned out behind it on the ground and
    // its antennae poking out of the helmet's top. The one giant claw is its gun: it points along the aim, the snapping finger on top
    const walk=k=>Math.sin(roll*0.5+k*2.1)*1.3;
    const hx=13.4, hy=-13; // the helmet's faceplate, as first drawn
    // the helmet is drawn HK of that size, shrunk about its middle (ax, ay), with the collar moved up under it as a short neck
    const HK=0.5, ax=hx-0.4, ay=hy-0.6, X=x=>ax+(x-ax)*HK, Y=y=>ay+(y-ay)*HK;
    for(const [a,b] of [[[-6,-30],[-17,-29]],[[-2,-27],[-12,-24]]]) line([[X(hx-1),Y(hy-6.4)],[X(hx-3),Y(hy-12)],a,b],0.65,'shrimp',{ow:1.2}); // antennae
    for(const x of [-3.6,0.6,4.8]) line([[x,-2.6],[x-1.6,3.2],[x-0.8+walk(x),9]],1.05,'shrimp',{gnd:true}); // far legs
    shape([[-17.2,1.4],[-25.2,4.6],[-26,8.2],[-22.6,9.2],[-18.8,8.8],[-15.4,5.6]],'shrimp',{gnd:true}); // tail fan
    seam([-17,3],[-24,7.8]); seam([-16.6,4.4],[-20.4,8.8]);
    part(segP(8.6,0,0.35,0,9,2.4),'shrimp',-0.4,4); part(ellR(16.6,3.6,2.6,1.6,0.35),'shrimp',1.8,5.4); // the small claw, low and behind
    for(const [x,y,a,b,r] of [[-16.2,0.6,3.4,3.7,0.9],[-13.2,-3.4,4.2,4.5,0.6],[-9,-6.4,4.8,5.3,0.3],[-3.8,-7.8,5.4,5.8,0.1]]) // the tail's segments, back to front
      part(ellR(x,y,a,b,r),'shrimp',y-b,y+b,{side:true});
    const cp=ellR(4.6,-6.2,9.6,6.6,-0.05); part(cp,'shrimp',-12.8,0.4,{side:true,gl:[-1.6,-11.6]}); // carapace
    seam([-1,-12],[0.4,-0.6]);
    for(const x of [-1.6,2.6,6.8]) line([[x,-1.6],[x+1.8,3.6],[x+0.6+walk(x+9),9]],1.15,'shrimp',{gnd:true}); // near legs
    // the helmet: brass bonnet and collar, a round glass port full of water with an eye and bubbles in it, rivets round the port
    part(rrP(X(5.6),Y(hy+7.6)-0.6,13.6*HK,3.2,1.2),'brass',Y(hy+7.6)-0.6,Y(hy+7.6)+2.6); // collar
    part(rrP(X(hx-3),Y(hy-9.8),3.4*HK,2.4*HK,0.6*HK),'brass',Y(hy-9.8),Y(hy-7.4)); // antenna fitting on top
    part(circP(X(hx-0.4),Y(hy-0.6),8.2*HK),'brass',Y(hy-8.8),Y(hy+7.6),{side:true,gl:[X(hx-6.2),Y(hy-6)]});
    const port=circP(X(hx+0.9),Y(hy+0.2),5.7*HK); part(port,'glass',Y(hy-5.5),Y(hy+5.9),{det:true});
    const wl=sway(2.2,0,0.5)*HK; part(polyP([[X(hx-5),Y(hy-0.6)+wl],[X(hx+7),Y(hy-1.2)-wl],[X(hx+7),Y(hy+6)],[X(hx-5),Y(hy+6)]]),'water',Y(hy-1.6),Y(hy+5.2),{det:true,clip:port});
    part(circP(X(hx+0.6),Y(hy+0.4),1.5*HK),'ink',Y(hy-1.1),Y(hy+1.9),{det:true}); part(circP(X(hx+0.2),Y(hy-0.1),0.5*HK),'ivory',Y(hy-0.6),Y(hy+0.4),{det:true}); // its eye
    const bu=live?(t*0.9+q.id*0.3)%1:0.4; for(const [bx,k] of [[hx+3,0],[hx+1.6,0.5]]){ const f=(bu+k)%1; part(circP(X(bx+Math.sin(f*9)*0.4),Y(hy+4-f*7),(0.45+f*0.25)*HK),'ivory',Y(hy-4),Y(hy+4),{det:true,clip:port}); }
    bolts([0,1,2,3,4,5].map(i=>[X(hx+0.9+Math.cos(i*Math.PI/3+0.3)*6.8),Y(hy+0.2+Math.sin(i*Math.PI/3+0.3)*6.8)]));
    // the giant claw, drawn in its own frame along the aim: the arm with a brass band at the wrist, a fat palm, the fixed finger under
    // it and the big snapping finger hinged on top, cocked a little open
    const gx=7.4, gy=-2.4, M=at(gx,gy,phi), cl=(p,tone)=>P.push({p:moved(p,M),tone,flat:true,ang:phi});
    cl(rrP(-1,-1.9,10,3.8,1.6),'shrimp'); // arm
    cl(polyP([[17,1],[25,2.4],[26.2,3.8],[24.6,4.6],[17,5.4]]),'shrimp'); // fixed finger
    cl(ellP(13.4,0.8,7.6,5.2),'shrimp'); // palm
    cl(polyP([[11.4,-3.2],[19,-5.4],[24.6,-3.8],[26,-1.6],[24.4,-0.8],[18.6,-1.2],[11.8,0]]),'shrimp'); // snapping finger
    cl(rrP(6.6,-3.4,1.8,6.8,0.6),'brass'); // wrist band
    P.push({seam:turn(gx,gy,phi,[[12,-0.4],[18.6,-1]])});
    P.gun={x:gx,y:gy,tx:gx+Math.cos(phi)*26,ty:gy+Math.sin(phi)*26,phi};
  } else if(q.type==='thunderbird'){
    // the Phoenix (its id is still thunderbird): a lean gold phoenix in brass goggles and a leather chest harness, hovering on its own
    // wingbeats, with a crest of flame, flame-tipped wings, and three dark red ribbon streamers riding travelling waves off its tail
    // as the Dragon's body does, a glowing lantern feather at each tip. It is drawn in the Dragon's cel finish (dcCel), in a brown
    // ink. Each wing has three bones (arm, forearm, hand), the outer ones a beat behind, so it whips through each beat, its feathers
    // fanning open on the downbeat and folding on the upbeat; the beats (q.flap, driveTick) are slow while it waits, quicker on its
    // turn and quicker again as it moves, and one big downbeat fires. Its small hooked beak is the gun: it points along the aim and
    // opens to fire (gaping a little as the shot charges). The streamers droop in still air, stream out flatter in wind and snap
    // back as it fires; lightning arcs off its body every so often (dcZap). Previews, reduced motion and wrecks hold one pose,
    // one steady arc off its back. A wreck doesn't roll over (wreckRoll): it settles, wings folded back, its streamers coiling round it
    const dead=!!q.dead, still=posed(q)||reduceMotion||dead, rk=clamp((q.recoil||0)/6,0,1), ph=q.flap||0, w=q.preview?0:wind;
    const mine=!still&&q===players[cur], chg=mine&&charging?power/100:-1; // the shot charging, 0..1 (-1: not)
    const ed=dead?(x=>x*x*(3-2*x))(clamp((q.deathT||0)/0.8,0,1)):0; // how far a wreck has settled
    const cel=(p,tone,y0,y1,o)=>{ part(p,tone,y0,y1,Object.assign({cel:true,ink:'#3a1208',shade:'rgba(90,20,0,.34)'},o)); return p; };
    const smooth=(pts,tone,o,sharp)=>{ const [a,b]=yb(pts); return cel(smoothP(pts,sharp),tone,a,b,o); };
    const taper=(pts,w0,tone,o)=>{ const k=taperOf(pts,w0); return smooth(k.out,tone,o,[k.tip]); };
    const flat=(pts,wd,tone,o)=>line(pts,wd,tone,Object.assign({ow:0},o));
    const nrm=a=>[-Math.sin(a),Math.cos(a)], dir=a=>[Math.cos(a),Math.sin(a)], add=(p,v,s)=>[p[0]+v[0]*s,p[1]+v[1]*s];
    const lerp=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
    const ell=(x,y,a,b,r=0,n=14)=>{ const c=Math.cos(r), s=Math.sin(r); return Array.from({length:n},(_,i)=>{ const th=i/n*2*Math.PI, u=Math.cos(th)*a, v=Math.sin(th)*b; return [x+u*c-v*s,y+u*s+v*c]; }); };
    // the beat: the body rises and falls with it (the head a fifth as much), the feathers fan open on the downbeat
    const open=still?0.55:0.5-0.5*Math.cos(ph), oy=still?0:Math.cos(ph)*0.9, hx=11.6, hy=-16.4+oy*0.2, wv=still?0:ph*0.5+t*0.9;
    const U=p=>0.42+0.78*(1+Math.abs(w)*0.03)*Math.sin(p);
    // how far each bone of a wing is raised past straight back: the outer ones follow the shoulder a beat later (lag), so the wing
    // whips through; firing, one big downbeat; held still, raised and curving up to the tip; a wreck's fold back
    const wingUps=(lag,off=0)=>{ let u=still?[0.8,1,1.2]:[U(ph-off),U(ph-off-lag)*1.05,U(ph-off-2*lag)*1.15];
      if(!still) u=u.map(x=>x-rk*(x+0.45));
      if(dead) u=u.map((x,i)=>x+([-0.3,-0.12,0.02][i]-x)*ed);
      return u; };
    // a wing's bones from the shoulder (sx,sy), k its size: the joints J and each bone's angle A; a point and the angle at s (0..1)
    // along them, the angle eased across each joint
    const bones=(sx,sy,ups,k)=>{ const L=[8,8.6,9.6], J=[[sx,sy]], A=[];
      for(let i=0;i<3;i++){ const a=Math.PI+ups[i]; A.push(a); J.push(add(J[i],dir(a),L[i]*k)); }
      return {J,A,k}; };
    const along=(B,s)=>{ const f=clamp(s,0,1)*3, i=Math.min(2,Math.floor(f)); return lerp(B.J[i],B.J[i+1],f-i); };
    const angAt=(B,s)=>{ const f=clamp(s,0,1)*3-0.5, i=clamp(Math.floor(f),0,1), g=clamp(f-i,0,1); return B.A[i]+(B.A[i+1]-B.A[i])*g*g*(3-2*g); };
    // a feather from root r along angle a, l long and wd wide, rounded to a point
    const feather=(r,a,l,wd)=>{ const d=dir(a), n=nrm(a); return [add(r,n,wd*0.45),add(add(r,d,l*0.55),n,wd*0.5),add(r,d,l),add(add(r,d,l*0.55),n,-wd*0.5),add(r,n,-wd*0.45)]; };
    // a feathered wing: secondaries hanging off the arm, primaries fanning off the hand, then the coverts over their roots and a lit
    // band along the leading edge (+n, the top as it beats back)
    const wing=(B,T)=>{ const {J,A,k}=B, sp=0.45+0.75*open;
      for(let j=0;j<5;j++){ const s=0.12+j*0.15, a=angAt(B,s)-(1.3-j*0.12)*(0.85+0.15*sp); smooth(feather(along(B,s),a,(8.4-j*0.3)*k,4.2*k),T.sec,{},[2]); }
      for(let i=4;i>=0;i--){ const r=lerp(J[2],J[3],0.92-i*0.19), a=A[2]-(0.06+i*0.21)*sp; smooth(feather(r,a,(13.4-i*1.2)*k,3.8*k),T.prim,{},[2]); }
      const top=[], bot=[]; for(let i=0;i<=9;i++){ const s=i/9, p=along(B,s), n=nrm(angAt(B,s)); top.push(add(p,n,(2.8-1.3*s)*k)); bot.push(add(p,n,-(2.6-1*s)*k)); }
      const cov=smooth([...top,add(J[3],dir(A[2]),1.4*k),...bot.reverse()],T.cov);
      if(T.lt){ const lt=[]; for(let i=0;i<=9;i++){ const s=i/9, p=along(B,s), n=nrm(angAt(B,s)); lt.push(add(p,n,(3-1.3*s)*k)); }
        for(let i=9;i>=0;i--){ const s=i/9, p=along(B,s), n=nrm(angAt(B,s)); lt.push(add(p,n,(1-0.5*s)*k)); }
        smooth(lt,T.lt,{det:true,clip:cov}); }
      return B; };
    // a flame from (x,y) toward (ax,ay), h long, its tip curling back, flickering on its own (i), as the Dragon's do
    const flame=(x,y,ax,ay,h,i)=>{ h*=dead?1-0.55*ed:still?1:1+0.18*Math.sin(t*9+i*1.7+q.id); const l=Math.hypot(ax,ay), ux=ax/l, uy=ay/l, nx=-uy, ny=ux;
      smooth([[x-nx*h*0.36,y-ny*h*0.36],[x+ux*h*0.5-nx*h*0.3,y+uy*h*0.5-ny*h*0.3],[x+ux*h-nx*h*0.5+ux*0.4,y+uy*h-ny*h*0.5],[x+ux*h*0.6+nx*h*0.1,y+uy*h*0.6+ny*h*0.1],[x+nx*h*0.36,y+ny*h*0.36]],'flame',{det:true},[2]); };
    // a leg tucked up under it: a feathered thigh, a yellow shank and pale talons
    const leg=(x,y,thigh)=>{ smooth(ell(x,y,3,4,0.2,10),thigh); taper([[x+0.4,y+2.6],[x+0.7,y+5.4]],1.6,'sun');
      for(const [a,b] of [[-1.6,1.2],[0.2,1.8],[1.8,1.2]]) taper([[x+0.7,y+5.2],[x+0.7+a,y+5.2+b]],0.9,'dhorndk',{det:true}); };
    // a streamer from (x0,y0), len long, its wave off by off: a tapering ribbon along a spine that rolls back in travelling waves,
    // ending in a lantern feather, a teardrop with a glowing heart (dark on a wreck)
    const streamer=(x0,y0,len,off)=>{ const N=9, sp=[];
      for(let i=0;i<=N;i++){ const f=i/N, amp=(0.4+4*f)*(1-0.65*rk), droop=f*f*(still?3.4:2-Math.min(1.8,Math.abs(w)*0.2));
        let x=x0-f*len*(1+0.1*rk), y=y0+droop+(still?Math.sin(i*0.85+off)*amp*0.5:amp*Math.sin(i*0.85-wv+off));
        if(dead){ const e=(z=>z*z*(3-2*z))(clamp(ed*1.6-f*0.6,0,1)), th=Math.PI*0.6+f*2*Math.PI*1.2, R=11-5*f; x+=(-3+R*Math.cos(th)-x)*e; y+=(5+R*0.35*Math.sin(th)-y)*e; } // coiling round it
        sp.push([x,y]); }
      const T=tubeOf(sp,easeProf([[0,3.6],[0.12,2.6],[0.8,2.4],[1,1.8]]),6), e=T.sp[T.sp.length-1], a=Math.atan2(e.ty,e.tx), d=dir(a), n=nrm(a), L=7.4, W=5, c=[e.x,e.y];
      smooth(T.out,'dragondk');
      smooth([add(c,n,0.7),add(add(c,d,L*0.4),n,W/2),add(add(c,d,L*0.85),n,W*0.3),add(c,d,L),add(add(c,d,L*0.85),n,-W*0.3),add(add(c,d,L*0.4),n,-W/2),add(c,n,-0.7)],'tbfar',{},[3]);
      const m=add(c,d,L*0.5), r=W*0.27;
      if(dead) cel(circP(m[0],m[1],r),'golddk',m[1]-r,m[1]+r,{det:true}); else P.push({p:circP(m[0],m[1],r),tone:'lamp',y0:m[1]-r,y1:m[1]+r,lamp:{x:m[0],y:m[1],r,L:1}}); };
    // the two far streamers and the far wing (a beat behind, in shade), the tail fan, the near streamer and the far leg
    streamer(-8,-7.4+oy,27,1); streamer(-8,-6.5+oy,30.5,2.2);
    wing(bones(1.6,-13.6+oy,wingUps(0.45,0.3),0.86),{prim:'dragondk',sec:'tbfar',cov:'golddk'});
    for(const i of [-1,1,0]) smooth(feather([-8,-5.8+oy],Math.PI+0.2+i*0.18+(still?0:0.08*Math.sin(ph-1.2)),11-Math.abs(i),4),'dragon',{},[2]);
    streamer(-8,-5.6+oy,34,0);
    leg(-3.4,-1.4+oy,'tbfar');
    // the body, a smooth tube from the tail's root up through the shoulders into the neck, its cream-gold breast (the Dragon's belly
    // colour) and the harness with its buckle
    const B=smooth(tubeOf([[-10,-5.6],[-4,-6.8],[2,-8.6],[6.6,-11.4],[9.4,-14.6]].map(([x,y])=>[x,y+oy]),easeProf([[0,4.6],[0.3,10.6],[0.65,9.9],[1,8]])).out,'gold');
    smooth(ell(5.4,-7.4+oy,5,5,-0.3),'dbelly',{det:true,clip:B});
    for(const [x,y] of [[4.4,-7.4],[6.8,-8.6],[5.8,-5.2]]) flat([[x-1.1,y+oy-0.6],[x,y+oy+0.3],[x+1.1,y+oy-0.6]],0.3,'dbelt'); // (lines don't clip: kept inside the chest)
    smooth([[0.4,-15.6+oy],[3.8,-15.4+oy],[1.8,2+oy],[-1.8,2+oy]],'leather',{det:true,clip:B});
    cel(rrP(0,-9+oy,3.6,3.4,0.8),'brass',-9+oy,-5.6+oy,{det:true}); cel(rrP(1.1,-8+oy,1.4,1.3,0.3),'leather',-8+oy,-6.7+oy,{det:true});
    // the head: a crest of flame, a pale cheek, goggles on a strap (the pupil looks along the aim; a wreck's lens is cracked)
    for(let i=0;i<4;i++) flame(hx-3.2,hy-2.6+i*1.3,-1,-0.55+i*0.3,6.6-i*0.9,30+i);
    const H=smooth(ell(hx,hy,5.2,5,0,14),'gold');
    smooth(ell(hx+1.2,hy+2,3.6,2.6,0,10),'dbelly',{det:true,clip:H});
    { const gx=hx+1.4, gy=hy-1.2, gr=2.5;
      flat([[hx-5,hy-1.4],[gx-gr*0.9,gy-0.3]],gr*0.45,'leather');
      cel(circP(gx,gy,gr),'brass',gy-gr,gy+gr); cel(circP(gx,gy,gr*0.68),'glass',gy-gr*0.68,gy+gr*0.68,{det:true});
      if(dead) flat([[gx-1.2,gy-1],[gx-0.2,gy+0.1],[gx+0.4,gy-0.4],[gx+1.2,gy+1]],0.32,'rubber');
      else cel(circP(gx+Math.cos(phi)*0.6,gy+Math.sin(phi)*0.6,gr*0.32),'ink',gy-gr,gy+gr,{det:true});
      cel(circP(gx-gr*0.3,gy-gr*0.34,gr*0.18),'ivory',gy-gr,gy,{det:true}); }
    // the beak, in its own frame along the aim (half size): the hooked upper bill and the lower one hinged at the gape, opening to
    // fire with a red mouth showing inside
    { const op=still?0.04:Math.max(rk*0.75,chg>=0?0.12+0.3*chg:0.04), bx=hx+4.4, by=hy+0.9, s=0.5;
      const M=at(bx,by,phi).scale(s), M2=M.translate(-1.6,0.7).rotate(op*180/Math.PI).translate(1.6,-0.7);
      const jw=(pts,m,tone,sharp)=>smooth(pts.map(([x,y])=>{ const p=m.transformPoint({x,y}); return [p.x,p.y]; }),tone,{},sharp);
      if(op>0.08) P.push({p:moved(polyP([[-1.6,0.7],[6.6,1],turn(-1.6,0.7,op,[[9.8,-0.1]])[0]]),M),tone:'red',flat:true,ang:phi});
      jw([[-2.4,0.6],[3,0.5],[6,1],[5.2,2.4],[1.6,2.8],[-2.4,2.4]],M2,'dhorndk',[2]);
      jw([[-2.8,-2.6],[2.4,-2.9],[6.2,-2],[8.8,0.4],[8.4,2.8],[6.8,1.2],[3,0.5],[-2.8,0.9]],M,'dhorn',[4]);
      P.gun={x:bx,y:by,tx:bx+Math.cos(phi)*9*s,ty:by+Math.sin(phi)*9*s,phi}; }
    // the near leg and the near wing over everything, and embers drifting off the wingtip and crest
    leg(2.4,-1+oy,'gold');
    const N=wing(bones(-1,-12.4+oy,wingUps(0.45),1),{prim:'dragon',sec:'flame',cov:'gold',lt:'goldlt'});
    if(!still) for(let k=0;k<3;k++){ const s=(t*0.7+k*0.33+q.id*0.2)%1, [x,y]=k<2?add(N.J[3],[-s*6,-s*5],1):[hx-6-s*5,hy-4-s*7]; if(s<0.8) flame(x,y,-0.3,-1,2.2*(1-s),50+k); }
    // lightning arcing off its body: a jagged arc from a point on it out into the air, with a fork or two off it (dcZap draws it: a
    // white-hot core in a gold glow, no ink). Its big kinks hold for its life while the fine ones crawl, re-struck 30 times a second;
    // it strikes out in a blink, then flickers away (s: 0..1 through its life). Three staggered, quicker in wind
    // (q.bare: none, for measuring how high the bird itself reaches: artTopsAt)
    const jag=(a,b,seed,fine,r)=>{ let pts=[a,b], d=Math.hypot(b[0]-a[0],b[1]-a[1])*r; // midpoint displacement, four levels
      for(let lv=0;lv<4;lv++){ const o=[pts[0]], sd=lv<2?seed:seed*7+fine;
        for(let i=1;i<pts.length;i++){ const u=pts[i-1], v=pts[i], ex=v[0]-u[0], ey=v[1]-u[1], l=Math.hypot(ex,ey)||1, j=(sHash(sd+lv*31,i)-0.5)*2*d;
          o.push([(u[0]+v[0])/2-ey/l*j,(u[1]+v[1])/2+ex/l*j],v); }
        pts=o; d*=0.55; }
      return pts; };
    const bolt=(x,y,dx,dy,k,s)=>{ const fine=still?0:Math.floor(t*30), a0=Math.atan2(dy,dx)+(sHash(k,1)-0.5)*0.9, L=10+sHash(k,2)*8;
      const main=jag([x,y],[x+Math.cos(a0)*L,y+Math.sin(a0)*L],k,fine,0.28), m=still?main.length:Math.max(2,Math.ceil(main.length*clamp(s/0.08,0,1)));
      const fl=still?0.9:s<0.1?1:Math.pow(1-s,1.2)*(0.55+0.45*sHash(fine,k)), w0=0.55; // full in its strike, then flickering out
      P.push({zap:{pts:main.slice(0,m),w:w0,a:fl}});
      if(still||s>0.08&&s<0.65) for(let f=0;f<2;f++){ const r=main[5+Math.floor(sHash(k,4+f)*8)], ba=a0+(sHash(k,6+f)<0.5?1:-1)*(0.45+sHash(k,8+f)*0.5), bl=L*(0.3+sHash(k,10+f)*0.25);
        P.push({zap:{pts:jag(r,[r[0]+Math.cos(ba)*bl,r[1]+Math.sin(ba)*bl],k*3+f,fine,0.3),w:w0*0.6,a:fl*0.8}}); } };
    if(!dead&&!q.bare){ const B0=[[8.6,-8+oy,1,0.25],[-1,-14.6+oy,-0.3,-1],[2.4,0.4+oy,0.2,1],[-8.4,-8.4+oy,-1,-0.5],[4,-13.6+oy,0.5,-1],[hx-3.6,hy-4.4,-0.6,-1],[-5,-2+oy,-0.6,0.8]];
      if(still) bolt(...B0[1],5,0.2);
      else { const per=0.9/(1+Math.abs(w)*0.08);
        for(let k=0;k<3;k++){ const u=t/per+k*0.34+q.id*0.21, m=Math.floor(u), s=(u-m)/0.4; if(s<1) bolt(...B0[Math.floor(sHash(m,k+21)*B0.length)],m*3+k,s); } } }
    // the whole bird hovers BIRD_LIFT (less its HOVER_DROP) clear of the ground; a settling wreck sinks nearer it
    moveParts(P,new DOMMatrix().translate(0,-BIRD_LIFT+HOVER_DROP.thunderbird+ed*3));
  } else if(q.type==='porcupine'){
    // the Ironhog: a low, stubborn porcupine in armour, trotting on stubby legs in steel greaves. Riveted gunmetal bands cover its back
    // over a bristly skirt of fur, each set with chrome spikes on brass collars; they fall away as it fires (q.bare) and grow back while
    // it waits (driveTick). A spiked mace of a tail swings behind it. Its launcher is a quill pod on a yoke on its crown, raised on a
    // ram as it aims, three quills showing at its mouth. Its face is the porcupine's own: a crest of short quills, a round ear, a tan
    // snout and a bright eye
    const smooth=(pts,tone,o,sharp)=>{ const [a,b]=yb(pts); part(smoothP(pts,sharp),tone,a,b,o); };
    const taper=(pts,w0,tone,o)=>{ const k=taperOf(pts,w0); smooth(k.out,tone,o,[k.tip]); };
    const circ=(x,y,r,tone,o)=>part(circP(x,y,r),tone,y-r,y+r,o);
    const dir=a=>[Math.cos(a),Math.sin(a)], add=(p,v,s)=>[p[0]+v[0]*s,p[1]+v[1]*s], bare=clamp(q.bare||0,0,1);
    // a stubby leg: fur, a steel greave, a foot with three dark claws, lifting a little as it steps
    const leg=(x,ph,tone)=>{ const s=Math.sin(roll*0.3+ph)*1.3, lift=Math.max(0,-Math.cos(roll*0.3+ph))*0.8;
      part(rrP(x-2.8+s*0.3,-1,5.6,9.2-lift,2.2),tone,-1,8,{gnd:true});
      part(rrP(x-3.1+s*0.3,1.4,6.2,3,1.1),'gun',1.4,4.4,{gnd:true,det:true});
      part(ellP(x+0.9+s,8.3-lift,3.8,1.4),tone,6.9,9.7,{gnd:true});
      for(const c of [-0.4,1.4,3.2]) taper([[x+c+s,8.5-lift],[x+c+s+1.7,9.3-lift]],1.1,'ink',{gnd:true,det:true}); };
    leg(-13,Math.PI,'pfurdk'); leg(2.5,0,'pfurdk');
    // the tail: an armoured stub ending in a spiked mace, swinging a little
    const mx=-24.5+sway(1.1,0.3,0.5), my=-4.6+sway(1.1,1.2,0.4);
    smooth(tubeOf([[-15,-1.6],[-20,-3],[mx,my]],u=>4-1.4*u,6).out,'pfurdk');
    for(let k=0;k<6;k++){ const d=dir(k/6*2*Math.PI+0.4); taper([add([mx,my],d,2.1),add([mx,my],d,4.8)],1.6,'steel',{det:true}); }
    circ(mx,my,2.7,'iron');
    leg(-9,0,'pfur'); leg(6.5,Math.PI,'pfur');
    // the underbody, and a bristly skirt of fur showing under the armour
    smooth(Array.from({length:16},(_,i)=>{ const th=i/16*2*Math.PI; return [-3+Math.cos(th)*17.6,-0.6+Math.sin(th)*8]; }),'pfur');
    for(let x=-18.5;x<=9;x+=2.6) taper([[x,0.4],[x-1.4,3.8+((x*7)%2+2)%2*0.6]],1.7,'pfurdk',{det:true});
    // the armour: bands across a dome from tail to shoulders, drawn tail first so each one's rear lip shades the band behind it
    const cx=-3.5, cy=1.4, rx=16.8, ry=17.2, yT=x=>cy-ry*Math.sqrt(Math.max(0,1-((x-cx)/rx)**2));
    const xs=[-20.3,-15,-9.4,-3.6,2.2,7.6,13.3], lip=1.3;
    for(let i=0;i<6;i++){ const x0=xs[i]-(i?lip:0), x1=xs[i+1], top=[];
      for(let k=0;k<=6;k++){ const x=x0+(x1-x0)*k/6; top.push([x,yT(x)-0.7]); }
      shape([...top,[x1,1.8],[x0,1.8]],'iron',{side:i===3});
      if(i) bolts([0.25,0.55,0.85].map(f=>[x0+0.7,yT(x0+0.6)*(1-f)+1.4*f])); }
    // the spikes: a row out of the dome's rim and a shorter row out of the band faces, on brass collars, swept a little back (none
    // under the yoke); each fired off stays gone till it grows back
    const spike=(th,s,L,w,i)=>{ if(sHash(i,9)<bare*0.92) return;
      const r=[cx+rx*Math.cos(th)*s,cy-ry*Math.sin(th)*s], nx=Math.cos(th)/rx, ny=-Math.sin(th)/ry, l=Math.hypot(nx,ny), a=Math.atan2(ny/l,nx/l)-0.22;
      circ(r[0],r[1],w*0.5,'brass',{det:true}); taper([r,add(r,dir(a),L)],w,'steel'); };
    [2.84,2.58,2.32,2.06,1.28,1.02,0.78].forEach((th,i)=>spike(th,0.98,[5.6,6.4,6.8,6.6,6.6,6.2,5.4][i],2.9,i));
    [2.62,2.3,1.98,1.66,1.36,1.06,0.82].forEach((th,i)=>spike(th,0.66,4,2.3,20+i));
    // the launcher: a yoke on the crown, the ram that raises it, and the quill pod in its own frame along the aim, three quills
    // showing at its mouth till it fires
    const C=[-3.5,-19.8], M=at(C[0],C[1],phi), pod=(p,tone)=>P.push({p:moved(p,M),tone,flat:true,ang:phi}), tf=pts=>turn(C[0],C[1],phi,pts);
    shape([[-9.6,-15.2],[2.6,-15.2],[0.4,-19.4],[-7.4,-19.4]],'gun'); bolts([[-7.6,-16.6],[0.6,-16.6]]);
    line([[1.6,-16],tf([[7,4]])[0]],1.2,'steel');
    if((q.recoil||0)<1.5) for(const v of [-2.5,0,2.5]) pod(polyP([[12,v-0.95],[18,v],[12,v+0.95]]),'steel');
    pod(rrP(-3.6,-4.4,16.4,8.8,2.6),'iron');
    pod(rrP(11.6,-4.8,2.4,9.6,1),'gun');
    pod(rrP(2.6,-4.6,1.9,9.2,0.5),'brass');
    seam(...tf([[5.4,0],[11.2,0]])); bolts(tf([[-1.4,-2.6],[-1.4,2.6],[9.8,-2.6],[9.8,2.6]]));
    circ(C[0],C[1],2.2,'brass');
    P.gun={x:C[0],y:C[1],tx:C[0]+Math.cos(phi)*16,ty:C[1]+Math.sin(phi)*16,phi};
    // the head: a little crest of short quills, a round ear, a tan snout with a dark nose, a bright eye
    for(let i=0;i<4;i++){ const x=7+i*1.8, a=-Math.PI/2-0.7+i*0.22; shape([[x-1,-6.4],[x+Math.cos(a)*5.5,-6.4+Math.sin(a)*5.5],[x+1,-6.6]],'quill'); }
    const H=ellR(11,-1,7.4,6.2,0.15); part(H,'pfur',-7.2,5.2,{side:true,gl:[7.4,-5.2]});
    part(circP(8.6,-6,1.9),'pfurdk',-7.9,-4.1); part(circP(8.7,-6,0.9),'snout',-6.9,-5.1,{det:true});
    part(ellR(17,1.4,4.8,3.3,0.12),'snout',-1.9,4.7); part(circP(21.4,0.8,1.25),'ink',-0.5,2.1);
    part(circP(14.4,-2.4,1.05),'ink',-3.5,-1.3,{det:true}); part(circP(14.1,-2.8,0.38),'ivory',-3.2,-2.4,{det:true});
    line([[16,3.6],[18.6,4.2]],0.5,'ink',{det:true}); // its mouth
  } else if(q.type==='beetle'&&q.curl){
    // curled up in a Shell Roll (dung.js): a glossy ball of wing cases, the shield's rim across one side with the horn tucked along it,
    // the legs folded in under the other, turning over and over as it rolls (q.curlA); the light stays put while the ball turns under it
    const R=11.5, cy=9-R, a=(q.curlA||0)*q.facing, c=Math.cos(a), s=Math.sin(a), rt=([x,y])=>[x*c-y*s,cy+x*s+y*c];
    const rim=(u,r)=>rt([Math.cos(u)*r,Math.sin(u)*r]), arc=(r,u0,u1,n=8)=>Array.from({length:n+1},(_,i)=>rim(u0+(u1-u0)*i/n,r));
    for(const k of [-0.5,0,0.5]){ const u=Math.PI/2+k; line([rim(u,R*0.8),rim(u+0.14,R*1.13),rim(u+0.36,R*1.1)],0.75,'rhinodk',{ow:0.9}); } // the legs, folded, behind
    part(circP(0,cy,R),'rhino',cy-R,cy+R,{side:true,gl:[-R*0.45,cy-R*0.6]});
    shape([rim(Math.PI/2-0.2,R*0.7),rim(Math.PI/2,R*0.82),rim(Math.PI/2+0.2,R*0.7)],'rfuzz'); // fuzz where the legs fold in
    seam(...Array.from({length:9},(_,i)=>{ const x=(i/8*2-1)*R*0.92; return rt([x,R*0.22*(1-(x/R)**2)]); })); // the wing cases' seam
    seam(...arc(R*0.6,-2.5,-0.65)); // the shield's rim
    const horn=[rim(-1.8,R*0.96),rim(-1.5,R*1.2),rim(-1.15,R*1.33),rim(-0.82,R*1.27),rim(-1.02,R*1.13),rim(-1.35,R*1.02),rim(-1.62,R*0.9)];
    shape(horn,'rhino',{side:true}); line([rim(-1.48,R*1.14),rim(-1.15,R*1.24),rim(-0.95,R*1.23)],0.4,'ivory',{det:true}); // the horn, tucked along it, and its glint
    part(ellR(-R*0.4,cy-R*0.55,R*0.34,R*0.14,-0.6),'ivory',cy-R*0.7,cy-R*0.4,{det:true}); // the gloss
    P.gun={x:0,y:cy,tx:0,ty:cy,phi};
  } else if(q.type==='beetle'){
    // a rhinoceros beetle, side on: a long glossy dome of wing cases, a stepped shield over the thorax with a scooped front, a low head with a
    // tall curved horn, rusty fuzz at the joints, and six spiny legs that scuttle as it drives. It flings its dung balls with its hind legs:
    // they kick up along the aim as it fires, and the ball leaves from over its back
    const walk=k=>Math.sin(roll*0.45+k*2.1)*1.4, U=-2.6; // U: the body stands this far up on its legs
    const H=[-11.6,-8.4], dx=Math.cos(phi), dy=Math.sin(phi), nx=-dy, ny=dx, kf=q.preview||q.dead?0:1-Math.pow(1-clamp((q.recoil||0)/6,0,1),2);
    // a jointed leg: thick thigh, spined shin, a thin foot ending in a claw
    const leg=(hip,knee,ank,foot,tone,w)=>{ line([hip,knee],w*1.35,tone); line([knee,ank],w,tone);
      const ax=ank[0]-knee[0], ay=ank[1]-knee[1], L=Math.hypot(ax,ay)||1, ux=ax/L, uy=ay/L, s=ux>0?-1:1;
      for(const f of [0.45,0.8]){ const px=knee[0]+ax*f, py=knee[1]+ay*f; line([[px,py],[px+s*uy*2.2+ux*0.8,py-s*ux*2.2+uy*0.8]],0.45,tone,{ow:0.9}); }
      const fx=foot[0]-ank[0], fy=foot[1]-ank[1], fl=Math.hypot(fx,fy)||1;
      line([ank,foot],w*0.5,tone,{ow:1}); line([foot,[foot[0]+fx/fl*1.2-fy/fl*0.8,foot[1]+fy/fl*1.2+fx/fl*0.8]],0.4,tone,{ow:0.8}); };
    // a hind leg: standing, or kicked out over its back to where the ball leaves (T), bent back at the knee, as it flings (kf)
    const T=[H[0]-0.6+dx*19.4,H[1]+0.24+dy*19.4];
    const hind=(hip,knee,ank,wk,tone)=>{ const mix=(a,b)=>[a[0]+(b[0]-a[0])*kf,a[1]+(b[1]-a[1])*kf], ex=T[0]-dx*3-hip[0], ey=T[1]-dy*3-hip[1];
      const k=mix([knee[0],knee[1]],[hip[0]+ex*0.45-ey*0.22,hip[1]+ey*0.45+ex*0.22]), a=mix([ank[0]+wk,ank[1]],[hip[0]+ex,hip[1]+ey]);
      leg(hip,k,a,mix([a[0]-2.6,9],T),tone,1.5); };
    // far legs, in shade
    hind([-5.6,-1],[-10.6,-2.8],[-12.6,6.6],walk(5),'rhinodk');
    leg([7,-2],[10.6,-3.6],[13.2+walk(1),6.6],[15.8+walk(1),9],'rhinodk',1.3); leg([-1,-0.6],[-4.4,-2],[-6.6+walk(2),6.6],[-9.2+walk(2),9],'rhinodk',1.3);
    const i0=P.length;
    part(ellR(0,1.6,11,2.6,0),'rfuzz',-1,4.2); // the furry underside
    // the wing cases: a long low dome, their rolled lower edge, rows of fine pits, and the gloss
    const E=ellR(-5,-5.4,13.6,8.6,-0.04); part(E,'rhino',-14,3.2,{side:true,gl:[-9,-12]});
    seam([-18.2,-3.4],[-12,-1.2],[-2,-0.4],[7.6,-2.2]);
    for(const [y,k] of [[-9.6,0.7],[-6.4,0.86]]) P.push({seam:[[-5-13.6*k,y+3],[-5-7*k,y-1.4],[-5,y-2],[-5+7*k,y-1.2],[-5+12*k,y+2]],dash:true,clip:E});
    part(ellR(-6,-11.2,7.4,1.5,-0.06),'ivory',-12.6,-9.8,{det:true,clip:E}); part(ellR(2.6,-9.4,2,0.7,-0.3),'ivory',-10,-8.8,{det:true,clip:E});
    shape([[6.6,-9.6],[9.4,-8],[9.6,-1],[6.6,0]],'rfuzz'); // fuzz where the shield meets the wing cases
    // the shield over the thorax: high at the back, stepping down to a scooped front lip
    const sh=[[6.2,-11.6],[9.4,-13.8],[13.2,-13.2],[15.6,-10.6],[15.2,-8.8],[13.6,-7.4],[14.4,-4.2],[16.6,-1.4],[14,1.4],[9.4,1.6],[6.6,-1]];
    shape(sh,'rhino',{side:true,gl:[11,-12]});
    part(ellR(10.8,-11.8,3,0.8,0.12),'ivory',-12.6,-11,{det:true,clip:polyP(sh)});
    seam([13.2,-13.2],[14.2,-9.6],[13.6,-7.4]);
    // the head, low in front, its eye, a short antenna, and the horn curving up and back from its snout, with a glint along it
    part(ellR(17.4,1.4,3.8,2.9,0.25),'rhino',-1.5,4.3,{side:true});
    part(circP(16,0.6,0.8),'ink',-0.2,1.4,{det:true}); part(circP(15.8,0.3,0.28),'ivory',0,0.6,{det:true});
    { const L=[], R=[], C=[]; for(let i=0;i<=10;i++){ const u=i/10, a=(1-u)*(1-u), b=2*u*(1-u), c=u*u;
        const x=a*19.6+b*22.4+c*15.6, y=a*0.4+b*-9.6+c*-18.6, tx=2*(1-u)*2.8+2*u*-6.8, ty=2*(1-u)*-10+2*u*-9, tl=Math.hypot(tx,ty), w=1.9*(1-u)+0.35;
        L.push([x-ty/tl*w,y+tx/tl*w]); R.push([x+ty/tl*w,y-tx/tl*w]); C.push([x-ty/tl*w*0.45,y+tx/tl*w*0.45]); }
      shape([...L,...R.reverse()],'rhino',{side:true}); line(C.slice(2,8),0.45,'ivory',{det:true}); }
    line([[20,2.6],[21.6,3.6],[22.6,2.6]],0.5,'rfuzz',{ow:0.9});
    moveParts(P.slice(i0),new DOMMatrix().translate(0,U));
    // near legs over the body
    leg([10.4,-1],[13.6,-2.4],[16.4+walk(3),6.6],[19+walk(3),9],'rhino',1.5); leg([0.6,0],[-2.6,-1.4],[-4.8+walk(4),6.6],[-7.4+walk(4),9],'rhino',1.5);
    hind([-7,-0.4],[-12.4,-2],[-14.8,6.6],walk(6),'rhino');
    P.gun={x:H[0],y:H[1],tx:T[0],ty:T[1],phi}; // the ball leaves from over its back, where its hind legs fling it
  } else if(q.type==='croc'){
    // a long, low crocodile in a leather saddle with brass studs and flying goggles, its tail swishing behind it and its stubby legs
    // waddling as it drives. Its head is the gun: it lifts with the aim, and the long jaws open to fire (gaping a little as the shot
    // charges). Rolling over in a Death Roll (q.spinA), the whole croc turns over and over about its long axis
    const walk=k=>Math.sin(roll*0.32+k*Math.PI)*1.3, sw=sway(1.6,0.3,1.4);
    const leg=(x,ph,tone)=>{ const s=walk(ph); shape([[x-2.6,-1],[x+2.4,-1],[x+2.2+s*0.5,6.2],[x+4.6+s,8],[x+5.2+s,9.2],[x-2.4+s,9.2],[x-2.8+s*0.5,6]],tone,{gnd:true});
      for(const d of [1.4,3,4.6]) line([[x-2.4+s+d,9.2],[x-1.4+s+d,9.7]],0.5,'ivory',{ow:0.9,det:true}); };
    leg(-10.6,1,'crocdk'); leg(10.2,0,'crocdk'); // far legs
    // the tail, tapering off the rump, its ridge of scutes along the top
    const tp=[[-11,-3.4],[-19,-2.6+sw*0.3],[-26,-0.6+sw*0.7],[-32,2.4+sw]], tl=limbPts(tp,10.4,1.6); shape(tl,'croc',{side:true});
    for(let i=0;i<5;i++){ const u=i/5, x=-13-u*17, y=-7.4+u*7+sw*u*u; shape([[x-1.6,y+1.4],[x,y-1.6+u],[x+1.6,y+1.4]],'crocdk',{det:true}); }
    // the body: long and low, a pale belly, rows of scutes down the back
    const B=ellR(-0.6,-2.6,15.4,6.4,0); part(B,'croc',-9,3.8,{side:true,gl:[-10,-7]});
    part(ellR(0.6,2.4,14,3.2,0),'belly',-0.8,5.6,{det:true,clip:B}); for(const x of [-8,-3,2,7]) seam([x,0.4],[x+0.6,5]);
    for(let i=0;i<7;i++){ const x=-11+i*3.6, y=-8.4+Math.abs(i-3)*0.25; part(ellR(x,y,1.5,1,0),'crocdk',y-1,y+1,{det:true}); }
    // the saddle, its girth strap and brass studs
    shape([[-7.6,-8.8],[-3,-10.6],[3.4,-10.2],[6.4,-7.8],[3.6,-6.2],[-6.4,-6.6]],'leather'); seam([-6.6,-7.6],[4.6,-7.2]); bolts([[-5.6,-8.4],[-0.8,-9.6],[3.4,-8.8]]);
    part(polyP([[-1.2,-6.6],[1.8,-6.6],[2.4,4.4],[-0.6,4.4]]),'leather',-6.6,4.4,{det:true,clip:B});
    part(rrP(-0.6,-2.4,3.4,3,0.7),'brass',-2.4,0.6,{det:true}); part(rrP(0.3,-1.5,1.6,1.2,0.3),'leather',-1.5,-0.3,{det:true});
    // the head, in its own frame along the aim from the neck: a long flat snout, a bump for the eye with its goggle, nostrils at the
    // tip, teeth along the jaw line; the lower jaw hinges open to fire
    const still=posed(q)||reduceMotion||q.dead, rk=clamp((q.recoil||0)/6,0,1), mine=!still&&q===players[cur];
    const op=still?0.03:Math.max(rk*0.55,mine&&charging?0.06+0.22*power/100:0.03);
    const hx=11.4, hy=-3.6, M=at(hx,hy,phi), M2=M.translate(1,1.4).rotate(op*180/Math.PI).translate(-1,-1.4);
    const hd=(p,m,tone,o)=>P.push(Object.assign({p:moved(p,m),tone,flat:true,ang:phi},o));
    part(ellR(hx-1.4,hy+0.8,4.6,4.4,0),'croc',hy-3.6,hy+5.2); // the neck
    if(op>0.06) hd(polyP([[0,1.4],[17,1.6],turn(1,1.4,op,[[17,0]])[0]]),M,'red');
    hd(polyP([[-1,0.8],[5,1.6],[13,1.8],[19,2],[20,3.2],[13,4.2],[4,4.6],[-1,4.2]]),M2,'croc'); // lower jaw
    for(let i=0;i<5;i++){ const x=5+i*3; hd(polyP([[x,1.9],[x+0.9,0.3],[x+1.8,1.9]]),M2,'ivory',{det:true}); }
    const U=polyP([[-2,-4.4],[4,-5.6],[9,-3.4],[16,-2.6],[20.4,-1.6],[21.6,0.4],[20.6,2],[13,1.6],[4,1.4],[-2,1.6]]); hd(U,M,'croc');
    for(let i=0;i<5;i++){ const x=6+i*3; hd(polyP([[x,1.4],[x+0.9,3],[x+1.8,1.4]]),M,'ivory',{det:true}); }
    hd(ellR(20,-1.4,1.6,1,0),M,'croc'); hd(circP(20.3,-1.6,0.45),M,'ink',{det:true}); // nostril bump
    hd(polyP([[3,1.2],[10,1.4],[16,1.5],[20,1.9]]),M,'crocdk',{det:true}); // the lip line, shaded
    // the eye, high on the head, behind a brass goggle on a strap; the pupil looks along the aim
    hd(ellR(3.6,-5,3.4,2.6,0),M,'croc');
    const [ex,ey]=turn(hx,hy,phi,[[3.8,-5.8]])[0];
    line([[ex-4.4,ey+1.6],[ex-1.6,ey+0.6]],1,'leather',{det:true});
    part(circP(ex,ey,2.3),'brass',ey-2.3,ey+2.3); part(circP(ex,ey,1.6),'glass',ey-1.6,ey+1.6,{det:true});
    part(ellP(ex+Math.cos(phi)*0.5,ey+Math.sin(phi)*0.5,0.4,1),'ink',ey-1,ey+1,{det:true}); part(circP(ex-0.6,ey-0.7,0.4),'ivory',ey-1.1,ey-0.3,{det:true});
    P.gun={x:hx,y:hy,tx:hx+Math.cos(phi)*21,ty:hy+Math.sin(phi)*21,phi};
    leg(-8.4,0,'croc'); leg(12.4,1,'croc'); // near legs over the belly
    if(q.spinA){ const c=Math.cos(q.spinA), k=Math.abs(c)<0.15?Math.sign(c||1)*0.15:c; moveParts(P,new DOMMatrix([1,0,0,k,0,-2.6-(-2.6)*k])); } // rolling over
  } else if(q.type==='mole'){
    // a riveted steam boiler on short treads, rust red with iron bands, a smokestack, a porthole and a pressure gauge, and a huge
    // spiralled drill cone on the front. The drill head is the gun: it tilts with the aim, and its spiral turns while it's its turn
    const spin=(posed(q)||reduceMotion||q.dead?0:t*(q===players[cur]?9:1.5))+roll*0.3;
    const B=beltP([[-15,3.2,4.6],[13.4,3.2,4.6],[9.4,6,3.2],[-11,6,3.2]]);
    P.push({p:B.p,tone:'rubber',y0:-1.4,y1:9.2,gnd:true,belt:B});
    for(const [x,r] of [[-15,3.4],[13.4,3.4]]) P.push({p:gearP(x,3.2,r,8,roll/4.6,1),tone:'gun',y0:3.2-r,y1:3.2+r,gnd:true,det:true});
    for(const x of [-6.8,-1.4,4]){ P.push({p:circP(x,6,2.4),tone:'steel',y0:3.6,y1:8.4,gnd:true,det:true,rim:{x,y:6,r:2.4,n:4,rot:roll/3.2}}); }
    // the smokestack, its brass cap, and the boiler: a long riveted drum with iron bands
    part(rrP(-14.4,-24.4,3.8,10.6,0.8),'gun',-24.4,-13.8); part(rrP(-15.2,-26,5.4,2.2,0.8),'brass',-26,-23.8);
    const H=rrP(-18.6,-16.4,27.4,17,6); part(H,'rust',-16.4,0.6,{side:true,gl:[-14,-14.6]});
    for(const x of [-12,-3.6]){ part(rrP(x,-16.4,2.4,17,0.6),'gun',-16.4,0.6,{det:true,clip:H}); bolts([[x+1.2,-13.6],[x+1.2,-8],[x+1.2,-2.4]]); }
    part(rrP(-18,-1.6,26,2.6,1),'gun',-1.6,1,{det:true});
    // a porthole and a pressure gauge, its needle twitching
    part(circP(-7.6,-8.6,3),'brass',-11.6,-5.6); part(circP(-7.6,-8.6,2.1),'glass',-10.7,-6.5,{det:true});
    part(circP(3.4,-12.4,2.2),'brass',-14.6,-10.2); part(circP(3.4,-12.4,1.5),'ivory',-13.9,-10.9,{det:true});
    { const a=-2.2+sway(3.1,1,0.25); line([[3.4,-12.4],[3.4+Math.cos(a)*1.3,-12.4+Math.sin(a)*1.3]],0.35,'red',{ow:0.6,det:true}); }
    lamp(-17.8,-6,1.1,lampL(q,blink(0.6,0.2)),'red');
    // the drill: a brass collar on the boiler's front, then the cone along the aim, its spiral turning
    const px=9.6, py=-7.6, M=at(px,py,phi), dr=(p,tone,o)=>P.push(Object.assign({p:moved(p,M),tone,flat:true,ang:phi},o));
    part(circP(px,py,6.2),'gun',py-6.2,py+6.2);
    dr(rrP(-1.6,-6.4,5.6,12.8,1.6),'brass');
    const cone=polyP([[3.4,-6],[24,0],[3.4,6]]); dr(cone,'drill');
    for(let i=0;i<6;i++){ const u=((i/6+spin*0.05)%1+1)%1, x=3.4+u*20.6, h=6*(1-u); P.push({seam:turn(px,py,phi,[[x-1.4,-h],[x+1.4,h*0.92]]),clip:moved(cone,M)}); }
    dr(rrP(6,-1.6,14,0.9,0.45),'ivory',{det:true,clip:moved(cone,M)}); // its glint
    P.gun={x:px,y:py,tx:px+Math.cos(phi)*24,ty:py+Math.sin(phi)*24,phi};
  } else if(q.type==='dragon'){
    // a long Eastern dragon swimming through the air on its own heat: vermilion with a cream-gold belly ribbed with plates, a mane
    // of flame flickering down its back and a tuft at its tail, four small clawed legs, antler horns, a flame beard, long whiskers
    // trailing back and brass goggles. Its body is one smooth tube along a spine that rolls back in travelling waves (q.flap,
    // driveTick: slow while it waits, quicker on its turn and as it moves). Its jaws are the gun: the head follows the aim and the
    // jaws open to fire, a glow of fire inside them as the shot charges. Previews, reduced motion and wrecks hold one pose.
    // It is drawn in the cel finish (dcCel): flat bands and a bold ink line, where the rest of the roster is die-cast.
    // A wreck doesn't roll over (wreckRoll): it drops and curls up into a stacked coil on the ground over a second, tail first,
    // its flames burnt down to grey stubs, its neck sliding over the front of the coil and its head hanging limp to the ground
    // (DRAGON_WRECK). The coil is a helix seen from a little above; the body is drawn in runs, the back halves of its loops first,
    // then the front halves, so the loops stack
    const dead=!!q.dead, still=posed(q)||reduceMotion||dead, rk=clamp((q.recoil||0)/6,0,1), ph=q.flap||0;
    const cel=(p,tone,y0,y1,o)=>part(p,tone,y0,y1,Object.assign({cel:true},o));
    const smooth=(pts,tone,o,sharp)=>{ const [a,b]=yb(pts); cel(smoothP(pts,sharp),tone,a,b,o); };
    const taper=(pts,w0,tone,o)=>{ const k=taperOf(pts,w0); smooth(k.out,tone,o,[k.tip]); };
    const flat=(pts,w,tone,o)=>line(pts,w,tone,Object.assign({ow:0},o));
    const wv=still?0:ph*0.5+t*0.6, lift=-BIRD_LIFT-1+HOVER_DROP.dragon+(still?0:Math.sin(wv*1.3)*0.8); // it floats BIRD_LIFT (less its HOVER_DROP) clear of the ground, bobbing with its waves
    const kc=dead?clamp(q.deathT,0,1):0, W=DRAGON_WRECK, ez=x=>x*x*(3-2*x), eu=u=>ez(clamp(kc*1.5-u*0.5,0,1)); // how far each part of it has coiled
    const fl=i=>dead?1-0.45*kc:still?1:1+0.18*Math.sin(t*9+i*1.7+q.id);
    // alive, the spine runs up from the tail tip in two travelling waves, through the shoulders and up into the neck
    const sp=[]; for(let i=0;i<=8;i++){ const x=-42+i*5.6, a=(1-i/8)*4.4+1.2; sp.push([x,-9+lift+a*Math.sin(i*0.95-wv)-(i<2?(2-i)*1.6:0)]); }
    sp.push([9,-14+lift],[10.4,-19.6+lift]);
    const A=curvePts(sp,8), Ac=[0]; for(let i=1;i<A.length;i++) Ac.push(Ac[i-1]+Math.hypot(A[i][0]-A[i-1][0],A[i][1]-A[i-1][1]));
    const aAt=u=>{ const d=u*Ac[Ac.length-1]; let i=1; while(i<Ac.length-1&&Ac[i]<d) i++; const f=(d-Ac[i-1])/((Ac[i]-Ac[i-1])||1); return [A[i-1][0]+(A[i][0]-A[i-1][0])*f,A[i-1][1]+(A[i][1]-A[i-1][1])*f]; };
    // the wreck's coil: LOOPS turns up from the bottom loop to the top one, ending at the back of the top loop, then the neck bends
    // to the head (a curve through W.q)
    const UC=0.8, LOOPS=2.25, RY=0.4, cx=-2; // the bottom loop's front rests on the ground (y 6: drawVehicle lowers a hovering wreck 3 more)
    const coil=u=>{ const f=u/UC, th=Math.PI+2*Math.PI*LOOPS*f, R=11-5.5*f, yc=3.3-11.7*f; return [cx+R*Math.cos(th),yc+R*RY*Math.sin(th),Math.sin(th)]; };
    const C0=coil(UC), hb=turn(W.head[0],W.head[1],W.ha,[[-2.2,1.8]])[0]; // the back of the head, where the neck meets it
    const neck=u=>{ const s=(u-UC)/(1-UC), a=(1-s)*(1-s), b=2*(1-s)*s, c=s*s; return [a*C0[0]+b*W.q[0]+c*hb[0],a*C0[1]+b*W.q[1]+c*hb[1],0.5]; }; // in front of the coil
    const prof=easeProf([[0,1.4],[0.18,4.4],[0.45,7.6],[0.8,7.6],[1,7]]), S=[];
    for(let i=0;i<=64;i++){ const u=i/64, e=eu(u); let [x,y]=aAt(u), d=0;
      if(e>0){ const c=u<=UC?coil(u):neck(u); x+=(c[0]-x)*e; y+=(c[1]-y)*e; d=c[2]*e; }
      S.push([x,y,u,prof(u)*(1-0.22*e),d]); }
    const B=spineOf(S), bprof=easeProf([[0,0.6],[0.2,2.6],[0.5,3.6],[1,3.4]]);
    // a leg under the body at u along it: a short tapering limb and three ivory claws, folding in as it coils
    const leg=(u,tone,dx)=>{ const s=spAt(B,u), g=1-0.5*eu(u), x=s.x+s.nx*s.w*0.4+dx*g, y=s.y+s.ny*s.w*0.4, T=(a,b)=>[x+a*g,y+b*g];
      taper([T(0,0),T(1.6,3.6),T(3.6,4.4)],3.2*g,tone);
      for(const [a,b] of [[2.6,5.2],[4.4,5.4],[5.2,4]]) taper([T(3,4.2),T(a,b),T(a+0.8,b+0.6)],0.9*g,'dhorn',{det:true}); };
    // a flame from (x,y) toward (ax,ay), h long, its tip curling back; each flickers on its own (i)
    const flame=(x,y,ax,ay,h,i)=>{ h*=fl(i); const l=Math.hypot(ax,ay), ux=ax/l, uy=ay/l, nx=-uy, ny=ux;
      smooth([[x-nx*h*0.36,y-ny*h*0.36],[x+ux*h*0.5-nx*h*0.3,y+uy*h*0.5-ny*h*0.3],[x+ux*h-nx*h*0.5+ux*0.4,y+uy*h-ny*h*0.5],[x+ux*h*0.6+nx*h*0.1,y+uy*h*0.6+ny*h*0.1],[x+nx*h*0.36,y+ny*h*0.36]],'flame',{det:true},[2]); };
    // a run of the body (samples i0..i1, overlapping its neighbours by one): the body, its belly band ribbed with plates, the mane of
    // flame down its back, the tuft at the tail's end and the near legs along it
    const run=(i0,i1)=>{ const j0=Math.max(0,i0-1), j1=Math.min(B.length-1,i1+1), out=outlineOf(B,j0,j1), body=smoothP(out), [a,b]=yb(out), u0=B[i0].u, u1=B[i1].u, has=u=>u>=u0&&u<=u1;
      cel(body,'dragon',a,b);
      const bel=B.slice(j0,j1+1).map(s=>Object.assign({},s,{x:s.x+s.nx*s.w*0.32,y:s.y+s.ny*s.w*0.32,w:bprof(s.u)/2})), bo=outlineOf(bel), [c,d]=yb(bo);
      cel(smoothP(bo),'dbelly',c,d,{det:true,clip:body});
      for(const s of bel) if(Math.round(s.u*64)%3===0&&s.u>0.09&&has(s.u)){ const ww=s.w*0.6; flat([[s.x-s.nx*ww,s.y-s.ny*ww],[s.x+s.tx*0.4,s.y+s.ty*0.4],[s.x+s.nx*ww,s.y+s.ny*ww]],0.3,'dbelt'); }
      for(let i=0;i<12;i++){ const u=0.2+i*0.058; if(!has(u)) continue; const s=spAt(B,u), bx=s.x-s.nx*s.w*0.8, by=s.y-s.ny*s.w*0.8; flame(bx,by,-s.nx-s.tx*0.9,-s.ny-s.ty*0.9,2.4+2.2*Math.sin(Math.min(1,u)*Math.PI*0.85),i); }
      if(i0===0){ const e=B[0]; for(const [a,h,i] of [[0.5,6,20],[0,7.4,21],[-0.5,5.4,22]]){ const c=Math.cos(a), s=Math.sin(a); flame(e.x,e.y,-e.tx*c+e.ty*s,-e.ty*c-e.tx*s,h,i); } }
      if(has(0.44)) leg(0.44,'dragon',0); if(has(0.86)) leg(0.86,'dragon',0.4); };
    // the head at (hx,hy) turned by ha: a broad brow over a long blunt muzzle, antler horns, a mane of flame behind it
    const eh=eu(1), hx=12.6+(W.head[0]-12.6)*eh, hy=-21.4+lift+(W.head[1]+21.4-lift)*eh, ha=W.ha*eh, hc=Math.cos(ha), hs=Math.sin(ha);
    const H=(dx,dy)=>[hx+dx*hc-dy*hs,hy+dx*hs+dy*hc], r=(dx,dy)=>[dx*hc-dy*hs,dx*hs+dy*hc];
    const head=()=>{
      for(let i=0;i<4;i++) flame(...H(-3.6,0.6+i*1.2),...r(-1,-0.25+i*0.28),4.4-i*0.3,30+i);
      const ant=(dx,tone)=>{ taper([H(-1.6+dx,-3.4),H(-4.6+dx,-7.4),H(-9.2+dx,-9)],2.2,tone); taper([H(-4.4+dx,-6.8),H(-4.8+dx,-10.2),H(-3.4+dx,-12)],1.3,tone); };
      ant(-1.4,'dhorndk');
      smooth([H(-4.4,1.8),H(-4.4,-2.6),H(-1.4,-5),H(3.2,-4.6),H(5.4,-2.4),H(5.4,1.6),H(1.6,4),H(-2.6,3.8)],'dragon');
      // the jaws, in their own frame along the aim: the upper jaw with fangs and a nostril, the lower jaw hinged at the gape, opening
      // to fire with fire glowing inside (a wreck's hang as W.op says)
      const mine=!still&&q===players[cur], op=dead?0.04+(W.op-0.04)*eh:still?0.04:Math.max(rk*0.7,mine&&charging?0.1+0.3*power/100:0.04), k=11/10.6, ja=phi+ha;
      const [bx,by]=H(3,1), M=at(bx,by,ja), M2=M.translate(-1.4,1).rotate(op*180/Math.PI).translate(1.4,-1);
      const jw=(pts,m,tone,o,sharp)=>{ const ps=pts.map(([u,v])=>[u<0?u:u*k,v]), [y0,y1]=yb(ps.map(([x,y])=>{ const p=m.transformPoint({x,y}); return [p.x,p.y]; }));
        cel(moved(smoothP(ps,sharp),m),tone,y0,y1,o); };
      if(op>0.08) P.push({p:moved(polyP([[-1.4,1],[8*k,1.2],turn(-1.4,1,op,[[9.6*k,0.6]])[0]]),M),tone:mine&&charging||rk>0.2?'lamp':'red',flat:true,ang:ja});
      jw([[-3,0.6],[3,0.9],[8.4,1.3],[9.6,2.1],[7,3.6],[1,4],[-3,3.2]],M2,'dragon'); // lower jaw
      for(const x of [2.2,5.4]) jw([[x,1.1],[x+0.8,-0.5],[x+1.6,1.1]],M2,'ivory',{det:true},[1]);
      jw([[-3.4,-4.2],[2.6,-4.4],[6.6,-3.6],[9.4,-3.6],[11.4,-1.8],[11.2,0.6],[9.6,1.1],[4,0.9],[-3,1.4]],M,'dragon');
      for(const x of [3.4,7]) jw([[x,0.8],[x+0.8,2.6],[x+1.6,0.8]],M,'ivory',{det:true},[1]);
      jw([[8.6,-2.2],[9.8,-1.9],[9.6,-1.3],[8.5,-1.5]],M,'ink',{det:true}); // nostril
      P.gun={x:bx,y:by,tx:bx+Math.cos(ja)*11,ty:by+Math.sin(ja)*11,phi:ja};
      ant(0,'dhorn');
      // whiskers from the muzzle trailing back and swaying, and a flame beard under the jaw
      { const [[nx,ny],[cx,cy]]=turn(bx,by,ja,[[9.6,-2.2],[3.4,2.6]]), s1=still?0:Math.sin(t*2.4+q.id)*1.2, s2=still?0:Math.sin(t*2.4+q.id+1.2)*1.4, wp=(dx,dy)=>{ const [a,b]=r(dx,dy); return [nx+a,ny+b]; };
        flat(curvePts([[nx,ny],wp(-2.6,-1.6),wp(-8,-1+s1),wp(-14,2.4+s1*1.4),wp(-18,6+s2)],5),0.5,'whisk');
        flat(curvePts([wp(-0.6,0.2),wp(-3.4,1.8),wp(-7,6+s2),wp(-9,10.4+s1*1.2)],5),0.42,'whisk');
        for(let i=0;i<3;i++) flame(cx-1+i*0.4,cy+0.6,...r(-0.5+i*0.18,1),3.2-i*0.5,40+i); }
      // goggles on a strap (the pupil looks along the aim; a wreck's lens is cracked), and a heavy brow
      { const [gx,gy]=H(1.4,-1.6), gr=2.3;
        flat([H(-4,-0.6),H(-1.3,-2.4),[gx-(gr-0.2)*hc,gy-(gr-0.2)*hs]],gr*0.45,'leather');
        cel(circP(gx,gy,gr),'brass',gy-gr,gy+gr); cel(circP(gx,gy,gr*0.68),'glass',gy-gr*0.68,gy+gr*0.68,{det:true});
        if(dead) flat([[gx-1.2,gy-1],[gx-0.2,gy+0.1],[gx+0.4,gy-0.4],[gx+1.2,gy+1]],0.32,'rubber');
        else cel(circP(gx+Math.cos(ja)*0.6,gy+Math.sin(ja)*0.6,gr*0.32),'ink',gy-gr,gy+gr,{det:true});
        cel(circP(gx-gr*0.3,gy-gr*0.34,gr*0.18),'ivory',gy-gr,gy,{det:true}); }
      flat([H(-1.2,-4.4),H(1.6,-5),H(4,-3.6)],1.1,'dragondk');
      // smoke curling from its nostrils while it waits
      if(!still&&!q.bare){ const s=(t*0.8+q.id*0.3)%1, [nx,ny]=turn(bx,by,ja,[[9.6,-2.2]])[0]; if(s<0.7) part(circP(nx+s*3,ny-s*6,0.8+s*1.6),'ivory',ny-8,ny,{det:true,puff:1-s/0.7}); }
    };
    // the far legs, in shade (gone once they have folded in), then the body in runs: alive, one run; coiling, the back halves of the
    // loops, then the front halves and the neck over them, then the head
    if(eu(0.4)<0.5) leg(0.4,'dragondk',2); if(eu(0.82)<0.5) leg(0.82,'dragondk',2.4);
    const runs=[]; B.forEach((s,i)=>{ const f=s.d>=0, l=runs[runs.length-1]; if(l&&l.f===f) l.i1=i; else runs.push({f,i0:i,i1:i}); });
    for(const g of runs) if(!g.f) run(g.i0,g.i1);
    for(const g of runs) if(g.f) run(g.i0,g.i1);
    head();
  }
  if(ART_K[q.type]) shrinkParts(P,ART_K[q.type]);
  return P;
}
// where a wrecked Dragon's head ends up as it coils: hanging limp over the front of the coil to the ground. The head's centre and tilt,
// how far its jaws hang open and the point its neck bends through on the way over
const DRAGON_WRECK={head:[15.5,-5.5],ha:1.15,op:0.22,q:[10,-16]};
const wreckRoll=q=>q.type==='dragon'||q.type==='thunderbird'?0:1.25; // how far a wreck rolls onto its side (the Dragon coils up instead, and the Phoenix settles)
const BIRD_LIFT=6; // how far the Phoenix (and the Dragon) hovers over where it would stand, in local units (the Drifter's gondola floats about as high)
// how much nearer the ground each hoverer's art sits than it first did, in local units (2026-10-04: the gaps under the Drifter and the
// Thunderbird (now the Phoenix) halved, the Dragon's cut by four fifths); VEH_BOX follows. A wreck sinks the rest of the way (wreckDrop)
const HOVER_DROP={drifter:3.3,thunderbird:4.2,dragon:15};
// how far a wreck settles as it dies, in local units: a hoverer's sinks to the ground (the Dragon's coil is drawn on it already)
const wreckDrop=q=>VEH[q.type].hover?7-(q.type==='dragon'?0:HOVER_DROP[q.type]||0):3;
// The Treebuchet's trebuchet arm (local units and radians, facing right; an angle is the long end's direction): its axle in the back
// fork, the angle it lies cocked at on its rest, the angle its stop catches it at, nearly upright, and the acorn's place in the
// spoon in the arm's own frame. A spoon swinging round the axle throws square to the arm, so the arm lets go at the aim less a
// quarter turn: there the spoon faces, and moves, along the aim
const OAK_PV=[-11,-23.4], OAK_COCK=Math.atan2(7.2,-10.6)-2*Math.PI, OAK_STOP=-1.4, OAK_NUT=[19.5,6.2];
const OAK_HOLD=0.9, OAK_WIND=1.1, OAK_GROW=0.35; // seconds: on its stop before it is wound back, winding back, a new acorn growing in
// where the arm is now: a (its angle), rel (its angle at the release, for this aim), nut (0..1: the acorn in the spoon), shake
// (the crown's shudder when the arm hits its stop). Firing (fire, match.js) holds the shell in the spoon for MUZ.oak.windup frames
// while the arm whips up from cocked (q.windT counts them down with the shell's own wait, stepProjectiles); the frame the shell
// leaves, q.throwS starts counting seconds (tickEffects). The arm swings on into its stop at the speed it let go, bounces, rests,
// and is wound back down
function oakArm(q,phi){
  const c=OAK_COCK, rel=phi-Math.PI/2, still={a:c,rel,nut:1,shake:0};
  if(q.preview||q.dead) return still;
  if(q.windT>0){ const u=clamp((q.windN-q.windT+acc*60)/q.windN,0,1); return {a:c+(rel-c)*u*u,rel,nut:1,shake:0}; }
  const s=q.throwS; if(s===undefined) return still;
  const w=2*(rel-c)*60/(q.windN||1), T1=clamp(2*(OAK_STOP-rel)/w,0.06,0.3), r0=T1+OAK_HOLD, r1=r0+OAK_WIND, tau=s-T1; // w: its speed at the release
  let a;
  if(s<T1){ const x=s/T1; a=rel+(OAK_STOP-rel)*(1-(1-x)*(1-x)); }
  else if(s<r0) a=OAK_STOP-(reduceMotion?0:0.2*Math.exp(-5*tau)*Math.abs(Math.sin(11*tau)));
  else { const y=clamp((s-r0)/OAK_WIND,0,1); a=OAK_STOP+(c-OAK_STOP)*y*y*(3-2*y); }
  const g=clamp((s-r1)/OAK_GROW,0,1), shake=tau>0&&!reduceMotion?0.9*Math.exp(-4*tau)*Math.sin(22*tau):0;
  return {a,rel,nut:g?Math.min(1,g*(1+0.25*Math.sin(Math.PI*g))):0,shake};
}
// Vehicles drawn smaller than they were sketched: every part scaled by k about the ground line (local y 9), gun and all.
// Outline weights stay as they are, like the rest
const ART_K={skunk:0.85,shrimp:0.85};
function shrinkParts(P,k){ moveParts(P,new DOMMatrix([k,0,0,k,0,9-9*k])); }
// every part moved by M, a scale and a shift (no turn: the lit and shaded bands stay level)
function moveParts(P,M){
  const pt=([x,y])=>[M.a*x+M.e,M.d*y+M.f], Y=y=>M.d*y+M.f, k=M.a, mv=p=>{ const o=new Path2D(); o.addPath(p,M); return o; };
  for(const p of P){
    if(p.p) p.p=mv(p.p); if(p.clip) p.clip=mv(p.clip);
    if(p.y0!==undefined){ p.y0=Y(p.y0); p.y1=Y(p.y1); }
    if(p.gl) p.gl=pt(p.gl);
    if(p.line){ p.line=p.line.map(pt); p.w*=k; }
    if(p.seam) p.seam=p.seam.map(pt); if(p.bolts) p.bolts=p.bolts.map(pt);
    if(p.zap){ p.zap.pts=p.zap.pts.map(pt); p.zap.w*=k; }
  }
  const g=P.gun; if(g){ [g.x,g.y]=pt([g.x,g.y]); [g.tx,g.ty]=pt([g.tx,g.ty]); }
}

// muzzle flash per vehicle: t = seconds on screen (2-3 frames), L/W = starburst length/width, n = spikes,
// smoke = puffs, rise = extra lift for them, glow = bloom flash radius; the rocket's backblast leaves the rear of the launcher instead.
// gas: no flash at all, only green puffs (the skunk's tail); the shrimp's snap flashes, as a real one does; the Treebuchet's trebuchet throws
// with no flash, only a puff of dust off the spoon
const MUZ={
  tank:{t:0.06,L:15,W:9,n:7,smoke:4,sr:5,rise:0,glow:16},
  buggy:{t:0.04,L:8,W:5,n:5,smoke:2,sr:3,rise:0,glow:10},
  mortar:{t:0.06,L:17,W:6.5,n:6,smoke:5,sr:4.5,rise:0.6,glow:15},
  rocket:{t:0.07,L:13,W:7,n:6,smoke:5,sr:4.5,rise:0.3,glow:16,back:true},
  drifter:{t:0.04,L:6,W:5.5,n:6,smoke:2,sr:3,rise:0.2,glow:9},
  oak:{t:0.06,L:0,W:0,n:0,smoke:3,sr:3.5,rise:0.3,glow:0,dust:true,windup:10}, // windup: frames the shell waits in the spoon while the arm whips up (oakArm)
  frog:{t:0.04,L:6,W:5,n:5,smoke:2,sr:3,rise:0,glow:8},
  skunk:{t:0.05,L:0,W:0,n:0,smoke:4,sr:4.5,rise:0.4,glow:0,gas:true},
  shrimp:{t:0.05,L:11,W:8,n:8,smoke:2,sr:3,rise:0.2,glow:14},
  thunderbird:{t:0.05,L:9,W:6.5,n:7,smoke:1,sr:2.5,rise:0.2,glow:14,sparks:10}, // sparks: gold sparks thrown off the bird as it fires
  porcupine:{t:0.04,L:7,W:4.5,n:5,smoke:2,sr:2.5,rise:0.1,glow:8},
  beetle:{t:0.05,L:0,W:0,n:0,smoke:3,sr:3.5,rise:0.3,glow:0,dust:true}, // dust: no flash, only a puff of dust off its legs as they fling
  croc:{t:0.04,L:0,W:0,n:0,smoke:2,sr:3,rise:0.2,glow:0,dust:true}, // its tail flicks the shot off: a puff of dust, no flash
  mole:{t:0.06,L:10,W:7,n:6,smoke:4,sr:4,rise:0.3,glow:12},
  dragon:{t:0.07,L:14,W:9,n:7,smoke:3,sr:4,rise:0.5,glow:18}, // a gout of flame out of its jaws
  snowmobile:{t:0.05,L:9,W:6,n:6,smoke:2,sr:3,rise:0.2,glow:10},
  salamander:{t:0.06,L:11,W:7,n:6,smoke:2,sr:3,rise:0.4,glow:14}, // a spit of fire out of its jaws
  halftrack:{t:0.04,L:10,W:5,n:6,smoke:2,sr:2.6,rise:0.1,glow:10},
  yacht:{t:0.05,L:8,W:6,n:6,smoke:2,sr:3,rise:0.2,glow:9},
  dozer:{t:0.06,L:12,W:8,n:6,smoke:5,sr:4.5,rise:0.4,glow:12}
};
// the hull's tilt on the canvas (radians, + = nose down when facing right), following the ground under it; a hovering Drifter
// follows it across the whole stretch it floats over (restY), so a crest or a gully doesn't tip it over. One in the air or a
// menu preview stays level
function hullSlope(q){
  if(q.diveA!==undefined) return q.diveA; // nose first down its tunnel (Deep Dig: dozer.js)
  if(!ground||q.preview||q.air||VEH[q.type].upright) return 0;
  const d=VEH[q.type].hover?HOVER_W:4, xa=clamp(Math.round(q.x-d),0,WORLD_W-1), xb=clamp(Math.round(q.x+d),0,WORLD_W-1);
  const y=q.y+8, c=surfAt(q.x,y); if(!(c<Infinity)||xb<=xa) return 0; // over open air it stays level
  let a=surfAt(xa,y), b=surfAt(xb,y); if(!(a<Infinity)) a=c; if(!(b<Infinity)) b=c; // hanging off an edge: tilt by the side still on ground
  return Math.atan2(b-a,xb-xa);
}
// where q's shadow lies, in its own drawing frame (drawVehicleNow scales it by VEH_S about (q.x, q.y+VEH_A)): y, how dark (k, 0..1) and
// its tilt (a, radians). A hoverer's lies on the ground right under its middle, along that ground's slope, fainter the higher it
// floats (gone at SHADOW_FADE over it) and wider (w); over open air it has none. Anything else's sits under its wheels
const SHADOW_FADE=180;
function shadowAt(q){
  if(!ground||q.preview||!VEH[q.type].hover) return {y:q.y+7,k:1,a:0,w:1};
  const g=surfAt(q.x,q.y+8); if(!(g<Infinity)) return {y:q.y+7,k:0,a:0,w:1};
  const ay=q.y+VEH_A, k=clamp(1-Math.max(0,g-1-(q.y+7))/SHADOW_FADE,0,1);
  return {y:ay+(g-1-ay)/VEH_S,k,a:Math.atan(slopeAt(q.x,g-4,10)),w:1+0.5*(1-k)};
}
// q.angle is measured from the hull; these turn it into the world's (0 = level toward the side it faces, 90 = straight up,
// past 90 = back over itself) and back, in degrees
function worldAim(q,deg=q.angle){ return deg-q.facing*hullSlope(q)*180/Math.PI; }
// a launch angle as the player reads it: its height over the horizon, so one leaning back past straight up (91°, 138°) reads as
// the same lift the other way (89°, 42°), and likewise below it (-100° reads -80°)
function shownAim(a){ return a>90?180-a:a<-90?-180-a:a; }
function hullAim(q,deg){ const r=deg+q.facing*hullSlope(q)*180/Math.PI; return r>180?r-360:r<=-180?r+360:r; }
// world position and outward direction of the drawn muzzle (or the rocket's rear, unless front is set) for shells, smoke and glow
// (building a vehicle's parts is costly and the AI asks hundreds of times a turn, so the gun's local geometry is cached per aim)
const tipCache=new Map();
function gunAt(q){
  const slope=hullSlope(q), a=worldAim(q)*Math.PI/180, phi=-q.angle*Math.PI/180;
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
// world position of the gun's pivot, and how far out its tip reaches (the aim dial rings it: render.js), or the dial's own
// centre and reach where the gun says (the Treebuchet's trebuchet: its dial rings the spoon's release point, where its shots start)
function gunPivot(q){ const {g,at}=gunAt(q), d=g.dial, o=d?at(d.x,d.y):at(g.x,g.y); o.len=VEH_S*(d?d.len:Math.hypot(g.tx-g.x,g.ty-g.y)); return o; }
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

// Die-cast finish: every vehicle is painted like a heavy die-cast model. A part's paint holds a horizon reflection (sky along its top, a
// hard dark band where the horizon would be, warm ground light glowing up underneath), a crisp clear-coat highlight on its top edges and
// a dark line under its bottom ones, and it casts a hard shadow onto the parts drawn before it. Gunmetal and steel turn to chrome.
// The parts are painted on a layer of their own (dcCv) so those shadows land only on the vehicle, then the layer goes onto the canvas
const DC_CHROME=new Set(['gun','steel']);
const DC_BOX=[-60,-62,108,80]; // the layer's window round a vehicle, in local units (x, y, w, h): wide and tall enough for a raised gun, a crown, a beating wing or the Phoenix's streamers
const DC_SHADE='rgba(10,4,18,.45)', DC_SX=0.28, DC_SY=0.55; // a part's shadow on the parts behind it, and how far it falls (away from the sun, and down)
// a colour with its saturation scaled by k
function satHex(h,k){ const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)), m=(r+g+b)/3, f=v=>clamp(Math.round(m+(v-m)*k),0,255).toString(16).padStart(2,'0'); return '#'+f(r)+f(g)+f(b); }
// a material's die-cast tones (cached; a damaged or wrecked shade of it gets its own)
const dcT=new Map();
function dcTone(name,t){ const key=name+t.hi+t.mid; let d=dcT.get(key); if(d) return d;
  if(DC_CHROME.has(name)) d={sky:'#f6f9ff',hi:mixHex(t.hi,'#ffffff',0.45),mid:t.mid,dark:mixHex(t.lo,'#05030a',0.55),lo:mixHex(t.lo,'#120c18',0.2),bounce:mixHex(t.mid,'#e0a878',0.4),edge:'#0a0610'};
  else if(name==='brass') d={sky:'#fffbe6',hi:mixHex(t.hi,'#ffffff',0.3),mid:t.mid,dark:mixHex(t.lo,'#1a0c00',0.5),lo:t.lo,bounce:mixHex(t.mid,'#ffd890',0.3),edge:'#1a0c04'};
  else if(name==='rubber') d={sky:mixHex(t.hi,'#c8d2e8',0.25),hi:t.hi,mid:t.mid,dark:t.lo,lo:t.lo,bounce:t.mid,edge:'#08060c'};
  else { const mid=satHex(t.mid,1.15); d={sky:mixHex(t.hi,'#eef3ff',0.4),hi:satHex(t.hi,1.1),mid,dark:mixHex(t.lo,'#0c0614',0.4),lo:satHex(t.lo,1.1),bounce:mixHex(mid,'#ffc890',0.28),edge:mixHex(t.lo,'#0a0610',0.6)}; }
  d.coat=mixHex(d.mid,'#ffffff',0.85); // the clear coat's light: white at 85% over the paint, as one colour
  d.g=new Map(); dcT.set(key,d); return d; }
// the horizon reflection down a part from y0 to y1 (cached per part height; dcCv's context makes them all)
function dcGrad(d,y0,y1){ const key=y0.toFixed(2)+','+y1.toFixed(2); let g=d.g.get(key); if(g) return g;
  if(d.g.size>48) d.g.clear(); // parts that move up and down (the Phoenix's body) would otherwise pile up
  g=ctx.createLinearGradient(0,y0,0,y1);
  g.addColorStop(0,d.sky); g.addColorStop(0.1,d.hi); g.addColorStop(0.4,mixHex(d.mid,d.hi,0.35)); g.addColorStop(0.44,d.dark); g.addColorStop(0.62,d.lo); g.addColorStop(0.88,d.mid); g.addColorStop(1,d.bounce);
  d.g.set(key,g); return g; }
// a four-point glint
function dcStar(x,y,r,a){ ctx.globalAlpha=a; ctx.fillStyle='#ffffff'; ctx.beginPath();
  for(let i=0;i<8;i++){ const ang=i*Math.PI/4, R=i%2?r*0.25:r; ctx.lineTo(x+Math.sin(ang)*R,y-Math.cos(ang)*R); } ctx.closePath(); ctx.fill(); ctx.globalAlpha=1; }
let dcCv=null, dcCpu=null; // dcCpu: the layer while measuring the art (artTopsAt), kept off the GPU like the canvas it goes onto
// paints parts P on the layer, then lays the layer onto ctx. o: bob, lod (device px per local unit), dead, hurt (darkening), sunSide (+1: the sun is toward local +x), roll
function dieCast(P,o){
  const M=ctx.getTransform(), [bx,by,bw,bh]=DC_BOX; let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
  for(const [u,v] of [[bx,by],[bx+bw,by],[bx,by+bh],[bx+bw,by+bh]]){ const x=M.a*u+M.c*v+M.e, y=M.b*u+M.d*v+M.f; x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
  x0=Math.max(0,Math.floor(x0)); y0=Math.max(0,Math.floor(y0)); x1=Math.min(ctx.canvas.width,Math.ceil(x1)); y1=Math.min(ctx.canvas.height,Math.ceil(y1));
  const w=x1-x0, h=y1-y0; if(w<1||h<1) return; // off the canvas
  const cpu=ctx.canvas===artCv, cv=cpu?dcCpu=scratchCv(dcCpu,w,h):dcCv=scratchCv(dcCv,w,h), L=cv.getContext('2d',{willReadFrequently:cpu});
  L.setTransform(1,0,0,1,0,0); L.clearRect(0,0,w,h); L.setTransform(M.a,M.b,M.c,M.d,M.e-x0,M.f-y0);
  const keep=ctx; ctx=L; try{ dcParts(P,o); } finally{ ctx=keep; }
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.drawImage(cv,0,0,w,h,x0,y0,w,h); ctx.restore();
}
function dcParts(P,o){
  const {bob,lod,dead,hurt}=o;
  ctx.lineJoin='round'; ctx.lineCap='round';
  for(const p of P){
    if(p.hide) continue;
    const b=p.gnd?0:bob; if(b) ctx.translate(0,b);
    if(p.zap){} // (arcs go straight onto the canvas after the layer: drawVehicleNow)
    else if(p.seam){ if(lod>=2){ // a panel gap: a dark groove with light catching its lower lip
        ctx.save(); if(p.clip) ctx.clip(p.clip); if(p.dash) ctx.setLineDash([0.9,0.9]);
        ctx.lineWidth=0.42; ctx.strokeStyle='rgba(6,3,12,.75)'; strokeLine(p.seam);
        ctx.translate(0.12,0.3); ctx.lineWidth=0.22; ctx.strokeStyle='rgba(255,255,255,.45)'; strokeLine(p.seam); ctx.restore(); } }
    else if(p.bolts){ if(lod>=3) for(const [x,y] of p.bolts){ // chrome rivets
        ctx.fillStyle='rgba(8,4,14,.6)'; ctx.beginPath(); ctx.arc(x,y,0.6,0,7); ctx.fill();
        ctx.fillStyle='#b8c2d6'; ctx.beginPath(); ctx.arc(x,y,0.46,0,7); ctx.fill(); ctx.fillStyle='#ffffff'; ctx.beginPath(); ctx.arc(x-0.15,y-0.17,0.2,0,7); ctx.fill(); } }
    else {
      let tn=dead&&p.tone!=='rubber'?TONES.dead:TONES[p.tone];
      if(hurt&&p.tone!=='lamp'&&p.tone!=='glass') tn=hurtTone(tn,hurt);
      if(p.line) dcLine(p,tn,dcTone(p.tone,tn)); else dcPart(p,tn,dcTone(p.tone,tn),o);
    }
    if(b) ctx.translate(0,-b);
  }
}
// an electric arc (zap: pts, w, a): a soft gold glow added over what is under it, a brighter gold sheath, and a white-hot core that
// tapers from w at its root to a third of that at its tip, all at strength a. No ink: light has no outline. Drawn on the canvas
// itself, over the vehicle's layer, so the glow adds to the sky too
function dcZap(z){ const {pts,w,a}=z, n=pts.length; if(a<0.02||n<2) return;
  const path=()=>{ ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<n;i++) ctx.lineTo(pts[i][0],pts[i][1]); };
  ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round'; ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=0.2*a; ctx.strokeStyle='#ffb43c'; ctx.lineWidth=w*5.5; path(); ctx.stroke();
  ctx.globalAlpha=0.45*a; ctx.strokeStyle='#ffd84a'; ctx.lineWidth=w*2.4; path(); ctx.stroke();
  ctx.globalCompositeOperation='source-over'; ctx.globalAlpha=Math.min(1,a*1.2); ctx.strokeStyle='#fffbe8';
  for(let i=1;i<n;i++){ ctx.lineWidth=w*(1-0.67*i/(n-1)); ctx.beginPath(); ctx.moveTo(pts[i-1][0],pts[i-1][1]); ctx.lineTo(pts[i][0],pts[i][1]); ctx.stroke(); }
  ctx.restore(); }
// a line part: a chrome-edged rod, except inked marks (a mouth), which stay flat
function dcLine(p,tn,d){
  if(p.tone==='ink'||p.ow===0){ ctx.strokeStyle=tn.mid; ctx.lineWidth=p.w; strokeLine(p.line); return; }
  ctx.strokeStyle=d.edge; ctx.lineWidth=p.w+0.35; strokeLine(p.line);
  ctx.strokeStyle=d.lo; ctx.lineWidth=p.w; strokeLine(p.line);
  ctx.save(); ctx.translate(0,-p.w*0.18); ctx.strokeStyle=d.hi; ctx.lineWidth=p.w*0.45; strokeLine(p.line);
  ctx.translate(0,-p.w*0.08); ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=p.w*0.15; strokeLine(p.line); ctx.restore();
}
function dcPart(p,tn,d,o){
  if(p.puff!==undefined){ ctx.globalAlpha=0.55*p.puff; ctx.fillStyle='#f4f1ee'; ctx.fill(p.p); ctx.globalAlpha=1; return; } // a soft puff of smoke
  if(p.cel&&!o.dead){ dcCel(p,tn,o); return; }
  const {lod,dead,sunSide}=o, lit=p.lamp&&!dead;
  if(p.clip){ ctx.save(); ctx.clip(p.clip); } // (only a clip needs undoing: every part sets the styles it uses)
  // its shadow, only on what is already drawn of the vehicle (detail parts sit flatter, so theirs is shorter)
  const k=p.det?0.5:1, sx=-DC_SX*sunSide*k, sy=DC_SY*k;
  ctx.globalCompositeOperation='source-atop'; ctx.fillStyle=DC_SHADE; ctx.translate(sx,sy); ctx.fill(p.p); ctx.translate(-sx,-sy); ctx.globalCompositeOperation='source-over';
  ctx.save(); ctx.clip(p.p);
  if(p.lamp){ const l=p.lamp;
    ctx.fillStyle=lit&&l.L<1?mixHex(mixHex(tn.lo,'#2a2230',0.45),tn.mid,l.L):tn.mid; ctx.fill(p.p); // dimmer between blinks
    if(lit){ const g=ctx.createRadialGradient(l.x-l.r*0.3,l.y-l.r*0.35,0,l.x,l.y,l.r); g.addColorStop(0,'#ffffff'); g.addColorStop(0.3,tn.hi); g.addColorStop(0.75,tn.mid); g.addColorStop(1,tn.lo);
      ctx.globalAlpha=l.L; ctx.fillStyle=g; ctx.fill(p.p); ctx.globalAlpha=1; } }
  else if(p.flat){ // a tube or a turning part: stacked offset fills leave bands along it, a white edge, sky, the dark horizon, paint, then shade
    const a=p.ang||0, nx=-Math.sin(a)*(Math.cos(a)<0?-1:1), ny=Math.abs(Math.cos(a))+0.35, l=Math.hypot(nx,ny), ox=nx/l, oy=ny/l;
    ctx.fillStyle='#ffffff'; ctx.fill(p.p);
    for(const [s,c] of [[0.3,d.sky],[0.75,d.dark],[0.45,d.mid],[1.1,d.lo]]){ ctx.translate(ox*s,oy*s); ctx.fillStyle=c; ctx.fill(p.p); } }
  else { const h=p.y1-p.y0, e1=Math.min(0.42,h*0.12), e2=Math.min(0.38,h*0.1);
    // the clear coat: the part's edge colour shows only along its bottom edges, white only along its top ones, the reflection between
    ctx.fillStyle=d.edge; ctx.fill(p.p);
    ctx.translate(0,-e2); ctx.clip(p.p); ctx.fillStyle=d.coat; ctx.fill(p.p);
    ctx.translate(0,e2+e1); ctx.fillStyle=dcGrad(d,p.y0,p.y1); ctx.fill(p.p); ctx.translate(0,-e1);
    if(p.side&&h>3.5){ // window light slanting across the big panels, on the sun's side
      if(sunSide>0) ctx.scale(-1,1);
      ctx.fillStyle='rgba(255,255,255,.26)';
      for(const [x,w] of [[-13,3.2],[-7.6,1.2]]){ ctx.beginPath(); ctx.moveTo(x,p.y0-1); ctx.lineTo(x+w,p.y0-1); ctx.lineTo(x+w-h*0.55,p.y1+1); ctx.lineTo(x-h*0.55,p.y1+1); ctx.closePath(); ctx.fill(); }
      if(sunSide>0) ctx.scale(-1,1); }
    if(p.tire){ const {x,y,r,rot}=p.tire, n=Math.round(r*2.2); ctx.strokeStyle='rgba(4,2,8,.6)'; ctx.lineWidth=0.6; ctx.beginPath(); // tread blocks
      for(let i=0;i<n;i++){ const c=Math.cos(rot+i*2*Math.PI/n), s=Math.sin(rot+i*2*Math.PI/n); ctx.moveTo(x+c*r,y+s*r); ctx.lineTo(x+c*(r-1.2),y+s*(r-1.2)); } ctx.stroke(); }
    if(p.rim){ const {x,y,r,n,rot}=p.rim; ctx.strokeStyle='#2a2e3c'; ctx.lineWidth=Math.min(0.85,r*0.3); ctx.beginPath(); // spokes, and a chrome glint round the rim
      for(let i=0;i<n;i++){ const c=Math.cos(rot+i*2*Math.PI/n), s=Math.sin(rot+i*2*Math.PI/n); ctx.moveTo(x,y); ctx.lineTo(x+c*r,y+s*r); } ctx.stroke();
      ctx.lineWidth=0.35; ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(x,y,r*0.82,Math.PI*1.1,Math.PI*1.6); ctx.stroke(); }
    if(p.belt) treadCleats(p.belt,o.roll,'rgba(4,2,8,.65)');
  }
  ctx.restore();
  if(!dead&&lod>=2.5){ if(p.gl) dcStar(p.gl[0]+1,p.gl[1]+0.6,1.5,0.95); else if(lit) dcStar(p.lamp.x-p.lamp.r*0.3,p.lamp.y-p.lamp.r*0.35,p.lamp.r*0.9,0.9*p.lamp.L); }
  ctx.lineWidth=0.3; ctx.strokeStyle=d.edge; ctx.globalAlpha=0.8; ctx.stroke(p.p); ctx.globalAlpha=1; // a fine edge round every part
  if(p.clip) ctx.restore();
}

// Cel finish (the Dragon): three flat bands (a light rim along the top, the paint, a hard shade along the bottom), a hard shadow onto
// the parts before it and a bold ink line. A wreck falls back to the die-cast finish in the wreck's grey
function dcCel(p,tn,o){
  const {sunSide}=o, h=Math.max(0.5,p.y1-p.y0), s=Math.min(2.2,Math.max(0.5,h*0.3)), r=Math.min(0.9,Math.max(0.3,h*0.12));
  if(p.clip){ ctx.save(); ctx.clip(p.clip); }
  const small=p.det&&h<4; // small details (claws, flame tips, fangs): too small for a shadow or bands to show
  if(!small){ const k=p.det?0.4:0.8; ctx.globalCompositeOperation='source-atop'; ctx.fillStyle=p.shade||'rgba(60,8,30,.38)';
    ctx.translate(-0.4*sunSide*k,0.6*k); ctx.fill(p.p); ctx.translate(0.4*sunSide*k,-0.6*k); ctx.globalCompositeOperation='source-over'; }
  if(small){ ctx.fillStyle=tn.mid; ctx.fill(p.p); }
  else { ctx.save(); ctx.clip(p.p);
  ctx.fillStyle=tn.lo; ctx.fill(p.p); // the shade, left showing along the bottom
  ctx.translate(0,-s); ctx.clip(p.p); ctx.translate(0,s); ctx.fillStyle=tn.hi; ctx.fill(p.p); // the rim, left showing along the top
  ctx.translate(-sunSide*0.2,r); ctx.clip(p.p); ctx.translate(sunSide*0.2,-r); ctx.fillStyle=tn.mid; ctx.fill(p.p);
  ctx.restore(); }
  ctx.lineWidth=p.det?0.34:0.55; ctx.strokeStyle=p.ink||'#3a0c18'; ctx.stroke(p.p);
  if(p.clip) ctx.restore();
}

// A settled wreck (WRECK_STILL seconds after it went, and nothing moving it) looks the same every frame, yet drew as much as a live
// vehicle (1.5-5 ms each without the GPU, and a team battle piles them up). So on the battlefield it is drawn once into a sprite
// of its own, at the same density and the same sub-pixel offset as the canvas (the ground's transform sits on whole device pixels:
// camTransform), and copied in after that; anything it shows changing (the key) draws it again. A hit flash, a shove, a fall or a
// sink draws it directly, as do the other canvases (rim light, menu, results).
// A live vehicle standing by (not the one aiming, and nothing moving it) is cached the same way, but its idle life (lamps, sway,
// bob, wing beats, a propeller) is drawn again LIVE_HZ times a second, each vehicle at its own moment, so a crowd of eight costs
// about two vehicles a frame. While the zoom is changing every vehicle draws directly: a sprite redrawn every frame only adds a copy
const WRECK_STILL=1.6, LIVE_HZ=15, LIVE_HZ_K={thunderbird:24,drifter:24,dragon:24}; // seconds; redraws a second (the busiest idlers more)
const OAK_ANIM=0.3+OAK_HOLD+OAK_WIND+OAK_GROW; // seconds after a throw the trebuchet arm keeps moving (oakArm)
const VEH_PAD=6, VEH_CULL=40; // local units round the sprite (bob, outlines, lamp glow); round the off-screen test (recoil, kick, muzzle flash)
// the world rect [x0,y0,x1,y1] a still vehicle paints: the die-cast window turned with the hull (and a wreck's roll) and its shadows
function vehRect(q,pad=VEH_PAD){
  const V=VEH[q.type], dead=!!q.dead, dk=dead?Math.min(1,q.deathT/0.6):0, ease=dk<1?1-Math.pow(1-dk,3):1;
  const rot=hullSlope(q)+(dead?ease*q.deathSpin*wreckRoll(q):0), c=Math.cos(rot), s=Math.sin(rot), oy=q.y+(dead?ease*wreckDrop(q):0), lift=dead?ease*4:0, [bx,by,bw,bh]=DC_BOX;
  const S=shadowAt(q), R=V.w*(0.5+0.9*S.w), sy=V.w*0.35*S.w+R*Math.abs(Math.sin(S.a)); // the contact and cast shadows
  let x0=q.x-R, x1=q.x+R, y0=S.y-sy, y1=S.y+sy;
  for(const [u,v] of [[bx,by],[bx+bw,by],[bx,by+bh],[bx+bw,by+bh]]){ const x=q.x+u*c-(v-lift)*s, y=oy+u*s+(v-lift)*c; x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
  const ay=q.y+VEH_A, k=VEH_S; // drawVehicleNow scales the whole vehicle by VEH_S about (q.x, ay)
  return [q.x+(x0-pad-q.x)*k, ay+(y0-pad-ay)*k, q.x+(x1+pad-q.x)*k, ay+(y1+pad-ay)*k];
}
function drawVehicle(q,t){
  if(q.preview||ctx.canvas!==canvas){ drawVehicleNow(q,t); return; } // menu, results, rim light, demos
  const M=ctx.getTransform();
  if(!M.b&&!M.c){ const r=vehRect(q,VEH_CULL); if(M.a*r[2]+M.e<0||M.a*r[0]+M.e>canvas.width||M.d*r[3]+M.f<0||M.d*r[1]+M.f>canvas.height) return; } // out of view
  const still=!(q.kickT>0)&&!q.air&&!q.fall&&!q.sunk&&!q.shove&&!q.towed&&!(t-q.hitAt<0.12)&&!(q.recoil>0.05)&&!(q.muzT>0);
  const idle=q.dead?q.deathT>=WRECK_STILL:!q.drv&&!(q.windT>0)&&!(q.throwS!==undefined&&q.throwS<OAK_ANIM)&&!(q===players[cur]&&(phase==='aim'||phase==='banner'));
  if(still&&idle&&drawSprite(q,t,M)) return;
  drawVehicleNow(q,t);
}
function drawSprite(q,t,M){
  const S=q.spr=q.spr||{cv:document.createElement('canvas'),key:'',a:0}, a=S.a; S.a=M.a;
  if(M.b||M.c||M.a!==a) return false; // zooming: draw directly until it holds still
  const r=vehRect(q), ex=M.a*r[0]+M.e, ey=M.d*r[1]+M.f, dx=Math.floor(ex), dy=Math.floor(ey), w=Math.ceil(M.a*r[2]+M.e)-dx+1, h=Math.ceil(M.d*r[3]+M.f)-dy+1;
  const tick=q.dead?0:Math.floor(t*(LIVE_HZ_K[q.type]||LIVE_HZ)+q.id*0.37); // a live one's idle life moves on a step at a time, each vehicle at its own moment
  const f=q.hp/VEH[q.type].hp;
  const key=[q.type,q.id,q.x,q.y,q.facing,q.angle,q.dead?1:0,q.deathSpin,q.odo,Math.round((q.recoil||0)*20),Math.round((q.ant||0)*1e3),Math.round((q.bare||0)*1e3),hullSlope(q),Math.round(shadowAt(q).y*4),
    Math.sign(SUN.x-q.x),f<0.3?2:f<0.6?1:0,tick,Math.round(M.a*1e4),Math.round(M.d*1e4),Math.round((ex-dx)*1e3),Math.round((ey-dy)*1e3)].join();
  if(S.key!==key){ S.key=key; const cv=scratchCv(S.cv,w,h); // grows only, and in SCRATCH_STEP px steps: a resize is new GPU memory, and its box grows a pixel at a time as it turns and recoils (fx.js)
    const c=cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,w,h); c.setTransform(M.a,0,0,M.d,M.e-dx,M.f-dy);
    const keep=ctx; ctx=c; try{ drawVehicleNow(q,t); } finally{ ctx=keep; } }
  ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.drawImage(S.cv,0,0,w,h,dx,dy,w,h); ctx.restore();
  S.t=t; S.dx=dx; S.dy=dy; S.w=w; S.h=h; // where it went this frame, for the rim light (fx.js)
  return true;
}
function drawVehicleNow(q,t){
  const V=VEH[q.type];
  // menu previews (q.preview) stand level and in still air, whatever the last match left behind
  const slope=hullSlope(q);
  const recoil=q.recoil||0, live=!posed(q)&&!reduceMotion;
  // squash on firing: squat then overshoot into a little stretch as the recoil dies away
  const rk=recoil/6, sq=live?0.09*rk*Math.cos((1-rk)*Math.PI*1.5):0;
  // knockback: a springy shove away from the blast plus a tip onto the far wheel, for looks only (q.x/q.y never move)
  const ku=q.kickT>0?1-q.kickT/0.4:1, kw=live&&ku<1?Math.exp(-4*ku)*Math.sin(2*Math.PI*ku)*2.25:0, kick=(q.kick||0)*kw;
  const frac=q.hp/V.hp; const dead=!!q.dead;
  const dk=dead?Math.min(1,q.deathT/0.6):0; const ease=dk<1?1-Math.pow(1-dk,3):1; // flip onto its side
  const ls=Math.sign(SUN.x-q.x)||1;
  ctx.save(); ctx.translate(q.x,q.y+VEH_A); ctx.scale(VEH_S,VEH_S); ctx.translate(-q.x,-q.y-VEH_A);
  // contact shadow and a long cast shadow away from the sun, soft to match the backdrop lighting
  const S=shadowAt(q); // (a hoverer's on the ground under it, along its slope)
  if(!q.air&&!q.fall&&!q.sunk&&S.k>0.02){ // (off the ground, the leap or the throw draws its own shadow; falling, it has none)
    ctx.save(); ctx.translate(q.x,S.y); ctx.rotate(S.a);
    const blob=(x,y,r,sy,a)=>{ const g=ctx.createRadialGradient(0,0,2,0,0,r); g.addColorStop(0,`rgba(16,14,40,${(a*S.k).toFixed(3)})`); g.addColorStop(1,'rgba(16,14,40,0)');
      ctx.save(); ctx.translate(x,y); ctx.scale(1,sy); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.fill(); ctx.restore(); };
    blob(0,0,V.w*0.7*S.w,0.35,0.45); blob(-ls*V.w*0.5,-1,V.w*0.9*S.w,0.2,0.3);
    ctx.restore();
  }
  // body frame: tilt with the slope (plus the death spin), then mirror so parts always face right
  const rot=slope+(dead?ease*q.deathSpin*wreckRoll(q):0);
  // the body bobs over planted wheels: a slow idle float, plus suspension bounce tied to distance driven (q.drv fades it in and out)
  const od=q.odo||0, bob=dead?0:(V.hover?Math.sin(t*1.7+q.x)*0.24:Math.sin(t*3+q.x)*0.4)+(live&&q.drv?q.drv*(BOUNCE[q.type]||0.7)*(Math.sin(od*0.42)*0.7+Math.sin(od*1.13+1)*0.3):0);
  ctx.save(); ctx.translate(q.x-q.facing*recoil+kick*7,q.y+(dead?ease*wreckDrop(q):0)); ctx.rotate(rot); // a dead balloon's gondola drops to the ground
  if(kick){ const px=Math.sign(kick)*V.w*0.4; ctx.translate(px,9); ctx.rotate(kick*0.1); ctx.translate(-px,-9); }
  if(sq){ ctx.translate(0,9); ctx.scale(1+sq*0.6,1-sq); ctx.translate(0,-9); } // anchored at the wheels
  if(dead) ctx.translate(0,-ease*4);
  ctx.scale(q.facing,1);
  // a wreck's barrel drops
  const a=dead?(q.angle*Math.PI/180)*(1-ease)+ease*0.1:q.angle*Math.PI/180;
  const phi=-a; // the aim is already the hull's
  const P=vehicleParts(q,phi,t);
  const ink=dead?'#1c1c24':VEH_INK;
  const hurt=dead?0:(frac<0.3?0.3:(frac<0.6?0.12:0)); // damaged hulls darken
  const sunSide=ls*q.facing;
  // how big a local unit is on screen, in device pixels: seams need about 2, bolts about 3, or they turn to noise
  const M0=ctx.getTransform(), lod=Math.hypot(M0.a,M0.b);
  dieCast(P,{bob,lod,dead,hurt,sunSide,roll:roll(q)});
  ctx.translate(0,bob); // the rest rides on the body
  for(const p of P) if(p.zap) dcZap(p.zap); // electric arcs, lighting up what is behind them (a layer can't: dieCast)
  // after dark lit lamps throw a small soft glow (a purely decorative extra, so it goes with the post pass)
  const nk=q.preview?0:SCENE.time.inkNight/0.55;
  if(FX.post&&!dead&&nk>0.2){ ctx.globalCompositeOperation='lighter';
    for(const p of P) if(p.lamp){ const l=p.lamp, c=p.tone==='red'?'255,90,70':'255,210,110', g=ctx.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r*4.5);
      g.addColorStop(0,`rgba(${c},${0.45*nk*l.L})`); g.addColorStop(1,`rgba(${c},0)`); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(l.x,l.y,l.r*4.5,0,7); ctx.fill(); }
    ctx.globalCompositeOperation='source-over'; }
  // flat scorch blotches and a glowing crack as HP drops (on the hovering bird's body, up where it flies)
  if(frac<0.6||dead){ ctx.save(); if(dead&&q.type==='thunderbird') ctx.translate(0,-1.5); // (on the settled Phoenix)
    else if(q.type==='thunderbird'||q.type==='dragon'&&!dead) ctx.translate(0,-BIRD_LIFT-3); else if(q.type==='dragon'){ ctx.translate(-2,-2); ctx.scale(0.7,0.7); } // on the wreck's coil
    const n=dead?6:(frac<0.3?5:3); ctx.fillStyle='rgba(38,24,30,.7)';
    for(let i=0;i<n;i++){ ctx.beginPath(); ctx.ellipse(Math.sin(i*2.1+q.id*3)*V.w*0.32,-3-((i*7+q.id*5)%9),2.4+(i%3),1.6+(i%2),i,0,7); ctx.fill(); }
    if(frac<0.3||dead){ ctx.strokeStyle='#ff9a3c'; ctx.lineWidth=0.9; ctx.beginPath(); ctx.moveTo(-6,-3); ctx.lineTo(-2,-8); ctx.lineTo(1,-4); ctx.lineTo(5,-9); ctx.stroke(); }
    ctx.restore(); }
  // hit flash: the whole silhouette goes white inside its outline for 30 ms (real time, so hit slow-mo doesn't drag it out), then
  // fades over 80 ms, never quite opaque: brief enough that the blast over it still reads
  const hf=q.preview?0:clamp(1-((t-q.hitAt)-0.03)/0.08,0,1)*(reduceMotion?0.45:0.9); // reduced motion: a soft pale wash, not a white flash
  if(hf>0){ ctx.globalAlpha=hf; ctx.fillStyle=ctx.strokeStyle='#fff';
    for(const p of P){ if(p.seam||p.bolts||p.zap||p.hide) continue; if(p.gnd) ctx.translate(0,-bob); if(p.line){ ctx.lineWidth=p.w; strokeLine(p.line); } else ctx.fill(p.p); if(p.gnd) ctx.translate(0,bob); } ctx.globalAlpha=1; }
  const M=MUZ[q.type];
  if(q.muzT>0&&!dead&&P.gun&&M.L>0){ const g=P.gun; ctx.save(); ctx.translate(M.back?g.x:g.tx,M.back?g.y:g.ty); ctx.rotate(g.phi+(M.back?Math.PI:0));
    drawBurst(M,clamp(q.muzT/M.t,0,1),ink,!reduceMotion&&Math.round(q.muzT*60)%2); ctx.restore(); }
  ctx.restore();
  ctx.restore();
}
// roots curling up round a snared vehicle's base (Root Snare): it can't drive on its next turn
function drawSnare(q,t,ink){
  const b=VEH_BOX[q.type], gy=restY(q)+8, w=b.rx*0.9, sw=reduceMotion?0:Math.sin(t*2+q.id)*0.6; if(!(gy<Infinity)) return;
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
const BOUNCE={tank:0.4,buggy:0.9,mortar:0.6,rocket:0.6,drifter:0.06,oak:0.3,frog:1.1,skunk:0.9,shrimp:0.5,thunderbird:0.06,porcupine:0.9,beetle:0.8,croc:0.6,mole:0.5,dragon:0.06,snowmobile:0.7,salamander:0.5,halftrack:0.6,yacht:0.06,dozer:0.35};
const WHIPS=new Set(['buggy','tank','snowmobile','halftrack']); // the vehicles with a whip antenna (or a flag on one) on a spring (driveTick)
// per frame, from tickEffects: d = distance driven this frame. q.drv eases the bounce in and out; the buggy's and tank's antennas
// are a damped spring (q.ant, radians, + = tip forward) leaning into the wind, dragged back while driving and flicked by recoil and knockback.
// The Phoenix's (and the Dragon's) wingbeat phase (q.flap) runs on: about once a second while it waits, faster on its turn, faster again while it moves,
// and a little faster in wind
function driveTick(q,d,dt){
  q.drv=d?Math.min(1,(q.drv||0)+dt*10):Math.max(0,(q.drv||0)-dt*6);
  if(q.type==='porcupine'&&q.bare>0&&q!==players[cur]) q.bare=Math.max(0,q.bare-dt*0.25); // its back quills grow back while it waits
  if((q.type==='thunderbird'||q.type==='dragon')&&!q.dead){ const mine=q===players[cur]&&phase!=='over'; q.flap=((q.flap||0)+dt*2*Math.PI*(1+(mine?0.6:0)+q.drv*1.1+Math.abs(wind)*0.06))%(2*Math.PI*1000); }
  if(!WHIPS.has(q.type)) return;
  const dir=Math.sign(d)*q.facing, tgt=clamp(wind*0.025*q.facing,-0.25,0.25)-dir*(0.6+Math.sin((q.odo||0)*0.42)*0.15);
  let v=q.antV||0; const k=reduceMotion?0.4:1;
  if((q.recoil||0)>(q.rc0||0)+1) v+=9*k; // body jerks back, tip lags forward
  if((q.kickT||0)>(q.kt0||0)) v-=Math.sign(q.kick||0)*q.facing*7*k;
  q.rc0=q.recoil||0; q.kt0=q.kickT||0;
  v+=((tgt-(q.ant||0))*170-v*(reduceMotion?14:3.2))*dt; q.antV=v; q.ant=clamp((q.ant||0)+v*dt,-1,1);
}
function strokeLine(pts){ ctx.beginPath(); pts.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.stroke(); }

// Health tag floating over a vehicle: the player's number on a disc in the side's red or blue, then a bar of TAG_N segments
// (each an equal share of its health) in the same colour. A hit leaves the lost part pale for TAG_HOLD s, then it drains away.
// Under the bar, the vehicle's element icon, name and HP (not on the results screen, which lists HP left).
// The vehicle whose turn it is gets a bouncing marker over it, pulsing between its side's colour and gold; a wreck's tag fades.
// Drawn TAG_S times its local units about its centre, its bottom TAG_UP above the roof or the art (tagFloor); outlines keep their world weight. The turn marker
// keeps its own size (MARK_S), whatever the tag's.
const TAG_S=1.8, TAG_UP=8, TAG_N=5, TAG_HOLD=0.4, TAG_DRAIN=1.6, MARK_S=2.4, TAG_LF=6; // drain: shares of full health per second; LF: label font
const MARK_GOLD=['#ffc933','#fff1b0'], MARK_CREAM='#fff6e0'; // the marker's gold (body, highlight) and the cream it passes on the way
const TAG_LDROP=5/TAG_S, TAG_LGAP=3/TAG_S; // the label's extra drop under the bar and extra gap between name and HP: 5 and 3 world units
// the bar's height and the badge's radius, and how far the tag reaches below its middle with its label (in its own units)
const TAG_SH=8.8, TAG_BR=9.6, TAG_BOT=Math.max(TAG_BR,TAG_SH/2+2+TAG_LF*0.55+TAG_LDROP+TAG_LF*0.6);
// The tag floats over the roof (VEH_BOX.top) or over whatever the art lifts above it at q's aim (a raised launcher, a wing, an
// antenna), whichever is higher. How high the art reaches is found by drawing the vehicle once, still, on a scratch canvas, per
// ART_STEP degrees of aim, and eased between steps; world units above q.y. Sparks that flicker don't count; a still picture's steady one does
const ART_STEP=5, artTops={}; let artCv=null;
const artKey=(type,bare)=>type+(bare?'':'/still'), artSet=(type,bare)=>artTops[artKey(type,bare)]||(artTops[artKey(type,bare)]={});
// how high type's art reaches at each aim step in ks: each drawn at ART_PX px a unit in its own ART_SQ px square of one canvas (room
// for 150 units up, 50 down and 100 either side), then all read back at once. A unit's precision: a tag's height needs no finer,
// and at 2 px a unit a step took twice as long to draw and four times as long to read back
const ART_PX=1, ART_SQ=200*ART_PX;
function artTopsAt(type,ks,bare){
  if(!artCv) artCv=document.createElement('canvas');
  const c=artCv.getContext('2d',{willReadFrequently:true}), K=ART_PX, Q=ART_SQ, up=150, S=Q*Q*4, main=ctx;
  if(artCv.width!==Q||artCv.height!==Q*ks.length){ artCv.width=Q; artCv.height=Q*ks.length; } else { c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,Q,Q*ks.length); }
  ctx=c; try{ ks.forEach((k,j)=>{ c.save(); c.beginPath(); c.rect(0,j*Q,Q,Q); c.clip(); c.setTransform(K,0,0,K,Q/2,j*Q+up*K);
    drawVehicle({preview:true,bare,id:0,team:0,slot:0,type,facing:1,hp:VEH[type].hp,angle:k*ART_STEP,x:0,y:0},0); c.restore(); }); } finally{ ctx=main; }
  let d; try{ d=c.getImageData(0,0,Q,Q*ks.length).data; } catch(e){ return ks.map(()=>0); } // (a canvas it can't read: the roof alone)
  return ks.map((k,j)=>{ for(let i=j*S+3;i<(j+1)*S;i+=4) if(d[i]>40) return up-Math.floor((i-j*S)/(Q*4))/K; return 0; });
}
// the steps of aim type can take that aren't measured yet, and measuring them
function artTodo(type,bare){ const T=artSet(type,bare), [mn,mx]=aimSpan(type), ks=[]; // (every weapon's aims: core.js)
  for(let k=Math.floor(mn/ART_STEP);k<=Math.floor(mx/ART_STEP)+1;k++) if(T[k]===undefined) ks.push(k);
  return ks; }
function artFill(type,ks,bare){ const T=artSet(type,bare); if(ks.length) artTopsAt(type,ks,bare).forEach((v,j)=>T[ks[j]]=v); }
// Every step of aim each of the match's kinds can take is measured over its first frames, one step a frame (artTick, from update):
// the steps a tag asks for first (artNeed; the tag waits for them, a frame or two: drawTag), then the rest, so a turn's sweep of
// the dial never meets one unmeasured. Measured when first needed instead, each new step stalled its frame on the read back
// (5 to 80 ms), and all of them as the match started were most of its first frame
let artWant=null; const artNeed=[]; // the match's kinds with steps left to measure; steps tags are waiting on, [type, k, bare]
function prepArtTops(types){ artWant=new Set(types); artNeed.length=0; }
function artTick(){
  if(artNeed.length){ const [type,k,bare]=artNeed.shift(); artFill(type,[k],bare); return; }
  if(!artWant) return;
  const bare=!reduceMotion;
  for(const type of artWant){ const ks=artTodo(type,bare); if(ks.length){ artFill(type,ks.slice(0,1),bare); return; } artWant.delete(type); }
  artWant=null;
}
// From boot, every kind is measured while the menu is up, ART_CHUNK steps (about 10 ms) every ART_GAP ms, so a match seldom starts
// with any left to do (all of them take a few seconds). Never during a match: its frames are what this keeps smooth
const ART_CHUNK=4, ART_GAP=30;
function idleArtTops(){
  if(playing()){ setTimeout(idleArtTops,500); return; }
  const bare=!reduceMotion, type=Object.keys(VEH).find(t=>artTodo(t,bare).length); if(!type) return;
  artFill(type,artTodo(type,bare).slice(0,ART_CHUNK),bare); setTimeout(idleArtTops,ART_GAP);
}
// how high the art reaches over q at its aim, or null while a step it needs isn't measured yet (then asked for: artTick measures it next frame)
function tagFloor(q){
  const bare=!(q.preview||reduceMotion), T=artSet(q.type,bare);
  const f=(q.angle??45)/ART_STEP, i=Math.floor(f), m=k=>{ if(T[k]===undefined&&!artNeed.some(n=>n[0]===q.type&&n[1]===k&&n[2]===bare)) artNeed.push([q.type,k,bare]); return T[k]; };
  const a=m(i), b=m(i+1); if(a===undefined||b===undefined) return null;
  return Math.max(VEH_BOX[q.type].top,a+(b-a)*(f-i));
}
// the same, measured on the spot where it isn't yet: for pictures outside a match (the results, the gallery), which have no frames to wait
function tagFloorNow(q){
  const bare=!(q.preview||reduceMotion), T=artSet(q.type,bare), f=(q.angle??45)/ART_STEP, i=Math.floor(f), m=k=>T[k]??(T[k]=artTopsAt(q.type,[k],bare)[0]);
  return Math.max(VEH_BOX[q.type].top,m(i)+(m(i+1)-m(i))*(f-i));
}
// Floating text over q stacks above its tag, clear of it, a line per slot: damage and heal numbers start in slot 0, words (a
// blast's multiplier, Snared, Reeking...) in slot 1, each taking the first slot up from there that no live text over q holds
const tagTextY=(q,k)=>q.y-(tagFloor(q)??VEH_BOX[q.type].top)-TAG_UP-(TAG_BOT+TAG_BR)*TAG_S-13-k*22;
function tagSlot(q,k){ while(texts.some(x=>x.over===q&&x.slot===k)) k++; return k; }
function tagText(q,t,c,life,k0=1){ const k=tagSlot(q,k0), tx={x:q.x,y:tagTextY(q,k),t,c,life,over:q,slot:k}; texts.push(tx); return tx; }
function drawTag(q,t){
  if(q.sunk&&q.sinkT>0.6) return; // gone under
  const T=TEAM[q.team]||TEAM[0], ink=VEH_INK, dead=!!q.dead, still=reduceMotion||dead, V=VEH[q.type];
  const hot=!dead&&q===players[cur]&&(phase==='aim'||phase==='banner');
  // the pale ghost of health just lost: snaps on a new vehicle or a heal, holds after a hit, then drains to the bar
  const f=clamp(q.hp/V.hp,0,1), dt=clamp(t-(q.tagT??t),0,0.1); q.tagT=t;
  if(q.tagHp===undefined||q.hp>q.tagHp||reduceMotion){ q.tagG=f; q.tagHold=0; }
  else if(q.hp<q.tagHp) q.tagHold=TAG_HOLD;
  q.tagHp=q.hp;
  if(q.tagHold>0) q.tagHold-=dt; else q.tagG=Math.max(f,q.tagG-TAG_DRAIN*dt);
  const sw=6, gap=1.2, sh=TAG_SH, br=TAG_BR, bw=TAG_N*sw+(TAG_N-1)*gap, W=br*2+2+bw, x0=-W/2, bx=x0+br*2+2, cx=x0+br;
  const lab=!q.preview, ly=sh/2+2+TAG_LF*0.55+TAG_LDROP, bot=lab?TAG_BOT:br; // label's middle; the tag's lowest reach
  // while it aims, the tag rises clear of the aim dial and the angle riding on it (render.js), easing up and back down
  const floor=q.preview?tagFloorNow(q):tagFloor(q); if(floor===null) return; // (its art not measured at this aim yet: next frame)
  let y=q.y-floor-TAG_UP-bot*TAG_S, lift=0;
  if(hot&&phase==='aim'){ const D=aimDial(q), top=D.y-(D.R+D.knob+D.font*1.5)-(bot+2)*TAG_S; lift=Math.max(0,y-top); }
  q.tagLift=reduceMotion?lift:(q.tagLift||0)+(lift-(q.tagLift||0))*Math.min(1,dt*10); y-=q.tagLift;
  ctx.save(); ctx.translate(q.x,y+(still?0:Math.sin(t*2+q.id*1.7)*1.2)); ctx.scale(TAG_S,TAG_S);
  const ow=OW/TAG_S; if(dead) ctx.globalAlpha=0.5;
  ctx.lineJoin='round'; ctx.lineCap='round';
  const tn=dead?TONES.dead:T;
  // the bar: an ink frame, then each segment empty, pale where just lost, and filled in the side's colour
  ctx.fillStyle=ink; ctx.beginPath(); ctx.roundRect(bx-1-ow,-sh/2-1-ow,bw+2+2*ow,sh+2+2*ow,2+ow); ctx.fill();
  for(let i=0;i<TAG_N;i++){ const x=bx+i*(sw+gap), k=clamp(f*TAG_N-i,0,1), g=clamp(q.tagG*TAG_N-i,0,1);
    ctx.fillStyle='rgba(255,255,255,.14)'; ctx.fillRect(x,-sh/2,sw,sh);
    if(g>k){ ctx.fillStyle='#fff4e6'; ctx.fillRect(x,-sh/2,sw*g,sh); }
    if(k>0){ ctx.fillStyle=tn.mid; ctx.fillRect(x,-sh/2,sw*k,sh); ctx.fillStyle=tn.hi; ctx.fillRect(x,-sh/2,sw*k,sh*0.38); ctx.fillStyle=tn.lo; ctx.fillRect(x,sh*0.2,sw*k,sh*0.3); } }
  // the player's number in front (with teams, the vehicle's number in its team), on a disc in the side's colour
  ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(cx,0,br+ow*1.2,0,7); ctx.fill();
  ctx.fillStyle=tn.mid; ctx.beginPath(); ctx.arc(cx,0,br,0,7); ctx.fill();
  ctx.fillStyle=tn.hi; ctx.beginPath(); ctx.arc(cx,0,br,Math.PI*1.05,Math.PI*1.95); ctx.fill();
  ctx.font='700 14px Fredoka, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.strokeStyle=ink; ctx.lineWidth=3.2; const num=String(setup.teamSize>1?q.slot+1:(q.team|0)+1);
  ctx.strokeText(num,cx,0.8); ctx.fillStyle='#fff'; ctx.fillText(num,cx,0.8);
  // the vehicle's name and HP, centred under the bar
  if(lab){ ctx.font='600 '+TAG_LF+'px Fredoka, sans-serif'; ctx.textAlign='left'; ctx.lineWidth=1.8;
    const a=V.name, b=Math.max(0,Math.ceil(q.hp))+' HP', wa=ctx.measureText(a).width, g=ctx.measureText(' ').width+TAG_LGAP, iw=V.el?TAG_LF*1.5:0;
    let x=bx+bw/2-(iw+wa+g+ctx.measureText(b).width)/2;
    if(V.el){ drawElemIcon(ctx,V.el,x+TAG_LF*0.6,ly,TAG_LF*0.8,1.1); x+=iw; } // its element's icon first (affinity.js)
    ctx.strokeText(a,x,ly); ctx.fillText(a,x,ly); x+=wa+g; ctx.strokeText(b,x,ly); ctx.fillText(b,x,ly); }
  ctx.globalAlpha=1;
  if(hot){ ctx.translate(0,-sh/2-1); ctx.scale(MARK_S/TAG_S,MARK_S/TAG_S); // from the frame's top edge, at the marker's own size
    const x=0, y=-4-(reduceMotion?0:Math.abs(Math.sin(t*4))*4); ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-5.5,y-8); ctx.lineTo(x+5.5,y-8); ctx.closePath();
    // 0 in the side's colour, 1 gold, by way of cream (straight across, blue to gold would pass through grey)
    const k=reduceMotion?0:(1-Math.cos(t*5))/2, tone=(a,i)=>k<0.5?mixHex(a,MARK_CREAM,k*2):mixHex(MARK_CREAM,MARK_GOLD[i],k*2-1);
    ctx.strokeStyle=ink; ctx.lineWidth=OW/MARK_S*1.4; ctx.stroke(); ctx.fillStyle=tone(T.mid,0); ctx.fill(); ctx.fillStyle=tone(T.hi,1); ctx.beginPath(); ctx.moveTo(x-3.6,y-6.8); ctx.lineTo(x+3.6,y-6.8); ctx.lineTo(x+2.4,y-5.2); ctx.lineTo(x-2.4,y-5.2); ctx.fill(); }
  ctx.restore();
}
