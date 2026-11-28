import { useEffect, useRef } from "react";
import { ages } from "./age-art";
import { clearMatte, loadSprite } from "./sprite-image";
import { horseArt } from "./horse-art";
import { pet_mule } from "./new-art";
import { collection } from "./catalog";
import { gaitArt, careArt } from "./phone-art";
import { gaitFrames, careFrames } from "./motion-layout";
import { buildRig, channelValues, idleMotion, paintRig } from "./foal-rig";
import type { Rig } from "./foal-rig";

type Cell = readonly [number,number,number,number];
type Frame = readonly [slot:number,durationMs:number];
type Source = { url:string; cell:Cell; matte?:boolean };
const gaitClips: Record<string,readonly Frame[]> = {
  walk:[[0,156],[1,156],[2,156],[3,156]],
  trot:[[4,112],[5,98],[6,112],[7,98]],
  gallop:[[8,96],[9,111],[10,104],[11,89]],
  call:[[0,168],[1,168],[2,168],[3,168]],
  play:[[4,116],[5,97],[6,116],[7,97]],
  prance:[[5,132],[4,182],[7,132],[6,182]],
  sidestep:[[1,185],[3,135],[1,145]],
};
const careClips: Record<string,readonly Frame[]> = {
  look:[[0,1210],[1,410],[0,1210],[2,125]], blink:[[0,90],[2,170],[0,600]],
  ears:[[1,345],[0,395],[1,350]],tail:[[0,570],[1,370]],perk:[[1,485],[0,850]],
  sniff:[[0,125],[3,390],[5,205],[3,210]],nod:[[0,145],[4,310],[0,435]],
  nuzzle:[[3,215],[5,535],[3,215]],graze:[[4,160],[6,470],[7,145],[6,470]],
  drink:[[4,165],[7,300],[6,200],[7,380]],
  shake:[[0,110],[8,170],[1,150],[8,155],[0,395]],
  groom:[[1,245],[5,510],[2,180]],pet:[[1,175],[5,590],[0,450]],
  stretch:[[0,130],[9,800],[0,410]],rest:[[10,1400]],nap:[[10,175],[11,2210]],
  roll:[[10,500],[11,790],[10,240]],scratch:[[4,240],[8,190],[4,290]],
  poop:[[1,380],[0,830]],clean:[[0,295],[1,370]],
};
const snacks: Record<string,readonly Frame[]> = {
  hay:[[4,190],[6,590],[7,120],[6,485]],carrot:[[3,195],[4,155],[5,105],[4,145],[5,105]],
  apple:[[3,210],[5,145],[4,180],[5,205]],oats:[[4,140],[7,350],[6,195],[7,330]],
  brezel:[[1,145],[3,260],[5,405],[3,160]],
};
const size=144;
const ground=128;
const nominalWidth=115;
const nominalHeight=114;
const ageScale=[.71,.78,.85,.90,.94,.97,1] as const;
const ageEnergy=[1.14,1.18,1.09,1.05,1.03,1,.91] as const;
const careRegistration = [120,482,846,1205,122,480,847,1207,119,483,846,1205] as const;
const gaitRegistration = [129,500,852,1211,132,500,854,1213,127,495,855,1213] as const;
const airborne = [0,0,0,0,0,0,0,0,0,0,4,7] as const;
const gestureOffsets: Record<string,readonly [number,number]> = {
  sniff:[2,740],ears:[-1,470],groom:[-2,920],pet:[1,850],shake:[-2,500],
  stretch:[2,1030],scratch:[-1,690],nod:[1,560],nuzzle:[2,790],perk:[-1,520],
  drink:[2,900],graze:[1,980],eat:[2,720],
};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

function portraitSource(index:number,growth:number):Source {
  const {atlas,slot}=horseArt(index,growth);
  return {url:atlas.url,cell:atlas.cells[slot],matte:"matte" in atlas?atlas.matte:undefined};
}

function selectFrame(steps:readonly Frame[],ms:number,loop=true) {
  const total=steps.reduce((sum,[,duration])=>sum+duration,0);
  let time=loop ? ms%total : Math.min(ms,total-1);
  for(const [index,duration] of steps) {
    if(time<duration)return index;
    time-=duration;
  }
  return steps[0][0];
}

