// Dragon redesign mockups: three alternative Dragons drawn through the game's own renderer. Loaded after vehicles.js, it wraps
// vehicleParts (a Dragon with q.alt set, or any Dragon while DRAGON_ALT is set, draws the alternative) and dcPart (two new
// finishes beside the die-cast one: soft, a matte organic gradient with scale texture, and cel, flat bands with an ink outline).
// Nothing here changes the game itself; tools/dragon-mockups/build.js bundles it into the comparison page.
'use strict';
let DRAGON_ALT=null; // forces every Dragon to one alternative (the menu card painter builds its own q)

// the new materials: B's obsidian crimson and ember belly, C's vermilion, cream-gold belly and flame mane, and bone horns
Object.assign(TONES,{
  dhorn:{hi:'#fff6e0',mid:'#e6d0a4',lo:'#a08660'}, dhorndk:{hi:'#d8c49a',mid:'#b29c74',lo:'#7a6448'},
  dbelt:{hi:'#e8b04a',mid:'#c07a26',lo:'#8a5218'},
  wyv:{hi:'#e4685a',mid:'#a3283a',lo:'#4a0e1e'}, wyvdk:{hi:'#8a3440',mid:'#5a1628',lo:'#2a0612'},
  wyvweb:{hi:'#ffa060',mid:'#c8402e',lo:'#5e1220'}, ember:{hi:'#fff0a0',mid:'#ffab3c',lo:'#e0521e'},
  ser:{hi:'#ff8a5c',mid:'#e8432c',lo:'#a81e22'}, serdk:{hi:'#d0503a',mid:'#a82a24',lo:'#701418'},
  serb:{hi:'#fff8d0',mid:'#ffd770',lo:'#e2a234'}, serbl:{hi:'#e0a040',mid:'#c88628',lo:'#9a6018'},
  flame:{hi:'#fff6b0',mid:'#ffb82e',lo:'#f2621c'}, whisk:{hi:'#fff2c0',mid:'#ffd060',lo:'#c08a28'}
});

/* ---------- smooth geometry ---------- */
// a Catmull-Rom curve through pts, n samples a span
function dSpline(pts,n=8){ const o=[];
  for(let i=0;i<pts.length-1;i++){ const p0=pts[Math.max(0,i-1)], p1=pts[i], p2=pts[i+1], p3=pts[Math.min(pts.length-1,i+2)];
    for(let k=0;k<n;k++){ const t=k/n, t2=t*t, t3=t2*t;
      o.push([0,1].map(j=>0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3))); } }
  o.push(pts[pts.length-1]); return o; }
// a width profile through keys [u,w], eased between them
const dProf=keys=>u=>{ for(let i=1;i<keys.length;i++) if(u<=keys[i][0]){ const [a,wa]=keys[i-1], [b,wb]=keys[i], s=(u-a)/(b-a||1); return wa+(wb-wa)*s*s*(3-2*s); } return keys[keys.length-1][1]; };
// a body of varying width wf(u) along a curve: its outline (rounded ends), and the spine samples with their normals (+n is the
// left of travel, which is down when the curve runs toward +x)
function dTube(pts,wf,n=8){
  const s=dSpline(pts,n), cum=[0]; for(let i=1;i<s.length;i++) cum.push(cum[i-1]+Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]));
  const T=cum[cum.length-1]||1, L=[], R=[], sp=[];
  s.forEach((p,i)=>{ const a=s[Math.max(0,i-1)], b=s[Math.min(s.length-1,i+1)], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1, u=cum[i]/T, w=wf(u)/2;
    const nx=-dy/l, ny=dx/l; L.push([p[0]+nx*w,p[1]+ny*w]); R.push([p[0]-nx*w,p[1]-ny*w]); sp.push({x:p[0],y:p[1],nx,ny,tx:dx/l,ty:dy/l,u,w}); });
  const e=sp[sp.length-1], b=sp[0];
  const out=L.concat([[e.x+e.tx*e.w*0.9,e.y+e.ty*e.w*0.9]],R.reverse(),[[b.x-b.tx*b.w*0.9,b.y-b.ty*b.w*0.9]]);
  return {out,sp,at:u=>{ let i=0; while(i<sp.length-1&&sp[i+1].u<u) i++; return sp[i]; }};
}
// a closed smooth outline through pts (corners rounded off, except the indices in sharp, which stay pointed)
function dSmooth(pts,sharp){ const p=new Path2D(), n=pts.length, S=new Set(sharp||[]), mid=i=>{ const a=pts[i%n], b=pts[(i+1)%n]; return [(a[0]+b[0])/2,(a[1]+b[1])/2]; };
  const m0=mid(n-1); p.moveTo(m0[0],m0[1]);
  for(let i=0;i<n;i++){ const c=pts[i], m=mid(i); if(S.has(i)){ p.lineTo(c[0],c[1]); p.lineTo(m[0],m[1]); } else p.quadraticCurveTo(c[0],c[1],m[0],m[1]); }
  p.closePath(); return p; }
