import {useEffect,useState} from "react";
import {request,type StudyProgress} from "./game-client";
import {telegram} from "./telegram-host";

type Card={kind:"choice"|"type"|"dictation"|"order";prompt:string;options:string[];listen:string;hint:string};
type Lesson={intro?:{rule:string;examples:{de:string;ru:string}[]}|null;id:string;kind:"lesson"|"exam"|"review";level:string;position:number;total:number;score:number;ended:boolean;passed:boolean;title:string;card:Card|null;feedback:{correct:boolean;sample:string;comment:string}|null};
type Response={study:Lesson|null};
const demoCards:Card[]=[
  {kind:"choice",prompt:"Что означает «Wie heißen Sie?»",options:["Как вас зовут?","Как вы поживаете?","Откуда вы?"],listen:"Wie heißen Sie?",hint:"heißen — зваться"},
  {kind:"type",prompt:"Представься на немецком. Тебя зовут Лена.",options:[],listen:"",hint:"Ich heiße …"},
  {kind:"order",prompt:"Собери фразу «Я из Берлина».",options:["Berlin","Ich","aus","komme"],listen:"",hint:"kommen aus — быть родом из"},
];
function demoLesson():Lesson {
  return {id:"demo",kind:"lesson",title:"Знакомство",level:"A1",position:0,total:demoCards.length,score:0,ended:false,passed:false,card:demoCards[0],feedback:null};
}
function speak(text:string) {
  if(!("speechSynthesis" in window))return;
  const sound=new SpeechSynthesisUtterance(text);sound.lang="de-DE";sound.rate=.88;
  speechSynthesis.cancel();speechSynthesis.speak(sound);
}
export function StudyPane({live,progress,onFinish}:{live:boolean;progress:StudyProgress;onFinish:()=>void}) {
  const [lesson,setLesson]=useState<Lesson|null>(null);
  const [loading,setLoading]=useState(live);
  const [error,setError]=useState("");
  const [chosen,setChosen]=useState<number[]>([]);
  const [answer,setAnswer]=useState("");
  const [showFeedback,setShowFeedback]=useState(false);
  const [hint,setHint]=useState(false);
  const [introRead,setIntroRead]=useState(false);
  useEffect(()=>{
    if(!live)return;
    let active=true;
    void request<Response>("/api/study").then(({study})=>{if(active)setLesson(study);})
      .catch(problem=>{if(active)setError(problem.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[live]);
  async function start(mode:"course"|"review") {
    setError("");setLoading(true);setShowFeedback(false);setAnswer("");setChosen([]);setHint(false);setIntroRead(false);
    try {setLesson(live?(await request<Response>("/api/study",{op:"start",mode})).study:demoLesson());}
    catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);}
  }
  async function submit(value:number|string|number[]) {
    if(!lesson||loading||!lesson.card)return;
    setError("");setLoading(true);
    try{
      let next:Lesson|null;
      if(live) next=(await request<Response>("/api/study",{op:"answer",id:lesson.id,position:lesson.position,answer:value})).study;
      else{
        const samples=["Как вас зовут?","Ich heiße Lena.","Ich komme aus Berlin."];
        const correct=lesson.position===0?value===0:lesson.position===1?typeof value==="string"&&/^(ich hei(ße|sse)|mein name ist) lena[.! ]*$/i.test(value.trim()):Array.isArray(value)&&value.map(index=>demoCards[2].options[index]).join(" ")==="Ich komme aus Berlin";
        const position=lesson.position+1;
        const score=lesson.score+Number(correct);
        next={...lesson,position,score,ended:position===lesson.total,passed:score>=2,card:demoCards[position]??null,feedback:{correct,sample:samples[lesson.position],comment:""}};
      }
      if(next){
        setLesson(next);setAnswer("");setChosen([]);setHint(false);setShowFeedback(true);
        telegram()?.HapticFeedback?.notificationOccurred(next.feedback?.correct?"success":"error");
        if(next.ended&&(live||next.passed))onFinish();
      }
    }catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);}
  }
  const card=lesson?.card;
  const intro=lesson?.intro&&!introRead?lesson.intro:null;
  const cardStep=Boolean(card&&!showFeedback&&!intro);
  return <section className="page-panel study-page">
    <div className="section-kicker">{lesson?.level??progress.level} · DEUTSCH</div>
    <h2>{lesson?.title??"Немецкий"}</h2>
    {lesson&&<progress value={lesson.position} max={lesson.total} aria-label="Прогресс занятия"/>}
    {error&&<p role="alert">{error}</p>}
    {!lesson&&<><button className="primary-action" disabled={loading} onClick={()=>void start("course")}>Продолжить курс</button>
      <button className="soft-action" disabled={loading||(live&&progress.due===0)} onClick={()=>void start("review")}>Повторение{progress.due>0?" · "+progress.due:""}</button></>}
    {showFeedback&&lesson?.feedback&&<div className="lesson-feedback" data-correct={lesson.feedback.correct}>
      <strong>{lesson.feedback.correct?"Верно!":"Проверь себя"}</strong>
      <p lang="de">{lesson.feedback.sample}</p>
      {lesson.feedback.comment&&<p>{lesson.feedback.comment}</p>}
      <button className="primary-action" onClick={()=>setShowFeedback(false)}>{lesson.ended?"Итоги":"Дальше"}</button>
    </div>}
    {intro&&<div className="lesson-card">
      <p>{intro.rule}</p>
      {intro.examples.map(({de,ru})=><div key={de} className="lesson-example">
        <button className="soft-action" lang="de" onClick={()=>speak(de)}>{de} <span aria-hidden="true">♪</span></button><small>{ru}</small>
      </div>)}
      <button className="primary-action" onClick={()=>setIntroRead(true)}>Потренироваться</button>
    </div>}
    {cardStep&&card&&<div className="lesson-card">
      <p>{card.prompt}</p>
      {card.listen&&<button className="soft-action" onClick={()=>speak(card.listen)}>Прослушать</button>}
      {card.kind==="choice"&&card.options.map((value,i)=><button className="soft-action" key={i} disabled={loading} onClick={()=>void submit(i)}>{value}</button>)}
      {(card.kind==="type"||card.kind==="dictation")&&<form onSubmit={e=>{e.preventDefault();void submit(answer.trim());}}>
        <input lang="de" aria-label="Ответ на немецком" value={answer} onChange={e=>setAnswer(e.currentTarget.value)} autoComplete="off"/>
        <button className="primary-action" disabled={loading||!answer.trim()}>Ответить</button>
      </form>}
      {card.kind==="order"&&<>
        <div className="word-tray" aria-label="Выбранные слова">{chosen.map(index=><button key={index} className="soft-action" onClick={()=>setChosen(chosen.filter(i=>i!==index))}>{card.options[index]}</button>)}</div>
        <div className="word-tray" aria-label="Доступные слова">{card.options.map((value,i)=><button key={i} className="soft-action" disabled={chosen.includes(i)} onClick={()=>setChosen([...chosen,i])}>{value}</button>)}</div>
        <button className="primary-action" disabled={loading||chosen.length!==card.options.length} onClick={()=>void submit(chosen)}>Проверить</button>
      </>}
      {card.hint&&<><button className="soft-action" onClick={()=>setHint(!hint)} aria-expanded={hint}>Подсказка</button>{hint&&<p>{card.hint}</p>}</>}
    </div>}
    {!showFeedback&&lesson?.ended&&<div className="lesson-feedback" data-correct={lesson.passed}>
      <strong>{lesson.passed?"Занятие завершено":"Попробуй ещё раз"} · {lesson.score}/{lesson.total}</strong>
      <button className="primary-action" disabled={loading} onClick={()=>void start("course")}>{lesson.passed?"Следующее занятие":"Повторить занятие"}</button>
    </div>}
  </section>;
}
