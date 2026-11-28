import {petTake} from "./pet-choreography";
import {clamp,ease,hoofRig,mix,solveLeg,type Leg,type LegPose,type Point} from "./hoof-rig";
import {locateFace,measureHead,paintFace,type PetFace} from "./pet-face";
import {drawMesh,rotateAround,rotator,segmentTransform,spriteMesh} from "./sprite-mesh";

type Bounds={left:number;top:number;right:number;bottom:number};
type Motion=readonly [number,number,number,number,number,number];
type JointWeight={index:number;amount:number};
type Skin={neck:number;head:number;ears:number;mane:number;tail:number;wing:number;legs:number;influences:JointWeight[]};
type Articulation={rootY:number;flight:number;body:number;neck:number;head:number;ear:number;tail:number;wing:number;mane:number;legs:LegPose[]};
export type MotionState={pose?:Articulation};
export type Rig={
  height:number;bottom:number;neckRange:number;strideScale:number;settleScale:number;texture:ImageData;face:PetFace;legs:Leg[];mesh:ReturnType<typeof spriteMesh>;
  skin:Skin[];pelvis:Point;chest:Point;poll:Point;ears:Point;tail:Point;wing:Point;special?:string;blanket:readonly [number,number,number,number];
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
const blendPoint=(start:Point,end:Point,weight:number):Point=>[mix(start[0],end[0],weight),mix(start[1],end[1],weight)];
function distanceToBone(x:number,y:number,a:Point,b:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/Math.max(1,dx*dx+dy*dy),0,1);
  return (x-a[0]-dx*t)**2+(y-a[1]-dy*t)**2;
}

