import {useState} from "react";
import {collection,lessonGate,ordinaryEggGoal,rareGoals} from "./catalog";
import {AtlasImage,EggVisual} from "./egg-visual";
import type {Snapshot,useGame} from "./game-client";
import {lifeIndex,stageName} from "./growth";
import {HorseArt} from "./horse-art";
import {adultGoals} from "./pet-collection";
import {destinations,LocationArt} from "./places";
import collectionPlaces from "../art/collection-places.webp";

export const skins=[["classic","Без попоны",0],["meadow","Луговая попона",18],["festival","Праздничная попона",72]] as const;
type Tab="places"|"pets";
type Props={
  data:Snapshot;tab:Tab;setTab:(tab:Tab)=>void;locationProgress:number;opening:number|null;
  hatch:(id:number)=>void;preview:(id:number)=>void;apply:ReturnType<typeof useGame>["apply"];
};
const places=[...destinations.map((place,index)=>({place,index}))].sort((a,b)=>a.place[1]-b.place[1]);
const placeAtlas={url:collectionPlaces,width:1152,height:756,
  cells:Array.from({length:53},(_,i)=>[i%8*144,Math.floor(i/8)*108,144,108] as const)};

export function CollectionPane({data,tab,setTab,locationProgress,opening,hatch,preview,apply}:Props) {
  const [pending,setPending]=useState<string|null>(null);
  const {game,study}=data;
  const {active,owned,eggs}=game;
  const visiblePlaces=places.filter(({place})=>locationProgress>=place[1]);
  const lockedPlaces=places.filter(({place})=>locationProgress<place[1]);
  const lockedPets=collection.map((entry,id)=>({entry,id})).filter(({id})=>!owned.includes(id)&&!eggs.includes(id));
  async function select(key:string,operation:Parameters<Props["apply"]>[0]) {
    if(pending!==null)return;
    setPending(key);
    try{await apply(operation);}
    finally{setPending(null);}
  }
  function placeCards(entries:typeof places,locked:boolean) {
    return <div className="collection-grid">{entries.map(({place,index})=>{
      const [name,need,region]=place;
      const selected=game.location===index;
      const caption=selected?"Текущий фон":locked?study.completed>=need?"После вылупления":`${need} уроков`:region;
      return <article className="collection-tile" key={name} aria-disabled={locked||undefined} data-selected={selected}>
        <span className="collection-image location-thumb">{placeAtlas.cells[index]
          ?<AtlasImage atlas={placeAtlas} index={index} eager/>:<LocationArt place={place} thumbnail/>}</span>
        <span className="tile-copy"><strong>{name}</strong><small>{caption}</small></span>
        {!locked&&!selected&&<button className="soft-action collection-action" aria-label={`Выбрать фон: ${name}`} disabled={pending!==null}
          onClick={()=>void select("place:"+index,{op:"selectLocation",location:index})}>{pending==="place:"+index?"Выбираем…":"Выбрать фон"}</button>}
      </article>;
    })}</div>;
  }
  return <section className="page-panel collection-pane">
    <div className="collection-toolbar">
      <div className="segmented" aria-label="Раздел коллекции">
        <button aria-pressed={tab==="places"} onClick={()=>setTab("places")}>Локации <small>{visiblePlaces.length}/{places.length}</small></button>
        <button aria-pressed={tab==="pets"} onClick={()=>setTab("pets")}>Персонажи <small>{owned.length}/{collection.length}</small></button>
      </div>
    </div>
    {tab==="places"?<>
      <section className="egg-shelf"><h3>Открытые локации</h3>{placeCards(visiblePlaces,false)}</section>
      {lockedPlaces.length>0&&<details className="collection-locked"><summary>Закрытые локации <small>{lockedPlaces.length}</small></summary>{placeCards(lockedPlaces,true)}</details>}
    </>:<>
      {owned.length>0&&<section className="egg-shelf"><h3>Открытые питомцы</h3><div className="collection-grid">
        {[...owned].sort((a,b)=>Number(b===active)-Number(a===active)).map(id=>{
          const selected=active===id;
          const stage=lifeIndex(game.growth?.[id]??0);
          const name=collection[id].name;
          return <article className="collection-tile" data-selected={selected} key={id}>
            <button className="collection-preview" aria-label={`Стадии роста: ${name}`} onClick={()=>preview(id)}>
              <span className="collection-image pet-image"><HorseArt index={id} stage={stage} thumbnail/></span>
              <span className="tile-copy"><strong>{name}</strong><small>{stageName(id,stage)} · Стадии ↗</small>
                {adultGoals.filter(([key,target])=>(game.mastery?.[id]?.[key]??0)>=target).map(([key,,title])=><small key={key}>{title}</small>)}
              </span>
            </button>
            {selected?<span className="collection-active">Сейчас во дворе</span>:
              <button className="soft-action collection-action" aria-label={`Выбрать питомца: ${name}`} disabled={pending!==null}
                onClick={()=>void select("pet:"+id,{op:"selectPet",pet:id})}>{pending==="pet:"+id?"Выбираем…":"Выбрать"}</button>}
          </article>;
        })}
      </div></section>}
      {eggs.length>0&&<section className="egg-shelf"><h3>Яйца · {eggs.length}</h3><div className="collection-grid">
        {eggs.map(id=><button className="collection-tile" key={id} disabled={opening!==null} onClick={()=>hatch(id)}>
          <span className="collection-image pet-image"><EggVisual index={id} opening={opening===id} eager/></span>
          <span className="tile-copy"><strong>{opening===id?"Скорлупа трещит…":"Открыть яйцо"}</strong></span>
        </button>)}
      </div></section>}
      {active!==null&&<details className="outfits"><summary>Попона питомца</summary>
        <div className="word-tray">{skins.map(([id,label,count])=>{
          const ready=(id==="festival"?study.levels.A1:study.completed)>=count;
          return <button className="soft-action" key={id} aria-pressed={(game.skins[active]??"classic")===id} disabled={!ready||pending!==null}
            onClick={()=>void select("skin:"+id,{op:"selectSkin",skin:id})}>{label}{ready?"":id==="festival"?" · завершить A1":` · ${count} уроков`}</button>;
        })}</div>
      </details>}
      {lockedPets.length>0&&<details className="collection-locked">
        <summary>Закрытые питомцы <small>{lockedPets.length}</small></summary>
        <div className="collection-grid">{lockedPets.map(({entry,id})=>{
          const secret=entry.hidden||entry.special==="secret";
          const goal=entry.special?rareGoals[id-30]:undefined;
          const gate=goal?lessonGate(goal):0;
          return <article className="collection-tile" key={id} aria-disabled="true">
            <span className="collection-image pet-image">{secret?<span className="secret-mark">?</span>:<HorseArt index={id} stage={6} thumbnail/>}</span>
            <span className="tile-copy"><strong>{secret?"Секретный питомец":entry.name}</strong><small>{goal?goal.label+(gate?" · "+gate+" уроков":""):ordinaryEggGoal(id).label}</small></span>
          </article>;
        })}</div>
      </details>}
    </>}
  </section>;
}
