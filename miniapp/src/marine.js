import {growth} from "./fish-growth";
import * as T from "three";
import catalog from "../../app/worlds.json";
const {sin,cos,PI}=Math;
export function swimmer(id,age,gem=-1){
 const entry=catalog.fish[id],is=(...names)=>names.includes(entry.shape),color=entry.color,accent=entry.accent;
 const root=new T.Group(),body=new T.Group(),tail=new T.Group(),fins=[];
 root.add(body);body.add(tail);
 const stage=growth(age),m=age/6, seal=is("seal","lion","walrus"),ray=is("ray","flat"),shark=is("hammer","shark","mega","whaleshark"),whale=is("dolphin","whale"),long=is("eel","pike","swift","neon","sail","sword")||shark||whale;
 const h=(ray?.16:long?.31:is("puff","sun","nautilus")?.82:is("disc","angel","tang","shell","deep")?.62:.46)*stage.depth,w=ray?.74:h*.75;
 const sphere=new T.SphereGeometry(1,28,20);
 function mesh(parent,g,c,x=0,y=0,z=0){
  const o=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.36,metalness:.1,side:T.DoubleSide}));
  parent.add(o);o.position.set(x,y,z);return o;
 }
 function oval(c,x,y,z,a,b,d,r=0,parent=body){
  const o=mesh(parent,sphere,c,x,y,z);o.scale.set(a,b,d);o.rotation.z=r;return o;
 }
 function wing(parent,c,points,x,y,z){
  const s=new T.Shape();s.moveTo(0,0);
  for(const [a,b,u,v] of points)s.quadraticCurveTo(a,b,u,v);
  s.closePath();
  const o=mesh(parent,new T.ExtrudeGeometry(s,{depth:.021,bevelThickness:.016,bevelSize:.014,bevelSegments:3}),c,x,y,z);
  return o;
 }
 const torus=(c,x,y,z,r,d)=>mesh(body,new T.TorusGeometry(r,d,10,40),c,x,y,z);
 function line(c,r,...p){return mesh(body,new T.TubeGeometry(new T.CatmullRomCurve3(p.map(v=>new T.Vector3(...v))),32,r,9),c)}
 const length=(is("eel")?1.43:is("puff","sun","nautilus","pony","siren")?.67:1.04)*(seal||shark||whale||is("shell","pony","siren","hammer","blob","lure")?1:[.7,.8,.93,1.08,.99,1.04,1][age]);
 const taper=.08+.17*m;
 const depth=(u)=>Math.sqrt(Math.max(0,1-u*u))*(.84+taper*u);
 const skin=new T.SphereGeometry(1,80,40),p=skin.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
   const u=p.getX(i),v=p.getY(i),z=p.getZ(i),t=.84+taper*u;
   p.setXYZ(i,u*length,v*h*t,z*w*t);
   const c=new T.Color(color),d=new T.Color(accent),spots=sin(u*22+v*5)*cos(v*19-u*6);
   c.lerp(new T.Color("#ffefdc"),Math.max(0,-v-.16)*.85);
   if(is("band","spike","perch","shark","angel","mega")){
    const a=Math.sin((u+v*v*.16)*(is("band")?10:21));
    if(a>.44&&(v>-.3||is("band","angel","spike")))c.copy(d);
    else if(is("band")&&a>.16)c.set("#201c30");
   }else if(is("neon","swift","deep")&&Math.abs(v+.1)<.23)c.copy(d);
   else if(is("koi")&&sin(u*9-v*2)+cos(v*5+u*3)>.32)c.copy(d);
   else if(is("disc")&&Math.sin(u*29+v*2+Math.sin(v*11)*2)>.4)c.copy(d);
   else if(is("pike","flat","whaleshark","star","puff","eel","ray","fan")&&spots>.68)c.copy(d);
   else if(is("tang")&&Math.abs(v-.24)<.17)c.set("#101537");
   c.lerp(new T.Color(color),1-stage.pigment);
   if(!seal&&!shark&&!whale&&!is("shell","siren","pony","nautilus","ray","flat")){
    const scales=sin(39*u+sin(v*22)*1.6)*cos(v*29);
    if(u<.4&&scales>.48)c.lerp(new T.Color(0xfff8bf),stage.pigment*.35);
    if(age>3&&v>.25&&v<.35&&Math.cos(29*u)>.72&&u<.44)c.lerp(new T.Color(0xffeb9c),.76);
   }
   colors.push(...c.toArray());
 }
 skin.setAttribute("color",new T.Float32BufferAttribute(colors,3));skin.computeVertexNormals();
 const trunk=mesh(body,skin,0xffffff);trunk.material.vertexColors=true;
 tail.position.x=-length*.78;
 if(is("siren")){
   body.rotation.z=.42;
   oval("#f2af8b",.48,.68,.21,.33,.32,.32);
   oval("#f2af8b",.48,.68,-.21,.33,.32,.32);
   for(let j=0;j<3+age;j++)oval(accent,-.01-j*.088,.74-.064*j,.21,.34,.25,.32,.65);
   for(let j=-1;j<2;j++)oval(accent,.31,.957,.25*j,.32,.125,.18,-.21);
   for(const side of [-1,1])oval("#f2af8b",.09,.29,.34*side,.33,.074,.074,.52);
 }
 if(is("pony"))oval(color,.72,.13,0,.23,.21,.19,-.28);
 if(is("sun"))oval(accent,-.13,-.69,0,.15,.41,.068,-.57);
 if(is("whale"))oval(color,.54,.07,0,.62,.34,.33);
 if(is("mega"))oval("#251827",.86,-.126,.14,.16,.09,.082,.14);
 if(is("whaleshark","mega","shark"))oval(color,.79,-.014,0,.37,.11,.203);
 
 const f=(is("veil","fan","star")?1.52:long?1.13:.9)*stage.spread;
 tail.scale.setScalar(age<2?f*1.52:f);
 if(is("pony")){
  body.rotation.z=1.19;
  line(accent,.08,[-.39,0,0],[-.96,.14,0],[-1.07,-.32,0],[-.71,-.51,0],[-.66,-.28,0],[-.83,-.24,0]);
 }else if(ray)line(color,.034,[-.6,0,0],[-1.2,.03,.13],[-1.86,.13,.32]);
 else if(!is("blob","nautilus","sun","shell")){
   if(whale||seal)tail.rotation.x=PI*.31;
   if(age===0)oval(accent,-.37,0,0,.62,.48,.075,0,tail);
   else
   for(const side of [-1,1]){
    const fork=shark||whale||seal||long;
    const tips=[
     [],[[-.64,.8,-.81,.32],[-.9,.13,-.72,0]],
     [[-.65,.66,-.81,.55],[-1,.3,-.88,0]],
     [[-.37,.42,-.85,.61],[-.63,.24,-.25,0]],
     [[-.5,.82,-.79,.61],[-.69,.2,-.55,0]],
     [[-.41,.74,-.87,.66],[-.76,.24,-.36,0]],
     [[-.36,.83,-.93,.74],[-.68,.64,-.83,.32],[-.95,.1,-.58,0]]
    ];
    const shape=fork&&age>2?[[-.37,.42,-.75,shark?.83:.55],[-.63,.24,-.48,0]]:tips[age];
    const fin=wing(tail,accent,[...shape,[-.27,-.11,0,0]],0,0,0);
    fin.scale.y=side*(shark&&side<0?.58:1);
    if(is("veil","star","fan")&&age>2)for(let j=1;j<age;j++)oval(j%2?color:accent,-.36,side*j*.07,0,.37,.11,.057,-side*j*.12,tail);
   }
 }
 if(!seal&&!ray&&!is("shell","puff","nautilus","siren","blob")){
  const peak=is("sail","angel","sun")?.87:shark||whale?.46:.29;
  const dorsal=wing(body,shark||whale?color:accent,[[-.13,peak,-.56,peak+.04],[-.41,.2,-.77,0],[-.3,-.24,0,0]],.12,h*.78,0);
  dorsal.scale.set(.18+stage.spread,.28+stage.spread,1);
  if(age>=4&&!shark&&!whale&&!is("pony","sun")){
   for(let j=0;j<age-2;j++)oval(j%2?accent:color,-.17-j*.089,h*.78,0,.045,peak*(.68+j*.097),.025,.6);
   wing(body,accent,[[-.3,-.35,-.65,-.27],[-.4,-.17,-.41,.03]],-.04,-h*.64,0).scale.y=stage.spread
  }
  if(is("spike","puff","sail","pony","perch"))for(let j=0;j<3+age;j++)oval(j%2?accent:color,.36-j*.114,h*.91,0,.04,h*.65,.024,.15+j*.084);
 }
 if(is("shell")){oval(accent,-.05,.14,0,.7+.29*m,.36+.2*m,.43+.15*m);for(let i=-2;i<3;i++)oval("#da9638",i*.32,.24,Math.sqrt(1-i*i*.11)*.57,.14,.19,.04)}
 if(is("nautilus"))for(let j=1;j<=1+age/2;j++)torus(accent,0,0,w*.89-j*j*.012,j*.136,.039);
 const head=seal||is("shell","pony","siren");
 let ex=head?.96:length*.65,ey=h*.22,ez=w*depth(.65)*.94;
 if(head){
  if(is("siren")){ex=.54;ey=.77;oval(accent,.27,.68,0,.48,.53,.42);oval("#f2af8b",.45,.68,0,.33,.32,.32);oval("#245485",.27,.28,0,.27,.32,.28);ez=.52}
  else {ey=h*.7;ez=.233;oval(color,.94,ey-.086,0,.44,.36,.33)}
 }
 if(is("sword","sail","pike","dolphin"))oval(color,length+.04,ey-.16,0,is("sword","sail")?.72:.38,.09,.13);
 if(is("pony")){
  oval(color,1,-.13,0,.092,.37,.11,.08);
  for(let n=0;n<2+Math.floor(age/2);n++)oval(accent,1.24+.12*Math.sin(n*.77),.08+n*.112,0,.08,.048,.077,-.25+n*.16)
 }
 if(is("hammer")){oval(color,.74,0,0,.24,.14,.82);ez=.78}
 if(is("blob"))oval(color,.97,0,0,.17,.22,.21);
 if(is("lure")){line(color,.03,[.6,.33,0],[.75,.9,0],[1,.84,0],[1.14,.68,0]);oval(accent,1.14,.66,0,.12,.12,.12).material.emissive.set(accent)}
 if(ray){ey=.12;ez=.52}
 for(const s of [-1,1]){
   if(!is("siren")){
   const fin=oval(is("wing","star","fan","veil")?accent:color,.045,-h*.26,w*.77*s,ray?.59:.31,.075,ray?1.1:is("wing","shell")?.82:.35,.28);
   fin.scale.multiplyScalar(.57+.43*stage.spread);fin.rotation.y=-s*.69;fins.push(fin)}
   if(is("walrus")&&age>=2)oval("#fff2ca",1.24,ey-.21-.25*m,s*.13,.062,.33*m,.064,.14);
   if(is("cat","nautilus")||seal)for(let k=0;k<3;k++)line(accent,seal?.009:.016,[ex+.16,ey-.12,s*ez],[ex+.39,ey-.13,s*(ez+.1)],[ex+(seal?.46:.16),ey-.17-k*.095,s*(ez+.29)]);
   const r=(.131*stage.eye)*(shark?.72:1);
   if(age<3&&!ray&&!is("hammer"))oval(0xff9a8b,ex-.14,ey-.14,s*(ez+.031),.09,.043,.045);
   oval("#fff7e2",ex,ey,s*ez,r*1.14,r*1.2,r);
   oval("#102038",ex+.021,ey,s*(ez+r*.41),r,r*1.04,r*.83);
   oval("#ffffff",ex+.04,ey+r*.47,s*(ez+r*1.16),r*.3,r*.3,r*.2);
 }
 if(!head&&!ray&&!is("hammer","blob","lure","mega","nautilus")&&!shark){
   const lip=length*.94;
   line(0x632f39,.012,[lip-.045,-.12*h,w*.4],[lip,-.19*h,w*.27],[length*.989,-.148*h,0],[lip,-.19*h,-w*.27],[lip-.045,-.12*h,-w*.4])
 }
 if(seal)oval("#191620",1.358,ey-.078,0,.074,.065,.09);
 if(is("mega"))for(let j=0;j<6;j++)mesh(body,new T.ConeGeometry(.049,.125,12),0xfffdee,.68+j*.05,-.135,.19-j*.018).rotation.z=PI;
 if(gem===2||gem===19){
   // Seat the circlet on the skull, above the eyes and clear of the dorsal fin.
   const crown=new T.Group();
   body.add(crown);
   const u=.54,cx=length*u;
   let top=h*depth(u);
   if(is("whale"))top=Math.max(top,.41);
   crown.position.set(cx,top-.009,0);
   if(!head&&!is("whale"))crown.rotation.z=Math.atan(h*(depth(u+.01)-depth(u-.01))/(.02*length));
   if(head)crown.position.set(.94,ey+.26,0);
   if(is("siren"))crown.position.set(.27,1.19,0);
   if(is("pony")){crown.position.set(1.34,ey-.04,0);crown.rotation.z=-PI/2}
   const r=Math.min(.18,length*.21),gold=gem===2?0xffc241:0x75e6ef;
   mesh(crown,new T.CylinderGeometry(r*1.08,r,.09,24),gold).position.y=.024;
   for(let j=0;j<8;j++){
     const a=j*PI/4,height=j%2?.105:.175;
     mesh(crown,new T.ConeGeometry(r*.45,height,5),gold,r*cos(a),.052+height/2,r*sin(a));
   }
   for(const side of [-1,1])oval(0x146eb7,0,.065,side*r,.045,.054,.03,0,crown);
 }else if(gem>=0){
   const col=catalog.solids[gem%10].color;
   // Follow the same cross-section as the tapered trunk, including the shell or whale forehead.
   const u=is("shell")?.46:is("pony")?.39:is("nautilus")?-.24:is("siren")?-.18:.14;
   const x=u*length,ry=h*depth(u),rz=w*depth(u);
   const thickness=Math.min(.034,ry*.13,rz*.15);
   function surface(angle){
     const y=ry*sin(angle),z=rz*cos(angle);
     let scale=1;
     if(is("shell","whale")){
       const [cx,cy,a,b,c]=is("shell")?[-.05,.14,.7+.29*m,.36+.2*m,.43+.15*m]:[.54,.07,.62,.34,.33];
       const A=(y/b)**2+(z/c)**2,B=y*cy/(b*b),C=((x-cx)/a)**2+(cy/b)**2-1;
       scale=Math.max(scale,(B+Math.sqrt(Math.max(0,B*B-A*C)))/A);
     }
     return new T.Vector3(x,y*scale,z*scale);
   }
   const path=new T.CatmullRomCurve3(Array.from({length:64},(_,i)=>surface(i*PI/32)),true);
   mesh(body,new T.TubeGeometry(path,96,thickness,10,true),col);
   if(gem<20){
     const radius=ray?.13:Math.min(.13,ry*.38,length*.16);
     const tilt=is("siren")?-.24:is("nautilus")?.92:.48;
     for(const angle of ray?[PI/2]:[tilt,PI-tilt]){
       const point=surface(angle);
       const tangent=surface(angle+.01).sub(surface(angle-.01));
       const mount=new T.Group();
       const normal=new T.Vector3(0,-tangent.z,tangent.y).normalize();
       mount.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal);
       mount.position.copy(point).addScaledVector(normal,thickness);
       body.add(mount);
       mesh(mount,new T.TorusGeometry(radius,radius*.19,10,40),0xffc550);
       const stone=mesh(mount,new T.OctahedronGeometry(radius*1.1,gem%3),col,0,0,radius*.12);
       stone.scale.z=.54;
       stone.material.emissive.set(col).multiplyScalar(.24);
     }
   }
 }
 body.scale.setScalar(stage.size);
 body.rotation.z+=stage.pitch;
 body.position.x=.15;
 return {root,move(t,turn=0){
  tail.rotation.y=(.39+.22*m)*sin(t*stage.tempo);root.rotation.y=turn-.28+.14*sin(t*1.8);
  root.rotation.x=ray?.74:0;root.rotation.z=(.04+.1*(1-m))*sin(.63*stage.tempo*t);root.position.y=.08*sin(t*2.35);
  fins.forEach((fin,i)=>fin.rotation.x=(i?1:-1)*(.31*sin(t*stage.tempo)+.14));
 },dispose(){root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}}
}
