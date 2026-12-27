import {finals as rules} from "../../app/worlds.json";
import daily from "../../app/daily_tasks.json";
import english from "../../app/english.json";
import curriculum from "./course-index.json";
import type {Game,Snapshot,World} from "./game-client";

export type Day=Partial<Record<"lesson"|"practice"|"weekly"|"final"|"archive",number>>;
export type DailyDifficulty=keyof typeof daily.rewards;
export type DailyTask={id:string;category:"study"|"care"|"trick";difficulty:DailyDifficulty;icon:string;label:string;hint:string;target:"Учебник"|"Домик"};
const dailyTaskCatalog=daily.tasks as unknown as Record<string,Omit<DailyTask,"id">>;
export const dailyRewards=daily.rewards as Record<DailyDifficulty,number>;
export const dailyDifficultyLabels=daily.difficultyLabels as Record<DailyDifficulty,string>;
const dailyCareActions=["pet","feed","drink","wash","groom","clean","walk","play","checkup"];
const dailyCareTargets:Record<string,string[]>={care_drink:["drink"],care_pet:["pet"],care_checkup:["checkup"],care_wash:["wash"],care_groom:["groom"],care_walk:["walk"],care_play:["play"]};
type Card={kind:"choice"|"order"|"gap";prompt:string;line?:string;options?:string[]};
type Mistake={prompt:string;answer:string;expected:string;phrase:string;why?:string};
export type Final={
 best:number;paid:boolean;
 attempt?:{format?:"cases";id:string;indices:number[];responses:string[];card:Card};
 result?:{day:string;score:number;award:number;mistakes:Mistake[]};
};
export type Learning={
 history?:Record<string,Day>;finals?:Record<string,Final>;careDate?:string;trickDate?:string;chestDate?:string;chestReward?:number;
 dailyActions?:Record<string,string[]>;
};
export type LearningOp={op:"startFinal";world:World;level:string}|
 {op:"answerFinal";world:World;level:string;id:string;position:number;answer:string};