const dYb=pts=>pts.reduce((m,p)=>[Math.min(m[0],p[1]),Math.max(m[1],p[1])],[Infinity,-Infinity]);
// a pointed, curving taper (a horn, a claw, a spine, a flame) along pts from w0 wide to a point
function dTaper(pts,w0,n=6){ const t=dTube(pts,u=>w0*(1-u)+0.05,n); return {out:t.out,tip:t.sp.length}; }
const dEll=(x,y,a,b,r)=>{ const p=new Path2D(); p.ellipse(x,y,a,b,r,0,7); return p; }; // an ellipse turned by r

/* ---------- the parts list ---------- */
function dragonKit(q,phi,t,fin){
  const P=[], add=(p,tone,y0,y1,o)=>P.push(Object.assign({p,tone,y0,y1},fin,o));
  const poly=(pts,tone,o,sharp)=>{ const [a,b]=dYb(pts); add(dSmooth(pts,sharp),tone,a,b,o); };
  const taper=(pts,w0,tone,o)=>{ const k=dTaper(pts,w0); poly(k.out,tone,o,[k.tip]); };
  const flat=(pts,w,tone,o)=>P.push(Object.assign({line:pts,w,tone,ow:0},o));
  const at=(x,y,a)=>new DOMMatrix().translate(x,y).rotate(a*180/Math.PI);
  const moved=(p,m)=>{ const o=new Path2D(); o.addPath(p,m); return o; };
  const still=q.preview||reduceMotion||q.dead, rk=clamp((q.recoil||0)/6,0,1), ph=q.flap||0;
  const mine=!still&&q===players[cur], op=still?0.04:Math.max(rk*0.7,mine&&charging?0.1+0.3*power/100:0.04);
  return {P,add,poly,taper,flat,at,moved,still,rk,ph,op,mine};
}
// a bat wing in its own frame from the shoulder (sx,sy) turned by a: a curved arm bone to the wrist, four curved finger bones
// fanning out from it, and the membrane between them scalloped in smooth arcs. k scales it; o carries the finish
function dWing(K,sx,sy,a,k,bone,web,o={},thumb=true){
  const W=([u,v])=>turn(sx,sy,a,[[u*k,v*k]])[0], wrist=[17,2.8], tips=[[27.5,0.6],[25.4,-6.4],[19.4,-10.6],[11,-10]], root=[0,-3.6];
  const p=new Path2D(), M=(x)=>W(x); let c=M([0,2.2]); p.moveTo(c[0],c[1]);
  const q1=M([9,4.8]), w1=M([wrist[0],wrist[1]+1.1]); p.quadraticCurveTo(q1[0],q1[1],w1[0],w1[1]);
  const q2=M([23,3.4]), t0=M(tips[0]); p.quadraticCurveTo(q2[0],q2[1],t0[0],t0[1]);
  const seq=tips.slice(1).concat([root]); let prev=tips[0];
  for(const nx of seq){ const m=[(prev[0]+nx[0])/2,(prev[1]+nx[1])/2], cpt=[m[0]+(wrist[0]-m[0])*0.38,m[1]+(wrist[1]-m[1])*0.38], C=M(cpt), N=M(nx); p.quadraticCurveTo(C[0],C[1],N[0],N[1]); prev=nx; }
  p.closePath();
  const all=[[0,2.2],[9,4.8],wrist,...tips,root].map(M), [y0,y1]=dYb(all);
  K.add(p,web,y0,y1,Object.assign({wing:true},o.web));
  // bones: the arm thick at the shoulder, the fingers tapering to their tips with a slight curve
  const arm=dTube([[0,0.4],[9,3.2],wrist].map(M),u=>(2.6-u*1.1)*k);
  K.poly(arm.out,bone,o.bone);
  for(const tp of tips){ const m=[(wrist[0]+tp[0])/2,(wrist[1]+tp[1])/2], d=[tp[0]-wrist[0],tp[1]-wrist[1]], l=Math.hypot(...d);
    K.taper([wrist,[m[0]-d[1]/l*0.9,m[1]+d[0]/l*0.9],tp].map(M),1.3*k,bone,o.bone); }
  if(thumb){ const b=M([wrist[0]+0.6,wrist[1]+0.8]); K.taper([b,M([wrist[0]+1.6,wrist[1]+3.4]),M([wrist[0]+3.8,wrist[1]+4.2])],1.1*k,'dhorn',Object.assign({det:true},o.bone)); }
  return M;
}
// jaws in their own frame along the aim, from (bx,by): the upper jaw, the lower one hinged at the gape and opening by op with fire
// glowing inside, teeth, a nostril. len stretches the snout. Sets P.gun
function dJaws(K,q,phi,bx,by,len,tone,o={}){
  const {P,op,rk,mine}=K, M=K.at(bx,by,phi), M2=M.translate(-1.4,1).rotate(op*180/Math.PI).translate(1.4,-1), s=len/10.6;
  const jw=(pts,m,tn,oo,sharp)=>{ const ps=pts.map(([u,v])=>[u<0?u:u*s,v]), p=K.moved(dSmooth(ps,sharp),m), [y0,y1]=dYb(ps.map(([x,y])=>{ const r=m.transformPoint({x,y}); return [r.x,r.y]; }));
    P.push(Object.assign({p,tone:tn,flat:true,ang:phi,y0,y1},o.fin,oo)); };
  if(op>0.08) P.push({p:K.moved(polyP([[-1.4,1],[8*s,1.2],turn(-1.4,1,op,[[9.6*s,0.6]])[0]]),M),tone:mine&&charging||rk>0.2?'lamp':'red',flat:true,ang:phi});
  jw([[-3,0.6],[3,0.9],[8.4,1.3],[9.6,2.1],[7,3.6],[1,4],[-3,3.2]],M2,tone,{}); // lower jaw
  for(const x of [2.2,5.4]) jw([[x,1.1],[x+0.8,-0.5],[x+1.6,1.1]],M2,'ivory',{det:true},[1]);
  jw(o.upper||[[-3.4,-3.8],[2.6,-4.2],[7.4,-3],[10.4,-1.4],[11,0.2],[9.6,1.1],[4,0.9],[-3,1.4]],M,tone,{});
  for(const x of [3.4,7]) jw([[x,0.8],[x+0.8,2.6],[x+1.6,0.8]],M,'ivory',{det:true},[1]);
  jw([[8.6*1,-2.2],[9.8,-1.9],[9.6,-1.3],[8.5,-1.5]],M,'ink',{det:true}); // nostril
  P.gun={x:bx,y:by,tx:bx+Math.cos(phi)*len,ty:by+Math.sin(phi)*len,phi};
  return M;
}
// goggles over the eye at (gx,gy) (the pupil looks along the aim), a strap round the head to (sx,sy); up: pushed up on the
// brow instead, the eye below them bare
function dGoggles(K,phi,gx,gy,sx,sy,r,o={}){
  K.flat([[sx,sy],[(sx+gx)/2,Math.min(sy,gy)-0.8],[gx-r+0.2,gy]],r*0.45,'leather',{det:true});
  K.add(circP(gx,gy,r),'brass',gy-r,gy+r,o); K.add(circP(gx,gy,r*0.68),'glass',gy-r*0.68,gy+r*0.68,Object.assign({det:true},o));
  if(!o.up){ K.add(circP(gx+Math.cos(phi)*0.6,gy+Math.sin(phi)*0.6,r*0.32),'ink',gy-r,gy+r,Object.assign({det:true},o)); }
  K.add(circP(gx-r*0.3,gy-r*0.34,r*0.18),'ivory',gy-r,gy,Object.assign({det:true},o));
}
const dSmoke=(K,q,t,phi,bx,by,nose)=>{ if(K.still||q.bare) return; const s=(t*0.8+q.id*0.3)%1, [nx,ny]=turn(bx,by,phi,[nose])[0];
  if(s<0.7) K.add(circP(nx+s*3,ny-s*6,0.8+s*1.6),'ivory',ny-8,ny,{det:true,puff:1-s/0.7}); };