type RegisteredFrame = {
  texture: HTMLCanvasElement;
  originX: number;
  originY: number;
  rig?: Rig;
};
const registered = new WeakMap<HTMLImageElement, Map<string, RegisteredFrame>>();

function registerFrame(image:HTMLImageElement,cell:Cell,scale:number,anchor?:number,lift=0,rigStyle?:string, preserveAlpha=false,matte=false) {
  const [x,y,w,h]=cell;
  let frames=registered.get(image);
  if(!frames){
    frames=new Map();
    registered.set(image,frames);
  }
  const key=[...cell,scale,anchor,lift,rigStyle,preserveAlpha,matte].join(":");
  const cached=frames.get(key);
  if(cached)return cached;
  const width=Math.round(w*scale),height=Math.round(h*scale);
  const texture=document.createElement("canvas");
  texture.width=width;
  texture.height=height;
  const ctx=texture.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("Canvas 2D unavailable");
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(image,x,y,w,h,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height);
  if(matte)clearMatte(pixels);
  let left=width,top=height,right=-1,bottom=-1;
  for(let row=0,i=3;row<height;row++){
    for(let col=0;col<width;col++,i+=4){
      const solid=pixels.data[i]>=(preserveAlpha?52:150);
      if(!preserveAlpha||!solid)pixels.data[i]=solid?255:0;
      if(solid){
        left=Math.min(left,col);
        right=Math.max(right,col);
        top=Math.min(top,row);
        bottom=row;
      }
    }
  }
  if(bottom<0)throw new Error("Empty sprite frame");
  ctx.putImageData(pixels,0,0);
  const candidate=anchor===undefined?(size-width)/2:57-(anchor-x)*scale;
  const originX=Math.round(clamp(candidate,8,size-width-8));
  const originY=ground-bottom-lift;
  const frame={texture,originX,originY,rig:rigStyle===undefined?undefined:buildRig(pixels,{left,top,right,bottom},rigStyle)};
  frames.set(key,frame);
  return frame;
}

function rigidCue(action:string,elapsed:number) {
  const t=elapsed/1000;
  if(action==="walk"||action==="call")return [0,0];
  if(action==="trot")return [0,0];
  if(action==="gallop"||action==="play")return [0,-Math.round(4*Math.pow(Math.max(0,Math.sin(t*12.7)),2))];
  if(action==="prance")return [0,-Math.round(2*Math.max(0,Math.sin(t*10.8)))];
  if(action==="sidestep")return [-Math.round(2*Math.sin(Math.min(t,1)*Math.PI)),0];
  const gesture=gestureOffsets[action];
  if(gesture){
    const [points,duration]=gesture;
    const easing=Math.sin(Math.min(elapsed/duration,1)*Math.PI);
    return [Math.round(points*easing*easing),0];
  }
  return [0,0];
}

function paint(ctx:CanvasRenderingContext2D,frame:RegisteredFrame,dx=0,dy=0){
  ctx.clearRect(0,0,size,size);
  ctx.drawImage(frame.texture,frame.originX+dx,frame.originY+dy);
}

