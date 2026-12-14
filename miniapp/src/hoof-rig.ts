import {isCat} from "./catalog";

export type Point=readonly [number,number];
type Bounds={left:number;top:number;right:number;bottom:number};
export type LegPose={hip:Point;knee:Point;ankle:Point;pastern:Point;hoof:Point};
export type Leg=LegPose & {upper:number;lower:number;bend:number;offset:number;front:boolean};
type Gait="walk"|"trot"|"gallop"|"prance"|"sidestep";
const beats:Record<Gait,{steps:readonly number[];support:number;lift:number}> = {
  walk:{steps:[0,.5,.25,.75],support:.67,lift:.37},
  trot:{steps:[0,.5,.5,0],support:.53,lift:.49},
  gallop:{steps:[0,.86,.63,.49],support:.25,lift:.82},
  prance:{steps:[0,.5,.19,.69],support:.57,lift:.72},
  sidestep:{steps:[0,.42,.15,.57],support:.72,lift:.32},
};
export const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
export const mix=(start:number,end:number,t:number)=>start+(end-start)*t;
export const ease=(start:number,end:number,value:number)=>{
  const t=clamp((value-start)/(end-start),0,1);
  return t*t*(3-2*t);
};
const length=(from:Point,to:Point)=>Math.hypot(to[0]-from[0],to[1]-from[1]);
const bendSide=(hip:Point,knee:Point,foot:Point)=>(foot[0]-hip[0])*(knee[1]-hip[1])-(foot[1]-hip[1])*(knee[0]-hip[0]);

export function hoofRig(source:ImageData,bounds:Bounds,special?:string,hoofCenters:readonly number[]=[]) {
  const {left,top,right}=bounds,w=right-left+1;
  let bottom=bounds.bottom;
  const solid=(x:number,y:number)=>{
    if(special==="elephant"&&x>=left+w*.76&&y<top+(bounds.bottom-top)*.88)return false;
    const i=(y*source.width+x)*4;
    const pixels=source.data;
    return special==="ghost"
      ? pixels[i+3]>=145&&pixels[i+2]-pixels[i]>=45&&pixels[i+1]-pixels[i]>=23
      : pixels[i+3]>=100;
  };
  if(special==="ghost"){
    while(bottom>top&&!Array.from({length:w},(_,i)=>left+i).some(x=>solid(x,bottom)))bottom--;
    if(bottom<top+(bounds.bottom-top)*.7)return hoofRig(source,bounds);
  }
  const h=bottom-top+1;
  const toes=Array.from({length:w},(_,i)=>{
    for(let y=bottom;y>=top+h*.68;y--)if(solid(left+i,y))return y;
    return -1;
  });
  const feet:{point:Point;score:number}[]=[];
  const relief=Math.max(2,Math.round(h*.055));
  for(let i=0;i<w;){
    const start=i,y=toes[i++];
    while(i<w&&toes[i]===y)i++;
    if(y<top+h*.73)continue;
    if((toes[start-1]??-1)>y||(toes[i]??-1)>y)continue;
    const radius=Math.max(3,Math.round(w*.09));
    const valley=(from:number,to:number)=>Math.min(...toes.slice(Math.max(0,from),Math.min(w,to)),y);
    const prominence=y-Math.max(valley(start-radius,start),valley(i,i+radius));
    const span=i-start;
    if(prominence<relief&&span<3)continue;
    const center=Math.round((start+i-1)/2);
    feet.push({point:[left+center,y],score:(y-top)/h+Math.min(h*.17,prominence)/h+Math.min(span,7)*.013});
  }
  // Wide, overlapping feet can share a single contour. Use the measured centers
  // when the artwork provides them, and find their sole height in the sprite.
  const found=hoofCenters.flatMap((position):Point[]=>{
    const column=Math.round((w-1)*position);
    return toes[column]>=top+h*.73?[[left+column,toes[column]]]:[];
  });
  for(const {point} of feet.sort((a,b)=>b.score-a.score)){
    if(found.length===4)break;
    if(found.every(other=>Math.abs(other[0]-point[0])>=Math.max(3,w*.072)))found.push(point);
  }
  if(found.length===0){
    const x=toes.lastIndexOf(bottom);
    if(x>=0)found.push([left+x,bottom]);
  }
  if(!found.length)return {legs:[],joint:bottom+1};
  found.sort((a,b)=>a[0]-b[0]);
  const joint=top+h*.638;
  const center=(found[0][0]+found[found.length-1][0])/2;
  const legs=found.map((hoof,i):Leg=>{
    const front=found.length===1?hoof[0]>left+w*.5:i>=Math.ceil(found.length/2);
    const hip:Point=[mix(hoof[0],center,.11),Math.min(joint,hoof[1]-5)];
    const centerAt=(y:number)=>mix(hip[0],hoof[0],clamp((y-hip[1])/(hoof[1]-hip[1]),0,1));
    const rowCenter=(y:number)=>{
      const expected=centerAt(y);
      const radius=Math.max(2,Math.round(w*.053));
      let sum=0,n=0;
      for(let x=Math.max(left,Math.round(expected)-radius);x<=Math.min(right,Math.round(expected)+radius);x++){
        if(solid(x,y)&&found.every(other=>Math.abs(other[0]-x)+1>=Math.abs(hoof[0]-x))){
          const weight=1/(1+Math.abs(expected-x)*.25);
          n+=weight;sum+=x*weight;
        }
      }
      return n?sum/n:expected;
    };
    const ankleY=Math.round(hoof[1]-clamp((hoof[1]-hip[1])*.18,2,h*.045));
    const ankle:Point=[rowCenter(ankleY),ankleY];
    const pasternY=mix(ankleY,hoof[1],.57);
    const pastern:Point=[mix(rowCenter(Math.round(pasternY)),mix(ankle[0],hoof[0],.57),.35),pasternY];
    const kneeY=Math.round(mix(hip[1],ankle[1],front?.49:.47));
    const knee:Point=[rowCenter(kneeY),kneeY];
    const naturalBend=bendSide(hip,knee,ankle);
    const bend=Math.abs(naturalBend)>2?Math.sign(naturalBend):front?-1:1;
    const offset=front?2+i-Math.ceil(found.length/2):i;
    return {hip,knee,ankle,pastern,hoof,offset,front,bend,upper:Math.max(1,length(hip,knee)),lower:Math.max(1,length(knee,ankle))};
  });
  return {legs,joint};
}

