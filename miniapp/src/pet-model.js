import worlds from "../../app/worlds.json"
import * as T from "three"

// One WebGL context serves all visible pets, including the seven age previews.
let shared
function rendererForPets(){
  if(!shared || shared.getContext().isContextLost()){
    const canvas=document.createElement("canvas")
    shared=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
    shared.setSize(320,320,false)
  }
  return shared
}

// Body and mane colours follow the stable collection IDs.
const colours=[
  '252334 15121f','c66832 8d371b','df8e45 ffdf9a','a29fa8 484252','934526 28151b',
  '342d37 171622','e5ded4 a6a3b4','663328 20141c','ba582b 673222','eee8de cdc4b8',
  'bebfce e9e2d7','a9a4a8 52424e','e6d3b9 623425','a64b29 40201f','898591 453f50',
  '693428 271923','262530 161421','d48948 f3c885','934326 682e22','d5a467 ffe4ae',
  'b28a60 412623','302a32 151522','b8afa7 645660','c86a36 f2ac5d','76402e 20171b',
  '242531 191823','e6b24e 49271a','ae542e 5e261c','3c3338 1f1b22','8f4126 f9d892',
  'f7e9f2 c4a9ff','ffb576 fff0cd','736761 362c31','998578 474044','d99954 7c4328',
  'f8eee0 201e2a','964c36 271723','fff0dd bb87ef','ab603c f4d27e','c69455 422e20',
  'a89778 524333','ded2b8 f9ead4','c85427 f4cd87','f1e9e2 2b1f26','873821 592d24',
  'efe3c1 e9d2a4','b39ced d2efff','b8b7bd f9cf68','2b2235 ff7324','201e44 49ced9',
  'e5b472 986534','cd8b42 935331','eea092 db716a','b87038 fde1ac','614837 3e2721',
  'daaa66 fde5ab','b4572b 381d1c','68382a f6daab','ecd8c3 2b1c19','daa143 2e201b',
  '9997b4 c28fa9','429562 ff923f','448ac6 40d3c7','8197b1 52ffdc','908898 d7ceb8','a6552c 35272b','fff1d7 078e98'
]
export function createPet(index,entry,age,skin,paintBlanket){
const renderer=rendererForPets()
const kind=['ice-pony','spotted-pony','curly','zebra','camargue','jutland','akhal','sorraia','shire','unicorn'][index-67]??entry.special
const is=(...ids)=>ids.includes(kind)
const balloon=is('balloon-horse')
const cat=is('wendy','casper'), thick=is('elephant','dinosaur','rhinoceros')
const voxel=is('voxel-horse'),bones=is('skeleton'),antlers=is('moose','deer')
const adult=Math.max(0,(age-1)/5),baby=age===0
const pony=[67,68,19,20,21,22,23,24,25,41,42,55].includes(index)
const draft=[72,75,14,15,16,17,18,29,58].includes(index)
const equine=!(cat||thick||bones||voxel||antlers||is('camel','dragon'))
const lightBreed=[73,6,7,26,27,56,59].includes(index)
const fullMane=is("billionaire","santa")||[67,69,72,75,76,0,5,10,11,20,21,25,28,29,41,44,47,57].includes(index)
const sport=[1,3,4,7,8,26,59].includes(index)
const arch=is("billionaire")||[0,6,9,10,11,27,56].includes(index)
const mature=equine?[0,.09,.29,.51,.73,.92,1][age]:0
const [coat,mane]=(is("santa")?"e98c46 ffe3a1":is("billionaire")?"17223c f3bb55":balloon?"ff9abb 5fc7f4":colours[index]??[worlds.land[index-67].color,worlds.land[index-67].accent].map(c=>c.slice(1)).join(' ')).split(' ').map(value=>parseInt(value,16))
const ivory=0xffefcf,white=ivory,dark=0x301724,hoof=balloon?0xe36590:is('circus-horse','billionaire')?0xf9aa19:bones?ivory:0x664642
const sock=entry.mark==='socks'||[2,5,13,23,31,42,58,65].includes(index)
const blaze=entry.mark==='blaze'||[2,5,13,31,57].includes(index)
const length=(cat?.61:thick?.83:pony?.87:1)*(equine?[.82,.93,1.08,1.16,1.19,1.21,1.225][age]*(lightBreed?1.06:index===21?.91:1):baby?.82:1+adult*.18)
const breadth=(thick?1.26:draft?1.16:cat?.86:lightBreed?.88:pony?1.07:1)
const tall=is('camel','moose','deer','akhal')||[7,16,26].includes(index)
const actorScale=[.71,.78,.85,.90,.94,.97,1][age]*(kind==='wendy'?.71:kind==='casper'?.82:kind==='falabella'?.84:1)
const extent=(3.52+mature*(lightBreed?.42:.28)+(tall?.36:0)+(antlers?.39:0)+adult*.32)/actorScale
const scene=new T.Scene(),camera=new T.OrthographicCamera(-extent/2,extent/2,extent/2,-extent/2,.1,50)
// Extra room for jumps, outstretched necks and long tails. CSS preserves the original touch coordinates.
camera.zoom=1/1.36
camera.updateProjectionMatrix()
const center=extent*.371
camera.position.set(0,center+1.25,10)
camera.lookAt(0,center,0)
scene.add(new T.HemisphereLight(0xfff6ee,0xffc7aa,1.39))
function light(color,power,x,y,z){
  const sun=new T.DirectionalLight(color,power)
  sun.position.set(x,y,z)
  scene.add(sun)
}
light(0xfff0d9,2.05,4,6,3)
light(0xffe6aa,4.2,-4,4,-3)
light(0xe6ecff,.54,-4,1,3)
const {sin,cos,PI,max,min}=Math, tau=2*PI
function add(parent,obj,x=0,y=0,z=0){
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
const group=(p,...v)=>add(p,new T.Group(),...v)
const sphere=voxel?new T.BoxGeometry(1.9,1.9,1.9):new T.SphereGeometry(1,20,14)
const materials=new Map()
// Anchor mottling to the surface, including the moving legs.
function coatFinish(shader){
  shader.vertexShader='varying vec3 localCoat;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n localCoat=position;')
  shader.fragmentShader=`
  varying vec3 localCoat;
  float grain(vec3 p){
    vec3 a=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    vec4 h=dot(a,vec3(1.,57.,113.))+vec4(0.,1.,57.,58.);
    vec4 v=mix(fract(sin(h)*43758.54),fract(sin(h+113.)*43758.54),u.z);
    return mix(mix(v.x,v.y,u.x),mix(v.z,v.w,u.x),u.y)-.5;
  }
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 p=localCoat*vec3(14.,21.,17.);
    float soft=grain(p)+.68*grain(p*2.7)+.4*grain(p*5.7);
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight=outgoingLight*(1.+.19*soft)+vec3(.29,.12,.038)*edge;
    #include <opaque_fragment>
  `)
}
const balloonColors=new Set([coat,mane,hoof,0xffc3d5,0xfff2d0,0xff85ad,0xffccd9,0x4fb8e6,0xe8b6a0])
function mesh(p,geo,color,...v){
  if(!materials.has(color)){
    const glossy=balloon&&balloonColors.has(color)
    materials.set(color,glossy
      ?new T.MeshPhysicalMaterial({color,roughness:.2,metalness:0,clearcoat:1,clearcoatRoughness:.14,side:T.DoubleSide})
      :new T.MeshStandardMaterial({color,roughness:color===dark?.21:.73,side:T.DoubleSide}))
  }
  if(!balloon&&(color===coat || color===0xffce96))materials.get(color).onBeforeCompile=coatFinish
  return add(p,new T.Mesh(geo,materials.get(color)),...v)
}
function oval(p,c,x,y,z,a,b,d,tilt=0){
  const m=mesh(p,sphere,c,x,y,z)
  m.scale.set(a,b,d)
  m.rotation.z=tilt
  return m
}
// Smooth cross sections specified as centre, horizontal radius and depth.
function loft(p,c,rows,axis='y'){
  const geo=new T.BufferGeometry(), n=p===rig?16:24, steps=p===rig?21:rows.length*(p===body?8:3)
  const data=new T.BufferAttribute(new Float32Array((steps+1)*n*3),3)
  geo.setAttribute('position',data)
  const indices=[]
  for(let i=0;i<steps*n;i++){
    const j=i%n===n-1?i-n+1:i+1
    indices.push(i,i+n,j,j,i+n,j+n)
  }
  geo.setIndex(indices)
  function shape(points){
    for(let i=0;i<=steps;i++){
      const u=i/steps*(points.length-1),k=Math.floor(u),t=u-k
      const [x,y,z,r,s]=points[k].map((b,j)=>{
        const get=h=>points[max(0,min(points.length-1,k+h))][j]
        const a=get(-1),d=get(2),c=get(1)
        return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
      })
      let dx=0,dy=0
      if(axis==='curve'){
          const point=h=>points[max(0,min(points.length-1,k+h))]
          const sample=h=>[0,1].map(m=>point(h)[m]*(1-t)+point(h+1)[m]*t)
          const before=sample(-1),after=sample(1)
          const len=max(.00001,Math.hypot(after[0]-before[0],after[1]-before[1]))
          dx=(after[0]-before[0])/len
          dy=(after[1]-before[1])/len
      }
      for(let j=0;j<n;j++){
        const a=tau*j/n,h=max(0,r)*cos(a),v=max(0,s)*sin(a)
        if(axis==='curve'){
          data.setXYZ(i*n+j,x-dy*h,y+dx*h,z+v)
        }else data.setXYZ(i*n+j,x+(axis==='x'?0:h),y+(axis==='y'?0:axis==='x'?h:v),z+(axis==='z'?0:v))
      }
    }
    data.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  shape(rows)
  const obj=mesh(p,geo,c)
  obj.shape=shape
  return obj
}
const world=group(scene),rig=group(world),body=group(rig)
world.scale.set((equine?[.89,.94,.98,1.045,1.13,1.19,1.24][age]:baby?.94:1+adult*.125)*(draft?1.09:pony?.97:1),1,breadth)
const height=1.34*(length-1)
const torso=loft(body,coat,[[-1.01,1.33,0,0,0],[-.94,1.34,0,.26,.23],[-.73,1.34,0,.43,.365],[-.5,1.32,0,.46,.405],[-.18,1.28,0,.44,.4],[.18,1.29,0,.46,.425],[.52,1.34,0,.49,.405],[.78,1.36,0,.39,.33],[.92,1.35,0,.2,.2],[.97,1.43,0,0,0]],'x')
torso.scale.set(.82,.83,.94)
torso.position.y=.258
torso.scale.y*=breadth
torso.position.y-=1.1*(breadth-1)
if(equine){
  const barrel=[1.09,1.04,.94,.95,1,1.04,1.065][age]
  torso.position.y-=1.1*breadth*(barrel-1)
  torso.scale.y*=barrel
  torso.scale.x*=.98+.075*mature
  if(age>=2){
    // Sloping shoulder, croup and withers.
    oval(body,coat,.34,1.59,0,.343,.126+.075*mature,.239,.14)
    for(const side of [-1,1]){
      oval(body,coat,.463,1.301,.165*side,.244+.046*mature,.344+.057*mature,.159*breadth,-.26)
      oval(body,coat,-.51,1.31,.155*side,.262+.047*mature,.315+.077*mature,.162*breadth,.21)
    }
  }
}
torso.visible=!bones&&!voxel
const neck=group(body,.427,1.4)
const throat=loft(neck,coat,[[0,-.32,0,0,0],[0,-.12,0,.37,.325],[.022,.15,0,.422,.35],[.096,.44,0,.326,.277],[.21,.73,0,.27,.25],[.33,.92,0,.22,.21],[.37,1,0,0,0]])
const reach=cat?.275:thick?.395:(tall?1.083:.858)+adult*.145+(equine?[-.12,-.065,0,.035,.067,.095,.114][age]*(pony?.4:1):0)
throat.scale.y=reach/.858
if(equine){
  throat.scale.x=1+mature*(lightBreed?-.13:draft?.18:0)
  throat.scale.z=1+mature*(lightBreed?-.22:draft?.19:0)
}
throat.visible=!bones&&!cat&&!voxel
const head=group(neck,cat?.275:.31,reach)
const face=baby?1.13:1-adult*(cat?.11:.26)
if(equine){
  if(balloon){
    head.scale.set(1.16-.055*mature,1.24-.37*mature,1.2-.36*mature)
  }else head.scale.set(1.17-.105*mature+(lightBreed?-.05:0),1.26-.485*mature,1.22-.48*mature)
}else head.scale.set(1.09*face*(1+adult*.19),1.14*face,1.115*face)
if(cat)oval(head,coat,0,0,0,.485,.47,.473)
else if(voxel)oval(head,coat,.032,0,0,.422,.406,.39)
else loft(head,coat,[[-.466,.02,0,0,0],[-.405,.03,0,.267,.265],[-.24,.02,0,.438,.392],[0,0,0,.47,.439],[.206,-.024,0,.423,.406],[.363,-.081,0,.336,.326],[.483,-.156,0,.235,.251],[.584,-.218,0,.136,.174],[.64,-.23,0,0,0]],'x')
if(blaze&&!voxel)loft(head,white,[[.13,.418,0,0,0],[.236,.368,0,.03,.098],[.35,.265,0,.034,.067],[.443,.132,0,.034,.05],[.513,.025,0,.038,.058],[.575,-.07,0,.024,.083],[.59,-.116,0,0,0]],'x')
if(!cat&&!voxel){
oval(head,balloon?0xffc3d5:thick?coat:antlers?0x53382e:is("zebra","donkey","mule","przewalski")?0x574039:index===2?0xffc28e:new T.Color(coat).lerp(new T.Color(0xf4be89),.34).getHex(),.525,-.211,0,.189,.177,.239)
const smile=Array.from({length:25},(_,i)=>{
  const a=(i-12)*.093
  const y=-.306+.083*(1-cos(a))
  const radius=Math.sqrt(1-((y+.211)/.177)**2)
  return [.525+.189*radius*cos(a),y,.239*radius*sin(a)]
})
stroke(head,balloon?0xb84b73:0x793c2c,smile,.009)
}
const eyes=[],ears=[]
function stroke(p,c,points,r){
  const line=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  return mesh(p,new T.TubeGeometry(line,24,r,8),c)
}
for(const side of [-1,1]){
  const ear=group(head,-.174,.352,.252*side)
  ears.push(ear)
  loft(ear,coat,[[0,-.04,0,0,0],[0,.078,0,.102,.127],[.012,.202,0,.093,.109],[.036,.327,0,.047,.051],[.05,.374,0,0,0]])
  const inner=group(ear,.066,.015,.037*side)
  inner.rotation.y=-.44*side
  loft(inner,balloon?0xffccd9:0x8e4228,[[0,.01,0,0,0],[.017,.11,0,.032,.085],[.019,.2,0,.026,.067],[.004,.305,0,0,0]])
  const eye=group(head,cat?.393:.244,.017,side*(cat?.221:.37))
  ear.scale.y=is('donkey','mule')?1.72:cat?.77:thick?.61:1
  ear.scale.z=cat?1.36:1
  if(index===27||kind==='marwari')ear.rotation.y=side*1.35
  eye.rotation.y=side*(cat?1.13:.525)
  eye.scale.set(balloon?1.18-.16*mature:equine?1-.59*mature:1-.24*adult,1,balloon?.74-.12*mature:.63-.21*mature)
  eyes.push(eye)
  if(balloon){
    oval(eye,0x3d1916,0,.012,0,.166,.188,.078)
    oval(eye,0x7a3d25,.012,-.02,.055*side,.14,.16,.071)
    oval(eye,0x24100d,.028,.025,.09*side,.112,.136,.068)
    oval(eye,0xffffff,-.025,.088,.153*side,.044,.047,.018)
    oval(eye,0xffe9dc,.08,-.05,.145*side,.02,.022,.01)
  }else{
    oval(eye,0x421a21,0,.012,0,.163,.184,.076)
    oval(eye,0xfff6e8,.003,-.009,.021*side,.152,.169,.073)
    oval(eye,cat?0x428848:0x663121,.027,.001,.067*side,.125,.15,.062)
    oval(eye,cat?0x98d572:0xbb6730,.028,-.057,.082*side,.11,.092,.057)
    oval(eye,dark,.026,.025,.089*side,.108,.122,.069)
    oval(eye,0xffffff,-.014,.087,.151*side,.037,.039,.016)
    oval(eye,0xffecd4,.086,-.043,.149*side,.016,.017,.008)
  }
  for(let i=0;i<3;i++){
    const y=.023+.046*i
    stroke(eye,balloon?0x3d1916:0x36141c,[[-.118,y,.03*side],[-.167+i*.017,y+.005,.022*side],[-.198+i*.015,y+.035,.008*side]],.009)
  }
  stroke(head,balloon?0xc45b80:0x92401d,[[.093,.218,.38*side],[.168,.278,.325*side],[.24,.277,.268*side]],.022)
  if(!cat&&!voxel){
  const cheek=oval(head,balloon?0xff7aa2:0xff9865,.113,-.176,.372*side,.142,.095,.051,.08)
  cheek.scale.multiplyScalar(balloon?.8-.18*mature:1-.88*mature)
  cheek.rotation.y=.31*side
  cheek.rotation.x=.39*side
  const nostril=oval(head,balloon?0xd86188:0x622925,.661,-.144,side*.137,.028,.022,.012,-.68)
  nostril.rotation.y=.79*side
  }
}
const locks=[]
// Sculpt tapered locks with longitudinal grooves and warm shaded roots.
function curl(parent,points,widths,tint,flat=.78){
  const line=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  const n=17,m=24,frames=line.computeFrenetFrames(n,false)
  const vertices=[],colors=[],faces=[]
  for(let i=0;i<=n;i++){
    const t=i/n,origin=line.getPointAt(t),u=t*(widths.length-1),k=Math.floor(u)
    const w=T.MathUtils.lerp(widths[k],widths[min(k+1,widths.length-1)],u-k)
    for(let j=0;j<m;j++){
      const a=tau*j/m,f=8*a+t*2.7
      const r=w*(1+.049*cos(f)+.022*cos(13*a+t))
      const pos=origin.clone().addScaledVector(frames.normals[i],r*cos(a)*flat).addScaledVector(frames.binormals[i],r*sin(a))
      vertices.push(...pos.toArray())
      const color=new T.Color(tint).lerp(new T.Color(0xad5525),.44*(1-t)**4+.16*(.5-.5*cos(f))+.19*t**5)
      colors.push(...color.toArray())
      const b=i*m+j,c=i*m+(j+1)%m
      if(i<n)faces.push(b,c,b+m,c,c+m,b+m)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return add(parent,new T.Mesh(geo,hairMaterial))
}
const hairMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,side:T.DoubleSide})
const shades=index===2?[0xffd69a,0xffedc4,0xffcc89,0xffe6b6]:[.86,1.23,.71,1].map(f=>new T.Color(mane).multiplyScalar(f).getHex())
const naturalHair=!(cat||thick||antlers||bones||voxel||balloon||is('hairless','dragon','camel'))
const cropped=[19,33,35,36,39,40,55].includes(index)
if(naturalHair&&!cropped){
// The crown follows the head. Overlapping neck locks keep the roots covered on turns.
for(let i=-3;i<=3;i++){
  const z=i*.069,edge=Math.abs(i)/3
  const hair=group(head,-.054,.403,z*.57)
  curl(hair,[[.19,-.032,0],[.025,.078-.082*edge,0],[-.177,.041-.068*edge,.21*z],
    [-.334,-.081-.053*edge,.44*z],[-.414+.031*edge,-.265,.61*z],
    [-.506+.045*edge,-.451+.042*sin(i*2),.59*z],[-.623+.035*cos(i),-.62+.073*sin(i*2),.36*z]],
    [0,.101,.139,.137,.129,.103,0],shades[(i+4)%4],.88)
}
for(let i=-2;i<=2;i++){
  const z=i*.085
  curl(neck,[[.13,1.08,z],[-.083,.912,z],[-.18,.72,z],
    [-.321,.512,z],[-.413,.369,z],[-.49,.348+.036*i,z]],
    [0,.157,.17,.155,.095,0],shades[(i+3)%4])
}
for(const s of [-1,1]){
  for(let i=0;i<7;i++){
    const hair=group(neck,-.19+.052*i,(.396+.115*i)*reach/.858,.062*s)
    hair.scale.y=[.54,.69,.83,1,1.14,1.31,1.49][age]*(fullMane?1.45:sport?.63:1)
    if(fullMane&&age>1){
      curl(hair,[[.09,.065,0],[-.046,.01,.19*s],[-.097,-.135,.3*s],[-.173,-.26,.33*s],[-.13+.057*sin(i*2),-.37-.04*cos(i),.318*s]],[0,.095,.085,.068,0],shades[i%4])
    }
    hair.scale.x=(sport?.42:fullMane?1.29:entry.mark==='waves'?1.1:.84)*(.55+age*.082)
    locks.push(hair)
    const h=.077*sin(i*2)
    curl(hair,[[.116,.069,0],[-.025,.095,.094*s],[-.118,.01,.198*s],[-.278,-.081+h,.224*s],[-.372,-.048+h,.21*s]],[0,.162,.143,.086,0],shades[i%4])
    curl(hair,[[.075,.068,.094*s],[.004,.027,.216*s],[-.064,-.09,.276*s],[-.18,-.169+h,.278*s],[-.276,-.126+h,.257*s]],[0,.123,.101,.063,0],shades[(i+1)%4])
  }
}
for(let i=-2;i<=2;i++){
  const hair=group(head,.009,.395,.083*i)
  locks.push(hair)
  hair.scale.set(sport?.68:1,.7+age*.064,1)
  const h=.018*i
  curl(hair,[[-.144,-.064,0],[.028,.051-h,.025],[.164,.072-h,.042],[.288,.012-h,.011],[.371,.066-h,-.061]],[0,.091,.101,.066,0],shades[i+2&3])
}
curl(head,[[.243,.401,.03],[.216,.41,.186],[.116,.38,.301],[-.009,.324,.361],[-.081,.341,.373]],[0,.078,.073,.038,0],0xffeac3)
}
const tail=group(body,-.69,1.56)
if(balloon){
  const twist=0xff85ad,blueDark=0x4fb8e6,neckH=reach/.858,mScale=.86+.14*age/6
  // Sky-blue twisted balloon mane along the neck and a puffy forelock.
  const maneRows=[
    [-.35,.30,-.02,.12,.14,.155,-.18],
    [-.37,.44, .03,.155,.175,.19,-.12],
    [-.36,.57,-.03,.17,.19,.205,-.06],
    [-.32,.70, .03,.17,.19,.20, .02],
    [-.25,.82,-.02,.16,.185,.195, .10],
    [-.16,.92, .02,.145,.17,.18, .17],
    [-.05,1.00,-.01,.12,.15,.16, .24],
  ]
  maneRows.forEach(([x,f,z,a,b,d,tilt],i)=>{
    oval(neck,mane,x,reach*f,z,a*mScale,b*mScale,d*mScale,tilt)
    if(i%2===0&&i<maneRows.length-1){
      const next=maneRows[i+1]
      oval(neck,blueDark,(x+next[0])/2,reach*(f+next[1])/2,(z+next[2])/2,.048,.055,.06,tilt)
    }
  })
  for(let i=0;i<4;i++){
    const z=-.21+.14*i,center=Math.abs(i-1.5)
    oval(head,mane,.105-.025*center,.405-.025*center,z,.155-.015*center,.118,.122,i%2?.14:-.08)
  }
  oval(head,blueDark,.215,.35,0,.094,.078,.115,-.12)
  // Pinched twist collar where the neck meets the body and above each hoof.
  const collar=mesh(neck,new T.TorusGeometry(.405,.038,12,40),twist,.006,.035*neckH,0)
  collar.rotation.x=PI/2
  collar.scale.set(1,.84,1)
  // Small tied balloon knot on the muzzle.
  oval(head,twist,.697,-.163,.036,.04,.047,.04)
  oval(head,twist,.697,-.163,-.036,.04,.047,.04)
  oval(head,0xffccd9,.737,-.163,0,.03,.038,.038)
  // Twisted sky-blue balloon tail loop cluster.
  const balloonTail=group(tail)
  balloonTail.scale.setScalar([.68,.77,.86,.94,1,1.04,1.08][age])
  const tailSegs=[
    [ .00, .00,0,.12,.125,.13, 0],
    [-.14, .10,0,.18,.19,.17, .5],
    [-.32, .19,.02,.19,.21,.18,-.1],
    [-.52, .08,.03,.19,.215,.18,-.55],
    [-.57,-.15,.02,.185,.21,.175,-1.0],
    [-.46,-.36,0,.18,.20,.17,-.5],
    [-.29,-.31,0,.15,.17,.15, .15],
  ]
  tailSegs.forEach(([x,y,z,a,b,d,tilt],i)=>{
    oval(balloonTail,mane,x,y,z,a,b,d,tilt)
    if(i&&i<tailSegs.length-1)oval(balloonTail,blueDark,x+.06,y+.08,z,.04,.045,.05)
  })
  // Cream-white star repair patch on both flanks.
  const star=new T.Shape()
  for(let j=0;j<10;j++){
    const rr=j%2?.075:.17
    star[j?'lineTo':'moveTo'](rr*sin(j*PI/5),rr*cos(j*PI/5))
  }
  for(const side of [-1,1]){
    const patch=mesh(body,new T.ShapeGeometry(star),0xfff2d0,-.47,1.43,.382*side)
    patch.rotation.y=side>0?-.1:PI+.1
  }
}
if(naturalHair&&!cropped)for(let i=-4;i<=4;i++){
  const a=i*PI/4.5,y=.161*cos(a),z=.154*sin(a)
  curl(tail,[[.075,-.104,0],[-.142,.111+y*.62,z*.71],[-.411,.134+y,z],[-.602,-.044+y*.61,z],[-.604-y,-.236,z],[-.499-y*.72,-.34-y*.42,z*.84],[-.459,-.366-y*.63,z*.65]],
    [0,.122,.151,.17,.157,.111,0],shades[(i+4)%4],.94)
}
const longTail=naturalHair&&!cropped
tail.scale.y=longTail?[.58,.74,.92,1.08,1.23,1.36,1.45][age]:1
tail.scale.x=longTail?(fullMane?1.05:sport?.76:.91)*(.66+.34*age/6):1
if(longTail&&age>=2)for(let i=-3;i<=3;i++){
  const z=i*.042
  curl(tail,[[0,0,0],[-.32,.08,z],[-.55,-.24,z],[-.51,-.49-.27*adult,z],[-.64+.055*sin(i),-.56-.48*adult+.05*cos(i),z*.7]],[0,.092,.097,.074,0],shades[(i+4)%4])
}
if(longTail&&adult){
  for(let i=-1;i<=1;i++)curl(tail,[[0,0,0],[-.231,.121,.092*i],[-.485,-.069,.128*i],
    [-.543,-.323,.116*i],[-.571,-.384-.51*adult,.122*i],[-.69,-.39-.66*adult+.069*i,.101*i]],
    [0,.151,.146,.152,.091,0],shades[i+1])
}
const wings=[],sparks=[]
let trunk
function spike(parent,color,start,end,r){
  const a=new T.Vector3(...start),b=new T.Vector3(...end)
  const tip=mesh(parent,new T.ConeGeometry(r,a.distanceTo(b),16),color)
  tip.position.copy(a).lerp(b,.5)
  tip.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize())
  return tip
}
function block(parent,c,x,y,z,w,h,d){
  return mesh(parent,new T.BoxGeometry(w,h,d),c,x,y,z)
}
if(is("santa")||skin==="santa_hat"){
  const hat=group(head,.03,.465,0)
  hat.rotation.z=.06+.16*mature
  hat.scale.y=1+.42*mature
  hat.scale.x=1+.12*mature
  loft(hat,0xde0b23,[[0,-.055,0,.32,.34],[0,.09,0,.316,.329],[-.045,.22,0,.267,.271],[-.15,.341,0,.192,.191],[-.267,.397,0,.11,.105],[-.29,.437,0,0,0]])
  curl(hat,[[-.17,.302,0],[-.31,.353,.145],[-.36,.27,.39],[-.38,.14,.515]],[.128,.117,.086,.025],0xe81128,1)
  oval(hat,0xfffaf0,-.38,.123,.515,.134,.138,.14)
  for(let i=0;i<16;i++){
    const a=tau*i/16
    oval(hat,0xfffaf0,.3*cos(a),0,.323*sin(a),.106,.094,.1)
  }
}
if(is("santa")){
  const red=0xd70923,gold=0xffb71c
  loft(body,red,[[-.69,1.36,0,.32,.36],[-.59,1.34,0,.43,.415],[-.16,1.32,0,.45,.43],[.37,1.34,0,.48,.447],[.615,1.38,0,.42,.377],[.8,1.4,0,.26,.25],[.84,1.41,0,0,0]],'x')
  loft(neck,red,[[0,-.24,0,.32,.32],[.01,.066,0,.444,.37],[.052,.32,0,.394,.337],[.082,.41,0,.374,.313]])
  for(let i=0;i<18;i++){
    const a=tau*i/18
    oval(neck,ivory,.082+.364*cos(a),.407,.31*sin(a),.097,.087,.089)
  }
  oval(neck,gold,.47,.297,0,.097,.097,.097)
  const hem=mesh(body,new T.TorusGeometry(.396,.061,10,40),ivory,-.6,1.34,0)
  hem.rotation.y=PI/2
  loft(body,0x331d26,[[-.26,1.32,0,.464,.446],[-.09,1.32,0,.464,.446]],'x')
  for(const side of [-1,1]){
    block(body,gold,-.175,1.34,.449*side,.211,.157,.03)
    block(body,0x331d26,-.175,1.34,.468*side,.13,.087,.016)
    block(body,gold,-.134,1.34,.48*side,.096,.022,.02)
  }
}
if(is("billionaire")){
  const gold=0xffbd36,satin=0x008965,black=0x111225
  const hat=group(head,.063,.48,0)
  hat.visible=skin!=="santa_hat"
  hat.rotation.z=-.12+.31*mature
  hat.scale.setScalar(.68+.29*mature)
  const crown=.21+.23*mature
  const band=(top,base,h,y,c)=>mesh(hat,new T.CylinderGeometry(top,base,h,40),c,0,y,0)
  band(.385,.39,.042,0,black)
  band(.38,.38,.012,.02,gold)
  band(.272,.224,crown,crown/2+.02,black)
  band(.246,.234,.082,.078,satin)
  band(.248,.248,.017,.122,gold)
  band(.278,.278,.021,.024+crown,gold)
  for(const side of [-1,1]){
    mesh(hat,new T.OctahedronGeometry(.078),gold,.084,.085,side*.226)
    mesh(hat,new T.OctahedronGeometry(.054),0x39ffd0,.089,.085,side*.253)
    const bow=group(neck,.31,.14,.275*side)
    bow.rotation.y=side*.51
    bow.scale.setScalar(.82+.24*mature)
    for(const d of [-1,1])oval(bow,satin,d*.087,0,0,.115,.098,.049,d*.42)
    oval(bow,gold,0,0,.046*side,.052,.065,.036)
    if(age>=2){
      const monocle=group(head,.26,.02,side*.46)
      monocle.rotation.y=side*.525
      monocle.scale.set(1-.49*mature,1-.42*mature,1)
      mesh(monocle,new T.TorusGeometry(.208,.018,8,36),gold,0,0,0)
      stroke(monocle,gold,[[-.2,0,0],[-.3,-.24,.043*side],[-.46,-.24,-.02*side],[-.53,.036,-.1*side]],.011)
    }
  }
}
if(voxel){
  block(body,coat,0,1.35,0,1.58,.81,.76)
  block(neck,coat,.136,.455,0,.49,1,.56).rotation.z=-.19
  block(head,0xc17c51,.515,-.215,0,.41,.35,.61)
  block(head,ivory,.454,.186,0,.039,.159,.159).rotation.x=.785
  for(let i=0;i<5;i++){
    block(neck,mane,-.193+i*.049,.26+i*.196,0,.25,.23,.49)
    block(tail,mane,-.1-.1*i,-i*.166,0,.219,.24,.221)
  }
  block(head,mane,-.02,.428,0,.825,.122,.6)
}
if(cropped){
  for(let i=0;i<12;i++){
    const c=[19,55].includes(index)&&i%3===0?0x493128:mane
    oval(neck,c,-.29+i*.039,.36+i*.077,0,.099,.2,.125,.36)
  }
  stroke(tail,coat,[[0,0,0],[-.261,-.103,0],[-.365,-.601,0]],.045)
  oval(tail,mane,-.392,-.666,0,.093,.198,.087,-.31)
}
if(cat){
  oval(head,0xffdbac,.438,-.163,0,.105,.139,.219)
  oval(head,0x874936,.538,-.112,0,.039,.031,.061)
  curl(tail,[[0,0,0],[-.28,-.18,0],[-.64,.008,0],[-.753,.52,0],[-.581,.698,0],[-.452,.586,0]],[.071,.124,.119,.10,.079,0],coat)
  tail.scale.setScalar(kind==='casper'?1.17:.91)
  for(let i=0;i<3;i++)oval(tail,mane,-.744+i*.032,.434-i*.121,0,.104,.032,.098,-.18)
}
if(kind==='camel'){
  for(const x of [-.47,.077])oval(body,coat,x,1.696,0,.315,.391,.296)
  oval(head,mane,.033,.405,0,.228,.119,.239)
}
if(is('elephant','camel','rhinoceros','hairless')){
  stroke(tail,coat,[[0,0,0],[-.211,-.183,0],[-.239,-.717,0]],.046)
  if(kind!=='hairless')oval(tail,mane,-.255,-.745,0,.07,.131,.068)
}
if(antlers)oval(tail,ivory,-.153,-.076,0,.179,.104,.099,.55)
if(kind==='elephant'){
  trunk=group(head,.548,-.15)
  curl(trunk,[[0,.054,0],[.103,-.129,0],[.159,-.481,0],[.324,-.649,0],[.49,-.545,0]],[.116,.13,.099,.084,.079],coat,1)
  oval(trunk,0x725876,.49,-.545,0,.074,.04,.063,.81)
}
if(kind==='unicorn')spike(head,0xffbb27,[.362,.221,0],[.702,.808+adult*.18,0],.118)
if(is('rhinoceros','dinosaur'))spike(head,0xffe6bc,[.512,-.063,0],[.641,.107+.351*age/6,0],.083+adult*.065)
if(kind==='dinosaur')oval(head,0x39caca,-.25,.134,0,.189,.55,.72,.24)
if(is('dragon','dinosaur')){
  curl(tail,[[0,0,0],[-.27,-.192,0],[-.569,-.341,0],[-.974,-.184,0],[-1.16,.101,0]],[.213,.21,.157,.088,0],coat)
  if(kind==='dragon'){
    for(let i=0;i<6;i++)spike(neck,0xff963a,[-.236+.06*i,.36+.128*i,0],[-.46+.05*i,.478+.128*i,0],.107)
    oval(tail,0xff8430,-1.126,.091,0,.117,.198,.113,-.31)
    spike(tail,0xffb52c,[-1.14,.161,0],[-1.061,.42,0],.096)
  }
}
if(bones){
  stroke(body,ivory,[[-.67,1.54,0],[0,1.64,0],[.48,1.63,0]],.079)
  stroke(neck,ivory,[[0,.113,0],[.11,.496,0],[.314,reach,0]],.109)
  for(let i=0;i<6;i++)mesh(body,new T.TorusGeometry(.343-.018*Math.abs(i-3),.038,8,24),ivory,-.39+i*.149,1.34,0).rotation.y=PI/2
  for(let i=0;i<7;i++)oval(tail,ivory,-.105*i,-.039*i*i/2,0,.097-i*.008,.077,.064)
}
if(kind==='ghost'){
  scene.add(new T.AmbientLight(0xb7e6ff,1.3))
  for(const material of materials.values())if(material.color.getHex()===coat)material.emissive.setHex(0x443399)
}
if(kind==='sivka'){
  const star=new T.Shape()
  for(let j=0;j<10;j++){
    const r=j%2?.054:.124
    star[j?'lineTo':'moveTo'](r*sin(j*PI/5),r*cos(j*PI/5))
  }
  mesh(head,new T.ShapeGeometry(star),0xffcf32,.432,.206,.025).rotation.set(0,1.57,.79,'ZYX')
}
if(is('stinky','ghost','fire-steed','sivka')){
  for(let i=0;i<6;i++)sparks.push(oval(body,kind==='stinky'?0x9cac45:kind==='ghost'?0xd8ffff:0xffba24,0,0,0,.028,.05,.024))
}
for(const side of [-1,1]){
  const z=side
  if(cat){
    stroke(head,0x703927,[[.54,-.128,0],[.54,-.162,.059*z],[.516,-.148,.111*z]],.009)
    for(let j=0;j<3;j++)stroke(head,0xffefda,[[.49,-.156,.136*z],[.499,-.134-.026*j,.246*z],[.445,-.097-.062*j,.409*z]],.005)
  }
  if(kind==='secret'){
    mesh(head,new T.TorusGeometry(.193,.02,8,32),0x241c32,.27,.019,.423*z).rotation.y=.52*z
    stroke(head,0x241c32,[[.361,.02,.271*z],[.473,.053,.172*z],[.517,.077,0]],.017)
  }
  if(antlers&&age>0){
    const rack=group(head,-.093,.393,.146*z)
    rack.scale.setScalar(.32+age*.124)
    stroke(rack,0x905637,[[0,0,0],[-.105,.317,.231*z],[-.19,.47,.351*z],[-.11,.714,.467*z]],.042)
    if(kind==='moose')oval(rack,0xb47c48,-.114,.473,.322*z,.222,.229,.068)
    for(let i=0;i<1+Math.ceil(age/2);i++)
      spike(rack,0xb87943,[-.109,.261+i*.069,(.19+i*.061)*z],[.139-.129*i,.573+.068*i,(.33+.068*i)*z],.052)
  }
  if(kind==='elephant'){
    const ear=ears[side>0?1:0]
    ear.children.forEach(c=>c.visible=false)
    ear.scale.set(1,1,1)
    oval(ear,coat,-.166,-.292,.234*z,.25,.409,.132,.17)
    oval(ear,0xc18997,-.162,-.311,.313*z,.185,.301,.073,.19)
    if(age>=2)spike(head,ivory,[.463,-.292,.167*z],[.583+adult*.26,-.418,.26*z],.052)
  }
  if(is('dinosaur','dragon'))spike(head,ivory,[.092,.284,.22*z],[kind==='dragon'?-.26:.59,.63,.3*z],.093)
  if(kind==='rhinoceros')oval(body,coat,.437,1.399,.249*z,.323,.431,.223,.171)
  if(is('robot-horse','symbiont')){
    const metal=kind==='robot-horse'
    stroke(body,0x49fffe,[[-.533,1.476,.399*z],[-.337,1.314,.409*z],[.047,1.431,.431*z],[.37,1.304,.427*z]],.025)
    for(const x of [-.48,.46]){
      oval(body,metal?0x394868:0x323169,x,1.364,.363*z,.183,.182,.081)
      oval(body,metal?0xfca439:0x69f5ff,x,1.364,.442*z,.094,.094,.034)
    }
  }
  if(is('dragon','pegasus')){
    const wing=group(body,.203,1.603,.267*z)
    wings.push(wing)
    for(let i=0;i<6;i++){
      const c=kind==='dragon'?(i%2?0xce6728:0xff9842):(i%2?0xfff9ef:0xd9cfff)
      oval(wing,c,-.42+.034*i,.402-.099*i,.19*z,.642-i*.039,.119,.082,-.669+.094*i)
    }
  }
}
// Surface markings follow the curved flank, including when the body breathes.
if(!bones&&!voxel){
  const spots=is('knabstrupper','noriker','deer','dinosaur','sivka','gypsy-silver')||index===12||(index<30||index>=67)&&entry.mark==='dapples'
  const piebald=[5,13,31].includes(index)
  const striped=is('zebra','sorraia')
  const colour=striped||[12,43,58,68].includes(index)?0x352329:kind==='dinosaur'?0xff8e42:0xfff2d7
  if(spots||piebald||striped){
    const pos=torso.geometry.attributes.position
    const rgb=[]
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i)
      let mix=0
      if(striped&&(index!==70||x>0))mix=sin(x*31+sin(7*y+x*2)*.94)>0?1:0
      else if(piebald)mix=sin(x*8+y*3)+cos(y*10-x*2)>(index===31?1.49:.43)?1:0
      else for(let j=0;j<17;j++){
        const d=Math.hypot(x+.83-(j%6)*.258-.094*sin(j*13),y-1.12-.235*Math.floor(j/6)-.07*cos(j*2.7))
        mix=max(mix,1-T.MathUtils.smoothstep(d,.052,.112))
      }
      rgb.push(...new T.Color(coat).lerp(new T.Color(colour),mix).toArray())
    }
    torso.geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    torso.material=torso.material.clone()
    torso.material.color.setHex(0xffffff)
    torso.material.vertexColors=true
  }
  if(kind==='zebra')for(let j=0;j<4;j++)oval(neck,0x271c2b,.063*j,.188+j*.155,0,.433-.047*j,.041,.358-.024*j,.17)
  if(kind==='curly')for(let i=0;i<14;i++)oval(neck,mane,-.232+.027*i,.348+.067*i,.238,.115,.122,.111)
}
if(skin!=='classic'&&skin!=='santa_hat'){
  const cloth=document.createElement('canvas')
  cloth.width=200;cloth.height=128
  paintBlanket(cloth.getContext('2d'),skin,0,0,200,128)
  const texture=new T.CanvasTexture(cloth)
  texture.colorSpace=T.SRGBColorSpace
  const geometry=new T.PlaneGeometry(1,1,18,24)
  const points=geometry.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),a=points.getY(i)*3.94
    points.setXYZ(i,x-.071,1.396+(.461-.147*x*x)*breadth*cos(a),.471*sin(a))
  }
  geometry.computeVertexNormals()
  add(body,new T.Mesh(geometry,new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,alphaTest:.15})))
}

