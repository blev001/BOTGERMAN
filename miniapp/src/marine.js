import {growth,fishDepth,swimRhythm} from "./fish-growth";
import * as T from "three";
import catalog from "../../app/worlds.json";
const {sin,cos,PI}=Math;
export function swimmer(id,age,gem=-1){
 const entry=catalog.fish[id],is=(...names)=>names.includes(entry.shape),color=entry.color,accent=entry.accent;
 const root=new T.Group(),body=new T.Group(),tail=new T.Group(),fins=[];
 root.add(body);body.add(tail);
 const stage=growth(age),m=age/6,seal=is("seal","lion","walrus"),ray=is("ray"),shark=is("hammer","shark","mega","whaleshark"),whale=is("dolphin","whale");
 const pony=is("pony"),dragon=id===46,manta=id===52,angel=is("angel"),bull=is("walrus"),lion=is("lion");
 const spread=.42+.52*stage.spread;
 const height=ray?.24:pony?.52:bull?.72:lion?.38:is("flat")?.17:is("eel")?.25:angel?.85:fishDepth(id,entry.shape)/85;
 const h=height*(1+(stage.depth-1)*(height>.68?.5:1));
 const w=ray?.66:is("flat")?.86:angel?.29:pony?.35:is("disc","tang","band","sun")?h*.49:h*.8;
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
  function line(c,r,...p){return mesh(body,new T.TubeGeometry(new T.CatmullRomCurve3(p.map(v=>new T.Vector3(...v))),32,r,9),c)}
  // Vary the tube radius along its centreline for curls, necks and tapered tips.
  function sweep(parent,c,points,start,end){
   const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
   const geo=new T.TubeGeometry(path,48,1,12),pos=geo.attributes.position;
   for(let i=0;i<=48;i++){
    const center=path.getPointAt(i/48),radius=start+(end-start)*i/48;
    for(let j=0;j<=12;j++){
     const k=i*13+j;
     const v=new T.Vector3().fromBufferAttribute(pos,k).sub(center).multiplyScalar(radius).add(center);
     pos.setXYZ(k,v.x,v.y,v.z);
    }
   }
   geo.computeVertexNormals();
   return mesh(parent,geo,c);
  }
  const length=(is("eel")?1.39:pony?.37:angel?.73:is("puff","sun","nautilus","siren")?.78:ray?.96:lion?.88:id===29?.79:1.04)*
    (seal||shark||whale||ray||is("shell","pony","siren","blob","lure")?1:[.75,.83,.92,1.04,.99,1.02,1][age]);
 const taper=.08+.17*m;
  const profile=u=>angel?1-.68*Math.abs(u):is("puff","sun","nautilus")||pony||id===29?.98:
    is("whale","whaleshark")?.91+.37*u:ray?.96-.22*u*u:.84+taper*u;
  const depth=(u)=>Math.sqrt(Math.max(0,1-u*u))*profile(u);
 const skin=new T.SphereGeometry(1,80,40),p=skin.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
   const u=p.getX(i),v=p.getY(i),z=p.getZ(i),t=profile(u);
   p.setXYZ(i,u*length,v*h*t,z*w*t);
   const c=new T.Color(color),d=new T.Color(accent),spots=sin(u*22+v*5)*cos(v*19-u*6);
   c.lerp(new T.Color("#ffefdc"),Math.max(0,-v-.16)*.85);
   if(is("seal")&&spots>.47&&v>-.28)c.copy(d);
   else if(id===26&&((u+.37)**2+(v*.74-.22)**2<.055||Math.abs(u-.46+v*.15)<.1))c.copy(d);
   else if(id===40&&sin(u*26+v*2)>.42)c.copy(d);
   else if(id===36&&sin(u*26+v*2)>.1&&v>-.32)c.copy(d);
   else if(id===45&&Math.abs(v)<.1)c.set("#364b72");
   else if(id===31&&spots>.5&&v>0)c.set("#343048");
   else if(id===49&&Math.abs(v-.15*sin(u*21))<.14)c.copy(d);
   else if(pony&&u>.31)c.lerp(new T.Color("#fff0bc"),.72);
   else if(id===5||is("spike","perch","shark","angel","mega")){
    const a=Math.sin((u+v*v*.16)*(is("band")?10:21));
    if(a>.44&&(v>-.3||is("band","angel","spike")))c.copy(d);
    else if(is("band")&&a>.16)c.set("#201c30");
   }else if((is("neon","deep")||id===2)&&Math.abs(v+.1)<.23)c.copy(d);
   else if(is("koi")&&sin(u*9-v*2)+cos(v*5+u*3)>.32)c.copy(d);
   else if((id===29||id===39)&&sin(u*(id===29?29:14)+v*2+sin(v*11)*2)>.3)c.copy(d);
   else if((id===4||id===37||is("flat","whaleshark","star","puff","ray","fan"))&&spots>.53)c.copy(d);
   else if(id===24&&Math.abs(v-.24-.19*sin(u*4))<.22)c.set("#101537");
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
  if(pony){
   const headY=.93;
   sweep(body,color,[[-.09,.19,0],[-.29,.52,0],[-.27,.81,0],[.06,headY,0]],.26,.29);
   oval(color,.12,headY,0,.45,.38,.34,-.23);
   sweep(body,color,[[.32,.9,0],[.64,.79,0],[.95,.71,0]],.19,.088);
   oval(accent,.95,.71,0,.055,.106,.105,-.2);
   oval("#482635",.99,.7,0,.028,.056,.06);
   for(let k=0;k<5;k++){
    const angle=k*.54;
    const peak=mesh(body,new T.ConeGeometry(.105,(.25+.09*(k%2))*spread,9),accent,
     .1-.56*sin(angle),.90+.37*cos(angle),0);
    peak.rotation.z=angle;
   }
   const sail=wing(body,accent,[[-.57,.28,-.39,-.04],[-.58,-.35,.03,-.39]],-.26,.28,0);
   fins.push(sail);
   for(let j=0;j<5;j++){
    const y=(j-2)*.13,r=depth(y/h);
    line("#f9d48c",.016,...[-1,-.5,0,.5,1].map(a=>[length*r*cos(a),y,w*r*sin(a)]));
   }
   tail.position.set(0,-h*.63,0);
   sweep(tail,color,[[0,0,0],[.08,-.4,0],[-.17,-.84,0],[-.64,-.8,0],[-.71,-.43,0],[-.43,-.32,0],[-.33,-.54,0],[-.5,-.59,0]],.19,.018);
   if(dragon)for(const [x,y,r] of [[-.15,1.18,.54],[-.41,.79,1.3],[-.32,.09,1.83],[.27,-.17,-1.12],[-.14,-.78,1.4],[-.59,-1.1,2.6]]){
    const leaf=wing(y<-.6?tail:body,accent,[[-.19,.24,.06,.53],[.25,.19,0,0]],x,y<-.6?y-tail.position.y:y,0);
    leaf.rotation.z=r;leaf.scale.setScalar(spread);
   }
  }
 if(is("sun"))oval(accent,-.13,-.69,0,.15,.41,.068,-.57);
 if(is("mega"))oval("#251827",.86,-.126,.14,.16,.09,.082,.14);
 if(is("whaleshark","mega","shark"))oval(color,.79,-.014,0,.37,.11,.203);
 
  if(ray){
   tail.position.x=-.69;
   sweep(tail,color,[[0,0,0],[-.45,.02,0],[-.95,.09,.14],[-1.32,.24,.05]],.088,.007);
   for(const s of [-1,1]){
    const pivot=new T.Group();body.add(pivot);fins.push(pivot);
    pivot.position.set(.02,0,s*.23);
    const plane=new T.Group();pivot.add(plane);plane.rotation.x=s*PI/2;
    plane.scale.y=.73+.27*spread;
    const flipper=wing(plane,color,manta?
      [[-.38,-.14,-.75,-.03],[-.53,.73,-1.01,1.59],[-.22,1.36,.83,.01],[.25,-.16,0,0]]:
      [[-.54,-.12,-.82,.03],[-.64,.45,-.75,1.05],[-.77,1.41,-.32,1.16],[.51,.78,.84,0]],0,0,0);
    flipper.scale.z=2.2;
    for(let j=0;j<5+Math.floor(age/2);j++){
     const v=j/7;
     oval(accent,.22-v*(manta?1:.77),.24+v*(manta?1.05:.75),-s*.053,.045,.046,.034,0,plane);
    }
    if(manta)sweep(body,color,[[.49,0,.32*s],[.95,.04,.42*s],[1.23,.14,.59*s]],.15,.025);
   }
   line("#fff3d3",.018,[.74,.146,-.17],[.83,.11,0],[.74,.146,.17]);
  }else if(seal){
   for(const s of [-1,1]){
    oval(color,-.31,0,s*.17,.48,.095,.17,0,tail).rotation.y=s*.45;
    const paddle=wing(body,color,[[.23,-.22,.1,-.51],[-.02,-.77,-.46,-.82],[-.21,-.44,-.22,.04]],.25,-h*.28,w*.61*s);
    paddle.scale.set(1,lion?1.38:bull?.78:.93,3);
    fins.push(paddle);
   }
   if(lion)sweep(body,color,[[.32,.03,0],[.59,.35,0],[.68,.84,0]],.31,.27);
  }else if(is("eel")){
   tail.position.x=-1.03;
   sweep(tail,color,[[0,0,0],[-.44,-.12,0],[-.76,-.04,.1],[-1.08,.33,.22]],.14,.012);
   if(id===37)wing(body,accent,[[-.52,.37,-1.53,.12],[-1.44,.13,-1.73,-.13]],.47,.12,0);
  }else if(!pony&&!is("nautilus","sun","shell")){
   if(whale)tail.rotation.x=PI*.29;
   if(is("flat"))tail.rotation.x=PI*.5;
    tail.scale.setScalar(spread*(is("blob")?.51:angel?.82:1));
    for(const side of [-1,1]){
     const shape=id===0?[[-.72,1.3,-.97,.58],[-1.02,.24,-.38,0]]:
      id===3?[[-.47,.96,-.98,.9],[-.78,.67,-.99,.46],[-.76,.21,-.98,0]]:
      id===1?[[-.42,.37,-.8,.79],[-1.11,.37,-1,0]]:
      id===51?[[-.38,.54,-.76,.38],[-.61,.11,-.96,0]]:
      id===19?[[-.44,.4,-.99,.91],[-.82,.41,-.5,.22],[-.88,.15,-.98,0]]:
      id===53?[[-.69,.63,-1.01,1.04],[-.88,.53,-.61,.27],[-1,.32,-.48,0]]:
      id===54?[[-.8,1.09,-.87,.55],[-.82,.22,-.48,0]]:
      angel||is("puff","flat")?[[-.21,.13,-.71,.39],[-.61,.14,-.65,0]]:
      is("sail","sword")||id===34?[[-.42,.35,-.81,.87],[-.55,.32,-.51,0]]:
      shark||whale||is("pike","swift","neon","perch","deep","wing")?[[-.37,.42,-.83,shark?.96:.57],[-.63,.24,-.48,0]]:
      [[-.63,.88,-.81,.41],[-.95,.14,-.82,0]];
     const fin=wing(tail,accent,[...shape,[-.27,-.06,0,0]],0,0,0);
     fin.scale.y=side*(shark&&side<0?.56:is("wing")&&side<0?1.65:is("neon")?.62:1);
     if(is("veil")||id===1)for(let j=1;j<4+age/2;j++){
      if(id===1)oval(color,-.81,side*j*.092,0,.047,.051,.065,0,tail);
      else oval(color,-.39,side*j*.063,0,.37,.025,.047,-side*j*.14,tail);
     }
    }
  }
  if(angel){
   for(const side of [-1,1]){
    const blade=wing(body,accent,[[-.41,.37,-1.1,.66],[-.66,.16,-.69,-.4],[-.2,-.28,0,0]],.14,side*h*.68,0);
    blade.scale.y=side*spread;
    sweep(body,"#fff1d6",[[.32,-.26,.11*side],[.2,-.78,.19*side],[-.39,-1.45,.33*side]],.027,.006);
   }
  }else if(is("puff")){
   for(let j=0;j<26;j++){
    const a=j*PI/13;
    if(cos(a)>.78)continue;
    mesh(body,new T.ConeGeometry(.067,.21*spread,7),accent,length*cos(a),h*sin(a),0).rotation.z=a-PI/2;
   }
  }else if(id===3||id===29||id===40){
   for(const side of [-1,1])wing(body,accent,[[-.26,.62,-1.39,.45],[-1.18,.19,-1.24,-.31],[-.6,-.45,0,0]],.44,h*.49*side,0).scale.y=side*spread;
  }else if(is("sail")){
   wing(body,accent,[[-.13,1.28,-1.54,1.05],[-1.29,.6,-1.4,-.12]],.48,.17,0).scale.y=spread;
  }else if(!seal&&!ray&&!pony&&!is("flat","shell","eel","nautilus","siren","blob")){
   const peak=is("sun")?.66:shark||whale?.46:.29;
   const dorsal=wing(body,shark||whale?color:accent,[[-.13,peak,-.56,peak+.04],[-.41,.2,-.77,0],[-.3,-.24,0,0]],is("pike")?-.28:.12,h*.7,0);
  dorsal.scale.set(.18+stage.spread,.28+stage.spread,1);
   if(age>=4&&!shark&&!whale&&!is("sun")){
   wing(body,accent,[[-.3,-.35,-.65,-.27],[-.4,-.17,-.41,.03]],-.04,-h*.64,0).scale.y=stage.spread
  }
   if(is("spike","perch")||id===34)for(let j=0;j<5+age;j++){
    const x=.42-j*.12;
    const size=(id===42?.95:id===34?.19:.38)*spread;
    mesh(body,new T.ConeGeometry(.064,size,7),accent,x,h*depth(x/length)+size*.29,0).rotation.z=.12+j*.054;
   }
 }
 if(is("shell")){oval(accent,-.05,.14,0,.7+.29*m,.36+.2*m,.43+.15*m);for(let i=-2;i<3;i++)oval("#da9638",i*.32,.24,Math.sqrt(1-i*i*.11)*.57,.14,.19,.04)}
  if(is("nautilus"))for(const s of [-1,1]){
   const spiral=Array.from({length:65},(_,i)=>{
    const a=i*PI/16,r=.05+i*.012;
    return [length*r*cos(a),h*r*sin(a),s*w*.98*Math.sqrt(1-r*r)];
   });
   line(accent,.037,...spiral);
  }
  const head=seal||is("shell","pony","siren");
  let ex=head?.96:length*.65,ey=h*.22,ez=w*depth(.65)*.94;
  const skullX=lion?.71:bull?.78:.87,skullY=lion?.87:bull?.4:.32;
  if(seal){
   const size=bull?.58:lion?.42:.49;
   oval(color,skullX,skullY,0,size,size*.94,size*.91);
   ex=skullX+size*.62;ey=skullY+.085;ez=size*.65;
   const nose=skullX+size;
   for(const s of [-1,1]){
    if(lion)oval(color,skullX-.19,skullY+.12,.32*s,.086,.14,.079,.28);
    if(bull)sweep(body,"#fff2ca",[[nose-.08,skullY-.14,.2*s],[nose-.04,skullY-.38,.23*s],[nose+.09,skullY-.42-.48*m,.25*s]],.079,.009);
    oval(bull?"#e4b282":lion?"#b68968":"#fff4df",nose-.035,skullY-.13,.115*s,bull?.2:.14,bull?.19:.125,bull?.21:.148);
    for(let k=0;k<3;k++)line("#49383c",.009,[nose+.06,skullY-.1,.16*s],[nose+.14,skullY-.12-k*.049,.36*s],[nose+.09,skullY-.06-k*.118,.56*s]);
   }
   oval("#231b25",nose+.104,skullY-.037,0,.083,.072,.114);
  }else if(pony){ex=.31;ey=1;ez=.286}
  else if(head){
  if(is("siren")){ex=.54;ey=.77;oval(accent,.27,.68,0,.48,.53,.42);oval("#f2af8b",.45,.68,0,.33,.32,.32);oval("#245485",.27,.28,0,.27,.32,.28);ez=.52}
  else {ey=h*.7;ez=.233;oval(color,.94,ey-.086,0,.44,.36,.33)}
 }
  if(is("sword","sail"))sweep(body,color,[[.7,0,0],[1.18,.02,0],[1.73,.09,0]],.135,.004);
  if(is("pike","dolphin")&&id!==48)oval(color,length+.04,-.058,0,id===36?.46:.34,id===4?.12:.08,.14);
  if(id===48)for(const s of [-1,1])line(accent,.013,[length*.91,0,s*.06],[length+.13,.05,s*.09],[length+.22,.13,s*.15]);
  if(is("hammer")){oval(color,.81,0,0,.31,.17,1.03);ex=.88;ey=.04;ez=.98}
  if(is("nautilus")){oval(color,.77,-.07,0,.31,.29,.32);ex=.85;ey=.03;ez=.28}
 if(is("blob"))oval(color,.97,0,0,.17,.22,.21);
 if(is("lure")){line(color,.03,[.6,.33,0],[.75,.9,0],[1,.84,0],[1.14,.68,0]);oval(accent,1.14,.66,0,.12,.12,.12).material.emissive.set(accent)}
  if(ray||is("flat")){ex=.56;ey=ray?.149:.116;ez=ray?.23:.17}
 for(const s of [-1,1]){
    if(!seal&&!ray&&!pony&&!is("siren","flat","eel")){
    const fin=oval(is("wing","star","fan","veil","spike","disc")?accent:color,.045,-h*.26,w*.77*s,.31,.075,is("wing","shell")?.82:id===42?.61:.35,.28);
   fin.scale.multiplyScalar(.57+.43*stage.spread);fin.rotation.y=-s*.69;fins.push(fin)}
    if(is("cat","nautilus"))for(let k=0;k<3;k++)line(accent,is("cat")?.016:.033,[ex+.06,ey-.12,s*ez*.68],[ex+.39,ey-.13,s*(ez+.1)],[ex+.23,ey-.17-k*.095,s*(ez+.29)]);
    const r=(seal||pony||ray||angel||is("flat")?.114:.131)*stage.eye*(shark?.77:1);
    if(ray||is("flat")){
     oval("#fff5df",ex,ey,s*ez,r*1.1,r,r*1.13);
     oval("#102038",ex+.018,ey+r*.49,s*ez,r,r*.83,r);
     oval("#ffffff",ex+.034,ey+r*1.27,s*ez+.023,r*.26,r*.2,r*.26);
     continue
    }
    if(age<3&&!head&&!is("hammer"))oval(0xff9a8b,ex-.14,ey-.14,s*(ez+.031),.09,.043,.045);
   oval("#fff7e2",ex,ey,s*ez,r*1.14,r*1.2,r);
   oval("#102038",ex+.021,ey,s*(ez+r*.41),r,r*1.04,r*.83);
   oval("#ffffff",ex+.04,ey+r*.47,s*(ez+r*1.16),r*.3,r*.3,r*.2);
 }
  if(!head&&!ray&&!is("flat","hammer","blob","lure","mega","nautilus")&&!shark){
   const lip=length*.94;
   line(0x632f39,.012,[lip-.045,-.12*h,w*.4],[lip,-.19*h,w*.27],[length*.989,-.148*h,0],[lip,-.19*h,-w*.27],[lip-.045,-.12*h,-w*.4])
 }
 if(is("mega"))for(let j=0;j<6;j++)mesh(body,new T.ConeGeometry(.049,.125,12),0xfffdee,.68+j*.05,-.135,.19-j*.018).rotation.z=PI;
 if(id===54){
   const red=0xd71235,cream=0xfff6e2;
   for(const dx of [-.08,.08,0]){
    const u=.33+dx/length;
    const loop=mesh(body,new T.TorusGeometry(h*depth(u)+.015,dx?.036:.085,12,48),dx?cream:red,u*length);
    loop.rotation.y=PI/2;loop.scale.x=w/h;
   }
   const end=wing(body,red,[[-.38,-.27,-.78,-.16],[-.8,-.25,-.78,-.38],[-.31,-.43,0,-.12]],length*.33,-h*.78,0);
   end.scale.setScalar(spread);
   for(const x of [-.72,-.63])oval(cream,x,-.272,0,.022,.104,.05,0,end);
   const star=new T.Shape();
   for(let j=0;j<10;j++){
    const a=PI*j/5,r=j%2?.48:1;
    if(j===0)star.moveTo(0,1);else star.lineTo(r*sin(a),r*cos(a));
   }
   star.closePath();
   const gold=new T.ExtrudeGeometry(star,{depth:.12,bevelThickness:.05,bevelSize:.04,bevelSegments:2});
   for(const [u,v,r] of [[-.19,.28,.16],[-.56,.04,.093],[.08,.61,.079],[.33,-.46,.088]]){
    const d=depth(u),z=w*Math.sqrt(d*d-v*v);
    for(const side of [-1,1]){
     const badge=mesh(body,gold,0xffcf18,u*length,v*h,side*(z+(u===.33?.068:.014)));
     badge.scale.setScalar(r);
     badge.lookAt(badge.position.x+u*.36,badge.position.y+v*.54,side*(z+1));
     badge.rotation.z+=u;
     badge.material.emissive.set(0x714000);
    }
   }
 }
 if(gem===2||gem===19||gem===30){
   // Seat the circlet on the skull, above the eyes and clear of the dorsal fin.
   const crown=new T.Group();
   body.add(crown);
   const u=.54,cx=length*u;
   let top=h*depth(u);
   crown.position.set(cx,top-.009,0);
   if(!head&&!is("whale"))crown.rotation.z=Math.atan(h*(depth(u+.01)-depth(u-.01))/(.02*length));
   if(head)crown.position.set(.94,ey+.26,0);
   if(is("siren"))crown.position.set(.27,1.19,0);
    if(pony)crown.position.set(.24,1.27,0);
    if(seal)crown.position.set(skullX,skullY+(bull?.51:lion?.37:.435),0);
    if(ray||is("flat"))crown.position.set(.22,h*.94,0);
   const r=Math.min(.18,length*.21),gold=gem===2?0xffc241:0x75e6ef;
   if(gem===30){
    crown.scale.setScalar(r/.18);
    sweep(crown,0xd91333,[[0,.03,0],[-.036,.19,0],[-.165,.33,0],[-.32,.19,0]],.225,.02);
    oval(0xfffaf1,0,.025,0,.273,.075,.259,0,crown);
    oval(0xfffaf1,-.32,.19,0,.092,.092,.092,0,crown);
   }else{
    mesh(crown,new T.CylinderGeometry(r*1.08,r,.09,24),gold).position.y=.024;
    for(let j=0;j<8;j++){
      const a=j*PI/4,height=j%2?.105:.175;
      mesh(crown,new T.ConeGeometry(r*.45,height,5),gold,r*cos(a),.052+height/2,r*sin(a));
    }
    for(const side of [-1,1])oval(0x146eb7,0,.065,side*r,.045,.054,.03,0,crown);
   }
 }else if(gem>=0){
   const col=catalog.solids[gem%10].color;
    // Follow the cross-section of the trunk or shell.
    const u=is("shell")?.46:pony?.15:is("nautilus")?-.24:is("siren")?-.18:.14;
   const x=u*length,ry=h*depth(u),rz=w*depth(u);
   const thickness=Math.min(.034,ry*.13,rz*.15);
   function surface(angle){
     const y=ry*sin(angle),z=rz*cos(angle);
     let scale=1;
      if(is("shell")){
        const [cx,cy,a,b,c]=[-.05,.14,.7+.29*m,.36+.2*m,.43+.15*m];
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
  body.position.x=pony||seal?0:is("eel")?.33:.15;
  const tempo=stage.tempo*swimRhythm(entry.shape);
  return {root,move(t,turn=0){
   const phase=t*tempo;
   tail.rotation.y=(seal||whale||pony?.13:is("eel")?.84:.47)*sin(phase);
   tail.rotation.z=(seal||whale?.32:pony?.19:.04)*cos(phase);
   root.rotation.y=turn-(seal||pony?.51:.28)+.14*sin(t*1.8);
   root.rotation.x=ray?.92+.08*sin(phase):is("flat")?.83:is("hammer")?.61:0;
   root.rotation.z=(.04+.1*(1-m))*sin(.63*phase);root.position.y=(pony?.145:.08)*sin(phase*.71);
   fins.forEach((fin,i)=>fin.rotation.x=(i?1:-1)*(ray?.44*sin(phase):seal?-.33*sin(phase)-.57:.31*sin(phase)+.14));
 },dispose(){root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}}
}