// lifts the whole Dragon into its hover, and the finishes' own points with it
function dLift(P,dy){ moveParts(P,new DOMMatrix().translate(0,dy)); for(const p of P){ if(p.sheen) p.sheen=[p.sheen[0],p.sheen[1]+dy,p.sheen[2]]; } }

/* ---------- A: Ember, the classic stocky Dragon refined (die-cast finish, as the rest of the roster) ---------- */
function dragonA(q,phi,t){
  const K=dragonKit(q,phi,t,{}), {P,add,poly,taper,flat,still,ph,rk}=K;
  const up=still?0.62:0.5+0.8*Math.sin(ph), wa=Math.PI+up-(still?0:rk*(up+0.4)), sw=still?0:Math.sin(t*2.2+q.id)*1.3;
  dWing(K,-1.4,-15.4,wa+0.3,1.12,'dragondk','wingweb',{web:{},bone:{}});
  // far legs, in shade
  add(dEll(-7.4,-3.4,4.6,5.6,-0.5),'dragondk',-9,2.2); taper([[-6.2,0.4],[-5.6,4.4],[-3.6,6.2]],3.2,'dragondk');
  taper([[5.6,-5],[8.4,-1.8],[10.2,-2.4]],2.8,'dragondk');
  // the near haunch sits under the body's edge, so it bulges out of it rather than sitting on it
  add(dEll(-9,-2.6,5,5.6,-0.5),'dragon',-8.4,2.8); taper([[-8,0.4],[-7.2,4.2],[-5.2,5.8]],3.6,'dragon');
  // one continuous body: tail tip, rump, belly, chest, neck and into the head, an S with no seams
  const B=dTube([[-38,1+sw],[-30,-3+sw*0.7],[-21,-6+sw*0.3],[-12,-8.4],[-2,-9.4],[6,-10.4],[9.8,-14.8],[11.2,-20]],
    dProf([[0,1.2],[0.22,3.6],[0.46,10.4],[0.62,14.6],[0.74,13.4],[0.86,7.6],[1,7]]));
  const [by0,by1]=dYb(B.out), body=dSmooth(B.out); add(body,'dragon',by0,by1,{side:true,gl:[-6,-15.4]});
  // the tail's spade, a leaf turned along the tail's end
  { const e=B.sp[0], a=Math.atan2(-e.ty,-e.tx), L=turn(e.x,e.y,a,[[-1,0],[2.4,-3.4],[7,-2],[10.4,0],[7,2],[2.4,3.4]]); poly(L,'dragondk',{},[3]); }
  // a pale belly running up the throat, its scales as soft curved bands
  const bel=dTube([[-13,-2.6],[-4,-2.8],[4.6,-5],[8.8,-10],[10.4,-15]],dProf([[0,2],[0.25,7.4],[0.6,7.2],[1,3.6]]));
  { const [a,b]=dYb(bel.out); add(dSmooth(bel.out),'sun',a,b,{det:true,clip:body}); }
  for(let i=1;i<8;i++){ const s=bel.at(i/8), w=s.w*0.95; flat([[s.x-s.nx*w,s.y-s.ny*w],[s.x+s.tx*0.9,s.y+s.ty*0.9],[s.x+s.nx*w,s.y+s.ny*w]],0.42,'dbelt',{clip:body}); }
  // rounded dorsal fins along the top of the back, biggest over the shoulders, shrinking down the tail
  for(let i=0;i<9;i++){ const u=0.16+i*0.075, s=B.at(u), h=1.2+3*Math.sin(Math.min(1,u/0.7)*Math.PI*0.9), bx=s.x-s.nx*s.w*0.9, by=s.y-s.ny*s.w*0.9;
    if(u>0.58&&u<0.7) continue; // the saddle pad sits here
    taper([[bx+s.tx*1.4,by+s.ty*1.4],[bx-s.nx*h*0.6+s.tx*0.2,by-s.ny*h*0.6+s.ty*0.2],[bx-s.nx*h-s.tx*1.4,by-s.ny*h-s.ty*1.4]],2.6*(0.6+h/5),'dragondk',{det:true}); }
  // a small soft saddle pad and its girth: the only gear besides the goggles
  { const s=B.at(0.64), x=s.x-s.nx*s.w*0.5, y=s.y-s.ny*s.w*0.5; poly([[x-4.4,y-0.4],[x-2,y-2.6],[x+2.6,y-2.8],[x+4.4,y-0.8],[x+2.2,y+1.2],[x-2.8,y+1.2]],'leather',{det:true});
    flat([[x+0.6,y+1],[x+1.6,y+7],[x+1.2,y+13]],0.9,'leather',{clip:body}); }
  // near hind foot: three toes with ivory claws
  for(const [dx,dy] of [[-0.6,0.4],[1.2,0.9],[2.6,0.3]]) taper([[-5.6+dx,5.2+dy*0.4],[-4.4+dx*1.3,6.4+dy],[-3.6+dx*1.5,7.4+dy*0.6]],1.1,'ivory',{det:true});
  // near foreleg, tucked under the chest as it flies
  taper([[4,-6.6],[7.4,-2.6],[10,-3.6],[11.2,-5]],3.4,'dragon');
  // the head: a rounded skull with a heavy brow, a membrane frill at the cheek, two horns curving back
  const hx=12.4, hy=-21.6;
  taper([[hx-3,hy-2.6],[hx-7.4,hy-5.4],[hx-12,hy-5],[hx-14.6,hy-2.2]],2.2,'dhorndk'); // far horn
  poly([[hx-2,hy+1.6],[hx-8.6,hy-0.6],[hx-6.2,hy+1.4],[hx-9.6,hy+3.2],[hx-5.4,hy+3.4],[hx-7.4,hy+5.2],[hx-1.8,hy+4.4]],'wingweb',{},[1,3,5]);
  const skull=[[hx-4.8,hy+1.6],[hx-4.6,hy-2.8],[hx-1.6,hy-5.4],[hx+2.8,hy-5.2],[hx+5.4,hy-3],[hx+5.6,hy+1.4],[hx+2,hy+4.4],[hx-2.8,hy+4.2]];
  { const [a,b]=dYb(skull); add(dSmooth(skull),'dragon',a,b,{side:true,gl:[hx-2,hy-4.4]}); }
  dJaws(K,q,phi,hx+3,hy+1,10.6,'dragon');
  taper([[hx-2,hy-3.8],[hx-6.6,hy-7.4],[hx-11.6,hy-7.6],[hx-15,hy-5]],2.8,'dhorn'); // near horn
  dGoggles(K,phi,hx+1.6,hy-1.6,hx-4.2,hy-0.6,2.4);
  flat([[hx-1.4,hy-4.2],[hx+1.6,hy-4.8],[hx+4.2,hy-3.6]],1,'dragondk',{det:true}); // the brow
  dSmoke(K,q,t,phi,hx+3,hy+1,[9.2,-1.8]);
  dWing(K,-3,-14.4,wa,1.3,'dragon','wingweb',{web:{},bone:{}});
  dLift(P,-BIRD_LIFT+(still?0:Math.cos(ph)*0.7));
  return P;
}

