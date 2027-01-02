import {LearningContext,LearningProgress} from "./learning-progress";
import {Icon,Journey} from "./adventure";
import {dailyProgress} from "./learning";
import {Market} from "./market";
import {Ocean,NewOcean} from "./ocean";
import type {Sea} from "./game-client";
import {Badge,rarity,TierFilter} from "./rarity";
import {PetMode} from "./pet-mode";
import {useEffect,useRef,useState} from "react";
import {destinations,locationGoal,YardLocation,placeUnlocked} from "./places";
import {StableScene,type Care} from "./stable-scene";
import {HorseArt} from "./horse-art";
import {EggVisual} from "./egg-visual";
import {balloonHorse,billionaire,collection,goalHint,lessonGate,petEggRequirement,practiceMet,practiceStatus,rareGoals,rarePetId} from "./catalog";
import {defaultNeeds,foodRewards,goalCounts,lessonTotals,useGame} from "./game-client";
import {StudyPane} from "./study-pane";
import {telegram} from "./telegram-host";
import {lifeIndex,stageName,stages} from "./growth";
import {PetCollectionPreview} from "./pet-collection";
import {CollectionPane,type CollectionTab} from "./collection-pane";
import {blankets} from "./blankets";
import {musicLevel,musicPreference,playCue,primeAudio,soundPreference,soundVolume} from "./retro-audio";
import {previewCatalog,type StudyReward,type WeeklySkill} from "./study-data";
import {StudySkills} from "./study-skills";
import {StudyMark} from "./study-celebration";
import {WheelCelebration,WheelPane} from "./wheel-pane";
import {collectionPetOrigin,type WheelPrize} from "./wheel";

