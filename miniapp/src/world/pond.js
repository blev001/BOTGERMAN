import * as T from "three"
// A mirrored camera supplies the sky and the actual architecture above the waterline.
export function pond(scene,camera,sea,id){
 const target=new T.WebGLRenderTarget(384,288)
 const mirror=camera.clone(),project=new T.Matrix4(),clock={value:0}
 const mat=new T.ShaderMaterial({
  uniforms:{image:{value:target.texture},mirror:{value:project},time:clock,tint:{value:new T.Color(({6:0x075779,8:0x124990,9:0x2a766b,10:0x11608a,14:0x00917a,22:0x00aebd,26:0x78949a,37:0x385c35,39:0x087bcc,40:0x176083})[id]??(sea?0x008fb4:0x155f6a))}},
  vertexShader:`varying vec3 world;varying vec4 reflected;uniform mat4 mirror;
    void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;reflected=mirror*p;
    gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:`varying vec3 world;varying vec4 reflected;uniform vec3 tint;uniform sampler2D image;uniform float time;
  vec2 slope(vec2 p){
    vec2 a=vec2(0.);
    for(int j=0;j<5;j++){
      float k=float(j)+1.,t=time*(.41*k+.38);
      p=mat2(.91,-.41,.41,.91)*p*1.41;
      a+=vec2(sin(p.x*.62+t+p.y),cos(p.y*1.6-t+sin(p.x+t)))/k;
    }
    return a;
  }
  void main(){
    vec2 a=slope(world.xz*vec2(2.,4.));
    vec3 n=normalize(vec3(a.x*.068,1.,a.y*.064)),eye=normalize(cameraPosition-world);
    float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    vec2 q=reflected.xy/reflected.w*.5+.5+vec2(.004,.012)*a;
    vec3 sky=texture2D(image,clamp(q,0.,1.)).rgb;
    float sparkle=pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.31,.41,-1.)))),126.);
    vec3 col=mix(tint*(1.06+.21*a.y),sky,.21+.47*fresnel)+vec3(1.,.88,.69)*sparkle*.85;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(82,34.2),mat)
 mesh.rotation.x=-Math.PI*.5;mesh.position.set(0,-.061,-16);scene.add(mesh)
 let stamp=-2,x=Infinity
 return {update(renderer,t){
  clock.value=t
  if(t-stamp<.24&&Math.abs(camera.position.x-x)<.048)return
  stamp=t;x=camera.position.x
  mirror.copy(camera);mirror.position.y=-camera.position.y-.122
  const v=camera.getWorldDirection(new T.Vector3());v.y*=-1
  mirror.lookAt(mirror.position.clone().add(v));mirror.updateMatrixWorld()
  project.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
  const old=renderer.getRenderTarget()
  mesh.visible=false
  try{renderer.setRenderTarget(target);renderer.render(scene,mirror)}
  finally{renderer.setRenderTarget(old);mesh.visible=true}
 },dispose(){mat.dispose();target.dispose()}}
}
