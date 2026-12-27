import {useEffect,useRef} from "react";
import {motion} from "./swim-motion";
import {drawings} from "./sea-art";
import {loadSprite} from "./sprite-image";
import {drawCharm} from "./fish-charm";

export function SwimActor({id,age,gem}:{id:number;age:number;gem:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!,ctx=canvas.getContext("2d")!,host=canvas.parentElement!;
  const sample=motion(host.parentElement!),reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let closed=false,frame=0,last=-100;
  void loadSprite(drawings[id]).then(image=>{
   function draw(now:number){
    if(closed)return;
    frame=requestAnimationFrame(draw);
    if(document.hidden||now-last<42||reduce.matches&&last>=0)return;
    last=now;
    const t=reduce.matches?0:now/1000,[x,y,z,turn]=sample(t);
    const rest=host.parentElement?.dataset.effect==="sleep",speed=rest?1.4:6.7-age*.6;
    const yaw=Math.cos(turn);
    host.style.transform="translate("+x*24+"%,"+(-y*24)+"%) rotate("+(-z)+"rad) scaleX("+(Math.sign(yaw)*(.23+.77*Math.abs(yaw)))+")";
    ctx.clearRect(0,0,544,544);
    // Keep the head still. The stroke travels from the base to the edge of the tail.
    for(let i=0;i<512;i+=8){
      const u=i/2,offset=reduce.matches?0:Math.pow(Math.max(0,1-u/119),2)*Math.sin(t*speed+u*.031)*16;
      ctx.drawImage(image,age%4*512+i,Math.floor(age/4)*512,8,512,16+i,16+Math.round(offset),8,512);
    }
    if(gem>=0){ctx.save();ctx.scale(2,2);drawCharm(ctx,id,age,gem);ctx.restore()}
   }
   draw(performance.now())
  });
  return ()=>{closed=true;cancelAnimationFrame(frame)}
 },[id,age,gem]);
 return <div className="sea-swim" style={{animation:"none"}}><canvas className="ocean-pet" width="544" height="544" ref={ref}/></div>
}
