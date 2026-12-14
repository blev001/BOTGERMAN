import * as T from "three"

// Each spray has an interior shaded crown and individually oriented leaves.
export function spray(){
 const vertices=[],colors=[],normals=[]
 const core=new T.IcosahedronGeometry(.78,1)
 const p=core.attributes.position
 for(let j=0;j<p.count;j++){
   const v=new T.Vector3().fromBufferAttribute(p,j)
   vertices.push(...v.toArray());normals.push(...v.normalize().toArray())
   colors.push(.41,.5,.36)
 }
 for(let j=0;j<175;j++){
   const y=1-2*(j+.5)/175,r=Math.sqrt(1-y*y),a=j*2.39996
   const n=new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
   const pos=n.clone().multiplyScalar(.86+.071*Math.sin(j*51)+.09*Math.sin(5*a+3*y))
   const axis=new T.Vector3(Math.cos(a+.7),.28*Math.sin(j),Math.sin(a+.7))
   const w=axis.clone().multiplyScalar(.111+.048*Math.sin(j*17))
   const h=new T.Vector3().crossVectors(n,axis).normalize().multiplyScalar(.134)
   const left=pos.clone().sub(w),right=pos.clone().add(w),tip=pos.clone().add(h),base=pos.clone().sub(h)
   const light=.88+.35*Math.cos(j*113)+.23*y
   for(const v of [left,tip,right,right,base,left]){
     vertices.push(...v.toArray());normals.push(n.x*.72,n.y*.72+.31,n.z*.72)
     colors.push(light*(1.08+.22*Math.sin(j*22)),light,light*.86)
   }
 }
 core.dispose()
 const geo=new T.BufferGeometry()
 for(const [key,data] of [["position",vertices],["color",colors],["normal",normals]])geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
 return geo
}
