import {motion} from "./swim-motion";
import * as T from "three";
import {swimmer} from "./marine";
import polarWater from "../art/polar-water.webp";

function iceFloes(camera){
 const sphere=new T.SphereGeometry(1,16,12),ice=new T.CylinderGeometry(1,.93,1,11);
 const keel=new T.ConeGeometry(1,1,7),materials=new Map();
 function shape(parent,geometry,color,x,y,z,w,h,d){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,flatShading:geometry!==sphere}));
  const mesh=new T.Mesh(geometry,materials.get(color));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
  return mesh;
 }
 const navy=0x10213e,feet=0xff952c;
 function penguin(floe,x,size,angle){
  const bird=new T.Group();
  bird.position.set(x,.09,0);bird.scale.setScalar(size);bird.rotation.y=angle;floe.add(bird);
  const oval=(...args)=>shape(bird,sphere,...args);
  oval(navy,0,.46,0,.26,.45,.24);
  oval(0xfffaff,0,.41,.097,.225,.36,.19);
  oval(navy,0,.81,.04,.205,.216,.213);
  oval(feet,0,.77,.26,.082,.046,.135);
  for(const s of [-1,1]){
   oval(feet,s*.12,.028,.1,.097,.045,.155);
   oval(navy,s*.268,.46,0,.061,.27,.11).rotation.z=s*.32;
   oval(0xffffff,s*.116,.841,.213,.043,.045,.027);
   oval(0x06102a,s*.116,.84,.231,.026,.032,.018);
  }
  return bird;
 }
 const floes=[-1,1].map(side=>{
  const root=new T.Group();camera.add(root);
  shape(root,ice,0xe2f8ff,0,0,0,1,.17,.76);
  for(let i=-2;i<=2;i++){
   const h=[.85,1.42,2.24,1.65,.91][i+2];
   shape(root,keel,i%2?0x218abb:0x50cde6,i*.32,-h/2-.06,-.13,.37,h,.55).rotation.x=Math.PI;
  }
  const birds=[penguin(root,side*.18,1,-side*.94),penguin(root,-side*.38,.67,side*.73)];
  if(side<0)birds.push(penguin(root,.72,.44,.86));
  return {root,side,birds};
 });
 return (time,yaw)=>{
  const scale=Math.min(1,camera.aspect);
  for(const {root,side,birds} of floes){
   root.position.set(side*2.52*camera.aspect-yaw*.45*scale,1.17+.024*Math.sin(time*1.4+side),-7.5);
   root.scale.set(scale,scale,scale);
   root.rotation.y=-yaw;
   birds.forEach((bird,i)=>bird.rotation.z=.055*Math.sin(time*2+i*3+side));
  }
 };
}
let renderer;
export function aquarium(host,url,place,id,stage,gem,fail){
 const r=renderer??=new T.WebGLRenderer({antialias:true,alpha:true});
 r.setPixelRatio(Math.min(2,devicePixelRatio));host.appendChild(r.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,30);
  const polar=place===38;
  const drift=polar?iceFloes(camera):null;
  if(polar){camera.zoom=.78;scene.add(camera)}
 const sun=new T.DirectionalLight(0xfff5e1,2.4);sun.position.set(3,5,4);scene.add(sun,new T.HemisphereLight(0xf4ffff,0x68b4ff,2.17));
 const actor=swimmer(id,stage,gem);scene.add(actor.root);
 const texture=new T.TextureLoader().load(polar?polarWater:url,()=>{dirty=true},undefined,fail);
 texture.colorSpace=T.SRGBColorSpace;
  const u={stamp:{value:0},atlas:{value:texture},tile:{value:new T.Vector2(place%4,4-Math.floor(place%20/4))},
   polar:{value:polar},
  dark:{value:[3,6,13,15,27,30,31].includes(place)?.36:1}};
 const light=`
 uniform float stamp,dark;
 float network(vec2 p){
   vec3 q=vec3(p.x,p.y,p.x+p.y);
   for(int i=0;i<3;i++)q=mat3(-.6,.8,.2,-.4,-.3,1.,.8,.6,.35)*q*1.35+sin(q.zxy+stamp*.49);
   return pow(clamp(1.-abs(sin(q.x)+cos(q.y)+sin(q.z)),0.,1.),5.);
 }`;
 const backing=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthWrite:false,depthTest:false,
   uniforms:u,vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,1.,1.);}',
   fragmentShader:light+`
    varying vec2 v;uniform vec2 tile;uniform sampler2D atlas;uniform bool polar;
   void main(){
    vec2 p=v*.935+.0325;
    float t=stamp*.57;
     float water=polar?1.-smoothstep(.64,.66,p.y):1.;
     p+=water*vec2(.003*sin(33.*p.y+t)+.002*cos(p.y*58.-t),.0025*sin(25.*p.x+t));
     vec3 col=texture2D(atlas,polar?p:(tile+p)/vec2(4.,5.)).rgb;
    float x=p.x+(p.y-1.)*.37;
    float ray=pow(max(0.,sin(x*14.+t*.42)*.55+.45),4.)*(.54+.26*sin(x*87.+t)+.19*sin(x*213.-t));
     col+=water*dark*vec3(.46,.93,1.)*(ray*p.y*.29+network(p*vec2(5.,12.))*.115*(1.-smoothstep(.0,.32,p.y)));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`}));
 backing.frustumCulled=false;backing.renderOrder=-2;scene.add(backing);
 const surface=new T.Mesh(new T.PlaneGeometry(30,18,42,28),new T.ShaderMaterial({uniforms:u,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`uniform float stamp;varying vec2 v;void main(){v=uv;vec3 p=position;p.z=.03*sin(p.x*3.+stamp)+.037*cos(p.y*3.7-stamp*1.3);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
 fragmentShader:light+`varying vec2 v;void main(){float a=network(v*vec2(31.,22.));gl_FragColor=vec4(.54,.91,1.,dark*(.054+.37*a)*smoothstep(.05,.46,v.y));}`}));
  surface.rotation.x=Math.PI/2;surface.position.set(0,1.57,-5.7);surface.visible=!polar;scene.add(surface);

 const foam=new T.InstancedMesh(new T.SphereGeometry(1,10,9),new T.ShaderMaterial({
   transparent:true,depthWrite:false,vertexShader:'varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 n; void main(){vec3 a=normalize(n);gl_FragColor=vec4(.74,.97,1.,.62*pow(1.-max(0.,a.z),2.)+.89*pow(max(0.,dot(a,vec3(-.46,.56,.69))),32.));}'}),68);
 foam.frustumCulled=false;scene.add(foam);
 const marker=new T.Object3D(),reduce=matchMedia("(prefers-reduced-motion: reduce)");
 const sample=motion(host.parentElement);
 let dirty=true,frame=0,last=0,t=0,yaw=0,aim=0,pointer;
 const resize=new ResizeObserver(()=>{dirty=true});resize.observe(host);
 function draw(now){
   frame=requestAnimationFrame(draw);
   if(!host.clientWidth||document.hidden||(!dirty&&(now-last<42||reduce.matches)))return;
   if(dirty){r.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();dirty=false}
   if(!reduce.matches)t+=Math.min(.1,(now-last)/1000);
   last=now;u.stamp.value=t;
   yaw+=(aim-yaw)*(reduce.matches?1:.1);
   camera.position.set(Math.sin(yaw)*5,.48,Math.cos(yaw)*5);camera.lookAt(0,0,0);
   drift?.(t,yaw);
   const action=host.parentElement.dataset.effect;
   const [dx,dy,z,turn]=reduce.matches?[0,0,0,0]:sample(now/1000);
   actor.move(action==="sleep"?t*.28:t,turn);
   const node=actor.root;
    node.position.x=dx;node.position.y+=polar?dy-.75:dy;node.rotation.z+=z;
   sun.intensity=2.28+.32*Math.cos(t*2.7);
   for(let i=0;i<foam.count;i++){
    marker.position.set(3.2*Math.sin(i*12.351)+.14*Math.sin(i+t),-2.85+(i*3.57+t*(.21+.035*(i%9)))%5.7,1.35-4.4*(i%18)/18);
     marker.scale.setScalar(polar&&marker.position.y>.56?0:.011+.045*(i%8)/8);marker.updateMatrix();foam.setMatrixAt(i,marker.matrix);
   }
   foam.instanceMatrix.needsUpdate=true;
   try{r.render(scene,camera)}catch{fail()}
 }
 r.domElement.addEventListener("webglcontextlost",fail)
 r.domElement.onpointerdown=e=>{pointer=[e.clientX,aim];r.domElement.setPointerCapture(e.pointerId)};
 r.domElement.onpointermove=e=>{if(pointer){aim=Math.min(.65,Math.max(-.65,pointer[1]+(e.clientX-pointer[0])*.005));dirty=true}};
 r.domElement.onpointercancel=r.domElement.onpointerup=()=>pointer=null;
 frame=requestAnimationFrame(draw);
 return ()=>{cancelAnimationFrame(frame);resize.disconnect();r.domElement.removeEventListener("webglcontextlost",fail);r.domElement.remove();r.domElement.onpointermove=r.domElement.onpointerup=r.domElement.onpointercancel=r.domElement.onpointerdown=null;
 scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});foam.dispose();texture.dispose();r.renderLists.dispose();if(r.getContext().isContextLost())renderer=null}
}
