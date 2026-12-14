import {Sweep,YardTool} from "./yard-tools";
import {performRoutine} from "./trick-motion";
import {usePet3D} from "./pet-mode";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { HorseMotion } from "./motion";
import { HorseTalk } from "./horse-talk";
import { FoodArt } from "./egg-visual";
import {foodBoostUses,foodRewards,type CareAction,type CareVisit,type Dropping,type FoodBoost,type Needs,type Snapshot,type Trick,type TrickCue,type Yard} from "./game-client";
import {YardTricks} from "./yard-tricks";
import yardActivities from "../../app/yard_activities.json";
import { findPlace, locationGround, YardLocation } from "./places";
import {playCue} from "./retro-audio";
import { collection,isCat } from "./catalog";
import {petMotionProfile} from "./pet-motion-profile";

import {petActions,type PetAction as Action} from "./pet-actions";
import {petLine,type SpeechMood} from "./pet-speech";

const effects:Record<string,string>={feed:"✨♥✨",drink:"💧💦💧",groom:"✨✦✨",clean:"✨✦✨",wash:"💧💦💧",checkup:"💓♥💓",walk:"🐾🐾🐾",gallop:"💨💨💨",call:"♪♫♪",pet:"💕💗💕",sleep:"zzz",wake:"✨☀✨"};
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
  foodBoost?:FoodBoost;foodStudyDays:number;visit?:CareVisit;yard?:Yard|null;
  serverTime:number;nightStartsAt?:number;nightEndsAt?:number;droppings:readonly Dropping[];readyForMess:number;onDrop:(x:number,y:number)=>Promise<unknown>;
  hayRestockAt?:number;hayLessons?:number;
  initialFeedOpen?:boolean;growthPotions:number;onGrowthPotion:()=>Promise<Snapshot|null>;
  talkOpen:boolean;onTalk:(opened:boolean)=>void;onCare:(action:CareAction,food?:Food)=>Promise<Snapshot|null>;
  onTrick:(trick:Trick,sequence?:TrickCue[])=>Promise<Snapshot|null>;memory:Record<string,Care>};
type Ball = {phase:"ready"|"rolling"|"caught";x:number;start:number;target:number;time:number;approach?:boolean};
type Command = {trick?:Trick;effect?:string;piles?:Dropping[];action:Action;until:number;food?:Food};
const movement:Partial<Record<Action,number>>={walk:8,trot:14,gallop:23,play:19,call:10,sidestep:4,prance:2.5,paw:0};
const serverActions:Partial<Record<Action,CareAction>>={walk:"walk",clean:"clean",groom:"groom",drink:"drink",pet:"pet",nap:"sleep"};
const careSpeech:Partial<Record<CareAction,SpeechMood>>={
  pet:"affection",groom:"groomed",drink:"water",clean:"clean",wash:"fresh",walk:"walk",wake:"wake",
};
const careMeters=[["satiety","Сытость"],["mood","Настроение"],["hydration","Вода"],["energy","Энергия"],["hygiene","Чистота"]] as const;
const yardRequests={drink:["Хочу пить","Напоить"],groom:["Почеши меня щёткой","Расчесать"],pet:["Погладь меня","Погладить"],feed:["Хочу поесть","Дать сено"]} as const;

