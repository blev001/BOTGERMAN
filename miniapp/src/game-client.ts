import {creditDemoDaily,creditDemoDailyTasks,demoLearning,logDemo,type Learning,type LearningOp} from "./learning";
import worlds from "../../app/worlds.json";
import {winter,winterEnd} from "./winter";
import {useCallback, useEffect, useRef, useState} from "react";
import yardActivities from "../../app/yard_activities.json";
import {balloonHorse,billionaire,lessonGate,ordinaryEggGoal,ordinaryPetCount,practiceMet,rareGoals,rarePetId,type PracticeCounts,type PracticeMode} from "./catalog";
import {masteredCount,awardDemoBlankets} from "./blankets";
import {placeUnlocked} from "./places";
import {telegram} from "./telegram-host";
import type {Lesson,StudyReward} from "./study-data";
import {demoPotion,demoSpin,updateDemoWheel,type Wheel,type WheelPrize} from "./wheel";

export type Food = "hay"|"carrot"|"apple"|"oats"|"brezel";
export type Treat = Exclude<Food,"hay">;
export type FoodBoost = {food:Treat;uses:number};
export const foodRewards={
  carrot:{name:"Морковь",days:1,multiplier:2},
  apple:{name:"Яблоко",days:3,multiplier:3},
  oats:{name:"Овёс",days:5,multiplier:4},
  brezel:{name:"Брецель",days:7,multiplier:6},
} as const satisfies Record<Treat,{name:string;days:number;multiplier:number}>;
export const foodBoostUses=3;
const hayInterval=6*3600;
const hayCap=3;
const todayKey=()=>new Date().toLocaleDateString("en-CA");
export type CareAction = "feed"|"play"|"pet"|"drink"|"clean"|"wash"|"groom"|"sleep"|"wake"|"walk"|"checkup";
export type Dropping = {id:number;x:number;y:number};
export type Needs = {satiety:number;mood:number;hydration:number;hygiene:number;energy:number;at:number;sleepUntil:number};
export type StudyProgress = {completed:number;total:number;levels:Record<string,number>;level:string;exams:number;perfectExams:number;due:number;streak:number;bestStreak?:number;completedIds?:string[];passedWeeks?:Record<string,number[]>;dailyComplete?:boolean;dailyReviewDone?:boolean;practice?:PracticeCounts};
export type World="land"|"ocean";
export type Wallet={coins:number;lifetime?:number;earned:number;day:string;seq:number;credits:string[]};
export type Sea=Game&{dailyDay?:string;bookmarks?:number[];reviews?:Record<number,{level:number;due:string}>;errors?:number[];meetings?:number[];done:number[];exams:number[];practice:Record<string,number>;yard?:Yard|null;tickets:number};
export type Game = Learning & {
  world?:World;wallet?:Wallet;tickets?:number;purchases?:number[];ocean?:Sea;
  owned:number[];eggs:number[];active:number|null;location:number;skins:Record<number,string>;blankets?:string[];
  care:Record<number,Needs>;mastery?:Record<number,Record<string,number>>;mentor?:number|null;mentorDay?:string;creditDay?:string;credits?:string[];growth:Record<number,number>;mess:Record<string,Dropping[]>;readyForMess:Record<number,number>;foods:Food[];cleans:number;balls:number;drinks:number;grooms:number;sleeps:number;inventory:Record<Food,number>;
  foodBoosts?:Partial<Record<number,FoodBoost>>;foodStudyDay?:string;foodStudyDays?:number;dailyReviewDay?:string;
  hayRestockAt?:number;hayLessons?:number;
  petYard?:Record<number,Pick<DemoYard,"tricks">>;
  careDay?:string;careSteps?:number;careRecoveries?:number;dirtyCleanups?:number;
  dailyTasksDone?:number;dailyTaskDays?:Record<string,number>;
  previewPractice?:Partial<Record<PracticeMode,string[]>>;
  previewYards?:Record<number,DemoYard>;
  wheelSpins?:Record<string,WheelPrize>;wheelLocations?:number[];growthPotions?:number;
  wheelVisitDay?:string;wheelVisitDays?:number;wheelVisitRun?:number;wheelBestVisitRun?:number;
};
export type CareVisit={done:boolean;remaining:number;ballPaused:boolean};
export type Trick=keyof typeof yardActivities.tricks;
export type TrickCue="call"|"signal"|"praise";
export function trickSequence(trick:Trick,sessions:number){
  return yardActivities.trickSequences[trick].slice(0,sessions+1+yardActivities.levels[trick]) as TrickCue[];
}
export type YardRequest="drink"|"groom"|"pet"|"feed";
export type Yard={request:YardRequest;requestDone:boolean;favorite:Treat|null;tricks:Record<Trick,{sessions:number;trainedToday:boolean}>};
type DemoYard={day:string;request:YardRequest;requestDone:boolean;favorite?:Treat;tricks:Partial<Record<Trick,{sessions:number;day:string}>>};
export type Snapshot = {paidDaily?:boolean;game:Game;careVisit?:CareVisit;yard?:Yard|null;study:StudyProgress;notifications:boolean;serverTime:number;nightStartsAt?:number;nightEndsAt?:number;wheel?:Wheel};
export type Operation = LearningOp
  | {op:"world";world:World}
  | {op:"buy";world:World;sku:string;price:number;seq:number}
  | {op:"ocean";action:Operation|{op:"bookmark";lesson:number;saved:boolean}|{op:"mistake";lesson:number}|{op:"learn";lesson:number;mode:string;answers:string[]}}
  | {op:"hatch"|"selectPet";pet:number}
  | {op:"selectLocation";location:number}
  | {op:"mentor";pet:number|null}
  | {op:"drop";x:number;y:number}
  | {op:"selectSkin";skin:string}
  | {op:"care";action:CareAction;food?:Food}
  | {op:"trainTrick";pet:number;trick:Trick;sequence:TrickCue[]}
  | {op:"showTrick";pet:number;trick:Trick}
  | {op:"spinWheel";spin:string}
  | {op:"useGrowthPotion";pet:number}
  | {op:"notify";enabled:boolean};