export function solveLeg(leg:Leg,hip:Point,action:string,phase:number,stride:number,height:number,sleep:number,growth:number,elapsed:number,rootY:number,special?:string):LegPose {
  const {upper,lower,knee:neutralKnee,ankle,pastern,hoof,bend,offset,front}=leg;
  if(stride<.12&&sleep<.01&&Math.abs(rootY)<.15&&length(hip,leg.hip)<.15)return leg;
  const gait:Gait=action==="call"?"walk":action==="play"?"gallop":action in beats?action as Gait:"walk";
  const {steps,support,lift}=beats[gait];
  const step=phase/(Math.PI*2)+(steps[offset]??0);
  const cycle=step-Math.floor(step);
  const planted=cycle<support;
  const swing=clamp((cycle-support)/(1-support),0,1);
  const stepX=planted?1-2*cycle/support:-Math.cos(swing*Math.PI);
  const liftY=Math.pow(Math.sin(swing*Math.PI),1.3)*stride*lift;
  const reachByAge=[.59,.65,.76,.86,.93,.98,1] as const;
  const stepReach=gait==="walk"?.52:gait==="trot"?.46:.41;
  const reach=(reachByAge[growth]??1)*stride*stepReach*(special==="mule"?1.14:special==="falabella"||isCat(special)?.8:1);
  const impatient=action==="impatient";
  const paw=action==="paw"||impatient,scratch=action==="scratch";
  const groundedGesture=paw||scratch||action==="roll";
  const pawTime=impatient?elapsed%850:elapsed;
  const pawPhase=Math.sin(Math.PI*clamp(pawTime/460,0,1));
  const pawing=paw&&front&&offset===2;
  const scratching=scratch&&front&&offset===2
    ? ease(140,420,elapsed)*(1-ease(1080,1480,elapsed))*(.78+.22*Math.sin(elapsed*.026))
    : 0;
  const dX=groundedGesture?(pawing?stride*.74*pawPhase:0)-height*.045*scratching:reach*stepX;
  const dY=groundedGesture?(pawing?stride*.74*pawPhase:0)+height*.112*scratching:liftY;
  const sleepingX=(front?-1:1)*height*.09*sleep;
  const desiredX=hoof[0]+dX*(1-sleep)+sleepingX;
  const desiredY=hoof[1]-dY-height*.021*sleep-rootY;
  const tilt=(groundedGesture?pawPhase*.35*Number(pawing)-scratching*.35:Math.sin(swing*2*Math.PI)*.32)*(1-sleep);
  const rotate=(x:number,y:number,angle:number):Point=>[x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)];
  const flex=groundedGesture?tilt*.27:(planted?-.12*Math.sin(cycle/support*Math.PI):.24*Math.sin(swing*Math.PI))*(1-sleep);
  const [pasternX,pasternY]=rotate(pastern[0]-ankle[0],pastern[1]-ankle[1],tilt*.75+flex);
  const [toeX,toeY]=rotate(hoof[0]-pastern[0],hoof[1]-pastern[1],tilt-flex*.35);
  const dx=pasternX+toeX,dy=pasternY+toeY;
  const maxLength=upper+lower;
  const minLength=Math.abs(upper-lower)+.01;
  const footDY=clamp(desiredY-dy-hip[1],-maxLength,maxLength);
  const horizontalLimit=Math.sqrt(Math.max(0,maxLength*maxLength-footDY*footDY));
  const footDX=clamp(desiredX-dx-hip[0],-horizontalLimit,horizontalLimit);
  const distance=clamp(Math.hypot(footDX,footDY),minLength,maxLength);
  const direction=Math.atan2(footDY,footDX);
  const ux=Math.cos(direction),uy=Math.sin(direction);
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const side=Math.sqrt(Math.max(0,upper*upper-along*along))*bend;
  const targetAnkle:Point=[hip[0]+ux*distance,hip[1]+uy*distance];
  const knee:Point=[hip[0]+ux*along-uy*side,hip[1]+uy*along+ux*side];
  const neutral=mix(1,0,ease(.1,.7,stride+sleep*4+Math.abs(rootY)));
  return {hip,knee:[mix(knee[0],neutralKnee[0],neutral),mix(knee[1],neutralKnee[1],neutral)],ankle:targetAnkle,
    pastern:[targetAnkle[0]+pasternX,targetAnkle[1]+pasternY],hoof:[targetAnkle[0]+dx,targetAnkle[1]+dy]};
}
