import {PetMode} from "./pet-mode";
import {useState,type CSSProperties} from "react";
import {ages} from "./age-art";
import {collection} from "./catalog";
import {EggVisual} from "./egg-visual";
import {stageName,stages} from "./growth";
import {petActions,type PetAction} from "./pet-actions";
import {HorseMotion} from "./motion";
import {blankets} from "./blankets";
import {destinations,locationGround,YardLocation} from "./places";

const groups = {
  "Движение":["look","walk","trot","gallop","prance","sidestep","call","play"],
  "Уход и отдых":["eat","graze","drink","pet","groom","stretch","scratch","rest","nap","roll","poop","clean"],
  "Мимика и реакции":["sniff","nuzzle","shake","ears","tail","perk","curious","nod","blink","yawn","lick","talk","giggle","startle","happy","sad","worry","paw","victory","content","bashful","impatient","drowsy","proud","eager"],
} as const satisfies Record<string,readonly PetAction[]>;
export function AgePreview({rewards=false}:{rewards?:boolean}){
  const [pet,setPet]=useState(rewards?collection.length-1:2);
  const [stage,setStage]=useState(0);
  const [action,setAction]=useState("look");
  const [playback,setPlayback]=useState(1);
  const [location,setLocation]=useState(rewards?destinations.length-1:0);
  const [showJoints,setShowJoints]=useState(false);
  const [skin,setSkin]=useState("classic");
  const place=destinations[location];
  const [left,right,ground]=locationGround(place);
  return <main className="preview-review">
    <header><strong>Brezel</strong><h1>{rewards?"Новые питомцы и локации":"Взросление питомцев"}</h1><PetMode/></header>
    <label>Питомец<select value={pet} onChange={event=>setPet(Number(event.currentTarget.value))}>{collection.map((entry,id)=>(!rewards||id>=52)&&<option key={id} value={id}>{entry.name}{ages[id]?"":" · эскиз ожидается"}</option>)}</select></label>
    <label>Локация<select value={location} onChange={event=>setLocation(Number(event.currentTarget.value))}>{destinations.map(([name],id)=>(!rewards||id===0||id>=53)&&<option key={id} value={id}>{name}</option>)}</select></label>
    <section className="review-stage" style={{"--ground-y":ground+"%","--origin-x":(left+right)/2+"%"} as CSSProperties}>
      <YardLocation place={place}/>
      <div className="review-actor"><HorseMotion index={pet} action={action} growth={stage} skin={skin} playback={playback} showJoints={showJoints}/></div>
    </section>
    {rewards&&<section className="review-egg review-reward-egg"><EggVisual index={pet} opening={false} eager/><strong>Яйцо · {collection[pet]?.name}</strong></section>}
    <label>Действие<select value={action} onChange={event=>setAction(event.currentTarget.value)}>{Object.entries(groups).map(([label,actions])=><optgroup label={label} key={label}>{actions.map(id=><option key={id} value={id}>{petActions[id]}</option>)}</optgroup>)}</select></label>
    <label>Попона<select value={skin} onChange={event=>setSkin(event.currentTarget.value)}>
      <option value="classic">Без попоны</option>{blankets.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Скорость анимации<select value={playback} onChange={event=>setPlayback(Number(event.currentTarget.value))}>
      <option value={1}>Обычная</option><option value={.5}>Половина скорости</option><option value={.25}>Четверть скорости</option>
    </select></label>
    <button className="soft-action" type="button" aria-pressed={showJoints} onClick={()=>setShowJoints(value=>!value)}>Показать суставы</button>
    <div className="age-options">{stages.map(([count],i)=><button className="soft-action" key={count} aria-pressed={stage===i} onClick={()=>setStage(i)}><HorseMotion index={pet} action="look" growth={i} skin={skin}/>{stageName(pet,i)}</button>)}</div>
    {!rewards&&<div className="review-egg"><EggVisual index={pet} opening={false} eager/></div>}
    <a href="brezel-preview.html">Открыть макет игры</a>
  </main>;
}