const storageKey="brezel-demo-v1";
export const defaultNeeds=():Needs=>({satiety:72,mood:65,hydration:76,hygiene:80,energy:85,at:Date.now()/1000,sleepUntil:0});
const time=()=>Math.floor(Date.now()/1000);
const lessonTotals:Record<string,number>={A1:72,A2:72,B1:72};
export {lessonTotals};

export class ApiError extends Error {
  constructor(message:string,readonly status:number,readonly body:unknown){super(message);}
}

export async function request<T>(path:string,body?:object|FormData,launch?:{headers:Record<string,string>;signal:AbortSignal}):Promise<T> {
  const form=body instanceof FormData;
  const response=await fetch(path,{
    method:body?"POST":"GET",
    signal:launch?.signal,
    headers:{...launch?.headers,"X-Telegram-Init-Data":telegram()?.initData??"",...(!form&&body?{"Content-Type":"application/json"}:{})},
    body:form?body:body===undefined?undefined:JSON.stringify(body),
  });
  const output=await response.json().catch(()=>null);
  if(!response.ok||output===null) {
    throw new ApiError(output?.error||(response.status>=500?"Brezel временно недоступен. Попробуй ещё раз через минуту.":"Не удалось загрузить данные."),response.status,output);
  }
  return output;
}

function randomId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(8)),byte=>byte.toString(16).padStart(2,"0")).join("");
}

async function loadGame(){
  const session=randomId();
  let device="";
  try {
    device=localStorage.getItem("brezel.device")||randomId();
    localStorage.setItem("brezel.device",device);
  } catch {}
  for(let attempt=1;attempt<=3;attempt++){
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),8000);
    try {
      return await request<Snapshot>("/api/game",undefined,{signal:controller.signal,headers:{
        "X-Brezel-Session":session,"X-Brezel-Device":device,"X-Brezel-Attempt":String(attempt),
        "X-Brezel-Platform":telegram()?.platform||"other",
      }});
    } catch(error) {
      if(error instanceof ApiError && error.status<500 && ![200,408].includes(error.status))throw error;
    } finally {window.clearTimeout(timer);}
    if(attempt<3)await new Promise(resolve=>setTimeout(resolve,attempt*750));
  }
  throw new Error("Не удалось подключиться к Brezel. Проверь интернет и попробуй ещё раз.");
}

