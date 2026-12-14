import * as T from 'three'
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
const scene=new T.Scene(), camera=new T.OrthographicCamera(-2,2,2/.57,-2/.57,.1,50)
camera.position.set(0,2.95,10)
camera.lookAt(0,1.52,0)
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
const coat=0xdf8e45,cream=0xffdf9a,white=0xffefcf,hoof=0x765049,dark=0x301724
function add(parent,obj,x=0,y=0,z=0){
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
const group=(p,...v)=>add(p,new T.Group(),...v)
const sphere=new T.SphereGeometry(1,52,36)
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
function mesh(p,geo,color,...v){
  if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:color===dark?.21:.73,side:T.DoubleSide}))
  if(color===coat || color===0xffce96)materials.get(color).onBeforeCompile=coatFinish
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
  const geo=new T.BufferGeometry(), n=48, steps=rows.length*6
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
      for(let j=0;j<n;j++){
        const a=tau*j/n,h=max(0,r)*cos(a),v=max(0,s)*sin(a)
        if(axis==='curve'){
          const point=h=>points[max(0,min(points.length-1,k+h))]
          const sample=h=>[0,1].map(m=>point(h)[m]*(1-t)+point(h+1)[m]*t)
          const before=sample(-1),after=sample(1)
          const dx=after[0]-before[0],dy=after[1]-before[1]
          const scale=h/max(.00001,Math.hypot(dx,dy))
          data.setXYZ(i*n+j,x-dy*scale,y+dx*scale,z+v)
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
const world=group(scene),body=group(world)
loft(body,coat,[[-1.01,1.33,0,0,0],[-.94,1.34,0,.26,.23],[-.73,1.34,0,.43,.365],[-.5,1.32,0,.46,.405],[-.18,1.28,0,.44,.4],[.18,1.29,0,.46,.425],[.52,1.34,0,.49,.405],[.78,1.36,0,.39,.33],[.92,1.35,0,.2,.2],[.97,1.43,0,0,0]],'x')
body.children[0].scale.set(.82,.83,.94)
body.children[0].position.y=.258
const neck=group(body,.427,1.4)
loft(neck,coat,[[0,-.32,0,0,0],[0,-.12,0,.37,.325],[.022,.15,0,.422,.35],[.096,.44,0,.326,.277],[.21,.73,0,.27,.25],[.33,.92,0,.22,.21],[.37,1,0,0,0]])
const head=group(neck,.31,.858)
head.scale.set(1.09,1.14,1.115)
loft(head,coat,[[-.466,.02,0,0,0],[-.405,.03,0,.267,.265],[-.24,.02,0,.438,.392],[0,0,0,.47,.439],[.206,-.024,0,.423,.406],[.363,-.081,0,.336,.326],[.483,-.156,0,.235,.251],[.584,-.218,0,.136,.174],[.64,-.23,0,0,0]],'x')
loft(head,white,[[.13,.418,0,0,0],[.236,.368,0,.03,.098],[.35,.265,0,.034,.067],[.443,.132,0,.034,.05],[.513,.025,0,.038,.058],[.575,-.07,0,.024,.083],[.59,-.116,0,0,0]],'x')
oval(head,0xffc28e,.525,-.211,0,.189,.177,.239)
const smile=Array.from({length:25},(_,i)=>{
  const a=(i-12)*.093
  const y=-.306+.083*(1-cos(a))
  const radius=Math.sqrt(1-((y+.211)/.177)**2)
  return [.525+.189*radius*cos(a),y,.239*radius*sin(a)]
})
stroke(head,0x793c2c,smile,.009)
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
  loft(inner,0x8e4228,[[0,.01,0,0,0],[.017,.11,0,.032,.085],[.019,.2,0,.026,.067],[.004,.305,0,0,0]])
  const eye=group(head,.244,.017,side*.37)
  eye.rotation.y=side*.525
  eye.scale.z=.63
  eyes.push(eye)
  oval(eye,0x421a21,0,.012,0,.163,.184,.076)
  oval(eye,0xfff6e8,.003,-.009,.021*side,.152,.169,.073)
  oval(eye,0x663121,.027,.001,.067*side,.125,.15,.062)
  oval(eye,0xbb6730,.028,-.057,.082*side,.11,.092,.057)
  oval(eye,dark,.026,.025,.089*side,.108,.122,.069)
  oval(eye,0xffffff,-.014,.087,.151*side,.037,.039,.016)
  oval(eye,0xffecd4,.086,-.043,.149*side,.016,.017,.008)
  for(let i=0;i<3;i++){
    const y=.023+.046*i
    stroke(eye,0x36141c,[[-.118,y,.03*side],[-.167+i*.017,y+.005,.022*side],[-.198+i*.015,y+.035,.008*side]],.009)
  }
  stroke(head,0x92401d,[[.093,.218,.38*side],[.168,.278,.325*side],[.24,.277,.268*side]],.022)
  const cheek=oval(head,0xff9865,.113,-.176,.372*side,.142,.095,.051,.08)
  cheek.rotation.y=.31*side
  cheek.rotation.x=.39*side
  const nostril=oval(head,0x622925,.661,-.144,side*.137,.028,.022,.012,-.68)
  nostril.rotation.y=.79*side
}
const locks=[]
// Sculpt tapered locks with longitudinal grooves and warm shaded roots.
function curl(parent,points,widths,tint,flat=.78){
  const line=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  const n=44,m=48,frames=line.computeFrenetFrames(n,false)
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
const shades=[0xffd69a,0xffedc4,0xffcc89,0xffe6b6]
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
    const hair=group(neck,-.19+.052*i,.396+.115*i,.062*s)
    locks.push(hair)
    const h=.077*sin(i*2)
    curl(hair,[[.116,.069,0],[-.025,.095,.094*s],[-.118,.01,.198*s],[-.278,-.081+h,.224*s],[-.372,-.048+h,.21*s]],[0,.162,.143,.086,0],shades[i%4])
    curl(hair,[[.075,.068,.094*s],[.004,.027,.216*s],[-.064,-.09,.276*s],[-.18,-.169+h,.278*s],[-.276,-.126+h,.257*s]],[0,.123,.101,.063,0],shades[(i+1)%4])
  }
}
for(let i=-2;i<=2;i++){
  const hair=group(head,.009,.395,.083*i)
  locks.push(hair)
  const h=.018*i
  curl(hair,[[-.144,-.064,0],[.028,.051-h,.025],[.164,.072-h,.042],[.288,.012-h,.011],[.371,.066-h,-.061]],[0,.091,.101,.066,0],shades[i+2&3])
}
curl(head,[[.243,.401,.03],[.216,.41,.186],[.116,.38,.301],[-.009,.324,.361],[-.081,.341,.373]],[0,.078,.073,.038,0],0xffeac3)
const tail=group(body,-.69,1.56)
for(let i=-4;i<=4;i++){
  const a=i*PI/4.5,y=.161*cos(a),z=.154*sin(a)
  curl(tail,[[.075,-.104,0],[-.142,.111+y*.62,z*.71],[-.411,.134+y,z],[-.602,-.044+y*.61,z],[-.604-y,-.236,z],[-.499-y*.72,-.34-y*.42,z*.84],[-.459,-.366-y*.63,z*.65]],
    [0,.122,.151,.17,.157,.111,0],shades[(i+4)%4],.94)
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
  const foot=group(world,x,0,z)
  loft(foot,hoof,[[.02,0,0,0,0],[.02,.006,0,.149,.124],[.022,.052,0,.146,.122],[0,.143,0,.116,.107],[0,.15,0,0,0]])
  loft(foot,0xffce96,[[0,.106,0,0,0],[0,.14,0,.154,.139],[-.016,.226,0,.155,.14],[-.017,.338,0,.122,.108],[-.012,.43,0,0,0]])
  for(let i=0;i<9;i++){
    const a=tau*i/9, x=cos(a),z=sin(a)
    curl(foot,[[.085*x,.39,.083*z],[.103*x,.311,.105*z],[.114*x,.247,.111*z],[.151*x-.018,.152+.035*sin(i*3),.138*z]],
      [0,.046,.048,0],i%2?0xffd69d:0xffe1b4)
  }
  const limb=loft(world,coat,[[0,0,0,0,0],[0,1,0,0,0]],'curve')
  legs.push({front,side,x,z,foot,limb,contact:shadow(x,z,.58,.41)})
}
let mode=0, angle=-.39,paused=false,clock=0,phase=0,jumpTime=0
let walk=0,trot=0
const buttons=[...document.querySelectorAll('footer button')]
function select(i){
  mode=i
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
  if(paused) pause.click()
}
buttons.forEach((b,i)=>b.onclick=()=>select(i))
const pause=document.querySelector('#pause')
pause.onclick=()=>{
  paused=!paused
  pause.textContent=paused?'▶':'Ⅱ'
  pause.setAttribute('aria-label',paused?'Продолжить':'Пауза')
}
let start
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  start=[e.clientX,angle]
}
canvas.onpointermove=e=>{
  if(canvas.hasPointerCapture(e.pointerId))angle=start[1]+(e.clientX-start[0])*tau/canvas.clientWidth
}
canvas.onclick=e=>{if(Math.abs(e.clientX-start[0])<5)select(3)}
function draw(dt){
  clock+=dt
  const t=clock,k=1-Math.exp(-dt*8)
  if(mode===3 && !jumpTime && walk+trot<.12) jumpTime=.001
  if(jumpTime>0 && (jumpTime+=dt)>1.65)jumpTime=0
  walk+=((mode===1&&!jumpTime?1:0)-walk)*k
  trot+=((mode===2&&!jumpTime?1:0)-trot)*k
  phase+=dt*(.84+.57*trot)
  const p=phase*tau,breathe=sin(t*2.7),gait=walk+trot
  const u=max(0,min(1,(jumpTime-.25)/.72)),air=4*u*(1-u)
  const squat=.113*(sin(PI*min(1,jumpTime/.25))**2+sin(PI*min(1,max(0,(jumpTime-.97)/.26)))**2)
  const lift=air*.72-squat+walk*.026*sin(p*2)+trot*(.034-.061*cos(p*2))
  body.position.y=lift+.012*breathe
  body.rotation.z=air*(.21-.37*u)+.022*gait*cos(p)
  world.rotation.y=angle
  world.position.y=-.12
  neck.rotation.z=.034*breathe+.059*gait*sin(p*2-.5)+.035*air-squat
  head.rotation.y=-.18-.14*sin(t*1.72)
  head.rotation.z=.033*sin(t*2.4)-.06*gait*sin(p*2)-.15*air
  eyes.forEach(eye=>eye.scale.y=1-.965*Math.exp(-1*(((t+.28)%3.23-1.6)/.065)**2))
  ears.forEach((ear,i)=>{
    ear.rotation.x=(i?1:-1)*(.31+.13*sin(t*3+i))
    ear.rotation.z=.11*sin(4*t+i)+.18*gait*sin(p*2)
  })
  tail.rotation.z=.12*sin(t*3)-.19*gait+.134*gait*sin(p*2-.4)-.44*air
  tail.rotation.y=.32*sin(t*3.1)
  locks.forEach((lock,i)=>lock.rotation.z=.037*sin(t*3+i)+.102*gait*sin(p*2-i*.31)-.16*air)
  shade.material.opacity=.56-.3*air
  for(const {front,side,x,z,foot,limb,contact} of legs){
    let dx=0,y=0
    for(const running of [false,true]){
      const weight=running?trot:walk
      const f=(phase+(side===1?.5:0)+(front?0:running?.5:.25))%1
      const stance=running?.45:.61
      const swing=max(0,(f-stance)/(1-stance))
      dx+=weight*(running?.342:.23)*(swing?-cos(PI*swing):1-2*f/stance)
      y+=weight*(running?.32:.173)*sin(PI*swing)**2
    }
    const fx=x+dx+(front?.112-.101*side:-.17-.19*side)*air-.085*side
    y+=air*(front?1.29-.065*side:.83)
    foot.position.set(fx,y,z)
    foot.rotation.z=-(front?.88:.38)*air-.55*(y-air*(front?1.29-.065*side:.83))
    contact.position.x=fx
    contact.material.opacity=.79*Math.exp(-y*10)
    const hip=new T.Vector3(x,1.34,z).applyEuler(body.rotation).add(body.position)
    const ankle=new T.Vector3(-.016,.24,0).applyEuler(foot.rotation).add(foot.position)
    const bend=(front?1:-1)*(.055+max(0,1.1-hip.y+ankle.y)*.425)
    const joint=hip.clone().lerp(ankle,.59)
    joint.x+=bend+air*(front?.072:-.105)
    if(front)joint.y+=.071*air
    const row=(v,r,d,offset=0)=>[v.x+offset,v.y,z,r,d]
    limb.shape([row(hip.clone().add(new T.Vector3(0,.27,0)),0,0),
      row(hip,.248,.158),row(hip.clone().lerp(joint,.38),front?.189:.225,.163,front?-.04:.057),
      row(hip.clone().lerp(joint,.77),.126,.117),row(joint,.133,.121),
      row(joint.clone().lerp(ankle,.6),.11,.103),row(ankle,.102,.094),
      row(ankle.clone().add(new T.Vector3(0,-.055,0)),0,0)])
  }
  renderer.render(scene,camera)
}
function resize(){
  renderer.setSize(canvas.clientWidth*min(devicePixelRatio,2),canvas.clientHeight*min(devicePixelRatio,2),false)
}
resize()
window.addEventListener('resize',resize)
let last=performance.now()
function frame(now){
  draw(paused?0:min(.05,(now-last)/1000))
  last=now
  requestAnimationFrame(frame)
}
frame(last)
const reference=document.querySelector('#reference')
reference.onclick=()=>reference.setAttribute('aria-expanded',reference.getAttribute('aria-expanded')!=='true')
