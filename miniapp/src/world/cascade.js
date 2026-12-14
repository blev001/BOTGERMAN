import * as T from "three"

// Each ledge feeds a curved sheet of water into the next basin.
export function cascade(scene,ticks,materials){
 const clock={value:0}
 const material=new T.ShaderMaterial({
  uniforms:{clock},side:T.DoubleSide,
  vertexShader:`varying vec2 p;
   void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;uniform float clock;
   float hash(float v){return fract(sin(v*75.23)*13217.62);}
   float bands(float x){float k=floor(x);return mix(hash(k),hash(k+1.),smoothstep(0.,1.,fract(x)));}
   void main(){
    float flow=p.y-clock*1.35;
    float x=p.x+.009*sin(18.*flow+p.x*9.);
    float streak=bands(92.*x)*.58+bands(33.*x)*.34+.16*sin(24.*flow+bands(x*30.)*5.);
    float foam=smoothstep(.72,1.,p.y)+smoothstep(.85,1.,streak);
    vec3 base=mix(vec3(.026,.22,.28),vec3(.69,.93,.97),smoothstep(.12,.96,streak));
    gl_FragColor=vec4(mix(base,vec3(.96,1.,1.),min(foam,1.)),1.);
    #include <colorspace_fragment>
   }`
 })
 materials.add(material);ticks.push(t=>clock.value=t)
 for(let j=0;j<4;j++){
   const geo=new T.PlaneGeometry(1,1,36,14),pos=geo.attributes.position,uv=geo.attributes.uv
   for(let i=0;i<pos.count;i++){
     const v=uv.getY(i),u=uv.getX(i)-.5
     pos.setXYZ(i,Math.sin(j*3.6)*.61+(2.6+.43*v+.36*j)*u,4.87-j*1.19-1.42*v*v+.072*Math.cos(34*u+5*v),-3.57+j*1.33+1.54*v+.12*Math.sin(12*u+j))
   }
   scene.add(new T.Mesh(geo,material))
 }
}
