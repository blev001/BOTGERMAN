import {useCallback, useEffect, useRef, useState} from "react";
import {lessonGate,ordinaryEggGoal,ordinaryPetCount,practiceMet,rareGoals,type PracticeCounts,type PracticeMode} from "./catalog";
import {awardDemoBlankets} from "./blankets";
import {placeUnlocked} from "./places";
import {telegram} from "./telegram-host";
import type {Lesson,StudyReward} from "./study-data";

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
export type Game = {
  owned:number[];eggs:number[];active:number|null;location:number;skins:Record<number,string>;blankets?:string[];
  care:Record<number,Needs>;mastery?:Record<number,Record<string,number>>;mentor?:number|null;mentorDay?:string;creditDay?:string;credits?:string[];growth:Record<number,number>;mess:Record<string,Dropping[]>;readyForMess:Record<number,number>;foods:Food[];cleans:number;balls:number;drinks:number;grooms:number;sleeps:number;inventory:Record<Food,number>;
  foodBoosts?:Partial<Record<number,FoodBoost>>;foodStudyDay?:string;foodStudyDays?:number;dailyReviewDay?:string;
  hayRestockAt?:number;hayLessons?:number;
  previewPractice?:Partial<Record<PracticeMode,string[]>>;
};
export type Snapshot = {game:Game;study:StudyProgress;notifications:boolean;serverTime:number;nightStartsAt?:number;nightEndsAt?:number};
type Operation =
  | {op:"hatch"|"selectPet";pet:number}
  | {op:"selectLocation";location:number}
  | {op:"mentor";pet:number|null}
  | {op:"drop";x:number;y:number}
  | {op:"selectSkin";skin:string}
  | {op:"care";action:CareAction;food?:Food}
  | {op:"notify";enabled:boolean};
const storageKey="brezel-demo-v1";
export const defaultNeeds=():Needs=>({satiety:72,mood:65,hydration:76,hygiene:80,energy:85,at:Date.now()/1000,sleepUntil:0});
const time=()=>Math.floor(Date.now()/1000);
const lessonTotals:Record<string,number>={A1:72,A2:72,B1:72};
export {lessonTotals};

export class ApiError extends Error {
  constructor(message:string,readonly status:number,readonly body:unknown){super(message);}
}

export async function request<T>(path:string,body?:object|FormData):Promise<T> {
  const form=body instanceof FormData;
  const response=await fetch(path,{
    method:body?"POST":"GET",
    headers:{"X-Telegram-Init-Data":telegram()?.initData??"",...(!form&&body?{"Content-Type":"application/json"}:{})},
    body:form?body:body===undefined?undefined:JSON.stringify(body),
  });
  const output=await response.json().catch(()=>null);
  if(!response.ok||output===null) {
    throw new ApiError(output?.error||(response.status>=500?"Brezel временно недоступен. Попробуй ещё раз через минуту.":"Не удалось загрузить данные."),response.status,output);
  }
  return output;
}

