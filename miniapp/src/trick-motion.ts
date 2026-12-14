import type {Trick} from "./game-client";
import type {PetAction} from "./pet-actions";

// Each beat combines an articulated pose, travel, elevation, tilt and a turn.
type Beat=[PetAction,number?,number?,number?,number?];
const up:Beat=["proud",0,0,-6], land:Beat=["stretch"], turn:Beat=["trot",0,0,0,1];
const routines:Record<Trick,Beat[]>={
  nod:[up,["nod",0,0,9],up,["nod",0,0,12],["content"]],
  sidestep:[["sidestep",-10],["paw",-10],["sidestep",10],["paw",10],["proud"]],
  salute:[["perk"],["paw",0,0,-9],["paw",0,0,-12],["nod"],up],
  bow:[up,["stretch",0,0,7],["graze",0,0,12],["graze",0,0,12],["nod"],up],
  prance:[["prance",-6,4,-5],["paw",-8],["prance",6,4,5],["paw",8],["happy",0,6],land],
  hop:[land,["happy",0,13,-8],land,["shake"],up],
  march:[["paw",-9,0,-8],["walk",-5],["paw",0,0,-10],["walk",5],["paw",9,0,-12],["trot"],up],
  pivot:[["paw"],turn,turn,turn,turn,["paw"],up],
  rock:[["stretch",3,0,9],["paw",-3,0,-11],["stretch",3,0,10],["paw",-3,0,-15],["nod"],up],
  leap:[["trot",-9],land,["victory",1,15,-9],["gallop",9,10,7],["stretch",10],["sidestep"],up],
  duet:[land,["happy",-9,11,-8],["stretch",-9],["victory",8,15,7],["stretch",8],["sidestep"],up],
  waltz:[["prance",-9,3,-4],["paw",-9],turn,turn,turn,["prance",9,3,4],["paw",9],["nod"]],
  storm:[["shake"],turn,turn,["prance",0,5],turn,turn,["happy",0,10],land],
  comet:[["gallop",-10],["stretch",-9],["happy",-3,12,-7,1],["prance",4,15,0,1],["trot",10,8,7,1],["stretch",10],["sidestep"],up],
  finale:[["paw",-6],["prance",0,5],turn,turn,turn,land,["victory",0,14,-7],land,["graze",0,0,10],up],
};
export function performRoutine(id:Trick,actor:HTMLElement,pose:(p:PetAction)=>void,finish:()=>void){
  const beats=routines[id], canvas=actor.querySelector("canvas")!;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const direction=actor.dataset.face==="left"?-1:1;
  const start=performance.now(), duration=760;
  let previous=-1,frame=0;
  function tick(now:number){
    const time=Math.max(0,(now-start)/duration),i=Math.floor(time);
    if(i>beats.length){finish();return;}
    const [action,x=0,y=0,tilt=0,spin]=beats[i]??["proud"];
    if(i!==previous){pose(action);previous=i;}
    const [,a=0,b=0,c=0]=beats[i-1]??[];
    const f=time-i,e=f*f*(3-2*f);
    const mix=(v:number,w:number)=>v+(w-v)*e;
    if(!reduced){
      canvas.style.translate=direction*mix(a,x)+"% "+(-mix(b,y))+"%";
      canvas.style.rotate=direction*mix(c,tilt)+"deg";
      let yaw=0;
      if(spin){
        let first=i,last=i;
        while(beats[first-1]?.[4])first--;
        while(beats[last+1]?.[4])last++;
        yaw=2*Math.PI*(time-first)/(last-first+1);
      }
      canvas.dataset.yaw=String(yaw);
      if(canvas.dataset.art!=="3d")canvas.style.scale=Math.cos(yaw)+" 1";
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>{
    cancelAnimationFrame(frame);
    for(const key of ["translate","rotate","scale"])canvas.style.removeProperty(key);
    delete canvas.dataset.yaw;
  };
}
