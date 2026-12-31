import {PetCanvas,type MotionProps} from "./pet-canvas";
import {usePet3D} from "./pet-mode";
import { useEffect, useRef, useState } from "react";
import { ages } from "./age-art";
import { clearMatte, loadSprite } from "./sprite-image";
import { horseArt } from "./horse-art";
import { collection } from "./catalog";
import { buildRig, channelValues, idleMotion, paintRig } from "./foal-rig";
import {paintFittedBlanket} from "./blanket-fit";
import {paintSantaHat} from "./santa-art";
import type { MotionState, Rig } from "./foal-rig";
import {petMotionProfile} from "./pet-motion-profile";

type Cell = readonly [number,number,number,number];
type Source = { url:string; cell:Cell; matte?:boolean };
const size=144;
const ground=128;
const nominalWidth=110;
const nominalHeight=114;
const ageScale=[.71,.78,.85,.90,.94,.97,1] as const;
const ageEnergy=[1.14,1.18,1.09,1.05,1.03,1,.91] as const;
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

function portraitSource(index:number,growth:number):Source {
  const {atlas,slot}=horseArt(index,growth);
  return {url:atlas.url,cell:atlas.cells[slot],matte:"matte" in atlas?atlas.matte:undefined};
}

type RegisteredFrame = {
  texture: HTMLCanvasElement;
  detail?: ImageData;
  originX: number;
  originY: number;
  rig: Rig;
};
const registered = new WeakMap<HTMLImageElement, Map<string, RegisteredFrame>>();

function sharpenPegasus({data,width,height}:ImageData) {
  const original=data.slice();
  for(let y=1;y<height-1;y++){
    for(let x=1;x<width-1;x++){
      const at=(y*width+x)*4,above=at-width*4,below=at+width*4;
      if(original[at+3]<52){data[at+3]=0;continue;}
      if(Math.min(original[at+3],original[at-1],original[at+7],original[above+3],original[below+3])<210)continue;
      for(let c=0;c<3;c++){
        const center=original[at+c];
        data[at+c]=center+.24*(4*center-original[at-4+c]-original[at+4+c]-original[above+c]-original[below+c]);
      }
    }
  }
}

function registerFrame(image:HTMLImageElement,cell:Cell,scale:number,growth:number,rigStyle?:string,preserveAlpha=false,matte=false,pixelRatio=1) {
  const [x,y,w,h]=cell;
  let frames=registered.get(image);
  if(!frames){
    frames=new Map();
    registered.set(image,frames);
  }
  const key=[...cell,scale,growth,rigStyle,preserveAlpha,matte,pixelRatio].join(":");
  const cached=frames.get(key);
  if(cached)return cached;
  const width=Math.round(w*scale),height=Math.round(h*scale);
  const texture=document.createElement("canvas");
  texture.width=width;
  texture.height=height;
  const ctx=texture.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("Canvas 2D unavailable");
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(image,x,y,w,h,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height);
  if(matte)clearMatte(pixels,true);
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
  // The right-facing muzzle needs extra room when the neck reaches forward.
  const originX=Math.round(clamp((size-width)/2,7,size-width-22));
  const originY=ground-bottom;
  let detail:ImageData|undefined;
  if(pixelRatio>1){
    const high=document.createElement("canvas");
    high.width=Math.round(width*pixelRatio);
    high.height=Math.round(height*pixelRatio);
    const hi=high.getContext("2d",{willReadFrequently:true});
    if(hi){
      hi.imageSmoothingQuality="high";
      hi.drawImage(image,x,y,w,h,0,0,high.width,high.height);
      detail=hi.getImageData(0,0,high.width,high.height);
      if(matte)clearMatte(detail,true);
      if(rigStyle==="pegasus")sharpenPegasus(detail);
    }
  }
  const frame={texture,detail,originX,originY,rig:buildRig(pixels,{left,top,right,bottom},rigStyle,growth)};
  frames.set(key,frame);
  return frame;
}

function paintStill(ctx:CanvasRenderingContext2D,frame:RegisteredFrame,scale:number,skin:string){
  ctx.clearRect(0,0,size,size);
  if(frame.detail)ctx.putImageData(frame.detail,Math.round(frame.originX*scale),Math.round(frame.originY*scale));
  else ctx.drawImage(frame.texture,frame.originX,frame.originY);
  if(skin==="classic")return;
  if(skin==="santa_hat"){
    const {earTip,height,newborn,special}=frame.rig;
    if(special!=="santa")paintSantaHat(ctx,frame.originX+earTip[0],frame.originY+earTip[1]+height*.085,height*(newborn?.45:.31));
    return;
  }
  // Draw clothing in sprite space and clip it to the still silhouette, just as the mesh does.
  const {overlay,blanket,texture}=frame.rig;
  overlay.clearRect(0,0,texture.width,texture.height);
  paintFittedBlanket(overlay,skin,blanket);
  ctx.globalCompositeOperation="source-atop";
  ctx.drawImage(overlay.canvas,frame.originX,frame.originY);
  ctx.globalCompositeOperation="source-over";
}

