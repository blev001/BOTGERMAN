import curriculum from "./course-index.json";
import {previewSavedWords} from "./study-words";
import type {Food,StudyProgress} from "./game-client";

declare const __BREZEL_PREVIEW__:boolean;
export const levels=["A1","A2","B1"] as const;
export type Level=typeof levels[number];
export type Difficulty="guided"|"independent";
export type Mode="daily"|"course"|"lesson"|"exam"|"review"|"errors"|"words";
export type Card={kind:"choice"|"type"|"dictation"|"order";prompt:string;instruction:string;scene:string;speaker:string;goal:string;options:string[];listen:string;hint:string;wordBank?:string[];voice?:boolean};
export type Intro={scene:string;opening:string;openingTranslation:string;objective:string;rule:string;application:string;terms:{title:string;text:string}[];examples:{de:string;ru:string}[]};
export type Feedback={correct:boolean;sample:string;comment:string;language?:string;prompt?:string;answer?:string;reply?:string;spoken?:boolean;pronunciation?:string;typo?:boolean;repaired?:boolean};
export type WeeklySkill={id:string;title:string;current:{correct:number;total:number};previous:{correct:number;total:number}};
export type VoicePractice={prompt:string;feedback:Feedback|null};
export type StudyReward={coins?:number;foods:Food[];growth:number;pet:number|null;multiplier:number};
export type Lesson={
  intro?:Intro|null;id:string;kind:"lesson"|"exam"|"review"|"errors"|"words";level:string;lessonId?:string|null;
  week?:number|null;difficulty?:Difficulty;position:number;total:number;score:number;ended:boolean;
  passed:boolean;title:string;card:Card|null;feedback:Feedback|null;mistakes?:Feedback[];
  reward?:StudyReward;voicePractice?:VoicePractice;
  daily?:boolean;dailyLast?:boolean;
  lessonRepair?:boolean;followupDue?:boolean;answerStreak?:number;repairedCount?:number;
};
export type Catalog={levels:typeof curriculum;completed:string[];exams:Record<string,number[]>};
type PreviewCard=Card&{correct:number|string|string[];ruleFeedback:string;correctFeedback:string;reply:string};
type PreviewUnit={intro?:Intro;cards:PreviewCard[]};
const previewCard=(card:PreviewCard,guided:boolean):Card=>guided?card:{...card,hint:"",wordBank:undefined};
const previewCards=(unit:PreviewUnit,kind:Lesson["kind"])=>kind==="review"
  ?[...unit.cards.slice(0,2),unit.cards[unit.cards.length-1]]:unit.cards;
declare function require(path:string):Record<string,PreviewUnit>;
const previewLessons=__BREZEL_PREVIEW__?require("./preview-lessons.json"):{};
const personalPreview=new Map<string,PreviewUnit>();
const previewMisses=new Map<string,Map<PreviewCard,number>>();

function personalPreviewStart(mode:"errors"|"words",level:Level,difficulty:Difficulty):Lesson|undefined{
  const mostMissed=[...previewMisses].filter(([,misses])=>misses.size>0)
    .sort((a,b)=>[...b[1].values()].reduce((sum,n)=>sum+n,0)-[...a[1].values()].reduce((sum,n)=>sum+n,0))[0];
  const unit=mostMissed&&previewLessons[mostMissed[0]];
  const missed=mostMissed&&[...mostMissed[1]].sort((a,b)=>b[1]-a[1]).map(([card])=>card);
  const words=[...new Map(previewSavedWords().map(word=>[word.de.toLocaleLowerCase("de"),word])).values()];
  const items:PreviewCard[]=mode==="errors"?(unit&&missed?[...new Set([...missed,...unit.cards])].slice(0,3):[]):
    words.slice(0,6).map(word=>({
      kind:"type",prompt:word.ru,goal:"",instruction:"Напиши слово или фразу по-немецки.",scene:"",speaker:"",
      options:[],listen:"",hint:"",correct:word.de,ruleFeedback:"Сравни с сохранённым образцом.",correctFeedback:"Верно!",reply:"",
    }));
  if(!items.length)return;
  const id="preview-"+mode;
  personalPreview.set(id,{cards:items});
  return {id,kind:mode,level,difficulty,position:0,total:items.length,score:0,ended:false,passed:false,
    card:previewCard(items[0],difficulty==="guided"),feedback:null,mistakes:[],
    title:mode==="errors"?"Разобрать мои ошибки":"Мои слова"};
}
export function previewCatalog(study:StudyProgress):Catalog {
  const ids=curriculum.flatMap(level=>level.weeks.flatMap(week=>week.lessons.map(lesson=>lesson.id)));
  return {levels:curriculum,completed:study.completedIds??ids.slice(0,study.completed),exams:study.passedWeeks??{}};
}
export function previewStart(catalog:Catalog,mode:Mode,level:Level,difficulty:Difficulty,key?:string,week?:number,daily?:{review:boolean;recallIndex:number}):Lesson|undefined{
  if(!__BREZEL_PREVIEW__)throw Error("Открой Brezel из чата с ботом Telegram.");
  if(mode==="words"||mode==="errors")return personalPreviewStart(mode,level,difficulty);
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
  const unit=personalPreview.get(lesson.id)??previewLessons[lesson.id];
  const items=previewCards(unit,lesson.kind);
  const question=items[lesson.position];
  const normalize=(text:string)=>text.toLocaleLowerCase("de").normalize("NFKC").replace(/ß/g,"ss").replace(/[^\p{L}\p{N} ]/gu,"").trim().replace(/\s+/g," ");
  const selected=Array.isArray(value)?value.map(i=>(question.wordBank??question.options)[i]).join(" "):value;
  const target=Array.isArray(question.correct)?question.correct.join(" "):question.correct;
  const correct=typeof selected==="string"&&typeof target==="string"?normalize(selected)===normalize(target):selected===target;
  let repaired=false;
  if(lesson.kind!=="words"){
    const key=lesson.kind==="errors"?[...previewMisses].find(([id])=>previewLessons[id].cards.includes(question))?.[0]:lesson.id;
    if(key){
      const misses=previewMisses.get(key)??new Map<PreviewCard,number>();
      if(correct){
        repaired=misses.delete(question)&&lesson.kind==="errors";
      }
      else misses.set(question,(misses.get(question)??0)+1);
      previewMisses.set(key,misses);
    }
  }
  const position=lesson.position+1,score=lesson.score+Number(correct),ended=position===lesson.total;
  const feedback:Feedback={correct,repaired,sample:typeof target==="number"?question.options[target]:target,
    language:question.kind==="choice"?"ru":"de",comment:correct?question.correctFeedback:question.ruleFeedback,
    prompt:[question.scene,question.goal].filter(Boolean).join(" · ")||question.prompt,
    answer:typeof selected==="number"?question.options[selected]:selected,reply:correct?question.reply:""};
  const mistakes=correct?lesson.mistakes:[...(lesson.mistakes??[]),feedback];
  const required=lesson.kind==="errors"||lesson.kind==="words"?lesson.total:lesson.kind==="lesson"&&lesson.total===3?2:Math.ceil(lesson.total*.75);
  const passed=ended&&score>=required&&(lesson.kind!=="lesson"||correct);
  const answerStreak=correct?(lesson.answerStreak??0)+1:0;
  const repairedCount=(lesson.repairedCount??0)+Number(repaired);
  return {...lesson,position,score,ended,passed,mistakes,feedback,answerStreak,repairedCount,
    card:items[position]?previewCard(items[position],lesson.difficulty==="guided"&&lesson.kind!=="exam"):null};
}
