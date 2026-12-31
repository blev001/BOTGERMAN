import {fitBlanket,paintFittedBlanket,type BlanketFit} from "./blanket-fit";
import {petTake} from "./pet-choreography";
import {paintSantaHat} from "./santa-art";
import {isCat} from "./catalog";
import {petMotionProfile} from "./pet-motion-profile";
import {clamp,ease,hoofRig,mix,solveLeg,type Leg,type LegPose,type Point} from "./hoof-rig";
import {locateFace,measureHead,paintFace,type PetFace} from "./pet-face";
import {drawMesh,keepSurfaceOpen,projectMeshPoint,rotateAround,rotator,segmentTransform,signedArea,spriteMesh,type MeshCheck} from "./sprite-mesh";

type Bounds={left:number;top:number;right:number;bottom:number};
type Motion=readonly [number,number,number,number,number,number];
type JointWeight={index:number;amount:number};
type Skin={neck:number;head:number;ears:number;mane:number;tail:number;wing:number;trunk:number;legs:number;influences:JointWeight[]};
type Articulation={rootY:number;flight:number;body:number;neck:number;head:number;ear:number;tail:number;wing:number;mane:number;trunk:number;legs:LegPose[]};
export type MotionState={pose?:Articulation};
export type Rig={
  height:number;bottom:number;newborn:boolean;neckRange:number;strideScale:number;settleScale:number;texture:ImageData;face:PetFace;legs:Leg[];mesh:ReturnType<typeof spriteMesh>;
  skin:Skin[];surfaceChecks:MeshCheck[];faceProtection:number[];torsoProtection?:number[];pelvis:Point;chest:Point;poll:Point;jaw:Point;ears:Point;earTip:Point;tail:Point;tailTip:Point;tailLimit:number;wing:Point;special?:string;blanket:BlanketFit;
  overlay:CanvasRenderingContext2D;frame:ImageData;
  trunk?:readonly [Point,Point,Point];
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
  content:[4,1.4,3,1,0,.52], bashful:[6,2.8,4,2.2,0,.85], impatient:[-2,5,10,4,6,1.65],
  drowsy:[7,2,2,1,0,.42], proud:[-12,2.6,6,3,0,.82], eager:[-8,6,11,5,0,1.55],
};
const snacks:Record<string,Motion> = {
  hay:[15,2,4,3,0,1.6],carrot:[10,5,7,4,0,2.5],apple:[7,4,6,3,0,1.5],
  oats:[15,3,4,3,0,2.1],brezel:[7,5,7,4,0,1.2],
};
const rhinocerosHooves=[
  [.22,.36,.50,.68],[.20,.36,.54,.72],[.15,.32,.49,.67],[.16,.31,.49,.68],
  [.17,.32,.49,.69],[.17,.33,.49,.68],[.16,.32,.49,.71],
] as const;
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
  const {legs,joint}=hoofRig(source,bounds,special,special==="rhinoceros"?rhinocerosHooves[stage]:undefined);
  const mesh=spriteMesh(source.width,source.height);
  const newborn=stage===0;
  const young=clamp(1-stage/4,0,1);
  const elephant=special==="elephant";
  const antlered=special==="deer"||special==="moose";
  const trunk:Rig["trunk"]=elephant?(stage<2?[at(.82,.43),at(.92,.44),at(.97,.27)]:
    [at(.85,.37),at(.94,.55),at(.89,.77)]):undefined;
  const headX=clamp(((face.eye?.x??outline.front-width*.18)-left)/width,.62,.9);
  const eyeY=clamp(((face.eye?.y??outline.top)-top)/height,.13,.55);
  const jawY=(outline.jaw-top)/height;
  const longNeck=special==="camel"||special==="secret";
  const jawPadding=Math.min(4/height,.06);
  const chestY=Math.min(.65,Math.max(jawY+.075,longNeck?.55:.49));
  const chest=at(longNeck?.62:.61+young*.035,chestY);
  const poll=at(headX-.107-young*.028,newborn||isCat(special)?mix(eyeY,jawY,.53):eyeY+.025);
  const ears=elephant?at(.55,.28):at(headX-.075,eyeY-(special==="donkey"||special==="mule"?.12:.11));
  const neckLength=Math.hypot(chest[0]-poll[0],chest[1]-poll[1]);
  const faceDepth=Math.max(5,outline.jaw-outline.top);
  const neckRange=clamp(.56+neckLength/height*1.35-faceDepth/height*.58,.49,1.03);
  const legLength=legs.length?legs.reduce((sum,leg)=>sum+leg.upper+leg.lower,0)/legs.length:height*.3;
  const strideScale=clamp(.52+legLength/68,.60,1.13);
  const newbornChin=Math.max(jawY+.038,((face.mouth?.y??outline.jaw)-top+5)/height);
  const muzzle=face.mouth;
  const jaw=at(clamp(((muzzle?.x??outline.front)-left)/width-.075,.56,.89),clamp(jawY,.23,.72));
  const opaque=(x:number,y:number)=>source.data[(y*source.width+x)*4+3]>=145;
  let earTip:Point=[ears[0],Math.max(top,ears[1]-height*.1)];
  for(let y=top;y<ears[1];y++){
    const near=Math.round(ears[0]);
    const reach=Math.round(width*.115);
    let first=-1,last=-1;
    for(let x=Math.max(left,near-reach);x<=Math.min(right,near+reach);x++){
      if(!opaque(x,y))continue;
      if(first<0)first=x;
      last=x;
    }
    if(last-first>=Math.max(1,width*.024)){earTip=[(first+last)/2,y];break;}
  }
  const backHoof=legs.find(leg=>!leg.front)?.hoof[0]??left+width*.34;
  let tailTip=at(.11,.52);
  for(let y=Math.min(bottom,Math.round(top+height*.90));y>=top+height*.38;y--){
    const end=Math.min(Math.round(left+width*.31),Math.floor(backHoof-width*.058));
    const row=Array.from({length:Math.max(0,end-left+1)},(_,i)=>left+i).filter(x=>opaque(x,y));
    if(row.length>=Math.max(2,width*.034)){tailTip=[(row[0]+row[row.length-1])/2,y];break;}
  }
  const tail=at(clamp((tailTip[0]-left)/width+.16,.20,.34),clamp((tailTip[1]-top)/height-.18,.36,.47));
  const free=Math.max(1,backHoof-tailTip[0]-width*.035);
  const tailLimit=clamp(Math.atan2(free*.44,Math.max(3,tailTip[1]-tail[1]))*180/Math.PI,2.5,14);
  const faceProtection=mesh.points.map(({x,y})=>ease(left+width*.28,left+width*.48,x)
    *(1-ease(top+height*.77,top+height*.91,y)));
  const surfaceChecks:MeshCheck[]=[];
  for(const triangle of mesh.triangles){
    const [a,b,c]=triangle.map(i=>mesh.points[i]);
    const x=Math.round((a.x+b.x+c.x)/3),y=Math.round((a.y+b.y+c.y)/3);
    const area=signedArea(a,b,c);
    if(special==="secret"&&area>0){
      surfaceChecks.push({triangle,minArea:area*.38});
      continue;
    }
    if(area<=0||x<left+width*.42||y<top+height*.12||y>top+height*.79||source.data[(y*source.width+x)*4+3]<=140)continue;
    surfaceChecks.push({triangle,minArea:area*.50});
    for(const index of triangle)faceProtection[index]=1;
  }
  const dragon=special==="dragon";
  const hasWings=special==="pegasus"||dragon;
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
    const faceMask=newborn
      ?ease(headX-.43,headX-.19,u)*(1-ease(newbornChin,newbornChin+.235,v+.13*Math.max(0,headX-.11-u)))
      :Math.max(lipGuard,muzzleBand,cheek*(1-ease(jawLine,jawLine+.12,v)));
    const antlers=antlered&&stage>=2?ease(.38,.52,u)*(1-ease(eyeY-.055,eyeY+.085,v)):0;
    let trunkMask=0;
    if(trunk){
      const [root,bend,tip]=trunk;
      const distance=Math.sqrt(Math.min(distanceToBone(x,y,root,bend),distanceToBone(x,y,bend,tip)));
      trunkMask=ease(root[0]-width*.05,root[0]+width*.06,x)*(1-ease(width*.066,width*.105,distance));
    }
    const elephantEar=elephant?ease(.34,.45,u)*(1-ease(.61,.70,u))*ease(.10,.21,v)*(1-ease(.39,.56,v)):0;
    const head=Math.max(faceMask,antlers,trunkMask,elephantEar*.75);
    const neck=ease(.40,.72,u)*(1-ease(chestY-.045,chestY+.15,v));
    const earMask=elephant?elephantEar:
      head*(1-antlers)*(1-ease(eyeY-.14,eyeY-.085,v))*(1-ease(headX+.06,headX+.145,u));
    const mane=neck*(1-head)*(1-ease(headX-.15,headX-.015,u))*ease(.10,.24,v);
    const tailBand=(1-head)*(1-ease(tail[0]-width*.065,tail[0]+width*.025,x))
      *ease(tail[1]-height*.17,tail[1]+height*.015,y)*(1-ease(tailTip[1]+height*.028,tailTip[1]+height*.16,y));
    const wing=hasWings?ease(.09,.25,u)*(1-ease(.40,.62,u))*
      (dragon?ease(.28,.39,v)*(1-ease(.53,.67,v)):(1-ease(.36,.57,v)))*(1-head):0;
    const legStretch=ease(joint-height*.06,joint+height*.12,y)*(1-head);
    if(!legStretch||!legs.length)return {head,neck,ears:earMask,mane,tail:tailBand,wing,trunk:trunkMask,legs:0,influences:[]};
    const distances=legs.map(leg=>Math.min(distanceToBone(x,y,leg.hip,leg.knee),distanceToBone(x,y,leg.knee,leg.ankle),distanceToBone(x,y,leg.ankle,leg.pastern),distanceToBone(x,y,leg.pastern,leg.hoof)));
    const best=Math.min(...distances);
    const softness=mix(1.7,1,ease(joint,joint+height*.22,y));
    const weights=distances.map(distance=>Math.exp((best-distance)/(softness*softness)));
    const total=weights.reduce((sum,value)=>sum+value,0);
    const influences=weights.map((weight,index)=>({index,amount:weight/total})).filter(item=>item.amount>.002);
    return {head,neck,ears:earMask,mane,tail:tailBand,wing,trunk:trunkMask,legs:legStretch,influences};
  });
  const canvas=document.createElement("canvas");
  canvas.width=source.width;canvas.height=source.height;
  const overlay=canvas.getContext("2d",{willReadFrequently:true});
  if(!overlay)throw new Error("Canvas unavailable");
  const blanket=fitBlanket(source,bounds,stage,special);
  const torsoProtection=special==="secret"?mesh.points.map(({x,y})=>{
    const {back,front,depth}=blanket;
    const margin=Math.max(4,height*.055);
    const upper=mix(back[1],front[1],clamp((x-back[0])/(front[0]-back[0]),0,1));
    return ease(back[0]-margin,back[0],x)*(1-ease(front[0],front[0]+margin,x))
      *ease(upper-margin,upper,y)*(1-ease(upper+depth,upper+depth+margin,y));
  }):undefined;
  return {
    height,bottom,newborn,neckRange,strideScale,settleScale:clamp(height/102,.64,1.12),texture:source,face,legs,mesh,skin,surfaceChecks,faceProtection,pelvis:at(.39,.53),chest,poll,jaw,ears,earTip,special,tail,tailTip,tailLimit,wing:at(.49,dragon?.50:.37),
    blanket,torsoProtection,trunk,overlay,frame:new ImageData(144,144),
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
  const profile=petMotionProfile(rig.special);
  const elephant=rig.special==="elephant";
  const stepping=elephant&&(action==="gallop"||action==="play"||action==="prance")?"trot":action;
  const measuredStride=stride*rig.strideScale*profile.stride;
  const take=petTake(stepping,growth,elapsed,phase,measuredStride);
  const young=growth<2;
  const longNeck=rig.special==="camel";
  const body=take.lean*(1-sleep)+sleep*2.6;
  const fold=Math.max(sleep,take.crouch*.18)*(rig.special==="secret"?(rig.newborn?.24:.45):1);
  const rootY=((take.body+take.drop)*rig.settleScale+take.crouch*rig.height*.05)*(1-sleep)+sleep*rig.height*.057;
  const neckTilt=clamp(pitch*.49+take.head*.61+take.reach,-15,21)*rig.neckRange*(longNeck?1.09:1)+sleep*5*rig.neckRange;
  const headTilt=clamp(pitch*.51+Math.sin(phase-.48)*headMovement+take.head*.61,-17,22)*(young?.84:1)*(.81+rig.neckRange*.19);
  const feeding=action==="graze"||action==="eat"||action==="drink";
  const neck=rig.newborn?0:neckTilt*profile.head;
  const head=(rig.newborn
    ?clamp(headTilt+neckTilt*.63+(feeding?Math.sin(phase*2.6)*1.35:0),-22,24)
    :headTilt+(feeding?Math.sin(phase*2.6)*1.15:0))*profile.head;
  const earGain=rig.special==="donkey"?1.65:rig.special==="mule"?1.23:1;
  const ear=earGain*profile.ears*(take.ear+Math.sin(phase*(sleepingTouch?6:1.71)-1.26)*(sleepingTouch||action==="ears"||action==="perk"?6:2.5));
  const fiery=rig.special==="fire-steed",symbiont=rig.special==="symbiont";
  const ripples=fiery||symbiont?Math.sin(phase*1.58-.68)*(fiery?3.6:2.8):0;
  const tailAngle=clamp((Math.sin(phase*.82-1.1)*tail+take.tail+ripples)*profile.tail,-rig.tailLimit,20);
  const wing=Math.sin(phase*.72-.45)*(action==="gallop"||action==="play"?12:4)+take.wing;
  const trunkCue=feeding?(action==="eat"?-17:12):action==="happy"||action==="victory"||action==="call"?-22:0;
  const trunk=(trunkCue+Math.sin(phase*.85)*(feeding?6:4))*(1-sleep);
  const pose={rootY,flight:take.flight*(1-sleep),body,neck,head,ear,tail:tailAngle,wing,trunk,mane:(Math.sin(phase*.76-1.44)*mane+ripples)*profile.mane,legs:[] as LegPose[]};
  const previous=state.pose;
  if(previous){
    const mixAngles=1-Math.exp(-dt/46);
    for(const part of ["rootY","body","neck","head","ear","tail","wing","mane","trunk"] as const){
      pose[part]=mix(previous[part],pose[part],mixAngles);
    }
    pose.flight=mix(previous.flight,pose.flight,1-Math.exp(-dt/22));
  }
  pose.legs=rig.legs.map((leg,i)=>{
    const hip=rotateAround(...leg.hip,rig.pelvis,radians(pose.body));
    const next=solveLeg(leg,hip,stepping,phase,measuredStride,rig.height,fold,growth,elapsed,pose.rootY,rig.special);
    const old=previous?.legs[i];
    if(!old)return next;
    const weight=1-Math.exp(-dt/25);
    return {hip,knee:blendPoint(old.knee,next.knee,weight),ankle:blendPoint(old.ankle,next.ankle,weight),pastern:blendPoint(old.pastern,next.pastern,weight),hoof:blendPoint(old.hoof,next.hoof,weight)};
  });
  state.pose=pose;
  return pose;
}