const tex=document.createElement('canvas')
tex.width=tex.height=128
const ctx=tex.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64)
gradient.addColorStop(0,'#411d0b')
gradient.addColorStop(.58,'#411d0b88')
gradient.addColorStop(1,'#411d0b00')
ctx.fillStyle=gradient
ctx.fillRect(0,0,128,128)
const map=new T.CanvasTexture(tex)
function shadow(x,z,w,d){
  const plane=add(world,new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})),x,0,z)
  plane.rotation.x=-PI/2
  return plane
}
const shade=shadow(-.08,0,3.35,1.52)
const legs=[]
for(const front of [false,true])for(const side of [-1,1]){
  const x=front?.45:-.496,z=.227*side
  const foot=group(rig,x,0,z)
  if(cat||thick)oval(foot,coat,.025,.113,0,thick?.197:.158,.125,.146)
  else if(voxel)oval(foot,hoof,0,.08,0,.13,.08,.115)
  else loft(foot,hoof,[[.02,0,0,0,0],[.02,.006,0,.149,.124],[.022,.052,0,.146,.122],[0,.143,0,.116,.107],[0,.15,0,0,0]])
  loft(foot,sock?0xffce96:coat,[[0,.106,0,0,0],[0,.14,0,.154,.139],[-.016,.226,0,.155,.14],[-.017,.338,0,.122,.108],[-.012,.43,0,0,0]])
  if(balloon){
    for(const [y,r,tube] of [[.152,.154,.024],[.335,.124,.021]]){
      const band=mesh(foot,new T.TorusGeometry(r,tube,10,32),0xff85ad,0,y,0)
      band.rotation.x=PI/2
    }
  }
  if(sock&&!voxel)for(let i=0;i<9;i++){
    const a=tau*i/9, x=cos(a),z=sin(a)
    curl(foot,[[.085*x,.39,.083*z],[.103*x,.311,.105*z],[.114*x,.247,.111*z],[.151*x-.018,.152+.035*sin(i*3),.138*z]],
      [0,.046,.048,0],i%2?0xffd69d:0xffe1b4)
  }
  if(equine){
    const size=(lightBreed?.79:draft?1.14:.94)*(.94+.06*mature)
    foot.scale.set(size,1,size)
    if([0,5,15,16,25].includes(index))for(let j=0;j<12;j++){
      const a=j*PI/6
      curl(foot,[[.067*cos(a),.44, .067*sin(a)],[.12*cos(a),.28,.12*sin(a)],[.16*cos(a),.16,.16*sin(a)],[.204*cos(a),.11-.055*mature,.182*sin(a)]],[0,.048,.045,0],sock?ivory:coat)
    }
  }
  const limb=loft(rig,kind==="sivka"?0xb35e2e:coat,[[0,0,0,0,0],[0,1,0,0,0]],'curve')
  if(voxel)foot.userData.blocks=[0,1].map(()=>oval(rig,coat,0,0,0,.122,.28,.112))
  legs.push({front,side,x,z,foot,limb,contact:shadow(x,z,.58,.41)})
}
let clock=0,phase=0,jumpTime=0,walk=0,trot=0,previous='',elapsed=0
let neckPose=0,lookYaw=0,pitch=0,lie=0,turn=0,earPose=0,close=0,paw=0,wag=0,crouch=0
if(is('circus-horse')){
  oval(head,0xe9122c,.721,-.095,0,.142,.144,.152)
  oval(head,0xffdbcd,.80,-.024,.091,.031,.028,.029)
  for(let i=0;i<16;i++){
    const a=i*PI/8
    oval(neck,i%2?0xffae12:0xcf1029,.06+.41*cos(a),.31-.11*cos(a),.35*sin(a),.126,.132,.115)
  }
  for(let i=0;i<6;i++)oval(head,mane,-.27+.102*i,.36+.058*sin(i*.74),.13*sin(i*3.6),.155,.145,.2)
  for(const side of [-1,1]){
    const shape=new T.Shape()
    for(let i=0;i<10;i++){
      const r=i%2?.073:.156,a=i*PI/5
      shape[i?'lineTo':'moveTo'](r*sin(a),r*cos(a))
    }
    const badge=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:0xffae12,side:T.DoubleSide}))
    badge.position.set(-.49,1.42,.388*side)
    body.add(badge)
  }
}
const tongue=oval(head,0xe87876,.667,-.324,0,.053,.028,.064)
function frame(ctx,dt,action,sleepingTouch,snack,yaw=0){
  if(renderer.getContext().isContextLost())throw Error('WebGL context lost')
  const cue=action+(snack||'')
  if(cue!==previous){previous=cue;elapsed=0;}
  elapsed+=dt
  clock+=dt
  const t=clock,k=dt?1-Math.exp(-dt*8):1
  const has=(...names)=>names.includes(action)
  const jump=has('happy','victory','startle','giggle')
  if(jump&&!jumpTime&&dt)jumpTime=.001
  if(jumpTime&&(jumpTime+=dt)>1.65)jumpTime=0
  const sprint=has('gallop','play')
  walk+=((has('walk','call','sidestep','prance')?1:0)-walk)*k
  trot+=((has('trot','gallop','play')?1:0)-trot)*k
  phase+=dt*(equine?[1.24,1.16,1.09,1.02,.98,.95,.9][age]*(draft?.87:lightBreed?1.09:1):1)*(.84+.57*trot+(sprint?.41:0))
  const p=phase*tau,breathe=sin(t*2.7),gait=walk+trot
  const low=has('drink','graze','eat'),sad=has('sad','worry','bashful'),sleep=has('nap','rest','roll')
  const chew=sin(elapsed*10)
  const down=low?(cat?.65:thick?.89:1.46)+(action==='eat'?-.36:.04)+chew*.05:0
  neckPose+=(-down+(has('sniff')?-.68+.075*chew:has('stretch','nuzzle')?-.44:
    has('groom')?.19:has('drowsy')?-.25+.17*sin(3*t):sleep?-.6:sad?-.29:
    has('proud','perk','yawn')?.22:0)-neckPose)*k
  lookYaw+=((has('shake')?.52*chew:has('scratch')?1.32+.17*chew:
    has('look','curious','talk','nuzzle')?-.27:has('bashful')?.39:0)-lookYaw)*k
  pitch+=((has('nod')?.34*sin(7*t):has('giggle','eager')?.19*sin(7*t):has('pet','content')?.18:has('talk')?.083*chew:
    has('yawn')?.24*sin(3*t):has('curious')?.13:low?-.2:0)-pitch)*k
  lie+=((sleep?1:0)-lie)*k
  turn+=((has('sidestep')?1:0)-turn)*k
  earPose+=((sleepingTouch||has('ears')?.4*chew:sad?.6:has('perk','startle')?-.27:0)-earPose)*k
  close+=((has('nap')?1:has('content','drowsy','yawn')?.71:has('blink')&&elapsed<.26?.99:0)-close)*k
  paw+=((has('paw','impatient','scratch')?.53+.47*sin(7*t):0)-paw)*k
  wag+=((has('tail','clean','pet','victory','happy')?.55:0)-wag)*k
  crouch+=((has('poop','stretch','drink','graze')?1:0)-crouch)*k
  tongue.visible=has('lick','talk','yawn','eat')&&chew>.05&&!cat&&!voxel
  tongue.scale.x=.05+.03*chew
  head.rotation.x=has('curious')?.215:has('pet')?.146*sin(t*4):0
  rig.rotation.x=has('roll')?tau*T.MathUtils.smoothstep(elapsed,0,1.63):0
  rig.position.y=(1-cos(rig.rotation.x))*.68
  for(const [i,wing] of wings.entries())wing.rotation.x=(i?1:-1)*(.46+.44*sin(5*t))
  if(trunk)trunk.rotation.z=has('drink')?-.46+.59*sin(4*t):.24*sin(t*3)
  sparks.forEach((v,i)=>{
    const f=(t*.51+i/6)%1
    v.position.set(-.89+sin(i*4+t)*.376,1.52+f,.22)
    v.scale.setScalar(sin(f*PI)*(kind==='stinky'?.11:.044))
  })
  const u=max(0,min(1,(jumpTime-.25)/.72)),air=4*u*(1-u)
  const squat=.113*(sin(PI*min(1,jumpTime/.25))**2+sin(PI*min(1,max(0,(jumpTime-.97)/.26)))**2)
  const lift=air*.49+(sprint?.09*sin(phase*tau):0)-squat+walk*.026*sin(p*2)+trot*(.034-.061*cos(p*2))
  body.position.y=height+lift+.012*breathe-lie*min(.66,length*.56)-crouch*.095
  body.rotation.z=air*(.21-.37*u)+.022*gait*cos(p)
  world.rotation.y=yaw-.39+.055*sin(t*1.7)+turn*.19+min(1,-neckPose*.72)*-.21
  world.position.y=0
  neck.rotation.z=neckPose-mature*(arch?.025:sport?.255:.141)+.034*breathe+.059*gait*sin(p*2-.5)+.035*air-squat
  head.rotation.y=-.18+lookYaw-.14*sin(t*1.72)
  head.rotation.z=pitch-mature*(arch?.46:sport?.15:.31)+.033*sin(t*2.4)-.06*gait*sin(p*2)-.15*air
  eyes.forEach(eye=>eye.scale.y=(equine?1-.46*mature:1-.24*adult)*max(.035,1-max(close,.965*Math.exp(-1*(((t+.28)%3.23-1.6)/.065)**2))))
  ears.forEach((ear,i)=>{
    ear.rotation.x=(i?1:-1)*((index===27||kind==="marwari"?-.48:.31)+earPose+.13*sin(t*3+i))
    ear.rotation.z=.11*sin(4*t+i)+.18*gait*sin(p*2)
  })
  tail.rotation.z=(index===6?-.52:equine?.18*mature:0)+.12*sin(t*3)-.19*gait+.134*gait*sin(p*2-.4)-.44*air
  tail.rotation.y=(.32+wag)*sin(t*(3.1+wag*4))
  locks.forEach((lock,i)=>lock.rotation.z=.037*sin(t*3+i)+.102*gait*sin(p*2-i*.31)-.16*air)
  shade.material.opacity=.56-.3*air
  for(const {front,side,x,z,foot,limb,contact} of legs){
    let dx=0,y=0
    for(const running of [false,true]){
      const weight=running?trot:walk
      const f=(phase+(side===1?(sprint?.13:.5):0)+(front?0:running?.5:.25))%1
      const stance=sprint?.34:running?.45:.61
      const swing=max(0,(f-stance)/(1-stance))
      dx+=weight*(running?.342:.23)*(.86+.31*age/6)*(swing?-cos(PI*swing):1-2*f/stance)
      y+=weight*(running?.32:.173)*(age<2?1.32:arch?1.24:draft?.75:1)*sin(PI*swing)**2
    }
    if(front&&side===1){y+=paw*.28;dx+=paw*(.12+.19*sin(7*t))}
    const fx=x+dx*(1-.65*lie)+lie*(front?.42:-.25)+(front?.112-.101*side:-.17-.19*side)*air-.085*side
    y+=air*(front?1.06-.065*side:.67)*min(length,1)
    foot.position.set(fx,y,z)
    foot.rotation.z=-(front?.88:.38)*air-.55*(y-air*(front?1.06-.065*side:.67))
    contact.position.x=fx
    contact.material.opacity=.79*Math.exp(-y*10)
    const hip=new T.Vector3(x,1.34,z).applyEuler(body.rotation).add(body.position)
    const ankle=new T.Vector3(-.016,.24,0).applyEuler(foot.rotation).add(foot.position)
    const bend=(front?1:-1)*(.055+max(0,1.1+height-hip.y+ankle.y)*.425)
    const joint=hip.clone().lerp(ankle,.59)
    joint.x+=bend*(equine?.62:1)+air*(front?.072:-.105)
    if(front)joint.y+=.071*air
    const thickness=bones?.48:thick?1.5:cat?1.15:draft?1.19:lightBreed?.76:tall?.86:1
    const row=(v,r,d,offset=0)=>[v.x+offset,v.y,z,r*thickness,d*thickness]
    if(voxel){
      limb.visible=false
      const blocks=foot.userData.blocks
      for(const [block,a,b] of [[blocks[0],hip,joint],[blocks[1],joint,ankle]]){
        block.position.copy(a).lerp(b,.5)
        block.scale.y=a.distanceTo(b)*.6
        block.rotation.z=-Math.atan2(b.x-a.x,b.y-a.y)
      }
      continue
    }
    limb.shape([row(hip.clone().add(new T.Vector3(0,.27,0)),0,0),
      row(hip,.248,.158),row(hip.clone().lerp(joint,.38),front?.189:.225,.163,front?-.04:.057),
      row(hip.clone().lerp(joint,.77),.126,.117),row(joint,.133,.121),
      row(joint.clone().lerp(ankle,.6),.11-.033*mature,.103-.024*mature),row(ankle,.102,.094),
      row(ankle.clone().add(new T.Vector3(0,-.055,0)),0,0)])
  }
  const pixelWidth=ctx.canvas.width,pixelHeight=ctx.canvas.height
  if(renderer.domElement.width!==pixelWidth||renderer.domElement.height!==pixelHeight)renderer.setSize(pixelWidth,pixelHeight,false)
  renderer.render(scene,camera)
  ctx.clearRect(0,0,pixelWidth,pixelHeight)
  ctx.drawImage(renderer.domElement,0,0,pixelWidth,pixelHeight)
}
function dispose(){
  const resources=new Set()
  scene.traverse(obj=>{
    if(obj.isMesh){
      resources.add(obj.geometry)
      resources.add(obj.material)
      if(obj.material.map)resources.add(obj.material.map)
    }
  })
  for(const resource of resources)resource.dispose()
  renderer.renderLists.dispose()
}
return {frame,dispose}
}