/* ---------- B: Cinder Wyvern, sleek and long-necked, its wings its arms (soft organic finish) ---------- */
function dragonB(q,phi,t){
  const F={soft:true}, K=dragonKit(q,phi,t,F), {P,add,poly,taper,flat,still,ph,rk}=K;
  const up=still?0.7:0.55+0.85*Math.sin(ph), wa=Math.PI+up-(still?0:rk*(up+0.4)), sw=still?0:Math.sin(t*1.9+q.id)*1.6;
  const memb={soft:true,alpha:0.9,veins:true}, bn={soft:true};
  dWing(K,0.6,-15.6,wa+0.32,1.28,'wyvdk','wyvweb',{web:memb,bone:bn});
  // far leg
  add(dEll(-6.6,-4.6,4,5.2,-0.6),'wyvdk',-9.6,0.6,F); taper([[-5.6,-1],[-7.2,3],[-4.8,5.6]],2.6,'wyvdk');
  add(dEll(-8,-4.2,4.2,5,-0.6),'wyv',-9,0.8,F); taper([[-7.4,-1.2],[-9.4,2.8],[-6.4,5.4]],3,'wyv',F);
  // a lean body flowing into a long S of a neck, and back into a whip of a tail
  const B=dTube([[-44,-3+sw],[-35,-6+sw*0.6],[-25,-8.4+sw*0.2],[-14,-9.6],[-4,-10.4],[3.4,-12.6],[6.8,-17.6],[7.6,-23],[10.6,-27.4]],
    dProf([[0,0.8],[0.3,3.2],[0.5,8.6],[0.6,11.2],[0.7,9.6],[0.8,5.6],[0.9,4.8],[1,5.4]]));
  const [by0,by1]=dYb(B.out), body=dSmooth(B.out); add(body,'wyv',by0,by1,Object.assign({scales:1.3,sheen:[-6,-15,9]},F));
  // an arrowhead tip on the tail, in the wing membrane
  { const e=B.sp[0], a=Math.atan2(-e.ty,-e.tx); poly(turn(e.x,e.y,a,[[-0.6,0],[1.6,-3.6],[8,0],[1.6,3.6]]),'wyvweb',F,[1,2,3]); }
  // the ember belly, glowing warm all down the throat
  const bel=dTube([[-17,-5.4],[-6,-5.6],[2.4,-7.6],[5.6,-13],[6.4,-19],[8.4,-24.4]],dProf([[0,1.4],[0.25,5],[0.55,5.2],[1,2.4]]));
  { const [a,b]=dYb(bel.out); add(dSmooth(bel.out),'ember',a,b,{soft:true,det:true,clip:body,glow:'rgba(255,240,170,.55)'}); }
  for(let i=1;i<10;i++){ const s=bel.at(i/10), w=s.w*0.95; flat([[s.x-s.nx*w,s.y-s.ny*w],[s.x+s.tx*0.7,s.y+s.ty*0.7],[s.x+s.nx*w,s.y+s.ny*w]],0.32,'lava',{clip:body}); }
  // a membrane crest down the back of the neck, in thin curved spines
  for(let i=0;i<7;i++){ const u=0.7+i*0.04, s=B.at(u), h=2.2+1.6*Math.sin(i/6*Math.PI), bx=s.x-s.nx*s.w*0.85, by=s.y-s.ny*s.w*0.85;
    taper([[bx+s.tx*1.2,by+s.ty*1.2],[bx-s.nx*h*0.7,by-s.ny*h*0.7],[bx-s.nx*h-s.tx*2.2,by-s.ny*h-s.ty*2.2]],2,'wyvweb',{soft:true,det:true}); }
  for(let i=0;i<6;i++){ const u=0.3+i*0.05, s=B.at(u), h=1+0.9*Math.sin(i/5*Math.PI), bx=s.x-s.nx*s.w*0.85, by=s.y-s.ny*s.w*0.85;
    taper([[bx+s.tx,by+s.ty],[bx-s.nx*h-s.tx*1.4,by-s.ny*h-s.ty*1.4]],1.6,'wyvdk',{soft:true,det:true}); }
  // near talons, hanging as it hovers
  for(const [dx,dy] of [[-0.4,0.2],[1.4,0.8],[2.8,0.2]]) taper([[-6.8+dx,5.2+dy*0.4],[-5.6+dx*1.3,6.6+dy],[-4.8+dx*1.5,7.6+dy*0.4]],1,'dhorn',{soft:true,det:true});
  // the head: a long narrow skull, one long sweep of horn, goggles pushed up on the brow and a bare amber eye
  const hx=12.4, hy=-28.6;
  taper([[hx-2.6,hy-1.6],[hx-8,hy-3.4],[hx-14,hy-2.4],[hx-18,hy+0.6]],2,'dhorndk',{soft:true}); // far horn
  const skull=[[hx-4.6,hy+1.8],[hx-4,hy-2.2],[hx-0.8,hy-4.2],[hx+3.6,hy-3.8],[hx+6,hy-1.8],[hx+5.6,hy+1.8],[hx+1.6,hy+3.6],[hx-2.6,hy+3.6]];
  { const [a,b]=dYb(skull); add(dSmooth(skull),'wyv',a,b,Object.assign({sheen:[hx-1,hy-3,4]},F)); }
  dJaws(K,q,phi,hx+3,hy+1,13,'wyv',{fin:F,upper:[[-3.4,-3.4],[2.6,-3.6],[8,-2.6],[11,-1.4],[11.8,0.1],[10.4,1],[4,0.9],[-3,1.4]]});
  taper([[hx-1.8,hy-2.8],[hx-7.6,hy-5.6],[hx-14,hy-5],[hx-19,hy-1.4]],2.6,'dhorn',{soft:true}); // near horn
  { const ex=hx+2.4, ey=hy-0.2; add(dEll(ex,ey,1.5,1,-0.2),'lamp',ey-1,ey+1,{det:true});
    add(dEll(ex+Math.cos(phi)*0.4,ey+Math.sin(phi)*0.3,0.32,0.85,0),'ink',ey-1,ey+1,{det:true});
    flat([[ex-2.2,ey-1.2],[ex,ey-2],[ex+2.4,ey-1.2]],0.8,'wyvdk',{det:true}); }
  dGoggles(K,phi,hx+0.6,hy-4.4,hx-4.4,hy-1.6,1.9,{up:true,soft:true});
  dSmoke(K,q,t,phi,hx+3,hy+1,[11.4,-1.6]);
  dWing(K,-1,-14.4,wa,1.46,'wyv','wyvweb',{web:memb,bone:bn});
  dLift(P,-BIRD_LIFT+(still?0:Math.cos(ph)*0.9));
  return P;
}