const tabs=[["Домик","Двор","home"],["Учебник","Учебник","book"],["Коллекция","Коллекция","album"],["Прогресс","Прогресс","trail"],["Колесо","Колесо","wheel"]] as const;
type View=typeof tabs[number][0];
type CollectionNotice={items:import("react").ReactNode[];tab:CollectionTab};
type LayoutPreference="auto"|"portrait"|"landscape";
const layoutPreferenceKey="brezel-layout";
function readLayoutPreference():LayoutPreference{
  try{const value=localStorage.getItem(layoutPreferenceKey);return value==="portrait"||value==="landscape"?value:"auto";}
  catch{return "auto";}
}
export default function Brezel() {
  const session=useGame();
  const [layoutPref,setLayoutPref]=useState<LayoutPreference>(readLayoutPreference);
  const [viewport,setViewport]=useState(()=>({width:window.innerWidth,height:window.innerHeight}));
  useEffect(()=>{
    const update=()=>setViewport({width:window.innerWidth,height:window.innerHeight});
    window.addEventListener("resize",update);
    window.addEventListener("orientationchange",update);
    window.visualViewport?.addEventListener("resize",update);
    return()=>{
      window.removeEventListener("resize",update);
      window.removeEventListener("orientationchange",update);
      window.visualViewport?.removeEventListener("resize",update);
    };
  },[]);
  const desktop=viewport.width>=960;
  const orientationLandscape=viewport.width>viewport.height&&viewport.width>=560;
  const layout:"portrait"|"landscape"=desktop?(layoutPref==="auto"?(orientationLandscape?"landscape":"portrait"):layoutPref):(orientationLandscape?"landscape":"portrait");
  function chooseLayout(next:LayoutPreference){
    setLayoutPref(next);
    try{if(next==="auto")localStorage.removeItem(layoutPreferenceKey);else localStorage.setItem(layoutPreferenceKey,next);}catch{}
  }
  const [switching,setSwitching]=useState(false);
  const [view,setView]=useState<View>("Домик");
  const [studyTopic,setStudyTopic]=useState<WeeklySkill>();
  const [tab,setTab]=useState<CollectionTab>("places");
  const [opening,setOpening]=useState<number|null>(null);
  const [newPet,setNewPet]=useState<number|null>(null);
  const [lessonReward,setLessonReward]=useState<StudyReward|null>(null);
  const [collectionNotice,setCollectionNotice]=useState<CollectionNotice|null>(null);
  const [wheelWin,setWheelWin]=useState<WheelPrize|null>(null);
  const [openFeedOnEntry,setOpenFeedOnEntry]=useState(false);
  const [toast,setToast]=useState("");
  const [talkOpen,setTalkOpen]=useState(false);
  const [petPreview,setPetPreview]=useState<number|null>(null);
  const [soundOn,setSoundOn]=useState(soundPreference);
  const [musicOn,setMusicOn]=useState(musicPreference);
  const [mix,setMix]=useState(musicLevel);
  const [volume,setVolume]=useState(soundVolume);
  const notice=petPreview===null&&newPet===null&&!talkOpen;
  const [oceanGift,gift]=useState<{old:Sea;sea:Sea}>();
  const modalOpen=!!oceanGift||petPreview!==null||newPet!==null||Boolean(wheelWin||notice&&(lessonReward||collectionNotice));
  const memory=useRef<Record<string,Care>>({});
  const scroll=useRef<HTMLDivElement>(null);
  const unlocks=useRef<{eggs:number[];locations:number[];owned:number[];growth:Record<number,number>;blankets:string[]}|null>(null);
  const data=session.data;
  const [shop,store]=useState(false);
  const lastSea=useRef<Sea|undefined>(undefined);
  const ocean=data?.game.world==="ocean";
  const previousLandChest=useRef<string|undefined>(undefined);
  const previousBalance=useRef<number|undefined>(undefined);
  useEffect(()=>{
    document.body.dataset.world=ocean?"ocean":"land";
    const sea=data?.game.ocean,old=lastSea.current;
    lastSea.current=sea;
    const coins=data?.game.wallet?.coins;
    const landPaid=data?.game.chestDate===data?.game.wallet?.day&&previousLandChest.current!==data?.game.chestDate;
    const seaPaid=sea?.chestDate===data?.game.wallet?.day&&old?.chestDate!==sea?.chestDate;
    previousLandChest.current=data?.game.chestDate;
    if(data?.paidDaily||previousBalance.current!==undefined&&(landPaid||seaPaid)){
      const paidTarget=landPaid?data?.game:seaPaid?sea:data?.game.world==="ocean"?data?.game.ocean:data?.game;
      const paidWorld: "land"|"ocean"=landPaid?"land":seaPaid?"ocean":data?.game.world==="ocean"?"ocean":"land";
      const amount=paidTarget?.chestReward??(paidTarget&&data?.game.wallet?dailyProgress(paidTarget,paidWorld,data.game.wallet.day).total:0);
      setToast("🎁 Задания дня выполнены! Начислено "+amount+" BC");
    }else if(coins!==undefined&&previousBalance.current!==undefined&&coins>previousBalance.current)setToast("🥨 +"+(coins-previousBalance.current)+" BC");
    previousBalance.current=coins;
    if(!ocean||!sea||!old)return;
    const opened=sea.eggs.length>old.eggs.length||sea.owned.length>old.owned.length||
      (sea.blankets?.length??0)>(old.blankets?.length??0)||(sea.purchases?.length??0)>(old.purchases?.length??0)||
      (sea.wheelLocations?.length??0)>(old.wheelLocations?.length??0)||Math.min(27,Math.floor(sea.done.length/3))>Math.floor(old.done.length/3)||
      old.owned.some(i=>lifeIndex(sea.growth[i])>lifeIndex(old.growth[i]));
    if(opened){
      if(Object.keys(sea.wheelSpins??{}).length>Object.keys(old.wheelSpins??{}).length){
        window.setTimeout(()=>gift({old,sea}),3650);
      }else gift({old,sea});
    }
  },[data,ocean]);
  const settings=<details className="travel-stats"><summary>Настройки игры</summary>
            {desktop&&<div className="notify-setting layout-setting"><span>Вид приложения</span><div className="segmented layout-segmented" role="group" aria-label="Вид приложения">
              {(["auto","portrait","landscape"] as const).map(mode=><button type="button" key={mode} aria-pressed={layoutPref===mode} onClick={()=>chooseLayout(mode)}>{mode==="auto"?"Авто":mode==="portrait"?"Вертикально":"Горизонтально"}</button>)}
            </div></div>}
            <label className="notify-setting"><span>Звуки игры</span><input type="checkbox" checked={soundOn} onChange={event=>{setSoundOn(soundPreference(event.currentTarget.checked));playCue("tap");}}/></label>
            <label className="notify-setting"><span>Фоновая музыка</span><input type="checkbox" checked={musicOn} onChange={event=>setMusicOn(musicPreference(event.currentTarget.checked))}/></label>
            <label className="notify-setting"><span>Громкость · {Math.round(volume*100)}%</span><input type="range" min="0" max="100" value={Math.round(volume*100)} onChange={event=>setVolume(soundVolume(event.currentTarget.valueAsNumber/100))}/></label>
            <label className="notify-setting"><span>Музыка · {Math.round(mix*100)}%</span><input type="range" min="0" max="100" value={Math.round(mix*100)} onChange={event=>setMix(musicLevel(event.currentTarget.valueAsNumber/100))}/></label>
            <label className="notify-setting"><span>Уведомления Brezel в Telegram</span><input type="checkbox" checked={!!data?.notifications} onChange={event=>notify(event.currentTarget.checked)}/></label>
  </details>;
  const current=data?.game.active??null;
  const egg=data?.game.eggs[0];
  const eggCount=(ocean?data?.game.ocean:data?.game)?.eggs.length??0;
  const location=destinations[data?.game.location??0]??destinations[0];
  const growthPoints=current!==null?(data?.game.growth?.[current]??0):0;
  const growth=lifeIndex(growthPoints);
  const foodBoost=current!==null?data?.game.foodBoosts?.[current]:undefined;

  function change(next:View,openFeed=false) {
    if(next===view)return;
    setOpenFeedOnEntry(openFeed);
    setStudyTopic(undefined);
    telegram()?.HapticFeedback?.impactOccurred("light");
    setView(next);
  }
  function closeWheelWin() {
    setWheelWin(null);
    requestAnimationFrame(()=>scroll.current?.querySelector<HTMLElement>(".wheel-heading")?.focus({preventScroll:true}));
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
  useEffect(()=>{scroll.current?.scrollTo({top:0});},[view,tab,layout]);
  const rewardWasOpen=useRef(false);
  useEffect(()=>{
    if(rewardWasOpen.current&&!modalOpen){
      const panel=scroll.current;
      (panel?.querySelector<HTMLElement>(".yard-quest")??panel?.querySelector<HTMLElement>("button:not(:disabled)"))?.focus({preventScroll:true});
    }
    rewardWasOpen.current=newPet!==null||!!oceanGift;
  },[newPet,oceanGift,modalOpen]);
  useEffect(()=>{
    const control=telegram()?.BackButton;
    const back=()=>shop?store(false):oceanGift?gift(undefined):talkOpen?setTalkOpen(false):petPreview!==null?setPetPreview(null):newPet!==null?setNewPet(null):
      wheelWin?closeWheelWin():lessonReward?setLessonReward(null):collectionNotice?setCollectionNotice(null):change("Домик");
    if(view==="Домик"&&!shop&&!oceanGift&&!modalOpen&&!talkOpen){control?.hide();return;}
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!event.defaultPrevented&&modalOpen&&!shop&&!document.querySelector("dialog[open]"))back();
    };
    document.addEventListener("keydown",escape);
    control?.onClick(back);control?.show();
    return()=>{document.removeEventListener("keydown",escape);control?.offClick(back);control?.hide();};
  },[view,shop,oceanGift,newPet,talkOpen,petPreview,modalOpen,lessonReward,collectionNotice,wheelWin]);
  useEffect(()=>{telegram()?.MainButton?.hide();},[]);
  useEffect(()=>{
    if(!data)return;
    const before=unlocks.current;
    const locations=destinations.flatMap((_,index)=>placeUnlocked(index,data)?[index]:[]);
    unlocks.current={eggs:data.game.eggs,locations,owned:data.game.owned,
      growth:data.game.growth,blankets:data.game.blankets??[]};
    if(ocean&&before&&data.game.eggs.includes(billionaire.id)&&!before.eggs.includes(billionaire.id)){
      setToast("🎩 В Land появилось яйцо «"+billionaire.name+"» за "+billionaire.target+" BC"+(data.paidDaily?" · Задания дня +"+(data.game.ocean?.chestReward??dailyProgress(data.game.ocean!,"ocean",data.game.wallet!.day).total)+" BC":""));
    }
    if(ocean&&before&&data.game.eggs.includes(balloonHorse.id)&&!before.eggs.includes(balloonHorse.id)){
      setToast("🎈 В Land появилось яйцо «"+balloonHorse.name+"» за "+balloonHorse.target+" ежедневных заданий в Land");
    }
    if(ocean||!before||view==="Колесо")return;
    const eggs=data.game.eggs.filter(id=>!before.eggs.includes(id));
    const named=eggs.map(id=>{
      const entry=collection[id];
      const secret=entry.hidden||entry.special==="secret";
      return <><Badge level={rarity("pets",id)}/> {`${secret?"Секретное яйцо":"Яйцо «"+entry.name+"»"} · ${petEggRequirement(id)}`}</>;
    });
    const places=locations.filter(index=>!before.locations.includes(index)).map(index=>{
      const [name,need]=destinations[index];
      return <><Badge level={rarity("places",index)}/> {`${name} · ${locationGoal(index)?.label??`пройдено уроков: ${need}`}`}</>;
    });
    const growthStages=data.game.owned.filter(id=>before.owned.includes(id)&&
      lifeIndex(data.game.growth[id]??0)>lifeIndex(before.growth[id]??0)).map(id=>{
        const stage=lifeIndex(data.game.growth[id]??0);
        return `${collection[id].name} · ${stageName(id,stage)} · очки роста: ${stages[stage][0]}`;
      });
    const outfits=blankets.filter(item=>data.game.blankets?.includes(item.id)&&!before.blankets.includes(item.id))
      .map(item=><><Badge level={rarity("blankets",item.id)}/> {`${item.name} · ${item.label}`}</>);
    const items=[...named,...places,...growthStages,...outfits];
    if(items.length){
      playCue("milestone");
      setCollectionNotice(previous=>({items:[...(previous?.items??[]),...items],
        tab:previous?.tab==="pets"||eggs.length||growthStages.length?"pets":outfits.length?"blankets":previous?.tab??"places"}));
    }
  },[data,view]);
  useEffect(()=>{
    const audioError=()=>setToast("Озвучка временно недоступна. Попробуй ещё раз.");
    window.addEventListener("brezel-audio-error",audioError);
    return()=>window.removeEventListener("brezel-audio-error",audioError);
  },[]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(""),3300);return()=>clearTimeout(id);},[toast]);
  function notify(enabled:boolean){
    const host=telegram();
    if(enabled&&session.live&&host?.requestWriteAccess){host.requestWriteAccess(allowed=>{if(allowed)void session.apply({op:"notify",enabled:true});else setToast("Разреши боту присылать сообщения в Telegram");});return;}
    void session.apply({op:"notify",enabled});
  }

  return <main className="brezel-preview phone-preview" data-layout={layout} onPointerDownCapture={()=>primeAudio()}>
    <div className="preview-layout"><section className="app-screen" aria-label="Brezel">
      <header className="app-header worlds-head" inert={modalOpen}>
        <button type="button" className="world-toggle" role="switch" aria-label="Мир Ocean" aria-checked={ocean} aria-busy={switching} data-ocean={switching?!ocean:ocean}
          disabled={!data||modalOpen||switching} onClick={async()=>{
            setSwitching(true);
            try{
              if(await session.apply({op:"world",world:ocean?"land":"ocean"})){
                playCue("tap");setTalkOpen(false);setTab("places");change("Домик");scroll.current?.scrollTo(0,0);
              }
            }finally{setSwitching(false)}
          }}><span>Land</span><span>Ocean</span></button>
        {view==="Домик"?<PetMode/>:<b>{view}</b>}
        {desktop&&<button type="button" className="layout-toggle" onClick={()=>chooseLayout(layout==="landscape"?"portrait":"landscape")}
          aria-label={layout==="landscape"?"Включить вертикальный вид":"Включить горизонтальный вид"}
          title={layout==="landscape"?"Вертикальный вид":"Горизонтальный вид"}>
          <span aria-hidden="true">{layout==="landscape"?"▯":"▭"}</span><span className="layout-toggle-label">{layout==="landscape"?"Вертикально":"Горизонтально"}</span>
        </button>}
        <button className="wallet" disabled={!data?.game.wallet||modalOpen||switching} aria-label={`Магазин · ${data?.game.wallet?.coins??0} BC`} onClick={()=>store(true)}><Icon name="shop"/> {data?.game.wallet?.coins??0} BC</button>
      </header>
      {switching&&<span className="world-loading" role="status">Открываем {ocean?"Land":"Ocean"}…</span>}
      <div className="phone-scroll" ref={scroll} inert={modalOpen||switching}>
        <div className="app-content" data-screen={view} data-brezel-transition key={String(ocean)+view}>
          {session.error&&<div className="app-error" role="alert">{session.error}{!data&&<button className="soft-action" onClick={()=>void session.refresh()}>Повторить</button>}</div>}
          {!data&&!session.error&&<p className="connection-status" role="status">Открываем конюшню…</p>}
          <LearningContext.Provider value={{data,apply:session.apply,go:change}}>
          {data&&ocean?<Ocean tab={tab} setTab={setTab} data={data} view={view} go={change} refresh={()=>void session.refresh()} live={session.live} apply={session.apply} settings={settings}/>:<>
          {data&&view==="Домик"&&(current!==null?<>
            <StableScene key={current} breed={current} horse={collection[current].name} location={location[0]} memory={memory.current}
              talkOpen={talkOpen} onTalk={setTalkOpen} visit={data.careVisit} yard={data.yard} needs={data.game.care[current]??defaultNeeds()} inventory={data.game.inventory} skin={data.game.skins[current]??"classic"} growth={growth} growthLabel={stageName(current,growth)} foodBoost={foodBoost} foodStudyDays={data.game.foodStudyDays??0} serverTime={data.serverTime}
              droppings={data.game.mess?.[current+":"+data.game.location]??[]} readyForMess={data.game.readyForMess?.[current]??0}
              nightStartsAt={data.nightStartsAt} nightEndsAt={data.nightEndsAt}
              onDrop={(x,y)=>session.apply({op:"drop",x,y})}
              hayRestockAt={data.game.hayRestockAt} hayLessons={data.game.hayLessons}
              initialFeedOpen={openFeedOnEntry} growthPotions={data.game.growthPotions??0}
              onGrowthPotion={()=>session.apply({op:"useGrowthPotion",pet:current})}
              onCare={(action,food)=>{telegram()?.HapticFeedback?.impactOccurred("light");return session.apply({op:"care",action,food});}}
              onTrick={(trick,sequence)=>session.apply(sequence
                ?{op:"trainTrick",pet:current,trick,sequence}
                :{op:"showTrick",pet:current,trick})}/>
          </>:egg!==undefined&&<>
            <figure className="pet-figure">
              <div className="art-scene egg-scene" data-cracking={opening===egg}>
                <YardLocation place={location}/>
                <EggVisual index={egg} opening={opening===egg} eager/>
              </div>
              <figcaption><strong>Твоё первое яйцо</strong><span>Учи немецкий, чтобы растить жеребёнка.</span></figcaption>
            </figure>
            <button className="primary-action" disabled={opening!==null} onClick={()=>void hatch(egg)}>{opening===egg?"Скорлупа трещит…":"Открыть яйцо"}</button>
          </>)}
          {data&&view==="Учебник"&&<StudyPane live={session.live} progress={data.study} studyDays={data.game.foodStudyDays??0} pet={current} growth={growth} skin={current===null?undefined:data.game.skins[current]} foodBoost={foodBoost} topic={studyTopic}
            onPractice={session.practiceChanged}
            onFinish={lesson=>{
              const reward=session.live?lesson.reward:session.completeDemo(lesson,previewCatalog(data.study).completed);
              if(reward&&(reward.coins||reward.growth||reward.foods.length)){
                setLessonReward(reward);
                playCue("milestone");
              }
              if(session.live)void session.refresh();
              return reward;
            }}/>}
          {data&&view==="Коллекция"&&<CollectionPane data={data} tab={tab} setTab={setTab}
            opening={opening} hatch={id=>void hatch(id)} preview={setPetPreview} apply={session.apply}/>}
          {data&&view==="Колесо"&&<WheelPane data={data} apply={session.apply} live={session.live} onWin={setWheelWin}
            openCollection={section=>{setTab(section);change("Коллекция");}}/>}
          {data&&view==="Прогресс"&&<section className="page-panel progress-page">
            <Journey/>
            <LearningProgress/>
            <details className="travel-stats"><summary>Статистика курса · {data.study.completed}/{data.study.total}</summary>
            <div className="section-kicker">ТВОЙ КУРС</div><h2>{data.study.completed} из {data.study.total}</h2>
            <progress value={data.study.completed} max={data.study.total} aria-label="Прогресс курса"/>
            <div className="level-strip">{Object.entries(lessonTotals).map(([level,total])=><div key={level}><strong>{level}</strong><small>{data.study.levels[level]}/{total}</small></div>)}</div>
            <div className="level-strip"><div><strong>{data.study.exams}</strong><small>зачётов сдано</small></div><div><strong>{data.study.streak}</strong><small>дней подряд</small>{data.study.bestStreak!==undefined&&<small>Рекорд: {data.study.bestStreak}</small>}</div><div><strong>{data.study.due}</strong><small>на повторение</small></div></div>
            </details>
            {settings}
            <StudySkills live={session.live} onPractice={skill=>{change("Учебник");setStudyTopic(skill);}}/>
            <h3>Взросление{current!==null?" · "+collection[current].name.split(" · ")[0]:""}</h3>
            <ol className="achievement-list">
              {stages.map(([count],i)=><li key={count} data-done={count<=growthPoints}><span aria-hidden="true">{growth===i?"◆":count<growthPoints?"✓":"◇"}</span><div><strong>{stageName(current,i)}</strong><small>{count===0?"С рождения":`${Math.min(count,growthPoints)} / ${count} очков роста`}</small></div></li>)}
            </ol>
            <h3>Достижения и награды</h3>
            <p className="rewards-explainer">Уроки, повторения, карточки и переписки открывают награды в «Коллекции».</p>
            {growth===6&&current!==null&&<button className="soft-action" onClick={()=>setPetPreview(current)}>Посмотреть цели взрослого питомца</button>}
            {data.game.mentor!=null&&<p className="mentor-note">Наставник помогает младшему питомцу получить +1 к росту за первое зачтённое занятие дня.</p>}
            <ol className="achievement-list">{rareGoals.map((goal,i)=>{
              if(goal.wheel)return null;
              const count=goalCounts(data.game,data.study)[i];
              const required=lessonGate(goal);
              const done=count>=goal.target&&data.study.completed>=required&&practiceMet(data.study.practice,goal.practice);
              const entry=collection[rarePetId(goal,i)];
              const hint=goalHint(goal);
              return <li key={goal.id} data-done={done}><span aria-hidden="true">{done?"✓":"◇"}</span><div><strong>{goal.label}</strong><small>{done?"Выполнено":[`${Math.min(count,goal.target)} из ${goal.target}`,...(required?[`${Math.min(data.study.completed,required)}/${required} уроков`]:[]),...practiceStatus(data.study.practice,goal.practice??{})].join(" · ")}</small>{hint&&!done&&<small>{hint}</small>}<small className="reward-hint">Награда · {entry.hidden||goal.id==="secret"?"секретное яйцо":"яйцо «"+entry.name+"»"}</small></div></li>;
            })}</ol>
          </section>}
          </>}
          </LearningContext.Provider>
        </div>
      </div>
      {shop&&data&&<Market game={data.game} serverTime={data.serverTime} apply={session.apply} close={()=>store(false)} earn={()=>{store(false);change("Учебник")}}/>}
      {oceanGift&&!shop&&<div className="reward-layer"><section className="reward-card" role="dialog" aria-modal="true" aria-label="Новое в Ocean!">
        <strong>Новое в Ocean!</strong><NewOcean {...oceanGift}/><button autoFocus className="primary-action" onClick={()=>gift(undefined)}>Продолжить</button>
      </section></div>}
      {toast&&!modalOpen&&<div className="game-toast" role="status">{toast}</div>}
      {data&&petPreview!==null&&<PetCollectionPreview key={petPreview} id={petPreview} origin={collectionPetOrigin(data.game,petPreview)} points={data.game.growth?.[petPreview]??0}
        career={data.game.mastery?.[petPreview]??{}} mentor={data.game.mentor===petPreview} skin={data.game.skins[petPreview]} close={()=>setPetPreview(null)}
        activate={async()=>{if(await session.apply({op:"selectPet",pet:petPreview})){setPetPreview(null);change("Домик");}}}
        setMentor={()=>void session.apply({op:"mentor",pet:data.game.mentor===petPreview?null:petPreview})}/>}
      {newPet!==null&&<div className="reward-layer"><section className="reward-card" role="dialog" aria-modal="true" aria-label="Новый питомец" data-hatch="true">
        <span className="reward-emblem" aria-hidden="true">✦</span><strong>Из яйца появился питомец!</strong>
        <HorseArt index={newPet} stage={0}/><p className="reward-name">{collection[newPet].name}</p>
        <Badge level={rarity("pets",newPet)}/><p className="breed-description">{collection[newPet].description}</p>
        <button autoFocus className="primary-action" onClick={()=>setNewPet(null)}>Познакомиться</button>
        {data&&!data.notifications&&data.game.owned.length===1&&<button className="soft-action" onClick={()=>notify(true)}>Сообщать, если нужен уход</button>}
      </section></div>}
      {wheelWin&&<WheelCelebration win={wheelWin} close={closeWheelWin} hasPet={current!==null}
        openCollection={section=>{setWheelWin(null);setTab(section);change("Коллекция");}}
        openFood={()=>{setWheelWin(null);change("Домик",current!==null);}}/>}
      {!wheelWin&&notice&&lessonReward&&<div className="reward-layer"><section className="reward-card celebration" role="dialog" aria-modal="true" aria-label="Награды за занятие">
        <StudyMark kind={lessonReward.growth>0?"growth":"food"}/><strong>Занятие пройдено!</strong>
        <ul>{!!lessonReward.coins&&<li>+{lessonReward.coins} BC</li>}{lessonReward.growth>0&&<li>Очки роста: +{lessonReward.growth}{lessonReward.multiplier>1?` · угощение ×${lessonReward.multiplier}`:""}</li>}
          {lessonReward.foods.map(food=><li key={food}>{food==="hay"?"Сено · +1 порция":`${foodRewards[food].name} · рост ×${foodRewards[food].multiplier}`}</li>)}</ul>
        {collectionNotice&&<ul>{collectionNotice.items.map((item,index)=><li key={index}>{item}</li>)}</ul>}
        <button autoFocus className="primary-action" onClick={()=>{setCollectionNotice(null);setLessonReward(null);change("Домик",current!==null&&lessonReward.foods.length>0)}}>{current===null?"К яйцу":lessonReward.foods.length?"Угостить питомца":"К питомцу"}</button>
        <button className="soft-action" onClick={()=>setLessonReward(null)}>К уроку</button>
      </section></div>}
      {!wheelWin&&notice&&!lessonReward&&collectionNotice&&<div className="reward-layer"><section className="reward-card celebration" role="dialog" aria-modal="true" aria-label="Открытие в коллекции">
        <StudyMark kind="collection"/><strong>Новое в коллекции!</strong>
        <ul>{collectionNotice.items.map((item,index)=><li key={index}>{item}</li>)}</ul>
        <button autoFocus className="primary-action" onClick={()=>{setTab(collectionNotice.tab);setCollectionNotice(null);change("Коллекция");}}>В коллекцию</button>
        <button className="soft-action" onClick={()=>setCollectionNotice(null)}>Продолжить</button>
      </section></div>}
      <nav className="app-nav" aria-label="Разделы Brezel" inert={modalOpen||switching}>{tabs.map(([item,label,icon])=><button key={item} aria-current={view===item?"page":undefined} aria-label={item==="Коллекция"&&eggCount?`Коллекция, яиц к вылуплению: ${eggCount}`:undefined}
        onClick={()=>{if(item==="Коллекция"&&view!==item&&eggCount)setTab("pets");change(item);}}>
          <span className="tab-icon" aria-hidden="true"><Icon name={ocean&&item==="Домик"?"fish":icon}/>
          {item==="Коллекция"&&eggCount>0&&<span className="egg-count">{eggCount}</span>}
        </span><span>{ocean&&item==="Домик"?"Океан":label}</span>
      </button>)}</nav>
    </section></div>
  </main>;
}
