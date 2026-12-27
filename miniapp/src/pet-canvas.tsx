import {useEffect,useRef} from "react";
import {collection} from "./catalog";
import {paintBlanket} from "./blankets";
import {petMotionProfile} from "./pet-motion-profile";
import {fallbackToSprites} from "./pet-mode";
import type {createPet} from "./pet-model";

export type MotionProps={index:number;action:string;snack?:string;growth?:number;skin?:string;sleepingTouch?:boolean;playback?:number;showJoints?:boolean;frameInterval?:number};

export function PetCanvas(props:MotionProps){
  const {index,growth=0,skin="classic",frameInterval=30}=props;
  const canvas=useRef<HTMLCanvasElement>(null);
  const input=useRef(props);
  input.current=props;
  useEffect(()=>{
    const target=canvas.current!;
    const ctx=target.getContext("2d");
    if(!ctx){fallbackToSprites();return;}
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const stage=target.closest<HTMLElement>(".stable-scene,.review-stage");
    const tempo=petMotionProfile(collection[index].special).tempo*[1.14,1.18,1.09,1.05,1.03,1,.91][growth];
    let model:ReturnType<typeof createPet>|undefined;
    let disposed=false,visible=false,raf=0,previous=-Infinity,previousPose="";
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
    observer.observe(target);
    function resize(){
      const rect=target.getBoundingClientRect();
      const css=Math.max(rect.width,rect.height);
      if(css<=0)return;
      const dpr=Math.max(1,window.devicePixelRatio||1);
      const next=Math.min(768,Math.max(256,Math.round(css*dpr/32)*32));
      if(target.width!==next||target.height!==next){
        target.width=next;
        target.height=next;
        previous=-Infinity;
        previousPose="";
      }
    }
    resize();
    const resizeObserver=new ResizeObserver(resize);
    resizeObserver.observe(target);
    window.addEventListener("resize",resize);
    function fail(error:unknown){
      if(disposed)return;
      console.warn("Brezel 3D",error);
      fallbackToSprites();
    }
    function render(now:number){
      if(disposed||!ctx||!model)return;
      raf=requestAnimationFrame(render);
      if(!visible||document.hidden||now-previous<frameInterval)return;
      const {action,snack,sleepingTouch=false,playback=1}=input.current;
      const facing=target.parentElement?.dataset.face??"right";
      if(target.dataset.facing!==facing)target.dataset.facing=facing;
      const yaw=Number(stage?.dataset.cameraYaw??0)*(facing==="left"?1:-1);
      const pose=reduce.matches?"still:"+action+yaw:action;
      if(reduce.matches&&pose===previousPose)return;
      try{
        model.frame(ctx,reduce.matches?0:Math.min(.066,(now-previous)/1000)*tempo*playback,action,sleepingTouch,snack,Number(target.dataset.yaw||0)+yaw);
        if(previousPose!==pose){
          target.dataset.pose=action;
          target.dataset.motion=reduce.matches?"still":"3d";
          previousPose=pose;
        }
        previous=now;
      }catch(e){fail(e);}
    }
    import("./pet-model").then(({createPet})=>{
      if(disposed)return;
      model=createPet(index,collection[index],growth,skin,paintBlanket);
      raf=requestAnimationFrame(render);
    }).catch(fail);
    return ()=>{disposed=true;observer.disconnect();resizeObserver.disconnect();window.removeEventListener("resize",resize);cancelAnimationFrame(raf);model?.dispose();};
  },[index,growth,skin,frameInterval]);
  return <canvas className="animated-foal" data-stage={growth} data-art="3d" ref={canvas} width={320} height={320} aria-hidden="true"/>;
}

// Render each visible collection card once. Never keep a live model per tile.
const queue=new Set<()=>void>();
let scheduled=false;
function flush(){
  const job=queue.values().next().value;
  if(!job){scheduled=false;return;}
  queue.delete(job);
  job();
  requestAnimationFrame(flush);
}
export function PetThumbnail({index,growth}:{index:number;growth:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const target=canvas.current!;
    let disposed=false;
    const job=()=>void import("./pet-model").then(({createPet})=>{
      if(disposed)return;
      const model=createPet(index,collection[index],growth,"classic",paintBlanket);
      try{model.frame(target.getContext("2d")!,0,"look",false);}
      finally{model.dispose();}
      observer.disconnect();
    }).catch(()=>{if(!disposed)fallbackToSprites();});
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting){queue.delete(job);return;}
      queue.add(job);
      if(!scheduled){scheduled=true;requestAnimationFrame(flush);}
    },{rootMargin:"80px"});
    observer.observe(target);
    return ()=>{disposed=true;observer.disconnect();queue.delete(job);};
  },[index,growth]);
  return <canvas ref={canvas} width={176} height={176} data-art="3d" className="animated-foal" aria-hidden="true"/>;
}