function demoInitial():Snapshot {
  const motion=location.hash==="#motion";
  const state:Snapshot={game:{owned:motion?[31]:[],eggs:motion?[]:[Math.floor(Math.random()*ordinaryPetCount)],active:motion?31:null,location:0,skins:{},care:motion?{31:defaultNeeds()}:{},growth:{},mess:{},readyForMess:{},foods:[],cleans:0,balls:0,drinks:0,grooms:0,sleeps:0,inventory:{hay:3,carrot:motion?2:0,apple:motion?2:0,oats:motion?2:0,brezel:motion?2:0}},
    study:{completed:0,total:216,levels:{A1:0,A2:0,B1:0},level:"A1",exams:0,perfectExams:0,due:0,streak:0},notifications:false,serverTime:time()};
  demoRewards(state);
  return state;
}
function demoRead():Snapshot {
  if(location.hash==="#motion")return demoInitial();
  try {
    const value=localStorage.getItem(storageKey);
    if(value){
      const state:Snapshot=JSON.parse(value);
      state.serverTime=time();
      demoRewards(state);
      return state;
    }
  }
  catch { /* preview can run without storage */ }
  return demoInitial();
}
function demoSave(state:Snapshot) {
  try {if(location.hash!=="#motion")localStorage.setItem(storageKey,JSON.stringify({...state,paidDaily:undefined}));}
  catch { /* preview can run without storage */ }
}
export function goalCounts(game:Game,study:StudyProgress) {
  const counts={tricks:masteredCount(game),lessons:study.completed,perfectExams:study.perfectExams,exams:study.exams,
    foods:game.foods.length,cleans:game.cleans,balls:game.balls,drinks:game.drinks,grooms:game.grooms,
    careRecoveries:game.careRecoveries??0,dirtyCleanups:game.dirtyCleanups??0,dailyTasks:game.dailyTasksDone??0,
    pictures:0,reviews:0,errors:0,dialogues:0,voice:0,...study.practice};
  return rareGoals.map((goal,index)=>goal.wheel?
    Number([...game.eggs,...game.owned].includes(rarePetId(goal,index))):counts[goal.metric]);
}
function demoYard(game:Game){
  if(game.active===null)return null;
  const yards=game.previewYards??={};
  const yard=yards[game.active]??={day:"",request:"pet",requestDone:false,tricks:{}};
  const today=todayKey();
  if(yard.day!==today){
    const needs=game.care[game.active]??defaultNeeds();
    const actions:[YardRequest,number][]=[["drink",needs.hydration],["groom",needs.hygiene],["pet",needs.mood]];
    if(game.inventory.hay)actions.push(["feed",needs.satiety]);
    const weakest=[...actions].sort((a,b)=>a[1]-b[1])[0];
    yard.day=today;yard.requestDone=false;
    yard.request=weakest[1]<60?weakest[0]:actions[(Math.floor(Date.parse(today)/86400000)+719163+game.active)%actions.length][0];
  }
  return yard;
}
function demoTrick(yard:DemoYard,trick:Trick){
  const training=yard.tricks[trick];
  return {sessions:training?.sessions??0,trainedToday:training?.day===yard.day};
}
function demoRewards(state:Snapshot) {
  const {game,study}=state;
  const today=todayKey();
  game.wallet??={coins:location.hash==="#motion"?400:0,day:today,earned:0,seq:0,credits:[]};
  game.wallet.lifetime??=game.wallet.coins;
  if(game.wallet.day!==today)Object.assign(game.wallet,{day:today,earned:0,credits:[]});
  creditDemoDailyTasks(state);
  if(game.active!==null)game.careDay??=today;
  updateDemoWheel(state,today);
  const delta=game.careDay?Math.round((Date.parse(today)-Date.parse(game.careDay))/86400000):0;
  const gap=Math.min(2,Math.max(0,delta-1));
  state.careVisit={done:game.careDay===today,remaining:Math.max(0,gap-(game.careSteps??0)),ballPaused:gap===2};
  awardDemoBlankets(game,study);
  study.dailyComplete=game.foodStudyDay===today;
  study.dailyReviewDone=game.dailyReviewDay===today;
  const now=state.serverTime;
  let due=game.hayRestockAt||now;
  if(game.inventory.hay<hayCap&&due<=now){
    const portions=Math.min(hayCap-game.inventory.hay,1+Math.floor((now-due)/hayInterval));
    game.inventory.hay+=portions;
    due+=portions*hayInterval;
  }
  game.hayRestockAt=game.inventory.hay<hayCap?due:0;
  const yard=demoYard(game);
  state.yard=yard&&{request:yard.request,requestDone:yard.requestDone,favorite:yard.favorite??null,
    tricks:Object.fromEntries((Object.keys(yardActivities.tricks) as Trick[]).map(id=>[id,demoTrick(yard,id)])) as Yard["tricks"]};
  if(!game.owned.length){
    const won=new Set(Object.values(game.wheelSpins??{})
      .filter(prize=>prize.kind==="horse"||prize.kind==="secretHorse").map(prize=>prize.item));
    const starters=Array.from({length:ordinaryPetCount},(_,id)=>id).filter(id=>!won.has(id));
    const starter=game.eggs.find(id=>starters.includes(id))??starters[Math.floor(Math.random()*starters.length)];
    game.eggs=[starter,...game.eggs.filter(id=>won.has(id)||id===billionaire.id||id===balloonHorse.id)];
    game.location=0;
    return;
  }
  const reserved=new Set([...game.owned,...game.eggs]);
  for(let id=0;id<ordinaryPetCount;id++){
    const goal=ordinaryEggGoal(id);
    if(!reserved.has(id)&&study.completed>=goal.lessons&&(!goal.key||game[goal.key]>=goal.count))game.eggs.push(id);
  }
  goalCounts(game,study).forEach((value,idx)=>{
    const goal=rareGoals[idx];
    const pet=rarePetId(goal,idx);
    if(!goal.wheel&&value>=goal.target&&study.completed>=lessonGate(goal)&&practiceMet(study.practice,goal.practice)&&!reserved.has(pet))game.eggs.push(pet);
  });
}
function earn(game:Game,key:string,first:boolean){
 const w=game.wallet!,claim=first?"first:"+key:key;
 if(w.credits.includes(claim))return 0;
 const inc=first?20:Math.max(0,Math.min(10,60-w.earned));
 w.credits.push(claim);w.coins+=inc;
 if(!first)w.earned+=inc;
 else if(!w.credits.includes(key))w.credits.push(key);
 return inc;
}
function demoGrowth(game:Game,credit:string,kind:string,today:string){
  const pet=game.active;
  if(pet===null)return;
  if(game.creditDay!==today){game.creditDay=today;game.credits=[]}
  const before=game.growth[pet]??0;
  if(game.credits?.includes(credit)||before<126&&kind==="exam")return;
  (game.credits??=[]).push(credit);
  if(before>=126){
    const badges=(game.mastery??={})[pet]??={};
    badges[kind]=(badges[kind]??0)+1;
    return {growth:0,multiplier:1};
  }
  const bonus=game.mentor!=null&&game.owned.includes(game.mentor)&&game.mentor!==pet&&game.mentorDay!==today;
  const boost=game.foodBoosts?.[pet];
  const multiplier=boost?foodRewards[boost.food].multiplier:1;
  game.growth[pet]=Math.min(126,before+multiplier+Number(bonus));
  if(boost&&(--boost.uses===0||game.growth[pet]===126))delete game.foodBoosts?.[pet];
  if(bonus)game.mentorDay=today;
  return {growth:game.growth[pet]-before,multiplier};
}

