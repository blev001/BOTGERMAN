import worlds from "../../app/worlds.json";
import rewards from "../../app/reward_catalog.json";
import outfits from "../../app/blankets.json";
import {winter} from "./winter";
import {ordinaryEggGoal,ordinaryPetCount} from "./catalog";
import "./rarity.css";

export const tiers=["Обычная","Необычная","Редкая","Эпическая","Легендарная"];
const symbols=["●","◆","✦","✧","♛"];
export const byCost=(points:number)=>[12,40,90,180].filter(min=>points>=min).length;
const weights:Record<string,number>={lessons:1,A1:1,studyDays:3,streak:5,drinks:1,cleans:1,games:1.5,balls:1.5,sleeps:2,grooms:1,
  foods:4,exams:6,perfectExams:11,pets:5,adults:60,dirtyCleanups:6,careRecoveries:12,pictures:.9,reviews:1.4,dialogues:5,voice:5,errors:2,tricks:13,dailyTasks:10};
export function effort(metric:string,count:number){
  if(metric==="A2")return 72+count;
  if(!(metric in weights))throw Error("Unknown reward metric "+metric);
  return weights[metric]*count;
}
type Goal={wheel?:boolean;metric?:string;target?:number;lessons?:number;minLessons?:number;practice?:Record<string,number|undefined>};
function grade(goal:Goal){
  // The wheel chooses among available categories, then uniformly within one.
  // Exclusive slots have no guaranteed route. Random shortcuts don't change the badge.
  if(goal.wheel)return 3;
  const main=goal.metric?effort(goal.metric,goal.target!):0;
  const gate=goal.minLessons??goal.lessons??0;
  const extra=Object.entries(goal.practice??{}).reduce((sum,[metric,n])=>sum+effort(metric,n??0),0);
  return byCost((goal.metric?.includes("Exams")?Math.max(main,gate):gate+main)+extra);
}
export function rarity(tab:string,id:string|number){
  const n=Number(id);
  if(tab==="pets"&&n===winter.land.pet||tab==="places"&&n===winter.land.place||id===winter.hat)return byCost(winter.price/6);
  if(tab==="pets"&&n===rewards.billionaire.id)return 4;
  if(tab==="pets"&&n===rewards["balloon-horse"].id)return 4;
  if(tab==="pets"&&n>=67&&n<67+worlds.land.length)return byCost(worlds.land[n-67].price/6);
  if(tab==="places"&&n>=59)return n===69?2:byCost((120+(n-59)*55)/6);
  if(tab==="blankets"&&String(id).startsWith("solid"))return byCost(worlds.solids[+String(id).slice(5)].price/6);
  if(tab==="blankets")return grade(outfits.find(x=>x.id===id)!);
  if(tab==="places")return n<rewards.locations.length?byCost(rewards.locations[n]):grade(rewards.locationGoals[String(id) as keyof typeof rewards.locationGoals]);
  if(n>=ordinaryPetCount)return grade(rewards.rare[n-ordinaryPetCount]);
  const {lessons,count,key}=ordinaryEggGoal(n);
  return byCost(lessons+(key?effort(key,count):0));
}
export function Badge({level}:{level:number}){
  return <span className="tier-chip" data-tier={level}><span aria-hidden="true">{symbols[level]}</span> {tiers[level]}</span>;
}
export function TierFilter({value,set}:{value:number;set:(n:number)=>void}){
  return <label className="tier-filter">Редкость<select value={value} onChange={e=>set(+e.target.value)}>
    <option value={-1}>Все</option>{tiers.map((t,i)=><option key={i} value={i}>{symbols[i]} {t}</option>)}</select></label>;
}