// Cache a lit view of each small prop on the same renderer as the animals.
const propViews=new Map()
export function propView(name){
  if(propViews.has(name))return propViews.get(name)
  const renderer=rendererForPets(),scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1.22,1.22,1.22,-1.22,.1,20)
  camera.position.set(1.7,2.1,6)
  camera.lookAt(0,0,0)
  scene.add(new T.HemisphereLight(0xfffaff,0xffdac7,1.65))
  const sun=new T.DirectionalLight(0xfffdeb,2.8)
  sun.position.set(-4,6,3)
  scene.add(sun)
  const root=new T.Group()
  scene.add(root)
  function part(geo,color,x,y,z,angle=0){
    const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.36}))
    obj.position.set(x,y,z)
    obj.rotation.z=angle
    root.add(obj)
    return obj
  }
  function orb(color,x,y,z,w,h=w,d=w,angle=0){
    const obj=part(new T.SphereGeometry(1,24,16),color,x,y,z,angle)
    obj.scale.set(w,h,d)
    return obj
  }
  const cylinder=(color,x,y,z,r,b,h,a)=>part(new T.CylinderGeometry(r,b,h,32),color,x,y,z,a)
  const rim=(color,y,r)=>part(new T.TorusGeometry(r,.052,10,40),color,0,y,0).rotation.x=Math.PI/2
  if(name==='apple'){
    for(let i=0;i<5;i++)orb(0xe51920,.32*Math.sin(i*1.257),-.18,.32*Math.cos(i*1.257),.57,.77,.57)
    cylinder(0x653123,0,.68,0,.06,.085,.61,-.3)
    orb(0x65b619,-.26,.78,0,.42,.14,.21,-.57)
  }else if(name==='carrot'){
    root.rotation.z=-.73
    cylinder(0xff6906,0,-.29,0,.436,.045,1.68)
    orb(0xff7809,0,.536,0,.435,.18,.435)
    for(let i=-1;i<=1;i++)orb(0x43ab1c,i*.21,.88,0,.145,.43,.128,-i*.58)
  }else if(name==='brezel'){
    const path=[[-.61,-.62],[.45,.64],[.91,.37],[.78,-.32],[0,-.68],[-.83,-.31],[-.9,.35],[-.48,.67],[.62,-.62]]
    const curve=new T.CatmullRomCurve3(path.map(([x,y],i)=>new T.Vector3(x,y,i<2?.22:0)))
    part(new T.TubeGeometry(curve,84,.18,12),0xc36519,0,0,0)
    for(let i=0;i<24;i++){const p=curve.getPoint(i/24);orb(0xfff1de,p.x,p.y,p.z+.17,.041)}
  }else if(name==='hay'){
    root.rotation.z=.21
    for(let i=0;i<72;i++)cylinder(i%3?0xffc33b:0xc38f26,0,(i%9-4)*.14,(Math.floor(i/9)-3.5)*.136,.081,.094,1.87+.2*Math.sin(i),1.57+.034*Math.cos(i))
    for(const x of [-.48,.48])part(new T.BoxGeometry(.145,1.34,1.18),0x926326,x,0,0)
  }else if(name==='water'||name==='oats'){
    const water=name==='water'
    cylinder(water?0x337eb7:0x9a4921,0,-.16,0,.91,.65,1.26)
    rim(0xffc657,.48,.91);rim(0x653631,-.72,.69)
    cylinder(water?0x36dcff:0xefa834,0,.49,0,.856,.84,.05)
    if(water){
      part(new T.TorusGeometry(.87,.047,8,32,Math.PI),0xa2c8e8,0,.34,0).scale.y=.74
      orb(0xdcffff,-.23,.523,.23,.31,.015,.066)
    }else for(let i=0;i<88;i++){
      const r=.77*Math.sqrt(i/88)
      orb(i%2?0xffdf83:0xde9d37,r*Math.cos(i*2.4),.79-.38*r,r*Math.sin(i*2.4),.133,.096,.088,i)
    }
  }else if(name==='ball'){
    orb(0xe82961,0,0,0,1.09)
    for(let i=0;i<6;i++)part(new T.SphereGeometry(1.1,16,24,i*Math.PI/3,.51),i%2?0xffda49:0xfff3dd,0,0,0)
    root.rotation.z=.58
  }else if(name==='broom'){
    camera.position.set(1,1,7)
    camera.lookAt(0,0,0)
    cylinder(0xbc6523,0,.39,0,.078,.084,1.58)
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10
      cylinder(i%2?0xe89618:0xffcb3f,.244*Math.cos(a),-.69,.14*Math.sin(a),.058,.107,.78,.39*Math.cos(a))
    }
    cylinder(0xb72341,0,-.415,0,.237,.309,.135)
    cylinder(0xfc4058,0,-.54,0,.31,.344,.065)
  }else if(name==='brush'){
    root.rotation.z=-.63
    orb(0xa84620,0,.25,0,1,.26,.56)
    orb(0xf0af32,0,.43,0,.6,.21,.27)
    for(let i=0;i<40;i++)cylinder(0xffdf9a,(i%10-4.5)*.157,-.13,(Math.floor(i/10)-1.5)*.19,.084,.093,.65)
  }else if(name==='potion'){
    orb(0x7f37cc,0,-.32,0,.81,.82,.81)
    cylinder(0x9b68fa,0,.45,0,.29,.36,.78)
    rim(0xffc342,.72,.339)
    cylinder(0xb86723,0,.88,0,.26,.21,.29)
  }else{
    for(let i=0;i<3;i++)orb(0x763715,.06*i,-.69+.45*i,0,1-i*.22,.44,.78-i*.18)
  }
  renderer.setSize(320,320,false)
  renderer.render(scene,camera)
  const icon=renderer.domElement.toDataURL()
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  propViews.set(name,icon)
  return icon
}