function demoGame(previous:Snapshot,op:Operation,water=false):Snapshot {
  const state=structuredClone(previous);
  state.serverTime=time();
  const {game,study}=state;
  if(!water)demoRewards(state);
  if(op.op==="startFinal"||op.op==="answerFinal")return demoLearning(state,op);
  if(op.op==="world"){
    game.world=op.world;
    if(op.world==="ocean"&&!game.ocean){
      game.ocean={...demoInitial().game,active:null,care:{},owned:[],eggs:[0],done:[],exams:[],practice:{},blankets:[],tickets:0};
    }
    return state;
  }
  if(op.op==="buy"){
    const sea=op.world==="ocean",target=sea?game.ocean!:game,w=game.wallet!;
    if(w.seq!==op.seq||w.coins<op.price)throw Error("Проверь баланс");
    const [kind,code]=op.sku.split(":"),i=+code;
    const promo=code==="winter"?winter[op.world]:null;
    if(promo&&(Date.now()>=winterEnd||op.price!==winter.price))throw Error("Проверь условия акции.");
    if(!target.owned.length&&!["food","ticket"].includes(kind))throw Error("Сначала открой первое яйцо.");
    w.seq++;w.coins-=op.price;
    if(kind==="ticket")target.tickets=(target.tickets??0)+1;
    if(kind==="food")target.inventory[code as Food]++;
    if(kind==="pet")target.eggs.push(promo?promo.pet:(sea?44:67)+i);
    if(kind==="place")(target.purchases??=[]).push(promo?promo.place:(sea?28:59)+i);
    if(kind==="skin")(target.blankets??=[]).push(promo?winter.hat:"solid"+i);
    demoRewards(state);return state;
  }
  if(op.op==="ocean"){
    let fish=game.ocean!;
    const cmd=op.action;
    if(cmd.op==="bookmark"){
      fish.bookmarks=(fish.bookmarks??[]).filter(n=>n!==cmd.lesson);
      if(cmd.saved)fish.bookmarks.push(cmd.lesson);
    }else if(cmd.op==="mistake"){
      (fish.errors??=[]).push(cmd.lesson);
    }else if(cmd.op==="learn"){
      if(["lesson","review","errors"].includes(cmd.mode))fish.errors=fish.errors?.filter(i=>i!==cmd.lesson);
      const i=cmd.lesson;
      const first=cmd.mode==="lesson"&&!fish.done.includes(i);
      if(cmd.mode==="exam"&&(i%8!==7||Array.from({length:8},(_,n)=>i-n).some(n=>!fish.done.includes(n))))throw Error("Сначала закончи раздел.");
      if(first){fish.done.push(i);fish.dailyDay=todayKey()}
      if(cmd.mode==="exam"&&!fish.exams.includes(i))fish.exams.push(i);
      fish.practice[cmd.mode]=(fish.practice[cmd.mode]??0)+1;
      const adult=fish.active!==null&&fish.growth[fish.active]>=126;
      const kind=cmd.mode==="lesson"?"lesson":cmd.mode==="exam"&&adult?"exam":"review";
      const key=(cmd.mode==="exam"?"test:":"en:")+i;
      if(demoGrowth(fish,key,kind,todayKey())&&fish.foodStudyDay!==todayKey()){
        fish.foodStudyDay=todayKey();
        fish.foodStudyDays=(fish.foodStudyDays??0)+1;
        for(const food of Object.keys(foodRewards) as Treat[]){
          if(fish.foodStudyDays%foodRewards[food].days===0)fish.inventory[food]=(fish.inventory[food]??0)+1;
        }
      }
      logDemo(fish,todayKey(),cmd.mode==="lesson"?"lesson":cmd.mode==="exam"?"weekly":"practice");
      earn(game,key,first);
      worlds.fish.forEach(({need},id)=>{if(need!==undefined&&need<=fish.done.length&&![...fish.owned,...fish.eggs].includes(id))fish.eggs.push(id)});
      worlds.gems.forEach((_,id)=>{if(2+id*4<=fish.done.length&&!fish.blankets!.includes(String(id)))fish.blankets!.push(String(id))});
    }else if(cmd.op==="selectLocation")fish.location=cmd.location;
    else if(cmd.op==="spinWheel"){
      (fish.wheelSpins??={})[cmd.spin]={kind:"brezels",item:3};fish.inventory.brezel+=3;
    }else{
      const partial=demoGame({...state,game:fish,careVisit:{done:true,ballPaused:false,remaining:0}},cmd,true);
      fish=game.ocean=partial.game as Sea;
      const yard=demoYard(fish);
      fish.yard=yard&&{request:yard.request,requestDone:yard.requestDone,favorite:yard.favorite??null,tricks:Object.fromEntries((Object.keys(yardActivities.tricks) as Trick[]).map(t=>[t,demoTrick(yard,t)])) as Yard["tricks"]};
    }
    return state;
  }
  game.mess??={};game.readyForMess??={};
  if(op.op==="hatch"&&game.eggs.includes(op.pet)){
    game.growth??={};game.growth[op.pet]=0;game.readyForMess[op.pet]=time()+22;
    game.eggs=game.eggs.filter(id=>id!==op.pet);game.owned.push(op.pet);game.active=op.pet;game.care[op.pet]=defaultNeeds();
  }
  if(op.op==="selectPet"&&game.owned.includes(op.pet))game.active=op.pet;
  if(op.op==="selectLocation"&&placeUnlocked(op.location,state))game.location=op.location;
  if(op.op==="mentor"&&(op.pet===null||game.owned.includes(op.pet)&&(game.mastery?.[op.pet]?.lesson??0)>=6))game.mentor=op.pet;
  if(op.op==="notify")state.notifications=op.enabled;
  if(op.op==="spinWheel")demoSpin(state,op.spin);
  if(op.op==="useGrowthPotion")demoPotion(state,op.pet);
  if(game.active!==null) {
    const key=game.active+":"+game.location;
    const yard=demoYard(game)!;
    if(op.op==="trainTrick"||op.op==="showTrick"){
      const progress=demoTrick(yard,op.trick);
      if(op.pet!==game.active||(game.care[game.active]?.sleepUntil??0)>time())throw Error("Питомец сейчас занят.");
      const learned=progress.sessions>=yardActivities.trickDays;
      if(op.op==="showTrick"&&!learned)throw Error("Сначала разучи эту команду.");
      if(op.op==="trainTrick"){
        if(learned||progress.trainedToday)throw Error("Эту команду уже тренировали. Продолжи завтра.");
        if(Object.values(yard.tricks).filter(t=>t?.day===yard.day).length>=3)throw Error("Питомец устал. Вернись завтра.");
        const expected=trickSequence(op.trick,progress.sessions);
        if(op.sequence.length!==expected.length||expected.some((cue,index)=>op.sequence[index]!==cue))
          throw Error("Повтори команды в том порядке, в котором они показаны.");
        yard.tricks[op.trick]={sessions:progress.sessions+1,day:yard.day};
      }
    }
    if(op.op==="drop"&&(game.mess[key]?.length??0)<3&&(game.readyForMess[game.active]??0)<=time()){
      (game.mess[key]??=[]).push({id:time(),x:op.x,y:op.y});game.readyForMess[game.active]=time()+66;
    }
    if(op.op==="selectSkin"){
      if(op.skin!=="classic"&&!game.blankets?.includes(op.skin))throw Error("Эта попона пока закрыта.");
      game.skins[game.active]=op.skin;
    }
    if(op.op==="care") {
      const visit=state.careVisit!;
      if(op.action==="play"&&visit.ballPaused)throw Error("Сначала позаботься о питомце.");
      const realCare=["pet","drink","feed","groom","clean","wash"].includes(op.action);
      if(op.action==="feed"&&(!op.food||!game.inventory[op.food]))throw Error("Этого корма больше нет.");
      if(op.action==="clean"&&!game.mess[key]?.length)throw Error("Здесь уже чисто.");
      if(op.action==="clean"&&game.mess[key].length>=3)game.dirtyCleanups=(game.dirtyCleanups??0)+1;
      if(realCare&&!visit.done){
        if(visit.remaining===2)game.careSteps=1;
        else{
          if(visit.remaining===1)game.careRecoveries=(game.careRecoveries??0)+1;
          game.careDay=todayKey();game.careSteps=0;
        }
      }
      const needs=game.care[game.active]??=defaultNeeds();
      if(op.action==="sleep"){needs.sleepUntil=time()+1800;game.sleeps++;}
      if(op.action==="wake"){needs.sleepUntil=0;needs.energy+=8;}
      if(op.action==="drink"){needs.hydration+=36;game.drinks++;}
      if(op.action==="groom"){needs.hygiene+=12;needs.mood+=13;game.grooms++;}
      if(op.action==="wash"||op.action==="clean"){needs.hygiene+=30;if(op.action==="clean"&&game.mess[key]?.length){delete game.mess[key];game.cleans++;}}
      if(op.action==="play"||op.action==="walk"){
        needs.mood+=needs.hygiene>=70?20:16;
        needs.energy-=6-2*Number(needs.satiety>=70)-2*Number(needs.hydration>=70);
        if(op.action==="play")game.balls++;
      }
      if(op.action==="pet")needs.mood+=8;
      if(op.action==="feed"&&op.food&&game.inventory[op.food]>0) {
        if(op.food!=="hay"&&(game.growth[game.active]??0)<126){
          const boosts=game.foodBoosts??={};
          if(boosts[game.active])throw Error("У питомца ещё действует угощение.");
          boosts[game.active]={food:op.food,uses:foodBoostUses};
        }
        game.inventory[op.food]--;
        if(op.food==="hay"&&game.inventory.hay<hayCap&&!game.hayRestockAt)game.hayRestockAt=state.serverTime+hayInterval;
        if(!game.foods.includes(op.food))game.foods.push(op.food);
        needs.satiety+=op.food==="hay"?26:18;
        needs.mood+=op.food==="hay"?2:8;
        if(op.food===yardActivities.favorites[game.active%yardActivities.favorites.length]){
          yard.favorite=op.food as Treat;needs.mood+=yardActivities.favoriteMood;
        }
      }
      if(!yard.requestDone&&yard.request===op.action){yard.requestDone=true;needs.mood+=yardActivities.requestMood;}
      for(const key of ["mood","satiety","hygiene","energy","hydration"] as const)needs[key]=Math.min(100,Math.max(0,needs[key]));
    }
  }
  if(op.op==="trainTrick"||op.op==="showTrick"){
    const day=todayKey();game.trickDate=day;
    const actions=game.dailyActions??={},list=actions[day]??=[];
    if(!list.includes(op.op))list.push(op.op);
  }
  if(op.op==="care"){
    const day=todayKey();
    if(["pet","drink","feed","wash","groom","clean"].includes(op.action))game.careDate=day;
    if(["pet","feed","drink","wash","groom","clean","walk","play","checkup"].includes(op.action)){
      const actions=game.dailyActions??={},list=actions[day]??=[];
      if(!list.includes(op.action))list.push(op.action);
    }
  }
  if(!water)demoRewards(state);
  return state;
}

