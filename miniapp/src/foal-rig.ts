import {petTake} from "./pet-choreography";
import {hoofRig,solveLeg,type Leg,type Point} from "./hoof-rig";
import {locateFace,paintFace,type PetFace} from "./pet-face";
import {drawMesh,rotateAround,segmentPoint,spriteMesh} from "./sprite-mesh";

type Bounds={left:number;top:number;right:number;bottom:number};
type Motion=readonly [number,number,number,number,number,number];
type JointWeight={index:number;amount:number};
type Skin={head:number;ears:number;tail:number;wing:number;legs:number;influences:JointWeight[]};
export type Rig={
  height:number;texture:ImageData;face:PetFace;legs:Leg[];mesh:ReturnType<typeof spriteMesh>;
  skin:Skin[];head:Point;ears:Point;tail:Point;wing:Point;blanket:readonly [number,number,number,number];
  overlay:CanvasRenderingContext2D;frame:ImageData;
};

const channels: Record<string,Motion> = {
  look:[-5,2,3,2,0,.7],walk:[-3,3,7,2,9,1.55],trot:[-5,4,9,4,12,2.1],
  gallop:[-7,6,13,5,16,2.7],call:[-8,4,6,1,7,1.6],play:[-9,5,12,4,14,2.1],
  prance:[-11,5,9,4,10,1.6],tail:[1,2,16,3,0,1.3],ears:[-4,4,3,3,0,2.4],
  perk:[-9,4,5,4,0,1.25],shake:[2,9,10,7,0,3.4],stretch:[11,3,6,2,3,.6],
  scratch:[10,5,5,4,0,1.75],sniff:[7,3,4,4,0,1.3],nod:[10,4,4,2,0,1.3],
  nuzzle:[7,4,6,3,0,1.1],pet:[-5,4,8,3,0,.9],groom:[-8,4,6,5,0,1.25],
  graze:[15,3,5,3,0,.65],drink:[15,4,5,2,0,1],eat:[12,4,5,4,0,1.85],
  rest:[3,1,3,1,0,.34],nap:[6,.7,1,1,0,.25],roll:[5,4,9,4,5,.9],
  poop:[-3,2,13,2,0,.7],clean:[-3,3,5,2,0,.7],blink:[1,2,2,1,0,1.1],
  sidestep:[-4,3,7,3,6,1.4], curious:[-7,6,4,4,0,1.1], yawn:[-10,4,4,3,0,.64],
  happy:[-9,6,11,4,0,1.45], giggle:[-8,7,12,4,1,2.15], sad:[13,.5,2,1,0,.56],
  worry:[7,2,3,5,0,.86], talk:[-2,4,8,5,0,1.8], lick:[9,4,5,2,0,1.35],
  victory:[-12,5,13,4,3,1.6], startle:[-14,9,14,7,4,2.2], paw:[-2,2,8,4,8,1.5],
};
const snacks:Record<string,Motion> = {
  hay:[15,2,4,3,0,1.6],carrot:[10,5,7,4,0,2.5],apple:[7,4,6,3,0,1.5],
  oats:[15,3,4,3,0,2.1],brezel:[7,5,7,4,0,1.2],
};
const radians = (degrees:number) => degrees*Math.PI/180;
const blend = (from:number,to:number,step:number) => from+(to-from)*step;

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const smooth=(start:number,end:number,value:number)=>{
  const t=clamp((value-start)/(end-start),0,1);
  return t*t*(3-2*t);
};

export function buildRig(source:ImageData,bounds:Bounds,special?:string):Rig {
  const {left,top,right,bottom}=bounds;
  const width=right-left+1,height=bottom-top+1;
  const at=(x:number,y:number):Point=>[left+x*width,top+y*height];
  const face=locateFace(source,bounds,special);
  const {legs,joint}=hoofRig(source,bounds);
  const mesh=spriteMesh(source.width,source.height);
  const jawBottom=clamp(((face.mouth?.y??top+height*.44)-top)/height+.11,.39,.57);
  const faceStart=clamp(((face.eye?.x??left+width*.77)-left)/width-.17,.51,.65);
  const hasWings=special==="pegasus";
  const skin=mesh.points.map(({x,y}):Skin=>{
    const u=(x-left)/width,v=(y-top)/height;
    // One continuous neck envelope covers the eye, muzzle and lower jaw.
    const chin=jawBottom+.06*smooth(.69,.91,u);
    const head=smooth(faceStart-.13,faceStart+.04,u)*(1-smooth(chin,chin+.16,v));
    const ears=head*(1-smooth(.12,special==="donkey"?.34:.25,v));
    const tail=(1-smooth(.15,.31,u))*smooth(.29,.44,v)*(1-smooth(.61,.75,v));
    const wing=hasWings?smooth(.09,.26,u)*(1-smooth(.45,.65,u))*(1-smooth(.32,.57,v)):0;
    const distances=legs.map(leg=>{
      const fraction=clamp((y-leg.hip[1])/Math.max(1,leg.hoof[1]-leg.hip[1]),0,1);
      const center=fraction<.5?blend(leg.hip[0],leg.knee[0],fraction*2):blend(leg.knee[0],leg.hoof[0],fraction*2-1);
      return Math.pow((x-center)/Math.max(2,width*.075),2)*2.4;
    });
    const nearest=Math.min(...distances);
    const weights=distances.map(distance=>Math.exp(nearest-distance));
    const total=weights.reduce((sum,value)=>sum+value,0);
    const influences=weights.map((weight,index)=>({index,amount:weight/total})).filter(item=>item.amount>.002);
    return {head,ears,tail,wing,legs:smooth(joint-height*.07,joint+height*.105,y),influences};
  });
  const canvas=document.createElement("canvas");
  canvas.width=source.width;canvas.height=source.height;
  const overlay=canvas.getContext("2d",{willReadFrequently:true});
  if(!overlay)throw new Error("Canvas unavailable");
  const [x,y]=at(.35,.445);
  return {
    height,texture:source,face,legs,mesh,skin,head:at(hasWings?.755:.64,.505),
    ears:at(.76,special==="donkey"?.25:.17),tail:at(.216,.465),wing:at(.49,.37),
    blanket:[x,y,width*.27,height*.19],overlay,frame:new ImageData(144,144),
  };
}

