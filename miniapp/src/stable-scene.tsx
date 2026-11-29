import { useEffect, useRef, useState, type CSSProperties } from "react";
import { HorseMotion } from "./motion";
import { HorseTalk } from "./horse-talk";
import { FoodArt } from "./egg-visual";
import {foodBoostUses,foodRewards,type CareAction,type Dropping,type FoodBoost,type Needs} from "./game-client";
import { findPlace, locationGround, LocationArt, LocationMotion } from "./places";
import {playCue} from "./retro-audio";
import { collection,isCat } from "./catalog";
import {petMotionProfile} from "./pet-motion-profile";

import {petActions,type PetAction as Action} from "./pet-actions";

const foods = {
  hay: {name:"Сено", reaction:"Опускает голову к сену"},
  carrot: {name:"Морковь", reaction:"Хрустит морковкой"},
  apple: {name:"Яблоко", reaction:"Откусывает яблоко"},
  oats: {name:"Овёс", reaction:"Жуёт овёс"},
  brezel: {name:"Брецель", reaction:"Тянется за брецелем"},
} as const;
type Food = keyof typeof foods;
type Treat = Exclude<Food,"hay">;
const treatIds: Treat[] = ["carrot","apple","oats","brezel"];
const touchZones = {
  muzzle:{name:"Погладить морду", moves:["sniff","nod","nuzzle","lick","giggle","bashful"]},
  mane:{name:"Погладить гриву", moves:["ears","groom","shake","happy","content"]},
  flank:{name:"Погладить бок", moves:["pet","sidestep","stretch","victory","eager"]},
  tail:{name:"Коснуться хвоста", moves:["tail","sidestep","perk","startle"]},
} as const satisfies Record<string,{name:string;moves:readonly Action[]}>;
type Zone = keyof typeof touchZones;
const touchIds: Zone[] = ["muzzle","mane","flank","tail"];
const rhythm: readonly Action[] = [
  "look","curious","walk","walk","walk","blink","sniff","sniff","graze","graze","ears","tail",
  "trot","trot","prance","shake","stretch","scratch","content","drowsy","nap","nap","nap","perk",
  "gallop","gallop","gallop","sniff","roll","roll","drink","drink","proud","tail","curious","yawn","lick","giggle","eager","paw",
];
export type Care = {ticks:number;touches:Record<Zone,number>;position:{x:number;direction:number}};
function initialCare():Care {
  return {ticks:0,touches:{muzzle:0,mane:0,flank:0,tail:0},position:{x:50,direction:1}};
}
type StableProps = {breed:number;horse:string;location:string;needs:Needs;inventory:Record<Food,number>;skin:string;growth:number;growthLabel:string;
  foodBoost?:FoodBoost;foodStudyDays:number;
  serverTime:number;nightStartsAt?:number;nightEndsAt?:number;droppings:readonly Dropping[];readyForMess:number;onDrop:(x:number,y:number)=>Promise<unknown>;
  hayRestockAt?:number;hayLessons?:number;
  talkOpen:boolean;onTalk:(opened:boolean)=>void;onCare:(action:CareAction,food?:Food)=>Promise<boolean>;memory:Record<string,Care>};
type Ball = {phase:"ready"|"rolling"|"caught";x:number;start:number;target:number;time:number};
type Command = {action:Action;until:number;food?:Food};
const movement:Partial<Record<Action,number>>={walk:8,trot:14,gallop:23,play:19,call:10,sidestep:4,prance:2.5,paw:0};
const serverActions:Partial<Record<Action,CareAction>>={walk:"walk",clean:"clean",groom:"groom",drink:"drink",pet:"pet",nap:"sleep"};
const careMeters=[["satiety","Сытость"],["mood","Настроение"],["hydration","Вода"],["energy","Энергия"],["hygiene","Чистота"]] as const;

