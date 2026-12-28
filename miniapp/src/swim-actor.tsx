import {useEffect,useRef} from "react";
import {motion} from "./swim-motion";
import {drawings} from "./sea-art";
import {loadSprite} from "./sprite-image";
import {drawCharm} from "./fish-charm";
import worlds from "../../app/worlds.json";
import {growth} from "./fish-growth";

export function SwimActor({id,age,gem}:{id:number;age:number;gem:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!,ctx=canvas.getContext("2d")!,host=canvas.parentElement!;
  const sample=motion(host.parentElement!),reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const {shape}=worlds.fish[id],stage=growth(Math.min(age,6));
  const upright=shape==="pony",ray=shape==="ray";
  const rhythm=({ray:.62,pony:.72,angel:.55,seal:.85,walrus:.48,lion:1.1,eel:1.35,whale:.52,neon:1.6} as Record<string,number>)[shape]??1;
  let closed=false,frame=0,last=-100;
  void loadSprite(drawings[id]).then(image=>{
   function draw(now:number){
    if(closed)return;
    frame=requestAnimationFrame(draw);
    if(document.hidden||now-last<42||reduce.matches&&last>=0)return;
    last=now;
    const t=reduce.matches?0:now/1000,[x,y,z,turn]=sample(t);
    const rest=host.parentElement?.dataset.effect==="sleep",phase=t*(rest?1.4:stage.tempo*rhythm);
    const yaw=Math.cos(turn);
    host.style.transform="translate("+x*24+"%,"+(-y*24)+"%) rotate("+(-z)+"rad) scaleX("+(Math.sign(yaw)*(.23+.77*Math.abs(yaw)))+")";
    ctx.clearRect(0,0,544,544);
    const sx=age%4*512,sy=Math.floor(age/4)*512;
    // Seahorses flex below the neck; rays fold both wings toward the midline.
    if(age===7||reduce.matches)ctx.drawImage(image,sx,sy,512,512,16,16,512,512);
    else for(let i=0;i<512;i+=8){
      const u=(i-256)/stage.size;
      const flex=Math.min(1,Math.max(0,(upright?u:-u)/232));
      const wave=Math.sin(phase-flex*2.4)*stage.size;
      const offset=Math.round(flex*flex*wave*(shape==="eel"?30:16));
      if(upright)ctx.drawImage(image,sx,sy+i,512,8,16+offset,16+i,512,8);
      else if(ray){
       const fold=Math.round((.35+.65*flex)*(1+wave)*25);
       ctx.drawImage(image,sx+i,sy,8,512,16+i,16+fold,8,512-2*fold);
      }else ctx.drawImage(image,sx+i,sy,8,512,16+i,16+offset,8,512);
    }
    if(gem>=0){ctx.save();ctx.scale(2,2);drawCharm(ctx,id,age,gem);ctx.restore()}
   }
   draw(performance.now())
  });
  return ()=>{closed=true;cancelAnimationFrame(frame)}
 },[id,age,gem]);
 return <div className="sea-swim" style={{animation:"none"}}><canvas className="ocean-pet" width="544" height="544" ref={ref}/></div>
}