export function HorseMotion({index,action,snack,growth=0,skin="classic",sleepingTouch=false,playback=1}:{index:number;action:string;snack?:string;growth?:number;skin?:string;sleepingTouch?:boolean;playback?:number}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const inputs=useRef({action,snack,skin,sleepingTouch,playback});
  inputs.current={action,snack,skin,sleepingTouch,playback};
  useEffect(()=>{
    const element=canvas.current;
    const ctx=element?.getContext("2d");
    if(!element||!ctx)return;
    ctx.imageSmoothingEnabled=false;
    let disposed=false,raf=0,visible=true;
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
    observer.observe(element);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    const source=portraitSource(index,growth);
    const special=collection[index]?.special;
    const isMango=special==="mango"&&!ages[index];
    const isMule=special==="mule"&&(!ages[index]||growth===6);
    const scripts=isMango ? [loadSprite(gaitArt),loadSprite(careArt)] : [Promise.resolve(null),Promise.resolve(null)];
    Promise.all([loadSprite(source.url),...scripts,isMule?loadSprite(pet_mule.url):Promise.resolve(null)]).then(([portrait,gait,care,turnArt])=>{
      if(disposed||!portrait)return;
      const [, ,width,height]=source.cell;
      const scale=ageScale[growth]??1;
      const still=registerFrame(portrait,source.cell,scale*Math.min(nominalWidth/width,nominalHeight/height),undefined,0,special??"horse",special==="ghost",source.matte);
      element.dataset.stage=String(growth);
      element.dataset.art=ages[index]?"age-sheet":"portrait";
      const turns=turnArt?pet_mule.cells.map(cell=>registerFrame(turnArt,cell,scale*Math.min(nominalWidth/cell[2],nominalHeight/cell[3]))):[];
      const gaitSet=gait?gaitFrames.map((cell,i)=>registerFrame(gait,cell,.342,gaitRegistration[i],airborne[i])):[];
      const careSet=care?careFrames.map((cell,i)=>registerFrame(care,cell,.342,careRegistration[i])):[];
      let previousAction="",elapsed=0,previousRender=-40,lastPose="",phase=0;
      let settings=idleMotion,sleepPose=0;
      function render(now:number){
        if(disposed||!ctx||!element)return;
        raf=window.requestAnimationFrame(render);
        if(!visible||document.hidden||now-previousRender<30)return;
        const dt=Math.min(55,now-previousRender);
        previousRender=now;
        const {action,snack,skin,sleepingTouch,playback}=inputs.current;
        const cue=action+"-"+(snack??"");
        if(cue!==previousAction){previousAction=cue;elapsed=0;}
        else if(!reduced.matches)elapsed+=dt*playback;
        const facing=element.parentElement?.dataset.face??"right";
        if(element.dataset.facing!==facing)element.dataset.facing=facing;
        const gaitClip=action in gaitClips;
        const configured=snack?snacks[snack]:gaitClip?gaitClips[action]:careClips[action];
        if(isMango&&configured&&gaitSet.length&&careSet.length){
          const index=selectFrame(configured,elapsed,!["stretch","nod","blink","roll"].includes(action));
          const stamp=(gaitClip?"g":"c")+index;
          if(stamp!==lastPose){
            paint(ctx,(gaitClip?gaitSet:careSet)[index]);
            element.dataset.pose=stamp;
            element.dataset.motion="drawn";
            lastPose=stamp;
          }
          return;
        }
        if(turns.length&&["look","perk","call","sniff"].includes(action)&&elapsed>300){
          const slot=action==="call"?3:action==="perk"?2:1;
          paint(ctx,turns[slot],0,Math.round(Math.sin(elapsed/520)));
          element.dataset.pose="angle-"+slot;
          return;
        }
        const [dx,dy]=rigidCue(action,elapsed);
        if(still.rig&&!reduced.matches){
          const motion=channelValues(action,snack,dt*(ageEnergy[growth]??1)*playback,phase,settings,1-Math.exp(-dt/115));
          settings=motion.settings;
          phase=motion.phase;
          ctx.clearRect(0,0,size,size);
          sleepPose+=((action==="nap"?1:0)-sleepPose)*(1-Math.exp(-dt*playback/235));
          const head=paintRig(ctx,still.rig,action,motion,still.originX+dx,still.originY+dy,skin,growth,sleepPose,sleepingTouch,elapsed);
          element.dataset.pose=action;
          element.dataset.motion="layered";
          element.dataset.head=head.toFixed(1);
          element.dataset.legs=String(still.rig.legs.length);
          element.dataset.face=still.rig.face.eye?"eye":still.rig.face.mouth?"mouth":"none";
          element.dataset.fur=Math.sin(phase).toFixed(2);
          return;
        }
        const stamp=action+":"+dx+":"+dy;
        if(stamp!==lastPose){
          paint(ctx,still,dx,dy);
          element.dataset.pose=action;
          element.dataset.motion="still";
          lastPose=stamp;
        }
      }
      raf=window.requestAnimationFrame(render);
    }).catch(()=>{if(element)element.dataset.pose="image-unavailable";});
    return ()=>{disposed=true;observer.disconnect();window.cancelAnimationFrame(raf);};
  },[index,growth]);
  return <canvas className="animated-foal" ref={canvas} width={size} height={size} aria-hidden="true"/>;
}