function drawJoints(ctx:CanvasRenderingContext2D,groups:readonly {color:string;points:readonly Point[]}[]){
  ctx.save();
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

export function paintRig(ctx:CanvasRenderingContext2D,rig:Rig,state:MotionState,action:string,motion:ReturnType<typeof channelValues>,dx:number,dy:number,skin:string,growth:number,sleepPose:number,sleepingTouch:boolean,elapsed:number,dt:number,showJoints:boolean,output?:{scale:number;frame:ImageData;detail:ImageData}) {
  const {phase}=motion;
  const pose=articulation(rig,state,action,motion,growth,sleepPose,sleepingTouch,elapsed,dt);
  const aroundBody=rotator(rig.pelvis,radians(pose.body));
  const aroundNeck=rotator(rig.chest,radians(pose.neck));
  const aroundPoll=rotator(rig.poll,radians(pose.head));
  const aroundEar=rotator(rig.ears,radians(pose.ear));
  const aroundTail=rotator(rig.tail,radians(pose.tail));
  const tailMiddle=blendPoint(rig.tail,rig.tailTip,.53);
  const aroundTailTip=rotator(tailMiddle,radians(Math.max(0,Math.sin(phase*.82-1.73))*3.5));
  const aroundWing=rotator(rig.wing,radians(pose.wing));
  const aroundTrunk=rig.trunk?rotator(rig.trunk[0],radians(pose.trunk*.66)):null;
  const curlTrunk=rig.trunk?rotator(rig.trunk[1],radians(pose.trunk*.54)):null;
  const legs=rig.legs.map((old,i)=>{
    const next=pose.legs[i];
    return {
      upper:segmentTransform(old.hip,old.knee,next.hip,next.knee),
      lower:segmentTransform(old.knee,old.ankle,next.knee,next.ankle),
      pastern:segmentTransform(old.ankle,old.pastern,next.ankle,next.pastern),
      toe:segmentTransform(old.pastern,old.hoof,next.pastern,next.hoof),
    };
  });
  const decoration=rig.overlay;
  decoration.clearRect(0,0,rig.texture.width,rig.texture.height);
  if(skin!=="classic"&&skin!=="santa_hat")paintFittedBlanket(decoration,skin,rig.blanket);
  paintFace(decoration,rig.face,action,phase,elapsed,growth);
  const overlay=decoration.getImageData(0,0,rig.texture.width,rig.texture.height);
  const points=rig.mesh.points.map(({x,y},i)=>{
    const weights=rig.skin[i];
    const original:Point=[x,y];
    const fromEar=weights.ears?blendPoint(original,aroundEar(original),weights.ears):original;
    const fromTrunk=rig.trunk&&aroundTrunk&&curlTrunk&&weights.trunk?
      blendPoint(fromEar,aroundTrunk(blendPoint(fromEar,curlTrunk(fromEar),ease(rig.trunk[0][0],rig.trunk[1][0],x))),weights.trunk):fromEar;
    const neckPoint=blendPoint(original,aroundNeck(original),weights.neck);
    const fromNeck=weights.head>0
      ?blendPoint(neckPoint,aroundNeck(aroundPoll(fromTrunk)),weights.head)
      :neckPoint;
    const tipWeight=ease(rig.tail[1],rig.tailTip[1]+1,y);
    const [tx,ty]=weights.tail?aroundTail(blendPoint(original,aroundTailTip(original),tipWeight)):original;
    const [wx,wy]=weights.wing?aroundWing(original):original;
    const base=aroundBody([fromNeck[0]+(tx-x)*weights.tail+(wx-x)*weights.wing-pose.mane*.18*weights.mane,
      fromNeck[1]+(ty-y)*weights.tail+(wy-y)*weights.wing+pose.mane*.24*weights.mane]);
    let X=base[0],Y=base[1];
    for(const {index,amount} of weights.influences){
      const old=rig.legs[index],leg=legs[index];
      const bend=ease(old.knee[1]-2,old.knee[1]+2,y);
      const hoof=ease(old.ankle[1]-1.6,old.ankle[1]+.65,y);
      const tip=ease(old.pastern[1]-.6,old.pastern[1]+.8,y);
      const [aX,aY]=blendPoint(blendPoint(leg.upper(x,y),leg.lower(x,y),bend),
        blendPoint(leg.pastern(x,y),leg.toe(x,y),tip),hoof);
      const weight=weights.legs*amount;
      X+=(aX-base[0])*weight;
      Y+=(aY-base[1])*weight;
    }
    const torsoWeight=rig.torsoProtection?.[i]??0;
    if(torsoWeight){
      const [bodyX,bodyY]=aroundBody(original);
      X=mix(X,bodyX,torsoWeight);
      Y=mix(Y,bodyY,torsoWeight);
    }
    const worldY=Y+pose.rootY+pose.flight;
    // A deep bow or folded sleep pose can move decorative fringe past the support plane.
    const floor=rig.bottom+6;
    return {x:X+dx,y:dy+(worldY>floor-2?floor-2*Math.exp((floor-2-worldY)/2):worldY)};
  });
  const safePoints=keepSurfaceOpen(points,rig.surfaceChecks,()=>{
    if(rig.special==="secret"){
      // Blend toward a rigid pose if the short legs or upright torso fold the mesh.
      const root=Math.min(pose.rootY+pose.flight,3);
      return rig.mesh.points.map(({x,y})=>{
        const [targetX,targetY]=aroundBody([x,y]);
        return {x:targetX+dx,y:targetY+dy+root};
      });
    }
    const safeHead=rotator(rig.poll,radians((pose.head+pose.neck)*.78));
    return rig.mesh.points.map(({x,y},i)=>{
      const weight=rig.faceProtection[i];
      if(!weight)return points[i];
      const [targetX,targetY]=aroundBody(safeHead([x,y]));
      return {
        x:mix(points[i].x,targetX+dx,weight),
        y:mix(points[i].y,targetY+dy+pose.rootY+pose.flight,weight),
      };
    });
  });
  drawMesh(ctx,rig.mesh,safePoints,rig.texture,overlay,output?.frame??rig.frame,output?.scale,output?.detail);
  if(skin==="santa_hat"&&rig.special!=="santa"){
    const tip=projectMeshPoint(rig.mesh,safePoints,rig.earTip);
    paintSantaHat(ctx,tip[0],tip[1]+rig.height*.085,rig.height*(rig.newborn?.45:.31),radians(pose.body+pose.neck+pose.head));
  }
  const fire=rig.special==="fire-steed";
  if(sleepPose<.2&&(fire||rig.special==="sivka"&&(action==="happy"||action==="victory"))){
    const [x,y]=fire?aroundBody(aroundTail([rig.tail[0]-rig.height*.13,rig.tail[1]])):aroundBody(aroundNeck(rig.poll));
    paintSparks(ctx,[x+dx,y+dy+pose.rootY+pose.flight],phase,fire&&motion.stride>4?1:0,fire);
  }
  if(showJoints){
    const project=(point:Point)=>projectMeshPoint(rig.mesh,safePoints,point);
    const muzzle:Point=rig.face.mouth?[rig.face.mouth.x,rig.face.mouth.y]:rig.jaw;
    const center=(a:Point,b:Point)=>blendPoint(a,b,.5);
    drawJoints(ctx,[
      {color:"#ffe097",points:[rig.pelvis,rig.chest,center(rig.chest,rig.poll),rig.poll,rig.jaw,muzzle].map(project)},
      {color:"#ffbce0",points:[rig.poll,rig.ears,rig.earTip].map(project)},
      {color:"#ffc589",points:[rig.tail,tailMiddle,rig.tailTip].map(project)},
      ...(rig.trunk?[{color:"#a4dbff",points:rig.trunk.map(project)}]:[]),
      ...rig.legs.map(leg=>({
        color:leg.front?"#97ebff":"#aaff9c",
        points:[leg.hip,leg.knee,leg.ankle,leg.pastern,leg.hoof].map(project),
      })),
    ]);
  }
  return pose.head+pose.neck;
}
