import { useEffect, useRef } from "react";
import { ages } from "./age-art";
import { clearMatte, loadSprite } from "./sprite-image";
import { horseArt } from "./horse-art";
import { collection } from "./catalog";
import { buildRig, channelValues, idleMotion, paintRig } from "./foal-rig";
import type { Rig } from "./foal-rig";

type Cell = readonly [number,number,number,number];
type Source = { url:string; cell:Cell; matte?:boolean };
const size=144;
const ground=128;
const nominalWidth=115;
const nominalHeight=114;
const ageScale=[.71,.78,.85,.90,.94,.97,1] as const;
const ageEnergy=[1.14,1.18,1.09,1.05,1.03,1,.91] as const;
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

type RegisteredFrame = {
  texture: HTMLCanvasElement;
  originX: number;
  originY: number;
  rig: Rig;
};
const registered = new WeakMap<HTMLImageElement, Map<string, RegisteredFrame>>();

function registerFrame(image:HTMLImageElement,cell:Cell,scale:number,rigStyle?:string, preserveAlpha=false,matte=false) {
  const [x,y,w,h]=cell;
  let frames=registered.get(image);
  if(!frames){
    frames=new Map();
    registered.set(image,frames);
  }
  const key=[...cell,scale,rigStyle,preserveAlpha,matte].join(":");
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
  const originX=Math.round(clamp((size-width)/2,8,size-width-8));
  const originY=ground-bottom;
  const frame={texture,originX,originY,rig:buildRig(pixels,{left,top,right,bottom},rigStyle)};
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
    loadSprite(source.url).then(portrait=>{
      if(disposed)return;
      const [, ,width,height]=source.cell;
      const scale=ageScale[growth]??1;
      const still=registerFrame(portrait,source.cell,scale*Math.min(nominalWidth/width,nominalHeight/height),special??"horse",special==="ghost",source.matte);
      element.dataset.stage=String(growth);
      element.dataset.art=ages[index]?"age-sheet":"portrait";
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
        const [dx,dy]=rigidCue(action,elapsed);
        if(!reduced.matches){
          const motion=channelValues(action,snack,dt*(ageEnergy[growth]??1)*playback,phase,settings,1-Math.exp(-dt/115));
          settings=motion.settings;
          phase=motion.phase;
          sleepPose+=((action==="nap"?1:0)-sleepPose)*(1-Math.exp(-dt*playback/235));
          const head=paintRig(ctx,still.rig,action,motion,still.originX+dx,still.originY+dy,skin,growth,sleepPose,sleepingTouch,elapsed);
          element.dataset.pose=action;
          element.dataset.motion="mesh";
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