export function channelValues(action:string,snack:string|undefined,millis:number,previousPhase:number,previous:Motion,progress:number) {
  const target=snack?snacks[snack]??channels.eat:channels[action]??channels.look;
  const [pitch,headMovement,tail,mane,stride,tempo]=target.map((n,i)=>blend(previous[i],n,progress)) as unknown as Motion;
  const phase=(previousPhase+millis/1000*Math.PI*2*tempo)%(Math.PI*2000);
  return {phase,pitch,headMovement,tail,mane,stride,tempo,settings:[pitch,headMovement,tail,mane,stride,tempo] as Motion};
}
export const idleMotion=channels.look;

export function paintRig(ctx:CanvasRenderingContext2D,rig:Rig,action:string,motion:ReturnType<typeof channelValues>,dx:number,dy:number,skin="classic",growth=0,sleepPose=0,sleepingTouch=false,elapsed=0) {
  const {phase,pitch,headMovement,tail,mane,stride}=motion;
  const take=petTake(action,growth,elapsed,phase,stride);
  const bob=take.body*(1-sleepPose);
  const head=clamp((pitch+Math.sin(phase)*headMovement+take.head)*(growth<2?.58:growth===6?.81:1)+sleepPose*6,-18,21);
  const ear=Math.sin(phase*(sleepingTouch?9:1.71)-1.26)*(sleepingTouch||action==="ears"||action==="perk"?6:2.5);
  const tailAngle=Math.sin(phase*.82-1.1)*tail+take.tail;
  const wingAngle=Math.sin(phase*.72)*(action==="gallop"||action==="play"?9:3);
  const legs=rig.legs.map(leg=>solveLeg(leg,action,phase,stride,rig.height,sleepPose,growth,bob));
  const decoration=rig.overlay;
  decoration.clearRect(0,0,rig.texture.width,rig.texture.height);
  if(skin!=="classic"){
    const [x,y,w,h]=rig.blanket;
    decoration.fillStyle=skin==="festival"?"#684f85":"#40796e";
    decoration.beginPath();decoration.moveTo(x,y);
    decoration.quadraticCurveTo(x+w*.45,y-h*.19,x+w,y);
    decoration.lineTo(x+w*.93,y+h*.91);decoration.quadraticCurveTo(x+w*.43,y+h*1.1,x+w*.09,y+h);
    decoration.closePath();decoration.fill();
    decoration.strokeStyle=skin==="festival"?"#efd28b":"#cce2b1";decoration.lineWidth=1;decoration.stroke();
  }
  paintFace(decoration,rig.face,action,phase,elapsed);
  const overlay=decoration.getImageData(0,0,rig.texture.width,rig.texture.height);
  const points=rig.mesh.points.map(({x,y},i)=>{
    const weights=rig.skin[i];
    const [earX,earY]=weights.ears?rotateAround(x,y,rig.ears,radians(ear*weights.ears)):[x,y];
    const [headX,headY]=rotateAround(earX,earY,rig.head,radians(head*weights.head));
    let X=headX,Y=headY;
    if(weights.tail){
      const [tX,tY]=rotateAround(x,y,rig.tail,radians(tailAngle*weights.tail));
      X+=tX-x;Y+=tY-y;
    }
    if(weights.wing){
      const [wX,wY]=rotateAround(x,y,rig.wing,radians(wingAngle*weights.wing));
      X+=wX-x;Y+=wY-y;
    }
    Y+=Math.sin(phase*.76)*mane*.115*weights.head*(1-weights.ears);
    for(const {index,amount} of weights.influences){
      if(weights.legs===0)break;
      const old=rig.legs[index],next=legs[index];
      const [aX,aY]=segmentPoint(x,y,old.hip,old.knee,next.hip,next.knee);
      const [bX,bY]=segmentPoint(x,y,old.knee,old.hoof,next.knee,next.hoof);
      const bend=smooth(old.knee[1]-3,old.knee[1]+3,y);
      const weight=weights.legs*amount;
      X+=(blend(aX,bX,bend)-x)*weight;
      Y+=(blend(aY,bY,bend)-y)*weight;
    }
    return {x:X+dx,y:Y+dy+bob+sleepPose*rig.height*.063};
  });
  drawMesh(ctx,rig.mesh,points,rig.texture,overlay,rig.frame);
  return head;
}