/* ---------- C: Lantern Serpent, a long Eastern Dragon swimming through the air on its own heat (cel finish) ---------- */
function dragonC(q,phi,t){
  const F={cel:true}, K=dragonKit(q,phi,t,F), {P,add,poly,taper,flat,still,ph}=K;
  const w=still?0:ph*0.5+t*0.6, fl=i=>still?1:1+0.18*Math.sin(t*9+i*1.7+q.id);
  // the spine: up from the tail tip in two travelling waves, through the shoulders and up into the neck
  const sp=[]; for(let i=0;i<=8;i++){ const x=-42+i*5.6, a=(1-i/8)*4.4+1.2; sp.push([x,-9+a*Math.sin(i*0.95-w)-(i<2?(2-i)*1.6:0)]); }
  sp.push([9,-14],[10.4,-19.6]);
  const B=dTube(sp,dProf([[0,1.4],[0.18,4.4],[0.45,7.6],[0.8,7.6],[1,7]]));
  const [by0,by1]=dYb(B.out), body=dSmooth(B.out);
  // far legs, in shade: a pair at the hips and one at the shoulders
  const leg=(u,tone,dx)=>{ const s=B.at(u), x=s.x+s.nx*s.w*0.4+dx, y=s.y+s.ny*s.w*0.4;
    taper([[x,y],[x+1.6,y+3.6],[x+3.6,y+4.4]],3.2,tone,F);
    for(const [a,b] of [[2.6,5.2],[4.4,5.4],[5.2,4]]) taper([[x+3,y+4.2],[x+a,y+b],[x+a+0.8,y+b+0.6]],0.9,'dhorn',{cel:true,det:true}); };
  leg(0.4,'serdk',2); leg(0.82,'serdk',2.4);
  add(body,'ser',by0,by1,F);
  // its cream-gold belly band all the way down, ribbed with plates
  const bel=dTube(B.sp.map(s=>[s.x+s.nx*s.w*0.32,s.y+s.ny*s.w*0.32]).filter((_,i)=>i%3===0).concat([[B.sp[B.sp.length-1].x+1,B.sp[B.sp.length-1].y]]),dProf([[0,0.6],[0.2,2.6],[0.5,3.6],[1,3.4]]),4);
  { const [a,b]=dYb(bel.out); add(dSmooth(bel.out),'serb',a,b,{cel:true,det:true,clip:body}); }
  for(let i=2;i<22;i++){ const s=bel.at(i/22), ww=s.w*0.6; flat([[s.x-s.nx*ww,s.y-s.ny*ww],[s.x+s.tx*0.4,s.y+s.ty*0.4],[s.x+s.nx*ww,s.y+s.ny*ww]],0.3,'serbl',{clip:body}); }
  // a mane of flame down the back, flickering, and a flame tuft at the tail's end
  const flame=(x,y,ax,ay,h,i)=>{ h*=fl(i); const l=Math.hypot(ax,ay), ux=ax/l, uy=ay/l, nx=-uy, ny=ux;
    poly([[x-nx*h*0.36,y-ny*h*0.36],[x+ux*h*0.5-nx*h*0.3,y+uy*h*0.5-ny*h*0.3],[x+ux*h-nx*h*0.5+ux*0.4,y+uy*h-ny*h*0.5],[x+ux*h*0.6+nx*h*0.1,y+uy*h*0.6+ny*h*0.1],[x+nx*h*0.36,y+ny*h*0.36]],'flame',{cel:true,det:true},[2]); };
  for(let i=0;i<12;i++){ const u=0.2+i*0.058, s=B.at(u), bx=s.x-s.nx*s.w*0.8, by=s.y-s.ny*s.w*0.8; flame(bx,by,-s.nx-s.tx*0.9,-s.ny-s.ty*0.9,2.4+2.2*Math.sin(Math.min(1,u)*Math.PI*0.85),i); }
  { const e=B.sp[0]; for(const [a,h,i] of [[0.5,6,20],[0,7.4,21],[-0.5,5.4,22]]){ const c=Math.cos(a), s=Math.sin(a); flame(e.x,e.y,-e.tx*c+e.ty*s,-e.ty*c-e.tx*s,h,i); } }
  leg(0.44,'ser',0); leg(0.86,'ser',0.4);
  // the head: a broad brow over a long blunt muzzle, antler horns, a flame beard and long whiskers trailing back
  const hx=12.6, hy=-21.4;
  for(let i=0;i<4;i++) flame(hx-3.6,hy+0.6+i*1.2,-1,-0.25+i*0.28,4.4-i*0.3,30+i); // the mane behind the head
  const ant=(dx,tone)=>{ taper([[hx-1.6+dx,hy-3.4],[hx-4.6+dx,hy-7.4],[hx-9.2+dx,hy-9]],2.2,tone,{cel:true}); taper([[hx-4.4+dx,hy-6.8],[hx-4.8+dx,hy-10.2],[hx-3.4+dx,hy-12]],1.3,tone,{cel:true}); };
  ant(-1.4,'dhorndk');
  const skull=[[hx-4.4,hy+1.8],[hx-4.4,hy-2.6],[hx-1.4,hy-5],[hx+3.2,hy-4.6],[hx+5.4,hy-2.4],[hx+5.4,hy+1.6],[hx+1.6,hy+4],[hx-2.6,hy+3.8]];
  { const [a,b]=dYb(skull); add(dSmooth(skull),'ser',a,b,F); }
  const M=dJaws(K,q,phi,hx+3,hy+1,11,'ser',{fin:F,upper:[[-3.4,-4.2],[2.6,-4.4],[6.6,-3.6],[9.4,-3.6],[11.4,-1.8],[11.2,0.6],[9.6,1.1],[4,0.9],[-3,1.4]]});
  ant(0,'dhorn');
  { const tip=turn(hx+3,hy+1,phi,[[9.6,-2.2],[3.4,2.6]]), sway=still?0:Math.sin(t*2.4+q.id)*1.2, sway2=still?0:Math.sin(t*2.4+q.id+1.2)*1.4;
    const [nx,ny]=tip[0], [cx,cy]=tip[1];
    flat(dSpline([[nx,ny],[nx-2.6,ny-1.6],[nx-8,ny-1+sway],[nx-14,ny+2.4+sway*1.4],[nx-18,ny+6+sway2]],5),0.5,'whisk',{cel:true});
    flat(dSpline([[nx-0.6,ny+0.2],[nx-3.4,ny+1.8],[nx-7,ny+6+sway2],[nx-9,ny+10.4+sway*1.2]],5),0.42,'whisk',{cel:true});
    for(let i=0;i<3;i++) flame(cx-1+i*0.4,cy+0.6,-0.5+i*0.18,1,3.2-i*0.5,40+i); } // the beard
  dGoggles(K,phi,hx+1.4,hy-1.6,hx-4,hy-0.6,2.3,{cel:true});
  flat([[hx-1.2,hy-4.4],[hx+1.6,hy-5],[hx+4,hy-3.6]],1.1,'serdk',{det:true});
  dSmoke(K,q,t,phi,hx+3,hy+1,[9.6,-2.2]);
  dLift(P,-BIRD_LIFT-1+(still?0:Math.sin(w*1.3)*0.8));
  return P;
}
const DRAGON_ALTS={A:dragonA,B:dragonB,C:dragonC};

