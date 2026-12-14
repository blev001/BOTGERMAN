import * as T from "three"

// Radial sections taper towards a displaced summit. Use the same profile
// for the branches of each tier of a fir, with alternating needle tips.
export function relief(fir=false){
  const vertices=[],indices=[]
  const n=fir?20:30,rows=fir?4:11
  for(let i=0;i<=rows;i++){
    const t=i/rows
    for(let j=0;j<n;j++){
      const a=j*Math.PI*2/n
      const rough=Math.sin(9*a+3*t)+Math.sin(4*a+5*t)*.72+Math.cos(17*a+2*i)*.42
      const r=(1-t)*(fir?(j%2?.54:1)+.09*rough:1+.16*rough+.11*Math.sin(3*a+5*t))
      const y=t-.5+(1-t)*(fir?.12*(Math.sin(j*3.1)+Math.sin(a*7)):.092*rough)
      vertices.push(Math.cos(a)*r+(fir?0:.18*t*t),y,Math.sin(a)*r)
      if(i){
        const k=i*n+j,l=i*n+(j+1)%n
        indices.push(k-n,k,l-n,l-n,k,l)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// A whorl of drooping, overlapping boughs. Fold both sides of each branch
// down from its spine so the silhouette breaks up even from above.
export function boughs(){
  const v=[]
  for(let i=0;i<18;i++){
    const a=2.39996*i,level=i/18
    const start=.092+level*.435
    const length=(1.04-.67*level)*(.89+.13*Math.cos(i*23))
    function point(f,side){
      const notch=Math.round(6*f)%2===1
      const d=length*(f+(side&&notch?.125:0))
      const spread=side*length*(1.02-f)*(notch?.52:.32)
      const y=start-(.67-level*.58)*f**.77-.17*Math.abs(spread)+.071*f*f
      return [Math.sin(a)*d+Math.cos(a)*spread,y,Math.cos(a)*d-Math.sin(a)*spread]
    }
    for(let n=0;n<6;n++)for(const side of [-1,1]){
      const f=n/6,g=(n+1)/6
      const p=point(f,0),q=point(g,0),r=point(f,side),s=point(g,side)
      v.push(...(side===1?[...p,...q,...r,...q,...s,...r]:[...p,...r,...q,...q,...r,...s]))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute("position",new T.Float32BufferAttribute(v,3))
  geo.computeVertexNormals()
  return geo
}