export function useGame() {
  const live=Boolean(telegram()?.initData);
  const [data,setData]=useState<Snapshot|null>(()=>live?null:demoRead());
  const [error,setError]=useState("");
  const current=useRef(data);
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const replace=useCallback((next:Snapshot)=>{
    if(!live){
      next.paidDaily=creditDemoDaily(next);
      const game=next.game,w=game.wallet!,old=current.current?.game.wallet;
      w.lifetime=(old?.lifetime??old?.coins??0)+Math.max(0,w.coins-(old?.coins??0));
      if(w.lifetime>=billionaire.target&&![...game.owned,...game.eggs].includes(billionaire.id))game.eggs.push(billionaire.id);
      if((game.dailyTasksDone??0)>=balloonHorse.target&&![...game.owned,...game.eggs].includes(balloonHorse.id))game.eggs.push(balloonHorse.id);
    }
    current.current=next;setData(next);if(!live)demoSave(next);
    return next;
  },[live]);
  const refresh=useCallback(()=>{
    const sync=async()=>{
      if(!live&&current.current){
        const next=structuredClone(current.current);
        next.serverTime=time();
        demoRewards(next);
        return replace(next);
      }
      try {setError("");return replace(current.current?await request<Snapshot>("/api/game"):await loadGame());}
      catch(problem){setError((problem as Error).message);return null;}
    };
    const update=queue.current.then(sync);
    queue.current=update;
    return update;
  },[live,replace]);
  useEffect(()=>{
    void refresh();
    const sync=()=>{if(!document.hidden)void refresh();};
    const reconnect=()=>{if(!current.current)sync();};
    window.addEventListener("online",reconnect);
    document.addEventListener("visibilitychange",sync);
    const timer=setInterval(sync,60_000);
    return()=>{window.removeEventListener("online",reconnect);clearInterval(timer);document.removeEventListener("visibilitychange",sync);};
  },[live,refresh]);
  const apply=useCallback((operation:Operation)=>{
    const perform=async()=>{
      try{
        setError("");
        const next=live?await request<Snapshot>("/api/game",operation):demoGame(current.current!,operation);
        return replace(next);
      }catch(problem){setError((problem as Error).message);return null;}
    };
    const update=queue.current.then(perform);
    queue.current=update;
    return update;
  },[live,replace]);
  function completeDemo(lesson:Lesson,catalogIds:string[]=[]):StudyReward|undefined {
    if(live||!current.current||!lesson.passed)return;
    const next=structuredClone(current.current);
    next.serverTime=time();
    const {study,game}=next;
    if(lesson.kind==="review"){
      const progress=study.practice??={};
      progress.reviews=(progress.reviews??0)+1;
    }
    demoRewards(next);
    logDemo(game,todayKey(),lesson.kind==="lesson"?"lesson":lesson.kind==="exam"?"weekly":"practice");
    const lessonId=lesson.lessonId;
    const completed=study.completedIds??=[...catalogIds];
    const coins=["words","errors"].includes(lesson.kind)?0:earn(game,"de:"+(lessonId??lesson.kind),lesson.kind==="lesson"&&!!lessonId&&!completed.includes(lessonId));
    const reward:StudyReward={coins,foods:[],growth:0,pet:game.active,multiplier:1};
    if(lesson.kind==="lesson"&&lessonId&&!completed.includes(lessonId)){
      completed.push(lessonId);study.completed=completed.length;
      study.levels[lesson.level]=(study.levels[lesson.level]??0)+1;
      game.hayLessons=((game.hayLessons??0)+1)%3;
      if(game.hayLessons===0){
        game.inventory.hay++;
        reward.foods.push("hay");
      }
    }
    if(lesson.kind==="exam"&&lesson.week!==null&&lesson.week!==undefined){
      const weeks=(study.passedWeeks??={})[lesson.level]??=[];
      if(!weeks.includes(lesson.week)){
        weeks.push(lesson.week);study.exams++;
        if(lesson.score===lesson.total)study.perfectExams++;
      }
    }
    study.streak=1;
    const pet=game.active;
    const today=todayKey();
    if(lesson.daily&&lesson.kind==="review")game.dailyReviewDay=today;
    if(lesson.daily&&lesson.dailyLast&&game.foodStudyDay!==today){
      game.foodStudyDay=today;
      game.foodStudyDays=(game.foodStudyDays??0)+1;
      for(const food of Object.keys(foodRewards) as Treat[]){
        if(game.foodStudyDays%foodRewards[food].days===0){
          game.inventory[food]=(game.inventory[food]??0)+1;
          reward.foods.push(food);
        }
      }
    }
    const gain=demoGrowth(game,lessonId??lesson.kind+":"+lesson.id,lesson.kind,today);
    if(gain)Object.assign(reward,gain);
    demoRewards(next);
    replace(next);
    return reward;
  }
  function practiceChanged(mode:PracticeMode,unit?:string){
    if(live){void refresh();return;}
    if(!unit||!current.current)return;
    const next=structuredClone(current.current);
    const seen=(next.game.previewPractice??={})[mode]??=[];
    if(seen.includes(unit))return;
    seen.push(unit);
    (next.study.practice??={})[mode]=seen.length;
    demoRewards(next);
    replace(next);
  }
  return {data,refresh,error,apply,live,completeDemo,practiceChanged};
}