export function buildRig(source:ImageData,bounds:Bounds,special?:string,stage=0):Rig {
  const {left,top,right,bottom}=bounds;
  const width=right-left+1,height=bottom-top+1;
  const at=(x:number,y:number):Point=>[left+x*width,top+y*height];
  const outline=measureHead(source,bounds,stage,special);
  const face=locateFace(source,bounds,outline,special);
  const {legs,joint}=hoofRig(source,bounds,special);
  const mesh=spriteMesh(source.width,source.height);
  const young=clamp(1-stage/4,0,1);
  const headX=clamp(((face.eye?.x??outline.front-width*.18)-left)/width,.62,.9);
  const eyeY=clamp(((face.eye?.y??outline.top)-top)/height,.13,.55);
  const jawY=(outline.jaw-top)/height;
  const longNeck=special==="camel"||special==="secret";
  const jawPadding=Math.min(4/height,.06);
  const chestY=Math.min(.65,Math.max(jawY+.075,longNeck?.55:.49));
  const chest=at(longNeck?.62:.61+young*.035,chestY);
  const poll=at(headX-.107-young*.028,eyeY+.025);
  const ears=at(headX-.075,eyeY-(special==="donkey"||special==="mule"?.12:.11));
  const neckLength=Math.hypot(chest[0]-poll[0],chest[1]-poll[1]);
  const faceDepth=Math.max(5,outline.jaw-outline.top);
  const neckRange=clamp(.56+neckLength/height*1.35-faceDepth/height*.58,.49,1.03);
  const legLength=legs.length?legs.reduce((sum,leg)=>sum+leg.upper+leg.lower,0)/legs.length:height*.3;
  const strideScale=clamp(.52+legLength/68,.60,1.13);
  const hasWings=special==="pegasus";
  const skin=mesh.points.map(({x,y}):Skin=>{
    const u=(x-left)/width,v=(y-top)/height;
    // The eye, cheek, muzzle and lower lip share a rigid skull transform.
    // Blend below the measured jaw and behind the cheek, where the throat meets the neck.
    const cheek=ease(headX-.30-young*.035,headX-.12-young*.046,u);
    const jawLine=jawY+jawPadding-.095*(1-ease(headX-.16,headX+.07,u));
    const muzzleBand=ease((outline.front-left)/width-.26,(outline.front-left)/width-.145,u)
      *(1-ease(jawY+jawPadding,jawY+jawPadding+.08,v))
      *ease(eyeY-.16,eyeY-.05,v);
    const lip=face.mouth;
    const lipGuard=lip
      ?(1-ease(4+lip.width*.65,8+lip.width,Math.abs(x-lip.x)))*(1-ease(4,8,Math.abs(y-lip.y)))
      :0;
    const head=Math.max(lipGuard,muzzleBand,cheek*(1-ease(jawLine,jawLine+.12,v)));
    const neck=ease(.40,.72,u)*(1-ease(chestY-.045,chestY+.15,v));
    const earMask=head*(1-ease(eyeY-.14,eyeY-.085,v))*(1-ease(headX+.06,headX+.145,u));
    const mane=neck*(1-head)*(1-ease(headX-.15,headX-.015,u))*ease(.10,.24,v);
    const tail=(1-head)*(1-ease(.15,.31,u))*ease(.25,.43,v)*(1-ease(.66,.82,v));
    const wing=hasWings?ease(.09,.25,u)*(1-ease(.40,.62,u))*(1-ease(.36,.57,v))*(1-head):0;
    const legStretch=ease(joint-height*.06,joint+height*.12,y)*(1-head);
    if(!legStretch||!legs.length)return {head,neck,ears:earMask,mane,tail,wing,legs:0,influences:[]};
    const distances=legs.map(leg=>Math.min(distanceToBone(x,y,leg.hip,leg.knee),distanceToBone(x,y,leg.knee,leg.ankle),distanceToBone(x,y,leg.ankle,leg.hoof)));
    const best=Math.min(...distances);
    const softness=mix(2.6,1.5,ease(joint,joint+height*.22,y));
    const weights=distances.map(distance=>Math.exp((best-distance)/(softness*softness)));
    const total=weights.reduce((sum,value)=>sum+value,0);
    const influences=weights.map((weight,index)=>({index,amount:weight/total})).filter(item=>item.amount>.002);
    return {head,neck,ears:earMask,mane,tail,wing,legs:legStretch,influences};
  });
  const canvas=document.createElement("canvas");
  canvas.width=source.width;canvas.height=source.height;
  const overlay=canvas.getContext("2d",{willReadFrequently:true});
  if(!overlay)throw new Error("Canvas unavailable");
  const [x,y]=at(.35,.445);
  return {
    height,bottom,neckRange,strideScale,settleScale:clamp(height/102,.64,1.12),texture:source,face,legs,mesh,skin,pelvis:at(.39,.53),chest,poll,ears,special,tail:at(.216,.465),wing:at(.49,.37),
    blanket:[x,y,width*.27,height*.19],overlay,frame:new ImageData(144,144),
  };
}

export function channelValues(action:string,snack:string|undefined,millis:number,previousPhase:number,previous:Motion,progress:number) {
  const target=snack?snacks[snack]??channels.eat:channels[action]??channels.look;
  const [pitch,headMovement,tail,mane,stride,tempo]=target.map((n,i)=>mix(previous[i],n,progress)) as unknown as Motion;
  const phase=(previousPhase+millis/1000*Math.PI*2*tempo)%(Math.PI*2000);
  return {phase,pitch,headMovement,tail,mane,stride,tempo,settings:[pitch,headMovement,tail,mane,stride,tempo] as Motion};
}
export const idleMotion=channels.look;

