import {useEffect,useRef,useState} from "react";
import {request,type StudyProgress} from "./game-client";
import {HorseMotion} from "./motion";
import {playCue,speakGerman} from "./retro-audio";
import {levels,previewAnswer,previewCatalog,previewStart,type Catalog,type Difficulty,type Lesson,type Level,type Mode} from "./study-data";
import {telegram} from "./telegram-host";

type Response={study:Lesson|null};
const levelLabels:Record<Level,string>={A1:"Основы",A2:"Повседневность",B1:"Общение"};
const cardLabels={choice:"Понять смысл",type:"Ответить своими словами",dictation:"Диктант",order:"Собрать фразу"};
type Props={live:boolean;progress:StudyProgress;pet:number|null;growth:number;onFinish:(lesson:Lesson)=>void};
export function StudyPane({live,progress,pet,growth,onFinish}:Props) {
  const [lesson,setLesson]=useState<Lesson|null>(null);
  const [resume,setResume]=useState<Lesson|null>(null);
  const [catalog,setCatalog]=useState(()=>previewCatalog(progress));
  const initial=levels.find(candidate=>candidate===progress.level)??"A1";
  const [level,setLevel]=useState<Level>(initial);
  const [difficulty,setDifficulty]=useState<Difficulty>("guided");
  const [week,setWeek]=useState<number|null>(1);
  const [loading,setLoading]=useState(live);
  const [error,setError]=useState("");
  const [chosen,setChosen]=useState<number[]>([]);
  const [answer,setAnswer]=useState("");
  const [showFeedback,setShowFeedback]=useState(false);
  const [hint,setHint]=useState(false);
  const [introRead,setIntroRead]=useState(false);
  const [showGuide,setShowGuide]=useState(false);
  const busy=useRef(false);
  const section=useRef<HTMLElement>(null);
  const refreshCatalog=()=>request<Catalog>("/api/study?catalog=1").then(setCatalog).catch(()=>{});

  useEffect(()=>{
    if(!live){setCatalog(previewCatalog(progress));return;}
    let active=true;
    void Promise.all([request<Response>("/api/study"),request<Catalog>("/api/study?catalog=1")])
      .then(([attempt,index])=>{if(active){if(attempt.study&&!attempt.study.ended)setResume(attempt.study);setCatalog(index);}})
      .catch(problem=>{if(active)setError(problem.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[live]);
  useEffect(()=>{if(!live)setCatalog(previewCatalog(progress));},[live,progress]);
  useEffect(()=>{section.current?.scrollIntoView({block:"start"});},[lesson?.id,showFeedback]);
  function resetView(){
    setShowFeedback(false);setAnswer("");setChosen([]);setHint(false);setIntroRead(false);setShowGuide(false);setError("");
  }
  async function start(mode:Mode,key?:string,weekNumber?:number,targetLevel:Level=level,targetDifficulty=difficulty) {
    if(busy.current)return;
    busy.current=true;resetView();setLoading(true);playCue("tap");
    try {
      const opened=live?(await request<Response>("/api/study",{op:"start",mode,level:targetLevel,lesson:key,week:weekNumber,difficulty:targetDifficulty})).study:
        previewStart(catalog,mode,targetLevel,targetDifficulty,key,weekNumber);
      if(!opened)throw Error("В этой главе больше нет занятий. Выбери другой урок или уровень.");
      setResume(opened);setLesson(opened);
    }catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);busy.current=false;}
  }
  async function submit(value:number|string|number[]) {
    if(!lesson||busy.current||!lesson.card)return;
    busy.current=true;setError("");setLoading(true);
    try{
      const next=live?(await request<Response>("/api/study",{op:"answer",id:lesson.id,position:lesson.position,answer:value})).study:previewAnswer(lesson,value);
      if(next){
        setLesson(next);setResume(next.ended?null:next);setAnswer("");setChosen([]);setHint(false);setShowGuide(false);setShowFeedback(true);
        const correct=Boolean(next.feedback?.correct);
        playCue(correct?"correct":"retry");
        telegram()?.HapticFeedback?.notificationOccurred(correct?"success":"error");
        if(next.ended){onFinish(next);if(live)void refreshCatalog();}
      }
    }catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);busy.current=false;}
  }
  const card=lesson?.card;
  const intro=lesson?.intro&&(showGuide||!introRead&&lesson.position===0)?lesson.intro:null;
  const feedback=showFeedback?lesson?.feedback:null;
  const group=catalog.levels.find(item=>item.level===level);
  const completed=new Set(catalog.completed);
  if(!lesson)return <section className="page-panel study-page" ref={section}>
    <div className="textbook-hero">
      <div><span className="textbook-tag">DEUTSCH</span><h2>Учебник</h2><p>{progress.completed} из {progress.total} уроков</p></div>
      <span className="book-icon" aria-hidden="true"><i/><i/><i/></span>
      <progress value={progress.completed} max={progress.total} aria-label="Прогресс учебника"/>
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="study-levels" aria-label="Уровень немецкого">{levels.map(key=><button className="soft-action" key={key} aria-pressed={level===key} onClick={()=>{setLevel(key);setWeek(1);}}>
      <strong>{key}</strong><small>{levelLabels[key]}</small><small>{group?.level===key?group.weeks.flatMap(item=>item.lessons).filter(item=>completed.has(item.id)).length:progress.levels[key]??0}/72</small>
    </button>)}</div>
    <div className="study-mode"><strong>Режим занятия</strong>
      <div className="segmented" aria-label="Режим занятия">
        <button aria-pressed={difficulty==="guided"} onClick={()=>setDifficulty("guided")}>С подсказками</button>
        <button aria-pressed={difficulty==="independent"} onClick={()=>setDifficulty("independent")}>Самостоятельно</button>
      </div>
      <small>{difficulty==="guided"?"Ситуация, объяснение и озвученные примеры. К правилу можно вернуться во время задания.":"Сразу к заданиям. Разбор увидишь после ответа."}</small>
    </div>
    <div className="study-quick">
      <button className="primary-action" disabled={loading} onClick={()=>resume?(resetView(),setLesson(resume)):void start("course")}>{resume?"Вернуться к занятию":`Продолжить ${level}`}</button>
      <button className="soft-action" disabled={loading||(live&&progress.due===0)} onClick={()=>void start("review")}>Повторение{progress.due?" · "+progress.due:""}</button>
    </div>
    <div className="textbook-weeks">
      {group?.weeks.map(unit=>{
        const done=unit.lessons.filter(item=>completed.has(item.id)).length;
        const examDone=catalog.exams[level]?.includes(unit.number);
        return <section className="textbook-week" key={unit.number}>
          <button className="week-title" aria-expanded={week===unit.number} onClick={()=>setWeek(week===unit.number?null:unit.number)}>
            <span><small>Неделя {unit.number}</small><strong>{unit.lessons[0].scene}</strong></span><b>{done}/{unit.lessons.length} {week===unit.number?"↑":"↓"}</b>
          </button>
          {week===unit.number&&<ol>{unit.lessons.map((item,index)=><li key={item.id}>
            <button type="button" className="lesson-entry" disabled={loading} onClick={()=>void start("lesson",item.id)}>
              <span className="lesson-number">{completed.has(item.id)?"✓":index+1}</span><span><strong>{item.title}</strong><small>{item.scene}</small></span><span aria-hidden="true">›</span>
            </button>
          </li>)}<li><button className="lesson-entry" disabled={loading||done<unit.lessons.length} onClick={()=>void start("exam",undefined,unit.number)}>
            <span className="lesson-number">✦</span><span><strong>{examDone?"Зачёт сдан":"Зачёт недели"}</strong><small>{done<unit.lessons.length?"Откроется после всех уроков недели":"Ситуации и самостоятельные ответы"}</small></span>
          </button></li></ol>}
        </section>;
      })}
    </div>
  </section>;
  return <section className="page-panel study-page" ref={section}>
    <button className="textbook-back soft-action" onClick={()=>{resetView();setLesson(null);}}>‹ К учебнику</button>
    <div className="section-kicker">{lesson.level} · {lesson.kind==="exam"?"ЗАЧЁТ":lesson.kind==="review"?"ПОВТОРЕНИЕ":"ТРЕНИРОВКА"}</div>
    <h2>{lesson.title}</h2>
    <progress value={lesson.position} max={lesson.total} aria-label="Прогресс занятия"/>
    {error&&<p role="alert">{error}</p>}
    {feedback&&<div className="lesson-feedback" data-correct={feedback.correct} role="status">
      <div className="study-reaction">{pet!==null&&<div className="study-pet"><HorseMotion index={pet} growth={growth} action={feedback.correct?"victory":"worry"}/></div>}
        <span className="reaction-icon" aria-hidden="true">{feedback.correct?"✓":"↻"}</span>
        <strong>{feedback.correct?"Верно!":"Пока не получилось"}</strong></div>
      {!feedback.correct&&feedback.answer&&<div><small>Твой ответ</small><p lang={feedback.language??"de"}>{feedback.answer}</p></div>}
      <div><small>{feedback.correct?"Подходящий ответ":"Вот как можно ответить"}</small>
        <p lang={feedback.language??"de"}>{feedback.sample}</p></div>
      {feedback.comment&&<div><small>{feedback.correct?"Почему так":"На что обратить внимание"}</small><p>{feedback.comment}</p></div>}
      {feedback.reply&&<div className="lesson-dialogue"><small>Собеседник отвечает</small>
        <p lang="de">{feedback.reply}</p>
        <button className="soft-action" onClick={()=>speakGerman(feedback.reply!)}>Послушать реплику</button>
      </div>}
      {feedback.language!=="ru"&&<button className="soft-action" onClick={()=>speakGerman(feedback.sample)}>♫ Послушать образец</button>}
      <button className="primary-action" onClick={()=>setShowFeedback(false)}>{lesson.ended?"К итогам":"Дальше"}</button>
    </div>}
    {intro&&<div className="lesson-card">
      {intro.opening&&<div className="lesson-dialogue">
        <strong>{intro.scene}</strong>
        <p lang="de">{intro.opening}</p>
        <button className="soft-action" onClick={()=>speakGerman(intro.opening)}>Послушать реплику</button>
      </div>}
      <div><strong>Правило</strong><p>{intro.rule}</p></div>
      {intro.application&&<div><strong>Как это работает</strong><p>{intro.application}</p></div>}
      <strong>Разберём на примерах</strong>
      {intro.examples.map(({de,ru})=><div key={de} className="lesson-example">
        <button className="soft-action" lang="de" onClick={()=>speakGerman(de)}>{de} <span aria-hidden="true">♪</span></button><small>{ru}</small>
      </div>)}
      <button className="primary-action" onClick={()=>{setIntroRead(true);setShowGuide(false);}}>{showGuide?"Вернуться к заданию":"К заданиям"}</button>
    </div>}
    {card&&!feedback&&!intro&&<div className="lesson-card">
      <div className="card-status">{lesson.position+1} / {lesson.total} · {cardLabels[card.kind]}</div>
      {card.speaker&&<div className="lesson-dialogue"><strong>{card.scene}</strong><p lang="de">{card.speaker}</p></div>}
      <p className="exercise-prompt">{card.prompt}</p>
      <p className="exercise-instructions">{card.instruction}</p>
      {card.goal&&<blockquote className="exercise-goal">{card.goal}</blockquote>}
      {card.listen&&<div className="word-tray"><button className="soft-action" onClick={()=>speakGerman(card.listen)}>♫ Прослушать</button>
        {card.kind==="dictation"&&<button className="soft-action" onClick={()=>speakGerman(card.listen,true)}>Медленнее</button>}</div>}
      {card.kind==="choice"&&card.options.map((value,i)=><button className="soft-action choice-answer" key={i} disabled={loading} onClick={()=>void submit(i)}>{value}</button>)}
      {(card.kind==="type"||card.kind==="dictation")&&<form onSubmit={e=>{e.preventDefault();void submit(answer.trim());}}>
        <input lang="de" aria-label="Ответ на немецком" placeholder="Напиши по-немецки" value={answer} onChange={e=>setAnswer(e.currentTarget.value)} autoComplete="off" maxLength={500}/>
        <button className="primary-action" disabled={loading||!answer.trim()}>Проверить ответ</button>
      </form>}
      {card.kind==="order"&&<>
        <div className="word-tray ordered-words" aria-label="Выбранные слова">{chosen.length?chosen.map(index=><button key={index} className="soft-action" onClick={()=>setChosen(chosen.filter(i=>i!==index))}>{card.options[index]}</button>):<small>Нажимай слова, чтобы собрать фразу</small>}</div>
        <div className="word-tray" aria-label="Доступные слова">{card.options.map((value,i)=><button key={i} className="soft-action" disabled={chosen.includes(i)} onClick={()=>setChosen([...chosen,i])}>{value}</button>)}</div>
        <button className="primary-action" disabled={loading||chosen.length!==card.options.length} onClick={()=>void submit(chosen)}>Проверить</button>
      </>}
      {lesson.intro&&<button className="soft-action" onClick={()=>setShowGuide(true)}>К объяснению</button>}
      {card.hint&&<><button className="soft-action" onClick={()=>setHint(!hint)} aria-expanded={hint}>Подсказка</button>{hint&&<p className="exercise-hint">{card.hint}</p>}</>}
    </div>}
    {!feedback&&lesson.ended&&<div className="lesson-feedback" data-correct={lesson.passed}>
      <strong>{lesson.passed?"Занятие пройдено":"Есть что повторить"} · {lesson.score}/{lesson.total}</strong>
      {(lesson.mistakes?.length??0)>0&&<details><summary>Разбор ошибок · {lesson.mistakes?.length}</summary>
        {lesson.mistakes?.map((error,i)=><div className="mistake" key={i}><small>{error.prompt}</small><p lang={error.language}>{error.sample}</p>{error.comment&&<small>{error.comment}</small>}</div>)}</details>}
      {lesson.passed?<button className="primary-action" disabled={loading} onClick={()=>void start("course",undefined,undefined,lesson.level as Level,lesson.difficulty)}>Следующее занятие</button>:
        <button className="primary-action" disabled={loading} onClick={()=>void start(lesson.kind,lesson.lessonId??undefined,lesson.week??undefined,lesson.level as Level,lesson.difficulty)}>Повторить это занятие</button>}
    </div>}
  </section>;
}