function demoInitial():Snapshot {
  const motion=location.hash==="#motion";
  return {game:{owned:motion?[31]:[],eggs:motion?[]:[Math.floor(Math.random()*ordinaryPetCount)],active:motion?31:null,location:0,skins:{},care:motion?{31:defaultNeeds()}:{},growth:{},mess:{},readyForMess:{},foods:[],cleans:0,balls:0,drinks:0,grooms:0,sleeps:0,inventory:{hay:3,carrot:motion?2:0,apple:motion?2:0,oats:motion?2:0,brezel:motion?2:0}},
    study:{completed:0,total:216,levels:{A1:0,A2:0,B1:0},level:"A1",exams:0,perfectExams:0,due:0,streak:0},notifications:false,serverTime:time()};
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
  try {if(location.hash!=="#motion")localStorage.setItem(storageKey,JSON.stringify(state));}
  catch { /* preview can run without storage */ }
}
export function goalCounts(game:Game,study:StudyProgress) {
  const counts={lessons:study.completed,perfectExams:study.perfectExams,exams:study.exams,
    foods:game.foods.length,cleans:game.cleans,balls:game.balls,drinks:game.drinks,grooms:game.grooms,
    pictures:0,reviews:0,dialogues:0,voice:0,...study.practice};
  return rareGoals.map(goal=>counts[goal.metric]);
}
function demoRewards(state:Snapshot) {
  const {game,study}=state;
  const today=todayKey();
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
  if(!game.owned.length){
    game.eggs=[game.eggs.find(id=>id>=0&&id<ordinaryPetCount)??Math.floor(Math.random()*ordinaryPetCount)];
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
    const pet=idx+ordinaryPetCount;
    if(value>=goal.target&&study.completed>=lessonGate(goal)&&practiceMet(study.practice,goal.practice)&&!reserved.has(pet))game.eggs.push(pet);
  });
}
function demoGame(previous:Snapshot,op:Operation):Snapshot {
  const state=structuredClone(previous);
  state.serverTime=time();
  const {game,study}=state;
  demoRewards(state);
  game.mess??={};game.readyForMess??={};
  if(op.op==="hatch"&&game.eggs.includes(op.pet)){
    game.growth??={};game.growth[op.pet]=0;game.readyForMess[op.pet]=time()+22;
    game.eggs=game.eggs.filter(id=>id!==op.pet);game.owned.push(op.pet);game.active=op.pet;game.care[op.pet]=defaultNeeds();
  }
  if(op.op==="selectPet"&&game.owned.includes(op.pet))game.active=op.pet;
  if(op.op==="selectLocation"&&placeUnlocked(op.location,state))game.location=op.location;
  if(op.op==="mentor"&&(op.pet===null||(game.mastery?.[op.pet]?.lesson??0)>=6))game.mentor=op.pet;
  if(op.op==="notify")state.notifications=op.enabled;
  if(game.active!==null) {
    const key=game.active+":"+game.location;
    if(op.op==="drop"&&(game.mess[key]?.length??0)<3&&(game.readyForMess[game.active]??0)<=time()){
      (game.mess[key]??=[]).push({id:time(),x:op.x,y:op.y});game.readyForMess[game.active]=time()+66;
    }
    if(op.op==="selectSkin"){
      if(op.skin!=="classic"&&!game.blankets?.includes(op.skin))throw Error("Эта попона пока закрыта.");
      game.skins[game.active]=op.skin;
    }
    if(op.op==="care") {
      const needs=game.care[game.active]??=defaultNeeds();
      if(op.action==="sleep"){needs.sleepUntil=time()+1800;game.sleeps++;}
      if(op.action==="wake"){needs.sleepUntil=0;needs.energy+=8;}
      if(op.action==="drink"){needs.hydration+=36;game.drinks++;}
      if(op.action==="groom"){needs.hygiene+=12;needs.mood+=13;game.grooms++;}
      if(op.action==="wash"||op.action==="clean"){needs.hygiene+=30;if(op.action==="clean"&&game.mess[key]?.length){delete game.mess[key];game.cleans++;}}
      if(op.action==="play"){needs.mood+=16;needs.energy-=6;game.balls++;}
      if(op.action==="pet"||op.action==="walk")needs.mood+=8;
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
      }
      for(const key of ["mood","satiety","hygiene","energy","hydration"] as const)needs[key]=Math.min(100,Math.max(0,needs[key]));
    }
  }
  demoRewards(state);
  return state;
}

export function useGame() {
  const live=Boolean(telegram()?.initData);
  const [data,setData]=useState<Snapshot|null>(()=>live?null:demoRead());
  const [error,setError]=useState("");
  const current=useRef(data);
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const replace=useCallback((next:Snapshot)=>{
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
      try {setError("");return replace(await request<Snapshot>("/api/game"));}
      catch(problem){setError((problem as Error).message);return null;}
    };
    const update=queue.current.then(sync);
    queue.current=update;
    return update;
  },[live,replace]);
  useEffect(()=>{
    void refresh();
    const sync=()=>{if(!document.hidden)void refresh();};
    document.addEventListener("visibilitychange",sync);
    const timer=setInterval(sync,60_000);
    return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",sync);};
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
    const lessonId=lesson.lessonId;
    const completed=study.completedIds??=[...catalogIds];
    const reward:StudyReward={foods:[],growth:0,pet:game.active,multiplier:1};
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
    if(pet!==null){
      const growth=game.growth??={};
      if(game.creditDay!==today){game.creditDay=today;game.credits=[];}
      const credit=lessonId??lesson.kind+":"+lesson.id;
      if(!game.credits?.includes(credit)&&((growth[pet]??0)>=126||lesson.kind!=="exam")){
        (game.credits??=[]).push(credit);
        if((growth[pet]??0)>=126){
          const badges=(game.mastery??={})[pet]??={};
          badges[lesson.kind]=(badges[lesson.kind]??0)+1;
        }else{
          const bonus=game.mentor!=null&&game.mentor!==pet&&game.mentorDay!==today;
          const boost=game.foodBoosts?.[pet];
          reward.multiplier=boost?foodRewards[boost.food].multiplier:1;
          const before=growth[pet]??0;
          growth[pet]=Math.min(126,before+reward.multiplier+Number(bonus));
          reward.growth=growth[pet]-before;
          if(boost&&(--boost.uses===0||growth[pet]===126))delete game.foodBoosts?.[pet];
          if(bonus)game.mentorDay=today;
        }
      }
    }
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
