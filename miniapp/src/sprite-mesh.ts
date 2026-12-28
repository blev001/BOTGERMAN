import type {Point} from "./hoof-rig";

export type Vertex={x:number;y:number};
export type Triangle=readonly [number,number,number];
export type MeshCheck={triangle:Triangle;minArea:number};

export function spriteMesh(width:number,height:number) {
  // Rig textures are normalised to roughly 110x114 px, where a 4 px grid leaves
  // only two or three vertices across a leg and tears thin limbs while posing.
  const step=Math.max(2,Math.min(4,Math.round(Math.min(width,height)/56)));
  const columns=Math.ceil((width-1)/step),rows=Math.ceil((height-1)/step);
  const points:Vertex[]=[];
  const triangles:Triangle[]=[];
  for(let row=0;row<=rows;row++){
    for(let column=0;column<=columns;column++){
      points.push({x:Math.min(width-1,column*step),y:Math.min(height-1,row*step)});
      if(row===0||column===0)continue;
      const lower=row*(columns+1)+column;
      const upper=lower-columns-1;
      triangles.push([upper-1,upper,lower],[upper-1,lower,lower-1]);
    }
  }
  return {points,triangles,columns,rows,step};
}

export function signedArea(a:Vertex,b:Vertex,c:Vertex){
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
}

export function keepSurfaceOpen(points:Vertex[],checks:readonly MeshCheck[],fallback:()=>Vertex[]){
  if(checks.every(({triangle:[a,b,c],minArea})=>signedArea(points[a],points[b],points[c])>=minArea))return points;
  const rest=fallback();
  let low=0,high=1;
  const open=(weight:number)=>checks.every(({triangle:[a,b,c],minArea})=>{
    const p=rest[a],q=rest[b],r=rest[c];
    const m=points[a],n=points[b],o=points[c],quiet=1-weight;
    const bx=(q.x-p.x)*quiet+(n.x-m.x)*weight,by=(q.y-p.y)*quiet+(n.y-m.y)*weight;
    const cx=(r.x-p.x)*quiet+(o.x-m.x)*weight,cy=(r.y-p.y)*quiet+(o.y-m.y)*weight;
    return bx*cy-by*cx>=minArea;
  });
  for(let pass=0;pass<7;pass++){
    const middle=(low+high)/2;
    if(open(middle))low=middle;
    else high=middle;
  }
  return rest.map((p,i)=>({x:p.x+(points[i].x-p.x)*low,y:p.y+(points[i].y-p.y)*low}));
}

export function projectMeshPoint(mesh:ReturnType<typeof spriteMesh>,positions:readonly Vertex[],[x,y]:Point):Point {
  const col=Math.max(0,Math.min(mesh.columns-1,Math.floor(x/mesh.step)));
  const row=Math.max(0,Math.min(mesh.rows-1,Math.floor(y/mesh.step)));
  const i=row*(mesh.columns+1)+col;
  const tl=mesh.points[i], br=i+mesh.columns+2;
  const tx=Math.max(0,Math.min(1,(x-tl.x)/Math.max(1,mesh.points[br].x-tl.x)));
  const ty=Math.max(0,Math.min(1,(y-tl.y)/Math.max(1,mesh.points[br].y-tl.y)));
  const across=positions[tx>=ty?i+1:i+mesh.columns+1];
  const a=1-Math.max(tx,ty),b=Math.abs(tx-ty),c=Math.min(tx,ty);
  return [positions[i].x*a+across.x*b+positions[br].x*c,positions[i].y*a+across.y*b+positions[br].y*c];
}

export function rotateAround(x:number,y:number,[px,py]:Point,angle:number):Point {
  const cos=Math.cos(angle),sin=Math.sin(angle);
  return [px+(x-px)*cos-(y-py)*sin,py+(x-px)*sin+(y-py)*cos];
}

export function rotator([px,py]:Point,angle:number): (point:Point)=>Point {
  const cos=Math.cos(angle),sin=Math.sin(angle);
  return ([x,y])=>[px+(x-px)*cos-(y-py)*sin,py+(x-px)*sin+(y-py)*cos];
}

