type Point=readonly [number,number];
type Bounds={left:number;top:number;right:number;bottom:number};
type Bone={image:HTMLCanvasElement;from:Point;to:Point;length:number};
export type Leg={upper:Bone;lower:Bone;hoof:Point;bend:number;offset:number};
type Gait="walk"|"trot"|"gallop"|"prance"|"sidestep";
const beats:Record<Gait,{steps:readonly number[];support:number;lift:number}> = {
  walk:{steps:[0,.5,.25,.75],support:.68,lift:.35},
  trot:{steps:[0,.5,.5,0],support:.54,lift:.46},
  gallop:{steps:[0,.14,.47,.63],support:.43,lift:.63},
  prance:{steps:[0,.5,.19,.69],support:.56,lift:.69},
  sidestep:{steps:[0,.42,.15,.57],support:.72,lift:.28},
};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const length=(from:Point,to:Point)=>Math.hypot(to[0]-from[0],to[1]-from[1]);
const bendSide=(hip:Point,knee:Point,foot:Point)=>(foot[0]-hip[0])*(knee[1]-hip[1])-(foot[1]-hip[1])*(knee[0]-hip[0]);

export function hoofRig(source:ImageData,bounds:Bounds,paint:(select:(x:number,y:number)=>boolean)=>HTMLCanvasElement) {
  const {left,top,right,bottom}=bounds;
  const w=right-left+1,h=bottom-top+1;
  const alpha=(x:number,y:number)=>source.data[(y*source.width+x)*4+3]>=100;
  const feet:Point[]=[];
  const toes=Array.from({length:w},(_,index)=>{
    const x=left+index;
    for(let y=bottom;y>=top+h*.69;y--)if(alpha(x,y))return y;
    return -1;
  });
  const gap=Math.max(4,Math.round(w*.13));
  const scores=toes.map((y,i)=>y<top+h*.73?-1:y+((toes[i-1]??0)+(toes[i+1]??0))*.17);
  for(let i=0;i<4;i++){
    let best=-1;
    for(let x=0;x<w;x++)if(scores[x]>=0&&(best<0||scores[x]>scores[best]))best=x;
    if(best<0)break;
    feet.push([left+best,toes[best]]);
    scores.fill(-1,Math.max(0,best-gap),Math.min(w,best+gap+1));
  }
  if(!feet.length)return {legs:[],joint:bottom+1};
  feet.sort((a,b)=>a[0]-b[0]);
  const joint=top+h*.646;
  const centroid=(feet[0][0]+feet[feet.length-1][0])/2;
  const pivots=feet.map(([x])=>x+(centroid-x)*.17);
  function owner(x:number,y:number){
    const jointMix=clamp((y-joint)/Math.max(1,bottom-joint),0,1);
    let nearest=0,least=Infinity;
    feet.forEach(([foot],i)=>{
      const d=Math.abs(x-(pivots[i]*(1-jointMix)+foot*jointMix));
      if(d<least){nearest=i;least=d;}
    });
    return nearest;
  }
  const legs=feet.map((hoof,i):Leg=>{
    const hip:Point=[pivots[i],joint+1];
    const kneeY=Math.round(joint+(hoof[1]-joint)*.48);
    const row=Array.from({length:w},(_,index)=>left+index).filter(x=>alpha(x,kneeY)&&owner(x,kneeY)===i);
    const kneeX=row.length?row.reduce((sum,x)=>sum+x,0)/row.length:(hip[0]+hoof[0])/2;
    const knee:Point=[kneeX,kneeY];
    const piece=(from:Point,to:Point,select:(y:number)=>boolean):Bone=>({
      from,to,length:Math.max(1,length(from,to)),image:paint((x,y)=>y>=joint-2&&select(y)&&owner(x,y)===i),
    });
    return {
      hoof,offset:i,bend:Math.sign(bendSide(hip,knee,hoof))||(i<2?1:-1),
      upper:piece(hip,knee,y=>y<=kneeY+1.75),
      lower:piece(knee,hoof,y=>y>kneeY-1),
    };
  });
  return {legs,joint};
}

function drawBone(ctx:CanvasRenderingContext2D,bone:Bone,from:Point,to:Point) {
  const original=Math.atan2(bone.to[1]-bone.from[1],bone.to[0]-bone.from[0]);
  const next=Math.atan2(to[1]-from[1],to[0]-from[0]);
  ctx.save();
  ctx.translate(from[0],from[1]);ctx.rotate(next-original);ctx.drawImage(bone.image,-bone.from[0],-bone.from[1]);ctx.restore();
}

export function paintLeg(ctx:CanvasRenderingContext2D,leg:Leg,action:string,phase:number,stride:number,height:number,sleep:number,growth:number,bodyBob:number) {
  const {upper,lower,hoof,bend,offset}=leg;
  if(stride<.19&&sleep<.015&&Math.abs(bodyBob)<.25){
    ctx.drawImage(upper.image,0,0);ctx.drawImage(lower.image,0,0);return;
  }
  const gait:Gait=action==="call"?"walk":action==="play"?"gallop":action==="paw"?"prance":action in beats?action as Gait:"walk";
  const {steps,support,lift}=beats[gait];
  const step=phase/(Math.PI*2)+(steps[offset]??0);
  const cycle=step-Math.floor(step);
  const planted=cycle<support;
  const swing=(cycle-support)/(1-support);
  const stepX=planted?1-2*cycle/support:-Math.cos(swing*Math.PI);
  const liftY=planted?0:Math.pow(Math.sin(swing*Math.PI),1.25)*stride*lift;
  const reachByAge=[.48,.55,.68,.79,.88,.94,1] as const;
  const reach=(reachByAge[growth]??1)*stride*.41;
  const sleepingX=(offset<2?1:-1)*height*.075*sleep;
  const [hipX,hipY]=upper.from;
  const desiredX=hoof[0]+reach*stepX*(1-sleep)+sleepingX;
  const desiredY=hoof[1]-liftY-height*.14*sleep-bodyBob;
  const maxLength=upper.length+lower.length-.045;
  const minLength=Math.abs(upper.length-lower.length)+.045;
  const footDY=clamp(desiredY-hipY,-maxLength,maxLength);
  const horizontalLimit=Math.sqrt(Math.max(.001,maxLength*maxLength-footDY*footDY));
  const footDX=clamp(desiredX-hipX,-horizontalLimit,horizontalLimit);
  const distance=clamp(Math.hypot(footDX,footDY),minLength,maxLength);
  const direction=Math.atan2(footDY,footDX);
  const ux=Math.cos(direction),uy=Math.sin(direction);
  const along=(upper.length*upper.length-lower.length*lower.length+distance*distance)/(2*distance);
  const side=Math.sqrt(Math.max(0,upper.length*upper.length-along*along))*bend;
  const knee:Point=[hipX+ux*along-uy*side,hipY+uy*along+ux*side];
  const foot:Point=[hipX+ux*distance,hipY+uy*distance];
  drawBone(ctx,upper,upper.from,knee);
  drawBone(ctx,lower,knee,foot);
}
