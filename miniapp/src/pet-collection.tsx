import {Badge,rarity,TierFilter} from "./rarity";
import {useRef,useState,type ReactNode} from "react";
import {collection} from "./catalog";
import {HorseMotion} from "./motion";
import {lifeIndex,stageName} from "./growth";

export const adultGoals=[
  ["lesson",6,"Наставник","Пройди с ним 6 уроков","Открывает помощь жеребятам"],
  ["review",6,"Хранитель слов","Пройди с ним 6 повторений","Значок в карточке"],
  ["exam",3,"Знаток немецкого","Сдай с ним 3 зачёта","Значок в карточке"],
] as const;

type Props={
  ocean?:{name:string;grade:number;render:(stage:number)=>ReactNode;stages:string[];next:string};
  id:number;origin:string;points:number;career:Record<string,number>;mentor:boolean;skin?:string;
  close:()=>void;activate:()=>Promise<void>;setMentor:()=>void;
};
export function PetCollectionPreview({ocean,id,origin,points,career,mentor,skin,close,activate,setMentor}:Props){
  const max=lifeIndex(points);
  const [stage,setStage]=useState(max);
  const [activating,setActivating]=useState(false);
  const startX=useRef<number|null>(null);
  const move=(direction:number)=>setStage(value=>Math.max(0,Math.min(max,value+direction)));
  return <div className="reward-layer"><section className="reward-card pet-showcase" role="dialog" aria-modal="true" aria-label="Стадии питомца">
    <div className="showcase-head"><strong>{ocean?.name??collection[id].name}</strong><button className="soft-action" onClick={close} aria-label="Закрыть стадии">×</button></div>
    <Badge level={ocean?.grade??rarity("pets",id)}/><div className="showcase-stage" onPointerDown={event=>{startX.current=event.clientX;}} onPointerUp={event=>{
      if(startX.current!==null&&Math.abs(event.clientX-startX.current)>32)move(event.clientX<startX.current?1:-1);
      startX.current=null;
    }}>
      {ocean?ocean.render(stage):<HorseMotion index={id} action={stage===max?"happy":"look"} growth={stage} skin={skin} frameInterval={50}/>}
    </div>
    <div className="showcase-arrows">
      <button className="soft-action" aria-label="Предыдущая стадия" disabled={stage===0} onClick={()=>move(-1)}>‹</button>
      <div aria-live="polite"><strong>{ocean?.stages[stage]??stageName(id,stage)}</strong><small>{stage+1} из {max+1} открытых</small></div>
      <button className="soft-action" aria-label="Следующая стадия" disabled={stage===max} onClick={()=>move(1)}>›</button>
    </div>
    <p className="breed-description">{ocean?.next??collection[id].description}</p>
    <p className="collection-origin"><b>Как получено</b><span>{origin}</span></p>
    {max===6&&<section className="adult-career">
      <h3>Цели взрослого питомца</h3>
      {adultGoals.map(([key,target,title,task,reward])=><div key={key}><strong>{ocean&&key==="exam"?"Знаток английского":title}</strong>
        <small>{Math.min(career[key]??0,target)}/{target} · {task}</small><small>{ocean?reward.replace("жеребятам","малышам"):reward}</small></div>)}
      {(career.lesson??0)>=6&&<button className="soft-action" aria-pressed={mentor} onClick={setMentor}>{mentor?"Снять роль наставника":"Назначить наставником"}</button>}
    </section>}
    <button className="primary-action" disabled={activating} onClick={async()=>{
      setActivating(true);
      try {await activate();}
      finally {setActivating(false);}
    }}>{activating?"Выбираем…":ocean?"Взять в аквариум":"Взять во двор"}</button>
  </section></div>;
}
