import {useEffect,useRef,useState} from "react";
import {destinations,LocationArt,LocationMotion} from "./places";
import {StableScene,type Care} from "./stable-scene";
import {HorseArt} from "./horse-art";
import {EggVisual} from "./egg-visual";
import {collection,lessonGate,rareGoals} from "./catalog";
import {defaultNeeds,foodRewards,goalCounts,lessonTotals,useGame} from "./game-client";
import {StudyPane} from "./study-pane";
import {telegram} from "./telegram-host";
import {lifeIndex,stageName,stages} from "./growth";
import {PetCollectionPreview,adultGoals} from "./pet-collection";
import {playCue,primeAudio,soundPreference} from "./retro-audio";
import {previewCatalog,type StudyReward} from "./study-data";

const tabs=[["Домик","Двор","♞"],["Учебник","Учебник","Aa"],["Коллекция","Коллекция","◈"],["Прогресс","Прогресс","▤"]] as const;
type View=typeof tabs[number][0];
const skins=[["classic","Без попоны",0],["meadow","Луговая попона",18],["festival","Праздничная попона",72]] as const;
type CollectionNotice={items:string[];tab:"places"|"pets"};
export default function Brezel() {
  const session=useGame();
  const [view,setView]=useState<View>("Домик");
  const [tab,setTab]=useState<"places"|"pets">("places");
  const [opening,setOpening]=useState<number|null>(null);
  const [newPet,setNewPet]=useState<number|null>(null);
  const [lessonReward,setLessonReward]=useState<StudyReward|null>(null);
  const [collectionNotice,setCollectionNotice]=useState<CollectionNotice|null>(null);
  const [toast,setToast]=useState("");
  const [talkOpen,setTalkOpen]=useState(false);
  const [petPreview,setPetPreview]=useState<number|null>(null);
  const [soundOn,setSoundOn]=useState(soundPreference);
  const notice=petPreview===null&&newPet===null&&!talkOpen;
  const modalOpen=petPreview!==null||newPet!==null||Boolean(notice&&(lessonReward||collectionNotice));
  const memory=useRef<Record<string,Care>>({});
  const scroll=useRef<HTMLDivElement>(null);
  const unlocks=useRef<{eggs:number[];lessons:number;locations:number;owned:number[];growth:Record<number,number>;a1:number}|null>(null);
  const data=session.data;
  const current=data?.game.active??null;
  const egg=data?.game.eggs[0];
  const locationProgress=data?.game.owned.length?data.study.completed:0;
  const location=destinations[data?.game.location??0]??destinations[0];
  const growthPoints=current!==null?(data?.game.growth?.[current]??0):0;
  const growth=lifeIndex(growthPoints);
  const foodBoost=current!==null?data?.game.foodBoosts?.[current]:undefined;
  const nextLocation=data?destinations.filter(place=>place[1]>data.study.completed)
    .reduce<(typeof destinations)[number]|undefined>((next,place)=>!next||place[1]<next[1]?place:next,undefined):undefined;

  function change(next:View) {
    if(next===view)return;
    telegram()?.HapticFeedback?.impactOccurred("light");
    setView(next);
  }
  async function hatch(id:number) {
    if(opening!==null)return;
    setOpening(id);playCue("tap");
    telegram()?.HapticFeedback?.impactOccurred("medium");
    await new Promise(resolve=>window.setTimeout(resolve,980));
    const updated=await session.apply({op:"hatch",pet:id});
    setOpening(null);
    if(updated?.game.owned.includes(id)){
      setNewPet(id);setView("Домик");playCue("hatch");
      telegram()?.HapticFeedback?.notificationOccurred("success");
    }
  }
  useEffect(()=>{scroll.current?.scrollTo({top:0});},[view,tab]);
  useEffect(()=>{
    const control=telegram()?.BackButton;
    if(!control)return;
    const back=()=>talkOpen?setTalkOpen(false):petPreview!==null?setPetPreview(null):newPet!==null?setNewPet(null):
      lessonReward?setLessonReward(null):collectionNotice?setCollectionNotice(null):setView("Домик");
    if(view==="Домик"&&!modalOpen&&!talkOpen){control.hide();return;}
    control.onClick(back);control.show();
    return()=>{control.offClick(back);control.hide();};
  },[view,newPet,talkOpen,petPreview,modalOpen,lessonReward,collectionNotice]);
  useEffect(()=>{
    const control=telegram()?.MainButton;
    if(!control||!data||view!=="Домик"||modalOpen||talkOpen)return;
    const click=()=>current===null&&egg!==undefined?void hatch(egg):setView("Учебник");
    control.setText(current===null?"Открыть яйцо":"Учебник");
    if(opening===null)control.show();
    control.onClick(click);
    return()=>{control.offClick(click);control.hide();};
  },[view,current,egg,opening,modalOpen,talkOpen,Boolean(data)]);
  useEffect(()=>{
    if(!data)return;
    const before=unlocks.current;
    unlocks.current={eggs:data.game.eggs,locations:locationProgress,lessons:data.study.completed,owned:data.game.owned,
      growth:data.game.growth,a1:data.study.levels.A1};
    if(!before)return;
    const eggs=data.game.eggs.filter(id=>!before.eggs.includes(id));
    const mystery=eggs.filter(id=>id<30||collection[id].hidden||collection[id].special==="secret").length;
    const named=eggs.filter(id=>id>=30&&!collection[id].hidden&&collection[id].special!=="secret")
      .map(id=>"Яйцо · "+collection[id].name);
    const places=destinations.filter(place=>place[1]>before.locations&&place[1]<=locationProgress).map(place=>place[0]);
    const stages=data.game.owned.filter(id=>before.owned.includes(id)&&
      lifeIndex(data.game.growth[id]??0)>lifeIndex(before.growth[id]??0)).map(id=>collection[id].name+" · "+stageName(id,lifeIndex(data.game.growth[id]??0)));
    const outfits=[
      ...(before.lessons<18&&data.study.completed>=18?[skins[1][1]]:[]),
      ...(before.a1<72&&data.study.levels.A1>=72?[skins[2][1]]:[]),
    ];
    const items=[...(mystery?["Яйца с сюрпризом · "+mystery]:[]),...named,...places,...stages,...outfits];
    if(items.length){
      playCue("milestone");
      setCollectionNotice(previous=>({items:[...(previous?.items??[]),...items],
        tab:previous?.tab==="pets"||eggs.length||stages.length||outfits.length?"pets":"places"}));
    }
  },[data,locationProgress]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(""),3300);return()=>clearTimeout(id);},[toast]);
  function notify(enabled:boolean){
    const host=telegram();
    if(enabled&&session.live&&host?.requestWriteAccess){host.requestWriteAccess(allowed=>{if(allowed)void session.apply({op:"notify",enabled:true});else setToast("Разреши боту присылать сообщения в Telegram");});return;}
    void session.apply({op:"notify",enabled});
  }

  return <main className="brezel-preview phone-preview" onPointerDownCapture={primeAudio}>
    <div className="preview-layout"><section className="app-screen" aria-label="Brezel">
      <header className="app-header"><strong className="wordmark">brezel<span>.</span></strong><span className="screen-title">{tabs.find(([name])=>name===view)?.[1]}</span>{!session.live&&<span className="preview-indicator">Демо</span>}</header>
      <div className="phone-scroll" ref={scroll} inert={modalOpen}>
        <div className="app-content" data-screen={view} data-brezel-transition key={view}>
          {session.error&&<div className="app-error" role="alert">{session.error}{!data&&<button className="soft-action" onClick={()=>void session.refresh()}>Повторить</button>}</div>}
          {!data&&!session.error&&<p className="connection-status" role="status">Открываем конюшню…</p>}
          {data&&view==="Домик"&&(current!==null?<>
            <StableScene key={current} breed={current} horse={collection[current].name} location={location[0]} memory={memory.current}
              talkOpen={talkOpen} onTalk={setTalkOpen} needs={data.game.care[current]??defaultNeeds()} inventory={data.game.inventory} skin={data.game.skins[current]??"classic"} growth={growth} growthLabel={stageName(current,growth)} foodBoost={foodBoost} foodStudyDays={data.game.foodStudyDays??0} serverTime={data.serverTime}
              droppings={data.game.mess?.[current+":"+data.game.location]??[]} readyForMess={data.game.readyForMess?.[current]??0}
              onDrop={(x,y)=>session.apply({op:"drop",x,y})}
              onCare={async(action,food)=>{telegram()?.HapticFeedback?.impactOccurred("light");return Boolean(await session.apply({op:"care",action,food}));}}/>
            {growth===6&&<button className="soft-action" onClick={()=>setPetPreview(current)}>Цели взрослого питомца ↗</button>}
            <button className="primary-action" onClick={()=>change("Учебник")}>К урокам <small>{data.study.completed}/{data.study.total}</small></button>
            {nextLocation&&<p className="next-reward"><strong>Ближайшая локация</strong><span>{nextLocation[0]} · {data.study.completed}/{nextLocation[1]} уроков</span></p>}
          </>:egg!==undefined&&<>
            <figure className="pet-figure">
              <div className="art-scene egg-scene" data-cracking={opening===egg}>
                <div className="scenery"><LocationArt place={location}/></div><LocationMotion place={location}/>
                <EggVisual index={egg} opening={opening===egg}/>
              </div>
              <figcaption><strong>Твоё первое яйцо</strong></figcaption>
            </figure>
            <button className="primary-action" disabled={opening!==null} onClick={()=>void hatch(egg)}>{opening===egg?"Скорлупа трещит…":"Открыть яйцо"}</button>
          </>)}
          {data&&view==="Учебник"&&<StudyPane live={session.live} progress={data.study} pet={current} growth={growth} foodBoost={foodBoost}
            onFinish={lesson=>{
              const reward=session.live?lesson.reward:session.completeDemo(lesson,previewCatalog(data.study).completed);
              if(reward&&(reward.growth||reward.foods.length)){
                setLessonReward(reward);
                playCue("milestone");
              }
              if(session.live)void session.refresh();
              return reward;
            }}/>}
          {data&&view==="Коллекция"&&<section className="page-panel">
            <div className="segmented" aria-label="Раздел коллекции">
              <button aria-pressed={tab==="places"} onClick={()=>setTab("places")}>Локации</button>
              <button aria-pressed={tab==="pets"} onClick={()=>setTab("pets")}>Персонажи{data.game.eggs.length>0?" · "+data.game.eggs.length:""}</button>
            </div>
            {tab==="places"&&[true,false].map(isOpen=>{
              const entries=destinations.map((place,index)=>({place,index}))
                .filter(({place})=>(locationProgress>=place[1])===isOpen)
                .sort((a,b)=>a.place[1]-b.place[1]);
              return entries.length>0&&<section className="egg-shelf" key={String(isOpen)}>
                <h3>{isOpen?"Открытые локации":"Ещё предстоит открыть"}</h3>
                <div className="collection-grid">{entries.map(({place,index})=>{
              const [name,need,region]=place;
              const available=locationProgress>=need;
              const selected=data.game.location===index;
              const caption=selected?"Текущий фон":available?region:data.study.completed>=need?"После вылупления":`${need} уроков`;
              return <button className="collection-tile" key={name} aria-disabled={!available} aria-pressed={selected}
                onClick={async()=>{if(available&&(await session.apply({op:"selectLocation",location:index})))change("Домик");}}>
                <span className="collection-image"><LocationArt place={place} thumbnail/></span>
                <span className="tile-copy"><strong>{name}</strong><small>{caption}</small></span>
              </button>;
            })}</div></section>;
            })}
            {tab==="pets"&&<>
              {data.game.owned.length>0&&<section className="egg-shelf"><h3>Открытые питомцы</h3><div className="collection-grid">
                {[...data.game.owned].sort((a,b)=>Number(b===current)-Number(a===current)).map(id=><button className="collection-tile" key={id} aria-pressed={current===id} onClick={()=>setPetPreview(id)}>
                  <span className="collection-image pet-image"><HorseArt index={id} stage={lifeIndex(data.game.growth?.[id]??0)}/></span>
                  <span className="tile-copy"><strong>{collection[id].name}</strong><small>{current===id?"Сейчас во дворе · ":""}Стадии роста ↗</small>
                  {adultGoals.filter(([key,target])=>(data.game.mastery?.[id]?.[key]??0)>=target).map(([key,,title])=><small key={key}>★ {title}</small>)}</span>
                </button>)}</div></section>}
              {data.game.eggs.length>0&&<section className="egg-shelf"><h3>Яйца · {data.game.eggs.length}</h3><div className="collection-grid">{data.game.eggs.map(id=>
                <button className="collection-tile" key={id} disabled={opening!==null} onClick={()=>void hatch(id)}>
                  <span className="collection-image pet-image"><EggVisual index={id} opening={opening===id}/></span>
                  <span className="tile-copy"><strong>Открыть яйцо</strong></span>
                </button>)}</div></section>}
              {current!==null&&<details className="outfits"><summary>Попона питомца</summary>
                <div className="word-tray">{skins.map(([id,label,count])=><button className="soft-action" key={id} aria-pressed={(data.game.skins[current]??"classic")===id} disabled={data.study.completed<count} onClick={()=>void session.apply({op:"selectSkin",skin:id})}>{label}{data.study.completed<count?" · "+count:""}</button>)}</div>
              </details>}
              <div className="collection-grid">{collection.map((entry,id)=>{
                if(data.game.owned.includes(id))return null;
                const secret=entry.hidden||entry.special==="secret";
                const hasEgg=data.game.eggs.includes(id);
                const goal=entry.special?rareGoals[id-30]:undefined;
                const gate=goal?lessonGate(goal):0;
                return <button className="collection-tile" key={entry.name} aria-disabled="true">
                  <span className="collection-image pet-image">{secret?<span className="secret-mark">?</span>:<HorseArt index={id} stage={6} thumbnail/>}</span>
                  <span className="tile-copy"><strong>{secret?"Секретный питомец":entry.name}</strong><small>{hasEgg?"Яйцо получено":goal?goal.label+(gate?" · "+gate+" уроков":""):"Учебное яйцо"}</small></span>
                </button>;
              })}</div>
            </>}
          </section>}
          {data&&view==="Прогресс"&&<section className="page-panel progress-page">
            <div className="section-kicker">ТВОЙ КУРС</div><h2>{data.study.completed} из {data.study.total}</h2>
            <progress value={data.study.completed} max={data.study.total} aria-label="Прогресс курса"/>
            <div className="level-strip">{Object.entries(lessonTotals).map(([level,total])=><div key={level}><strong>{level}</strong><small>{data.study.levels[level]}/{total}</small></div>)}</div>
            <div className="level-strip"><div><strong>{data.study.exams}</strong><small>зачёты</small></div><div><strong>{data.study.streak}</strong><small>дни подряд</small></div><div><strong>{data.study.due}</strong><small>на повторение</small></div></div>
            <h3>Взросление{current!==null?" · "+collection[current].name.split(" · ")[0]:""}</h3>
            <ol className="achievement-list">
              {stages.map(([count],i)=><li key={count} data-done={count<=growthPoints}><span aria-hidden="true">{growth===i?"◆":count<growthPoints?"✓":"◇"}</span><div><strong>{stageName(current,i)}</strong><small>{count===0?"С рождения":`${Math.min(count,growthPoints)} / ${count} очков роста`}</small></div></li>)}
            </ol>
            <h3>Достижения и награды</h3>
            <p className="rewards-explainer">За достижения получаешь яйца, за пройденные уроки открываются фоны. Всё появится в «Коллекции».</p>
            {growth===6&&current!==null&&<button className="soft-action" onClick={()=>setPetPreview(current)}>Посмотреть цели взрослого питомца</button>}
            {data.game.mentor!=null&&<p className="mentor-note">Наставник помогает младшему питомцу получить +1 к росту за первое зачтённое занятие дня.</p>}
            <ol className="achievement-list">{rareGoals.map((goal,i)=>{
              const count=goalCounts(data.game,data.study)[i];
              const required=lessonGate(goal);
              const done=count>=goal.target&&data.study.completed>=required;
              const entry=collection[30+i];
              return <li key={goal.id} data-done={done}><span aria-hidden="true">{done?"✓":"◇"}</span><div><strong>{goal.label}</strong><small>{done?"Выполнено":`${Math.min(count,goal.target)} из ${goal.target}${required?" · "+Math.min(data.study.completed,required)+"/"+required+" уроков":""}`}</small><small className="reward-hint">Награда · {entry.hidden||goal.id==="secret"?"секретное яйцо":"яйцо «"+entry.name+"»"}</small></div></li>;
            })}</ol>
            <label className="notify-setting"><span>Звуки игры</span><input type="checkbox" checked={soundOn} onChange={event=>{setSoundOn(soundPreference(event.currentTarget.checked));playCue("tap");}}/></label>
            <label className="notify-setting"><span>Критические состояния в Telegram</span><input type="checkbox" checked={data.notifications} onChange={event=>notify(event.currentTarget.checked)}/></label>
          </section>}
        </div>
      </div>
      {toast&&<div className="game-toast" role="status">{toast}</div>}
      {data&&petPreview!==null&&<PetCollectionPreview key={petPreview} id={petPreview} points={data.game.growth?.[petPreview]??0}
        career={data.game.mastery?.[petPreview]??{}} mentor={data.game.mentor===petPreview} close={()=>setPetPreview(null)}
        activate={async()=>{if(await session.apply({op:"selectPet",pet:petPreview})){setPetPreview(null);change("Домик");}}}
        setMentor={()=>void session.apply({op:"mentor",pet:data.game.mentor===petPreview?null:petPreview})}/>}
      {newPet!==null&&<div className="reward-layer"><section className="reward-card" role="dialog" aria-modal="true" aria-label="Новый питомец" data-hatch="true">
        <span className="reward-emblem" aria-hidden="true">✦</span><strong>Из яйца появился питомец!</strong>
        <HorseArt index={newPet} stage={0}/><p className="reward-name">{collection[newPet].name}</p>
        <p className="breed-description">{collection[newPet].description}</p>
        <button className="primary-action" onClick={()=>setNewPet(null)}>Познакомиться</button>
        {data&&!data.notifications&&data.game.owned.length===1&&<button className="soft-action" onClick={()=>notify(true)}>Сообщать, если нужен уход</button>}
      </section></div>}
      {notice&&lessonReward&&<div className="reward-layer"><section className="reward-card celebration" role="dialog" aria-modal="true" aria-label="Награды за занятие">
        <span className="reward-emblem" aria-hidden="true">✦</span><strong>Занятие пройдено!</strong>
        <ul>{lessonReward.growth>0&&<li>Очки роста: +{lessonReward.growth}{lessonReward.multiplier>1?` · угощение ×${lessonReward.multiplier}`:""}</li>}
          {lessonReward.foods.map(food=><li key={food}>{foodRewards[food].name} · рост ×{foodRewards[food].multiplier}</li>)}</ul>
        <button autoFocus className="primary-action" onClick={()=>setLessonReward(null)}>К уроку</button>
      </section></div>}
      {notice&&!lessonReward&&collectionNotice&&<div className="reward-layer"><section className="reward-card celebration" role="dialog" aria-modal="true" aria-label="Открытие в коллекции">
        <span className="reward-emblem" aria-hidden="true">✦</span><strong>Новое в коллекции!</strong>
        <ul>{collectionNotice.items.map((item,index)=><li key={index}>{item}</li>)}</ul>
        <button autoFocus className="primary-action" onClick={()=>{setTab(collectionNotice.tab);setCollectionNotice(null);change("Коллекция");}}>В коллекцию</button>
        <button className="soft-action" onClick={()=>setCollectionNotice(null)}>Продолжить</button>
      </section></div>}
      <nav className="app-nav" aria-label="Разделы Brezel" inert={modalOpen}>{tabs.map(([item,label,icon])=><button key={item} aria-current={view===item?"page":undefined} onClick={()=>change(item)}>
        <span className="tab-icon" aria-hidden="true">{icon}</span><span>{label}</span>
      </button>)}</nav>
    </section></div>
  </main>;
}
