import {LearningProgress} from "./learning-progress";
import {AlbumGoals,Icon,Journey} from "./adventure";
import {useEffect,useRef,useState,type ReactNode,type CSSProperties} from "react";
import {PetCollectionPreview} from "./pet-collection";
import type {CollectionTab} from "./collection-pane";
import {fishLine,type FishMood} from "./fish-speech";
import {SwimActor} from "./swim-actor";
import cat from "../../app/worlds.json";
import activity from "../../app/yard_activities.json";
import {usePet3D,fallbackToSprites} from "./pet-mode";
import {type Apply,Fish,Reef,seascape,Charm,feeds,seaTier} from "./market";
import {winter,winterLabel} from "./winter";
import {type Food,type Sea,type Trick,type Snapshot,type CareAction,type Operation,defaultNeeds,foodRewards} from "./game-client";
import {Badge,TierFilter,byCost} from "./rarity";
import {lifeIndex,stages as thresholds} from "./growth";
import {playCue} from "./retro-audio";
import {English,level} from "./english";
import {YardTricks} from "./yard-tricks";

const stages=["Малыш","Первые заплывы","Исследователь","Подросток","Юный пловец","Почти взрослый","Взрослый"];
const tricks=Object.keys(activity.tricks) as Trick[];
const titles={feed:"Кормить",drink:"Напоить",clean:"Убрать",pet:"Гладить",play:"Играть",wash:"Умыть",groom:"Уход",walk:"Заплыв",checkup:"Осмотр",sleep:"Спать",wake:"Разбудить"};
const icons={feed:"🦐",drink:"💧",clean:"🧽",pet:"💗",play:"🏐",wash:"🫧",groom:"🪸",walk:"🌊",checkup:"🩺",sleep:"💤",wake:"☀️"};
const careSpeech:Record<Exclude<CareAction,"sleep">,FishMood>={
 feed:"snack",drink:"water",pet:"affection",play:"game",clean:"clean",wash:"wash",
 groom:"groom",walk:"walk",checkup:"checkup",wake:"wake"
};
const stats={satiety:"Сытость",mood:"Настроение",hydration:"Вода",energy:"Энергия",hygiene:"Чистота"};
const gemIndex=(id:string)=>id===winter.hat?30:id.startsWith("solid")?20+Number(id.slice(5)):+id;
const festive=(kind:string,i:number)=>kind==="pet"?i===winter.ocean.pet:kind==="place"?i===winter.ocean.place:i===30;
export const gemName=(id:string)=>id===winter.hat?winter.hatName:id.startsWith("solid")?cat.solids[+id.slice(5)].name:cat.gems[Number(id)];
export const grade=(kind:string,i:number)=>festive(kind,i)?byCost(winter.price/6):kind==="pet"&&i>=44?byCost(cat.fish[i].price!/6):kind==="place"&&i>=28?byCost((120+(i-28)*55)/6):kind==="skin"&&i>=20?byCost(cat.solids[i-20].price/6):seaTier(kind,i);
export function NewOcean({old,sea}:{old:Sea;sea:Sea}){
 const eggs=sea.eggs.filter(id=>!old.eggs.includes(id)),items=sea.blankets?.filter(id=>!old.blankets?.includes(id))??[];
 const places=cat.sea.flatMap((name,i)=>has(sea,i)&&!has(old,i)?[i]:[]);
 const hatched=sea.owned.filter(i=>!old.owned.includes(i));
 const gains=sea.owned.filter(i=>old.owned.includes(i)&&lifeIndex(sea.growth[i])>lifeIndex(old.growth[i]));
 return <>
 {[...eggs,...hatched,...gains].map(i=><p key={i}><Fish id={i} age={eggs.includes(i)?7:lifeIndex(sea.growth[i])}/>{eggs.includes(i)?"Яйцо · ":""}{cat.fish[i].name} <Badge level={grade("pet",i)}/>{gains.includes(i)&&stages[lifeIndex(sea.growth[i])]}</p>)}
 {items.map(i=><p key={i}>{gemName(i)} <Badge level={grade("skin",gemIndex(i))}/></p>)}
 {places.map(i=><p key={i}>{cat.sea[i]} <Badge level={grade("place",i)}/></p>)}
 </>
}
function has(sea:Sea,i:number){return i<28?i*3<=sea.done.length||sea.wheelLocations?.includes(i):sea.purchases?.includes(i)}
const portions={hay:"🌾",carrot:"🦐",apple:"🦞",oats:"🦠",brezel:"🥨"};
function Tank({sea,effect,trick,food,children}:{sea:Sea;children?:ReactNode;food?:Food;effect?:CareAction;trick?:Trick}){
 const id=sea.active,age=id!==null?lifeIndex(sea.growth[id]):7;
 const skin=id!==null?sea.skins[id]:undefined,depth=usePet3D(),host=useRef<HTMLDivElement>(null);
 const place=sea.location;
 const gem=skin&&skin!=="classic"?gemIndex(skin):-1;
 useEffect(()=>{
  if(!depth||id===null)return;
  let closed=false,dispose:(()=>void)|undefined;
  void import("./aquarium").then(({aquarium})=>{
   if(!closed&&host.current)dispose=aquarium(host.current,seascape(place),place,id,age,gem,fallbackToSprites);
  }).catch(fallbackToSprites);
  return ()=>{closed=true;dispose?.()};
 },[id,age,gem,depth,place]);
 return <div className="tank" data-polar={place===winter.ocean.place} data-effect={effect} data-routine={trick?tricks.indexOf(trick):undefined}>
  <Reef id={place}/>
  {depth&&id!==null?<div ref={host} className="sea-gl"/>:<SwimActor id={id??0} age={age} gem={gem}/>}
  {Array.from({length:11},(_,n)=><i key={n} style={{left:n*9+"%",animationDelay:-.821*n+"s"}}/>)}
  {(effect||trick)&&<div aria-hidden="true" key={trick??effect} className="sea-effects">
    {effect&&<span>{effect==="feed"&&food?portions[food]:effect==="clean"?"🧹":effect==="pet"?"🖐️":effect==="groom"?"🪥":icons[effect]}</span>}
    {Array.from({length:trick?22:9},(_,j)=><em key={j} style={{"--j":j,"--dx":Math.cos(j*2.39)*(60+j*3)+"px","--dy":Math.sin(j*2.39)*(50+j*3)+"px"} as CSSProperties}>
    {trick?["✦","✧","⋆"][j%3]:effect==="pet"?"♥":effect==="sleep"?"z":effect==="checkup"?"+":effect==="feed"?"•":effect==="clean"||effect==="groom"||effect==="wake"?"✦":"○"}</em>)}
  </div>}
  {id!==null&&sea.mess[id+":"+place]?.map((d,j)=><span className="weed" key={j} style={{left:d.x+"%"}}>🌿</span>)}
  {children}
  <label>{trick?activity.tricks[trick]:cat.sea[place]}</label>
 </div>
}
type Context={tab:CollectionTab;setTab:(tab:CollectionTab)=>void;data:Snapshot;apply:Apply;live:boolean;refresh:()=>void;go:(name:"Учебник"|"Домик"|"Коллекция")=>void;view:string;settings:ReactNode};
export function Ocean({tab,setTab,data,apply,live,refresh,go,view,settings}:Context){
 const sea=data.game.ocean!,id=sea.active,send=(action:Operation)=>apply({op:"ocean",action});
 const category=tab==="pets"?"pet":tab==="places"?"place":"skin",select=(key:string)=>setTab(key==="pet"?"pets":key==="place"?"places":"blankets");
 const [filter,setFilter]=useState(-1),[effect,react]=useState<CareAction>(),[trick,perform]=useState<Trick>(),[chat,talk]=useState(false);
 const [detail,show]=useState<{i:number;origin:string}>(),[pending,lock]=useState(false);
 const [ball,setBall]=useState<"ready"|"caught">();
 const [contact,touch]=useState(false);
 const [food,give]=useState<Food>();
 const careTimer=useRef<number>(0);
 useEffect(()=>{talk(false);show(undefined)},[view]);
 useEffect(()=>()=>clearTimeout(careTimer.current),[]);
 const more=useRef<HTMLDialogElement>(null);
 const menu=useRef<HTMLDialogElement>(null),timer=useRef<number>(0);
 const needs=id===null?defaultNeeds():sea.care[id]??defaultNeeds(),sleep=needs.sleepUntil>data.serverTime||(data.nightStartsAt??Infinity)<=data.serverTime&&data.serverTime<(data.nightEndsAt??0);
 const debris=sea.mess[id+":"+sea.location]?.length??0;
 const readyAt=id===null?0:sea.readyForMess[id];
 const dropping=useRef(false);
 useEffect(()=>{
   if(view!=="Домик"||id===null||sleep||effect||ball||chat||trick||pending||debris>=(live?8:3))return;
   const wait=Math.max(5000,((readyAt??data.serverTime)-data.serverTime)*1000);
   const alarm=window.setTimeout(()=>{
    if(document.hidden||dropping.current||document.querySelector("dialog[open],.yard-trick-dock[open]"))return;
    dropping.current=true;
    void send({op:"drop",x:14+Math.random()*70,y:87}).finally(()=>{dropping.current=false})
   },wait);
   return ()=>clearTimeout(alarm)
 },[view,id,sleep,effect,ball,chat,trick,pending,debris,readyAt,data.serverTime,sea.location]);
 const yard=sea.yard,age=lifeIndex(sea.growth[id??0]??0);
 const [speech,setSpeech]=useState<(ReturnType<typeof fishLine>&{mood:FishMood;translated:boolean})>();
 const speechAt=useRef(0);
 const mood:FishMood=data.careVisit?.ballPaused?"recovering":data.careVisit?.remaining?"lonely":
   debris>=3?"dirty":needs.hydration<=35?"thirsty":needs.satiety<=35?"hungry":
   needs.energy<=25?"tired":needs.mood<35?"lonely":needs.mood>=68?"happy":"curious";
 function say(mood:FishMood){
   speechAt.current=Date.now();
   setSpeech({...fishLine(mood),mood,translated:false});
 }
 useEffect(()=>{
   speechAt.current=0;
   setSpeech(undefined);
 },[id,view,chat]);
 useEffect(()=>{
   if(!speech)return;
   const timeout=window.setTimeout(()=>setSpeech(undefined),6500);
   return ()=>clearTimeout(timeout);
 },[speech]);
 useEffect(()=>{
   if(view!=="Домик"||id===null||sleep||chat||ball||trick)return;
   const greet=window.setTimeout(()=>{
     if(!document.hidden&&!speechAt.current)say(mood==="happy"||mood==="curious"?"hello":mood);
   },1000);
   const idle=window.setInterval(()=>{
     if(!document.hidden&&Date.now()-speechAt.current>=22000)say(mood);
   },6000);
   return ()=>{clearTimeout(greet);clearInterval(idle)};
 },[id,view,sleep,chat,ball,trick,mood]);
 function animation(t:Trick){say("trick");perform(t);clearTimeout(timer.current);timer.current=window.setTimeout(()=>perform(undefined),5500+activity.levels[t]*500)}
 useEffect(()=>{
   const interval=window.setInterval(()=>{
    if(!yard||sleep||document.hidden||view!=="Домик"||effect||trick||chat||ball||needs.energy<45||needs.mood<50||document.querySelector(".yard-trick-dock[open]"))return;
    const pool=tricks.filter(t=>yard.tricks[t].sessions>=3);
    if(pool.length)animation(pool[Math.floor(Math.random()*pool.length)]);
   },45000);
   return ()=>clearInterval(interval)
 },[yard,sleep,view,effect,trick,chat,ball]);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 async function act(action:CareAction,food?:Food){
   if(action!=="play")setBall(undefined);
   if(action==="feed"&&!food){menu.current?.showModal();return}
   if(pending)return;
   lock(true);menu.current?.close();
   try{
    if(!await send({op:"care",action,food})){setBall(undefined);return}
    if(action==="sleep")setSpeech(undefined);else say(careSpeech[action]);
    give(food);react(action);playCue(food?"feed":action==="sleep"?"sleep":"happy");
    clearTimeout(careTimer.current);careTimer.current=window.setTimeout(()=>{react(undefined);if(action==="play")setBall("caught")},2800);
   }finally{lock(false)}
 }
 if(view==="Учебник"||chat&&view==="Домик")return <>{chat&&<button className="soft-action" onClick={()=>talk(false)}>‹ Аквариум</button>}<English key={String(chat)} today={data.game.wallet!.day} balance={data.game.wallet?.coins??0} sea={sea} apply={apply} live={live} refresh={refresh} initial={chat?"chat":undefined}/></>;
 if(view==="Колесо")return <Pearls sea={sea} send={send}/>;
 if(view==="Прогресс"){
  const points=sea.growth[id??0]??0;
  return <section className="page-panel progress-page">
   <Journey/><LearningProgress/>
   <details className="travel-stats"><summary>Статистика курса · {sea.done.length}/96</summary>
   <div className="section-kicker">ТВОЙ КУРС · {level(sea.done.at(-1)??0)}</div><h2>{sea.done.length} из 96</h2>
   <progress value={sea.done.length} max={96} aria-label="Прогресс курса"/>
   <div className="level-strip">{["B1","B2","C1"].map((n,i)=><div key={n}><strong>{n}</strong><small>{sea.done.filter(k=>Math.floor(k/32)===i).length}/32</small></div>)}</div>
   <div className="level-strip"><div><strong>{sea.exams.length}/12</strong><small>зачёты</small></div><div><strong>{sea.foodStudyDays??0}</strong><small>учебные дни</small></div><div><strong>{sea.meetings?.length??0}</strong><small>встречи</small></div></div>
   <p>Голосовые ответы · {sea.practice.voice??0}</p>
   </details>
   {id!==null&&<><h3>Взросление · {cat.fish[id].name}</h3>
   <ol className="achievement-list">{thresholds.map(([n],i)=><li key={n} data-done={n<=points}><span>{age===i?"◆":n<points?"✓":"◇"}</span><div><strong>{stages[i]}</strong><small>{n?Math.min(n,points)+" / "+n+" очков роста":"С рождения"}</small></div></li>)}</ol></>}
   {settings}</section>
 }
 if(view==="Коллекция"){
  const skinId=(i:number)=>i===30?winter.hat:i>=20?"solid"+(i-20):String(i);
  const groups=[
    {key:"place",name:"Локации",items:cat.sea,owned:(i:number)=>has(sea,i)},
    {key:"pet",name:"Питомцы",items:cat.fish.map(f=>f.name),owned:(i:number)=>sea.owned.includes(i)},
    {key:"skin",name:"Украшения",items:[...cat.gems,...cat.solids.map(s=>s.name),winter.hatName],owned:(i:number)=>sea.blankets?.includes(skinId(i))}
  ];
  const group=groups.find(g=>g.key===category)!,pet=category==="pet",place=category==="place";
  const ids=group.items.map((_,i)=>i).filter(i=>filter<0||filter===grade(category,i));
  const owned=ids.filter(group.owned),locked=ids.filter(i=>!group.owned(i)&&!(pet&&sea.eggs.includes(i)));
  const eggs=pet?ids.filter(i=>sea.eggs.includes(i)):[];
  async function choose(action:Operation){
    if(pending)return;
    lock(true);
    try{if(await send(action)){show(undefined);go("Домик")}}finally{lock(false)}
  }
  function card(i:number){
    const skin=skinId(i),name=group.items[i],egg=pet&&sea.eggs.includes(i),open=egg||group.owned(i);
    const active=pet?id===i:place?sea.location===i:id!==null&&sea.skins[id]===skin;
    const shop=pet?i>=44:place?i>=28:i>=20;
    const goal=pet?cat.fish[i].need:place?i*3:2+i*4;
    const won=Object.values(sea.wheelSpins??{}).some(p=>String(p.kind)===(pet?"egg":place?"reef":"gem")&&String(p.item)===(pet||place?String(i):skin));
    const origin=festive(category,i)?winterLabel:shop?"Магазин":won?"Приз колеса фортуны":goal?"Уроки · "+goal:"В начале игры";
    const stage=lifeIndex(sea.growth[i]??0);
    const image=<span className={"collection-image "+(pet?"pet-image":place?"location-thumb":"blanket-image")}>
      {!open?<span className="secret-mark">?</span>:pet?<Fish id={i} age={egg?7:stage}/>:place?<Reef id={i}/>:<Charm id={skin}/>}
    </span>;
    const copy=<span className="tile-copy"><strong>{name}</strong><Badge level={grade(category,i)}/>
      {open?<>{pet&&!egg&&<small>{stages[stage]} · Стадии ↗</small>}<small className="collection-origin"><b>Как получено</b><span>{origin}</span></small></>:
      <small>{shop?origin:"Уроки · "+sea.done.length+"/"+goal+" или приз колеса"}</small>}
    </span>;
    return <article className="collection-tile" key={category+i} aria-disabled={!open||undefined} data-selected={active}>
      {pet&&open&&!egg?<button className="collection-preview" aria-label={"Стадии роста: "+name} onClick={()=>{show({i,origin})}}>{image}{copy}</button>:<>{image}{copy}</>}
      {open&&(active&&(pet||place)?<span className="collection-active">{pet?"Сейчас в аквариуме":"Текущий фон"}</span>:
        <button className="soft-action collection-action" disabled={pending||!pet&&id===null} onClick={()=>choose(
         pet?{op:egg?"hatch":"selectPet",pet:i}:place?{op:"selectLocation",location:i}:{op:"selectSkin",skin:active?"classic":skin}
        )}>{egg?"Открыть яйцо":pet||place?"Выбрать":active?"Снять":"Надеть"}</button>)}
    </article>
  }
  return <section className="page-panel collection-pane ocean-collection">
   <div className="collection-toolbar"><div className="segmented" aria-label="Раздел коллекции">
    {groups.map(g=><button key={g.key} aria-pressed={category===g.key} onClick={()=>{select(g.key);show(undefined)}}>{g.name} <small>{g.items.filter((_,i)=>g.owned(i)).length}/{g.items.length}</small></button>)}
   </div></div>
   <TierFilter value={filter} set={setFilter}/>
   {detail&&pet&&<PetCollectionPreview id={detail.i} origin={detail.origin} points={sea.growth[detail.i]??0}
     career={sea.mastery?.[detail.i]??{}} mentor={sea.mentor===detail.i} close={()=>show(undefined)}
     activate={()=>choose({op:"selectPet",pet:detail.i})}
     setMentor={()=>void send({op:"mentor",pet:sea.mentor===detail.i?null:detail.i})}
     ocean={{name:cat.fish[detail.i].name,grade:grade("pet",detail.i),stages,render:k=><Fish id={detail.i} age={k}/>,
       next:lifeIndex(sea.growth[detail.i])===6?"Все семь стадий открыты":"До следующей стадии · "+(thresholds[lifeIndex(sea.growth[detail.i])+1][0]-(sea.growth[detail.i]??0))+" очков роста"}}/>}
   {category==="skin"&&<section className="egg-shelf blanket-shelf"><h3>Украшения</h3>
   <p>{id===null?"Вылупи питомца, чтобы примерить украшение.":"Примеряет "+cat.fish[id].name}</p></section>}
   {!!eggs.length&&<section className="egg-shelf"><h3>Готовы к вылуплению <span className="egg-count">{eggs.length}</span></h3><div className="collection-grid">{eggs.map(card)}</div></section>}
   {pet&&<AlbumGoals goals={locked.filter(i=>cat.fish[i].need!=null).slice(0,3).map(i=>({
     id:i,description:`Уроки: ${cat.fish[i].need}`,care:sea.done.length>=cat.fish[i].need!,art:<Fish id={i} age={3}/>
   }))}/>}
   {!!owned.length&&<section className="egg-shelf"><h3>Открытые {group.name.toLowerCase()}</h3><div className="collection-grid">{owned.map(card)}</div></section>}
   {!!locked.length&&<details key={category} className="collection-locked"><summary>Закрытые {group.name.toLowerCase()} <small>{locked.length}</small></summary><div className="collection-grid">{locked.map(card)}</div></details>}
   {!ids.length&&<p>В этой категории нет наград выбранной редкости.</p>}
  </section>
 }
 if(id===null)return <>
   <figure className="pet-figure">
    <div className="art-scene egg-scene" data-cracking={pending}><Reef id={sea.location}/>
     <div className="egg-visual sea-egg" data-opening={pending}><Fish id={sea.eggs[0]??0} age={7}/></div>
    </div><figcaption><strong>Твоё первое яйцо</strong><span>Учи английский, чтобы растить питомца.</span></figcaption>
   </figure>
   <button className="primary-action" disabled={pending} onClick={async()=>{
    lock(true);playCue("tap");try{await new Promise(r=>setTimeout(r,790));await send({op:"hatch",pet:sea.eggs[0]})}finally{lock(false)}
   }}>{pending?"Скорлупа трещит…":"Открыть яйцо"}</button>
 </>;
 const actions=(Object.keys(titles) as CareAction[]).filter(k=>k!==(sleep?"sleep":"wake"));
 const actionButton=(k:CareAction)=><button key={k} aria-pressed={k==="play"?!!ball:undefined} disabled={pending||!!trick||k==="clean"&&!debris||k==="play"&&(data.careVisit?.ballPaused||effect==="play")||sleep&&!["wake","pet"].includes(k)||k==="wake"&&(data.nightStartsAt??Infinity)<=data.serverTime&&data.serverTime<(data.nightEndsAt??0)}
   onClick={()=>{more.current?.close();if(k==="play")setBall(ball?undefined:"ready");else void act(k)}}><Icon name={k}/>{k==="feed"?"Корм":k==="groom"?"Почистить":titles[k]}{k==="feed"&&needs.satiety<40&&<sup>!</sup>}{k==="clean"&&debris>0&&<b>{debris}</b>}</button>;
 const quick:CareAction[]=["feed","play"];
 const weak=(Object.keys(stats) as (keyof typeof stats)[]).reduce((a,b)=>needs[a]<=needs[b]?a:b);
 return <div className="ocean-yard" data-active={id!==null}>
 <div onClick={()=>{if(!contact&&!ball&&!trick&&effect!=="play"&&id!==null){touch(true);void act("pet");window.setTimeout(()=>touch(false),1400)}}}>
 <Tank sea={sea} food={food} effect={sleep&&effect!=="pet"?"sleep":effect} trick={trick}>
   {speech&&(!sleep||speech.mood==="affection")&&<button type="button" className="pet-speech" data-mood={speech.mood}
     title={speech.translated?"Показать оригинал":"Показать перевод"}
     onClick={e=>{e.stopPropagation();setSpeech(current=>current&&{...current,translated:!current.translated})}}>
     <span lang={speech.translated?"ru":"en"} aria-live="polite">{speech.translated?speech.translation:speech.line}</span>
   </button>}
 </Tank>
 {ball&&<div className="sea-ball" onClick={e=>e.stopPropagation()}>
 <button onClick={()=>{if(ball==="caught")setBall("ready");else{setBall(undefined);void act("play")}}}>{ball==="ready"?"🏐 Бросить мяч":"Ещё бросок"}</button>
 <button aria-label="Закончить игру" onClick={()=>setBall(undefined)}>×</button></div>}</div>
 <section className="stable-toolbar sea-tools">
 <Journey compact/>
 <div className="sea-acts care-buttons care-primary">{quick.map(actionButton)}
   <button onClick={()=>more.current?.showModal()}><Icon name="pet"/>Уход{((needs[weak]<40&&weak!=="satiety")||debris>0)&&<sup>!</sup>}</button>
 </div>
 <button className="pet-status" onClick={()=>more.current?.showModal()}>{sleep?"Спит":needs[weak]<40?stats[weak]+" · "+needs[weak]+"%":debris?"Пора убрать":data.careVisit?.ballPaused?"Нужна забота":stages[age]}</button>
 <button className="talk-entry" aria-label="Поговорить по-английски" onClick={()=>talk(true)}><Icon name="chat"/>Чат</button>
 <dialog ref={more} className="yard-sheet" aria-label="Уход и игры" onClick={e=>{if(e.target===e.currentTarget)more.current?.close()}}>
 <header>Уход и игры<button aria-label="Закрыть" onClick={()=>more.current?.close()}>×</button></header>
 <div className="care-meters">{Object.entries(stats).map(([k,v])=>{
   const value=needs[k as keyof typeof stats];
   return <label key={k}><span className="care-meter-title">{v}<small>{value}%</small></span><meter min={0} max={100} data-severity={value<40?"critical":value<=60?"low":"good"} value={value}/></label>
 })}<div className="growth-chip">{stages[age]}</div></div>
 {data.careVisit?.ballPaused&&<small>Питомец соскучился. Сначала напои или погладь его.</small>}
 <div className="sea-acts">{actions.filter(k=>!quick.includes(k)).map(actionButton)}</div>
 <strong>{cat.fish[id].name} · {stages[age]}</strong>
 <small>Рост · {sea.growth[id]}/126 {sea.foodBoosts?.[id]&&" · "+feeds[sea.foodBoosts[id]!.food]+" ×"+foodRewards[sea.foodBoosts[id]!.food].multiplier}</small>
 {yard&&!yard.requestDone&&<small>Просьба · {titles[yard.request]}</small>}
 {yard?.favorite&&<small>Любит · {feeds[yard.favorite]}</small>}
 {!!sea.growthPotions&&age<6&&<button onClick={()=>send({op:"useGrowthPotion",pet:id})}>Зелье роста · {sea.growthPotions}</button>}
 </dialog>
 <dialog ref={menu} className="feed-menu" aria-label="Корм и лакомства" onClick={e=>{if(e.target===e.currentTarget)menu.current?.close()}}>
 <header>Корм и лакомства<button aria-label="Закрыть" onClick={()=>menu.current?.close()}>×</button></header>
 {(Object.keys(feeds) as Food[]).map(k=><button key={k} disabled={!sea.inventory[k]||age<6&&k!=="hay"&&!!sea.foodBoosts?.[id]} onClick={()=>act("feed",k)}>{portions[k]} <span>{feeds[k]} · {sea.inventory[k]}</span><small>{k==="hay"?"Для сытости":age===6?"Уход":"Рост ×"+foodRewards[k].multiplier}</small></button>)}
 </dialog>
 </section>
 {yard&&<YardTricks ocean yard={yard} hint={needs.mood>=70&&needs.energy>=70} sleeping={sleep||!!trick} onOpen={()=>setBall(undefined)} onCue={()=>playCue("tap")} onPerform={async(t,seq)=>{
  const updated=await send(seq?{op:"trainTrick",pet:id,trick:t,sequence:seq}:{op:"showTrick",pet:id,trick:t});
  if(updated){animation(t);playCue("happy");return seq?"Тренировка засчитана":"Готово!"}
 }}/>}

 </div>
}
function Pearls({sea,send}:{sea:Sea;send:Apply}){
 const [angle,turn]=useState(0),[busy,lock]=useState(false),[won,say]=useState("");
 const tokens=1+sea.tickets+sea.exams.length-Object.keys(sea.wheelSpins??{}).length;
 async function spin(){
  if(!tokens||busy)return;
  lock(true);say("");
  const id=crypto.randomUUID();
  const result=await send({op:"spinWheel",spin:id});
  const win=result?.game.ocean?.wheelSpins?.[id];
  if(!win){lock(false);return}
  const index=["egg","gem","reef","potion","brezel","brezels"].indexOf(win.kind);
  turn(a=>Math.ceil(a/360)*360+1800-Math.min(index,4)*72);playCue("happy");
  setTimeout(()=>{say(["Яйцо","Украшение","Локация","Зелье роста","Три брецеля","Три брецеля"][index]);lock(false);playCue("milestone")},3600)
 }
 return <section className="page-panel wheel-page sea-wheel">
 <div className="wheel-left">
 <div className="wheel-show" data-spinning={busy}>
 <header className="wheel-header"><h2 className="wheel-heading">Колесо прилива</h2><span className="wheel-balance">◉ <b>{tokens}</b></span></header>
 <div className="wheel-stage" aria-hidden="true">
 <div className="show-lights">{Array.from({length:42},(_,i)=><i key={i} style={{"--lamp":i} as CSSProperties}/>)}</div>
 <div className="wheel-pointer"/>
 <div className="wheel-disk" style={{background:"conic-gradient(from -36deg,#05a8ce 20%,#663ad4 20% 40%,#10c6ab 40% 60%,#ea5177 60% 80%,#ffc842 80%)",transform:"rotate("+angle+"deg)"}}>
 {(["egg","gem","trail","potion","pretzel"] as const).map((v,i)=><span className="wheel-sector" key={v} style={{"--sector-turn":i*72+"deg"} as CSSProperties}><span><Icon name={v}/></span></span>)}
 </div><div className="wheel-hub">★</div></div></div>
 <button className="primary-action wheel-spin" disabled={busy||!tokens} onClick={spin}>{busy?"Колесо крутится…":"Крутить · 1 жетон"}</button>
 </div>
 <div className="wheel-right">
 {won&&<div className="wheel-result" role="status">{won}</div>}
 <details className="wheel-prizes"><summary>Что можно выиграть</summary><p>Яйцо, украшение, локация, зелье роста или три брецеля. Все доступные категории равновероятны.</p></details>
 <section className="wheel-goals"><h3>Как получить жетоны</h3><p>Первый жетон в подарок. За каждый новый зачёт — ещё один. Дополнительные билеты есть в магазине.</p></section>
 </div>
 </section>
}