export function HorseMotion(props:MotionProps){
  const enabled=usePet3D();
  return enabled&&!props.showJoints?<PetCanvas {...props}/>:<SpriteMotion {...props}/>;
}

function SpriteMotion({index,action,snack,growth=0,skin="classic",sleepingTouch=false,playback=1,showJoints=false,frameInterval=30}:MotionProps) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [resolution,setResolution]=useState(size*1.5);
  const pixelRatio=resolution/size;
  const inputs=useRef({action,snack,skin,sleepingTouch,playback,showJoints});
  inputs.current={action,snack,skin,sleepingTouch,playback,showJoints};
  // Match the canvas backing store to its real on-screen size so phones at 2x-3x
  // DPR do not upscale a small sprite buffer.
  useEffect(()=>{
    const element=canvas.current;
    if(!element)return;
    const measure=()=>{
      const rect=element.getBoundingClientRect();
      const css=Math.max(rect.width,rect.height);
      if(css<=0)return;
      const dpr=Math.max(1,window.devicePixelRatio||1);
      const wanted=clamp(css*dpr,size*1.5,size*5);
      const next=clamp(Math.ceil(wanted/36)*36,size*1.5,size*5);
      setResolution(previous=>previous===next?previous:next);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize",measure);
    return ()=>{observer.disconnect();window.removeEventListener("resize",measure);};
  },[]);
  useEffect(()=>{
    const element=canvas.current;
    const ctx=element?.getContext("2d");
    if(!element||!ctx)return;
    ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    let disposed=false,raf=0,visible=true;
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
    observer.observe(element);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    const source=portraitSource(index,growth);
    const special=collection[index]?.special;
    const profile=petMotionProfile(special);
    loadSprite(source.url).then(portrait=>{
      if(disposed)return;
      const [, ,width,height]=source.cell;
      const scale=(ageScale[growth]??1)*(special==="wendy"?.71:special==="casper"?.82:1);
      const still=registerFrame(portrait,source.cell,scale*Math.min(nominalWidth/width,nominalHeight/height),growth,special??"horse",special==="ghost",source.matte,pixelRatio);
      const output=still.detail?{scale:pixelRatio,frame:ctx.createImageData(resolution,resolution),detail:still.detail}:undefined;
      element.dataset.stage=String(growth);
      element.dataset.art=ages[index]?"age-sheet":"portrait";
      let previousAction="",elapsed=0,previousRender=-40,lastPose="",phase=0;
      let settings=idleMotion,sleepPose=0;
      const rigState:MotionState={};
      function render(now:number){
        if(disposed||!ctx||!element)return;
        raf=window.requestAnimationFrame(render);
        if(!visible||document.hidden||now-previousRender<frameInterval)return;
        const dt=Math.min(Math.max(55,frameInterval+16),now-previousRender);
        previousRender=now;
        const {action,snack,skin,sleepingTouch,playback,showJoints}=inputs.current;
        const cue=action+"-"+(snack??"");
        if(cue!==previousAction){previousAction=cue;elapsed=0;}
        else if(!reduced.matches)elapsed+=dt*playback;
        const facing=element.parentElement?.dataset.face??"right";
        if(element.dataset.facing!==facing)element.dataset.facing=facing;
        if(!reduced.matches){
          lastPose="";
          const motion=channelValues(action,snack,dt*(ageEnergy[growth]??1)*profile.tempo*playback,phase,settings,1-Math.exp(-dt*playback/115));
          settings=motion.settings;
          phase=motion.phase;
          sleepPose+=((action==="nap"?1:0)-sleepPose)*(1-Math.exp(-dt*playback/235));
          const head=paintRig(ctx,still.rig,rigState,action,motion,still.originX,still.originY,skin,growth,sleepPose,sleepingTouch,elapsed,dt*playback,showJoints,output);
          element.dataset.pose=action;
          element.dataset.motion="mesh";
          element.dataset.head=head.toFixed(1);
          element.dataset.legs=String(still.rig.legs.length);
          element.dataset.face=still.rig.face.eye?"eye":still.rig.face.mouth?"mouth":"none";
          element.dataset.fur=Math.sin(phase).toFixed(2);
          return;
        }
        const stamp=action+":"+skin;
        if(stamp!==lastPose){
          paintStill(ctx,still,pixelRatio,skin);
          element.dataset.pose=action;
          element.dataset.motion="still";
          lastPose=stamp;
        }
      }
      raf=window.requestAnimationFrame(render);
    }).catch(()=>{if(element)element.dataset.pose="image-unavailable";});
    return ()=>{disposed=true;observer.disconnect();window.cancelAnimationFrame(raf);};
  },[index,growth,frameInterval,pixelRatio,resolution]);
  return <canvas className="animated-foal" ref={canvas} width={resolution} height={resolution} aria-hidden="true"/>;
}
