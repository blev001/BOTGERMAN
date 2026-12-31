import {cascade} from "./cascade"
import {spray} from "./foliage"
import {pond} from "./pond"
import * as T from "three"

import atlasURL from "../../art/materials.jpg"
import {boughs,relief} from "./relief"
let atlas,ready
function surfaces(refresh){
  if(!atlas){
    ready=new Promise(resolve=>{
      atlas=new T.TextureLoader().load(atlasURL,resolve,undefined,resolve)
      atlas.anisotropy=4
    })
  }
  if(refresh)ready.then(refresh)
  return atlas
}
const pi=Math.PI
const identity=new T.Matrix4()

// Coordinates in metres, Y up. Batch each primitive per moving assembly.
export function studio(id,refresh){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.25,92)
  let seed=7331+id*173
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=values=>values[Math.floor(rand()*values.length)]
  const night=[31,43,48,70].includes(id),dusk=[0,13,21,23,24,25,35,38,42,47,51,56,64,68].includes(id)
  const snow=id===21||id===36||id===70
  const horizon=night?0x675591:dusk?0xffbc8c:0xc2e8fc
  const zenith=night?0x161741:dusk?0x676bc4:0x0873d9
  scene.fog=new T.Fog(horizon,12,[11,14,24,36,40].includes(id)?54:43)
  const sky=new T.Mesh(new T.SphereGeometry(73,24,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{lo:{value:new T.Color(horizon)},hi:{value:new T.Color(zenith)}},
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir; uniform vec3 lo,hi;
    float hash(vec2 p){vec3 v=fract(p.xyx*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
    float noise(vec2 p){
      vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),u.x),u.y);
    }
    void main(){vec3 v=normalize(dir);float h=pow(clamp((v.y+.02)*3.1,0.,1.),.64);
    vec3 col=mix(lo,hi,h); float sun=distance(v,normalize(vec3(${((id%7-3)*.17).toFixed(2)},${dusk?".063":night?".215":".4"},-1.)));
    vec2 p=v.xz/max(v.y,.024)*.85+${id}.0;
    float density=0.,amp=.54;
    for(int i=0;i<5;i++){density+=noise(p)*amp;p=mat2(1.67,-1.23,1.23,1.67)*p;amp*=.51;}
    col=mix(col,mix(lo,vec3(1.,.94,.88),.66),smoothstep(.46,.79,density)*smoothstep(.02,.14,v.y)*${night?".12":".94"});
    col+=vec3(1.,.74,.34)*(.11*exp(-8.*sun)+1.-smoothstep(.033,.035,sun));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    }`
  }))
  scene.add(sky)
  const sun=new T.DirectionalLight(night?0xa2cfff:dusk?0xffbc82:0xffe6c1,night?2.36:dusk?3.15:3.26)
  sun.position.set([3,5,8,11,14,17,20,22,25,29,36,40,47,53,58].includes(id)?10:-10,dusk?6:12,id===13?1:8.9)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-12,right:12,bottom:-11,top:11,near:.1,far:41})
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.bias=-.0002
  sun.shadow.normalBias=.023
  scene.add(sun,new T.HemisphereLight(night?0xaba6ff:0xe6f3ff,night?0x995286:0xffcec4,night?1.18:id===13?2.36:1.46))
  const shapes={
    boughs:boughs(),fir:relief(true),ridge:relief(),leaves:spray(),box:new T.BoxGeometry(),round:new T.IcosahedronGeometry(1,1),rock:new T.DodecahedronGeometry(1,1),
    sphere:new T.SphereGeometry(1,20,14),disk:new T.CylinderGeometry(1,1,1,16),
    cone:new T.ConeGeometry(1,1,12),peak:new T.ConeGeometry(1,1,6),
    ring:new T.TorusGeometry(1,.055,7,32),arch:new T.TorusGeometry(1,.13,6,24,pi),
  }
  const boulder=shapes.rock.attributes.position
  for(let i=0;i<boulder.count;i++){
    const v=new T.Vector3().fromBufferAttribute(boulder,i)
    v.multiplyScalar(.94+.068*Math.sin(v.x*8+v.z*3)+.09*Math.cos(8*v.y-6*v.z))
    boulder.setXYZ(i,v.x,v.y,v.z)
  }
  const gable=new T.Shape();gable.moveTo(-.5,0);gable.lineTo(.5,0);gable.lineTo(0,1);gable.closePath()
  shapes.gable=new T.ExtrudeGeometry(gable,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
  const shadeGeo=new T.PlaneGeometry(1,1)
  shadeGeo.rotateX(-pi/2)
  shapes.shade=shadeGeo
  const shadeMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.15,.077,.105,.36*pow(max(0.,1.-dot(p,p)),2.));}'
  })
  let reflection
  const waterPlane=sea=>{reflection=pond(scene,camera,sea,id)}
  const matte=new T.MeshStandardMaterial({roughness:.89})
  const tiles=surfaces(refresh)
  matte.onBeforeCompile=shader=>{
    shader.uniforms.tiles={value:tiles}
    shader.vertexShader="attribute float finishType; varying float tile; varying vec3 grainPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n tile=finishType;grainPoint=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;")
    shader.fragmentShader=`varying vec3 grainPoint;
     varying float tile;
     uniform sampler2D tiles;
     vec3 materialAt(float index,vec2 p){
       vec2 cell=vec2(mod(index,4.),3.-floor(index*.25));
       vec2 f=fract(p);
       return textureGrad(tiles,(cell+.022+.956*f)*.25,dFdx(p)*.239,dFdy(p)*.239).rgb;
     }
     float grain(vec3 p){
       p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
     }
     float valueNoise(vec3 p){
       vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
       return mix(mix(mix(grain(i),grain(i+vec3(1,0,0)),u.x),mix(grain(i+vec3(0,1,0)),grain(i+vec3(1,1,0)),u.x),u.y),
       mix(mix(grain(i+vec3(0,0,1)),grain(i+vec3(1,0,1)),u.x),mix(grain(i+vec3(0,1,1)),grain(i+1.),u.x),u.y),u.z);
     }
     `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
       vec3 face=abs(normalize(cross(dFdx(grainPoint),dFdy(grainPoint))));
       vec2 uv=face.y>.68?grainPoint.xz:vec2(face.z>face.x?grainPoint.x:grainPoint.z,grainPoint.y);
       float spots=valueNoise(grainPoint*2.);
       if(tile>-.5){
          float scale=tile==3.?4.5:tile==6.?1.85:tile==7.||tile==11.?2.4:tile==0.?2.15:3.2;
          vec3 pigment=materialAt(tile,uv/scale);
          vec3 tint=diffuseColor.rgb;
          if(grainPoint.y<.024)diffuseColor.rgb=mix(tint,pigment*pigment,tile==0.? .54:.69);
          else diffuseColor.rgb*=mix(vec3(1.),pigment*(tile==9.?1.24:tile==10.?1.46:2.08),.72);
       }
       if(tile==2.&&diffuseColor.r>.68)diffuseColor.rgb*=1.22;
       if(grainPoint.y<.024&&tile==0.)diffuseColor.rgb*=.91+.13*sin(grainPoint.z*3.)+.17*spots;
       float fine=valueNoise(grainPoint*19.);
       diffuseColor.rgb*=.78+.22*spots+.18*fine+.07*grain(floor(grainPoint*74.));
       if(diffuseColor.g>diffuseColor.r*1.16&&diffuseColor.g>diffuseColor.b*1.28)
          diffuseColor.rgb*=.68+fine*.71;
       if(grainPoint.y>.045) diffuseColor.rgb*=.72+.28*smoothstep(0.,.65,grainPoint.y);
     `)
  }
  const foliage=new T.MeshStandardMaterial({roughness:1,vertexColors:true,side:T.DoubleSide})
  const needles=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide})
  const lit=new T.MeshBasicMaterial()
  const framing=({0:1.03,1:1.02,2:1.09,3:1.14,4:1.085,5:.91,6:.89,7:1.01,8:1.08,9:.98,10:.96,11:1.054,12:.95,13:.83,14:.91,15:1.04,16:1.155,17:1.018,18:1.136,19:.93,20:1.12,21:1.03,22:.936,23:1.04,24:1.04,25:1.13,26:.85,27:.92,28:.82,29:.947,30:.96,31:1.08,32:.79,33:1.176,34:1.09,35:.86,36:1.14,37:.924,38:.93,39:.91,40:.943,41:.97,42:.92,43:.98,44:.874,45:1.02,46:1.074,47:.98,48:1.09,49:1.17,50:1.07,51:.887,52:.92,53:.875,54:.82,55:.909,56:.86,57:.951,58:.9})[id]??1
  const angle=({0:-.104,1:.08,2:.28,3:.113,4:.065,5:-.16,6:.043,7:-.035,8:-.095,10:.09,11:-.12,12:.19,13:.025,14:-.16,15:-.07,16:-.137,17:.105,18:.203,20:.25,19:.153,21:.217,22:-.182,23:.061,24:.25,25:-.18,26:.113,27:.11,28:-.083,29:.18,30:-.09,31:-.025,32:-.11,33:.12,34:-.28,35:.143,36:-.15,37:-.09,38:.125,39:.24,40:-.165,41:-.175,42:.2,43:-.13,44:.176,45:-.085,46:.13,47:-.14,48:.075,49:-.141,50:.087,51:-.24,52:.225,53:-.275,54:.12,55:-.32,57:.26,58:-.21})[id]??0
  const ticks=[],textures=[],materials=new Set([matte,foliage,needles,lit,shadeMat])
  let parent=scene,batches=new Map(),space=identity
  const temp=new T.Object3D()
  function part(kind,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,finish=-1){
    if(finish===-1&&typeof c==="number"){
      const red=c>>16,green=c>>8&255,blue=c&255
      if(kind==="rock")finish=2
      if(kind==="ridge")finish=red>210?13:3
      if(kind==="box"||kind==="gable"||kind==="disk"){
        if(red>green*1.35&&blue<99&&Math.max(w,h,d)>.5)finish=8
        if(w>1&&h>.8&&red>=green*.92)finish=red>green*1.54?6:red>219?9:10
        if(d>1&&w>1&&rz)finish=snow?13:red>green*1.32?7:11
      }
    }
    const glow=typeof c==="string"&&c.startsWith("!")
    const key=kind+(glow?"!":"")
    if(!batches.has(key))batches.set(key,{kind,glow,rows:[]})
    temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(w,h,d)
    temp.updateMatrix()
    batches.get(key).rows.push([new T.Matrix4().multiplyMatrices(space,temp.matrix),new T.Color(glow?c.slice(1):c),finish])
  }
  function flush(){
    for(const {kind,glow,rows} of batches.values()){
      const geometry=new T.BufferGeometry(),source=shapes[kind]
      geometry.setIndex(source.index)
      for(const [name,attr] of Object.entries(source.attributes))geometry.setAttribute(name,attr)
      geometry.setAttribute("finishType",new T.InstancedBufferAttribute(new Float32Array(rows.map(r=>r[2])),1))
      const batch=new T.InstancedMesh(geometry,kind==="shade"?shadeMat:kind==="leaves"?foliage:kind==="boughs"?needles:glow?lit:matte,rows.length)
      rows.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)})
      batch.castShadow=kind!=="shade"&&!glow&&parent===scene
      batch.receiveShadow=!glow
      parent.add(batch)
    }
    batches.clear()
  }
  function group(x,y,z,yaw,scale,draw){
    const prev=space
    temp.position.set(x,y,z);temp.rotation.set(0,yaw,0);temp.scale.setScalar(scale)
    temp.updateMatrix()
    space=new T.Matrix4().multiplyMatrices(prev,temp.matrix)
    draw()
    space=prev
  }
  function move(x,y,z,draw,animate){
    const prev=[batches,parent,space]
    const g=new T.Group()
    g.position.set(x,y,z)
    scene.add(g);parent=g;batches=new Map();space=identity
    draw();flush()
    ;[batches,parent,space]=prev
    ticks.push(t=>animate(g,t))
  }
  const shade=(x,z,w,d)=>part("shade",0,x,.029,z,w,1,d)
  const box=(...args)=>part("box",...args)
  const ball=(c,x,y,z,r,h=r,d=r)=>part("round",c,x,y,z,r,h,d)
  const cyl=(c,x,y,z,r,h)=>part("disk",c,x,y,z,r,h,r)
  const cone=(c,x,y,z,r,h)=>part("cone",c,x,y,z,r,h,r)
  function beam(c,a,b,width,depth=width){
    const v=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(v)
    const center=v.lerp(end,.5),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize())
    const rotation=new T.Euler().setFromQuaternion(q)
    box(c,center.x,center.y,center.z,width,dir.length(),depth,rotation.x,rotation.y,rotation.z)
  }
  function panel(x,y,z,w,h,paint,glow=false){
    const canvas=document.createElement("canvas")
    canvas.width=768;canvas.height=Math.round(768*h/w)
    const ctx=canvas.getContext("2d")
    ctx.scale(canvas.width/768,canvas.height/256)
    const texture=new T.CanvasTexture(canvas)
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=4
    textures.push(texture)
    paint(ctx,texture)
    const mat=glow?new T.MeshBasicMaterial({map:texture}):new T.MeshStandardMaterial({map:texture})
    materials.add(mat)
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),mat)
    plane.applyMatrix4(new T.Matrix4().multiplyMatrices(space,new T.Matrix4().makeTranslation(x,y,z)))
    plane.receiveShadow=true
    parent.add(plane)
  }
  function sign(text,x,y,z,w,h,bg,fg="#fff5c3"){
    panel(x,y,z,w,h,ctx=>{
      ctx.fillStyle=bg;ctx.fillRect(0,0,768,256)
      ctx.fillStyle=fg;ctx.font="900 "+Math.min(186,Math.round(1280/text.length))+"px system-ui";ctx.textAlign="center";ctx.textBaseline="middle"
      const width=ctx.measureText(text).width
      ctx.translate(384,122)
      ctx.scale(Math.min(716/width,Math.max(.5,3*h/w)),1)
      ctx.fillText(text,0,0)
    },true)
  }
  function finish(){
    if(id===27)cascade(scene,ticks,materials)
    flush()
    let lastW=0,lastH=0
    return {
      light:night?"night":dusk?"dusk":"day",
      draw(renderer,w,h,time,yaw=0){
        if(w!==lastW||h!==lastH){
          renderer.setSize(w,h,false)
          camera.aspect=w/h
          camera.fov=2*Math.atan(.397/Math.min(1,Math.max(.72,w/h)))*180/pi
          camera.updateProjectionMatrix()
          lastW=w;lastH=h
        }
        yaw+=angle
        camera.position.set(14*framing*Math.sin(yaw),4*framing,14*framing*Math.cos(yaw)-2)
        camera.lookAt(0,1.68*framing,-2)
        sky.position.copy(camera.position)
        ticks.forEach(fn=>fn(time))
        renderer.shadowMap.needsUpdate=!sun.shadow.map
        reflection?.update(renderer,time)
        renderer.render(scene,camera)
      },
      dispose(){
        scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.isMesh)o.geometry.dispose()})
        Object.values(shapes).forEach(s=>s.dispose())
        materials.forEach(m=>m.dispose())
        textures.forEach(t=>t.dispose())
        reflection?.dispose()
        sun.shadow.dispose()
      }
    }
  }
  return {id,refresh,waterPlane,rand,pick,night,dusk,snow,shade,part,box,ball,cyl,cone,beam,group,move,panel,sign,finish}
}
