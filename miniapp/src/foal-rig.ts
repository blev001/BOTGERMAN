import {petTake} from "./pet-choreography";
import {hoofRig,paintLeg,type Leg} from "./hoof-rig";
import {locateFace,paintFace,type PetFace} from "./pet-face";
type Point = readonly [number, number];
type Layer = { image: HTMLCanvasElement; pivot: Point };
export type Rig = { height:number; blanket:readonly [number,number,number,number]; body: HTMLCanvasElement; head: Layer; ears: Layer; mane: Layer; tail: Layer; legs:Leg[]; face:PetFace; wing?: Layer; strands: Strand[] };
type Strand = { x:number;y:number;tone:string; phase:number };
type Bounds = {left:number;top:number;right:number;bottom:number};
type Motion = readonly [number,number,number,number,number,number];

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

function makeImage(source:ImageData, select:(x:number,y:number)=>boolean){
  const layer=document.createElement("canvas");
  layer.width=source.width;
  layer.height=source.height;
  const ctx=layer.getContext("2d");
  if(!ctx)throw new Error("Canvas unavailable");
  const data=ctx.createImageData(source.width,source.height);
  for(let y=0;y<source.height;y++){
    for(let x=0;x<source.width;x++){
      const i=(y*source.width+x)*4;
      if(source.data[i+3]&&select(x,y)){
        data.data[i]=source.data[i];
        data.data[i+1]=source.data[i+1];
        data.data[i+2]=source.data[i+2];
        data.data[i+3]=source.data[i+3];
      }
    }
  }
  ctx.putImageData(data,0,0);
  return layer;
}

export function buildRig(source:ImageData, bounds:Bounds, special?:string):Rig {
  const {left,top,right,bottom}=bounds;
  const width=right-left+1,height=bottom-top+1;
  const norm=(x:number,y:number)=>[(x-left)/width,(y-top)/height] as const;
  const at=(x:number,y:number)=>[left+x*width,top+y*height] as const;
  const wings=special==="pegasus";
  const longEars=special==="donkey";
  const splitX=(v:number)=> (wings ? .64 : .51)+v*.235+(longEars ? .025 : 0);
  const headZone=(u:number,v:number)=>Math.min(u-splitX(v),.515-v);
  const earZone=(u:number,v:number)=>Math.min(u-(wings ? .71 : .59),(longEars ? .26 : .175)-v);
  const wingZone=(u:number,v:number)=>wings?Math.min(.68-u,.47-v):-1;
  const maneZone=(u:number,v:number)=>Math.min(u-(wings ? .63 : .46),.707-u,v-.21,.492-v);
  const tailZone=(u:number,v:number)=>Math.min(.228+Math.max(0,.52-v)*.12-u,v-(wings ? .42 : .31),.92-v);
  const {legs,joint}=hoofRig(source,bounds,select=>makeImage(source,select));
  const test=(zone:(u:number,v:number)=>number,pad:number)=>(x:number,y:number)=>zone(...norm(x,y))>pad;
  const body=makeImage(source,(x,y)=>{
    const [u,v]=norm(x,y);
    // Shared pixels bridge the neck, hair roots and leg joints during a turn.
    return headZone(u,v)<=.051 && maneZone(u,v)<=.031 && tailZone(u,v)<=.049 && y<=joint+3 && wingZone(u,v)<=.05;
  });
  const head={image:makeImage(source,(x,y)=>{const [u,v]=norm(x,y);return headZone(u,v)>-.024&&earZone(u,v)<=.034;}),pivot:at(wings ? .76 : .686,.462)};
  const ears={image:makeImage(source,(x,y)=>{const [u,v]=norm(x,y);return headZone(u,v)>-.014&&earZone(u,v)>-.026;}),pivot:at(wings ? .79 : .755,longEars ? .268 : .179)};
  const wing=wings?{image:makeImage(source,test(wingZone,-.025)),pivot:at(.51,.408)}:undefined;
  const mane={image:makeImage(source,test(maneZone,-.018)),pivot:at(wings ? .72 : .618,.325)};
  const tail={image:makeImage(source,(x,y)=>y<joint+1&&test(tailZone,-.016)(x,y)),pivot:at(.227,.449)};
  const strands:Strand[]=[];
  for(let y=Math.floor(top+height*.28);y<top+height*.71;y+=3){
    for(let x=Math.floor(left+width*.21);x<left+width*.77;x+=3){
      const i=(y*source.width+x)*4;
      const [u,v]=norm(x,y);
      if(source.data[i+3]!==255||headZone(u,v)>-.03||y>=joint-1||tailZone(u,v)>-.015||strands.length>=78)continue;
      const [r,g,b]=source.data.subarray(i,i+3);
      const contrast=Math.abs(r-source.data[i+4])+Math.abs(g-source.data[i+5]);
      if(r>240||Math.max(r,g,b)<43||contrast<7||(x*11+y*7)%9<5)continue;
      strands.push({x,y,tone:`rgb(${Math.min(255,r+18)} ${Math.min(255,g+15)} ${Math.min(255,b+12)})`,phase:u*8+v*2.2});
    }
  }
  const [blanketX,blanketY]=at(.35,.445);
  return {height,body,head,ears,mane,tail,legs,face:locateFace(source,bounds,special),wing,strands,blanket:[blanketX,blanketY,width*.27,height*.19]};
}