export function StableScene({breed,horse,location,needs,inventory,skin,growth,growthLabel,foodBoost,foodStudyDays,serverTime,nightStartsAt=0,nightEndsAt=0,droppings,readyForMess,onDrop,talkOpen,onTalk,onCare,memory,hayRestockAt=0,hayLessons=0}:StableProps) {
  const [care,setCare] = useState(() => memory[horse] ?? initialCare());
  const [command,setCommand] = useState<Command|null>(null);
  const [ball,setBall]=useState<Ball|null>(null);
  const ballState=useRef<Ball|null>(null);
  const ballElement=useRef<HTMLButtonElement>(null);
  const playAward=useRef<()=>void>(()=>{});
  function setGameBall(value:Ball|null) {
    ballState.current=value;
    setBall(value);
  }
  const [feedMenu,setFeedMenu] = useState(false);
  const [reaction,setReaction]=useState<{face:string;label:string;kind:"happy"|"sad"|"calm";id:number}|null>(null);
  const reactionIndex=useRef(0);
  const previousMood=useRef<number|null>(null);
  const idleSad=useRef(0);
  const place = findPlace(location);
  const [pathLeft,pathRight,ground]=locationGround(place);
  const mid=(pathLeft+pathRight)/2;
  const sceneRef=useRef<HTMLDivElement>(null);
  const actorRef=useRef<HTMLDivElement>(null);
  const route=useRef({...care.position,velocity:0,action:"look" as Action,speed:1,pathLeft,pathRight});
  route.current.pathLeft=pathLeft;
  route.current.pathRight=pathRight;
  const [clock,setClock]=useState(()=>Date.now());
  const observedAt=useRef({serverTime,local:Date.now()});
  if(observedAt.current.serverTime!==serverTime)observedAt.current={serverTime,local:Date.now()};
  const serverNow=serverTime+Math.max(0,clock-observedAt.current.local)/1000;
  const hayMinutes=Math.max(0,Math.ceil((hayRestockAt-serverNow)/60));
  const hayWait=hayMinutes>=60?`${Math.floor(hayMinutes/60)} ч ${hayMinutes%60} мин`:`${hayMinutes} мин`;
  const nightSleep=nightStartsAt<=serverNow&&serverNow<nightEndsAt;
  const sleeping=nightSleep||needs.sleepUntil>serverNow;
  const [pending,setPending]=useState<(Dropping&{location:string})|null>(null);
  const dropBusy=useRef(false);
  const blockedUntil=useRef(0);
  const onDropRef=useRef(onDrop);
  onDropRef.current=onDrop;
  const localDroppings=droppings;
  const currentDrop=pending?.location===location?pending:null;
  const visibleDroppings=currentDrop?[...localDroppings,currentDrop]:localDroppings;
  const active = command && care.ticks < command.until ? command : null;
  const cycle = care.ticks < rhythm.length ? care.ticks : (care.ticks + breed % 7) % rhythm.length;
  const idle=needs.satiety<31&&["look","curious","perk"].includes(rhythm[cycle])?"impatient":rhythm[cycle];
  const action = sleeping?"nap":ball?.phase==="rolling"?"play":ball?.phase==="ready"?"eager":active?.action ?? (currentDrop?"poop":reaction?.kind==="sad"?"sad":talkOpen?"talk":idle);
  route.current.action=action;
  const special = collection[breed]?.special;
  const periodFactor=[.69,.76,.89,.96,1,1.05,1.02][growth]??1;
  const animalFactor=breed===34?.57:breed===33||breed===42?.78:breed===30||breed===35?1.12:1;
  route.current.speed=periodFactor*animalFactor*petMotionProfile(special).travel;
  const snack = active?.food;
  const cat=isCat(special);
  const mood = nightSleep?"Спит до 08:00":sleeping?"Спит":localDroppings.length>=3?"Недоволен грязью":needs.satiety<=50?"Голоден":needs.hydration<=50?"Хочет пить":localDroppings.length>1?"Пора убрать":needs.mood<35?"Скучает":needs.mood>=68?"Доволен":"Любопытствует";
  const resting = action === "rest" || action === "nap";
  const actionLabel = snack?foods[snack].reaction:ball?.phase==="caught"?"Питомец поймал мяч":
    special==="elephant"&&action==="gallop"?"Спешит тяжёлым шагом":special==="elephant"&&action==="drink"?"Набирает воду хоботом":
    cat&&action==="paw"?"Скребёт лапой":cat&&action==="gallop"?"Носится по двору":cat&&action==="graze"?"Нюхает землю":petActions[action];
  playAward.current=()=>{
    setCommand({action:"victory",until:care.ticks+3});
    void onCare("play").then(ok=>{
      if(ok){react("✧","Питомец поймал мяч");playCue("happy");}
    });
  };

  useEffect(()=>{
    const actor=actorRef.current;
    if(!actor)return;
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
    let last=0,id=0;
    function animate(now:number){
      if(actor) {
        const state=route.current;
        const interval=last?Math.min(.042,(now-last)/1000):0;
        last=now;
        const speed=reduce.matches?0:(movement[state.action]??0)*state.speed;
        const rolling=ballState.current?.phase==="rolling"?ballState.current:null;
        if(rolling){
          const t=Math.min(1,Math.max(0,(now-rolling.time)/900));
          const drift=1-Math.pow(1-t,2.3);
          const x=rolling.start+(rolling.target-rolling.start)*drift;
          ballElement.current?.style.setProperty("--ball-x",x+"%");
          ballElement.current?.style.setProperty("--ball-spin",String(540*drift)+"deg");
          if(t>=1&&(Math.abs(state.x-rolling.target)<4||reduce.matches)){
            setGameBall({...rolling,x:rolling.target,phase:"caught"});
            playAward.current();
          }
        }
        const {pathLeft,pathRight}=state;
        const middle=(pathLeft+pathRight)/2;
        if(!rolling&&speed&&((state.x>pathRight-2&&state.direction>0)||(state.x<pathLeft+2&&state.direction<0)))state.direction*=-1;
        if(state.action==="call"&&Math.abs(state.x-middle)>1)state.direction=state.x>middle?-1:1;
        if(rolling&&Math.abs(rolling.target-state.x)>2)state.direction=rolling.target>state.x?1:-1;
        const cruise=rolling&&!reduce.matches?Math.min(27,Math.abs(rolling.target-state.x)*5):speed;
        const goal=state.action==="call"&&Math.abs(state.x-middle)<=1?0:cruise*state.direction;
        state.velocity+=(goal-state.velocity)*(1-Math.exp(-interval*13));
        state.x=Math.max(pathLeft,Math.min(pathRight,state.x+state.velocity*interval));
        actor.parentElement?.style.setProperty("--world-x",state.x+"%");
        actor.style.setProperty("--actor-x",state.x+"%");
        actor.dataset.face=state.direction<0?"left":"right";
        care.position.x=state.x;
        care.position.direction=state.direction;
      }
      id=requestAnimationFrame(animate);
    }
    id=requestAnimationFrame(animate);
    return()=>cancelAnimationFrame(id);
  },[]);
  useEffect(()=>{
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      if(!document.hidden)setCare(previous=>({...previous,ticks:previous.ticks+1}));
    },1100);
    return()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(document.hidden||sleeping||active||dropBusy.current||localDroppings.length>=8||serverNow<Math.max(readyForMess,blockedUntil.current))return;
    const stage=sceneRef.current?.getBoundingClientRect();
    const actor=actorRef.current?.getBoundingClientRect();
    if(!stage||!actor||stage.width<=0||stage.height<=0)return;
    const facing=actorRef.current?.dataset.face;
    const x=Math.max(pathLeft,Math.min(pathRight,100*(actor.left+actor.width*(facing==="left"?.75:.25)-stage.left)/stage.width));
    const y=ground;
    dropBusy.current=true;
    blockedUntil.current=serverNow+12;
    setPending({id:-1,x,y,location});
  },[serverNow,readyForMess,location,sleeping,active,localDroppings.length,ground,pathLeft,pathRight]);
  useEffect(()=>{
    if(!pending)return;
    if(pending.location!==location){setPending(null);dropBusy.current=false;return;}
    const timer=window.setTimeout(()=>{
      void onDropRef.current(pending.x,pending.y).finally(()=>{setPending(null);dropBusy.current=false;});
    },900);
    return()=>window.clearTimeout(timer);
  },[pending,location]);
  useEffect(() => {memory[horse] = care;},[care,horse,memory]);

  useEffect(()=>{
    if(!reaction)return;
    const timer=window.setTimeout(()=>setReaction(null),2200);
    return()=>window.clearTimeout(timer);
  },[reaction]);
  useEffect(()=>{
    const prior=previousMood.current;
    previousMood.current=needs.mood;
    if(sleeping||needs.mood>=45)return;
    if((prior===null||prior>=45||prior-needs.mood>=10)&&Date.now()>idleSad.current){
      idleSad.current=Date.now()+60_000;
      react("☹","Скучает. Погладь или поиграй.","sad");
      if(prior!==null)playCue("sad");
    }
  },[needs.mood,sleeping]);
  useEffect(()=>{
    if(!sleeping&&localDroppings.length>=3)react("☹","Во дворе грязно. Пора убрать.","sad");
  },[localDroppings.length,sleeping]);
  function react(face:string,label:string,kind:"happy"|"sad"|"calm"="happy"){
    setReaction({face,label,kind,id:++reactionIndex.current});
  }
  const careReactions:Partial<Record<CareAction,readonly [string,string]>>={
    pet:["♥","Рад ласке"],play:["✧","Весело играет"],drink:["♡","Рад воде"],clean:["☺","Рад чистоте"],
    wash:["✧","Рад, что его помыли"],groom:["♥","Любит, когда чешут гриву"],walk:["☺","Рад прогулке"],
    sleep:["☾","Устроился спать"],wake:["☀","Проснулся"]
  };
  useEffect(()=>{setGameBall(null);},[sleeping,location,talkOpen]);

  function openBall() {
    if(sleeping)return;
    const current=route.current.x;
    const side=current<mid?1:-1;
    const x=Math.max(pathLeft+2,Math.min(pathRight-2,current+side*Math.min(15,(pathRight-pathLeft)*.28)));
    setCommand(null);
    setGameBall({phase:"ready",x,start:x,target:side>0?pathRight-2:pathLeft+2,time:0});
    playCue("tap");
  }
  function rollBall() {
    if(ballState.current?.phase!=="ready")return;
    setGameBall({...ballState.current,phase:"rolling",time:performance.now()});
    playCue("tap");
  }

  function interact(next:Action, actionOverride?:CareAction) {
    const persist=actionOverride??serverActions[next];
    if(ballState.current)setGameBall(null);
    if(sleeping&&persist!=="pet"&&(nightSleep||persist!=="wake"))return;
    if(persist)void onCare(persist).then(accepted=>{
      const result=careReactions[persist];
      if(!accepted||!result)return;
      react(result[0],result[1],persist==="sleep"?"calm":"happy");
      playCue(persist==="sleep"?"sleep":"happy");
    });
    setCommand({action:next,until:care.ticks+(next==="walk"||next==="play"||next==="gallop"?5:3)});
  }

  function touch(zone:Zone) {
    void onCare("pet").then(accepted=>{if(accepted){react("♥",resting?"Довольно шевелит ушами":"Рад прикосновению");playCue("happy");}});
    const options = touchZones[zone].moves;
    const next = resting ? (zone === "tail" ? "tail" : "ears") : options[(care.touches[zone]+breed)%options.length];
    setCommand({action:next,until:care.ticks+2});
    setCare(previous => ({
      ...previous,
      touches:{...previous.touches,[zone]:previous.touches[zone]+1},
    }));
  }
  function feed(id:Food) {
    if (sleeping||!inventory[id]) return;
    if(ballState.current)setGameBall(null);
    void onCare("feed",id).then(accepted=>{if(accepted){react("☺",`Рад угощению · ${foods[id].name}`);playCue("feed");}});
    setCommand({action:"eat",until:care.ticks+3,food:id});
  }

  return <section className="live-stable" aria-label="Уход за питомцем">
    <div className="stable-scene" ref={sceneRef} data-action={action} data-weather={place[5]} data-art={breed>=6?"atlas":"legacy"} data-snack={snack} data-special={special} data-sleep={sleeping} data-skin={skin} data-growth={growth}
      style={{"--ground-y":ground+"%","--path-left":pathLeft+"%","--path-right":pathRight+"%","--origin-x":mid+"%"} as CSSProperties}>
      <div className="scenery"><LocationArt place={place}/></div>
      <LocationMotion place={place}/>
      {visibleDroppings.map((item,index)=>{
        const stack=visibleDroppings.slice(0,index).filter(other=>Math.abs(other.x-item.x)<7).length;
        return <span key={item.id} className="manure-spot" data-drop-id={item.id} data-falling={currentDrop?.id===item.id}
          data-old={serverNow-item.id>1800&&item.id>0} style={{left:Math.max(pathLeft,Math.min(pathRight,item.x))+"%",top:ground+"%",
            "--pile-x":(stack?((stack%3)-1)*7:0)+"px","--pile-y":Math.min(stack,4)*3+"px",zIndex:2+Math.min(stack,3)} as CSSProperties}
          aria-label="Навоз"><i/><i/><i/>{(stack>=2||(index===0&&localDroppings.length>=3))&&<b aria-hidden="true"/>}</span>;
      })}
      <div className="horse-actor" ref={actorRef}>
        <HorseMotion index={breed} action={action} snack={snack} growth={growth} skin={skin} sleepingTouch={sleeping&&active?.action==="ears"}/>
        {touchIds.map(zone=><button key={zone} type="button" className="touch-zone" data-zone={zone} onClick={()=>touch(zone)} aria-label={touchZones[zone].name} />)}
        {reaction&&<span className="pet-reaction" data-kind={reaction.kind} key={reaction.id} role="status" aria-label={reaction.label}>
          <span aria-hidden="true">{reaction.face}</span>
        </span>}
        {resting&&<span className="sleep-note" aria-hidden="true">z</span>}
      </div>
      {resting&&sleeping&&<span className="night-wash" aria-hidden="true"/>}
      {special==="stinky"&&<span className="tiny-odor" aria-hidden="true"><i/><i/><i/></span>}
      {special==="mango"&&(snack||feedMenu)&&<span className="mango-shine" aria-hidden="true">✧</span>}
      {ball&&<button ref={ballElement} className="yard-ball" data-phase={ball.phase} type="button"
        style={{left:ball.phase==="rolling"?"var(--ball-x, "+ball.x+"%)":ball.x+"%"}}
        aria-label="Покатить мяч" disabled={ball.phase!=="ready"} onClick={rollBall}/>}
      {snack&&<span className="feed-tray" aria-hidden="true"><FoodArt name={snack}/></span>}
      {action==="drink"&&<span className="water-bucket" aria-hidden="true"><FoodArt name="water"/></span>}
      {["pet","nuzzle","groom"].includes(action)&&<span className="care-spark" aria-hidden="true">♥</span>}
      {["trot","gallop","roll","shake","prance","scratch"].includes(action)&&<span className="dust-effect" aria-hidden="true"><i/><i/><i/></span>}
      {action==="clean"&&<span className="clean-effect" aria-hidden="true">✦</span>}
      <div className="scene-captions"><span className="scene-place">{location}</span><span className="scene-activity">{actionLabel}</span></div>
    </div>
    <div className="stable-toolbar">
    {ball&&<div className="ball-panel">
      <div role="status"><strong>{ball.phase==="caught"?"Мяч пойман!":"Игра с мячом"}</strong>
      <small>{ball.phase==="ready"?"Нажми на мяч во дворе или покати его кнопкой.":ball.phase==="rolling"?"Питомец бежит за мячом.":"Питомец доволен. Можно сыграть ещё."}</small></div>
      {ball.phase==="ready"&&<button className="soft-action" onClick={rollBall}>Покатить</button>}
      {ball.phase==="caught"&&<button className="soft-action" onClick={openBall}>Ещё бросок</button>}
      <button className="soft-action" onClick={()=>setGameBall(null)} aria-label="Закончить игру">×</button>
    </div>}
    <button type="button" className="talk-entry" disabled={nightSleep} onClick={()=>onTalk(true)}><span aria-hidden="true">•••</span> Поговорить</button>
    {talkOpen&&<HorseTalk horse={horse} breed={breed} close={()=>onTalk(false)}/>}
    <div className="care-summary">
      <div className="pet-id"><strong>{horse.split(" · ")[0]}</strong>{horse.includes(" · ")&&<small>{horse.split(" · ")[1]}</small>}</div>
      <span>{mood}</span>
    </div>
    <div className="care-meters">
      {careMeters.map(([key,label])=>{
        const value=needs[key];
        const severity=value<=30?"critical":value<=60?"low":"good";
        const status=severity==="critical"?"Критично":severity==="low"?"Низкий уровень":"В норме";
        return <label key={key}><span className="care-meter-title">{label}<small aria-hidden="true">{value}%</small></span>
          <meter min="0" max="100" value={value} data-severity={severity} aria-valuetext={`${value}% · ${status}`}/></label>;
      })}
      <div className="growth-chip">{growthLabel}</div>
    </div>
    {foodBoost&&<p className="growth-bonus" role="status"><strong>Рост ×{foodRewards[foodBoost.food].multiplier}</strong> · осталось занятий: {foodBoost.uses}</p>}
    <div className="care-buttons care-primary">
      <button type="button" disabled={sleeping} onClick={()=>interact("walk")}><i className="care-icon" data-icon="walk" aria-hidden="true">↗</i>Гулять</button>
      <button type="button" disabled={sleeping} aria-pressed={Boolean(ball)} onClick={()=>ball?setGameBall(null):openBall()}><i className="care-icon" data-icon="play" aria-hidden="true">●</i>Играть</button>
      <button type="button" onClick={()=>interact("pet")}><i className="care-icon" data-icon="pet" aria-hidden="true">♥</i>Гладить</button>
      <button type="button" disabled={sleeping} onClick={()=>setFeedMenu(!feedMenu)} aria-expanded={feedMenu}><i className="care-icon" data-icon="food" aria-hidden="true">◈</i>Корм</button>
      <button type="button" disabled={sleeping||!localDroppings.length} onClick={()=>interact("clean")}><i className="care-icon" data-icon="clean" aria-hidden="true">✦</i>Убрать{localDroppings.length>0&&<b aria-label={String(localDroppings.length)}>{localDroppings.length}</b>}</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("drink")}><i className="care-icon" aria-hidden="true">◕</i>Напоить</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("groom")}><i className="care-icon" aria-hidden="true">▤</i>Расчесать</button>
      <button type="button" disabled={nightSleep} onClick={()=>sleeping?interact("perk","wake"):interact("nap")}><i className="care-icon" aria-hidden="true">☾</i>{nightSleep?"До 08:00":sleeping?"Разбудить":"Сон"}</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("shake","wash")}><i className="care-icon" aria-hidden="true">≈</i>Помыть</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("call")}><i className="care-icon" aria-hidden="true">❯</i>Позвать</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("gallop")}><i className="care-icon" aria-hidden="true">»</i>Бежать</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("look","checkup")}><i className="care-icon" aria-hidden="true">⊕</i>Осмотреть</button>
    </div>
    {feedMenu&&<div className="feed-menu" role="group" aria-label="Корм и лакомства">
      <p className="feed-explainer">Сено пополняется каждые 6 часов до трёх порций. За три новых пройденных урока даём ещё порцию ({hayLessons}/3).</p>
      <p className="feed-explainer">«Занятие на сегодня» приносит лакомства. Они ускоряют рост на {foodBoostUses} занятия.</p>
      {(["hay",...treatIds] as Food[]).map(id=>{
        const count = inventory[id];
        const reward=id==="hay"?null:foodRewards[id];
        const next=reward?reward.days-foodStudyDays%reward.days:0;
        return <button key={id} type="button" disabled={sleeping||!count||Boolean(reward&&foodBoost)} onClick={()=>feed(id)}>
          <FoodArt name={id}/> <span>{foods[id].name} · {count}</span>
          <small>{reward?`${growth===6?"Уход":`Рост ×${reward.multiplier}`} · до награды: ${next} дн.`:hayRestockAt?(hayMinutes?`Следующая порция через ${hayWait}`:"Порция скоро появится"):"Для сытости"}</small>
        </button>;
      })}
    </div>}
    </div>
  </section>;
}
