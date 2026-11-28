const pendingImages=new Map<string,Promise<HTMLImageElement>>();

export function loadSprite(url:string) {
  let promise=pendingImages.get(url);
  if(!promise){
    promise=new Promise<HTMLImageElement>((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>{pendingImages.delete(url);reject(new Error("Sprite did not load"));};
      image.src=url;
    });
    pendingImages.set(url,promise);
  }
  return promise;
}

export function clearMatte({data,width,height}:ImageData,softEdge=false) {
  const area=width*height;
  const queue=new Int32Array(area);
  const seen=new Uint8Array(area);
  let size=0;
  function visit(point:number) {
    if(seen[point])return;
    seen[point]=1;
    const i=point*4;
    const low=Math.min(data[i],data[i+1],data[i+2]);
    const high=Math.max(data[i],data[i+1],data[i+2]);
    const paleEdge=softEdge&&data[i+3]<220&&low>=211&&high-low<=18;
    if(data[i+3]>=145&&!paleEdge&&(low<234||high-low>14))return;
    data[i+3]=0;
    queue[size++]=point;
  }
  for(let x=0;x<width;x++){visit(x);visit(area-width+x);}
  for(let y=1;y<height-1;y++){visit(y*width);visit(y*width+width-1);}
  for(let read=0;read<size;read++){
    const point=queue[read];
    if(point%width>0)visit(point-1);
    if(point%width<width-1)visit(point+1);
    if(point>=width)visit(point-width);
    if(point<area-width)visit(point+width);
  }
}
