import {Badge,rarity,TierFilter} from "./rarity";
import {useEffect,useRef,useState} from "react";
import {balloonHorse,billionaire,careRecoveryHint,collection,goalHint,ordinaryEggGoal,ordinaryPetCount,petEggRequirement,practiceStatus,rareGoals,rarePetId} from "./catalog";
import {AlbumGoals} from "./adventure";
import {AtlasImage,EggVisual} from "./egg-visual";
import {goalCounts} from "./game-client";
import type {Snapshot,useGame} from "./game-client";
import {lifeIndex,stageName} from "./growth";
import {HorseArt} from "./horse-art";
import {adultGoals} from "./pet-collection";
import {destinations,locationGoal,LocationArt,placeUnlocked} from "./places";
import collectionPlaces from "../art/collection-places.webp";

import {blanketProgress,paintBlanket} from "./blankets";
import {winter} from "./winter";
import {SantaHatPreview} from "./santa-art";
import {collectionPetOrigin,wheelEggOrigin,wheelLocationOrigin,wheelUnlockHint,wonWheelPet} from "./wheel";

export type CollectionTab="places"|"pets"|"blankets";
type Props={
  data:Snapshot;tab:CollectionTab;setTab:(tab:CollectionTab)=>void;opening:number|null;
  hatch:(id:number)=>void;preview:(id:number)=>void;apply:ReturnType<typeof useGame>["apply"];
};
const places=[...destinations.map((place,index)=>({place,index}))].sort((a,b)=>a.place[1]-b.place[1]);
const placeAtlas={url:collectionPlaces,width:1152,height:756,
  cells:Array.from({length:53},(_,i)=>[i%8*144,Math.floor(i/8)*108,144,108] as const)};

export function BlanketPreview({id}:{id:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=canvas.current?.getContext("2d");
    if(!ctx)return;
    ctx.clearRect(0,0,200,128);
    paintBlanket(ctx,id,2,2,196,124);
  },[id]);
  return id===winter.hat?<SantaHatPreview/>:<canvas ref={canvas} width={200} height={128} aria-hidden="true"/>;
}