function articulation(rig:Rig,state:MotionState,action:string,motion:ReturnType<typeof channelValues>,growth:number,sleep:number,sleepingTouch:boolean,elapsed:number,dt:number) {
  const {phase,pitch,headMovement,tail,mane,stride}=motion;
  const measuredStride=stride*rig.strideScale;
  const take=petTake(action,growth,elapsed,phase,measuredStride);
  const young=growth<2;
  const longNeck=rig.special==="camel";
  const body=take.lean*(1-sleep)+sleep*2.6;
  const fold=Math.max(sleep,take.crouch);
  const rootY=((take.body+take.drop)*rig.settleScale+take.crouch*rig.height*.085)*(1-sleep)+sleep*rig.height*.057;
  const neck=clamp(pitch*.49+take.head*.61+take.reach,-15,21)*rig.neckRange*(longNeck?1.09:1)+sleep*5*rig.neckRange;
  const head=clamp(pitch*.51+Math.sin(phase-.48)*headMovement+take.head*.61,-17,22)*(young?.84:1)*(.81+rig.neckRange*.19);
  const earGain=rig.special==="donkey"?1.65:rig.special==="mule"?1.23:1;
  const ear=earGain*(take.ear+Math.sin(phase*(sleepingTouch?6:1.71)-1.26)*(sleepingTouch||action==="ears"||action==="perk"?6:2.5));
  const fiery=rig.special==="fire-steed",symbiont=rig.special==="symbiont";
  const ripples=fiery||symbiont?Math.sin(phase*1.58-.68)*(fiery?3.6:2.8):0;
  const tailAngle=Math.sin(phase*.82-1.1)*tail+take.tail+ripples;
  const wing=Math.sin(phase*.72-.45)*(action==="gallop"||action==="play"?12:4)+take.wing;
  const pose={rootY,flight:take.flight*(1-sleep),body,neck,head,ear,tail:tailAngle,wing,mane:Math.sin(phase*.76-1.44)*mane+ripples,legs:[] as LegPose[]};
  const previous=state.pose;
  if(previous){
    const mixAngles=1-Math.exp(-dt/46);
    for(const part of ["rootY","body","neck","head","ear","tail","wing","mane"] as const){
      pose[part]=mix(previous[part],pose[part],mixAngles);
    }
    pose.flight=mix(previous.flight,pose.flight,1-Math.exp(-dt/22));
  }
  pose.legs=rig.legs.map((leg,i)=>{
    const hip=rotateAround(...leg.hip,rig.pelvis,radians(pose.body));
    const next=solveLeg(leg,hip,action,phase,measuredStride,rig.height,fold,growth,elapsed,pose.rootY,rig.special);
    const old=previous?.legs[i];
    if(!old)return next;
    const weight=1-Math.exp(-dt/25);
    return {hip,knee:blendPoint(old.knee,next.knee,weight),ankle:blendPoint(old.ankle,next.ankle,weight),hoof:blendPoint(old.hoof,next.hoof,weight)};
  });
  state.pose=pose;
  return pose;
}

function drawJoints(ctx:CanvasRenderingContext2D,groups:readonly {color:string;points:readonly Point[]}[],dx:number,dy:number){
  ctx.save();
  ctx.translate(dx,dy);
  ctx.lineCap="round";ctx.lineJoin="round";
  for(const {color,points} of groups){
    ctx.beginPath();
    points.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y));
    ctx.lineWidth=2.6;ctx.strokeStyle="#241b30";
    ctx.stroke();
    ctx.lineWidth=1;ctx.strokeStyle=color;
    ctx.stroke();
    ctx.fillStyle=color;
    for(const [x,y] of points){
      ctx.beginPath();ctx.arc(x,y,1.65,0,Math.PI*2);
      ctx.strokeStyle="#241b30";ctx.stroke();ctx.fill();
    }
  }
  ctx.restore();
}

function paintSparks(ctx:CanvasRenderingContext2D,origin:Point,phase:number,charge:number,fire:boolean){
  ctx.save();
  for(let i=0;i<3;i++){
    const time=phase/(Math.PI*2)+i*.32;
    const age=time-Math.floor(time);
    const x=origin[0]-(4+i*2)*age,y=origin[1]-(4+charge*9)*age;
    ctx.globalAlpha=Math.sin(age*Math.PI)*(fire?.83:.65);
    ctx.fillStyle=i===0?"#fff0a6":fire?"#fd873d":"#efbf61";
    ctx.fillRect(Math.round(x),Math.round(y),i===0?2:1,i===0?2:1);
  }
  ctx.restore();
}

