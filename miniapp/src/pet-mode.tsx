import {useSyncExternalStore} from "react";

const key="brezel.pet.dimension";
let enabled=false,failed=false;
try {enabled=localStorage.getItem(key)==="3"} catch {/* Private browsing */}
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
function update(value:boolean,error=false){
  enabled=value;
  failed=error;
  if(!error)try{localStorage.setItem(key,value?"3":"2");}catch{/* Session only */}
  listeners.forEach(fn=>fn());
}
export function fallbackToSprites(){update(false,true);}
export function usePet3D(){return useSyncExternalStore(subscribe,()=>enabled);}
export function PetMode(){
  const active=usePet3D();
  const unavailable=useSyncExternalStore(subscribe,()=>failed);
  return <div className="pet-mode">
    <button type="button" role="switch" aria-label="Питомцы в 3D" aria-checked={active} onClick={()=>update(!active)}>
      <span>2D</span><span>3D</span>
    </button>
    {unavailable&&<small role="status">3D недоступно. Включён режим 2D.</small>}
  </div>;
}