function paintLayer(ctx:CanvasRenderingContext2D,layer:Layer,angle:number,slideX=0,slideY=0){
  const [x,y]=layer.pivot;
  ctx.save();
  ctx.translate(x+slideX,y+slideY);
  ctx.rotate(radians(angle));
  ctx.drawImage(layer.image,-x,-y);
  ctx.restore();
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
  const wave=Math.sin(phase), shimmer=Math.sin(phase*.37);
  const settles=["nap","rest","graze","drink"].includes(action);
  const take=petTake(action,growth,elapsed,phase,stride);
  const bodyBob=take.body*(1-sleepPose);
  const head=(pitch+wave*headMovement+take.head)*(growth<2?.65:growth===6?.84:1)+sleepPose*6;
  const ear=Math.sin(phase*(sleepingTouch?9:1.71)-1.26)*(sleepingTouch||action==="ears"||action==="perk"||action==="call"?6:2.5);
  ctx.save();
  ctx.translate(dx,dy+bodyBob+sleepPose*rig.height*.063);
  if(rig.wing)paintLayer(ctx,rig.wing,Math.sin(phase*.72)*(action==="gallop"||action==="play"?10:3));
  paintLayer(ctx,rig.tail,Math.sin(phase*.82-1.1)*tail+take.tail);
  for(const leg of rig.legs)paintLeg(ctx,leg,action,phase,stride,rig.height,sleepPose,growth,bodyBob);
  ctx.drawImage(rig.body,0,0);
  if(skin!=="classic"){
    const [x,y,w,h]=rig.blanket;
    ctx.save();
    ctx.globalCompositeOperation="source-atop";
    ctx.fillStyle=skin==="festival"?"#684f85":"#40796e";
    ctx.beginPath();
    ctx.moveTo(x,y);ctx.quadraticCurveTo(x+w*.45,y-h*.19,x+w,y);
    ctx.lineTo(x+w*.93,y+h*.91);ctx.quadraticCurveTo(x+w*.43,y+h*1.1,x+w*.09,y+h);ctx.closePath();ctx.fill();
    ctx.strokeStyle=skin==="festival"?"#efd28b":"#cce2b1";ctx.lineWidth=1;ctx.stroke();
    ctx.restore();
  }
  paintLayer(ctx,rig.mane,head*.32+Math.sin(phase*1.14-.7)*mane,0,shimmer);
  const [x,y]=rig.head.pivot;
  ctx.save();
  ctx.translate(x+(settles?0:wave*.55),y);
  ctx.rotate(radians(head));
  ctx.translate(-x,-y);
  ctx.drawImage(rig.head.image,0,0);
  paintLayer(ctx,rig.ears,ear);
  paintFace(ctx,rig.face,action,phase,elapsed);
  ctx.restore();
  for(const point of rig.strands){
    if(Math.sin(phase*.53-point.phase)>.929){
      ctx.fillStyle=point.tone;
      ctx.fillRect(point.x,point.y,1,1);
    }
  }
  ctx.restore();
  return head;
}