/* ---------- the two new finishes ---------- */
// soft: a matte gradient lit from above, a broad sheen on the sun's side, warm light glowing up from below, scale texture and veins
function dcSoft(p,tn,d,o){
  const {lod,sunSide}=o, h=Math.max(0.5,p.y1-p.y0);
  if(p.clip){ ctx.save(); ctx.clip(p.clip); }
  const k=p.det?0.35:0.7; ctx.globalCompositeOperation='source-atop'; ctx.fillStyle='rgba(30,4,12,.28)';
  ctx.translate(-0.3*sunSide*k,0.55*k); ctx.fill(p.p); ctx.translate(0.3*sunSide*k,-0.55*k); ctx.globalCompositeOperation='source-over';
  ctx.save(); ctx.clip(p.p); if(p.alpha) ctx.globalAlpha=p.alpha;
  const g=ctx.createLinearGradient(0,p.y0,0,p.y1); g.addColorStop(0,tn.hi); g.addColorStop(0.42,tn.mid); g.addColorStop(1,tn.lo);
  ctx.fillStyle=g; ctx.fill(p.p);
  if(p.veins&&lod>=2){ ctx.strokeStyle='rgba(255,170,90,.35)'; ctx.lineWidth=0.3; ctx.beginPath(); // the membrane's veins, faint
    for(let i=0;i<7;i++){ const y=p.y0+h*(i+0.5)/7; ctx.moveTo(-60,y); ctx.bezierCurveTo(-20,y-3,20,y+3,60,y-1); } ctx.stroke(); }
  if(p.scales&&lod>=2.2){ const r=p.scales; ctx.lineWidth=0.22; // overlapping scales, a dark lip under a light one
    for(let row=0,y=p.y0;y<p.y1+r;row++,y+=r*0.8) for(let x=-60+(row%2)*r;x<60;x+=r*2){
      ctx.strokeStyle='rgba(20,0,8,.28)'; ctx.beginPath(); ctx.arc(x,y,r,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
      ctx.strokeStyle='rgba(255,210,190,.14)'; ctx.beginPath(); ctx.arc(x,y-0.25,r,0.2*Math.PI,0.8*Math.PI); ctx.stroke(); } }
  if(p.sheen){ const [x,y,r]=p.sheen, sx=x-sunSide*r*0.25, rg=ctx.createRadialGradient(sx,y,0,sx,y,r);
    rg.addColorStop(0,'rgba(255,235,220,.42)'); rg.addColorStop(1,'rgba(255,235,220,0)'); ctx.fillStyle=rg; ctx.fill(p.p); }
  { const gg=ctx.createLinearGradient(0,p.y1-h*0.4,0,p.y1); gg.addColorStop(0,'rgba(255,140,60,0)'); gg.addColorStop(1,p.glow||'rgba(255,140,60,.32)'); ctx.fillStyle=gg; ctx.fill(p.p); }
  ctx.restore();
  ctx.lineWidth=0.32; ctx.strokeStyle=mixHex(tn.lo,'#16040a',0.55); ctx.globalAlpha=0.85; ctx.stroke(p.p); ctx.globalAlpha=1;
  if(p.clip) ctx.restore();
}
// cel: three flat bands (a light rim along the top, the paint, a hard shade along the bottom), a hard drop shadow and a bold ink line
function dcCel(p,tn,d,o){
  const {lod,sunSide}=o, h=Math.max(0.5,p.y1-p.y0), s=Math.min(2.2,Math.max(0.5,h*0.3)), r=Math.min(0.9,Math.max(0.3,h*0.12));
  if(p.clip){ ctx.save(); ctx.clip(p.clip); }
  const k=p.det?0.4:0.8; ctx.globalCompositeOperation='source-atop'; ctx.fillStyle='rgba(60,8,30,.38)';
  ctx.translate(-0.4*sunSide*k,0.6*k); ctx.fill(p.p); ctx.translate(0.4*sunSide*k,-0.6*k); ctx.globalCompositeOperation='source-over';
  ctx.save(); ctx.clip(p.p);
  ctx.fillStyle=tn.lo; ctx.fill(p.p);
  ctx.translate(0,-s); ctx.clip(p.p); ctx.translate(0,s); ctx.fillStyle=tn.hi; ctx.fill(p.p);
  ctx.translate(-sunSide*0.2,r); ctx.clip(p.p); ctx.translate(sunSide*0.2,-r); ctx.fillStyle=tn.mid; ctx.fill(p.p);
  ctx.restore();
  ctx.lineWidth=p.det?0.34:0.55; ctx.strokeStyle='#3a0c18'; ctx.stroke(p.p);
  if(p.clip) ctx.restore();
}
const dcPartBase=dcPart;
dcPart=function(p,tn,d,o){ if(p.puff!==undefined){ ctx.globalAlpha=0.55*p.puff; ctx.fillStyle='#f4f1ee'; ctx.fill(p.p); ctx.globalAlpha=1; return; } if(!o.dead){ if(p.soft) return dcSoft(p,tn,d,o); if(p.cel) return dcCel(p,tn,d,o); } return dcPartBase(p,tn,d,o); };
// line parts in a finish: cel ink marks stay flat
const vehiclePartsBase=vehicleParts;
vehicleParts=function(q,phi,t){ const k=q.type==='dragon'&&(q.alt||DRAGON_ALT); return k&&DRAGON_ALTS[k]?DRAGON_ALTS[k](q,phi,t):vehiclePartsBase(q,phi,t); };
