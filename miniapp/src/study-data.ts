import curriculum from "./course-index.json";
import type {StudyProgress,Treat} from "./game-client";

declare const __BREZEL_PREVIEW__:boolean;
export const levels=["A1","A2","B1"] as const;
export type Level=typeof levels[number];
export type Difficulty="guided"|"independent";
export type Mode="daily"|"course"|"lesson"|"exam"|"review";
export type Card={kind:"choice"|"type"|"dictation"|"order";prompt:string;instruction:string;scene:string;speaker:string;goal:string;options:string[];listen:string;hint:string;wordBank?:string[];voice?:boolean};
export type Intro={scene:string;opening:string;openingTranslation:string;objective:string;rule:string;application:string;terms:{title:string;text:string}[];examples:{de:string;ru:string}[]};
export type Feedback={correct:boolean;sample:string;comment:string;language?:string;prompt?:string;answer?:string;reply?:string;spoken?:boolean;pronunciation?:string};
export type VoicePractice={prompt:string;feedback:Feedback|null};
export type StudyReward={foods:Treat[];growth:number;pet:number|null;multiplier:number};
export type Lesson={
  intro?:Intro|null;id:string;kind:"lesson"|"exam"|"review";level:string;lessonId?:string|null;
  week?:number|null;difficulty?:Difficulty;position:number;total:number;score:number;ended:boolean;
  passed:boolean;title:string;card:Card|null;feedback:Feedback|null;mistakes?:Feedback[];
  reward?:StudyReward;voicePractice?:VoicePractice;
  daily?:boolean;dailyLast?:boolean;
};
export type Catalog={levels:typeof curriculum;completed:string[];exams:Record<string,number[]>};
type PreviewCard=Card&{correct:number|string|string[];ruleFeedback:string;correctFeedback:string;reply:string};
type PreviewUnit={intro?:Intro;cards:PreviewCard[]};
const previewCard=(card:PreviewCard,guided:boolean):Card=>guided?card:{...card,hint:"",wordBank:undefined};
const previewCards=(unit:PreviewUnit,kind:Lesson["kind"])=>kind==="review"
  ?[...unit.cards.slice(0,2),unit.cards[unit.cards.length-1]]:unit.cards;
declare function require(path:string):Record<string,PreviewUnit>;
const previewLessons=__BREZEL_PREVIEW__?require("./preview-lessons.json"):{};
export function previewCatalog(study:StudyProgress):Catalog {
  const ids=curriculum.flatMap(level=>level.weeks.flatMap(week=>week.lessons.map(lesson=>lesson.id)));
  return {levels:curriculum,completed:study.completedIds??ids.slice(0,study.completed),exams:study.passedWeeks??{}};
}
export function previewStart(catalog:Catalog,mode:Mode,level:Level,difficulty:Difficulty,key?:string,week?:number,daily?:{review:boolean;recallIndex:number}):Lesson|undefined{
  if(!__BREZEL_PREVIEW__)throw Error("Открой Brezel из чата с ботом Telegram.");
  if(mode==="daily"){
    const offset=levels.indexOf(level);
    const ordered=[...levels.slice(offset),...levels.slice(0,offset)].flatMap(candidate=>
      catalog.levels.find(item=>item.level===candidate)?.weeks.flatMap(group=>group.lessons.map(lesson=>({id:lesson.id,level:candidate})))??[]);
    const unlearned=ordered.find(lesson=>!catalog.completed.includes(lesson.id));
    const target=unlearned??ordered[(daily?.recallIndex??0)%ordered.length];
    const lesson=daily?.review?previewStart(catalog,"review",level,difficulty)
      :target&&previewStart(catalog,"lesson",target.level,unlearned?difficulty:"independent",target.id);
    return lesson?{...lesson,daily:true,dailyLast:!daily?.review||!unlearned}:undefined;
  }
  const structure=catalog.levels.find(item=>item.level===level);
  const weeks=structure?.weeks??[];
  const completed=new Set(catalog.completed);
  const activeWeek=weeks.find(group=>group.lessons.some(item=>!completed.has(item.id))||!catalog.exams[level]?.includes(group.number));
  const next=activeWeek?.lessons.find(item=>!completed.has(item.id));
  const examWeek=mode==="exam"?week:mode==="course"&&!next?activeWeek?.number:undefined;
  const id=examWeek!==undefined?level+":"+examWeek:mode==="lesson"?key:mode==="review"?weeks.flatMap(group=>group.lessons).find(item=>completed.has(item.id))?.id??weeks[0]?.lessons[0]?.id:next?.id;
  if(!id)return;
  const unit=(previewLessons as Record<string,PreviewUnit>)[id];
  const info=weeks.flatMap(group=>group.lessons).find(item=>item.id===id);
  if(!unit)return;
  const kind=mode==="review"?"review":examWeek===undefined?"lesson":"exam";
  const items=previewCards(unit,kind);
  return {id,kind,level,lessonId:kind==="lesson"?id:null,week:examWeek,difficulty,
    position:0,total:items.length,score:0,ended:false,passed:false,card:previewCard(items[0],difficulty==="guided"&&kind!=="exam"),feedback:null,mistakes:[],
    title:kind==="review"?"Повторение":kind==="exam"?"Зачёт · Неделя "+examWeek:info?.title??"Немецкий",
    intro:difficulty==="guided"&&kind==="lesson"?unit.intro:null};
}
export function previewAnswer(lesson:Lesson,value:number|string|number[]):Lesson {
  if(!__BREZEL_PREVIEW__)throw Error("Открой Brezel из чата с ботом Telegram.");
  const unit=(previewLessons as Record<string,PreviewUnit>)[lesson.id];
  const items=previewCards(unit,lesson.kind);
  const question=items[lesson.position];
  const normalize=(text:string)=>text.toLocaleLowerCase("de").normalize("NFKC").replace(/ß/g,"ss").replace(/[^\p{L}\p{N} ]/gu,"").trim().replace(/\s+/g," ");
  const selected=Array.isArray(value)?value.map(i=>question.options[i]).join(" "):value;
  const target=Array.isArray(question.correct)?question.correct.join(" "):question.correct;
  const correct=typeof selected==="string"&&typeof target==="string"?normalize(selected)===normalize(target):selected===target;
  const position=lesson.position+1,score=lesson.score+Number(correct),ended=position===lesson.total;
  const feedback:Feedback={correct,sample:typeof target==="number"?question.options[target]:target,
    language:question.kind==="choice"?"ru":"de",comment:correct?question.correctFeedback:question.ruleFeedback,
    prompt:[question.scene,question.goal].filter(Boolean).join(" · ")||question.prompt,
    answer:typeof selected==="number"?question.options[selected]:selected,reply:correct?question.reply:""};
  const mistakes=correct?lesson.mistakes:[...(lesson.mistakes??[]),feedback];
  const required=lesson.kind==="lesson"&&lesson.total===3?2:Math.ceil(lesson.total*.75);
  const passed=ended&&score>=required&&(lesson.kind!=="lesson"||correct);
  return {...lesson,position,score,ended,passed,mistakes,feedback,card:items[position]?previewCard(items[position],lesson.difficulty==="guided"&&lesson.kind!=="exam"):null};
}