export function CollectionPane({data,tab,setTab,opening,hatch,preview,apply}:Props) {
  const [tier,setTier]=useState(-1);
  const match=(id:string|number)=>tier<0||rarity(tab,id)===tier;
  const [pending,setPending]=useState<string|null>(null);
  const {game,study}=data;
  const {active,owned,eggs}=game;
  const placeAvailable=(index:number)=>placeUnlocked(index,data)||game.wheelLocations?.includes(index);
  const visiblePlaces=places.filter(({index})=>placeAvailable(index));
  const lockedPlaces=places.filter(({index})=>!placeAvailable(index));
  const prizes=Object.values(game.wheelSpins??{});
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
    return <div className="collection-grid">{entries.filter(({index})=>match(index)).map(({place,index})=>{
      const [name,need,region]=place;
      const goal=locationGoal(index);
      const selected=game.location===index;
      const won=game.wheelLocations?.includes(index);
      const caption=selected?"Текущий фон":locked?(goal?.wheel?wheelUnlockHint:
        goal?.label??(study.completed>=need?"После вылупления":`${need} уроков`)):region;
      return <article className="collection-tile" key={index} aria-disabled={locked||undefined} data-selected={selected}>
        <span className="collection-image location-thumb">{locked?<span className="secret-location-mark" aria-hidden="true">?</span>:placeAtlas.cells[index]
          ?<AtlasImage atlas={placeAtlas} index={index} eager/>:<LocationArt place={place} thumbnail/>}</span>
        <span className="tile-copy"><strong>{locked&&goal?.secret?"Секретная локация":name}</strong><Badge level={rarity(tab,index)}/><small>{caption}</small>
          {!locked&&goal?.wheel&&<small>Секретная локация</small>}
          {locked&&index<59&&index>0&&!goal?.secret&&<small>{wheelUnlockHint}</small>}
          {locked&&goal?.practice&&<small>{practiceStatus(study.practice,goal.practice).join(" · ")}</small>}
          {locked&&goal?.metric&&<small>{game[goal.metric]??0}/{goal.target}</small>}
          {!locked&&<small className="collection-origin"><b>Как получено</b>
            <span>{index===69?goal?.label:won?wheelLocationOrigin:goal?.label??(need===0?"Стартовая локация":`За прохождение ${need} уроков`)}</span>
          </small>}
        </span>
        {!locked&&!selected&&active!==null&&<button className="soft-action collection-action" aria-label={`Выбрать фон: ${name}`} disabled={pending!==null}
          onClick={()=>void select("place:"+index,{op:"selectLocation",location:index})}>{pending==="place:"+index?"Выбираем…":"Выбрать фон"}</button>}
      </article>;
    })}</div>;
  }
  function outfitCards(items:typeof outfits){
    return <div className="collection-grid">{items.filter(item=>match(item.id)).map(item=><article key={item.id}
        className="collection-tile blanket-tile" aria-disabled={!item.unlocked||undefined} data-selected={worn===item.id}>
        <span className="collection-image blanket-image">{!item.unlocked
          ?<span className="secret-mark" aria-hidden="true">?</span>:<BlanketPreview id={item.id}/>}</span>
        <div className="tile-copy"><strong>{item.secret&&!item.unlocked?"Секретная попона":item.name}</strong><Badge level={rarity(tab,item.id)}/>
          {(!item.secret||item.unlocked)&&item.inspiration&&<small>Вдохновение — {item.inspiration}</small>}
          {item.unlocked?<small className="collection-origin"><b>Как получено</b><span>{prizes.some(prize=>prize.kind==="blanket"&&prize.item===item.id)?"Приз колеса фортуны":item.label}</span></small>:<small>{item.label}</small>}
          {!item.unlocked&&item.metric==="careRecoveries"&&<small>{careRecoveryHint}</small>}
          {!item.unlocked&&item.metric!=="shop"&&<div className="blanket-progress">
            <progress value={item.current} max={item.target} aria-label={item.minLessons?"Зачёты без ошибок":item.label}/>
            <small>{item.current}/{item.target}{item.minLessons?" зачётов":""}</small>
          </div>}
          {!item.unlocked&&item.minLessons!==undefined&&<div className="blanket-progress">
            <progress value={study.completed} max={item.minLessons} aria-label="Пройдено уроков"/>
            <small>{Math.min(study.completed,item.minLessons)}/{item.minLessons} уроков</small>
          </div>}
        </div>
        {worn===item.id?<span className="collection-active">На питомце</span>:
          item.unlocked&&active!==null?<button className="soft-action collection-action" aria-label={`Надеть: ${item.name}`}
            disabled={pending!==null} onClick={()=>void select("skin:"+item.id,{op:"selectSkin",skin:item.id})}>
            {pending==="skin:"+item.id?"Надеваем…":"Надеть"}</button>:
          <span className="blanket-status">{item.unlocked?"Открыта":"Закрыта"}</span>}
      </article>)}</div>;
  }
  return <section className="page-panel collection-pane">
    <div className="collection-toolbar">
      <div className="segmented" aria-label="Раздел коллекции">
        <button aria-pressed={tab==="places"} onClick={()=>setTab("places")}>Локации <small>{visiblePlaces.length}/{places.length}</small></button>
        <button aria-pressed={tab==="pets"} onClick={()=>setTab("pets")}>Питомцы <small>{owned.length}/{collection.length}</small></button>
        <button aria-pressed={tab==="blankets"} onClick={()=>setTab("blankets")}>Наряды <small>{unlocked.length}/{outfits.length}</small></button>
      </div>
    </div>
    <TierFilter value={tier} set={setTier}/>
    {tab==="places"?<>
      <section className="egg-shelf"><h3>Открытые локации</h3>{placeCards(visiblePlaces,false)}</section>
      {lockedPlaces.length>0&&<details className="collection-locked"><summary>Закрытые локации <small>{lockedPlaces.length}</small></summary>{placeCards(lockedPlaces,true)}</details>}
    </>:tab==="blankets"?<section className="egg-shelf blanket-shelf">
      <h3>Попоны и колпаки</h3>
      {active===null?<p>Вылупи питомца, чтобы примерить наряд.</p>:<>
        <p>Примеряет {collection[active].name.split(" · ")[0]}</p>
        {worn!=="classic"&&<button className="soft-action" disabled={pending!==null}
          onClick={()=>void select("skin:classic",{op:"selectSkin",skin:"classic"})}>Снять наряд</button>}
      </>}
      {unlocked.some(item=>match(item.id))&&outfitCards(unlocked)}
      {locked.some(item=>match(item.id))&&<details className="collection-locked"><summary>Закрытые наряды <small>{locked.filter(item=>match(item.id)).length}</small></summary>{outfitCards(locked)}</details>}
    </section>:<>
      {eggs.length>0&&<section className="egg-shelf"><h3>Готовы к вылуплению <span className="egg-count">{eggs.length}</span></h3><div className="collection-grid">
        {eggs.filter(match).map(id=>{
          const won=wonWheelPet(game,id);
          const eggName=`Яйцо «${collection[id].name}»`;
          return <button className="collection-tile" key={id} disabled={opening!==null} onClick={()=>hatch(id)}
            aria-label={won?`Открыть яйцо: ${collection[id].name}`:undefined}>
            <span className="collection-image pet-image"><EggVisual index={id} opening={opening===id} eager/></span>
            <span className="tile-copy">
              <strong>{opening===id?"Скорлупа трещит…":won?eggName:"Открыть яйцо"}</strong><Badge level={rarity(tab,id)}/>
              {(id===billionaire.id||id===balloonHorse.id)&&<small>{eggName} · {petEggRequirement(id)}</small>}
              {won&&<small className="collection-origin"><b>Как получено</b><span>{wheelEggOrigin}</span></small>}
              {won&&opening!==id&&<small>Открыть яйцо ↗</small>}
            </span>
          </button>;
        })}
      </div></section>}
      <AlbumGoals goals={lockedPets.filter(({id})=>id<ordinaryPetCount&&match(id)).slice(0,3).map(({id})=>({
        id,description:petEggRequirement(id),care:study.completed>=ordinaryEggGoal(id).lessons,
        art:<HorseArt index={id} stage={2} thumbnail/>
      }))}/>
      {owned.length>0&&<section className="egg-shelf"><h3>Открытые питомцы</h3><div className="collection-grid">
        {owned.filter(match).sort((a,b)=>Number(b===active)-Number(a===active)).map(id=>{
          const selected=active===id;
          const stage=lifeIndex(game.growth?.[id]??0);
          const name=collection[id].name;
          return <article className="collection-tile" data-selected={selected} key={id}>
            <button className="collection-preview" aria-label={`Стадии роста: ${name}`} onClick={()=>preview(id)}>
              <span className="collection-image pet-image"><HorseArt index={id} stage={stage} thumbnail/></span>
              <span className="tile-copy"><strong>{name}</strong><Badge level={rarity(tab,id)}/><small>{stageName(id,stage)} · Стадии ↗</small>
                {collection[id].special==="voxel-horse"&&<small>Секретная лошадь</small>}
                <small className="collection-origin"><b>Как получено</b><span>{collectionPetOrigin(game,id)}</span></small>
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
        <div className="collection-grid">{lockedPets.filter(({id})=>match(id)).map(({entry,id})=>{
          const secret=entry.hidden||entry.special==="secret";
          const goalIndex=rareGoals.findIndex((goal,i)=>rarePetId(goal,i)===id);
          const goal=goalIndex>=0?rareGoals[goalIndex]:undefined;
          const hint=goal?goalHint(goal):undefined;
          const count=goal&&!goal.wheel?goalCounts(game,study)[goalIndex]??0:0;
          return <article className="collection-tile" key={id} aria-disabled="true">
            <span className="collection-image pet-image"><span className="secret-mark">?</span></span>
            <span className="tile-copy"><strong>{entry.special==="voxel-horse"?"Секретная лошадь":secret?"Секретный питомец":entry.name}</strong><Badge level={rarity(tab,id)}/>
              <small>{entry.special==="voxel-horse"?wheelUnlockHint:petEggRequirement(id)}</small>
              {goal&&!goal.wheel&&id!==balloonHorse.id&&<div className="blanket-progress">
                <progress value={Math.min(count,goal.target)} max={goal.target} aria-label={petEggRequirement(id)}/>
                <small>{Math.min(count,goal.target)}/{goal.target}{goal.metric==="careRecoveries"?" возвратов":""}</small>
              </div>}
              {goal?.practice&&<small>{practiceStatus(study.practice,goal.practice).join(" · ")}</small>}
              {hint&&<small>{hint}</small>}
              {id===billionaire.id&&<small>{game.wallet?.lifetime??0} / {billionaire.target} BC · Покупки не уменьшают прогресс</small>}
              {id===balloonHorse.id&&<div className="blanket-progress">
                <progress value={Math.min(game.dailyTasksDone??0,balloonHorse.target)} max={balloonHorse.target} aria-label={petEggRequirement(id)}/>
                <small>{Math.min(game.dailyTasksDone??0,balloonHorse.target)}/{balloonHorse.target} заданий в Land</small>
              </div>}
              {id<ordinaryPetCount&&<small>{wheelUnlockHint}</small>}
            </span>
          </article>;
        })}</div>
      </details>}
    </>}
  </section>;
}
