import {useEffect,useRef,useState} from "react";
import {collection,petEggRequirement,petUnlockDescription,practiceStatus} from "./catalog";
import {AtlasImage,EggVisual} from "./egg-visual";
import type {Snapshot,useGame} from "./game-client";
import {lifeIndex,stageName} from "./growth";
import {HorseArt} from "./horse-art";
import {adultGoals} from "./pet-collection";
import {destinations,locationGoal,LocationArt,placeUnlocked} from "./places";
import collectionPlaces from "../art/collection-places.webp";

import {blanketProgress,paintBlanket} from "./blankets";

export type CollectionTab="places"|"pets"|"blankets";
type Props={
  data:Snapshot;tab:CollectionTab;setTab:(tab:CollectionTab)=>void;opening:number|null;
  hatch:(id:number)=>void;preview:(id:number)=>void;apply:ReturnType<typeof useGame>["apply"];
};
const places=[...destinations.map((place,index)=>({place,index}))].sort((a,b)=>a.place[1]-b.place[1]);
const placeAtlas={url:collectionPlaces,width:1152,height:756,
  cells:Array.from({length:53},(_,i)=>[i%8*144,Math.floor(i/8)*108,144,108] as const)};

function BlanketPreview({id}:{id:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=canvas.current?.getContext("2d");
    if(!ctx)return;
    ctx.clearRect(0,0,200,128);
    paintBlanket(ctx,id,2,2,196,124);
  },[id]);
  return <canvas ref={canvas} width={200} height={128} aria-hidden="true"/>;
}