export const courseLevels=(ocean:boolean)=>ocean?["B1","B2","C1"]:["A1","A2","B1"];
export function dailyTasks(world:World,day:string){
 const ordinal=Math.floor(Date.parse(day+"T00:00:00Z")/86400000)+719163,offset=world==="land"?0:4,chosen:string[]=[];
 daily.pools.forEach((pool,slot)=>{
  let id=pool[(ordinal+offset+slot*2)%pool.length];
  if(slot===2&&(id===chosen[1]||chosen[1]==="care_any"&&dailyTaskCatalog[id].category==="care"))id="trick_any";
  chosen.push(id);
 });
 return chosen.map(id=>({...dailyTaskCatalog[id],id}));
}
export function dailyTaskDone(target:Game,day:string,taskId:string){
 const row=target.history?.[day]??{},actions=target.dailyActions?.[day]??[],careActions=actions.filter(action=>dailyCareActions.includes(action));
 if(taskId==="study_any")return Boolean(row.lesson||row.practice||row.weekly||row.final);
 if(taskId==="study_lesson")return Boolean(row.lesson);
 if(taskId==="study_practice")return Boolean(row.practice);
 if(taskId==="care_any")return target.careDate===day||careActions.length>0;
 const required=dailyCareTargets[taskId];
 if(required)return careActions.length?careActions.some(action=>required.includes(action)):target.careDate===day;
 if(taskId==="trick_any")return target.trickDate===day||actions.some(action=>action==="trainTrick"||action==="showTrick");
 return false;
}
export function dailyProgress(target:Game,world:World,day:string){
 const tasks=dailyTasks(world,day),done=tasks.map(task=>dailyTaskDone(target,day,task.id));
 return {tasks,done,total:tasks.reduce((sum,task)=>sum+dailyRewards[task.difficulty],0),allDone:done.every(Boolean)};
}
export function creditDemoDailyTasks({game}:Snapshot){
 const days=game.dailyTaskDays??={},day=game.wallet?.day;
 let total=game.dailyTasksDone??0;
 if(day){
  for(const world of ["land","ocean"] as const){
   const target=world==="ocean"?game.ocean:game;
   if(!target)continue;
   const done=dailyProgress(target,world,day).done.filter(Boolean).length;
   const key=world+":"+day,previous=days[key]??0;
   if(done>previous){days[key]=done;if(world==="land")total+=done-previous;}
  }
 }
 game.dailyTasksDone=total;
}
export function creditDemoDaily({game}:Snapshot){
 const world=game.world??"land",target=world==="ocean"?game.ocean!:game,w=game.wallet!;
 const progress=dailyProgress(target,world,w.day);
 if((target.chestDate??"")>=w.day||!progress.allDone)return false;
 target.chestDate=w.day;target.chestReward=progress.total;w.coins+=progress.total;
 return true;
}
export function logDemo(target:Game,day:string,kind:keyof Day){
 const row=(target.history??={})[day]??={};
 row[kind]=(row[kind]??0)+1;
}
declare const __BREZEL_PREVIEW__:boolean;
declare function require(path:string):Record<string,{intro:{examples:{de:string;ru:string}[]}}>;
declare function require(path:"../../app/english_finals.json"):Record<string,{prompt:string;line:string;options:string[];answer:string;why:string}[]>;
export function cleanEnglish(s:string){
 return s.toLowerCase().replaceAll("’","'").replaceAll("don't","do not").replaceAll("haven't","have not").replace(/[^a-z0-9']+/g," ").trim();
}
export function shuffle<T>(values:T[]){
 for(let i=values.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [values[i],values[j]]=[values[j],values[i]];
 }
 return values;
}
export function demoLearning(state:Snapshot,op:LearningOp){
 const {game,study}=state,w=game.wallet!,ocean=op.world==="ocean",target=ocean?game.ocean!:game;
 const rank=courseLevels(ocean).indexOf(op.level);
 const preview=__BREZEL_PREVIEW__?require("./preview-lessons.json"):{};
 const bank=ocean?english.slice(rank*32,rank*32+32).map(c=>[c.line.replace("___",c.word),c.ru]):
   curriculum[rank].weeks.flatMap(w=>w.lessons.map(l=>{const c=preview[l.id].intro.examples[0];return [c.de,c.ru]}));
 if(ocean?!bank.every((_,i)=>game.ocean!.done.includes(rank*32+i)):study.levels[op.level]<bank.length)throw Error("Сначала закончи уровень.");
 const record:Final=(target.finals??={})[op.level]??={best:0,paid:false};
 const cases=__BREZEL_PREVIEW__&&ocean?require("../../app/english_finals.json")[op.level]:[];
 const useCases=ocean&&(!record.attempt||record.attempt.format==="cases");
 function question(index:number,mode:number):[Card,string]{
  if(useCases){
   const {prompt,line,options,answer}=cases[index];
   return [{kind:line?"gap":"choice",prompt,line,options:shuffle([...options])},answer];
  }
  const [phrase,ru]=bank[index],words=phrase.split(" ");
  if(mode===2&&words.length>1){
   shuffle(words);
   if(words.join(" ")===phrase)words.push(words.shift()!);
   return [{kind:"order",prompt:ru,options:words},phrase];
  }
  if(mode===3){
   const answer=words.reduce((a,b)=>a.length>=b.length?a:b);
   words[words.indexOf(answer)]="___";
   return [{kind:"gap",prompt:ru,line:words.join(" ")},answer];
  }
  const side=mode===0?1:0,answer=bank[index][side];
  const options=shuffle([...new Set(bank.map(p=>p[side]))].filter(v=>v!==answer)).slice(0,3);
  return [{kind:"choice",prompt:bank[index][1-side],options:shuffle([...options,answer])},answer];
 }
 if(op.op==="startFinal"){
  const indices=useCases?shuffle([true,false].flatMap(gap=>shuffle(cases.flatMap((item,i)=>Boolean(item.line)===gap?[i]:[])).slice(0,rules.total/2))):shuffle(Array.from({length:rules.total},(_,i)=>Math.floor((i+Math.random())*bank.length/rules.total)));
  record.attempt??={format:useCases?"cases":undefined,id:crypto.randomUUID(),indices,responses:[],card:question(indices[0],0)[0]};
  return state;
 }
 const a=record.attempt;
 if(!a||a.id!==op.id||a.responses.length!==op.position)throw Error("Обнови экзамен.");
 const pos=a.responses.push(op.answer);
 if(pos<rules.total){a.card=question(a.indices[pos],pos%4)[0];return state}
 const clean=(s:string)=>s.toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 const mistakes=a.indices.flatMap((id,n)=>{
  const [{prompt},expected]=question(id,n%4),answer=a.responses[n];
  if(useCases)return cleanEnglish(expected)===cleanEnglish(answer)?[]:[{prompt,expected,answer,phrase:cases[id].line.replace("___",expected),why:cases[id].why}];
  return clean(expected)===clean(answer)?[]:[{prompt,expected,answer,phrase:bank[id][0]}];
 });
 const score=rules.total-mistakes.length,award=score>=rules.pass&&!record.paid?rules.bonuses[rank]:0;
 w.coins+=award;record.best=Math.max(score,record.best);record.paid||=award>0;
 record.result={day:w.day,score,award,mistakes};delete record.attempt;
 logDemo(target,w.day,"final");
 return state;
}