export function paintRig(ctx:CanvasRenderingContext2D,rig:Rig,state:MotionState,action:string,motion:ReturnType<typeof channelValues>,dx:number,dy:number,skin:string,growth:number,sleepPose:number,sleepingTouch:boolean,elapsed:number,dt:number,showJoints:boolean) {
  const {phase}=motion;
  const pose=articulation(rig,state,action,motion,growth,sleepPose,sleepingTouch,elapsed,dt);
  const aroundBody=rotator(rig.pelvis,radians(pose.body));
  const aroundNeck=rotator(rig.chest,radians(pose.neck));
  const aroundPoll=rotator(rig.poll,radians(pose.head));
  const aroundEar=rotator(rig.ears,radians(pose.ear));
  const aroundTail=rotator(rig.tail,radians(pose.tail));
  const aroundWing=rotator(rig.wing,radians(pose.wing));
  const legs=rig.legs.map((old,i)=>{
    const next=pose.legs[i];
    return {
      upper:segmentTransform(old.hip,old.knee,next.hip,next.knee),
      lower:segmentTransform(old.knee,old.ankle,next.knee,next.ankle),
      toe:segmentTransform(old.ankle,old.hoof,next.ankle,next.hoof),
    };
  });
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
    const original:Point=[x,y];
    const fromEar=weights.ears?blendPoint(original,aroundEar(original),weights.ears):original;
    const neckPoint=blendPoint(original,aroundNeck(original),weights.neck);
    const fromNeck=weights.head>0
      ?blendPoint(neckPoint,aroundNeck(aroundPoll(fromEar)),weights.head)
      :neckPoint;
    const [tx,ty]=weights.tail?aroundTail(original):original;
    const [wx,wy]=weights.wing?aroundWing(original):original;
    const base=aroundBody([fromNeck[0]+(tx-x)*weights.tail+(wx-x)*weights.wing-pose.mane*.18*weights.mane,
      fromNeck[1]+(ty-y)*weights.tail+(wy-y)*weights.wing+pose.mane*.24*weights.mane]);
    let X=base[0],Y=base[1];
    for(const {index,amount} of weights.influences){
      const old=rig.legs[index],leg=legs[index];
      const bend=ease(old.knee[1]-2,old.knee[1]+2,y);
      const hoof=ease(old.ankle[1]-1.6,old.ankle[1]+.65,y);
      const [aX,aY]=blendPoint(blendPoint(leg.upper(x,y),leg.lower(x,y),bend),leg.toe(x,y),hoof);
      const weight=weights.legs*amount;
      X+=(aX-base[0])*weight;
      Y+=(aY-base[1])*weight;
    }
    const worldY=Y+pose.rootY+pose.flight;
    // A deep bow or folded sleep pose can move decorative fringe past the support plane.
    const floor=rig.bottom+6;
    return {x:X+dx,y:dy+(worldY>floor-2?floor-2*Math.exp((floor-2-worldY)/2):worldY)};
  });
  drawMesh(ctx,rig.mesh,points,rig.texture,overlay,rig.frame);
  const fire=rig.special==="fire-steed";
  if(sleepPose<.2&&(fire||rig.special==="sivka"&&(action==="happy"||action==="victory"))){
    const [x,y]=fire?aroundBody(aroundTail([rig.tail[0]-rig.height*.13,rig.tail[1]])):aroundBody(aroundNeck(rig.poll));
    paintSparks(ctx,[x+dx,y+dy+pose.rootY+pose.flight],phase,fire&&motion.stride>4?1:0,fire);
  }
  if(showJoints){
    const muzzle:Point=rig.face.mouth?[rig.face.mouth.x,rig.face.mouth.y]:[rig.poll[0]+rig.height*.18,rig.poll[1]+rig.height*.09];
    const headPoint=(point:Point)=>aroundBody(aroundNeck(aroundPoll(point)));
    drawJoints(ctx,[
      {color:"#ffe097",points:[rig.pelvis,aroundBody(rig.chest),headPoint(rig.poll),headPoint(muzzle)]},
      {color:"#ffbce0",points:[headPoint(rig.poll),headPoint(rotateAround(rig.ears[0],rig.ears[1]-rig.height*.09,rig.ears,radians(pose.ear)))]},
      ...rig.legs.map((leg,i)=>{
        const {hip,knee,ankle,hoof}=pose.legs[i];
        return {color:leg.front?"#97ebff":"#aaff9c",points:[hip,knee,ankle,hoof]};
      }),
    ],dx,dy+pose.rootY+pose.flight);
  }
  return pose.head+pose.neck;
}