export function CollectionPane({data,tab,setTab,opening,hatch,preview,apply}:Props) {
  const [pending,setPending]=useState<string|null>(null);
  const {game,study}=data;
  const {active,owned,eggs}=game;
  const visiblePlaces=places.filter(({index})=>placeUnlocked(index,data));
  const lockedPlaces=places.filter(({index})=>!placeUnlocked(index,data));
  const lockedPets=collection.map((entry,id)=>({entry,id})).filter(({id})=>!owned.includes(id)&&!eggs.includes(id));
  const outfits=blanketProgress(game,study);
  const unlocked=outfits.filter(outfit=>outfit.unlocked);
  const locked=outfits.filter(outfit=>!outfit.unlocked);
  const worn=active===null?null:game.skins[active]??"classic";
  async function select(key:string,operation:Parameters<Props["apply"]>[0]) {
    if(pending!==null)return;
    setPending(key);
    try{await apply(operation);}
    finally{setPending(null);}
  }
  function placeCards(entries:typeof places,locked:boolean) {
    return <div className="collection-grid">{entries.map(({place,index})=>{
      const [name,need,region]=place;
      const goal=locationGoal(index);
      const selected=game.location===index;
      const caption=selected?"Текущий фон":locked?(goal?.label??(study.completed>=need?"После вылупления":`${need} уроков`)):region;
      return <article className="collection-tile" key={name} aria-disabled={locked||undefined} data-selected={selected}>
        <span className="collection-image location-thumb">{placeAtlas.cells[index]
          ?<AtlasImage atlas={placeAtlas} index={index} eager/>:<LocationArt place={place} thumbnail/>}</span>
        <span className="tile-copy"><strong>{name}</strong><small>{caption}</small>
          {locked&&goal&&<small>{practiceStatus(study.practice,goal.practice).join(" · ")}</small>}
          {!locked&&<small className="collection-origin"><b>Как получено</b>
            <span>{goal?.label??(need===0?"Стартовая локация":`За прохождение ${need} уроков`)}</span>
          </small>}
        </span>
        {!locked&&!selected&&<button className="soft-action collection-action" aria-label={`Выбрать фон: ${name}`} disabled={pending!==null}
          onClick={()=>void select("place:"+index,{op:"selectLocation",location:index})}>{pending==="place:"+index?"Выбираем…":"Выбрать фон"}</button>}
      </article>;
    })}</div>;
  }
  return <section className="page-panel collection-pane">
    <div className="collection-toolbar">
      <div className="segmented" aria-label="Раздел коллекции">
        <button aria-pressed={tab==="places"} onClick={()=>setTab("places")}>Локации <small>{visiblePlaces.length}/{places.length}</small></button>
        <button aria-pressed={tab==="pets"} onClick={()=>setTab("pets")}>Питомцы <small>{owned.length}/{collection.length}</small></button>
        <button aria-pressed={tab==="blankets"} onClick={()=>setTab("blankets")}>Попоны <small>{unlocked.length}/{outfits.length}</small></button>
      </div>
    </div>
    {tab==="places"?<>
      <section className="egg-shelf"><h3>Открытые локации</h3>{placeCards(visiblePlaces,false)}</section>
      {lockedPlaces.length>0&&<details className="collection-locked"><summary>Закрытые локации <small>{lockedPlaces.length}</small></summary>{placeCards(lockedPlaces,true)}</details>}
    </>:tab==="blankets"?<section className="egg-shelf blanket-shelf">
      <h3>Попоны</h3>
      {active===null?<p>Вылупи питомца, чтобы примерить попону.</p>:<>
        <p>Примеряет {collection[active].name.split(" · ")[0]}</p>
        {worn!=="classic"&&<button className="soft-action" disabled={pending!==null}
          onClick={()=>void select("skin:classic",{op:"selectSkin",skin:"classic"})}>Снять попону</button>}
      </>}
      <div className="collection-grid">{[...unlocked,...locked].map(item=><article key={item.id}
        className="collection-tile blanket-tile" aria-disabled={!item.unlocked||undefined} data-selected={worn===item.id}>
        <span className="collection-image blanket-image">{item.secret&&!item.unlocked
          ?<span className="secret-mark" aria-hidden="true">?</span>:<BlanketPreview id={item.id}/>}</span>
        <div className="tile-copy"><strong>{item.secret&&!item.unlocked?"Секретная попона":item.name}</strong>
          {item.inspiration&&<small>Вдохновение — {item.inspiration}</small>}
          {item.unlocked?<small className="collection-origin"><b>Как получено</b><span>{item.label}</span></small>:<small>{item.label}</small>}
          {!item.unlocked&&<div className="blanket-progress">
            <progress value={item.current} max={item.target} aria-label={item.minLessons?"Зачёты без ошибок":item.label}/>
            <small>{item.current}/{item.target}{item.minLessons?" зачётов":""}</small>
          </div>}
          {!item.unlocked&&item.minLessons!==undefined&&<div className="blanket-progress">
            <progress value={study.completed} max={item.minLessons} aria-label="Пройдено уроков"/>
            <small>{Math.min(study.completed,item.minLessons)}/{item.minLessons} уроков</small>
          </div>}
        </div>
        {worn===item.id?<span className="collection-active">На питомце</span>:
          item.unlocked&&active!==null?<button className="soft-action collection-action" aria-label={`Надеть попону: ${item.name}`}
            disabled={pending!==null} onClick={()=>void select("skin:"+item.id,{op:"selectSkin",skin:item.id})}>
            {pending==="skin:"+item.id?"Надеваем…":"Надеть"}</button>:
          <span className="blanket-status">{item.unlocked?"Открыта":"Закрыта"}</span>}
      </article>)}</div>
    </section>:<>
      {eggs.length>0&&<section className="egg-shelf"><h3>Готовы к вылуплению <span className="egg-count">{eggs.length}</span></h3><div className="collection-grid">
        {eggs.map(id=><button className="collection-tile" key={id} disabled={opening!==null} onClick={()=>hatch(id)}>
          <span className="collection-image pet-image"><EggVisual index={id} opening={opening===id} eager/></span>
          <span className="tile-copy"><strong>{opening===id?"Скорлупа трещит…":"Открыть яйцо"}</strong></span>
        </button>)}
      </div></section>}
      {owned.length>0&&<section className="egg-shelf"><h3>Открытые питомцы</h3><div className="collection-grid">
        {[...owned].sort((a,b)=>Number(b===active)-Number(a===active)).map(id=>{
          const selected=active===id;
          const stage=lifeIndex(game.growth?.[id]??0);
          const name=collection[id].name;
          return <article className="collection-tile" data-selected={selected} key={id}>
            <button className="collection-preview" aria-label={`Стадии роста: ${name}`} onClick={()=>preview(id)}>
              <span className="collection-image pet-image"><HorseArt index={id} stage={stage} thumbnail/></span>
              <span className="tile-copy"><strong>{name}</strong><small>{stageName(id,stage)} · Стадии ↗</small>
                <small className="collection-origin"><b>Как получено</b><span>{petUnlockDescription(id,owned[0])}</span></small>
                {adultGoals.filter(([key,target])=>(game.mastery?.[id]?.[key]??0)>=target).map(([key,,title])=><small key={key}>{title}</small>)}
              </span>
            </button>
            {selected?<span className="collection-active">Сейчас во дворе</span>:
              <button className="soft-action collection-action" aria-label={`Выбрать питомца: ${name}`} disabled={pending!==null}
                onClick={()=>void select("pet:"+id,{op:"selectPet",pet:id})}>{pending==="pet:"+id?"Выбираем…":"Выбрать"}</button>}
          </article>;
        })}
      </div></section>}
      {lockedPets.length>0&&<details className="collection-locked">
        <summary>Закрытые питомцы <small>{lockedPets.length}</small></summary>
        <div className="collection-grid">{lockedPets.map(({entry,id})=>{
          const secret=entry.hidden||entry.special==="secret";
          return <article className="collection-tile" key={id} aria-disabled="true">
            <span className="collection-image pet-image">{secret?<span className="secret-mark">?</span>:<HorseArt index={id} stage={6} thumbnail/>}</span>
            <span className="tile-copy"><strong>{secret?"Секретный питомец":entry.name}</strong><small>{petEggRequirement(id)}</small></span>
          </article>;
        })}</div>
      </details>}
    </>}
  </section>;
}