export function segmentTransform(from:Point,to:Point,newFrom:Point,newTo:Point): (x:number,y:number)=>Point {
  const dx=to[0]-from[0],dy=to[1]-from[1];
  const length=Math.hypot(dx,dy);
  const nx=newTo[0]-newFrom[0],ny=newTo[1]-newFrom[1];
  const distance=Math.hypot(nx,ny);
  if(length<.01||distance<.01)return (x,y)=>[x+newFrom[0]-from[0],y+newFrom[1]-from[1]];
  const stretch=distance/(length*length);
  const normal=1/length;
  const ux=nx/distance,uy=ny/distance;
  return (x,y)=>{
    const rx=x-from[0],ry=y-from[1];
    const along=(rx*dx+ry*dy)*stretch;
    const side=(ry*dx-rx*dy)*normal;
    return [newFrom[0]+along*ux-side*uy,newFrom[1]+along*uy+side*ux];
  };
}

type Mesh=ReturnType<typeof spriteMesh>;
export function drawMesh(ctx:CanvasRenderingContext2D,mesh:Mesh,points:readonly Vertex[],sprite:ImageData,overlay:ImageData,frame:ImageData,scale=1,detail?:ImageData) {
  const {width,height,data:target}=frame;
  target.fill(0);
  const source=detail??sprite;
  const texture=source.data, decoration=overlay.data;
  const detailX=source.width/sprite.width,detailY=source.height/sprite.height;
  for(const [i,j,k] of mesh.triangles){
    const a=points[i],b=points[j],c=points[k];
    const base=mesh.points[i],right=mesh.points[j],left=mesh.points[k];
    const bx=(b.x-a.x)*scale,by=(b.y-a.y)*scale,cx=(c.x-a.x)*scale,cy=(c.y-a.y)*scale;
    const ax=a.x*scale,ay=a.y*scale;
    const determinant=bx*cy-by*cx;
    if(Math.abs(determinant)<.00001)continue;
    const top=Math.max(0,Math.ceil(Math.min(ay,ay+by,ay+cy)));
    const bottom=Math.min(height-1,Math.floor(Math.max(ay,ay+by,ay+cy)));
    const start=Math.max(0,Math.ceil(Math.min(ax,ax+bx,ax+cx)));
    const end=Math.min(width-1,Math.floor(Math.max(ax,ax+bx,ax+cx)));
    if(top>bottom||start>end)continue;
    const inv=1/determinant;
    const dux=cy*inv,duy=-cx*inv,dvx=-by*inv,dvy=bx*inv;
    const rx=right.x-base.x,ry=right.y-base.y,lx=left.x-base.x,ly=left.y-base.y;
    const dsx=dux*rx+dvx*lx,dsy=dux*ry+dvx*ly,dwx=-dux-dvx;
    for(let y=top;y<=bottom;y++){
      let u=((start-ax)*cy-(y-ay)*cx)*inv;
      let v=((y-ay)*bx-(start-ax)*by)*inv;
      let w=1-u-v;
      let sourceX=base.x+u*rx+v*lx,sourceY=base.y+u*ry+v*ly;
      let dest=(y*width+start)*4;
      for(let x=start;x<=end;x++,u+=dux,v+=dvx,w+=dwx,sourceX+=dsx,sourceY+=dsy,dest+=4){
        if(u<-.00001||v<-.00001||w<-.00001)continue;
        const sx=(sourceX+.5)|0,sy=(sourceY+.5)|0;
        if(sx<0||sy<0||sx>=sprite.width||sy>=sprite.height)continue;
        let tx=((sourceX+.5)*detailX)|0,ty=((sourceY+.5)*detailY)|0;
        if(tx>=source.width)tx=source.width-1;
        if(ty>=source.height)ty=source.height-1;
        const src=(ty*source.width+tx)*4;
        if(!texture[src+3])continue;
        const color=(sy*sprite.width+sx)*4;
        const amount=decoration[color+3]/255;
        target[dest]=texture[src]*(1-amount)+decoration[color]*amount;
        target[dest+1]=texture[src+1]*(1-amount)+decoration[color+1]*amount;
        target[dest+2]=texture[src+2]*(1-amount)+decoration[color+2]*amount;
        target[dest+3]=texture[src+3];
      }
    }
  }
  ctx.putImageData(frame,0,0);
}