export function StableScene({breed,horse,location,needs,inventory,skin,growth,growthLabel,foodBoost,foodStudyDays,visit,yard,serverTime,nightStartsAt=0,nightEndsAt=0,droppings,readyForMess,onDrop,talkOpen,onTalk,onCare,onTrick,memory,hayRestockAt=0,hayLessons=0,initialFeedOpen=false,growthPotions,onGrowthPotion}:StableProps) {
  const [care,setCare] = useState(() => memory[horse] ?? initialCare());
  const [command,setCommand] = useState<Command|null>(null);
  const [ball,setBall]=useState<Ball|null>(null);
  const ballState=useRef<Ball|null>(null);
  const previouslyPaused=useRef(Boolean(visit?.ballPaused));
  const ballElement=useRef<HTMLButtonElement>(null);
  const playAward=useRef<()=>void>(()=>{});
  function setGameBall(value:Ball|null) {
    ballState.current=value;
    setBall(value);
  }
  const [feedMenu,setFeedMenu] = useState(initialFeedOpen);
  const [applyingPotion,setApplyingPotion]=useState(false);
  const more=useRef<HTMLDialogElement>(null);
  const feedMenuRef=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(feedMenu)feedMenuRef.current?.showModal();
  },[feedMenu]);
  const depth=usePet3D();
  const [speech,setSpeech]=useState<(ReturnType<typeof petLine>&{mood:SpeechMood;translated:boolean})|null>(null);
  const speechAt=useRef(0);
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
  const routine=!sleeping&&!ball&&!talkOpen?active?.trick:undefined;
  const [pose,setPose]=useState<Action>("proud");
  useEffect(()=>{
    if(!routine||!actorRef.current)return;
    return performRoutine(routine,actorRef.current,setPose,()=>setCommand(null));
  },[routine,command,depth]);
  useEffect(()=>{
    if(!yard||!care.ticks||care.ticks%39||active||talkOpen||sleeping||ball||currentDrop||
      needs.energy<45||needs.mood<50||document.hidden||sceneRef.current?.parentElement?.querySelector(".yard-trick-dock[open]"))return;
    const learned=(Object.keys(yard.tricks) as Trick[]).filter(t=>yard.tricks[t].sessions>=yardActivities.trickDays);
    if(learned.length)setCommand({action:"proud",trick:learned[Math.floor(Math.random()*learned.length)],until:Infinity});
  },[care.ticks]);
  const cycle = care.ticks < rhythm.length ? care.ticks : (care.ticks + breed % 7) % rhythm.length;
  const [weak,label]=careMeters.reduce((a,b)=>needs[a[0]]<=needs[b[0]]?a:b);
  const advice={satiety:"Пора поесть",hydration:"Нужна вода",mood:"Давай поиграем",energy:"Пора поспать",hygiene:"Пора помыться"};
  const gestures={satiety:"graze",hydration:"lick",mood:"sad",energy:"yawn",hygiene:"scratch"} as const;
  const idle=needs[weak]<40&&cycle%4<2?gestures[weak]:visit?.ballPaused?"rest":visit?.remaining?"sad":needs.satiety<31&&["look","curious","perk"].includes(rhythm[cycle])?"impatient":rhythm[cycle];
  const approaching=ball?.phase==="ready"&&ball.approach&&Math.abs(route.current.x-ball.x)>6;
  const action = sleeping?"nap":ball?.phase==="rolling"?"play":ball?.phase==="ready"?approaching?"walk":"eager":routine?pose:active?.action ?? (currentDrop?"poop":reaction?.kind==="sad"?"sad":talkOpen?"talk":idle);
  route.current.action=action;
  const special = collection[breed]?.special;
  const periodFactor=[.69,.76,.89,.96,1,1.05,1.02][growth]??1;
  const animalFactor=breed===34?.57:breed===33||breed===42?.78:breed===30||breed===35?1.12:1;
  route.current.speed=routine?0:(needs.energy<40?.72:1)*periodFactor*animalFactor*petMotionProfile(special).travel;
  const snack = active?.food;
  const cat=isCat(special);
  const speechMood:SpeechMood=visit?.ballPaused?"recovering":visit?.remaining?"lonely":
    localDroppings.length>=3?"dirty":needs.hydration<=35?"thirsty":needs.satiety<=35?"hungry":
    needs.energy<=25?"tired":needs.mood<35?"lonely":needs.mood>=68?"happy":"curious";
  const mood = nightSleep?"Спит до 08:00":sleeping?"Спит":visit?.ballPaused?"Отдыхает у кормушки":visit?.remaining?"Соскучился":localDroppings.length>=3?"Недоволен грязью":needs.satiety<=50?"Голоден":needs.hydration<=50?"Хочет пить":localDroppings.length>1?"Пора убрать":needs.mood<35?"Скучает":needs.mood>=68?"Доволен":"Любопытствует";
  const resting = action === "rest" || action === "nap";
  const actionLabel = routine?yardActivities.tricks[routine]:active?.effect==="wash"?"Моется":active?.effect==="checkup"?label+" "+needs[weak]+"% · "+(needs[weak]<70?advice[weak]:"Всё хорошо"):snack?foods[snack].reaction:ball?.phase==="caught"?"Питомец поймал мяч":
    special==="elephant"&&action==="gallop"?"Спешит тяжёлым шагом":special==="elephant"&&action==="drink"?"Набирает воду хоботом":
    cat&&action==="paw"?"Скребёт лапой":cat&&action==="gallop"?"Носится по двору":cat&&action==="graze"?"Нюхает землю":petActions[action];
  playAward.current=()=>{
    setCommand({action:"victory",until:care.ticks+3});
    void onCare("play").then(ok=>{
      if(ok){react("✧","Питомец поймал мяч");say("game");playCue("happy");}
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
        if(state.action==="rest"&&Math.abs(state.x-(pathLeft+3))>1)state.direction=-1;
        if(!rolling&&speed&&((state.x>pathRight-2&&state.direction>0)||(state.x<pathLeft+2&&state.direction<0)))state.direction*=-1;
        if(state.action==="call"&&Math.abs(state.x-middle)>1)state.direction=state.x>middle?-1:1;
        const waiting=ballState.current?.phase==="ready"&&ballState.current.approach?ballState.current:null;
        if(waiting)state.direction=waiting.x>state.x?1:-1;
        if(rolling&&Math.abs(rolling.target-state.x)>2)state.direction=rolling.target>state.x?1:-1;
        const cruise=rolling&&!reduce.matches?Math.min(27,Math.abs(rolling.target-state.x)*5):
          waiting?Math.min(speed,Math.max(0,Math.abs(waiting.x-state.x)-5)*3):
          !reduce.matches&&state.action==="rest"&&state.x>pathLeft+4?6:speed;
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
  function say(mood:SpeechMood){
    speechAt.current=Date.now();
    setSpeech({...petLine(mood),mood,translated:false});
  }
  useEffect(()=>{
    if(!speech)return;
    const timer=window.setTimeout(()=>setSpeech(null),6500);
    return()=>window.clearTimeout(timer);
  },[speech]);
  useEffect(()=>{
    if(sleeping||talkOpen)return;
    const greet=window.setTimeout(()=>{
      if(!document.hidden&&!speechAt.current)say(["happy","curious"].includes(speechMood)?"hello":speechMood);
    },1000);
    const timer=window.setInterval(()=>{
      if(!document.hidden&&Date.now()-speechAt.current>=22_000)say(speechMood);
    },6000);
    return()=>{window.clearTimeout(greet);window.clearInterval(timer);};
  },[sleeping,talkOpen,speechMood]);
  function react(face:string,label:string,kind:"happy"|"sad"|"calm"="happy"){
    setReaction({face,label,kind,id:++reactionIndex.current});
  }
  function fulfilled(action:CareAction,result:Snapshot){
    return yard?.request===action&&!yard.requestDone&&result.yard?.request===action&&result.yard.requestDone;
  }
  function showYardReaction(){
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sceneRef.current?.scrollIntoView({block:"start",behavior:reduced?"instant":"smooth"});
  }
  const careReactions:Partial<Record<CareAction,readonly [string,string]>>={
    pet:["♥","Рад ласке"],play:["✧","Весело играет"],drink:["♡","Рад воде"],clean:["☺","Рад чистоте"],
    wash:["✧","Рад, что его помыли"],groom:["♥","Любит, когда чешут гриву"],walk:["☺","Рад прогулке"],
    checkup:["🩺",advice[weak]],sleep:["☾","Устроился спать"],wake:["☀","Проснулся"]
  };
  useEffect(()=>{setGameBall(null);},[sleeping,location,talkOpen,visit?.ballPaused]);

  useEffect(()=>{
    const recovered=previouslyPaused.current&&visit?.done&&!visit.ballPaused;
    previouslyPaused.current=Boolean(visit?.ballPaused);
    if(recovered&&!sleeping&&!talkOpen){
      openBall(true);
      say("ready");
    }
  },[visit?.ballPaused,visit?.done,sleeping,talkOpen]);

  function openBall(approach=false) {
    if(sleeping||visit?.ballPaused)return;
    const current=route.current.x;
    const side=current<mid?1:-1;
    const x=Math.max(pathLeft+2,Math.min(pathRight-2,current+side*Math.min(15,(pathRight-pathLeft)*.28)));
    setCommand(null);
    setGameBall({phase:"ready",x,start:x,target:side>0?pathRight-2:pathLeft+2,time:0,approach});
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
    if(persist==="clean"){
      const piles=[...localDroppings].sort((a,b)=>a.x-b.x).map(item=>({...item,x:Math.max(pathLeft,Math.min(pathRight,item.x))}));
      showYardReaction();
      void onCare("clean").then(accepted=>{
        if(!accepted)return;
        setCommand({action:"clean",effect:"clean",piles,until:(memory[horse]?.ticks??care.ticks)+4});
        playCue("happy");
        say("clean");
      });
      return;
    }
    if(persist)void onCare(persist).then(accepted=>{
      const result=careReactions[persist];
      if(!accepted||!result)return;
      const thanked=fulfilled(persist,accepted);
      if(thanked)react("♥","Питомец благодарит за заботу");
      else react(result[0],result[1],persist==="sleep"?"calm":"happy");
      if(persist!=="sleep")say(thanked&&!sleeping?"thanks":careSpeech[persist]??"happy");
      playCue(persist==="sleep"?"sleep":"happy");
    });
    if(!persist)playCue("tap");
    showYardReaction();
    setCommand({action:next,effect:persist??next,until:care.ticks+(next==="walk"||next==="play"||next==="gallop"?5:3)});
  }

  function touch(zone:Zone) {
    void onCare("pet").then(accepted=>{
      if(!accepted)return;
      const thanked=fulfilled("pet",accepted);
      react("♥",thanked?"Питомец благодарит за заботу":resting?"Довольно шевелит ушами":"Рад прикосновению");
      say(thanked&&!sleeping?"thanks":"affection");
      playCue("happy");
    });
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
    void onCare("feed",id).then(accepted=>{if(accepted){
      if(accepted.yard?.favorite===id){
        if(!yard?.favorite)showYardReaction();
        react("♥",`Любимое лакомство · ${foods[id].name}`);
        say("favorite");
      }else if(fulfilled("feed",accepted)){
        react("♥","Питомец благодарит за заботу");
        say("thanks");
      }else{
        react("☺",`Рад угощению · ${foods[id].name}`);
        say("snack");
      }
      playCue("feed");
    }});
    setFeedMenu(false);
    requestAnimationFrame(showYardReaction);
    setCommand({effect:"feed",action:"eat",until:care.ticks+3,food:id});
  }
  async function givePotion() {
    if(!growthPotions||growth===6||applyingPotion)return;
    setApplyingPotion(true);
    try {
      if(await onGrowthPotion()){
        playCue("milestone");
        setFeedMenu(false);
      }
    } finally {setApplyingPotion(false);}
  }
  function playTrickCue(cue:TrickCue){
    setGameBall(null);
    const pose={call:"perk",signal:"ears",praise:"happy"} as const;
    setCommand({action:pose[cue],until:(memory[horse]?.ticks??care.ticks)+2});
    playCue("tap");
  }
  async function actTrick(trick:Trick,sequence?:TrickCue[]){
    if(sleeping)return;
    const result=await onTrick(trick,sequence);
    if(!result?.yard)return;
    setGameBall(null);
    showYardReaction();
    setCommand({action:"proud",trick,until:Infinity});
    const mastered=result.yard.tricks[trick].sessions>=yardActivities.trickDays;
    const title=yardActivities.tricks[trick];
    const message=!sequence?`Команда «${title}» выполнена`:mastered?`Питомец выучил команду «${title}»!`:"Тренировка засчитана";
    react(mastered?"★":"✧",message);
    say(!sequence?"trick":mastered?"mastered":"training");
    playCue(mastered&&sequence?"milestone":"happy");
    return message;
  }

  return <section className="live-stable" aria-label="Уход за питомцем">
    <div className="stable-scene" data-depth={depth} data-number={routine} ref={sceneRef} data-action={action} data-weather={place[5]} data-art={breed>=6?"atlas":"legacy"} data-snack={snack} data-special={special} data-sleep={sleeping} data-skin={skin} data-growth={growth}
      style={{"--ground-y":ground+"%","--path-left":pathLeft+"%","--path-right":pathRight+"%","--origin-x":mid+"%"} as CSSProperties}>
      <YardLocation place={place}/>
      {active?.piles?.length?<Sweep piles={active.piles} depth={depth}/>:null}
      {visibleDroppings.map((item,index)=>{
        const stack=visibleDroppings.slice(0,index).filter(other=>Math.abs(other.x-item.x)<7).length;
        return <span key={item.id} className="manure-spot" data-drop-id={item.id} data-falling={currentDrop?.id===item.id}
          data-old={serverNow-item.id>1800&&item.id>0} style={{left:Math.max(pathLeft,Math.min(pathRight,item.x))+"%",top:ground+"%",
            "--pile-x":(stack?((stack%3)-1)*7:0)+"px","--pile-y":Math.min(stack,4)*3+"px",zIndex:2+Math.min(stack,3)} as CSSProperties}
          aria-label="Навоз">{depth?<FoodArt name="pile"/>:<><i/><i/><i/></>}{(stack>=2||(index===0&&localDroppings.length>=3))&&<b aria-hidden="true"/>}</span>;
      })}
      <div className="horse-actor" ref={actorRef}>
        <HorseMotion index={breed} action={action} snack={snack} growth={growth} skin={skin} sleepingTouch={sleeping&&active?.action==="ears"}/>
        {active?.effect&&<YardTool effect={active.effect} depth={depth} key={active.effect+active.until}/>}
        {(routine||active?.effect)&&<div className="yard-flourish" data-effect={routine?"trick":active?.effect} key={String(active?.until)+":"+routine} aria-hidden="true">
          {Array.from(routine?"✦⭐✧🌟✦":effects[active?.effect??""]??"").map((icon,i)=><i key={i} style={{"--i":i} as CSSProperties}>{icon}</i>)}
        </div>}
        {touchIds.map(zone=><button key={zone} type="button" className="touch-zone" data-zone={zone} onClick={()=>touch(zone)} aria-label={touchZones[zone].name} />)}
        {reaction&&<span className="pet-reaction" data-kind={reaction.kind} key={reaction.id} role="status" aria-label={reaction.label}>
          <span aria-hidden="true">{reaction.face}</span>
        </span>}
        {speech&&!routine&&!talkOpen&&(!sleeping||speech.mood==="affection")&&<button type="button" className="pet-speech"
          data-mood={speech.mood} title={speech.translated?"Показать оригинал":"Показать перевод"}
          onClick={()=>setSpeech(current=>current&&{...current,translated:!current.translated})}>
          <span lang={speech.translated?"ru":"de"} aria-live="polite">{speech.translated?speech.translation:speech.line}</span>
        </button>}
        {resting&&sleeping&&<span className="sleep-note" aria-hidden="true">z</span>}
      </div>
      {resting&&sleeping&&<span className="night-wash" aria-hidden="true"/>}
      {special==="stinky"&&<span className="tiny-odor" aria-hidden="true"><i/><i/><i/></span>}
      {special==="mango"&&(snack||feedMenu)&&<span className="mango-shine" aria-hidden="true">✧</span>}
      {ball&&<button ref={ballElement} className="yard-ball" data-phase={ball.phase} type="button"
        style={{left:ball.phase==="rolling"?"var(--ball-x, "+ball.x+"%)":ball.x+"%"}}
        aria-label="Покатить мяч" disabled={ball.phase!=="ready"} onClick={rollBall}>{depth&&<FoodArt name="ball"/>}</button>}
      {snack&&<span className="feed-tray" aria-hidden="true"><FoodArt name={snack}/></span>}
      {action==="drink"&&<span className="water-bucket" aria-hidden="true"><FoodArt name="water"/></span>}
      {["pet","nuzzle","groom"].includes(action)&&<span className="care-spark" aria-hidden="true">♥</span>}
      {["trot","gallop","roll","shake","prance","scratch"].includes(action)&&<span className="dust-effect" aria-hidden="true"><i/><i/><i/></span>}
      {action==="clean"&&<span className="clean-effect" aria-hidden="true">✦</span>}
      <div className="scene-captions"><span className="scene-place">{location}</span><span className="scene-activity">{actionLabel}</span></div>
    </div>
    {yard&&<YardTricks yard={yard} hint={needs.mood>=70&&needs.energy>=70} sleeping={sleeping||Boolean(routine)} onOpen={showYardReaction} onCue={playTrickCue} onPerform={actTrick}/>}
    <div className="stable-toolbar">
    {ball&&<div className="ball-panel">
      <div role="status"><strong>{ball.phase==="caught"?"Мяч пойман!":"Игра с мячом"}</strong>
      <small>{ball.phase==="ready"?"Нажми на мяч во дворе или покати его кнопкой.":ball.phase==="rolling"?"Питомец бежит за мячом.":"Питомец доволен. Можно сыграть ещё."}</small></div>
      {ball.phase==="ready"&&<button className="soft-action" onClick={rollBall}>Покатить</button>}
      {ball.phase==="caught"&&<button className="soft-action" onClick={()=>openBall()}>Ещё бросок</button>}
      <button className="soft-action" onClick={()=>setGameBall(null)} aria-label="Закончить игру">×</button>
    </div>}
    <div className="care-meters">
      {careMeters.map(([key,label])=>{
        const value=needs[key];
        const severity=value<40?"critical":value<=60?"low":"good";
        const status=severity==="critical"?"Критично":severity==="low"?"Низкий уровень":"В норме";
        return <label key={key}><span className="care-meter-title">{label}<small aria-hidden="true">{value}%</small></span>
          <meter min="0" max="100" value={value} data-severity={severity} aria-valuetext={`${value}% · ${status}`}/></label>;
      })}
      <div className="growth-chip">{growthLabel}</div>
    </div>
    <div className="care-buttons care-primary">
      <button type="button" disabled={sleeping&&!growthPotions} onClick={()=>setFeedMenu(!feedMenu)} aria-expanded={feedMenu}><i className="care-icon" data-icon="food" aria-hidden="true">{depth?<FoodArt name="carrot"/>:"🥕"}</i>Корм</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("drink")}><i className="care-icon" aria-hidden="true">{depth?<FoodArt name="water"/>:"💧"}</i>Напоить</button>
      <button type="button" onClick={()=>interact("pet")}><i className="care-icon" data-icon="pet" aria-hidden="true">💗</i>Гладить</button>
      <button type="button" disabled={sleeping||visit?.ballPaused} aria-pressed={Boolean(ball)} onClick={()=>{if(ball)setGameBall(null);else{openBall();showYardReaction();}}}><i className="care-icon" data-icon="play" aria-hidden="true">{depth?<FoodArt name="ball"/>:"⚽"}</i>Играть</button>
      <button type="button" disabled={sleeping||!localDroppings.length} onClick={()=>interact("clean")}><i className="care-icon" data-icon="clean" aria-hidden="true">{depth?<FoodArt name="broom"/>:"🧹"}</i>Убрать{localDroppings.length>0&&<b aria-label={String(localDroppings.length)}>{localDroppings.length}</b>}</button>
    </div>
    <button type="button" className="talk-entry" disabled={nightSleep} onClick={()=>onTalk(true)}><span aria-hidden="true">•••</span> Поговорить</button>
    {talkOpen&&<HorseTalk horse={horse} breed={breed} growth={growth} close={()=>onTalk(false)}/>}
    <button type="button" className="yard-more" onClick={()=>more.current?.showModal()}>Ещё ▴</button>
    <dialog ref={more} className="yard-sheet" aria-label="Ещё действия" onClick={e=>{
      if(e.target===e.currentTarget||(e.target as HTMLElement).closest("button"))more.current?.close();
    }}>
    <header>Уход и игры<button aria-label="Закрыть">×</button></header>
    <div className="care-buttons care-primary">
      <button type="button" disabled={sleeping} onClick={()=>interact("shake","wash")}><i className="care-icon" aria-hidden="true">🫧</i>Помыть</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("groom")}><i className="care-icon" aria-hidden="true">{depth?<FoodArt name="brush"/>:"🪮"}</i>Расчесать</button>
      <button type="button" disabled={nightSleep} onClick={()=>sleeping?interact("perk","wake"):interact("nap")}><i className="care-icon" aria-hidden="true">🌙</i>{nightSleep?"До 08:00":sleeping?"Разбудить":"Сон"}</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("walk")}><i className="care-icon" data-icon="walk" aria-hidden="true">🐾</i>Гулять</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("gallop")}><i className="care-icon" aria-hidden="true">💨</i>Бежать</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("call")}><i className="care-icon" aria-hidden="true">📣</i>Позвать</button>
      <button type="button" disabled={sleeping} onClick={()=>interact("look","checkup")}><i className="care-icon" aria-hidden="true">🩺</i>Осмотреть</button>
    </div>
    <div className="care-summary">
      <div className="pet-id"><strong>{horse.split(" · ")[0]}</strong>{horse.includes(" · ")&&<small>{horse.split(" · ")[1]}</small>}</div>
      <span>{mood}</span>
    </div>
    {visit&&<p className="care-visit" role="status">{visit.remaining>0?
      `${visit.ballPaused?"Мяч пока отдыхает. ":"Питомец соскучился. "}${visit.remaining===2?(nightSleep?"Погладь питомца дважды.":"Два действия ухода: например, напои и расчеши."):"Осталось одно действие ухода: например, погладь."}`:
      visit.done?"✓ Уход на сегодня выполнен":"На сегодня достаточно одного действия ухода."}</p>}
    {yard&&<div className="yard-request" data-done={yard.requestDone}>
      <div role="status"><small>Просьба дня</small><strong>{yard.requestDone?"Питомец благодарит за заботу":yardRequests[yard.request][0]}</strong></div>
      {yard.requestDone?<span aria-hidden="true">♥</span>:
        <button type="button" className="soft-action" disabled={sleeping&&yard.request!=="pet"||yard.request==="feed"&&!inventory.hay}
          onClick={()=>yard.request==="feed"?feed("hay"):interact(yard.request)}>{yardRequests[yard.request][1]}</button>}
    </div>}
    <p className="care-visit">{needs[weak]<40&&<strong>{advice[weak]} · {needs[weak]}%<br/></strong>}
      Игры и прогулки · −{6-2*Number(needs.satiety>=70)-2*Number(needs.hydration>=70)} энергии · +{needs.hygiene>=70?20:16} настроения
      <br/><small>От 70% сытости и воды экономим по 2 энергии. Чистота от 70% даёт ещё 4 настроения.</small></p>
    {foodBoost&&<p className="growth-bonus" role="status"><strong>Рост ×{foodRewards[foodBoost.food].multiplier}</strong> · осталось занятий: {foodBoost.uses}</p>}
    </dialog>
    {feedMenu&&<dialog ref={feedMenuRef} className="feed-menu" onCancel={()=>setFeedMenu(false)}
      onClick={e=>{if(e.target===e.currentTarget)setFeedMenu(false)}} aria-label="Корм и лакомства">
      <header>Корм и лакомства<button aria-label="Закрыть" onClick={()=>setFeedMenu(false)}>×</button></header>
      {(["hay",...treatIds] as Food[]).map(id=>{
        const count = inventory[id];
        const reward=id==="hay"?null:foodRewards[id];
        const next=reward?reward.days-foodStudyDays%reward.days:0;
        return <button key={id} type="button" disabled={sleeping||!count||Boolean(reward&&foodBoost)} onClick={()=>feed(id)}>
          <FoodArt name={id}/> <span>{foods[id].name} · {count}</span>
          <small>{reward?`${growth===6?"Уход":`Рост ×${reward.multiplier}`} · до награды: ${next} дн.`:hayRestockAt?(hayMinutes?`Следующая порция через ${hayWait}`:"Порция скоро появится"):"Для сытости"}</small>
        </button>;
      })}
      {growthPotions>0&&<button className="growth-potion-feed" type="button" disabled={growth===6||applyingPotion} onClick={()=>void givePotion()}>
        <span className="growth-potion-icon" aria-hidden="true">{depth?<FoodArt name="potion"/>:"🧪"}</span><strong>Зелье роста · {growthPotions}</strong>
        <small>{growth===6?"Этот питомец уже взрослый. Выбери растущего питомца.":applyingPotion?"Даём зелье…":"Дать питомцу. Он сразу станет взрослым."}</small>
      </button>}
      <details className="feed-help"><summary>Как получить корм</summary>
      <p className="feed-explainer">Сено пополняется каждые 6 часов до трёх порций. За три новых пройденных урока даём ещё порцию ({hayLessons}/3).</p>
      <p className="feed-explainer">«Занятие на сегодня» приносит лакомства. Они ускоряют рост на {foodBoostUses} занятия.</p>
      <p className="feed-explainer">{yard?.favorite?`Любимое лакомство · ${foods[yard.favorite].name} (+${yardActivities.favoriteMood} к настроению)`:"Попробуй разные лакомства, чтобы узнать любимое."}</p>
      </details>
    </dialog>}

    </div>
  </section>;
}
