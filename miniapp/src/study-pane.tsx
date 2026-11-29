import {useEffect,useRef,useState} from "react";
import {ApiError,foodRewards,request,type FoodBoost,type StudyProgress} from "./game-client";
import {HorseMotion} from "./motion";
import {playCue,speakGerman} from "./retro-audio";
import {levels,previewAnswer,previewCatalog,previewStart,type Catalog,type Difficulty,type Lesson,type Level,type Mode,type StudyReward} from "./study-data";
import {StudyDialogues} from "./study-dialogues";
import {StudyPictures} from "./study-pictures";
import {StudyTheory} from "./study-theory";
import {telegram} from "./telegram-host";
import {VoiceMessage} from "./voice-message";
import type {PracticeMode} from "./catalog";

type Response={study:Lesson|null};
const levelLabels:Record<Level,string>={A1:"Основы",A2:"Повседневность",B1:"Общение"};
const cardLabels={choice:"Понять смысл",type:"Ответить по-немецки",dictation:"Диктант",order:"Собрать фразу"};
type Props={live:boolean;progress:StudyProgress;pet:number|null;growth:number;skin?:string;foodBoost?:FoodBoost;onFinish:(lesson:Lesson)=>StudyReward|void;onPractice:(mode:PracticeMode,unit?:string)=>void};
export function StudyPane({live,progress,pet,growth,skin,foodBoost,onFinish,onPractice}:Props) {
  const [dialoguesOpen,setDialoguesOpen]=useState(false);
  const [theoryOpen,setTheoryOpen]=useState(false);
  const [picturesOpen,setPicturesOpen]=useState(false);
  const [lesson,setLesson]=useState<Lesson|null>(null);
  const [resume,setResume]=useState<Lesson|null>(null);
  const [catalog,setCatalog]=useState(()=>previewCatalog(progress));
  const initial=levels.find(candidate=>candidate===progress.level)??"A1";
  const [level,setLevel]=useState<Level>(initial);
  const [difficulty,setDifficulty]=useState<Difficulty>("guided");
  const [week,setWeek]=useState<number|null>();
  const [loading,setLoading]=useState(live);
  const [error,setError]=useState("");
  const [chosen,setChosen]=useState<number[]>([]);
  const [choice,setChoice]=useState<number|null>(null);
  const [keyboard,setKeyboard]=useState(false);
  const [answer,setAnswer]=useState("");
  const [showFeedback,setShowFeedback]=useState(false);
  const [hint,setHint]=useState(false);
  const [introRead,setIntroRead]=useState(false);
  const [showGuide,setShowGuide]=useState(false);
  const [practiceOpen,setPracticeOpen]=useState(false);
  const [practiceError,setPracticeError]=useState("");
  const busy=useRef(false);
  const section=useRef<HTMLElement>(null);
  const theoryEntry=useRef<HTMLButtonElement>(null);
  const answerInput=useRef<HTMLInputElement>(null);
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
    setShowFeedback(false);setAnswer("");setChosen([]);setChoice(null);setKeyboard(false);setHint(false);setIntroRead(false);setShowGuide(false);setError("");
    setPracticeOpen(false);setPracticeError("");
  }
  async function start(mode:Mode,key?:string,weekNumber?:number,targetLevel:Level=level,targetDifficulty=difficulty) {
    if(busy.current)return;
    busy.current=true;resetView();setLoading(true);playCue("tap");
    try {
      const opened=live?(await request<Response>("/api/study",{op:"start",mode,level:targetLevel,lesson:key,week:weekNumber,difficulty:targetDifficulty})).study:
        previewStart(catalog,mode,targetLevel,targetDifficulty,key,weekNumber,
          {review:progress.due>0&&!progress.dailyReviewDone,recallIndex:progress.streak});
      if(!opened)throw Error("В этой главе больше нет занятий. Выбери другой урок или уровень.");
      setResume(opened);setLesson(opened);
    }catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);busy.current=false;}
  }
  async function submit(value:number|string|number[]|Blob) {
    if(!lesson||busy.current||!lesson.card)return false;
    busy.current=true;setError("");setLoading(true);
    try{
      let next:Lesson|null;
      if(live){
        let body:object={op:"answer",id:lesson.id,position:lesson.position,answer:value};
        if(value instanceof Blob){
          const form=new FormData();
          form.append("id",lesson.id);form.append("position",String(lesson.position));form.append("audio",value,"voice");
          body=form;
        }
        try{
          next=(await request<Response>("/api/study",body)).study;
        }catch(problem){
          const recovered=problem instanceof ApiError&&problem.status===409
            ?(problem.body as Response|null)?.study:null;
          if(!recovered||recovered.id!==lesson.id||recovered.position<=lesson.position)throw problem;
          next=recovered;
        }
      }else{
        if(value instanceof Blob)return false;
        next=previewAnswer(lesson,value);
      }
      if(next){
        if(next.ended){
          const reward=onFinish(next);
          if(reward)next.reward=reward;
          if(live)void refreshCatalog();
        }
        setLesson(next);setResume(next.ended?null:next);setAnswer("");setChosen([]);setChoice(null);setKeyboard(false);setHint(false);setShowGuide(false);setShowFeedback(true);
        const correct=Boolean(next.feedback?.correct);
        playCue(correct?"correct":"retry");
        telegram()?.HapticFeedback?.notificationOccurred(correct?"success":"error");
      }
      return Boolean(next);
    }catch(problem){setError((problem as Error).message);return false;}
    finally{setLoading(false);busy.current=false;}
  }

  async function submitPractice(audio:Blob) {
    if(!lesson?.voicePractice||busy.current)return false;
    busy.current=true;setLoading(true);setPracticeError("");
    try{
      const form=new FormData();
      form.append("id",lesson.id);form.append("audio",audio,"voice");
      const {study}=await request<Response>("/api/study/voice-practice",form);
      if(!study?.voicePractice?.feedback)throw Error("Результат пока недоступен. Попробуй отправить запись ещё раз.");
      setLesson(study);
      if(study.voicePractice.feedback.correct)onPractice("voice");
      playCue(study.voicePractice.feedback.correct?"correct":"retry");
      return true;
    }catch(problem){setPracticeError((problem as Error).message);return false;}
    finally{setLoading(false);busy.current=false;}
  }
  function insertLetter(letter:string){
    const input=answerInput.current;
    if(!input)return;
    const start=input.selectionStart??answer.length,end=input.selectionEnd??start;
    if(answer.length-(end-start)>=500)return;
    setAnswer(answer.slice(0,start)+letter+answer.slice(end));
    input.focus();
    requestAnimationFrame(()=>input.setSelectionRange(start+letter.length,start+letter.length));
  }
  function toggleWord(index:number){
    setChosen(picked=>picked.includes(index)?picked.filter(item=>item!==index):[...picked,index]);
    playCue("tap");
    telegram()?.HapticFeedback?.selectionChanged?.();
  }
  const card=lesson?.card;
  const bank=card?.kind==="type"?card.wordBank:undefined;
  const bankActive=Boolean(bank&&!keyboard);
  const tiles=card?.kind==="order"?card.options:bankActive?bank:undefined;
  const intro=lesson?.intro&&(showGuide||!introRead&&lesson.position===0)?lesson.intro:null;
  const feedback=showFeedback?lesson?.feedback:null;
  const voicePractice=lesson?.voicePractice;
  const practiceFeedback=voicePractice?.feedback;
  const group=catalog.levels.find(item=>item.level===level);
  const completed=new Set(catalog.completed);
  const currentWeek=week===undefined
    ?group?.weeks.find(unit=>unit.lessons.some(item=>!completed.has(item.id))||!catalog.exams[level]?.includes(unit.number))?.number
    :week;
  const boostLabel=foodBoost&&`Рост ×${foodRewards[foodBoost.food].multiplier} · осталось занятий: ${foodBoost.uses}`;
  if(theoryOpen)return <StudyTheory onBack={()=>{
    setTheoryOpen(false);
    requestAnimationFrame(()=>theoryEntry.current?.focus());
  }}/>;
  if(dialoguesOpen)return <StudyDialogues live={live} initialLevel={level} guided={difficulty==="guided"} onBack={()=>setDialoguesOpen(false)} onComplete={id=>onPractice("dialogues",id)}/>;
  if(picturesOpen)return <StudyPictures live={live} completed={catalog.completed} onBack={()=>setPicturesOpen(false)} onCorrect={id=>onPractice("pictures",id)}/>;
  if(!lesson)return <section className="page-panel study-page" ref={section}>
    <div className="textbook-hero">
      <div><span className="textbook-tag">DEUTSCH</span><h2>Учебник</h2><p>{progress.completed} из {progress.total} уроков</p></div>
      <span className="book-icon" aria-hidden="true"><i/><i/><i/></span>
      <progress value={progress.completed} max={progress.total} aria-label="Прогресс учебника"/>
    </div>
    <button type="button" className="week-title theory-entry" ref={theoryEntry} onClick={()=>setTheoryOpen(true)}>
      <span className="theory-entry-icon" aria-hidden="true">Aa</span>
      <span><strong>Теория</strong><small>Правила, примеры и схемы A1–B1</small></span>
      <b aria-hidden="true">›</b>
    </button>
    {error&&<p role="alert">{error}</p>}
    <div className="daily-study">
      <button className="primary-action" disabled={loading||progress.dailyComplete} onClick={()=>void start("daily")}>
        {progress.dailyComplete?"На сегодня готово":"Занятие на сегодня"}
      </button>
      <small>{progress.dailyComplete?"Новая цель появится завтра.":progress.due>0&&!progress.dailyReviewDone?"Короткое повторение, затем урок. В конце — угощение.":"Выполни цель дня, чтобы заработать угощение."}</small>
    </div>
    <div className="study-levels" aria-label="Уровень немецкого">{levels.map(key=><button className="soft-action" key={key} aria-pressed={level===key} onClick={()=>{setLevel(key);setWeek(undefined);}}>
      <strong>{key}</strong><small>{levelLabels[key]}</small><small>{group?.level===key?group.weeks.flatMap(item=>item.lessons).filter(item=>completed.has(item.id)).length:progress.levels[key]??0}/72</small>
    </button>)}</div>
    <div className="study-mode"><strong>Режим занятия</strong>
      <div className="segmented" aria-label="Режим занятия">
        <button aria-pressed={difficulty==="guided"} onClick={()=>setDifficulty("guided")}>С подсказками</button>
        <button aria-pressed={difficulty==="independent"} onClick={()=>setDifficulty("independent")}>Самостоятельно</button>
      </div>
      <small>{difficulty==="guided"?"Сначала разберём ситуацию, правило и примеры с переводом. Во время задания можно открыть подсказку или вернуться к объяснению.":"Попробуй выполнить задания своими силами. После ответа появятся образец и пояснение."}</small>
    </div>
    <button className="soft-action" disabled={loading} onClick={()=>resume?(resetView(),setLesson(resume)):void start("course")}>{resume?"Вернуться к занятию":`Продолжить ${level}`}</button>
    <section className="textbook-week" aria-label="Повторение">
      <button type="button" className="week-title practice-entry" disabled={loading||(live&&progress.due===0)} onClick={()=>void start("review")}>
        <span><strong>Повторение{progress.due?" · "+progress.due:""}</strong><small>Задания, которые пора вспомнить</small></span>
        <span aria-hidden="true">›</span>
      </button>
      <button type="button" className="week-title practice-entry" onClick={()=>setPicturesOpen(true)}>
        <span><strong>Слова по картинкам</strong><small>Узнано разных слов: {progress.practice?.pictures??0}</small></span>
        <span aria-hidden="true">›</span>
      </button>
    </section>
    <button type="button" className="week-title practice-entry" onClick={()=>setDialoguesOpen(true)}>
      <span><strong>Переписки</strong><small>Договорись о встрече, сделай заказ или реши проблему</small></span>
      <span aria-hidden="true">›</span>
    </button>
    {boostLabel&&<p className="growth-bonus">{boostLabel}</p>}
    <div className="textbook-weeks">
      {group?.weeks.map(unit=>{
        const done=unit.lessons.filter(item=>completed.has(item.id)).length;
        const examDone=catalog.exams[level]?.includes(unit.number);
        return <section className="textbook-week" key={unit.number}>
          <button className="week-title" aria-expanded={currentWeek===unit.number} onClick={()=>setWeek(currentWeek===unit.number?null:unit.number)}>
            <span><small>Неделя {unit.number}</small><strong>{unit.lessons[0].scene}</strong></span><b>{done}/{unit.lessons.length} {currentWeek===unit.number?"↑":"↓"}</b>
          </button>
          {currentWeek===unit.number&&<ol>{unit.lessons.map((item,index)=><li key={item.id}>
            <button type="button" className="lesson-entry" disabled={loading} onClick={()=>void start("lesson",item.id)}>
              <span className="lesson-number">{completed.has(item.id)?"✓":index+1}</span><span><strong>{item.title}</strong><small>{item.scene} · {item.questions} заданий</small></span><span aria-hidden="true">›</span>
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
    {boostLabel&&!lesson.ended&&lesson.kind!=="exam"&&<p className="growth-bonus">{boostLabel}</p>}
    {error&&<p role="alert">{error}</p>}
    {feedback&&<div className="lesson-feedback" data-correct={feedback.correct} role="status">
      <div className="study-reaction">{pet!==null&&<div className="study-pet"><HorseMotion index={pet} growth={growth} skin={skin} action={feedback.correct?"victory":"worry"}/></div>}
        <span className="reaction-icon" aria-hidden="true">{feedback.correct?"✓":"↻"}</span>
        <strong>{feedback.correct?"Верно!":"Пока не получилось"}</strong></div>
      {(feedback.spoken||!feedback.correct)&&feedback.answer&&<div><small>{feedback.spoken?"Что услышали в записи":"Твой ответ"}</small><p lang={feedback.language??"de"}>{feedback.answer}</p></div>}
      <div><small>{feedback.correct?"Подходящий ответ":"Вот как можно ответить"}</small>
        <p lang={feedback.language??"de"}>{feedback.sample}</p></div>
      {feedback.comment&&<div><small>{feedback.correct?"Почему так":"На что обратить внимание"}</small><p>{feedback.comment}</p></div>}
      {feedback.pronunciation&&<div><small>Произношение</small><p>{feedback.pronunciation}</p></div>}
      {feedback.reply&&<div className="lesson-dialogue"><small>Собеседник отвечает</small>
        <p lang="de">{feedback.reply}</p>
        <button className="soft-action" onClick={()=>speakGerman(feedback.reply!)}>Послушать реплику</button>
      </div>}
      {feedback.language!=="ru"&&<button className="soft-action" onClick={()=>speakGerman(feedback.sample)}>♫ Послушать образец</button>}
      <button className="primary-action" onClick={()=>setShowFeedback(false)}>{lesson.ended?"К итогам":"Дальше"}</button>
    </div>}
    {intro&&<div className="lesson-card">
      {intro.objective&&<div><strong>Чему научишься</strong><p>{intro.objective}.</p></div>}
      {intro.opening&&<div className="lesson-dialogue">
        <strong>{intro.scene}</strong>
        <p lang="de">{intro.opening}</p>
        {intro.openingTranslation&&<p>{intro.openingTranslation}</p>}
        <button className="soft-action" onClick={()=>speakGerman(intro.opening)}>Послушать реплику</button>
      </div>}
      <div><strong>Правило</strong><p>{intro.rule}</p></div>
      {intro.application&&<div><strong>Как это работает</strong><p>{intro.application}</p></div>}
      {!!intro.terms?.length&&<details className="lesson-terms">
        <summary>Что означают термины</summary>
        {intro.terms.map(term=><div key={term.title}><strong>{term.title}</strong><p>{term.text}</p></div>)}
      </details>}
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
      {card.voice&&<section aria-label="Ответ голосом">
        <strong>Ответь голосом или текстом</strong>
        <VoiceMessage key={lesson.id+":"+lesson.position} live={live} disabled={loading} send={submit}/>
      </section>}
      {card.kind==="choice"&&<>
        <div className="choice-grid" aria-label="Варианты ответа">
          {card.options.map((value,i)=><button className="soft-action choice-answer" key={i} disabled={loading} aria-pressed={choice===i}
            onClick={()=>{setChoice(i);playCue("tap");telegram()?.HapticFeedback?.selectionChanged?.();}}>{value}</button>)}
        </div>
        <button className="primary-action" disabled={loading||choice===null} onClick={()=>{if(choice!==null)void submit(choice);}}>Проверить ответ</button>
      </>}
      {bank&&<div className="segmented" aria-label="Как отвечать">
        <button aria-pressed={!keyboard} onClick={()=>setKeyboard(false)}>Собрать из слов</button>
        <button aria-pressed={keyboard} onClick={()=>setKeyboard(true)}>Написать самому</button>
      </div>}
      {(card.kind==="dictation"||card.kind==="type"&&!bankActive)&&<form onSubmit={e=>{e.preventDefault();void submit(answer.trim());}}>
        <input ref={answerInput} lang="de" aria-label="Ответ на немецком" placeholder="Напиши по-немецки" value={answer} onChange={e=>setAnswer(e.currentTarget.value)} autoComplete="off" maxLength={500}/>
        <div className="word-tray letter-tray" aria-label="Немецкие буквы">
          {["ä","ö","ü","ß","Ä","Ö","Ü"].map(letter=><button type="button" className="soft-action" key={letter} onClick={()=>insertLetter(letter)}>{letter}</button>)}
        </div>
        <button className="primary-action" disabled={loading||!answer.trim()}>Проверить ответ</button>
      </form>}
      {tiles&&<>
        <div className="word-tray ordered-words" lang="de" aria-label="Выбранные слова">{chosen.length
          ?chosen.map(index=><button key={index} className="soft-action" disabled={loading} onClick={()=>toggleWord(index)}>{tiles[index]}</button>)
          :<small lang="ru">{bankActive?"Выбирай слова по порядку. Слова, которые не подходят по смыслу, оставь внизу.":"Выбирай слова по порядку. Используй каждое предложенное слово."}</small>}</div>
        <div className="word-tray" lang="de" aria-label="Доступные слова">{tiles.map((value,i)=><button key={i} className="soft-action"
          disabled={loading||chosen.includes(i)} onClick={()=>toggleWord(i)}>{value}</button>)}</div>
        <button className="primary-action" disabled={loading||!chosen.length||!bankActive&&chosen.length!==tiles.length}
          onClick={()=>void submit(bankActive?chosen.map(index=>tiles[index]).join(" "):chosen)}>Проверить ответ</button>
      </>}
      {lesson.intro&&<button className="soft-action" onClick={()=>setShowGuide(true)}>К объяснению</button>}
      {card.hint&&<><button className="soft-action" onClick={()=>setHint(!hint)} aria-expanded={hint}>Подсказка</button>{hint&&<p className="exercise-hint">{card.hint}</p>}</>}
    </div>}
    {!feedback&&lesson.ended&&<div className="lesson-feedback" data-correct={lesson.passed}>
      <strong>{lesson.passed?"Занятие пройдено":"Есть что повторить"} · {lesson.score}/{lesson.total}</strong>
      {Boolean(lesson.reward?.growth)&&<p className="growth-bonus">Очки роста: +{lesson.reward?.growth}{(lesson.reward?.multiplier??1)>1?` · угощение ×${lesson.reward?.multiplier}`:""}</p>}
      {!!lesson.reward?.foods.length&&<p className="growth-bonus">Заработано: {lesson.reward.foods.map(food=>food==="hay"?"Сено":foodRewards[food].name).join(", ")}</p>}
      {(lesson.mistakes?.length??0)>0&&<details><summary>Разбор ошибок · {lesson.mistakes?.length}</summary>
        {lesson.mistakes?.map((error,i)=><div className="mistake" key={i}><small>{error.prompt}</small><p lang={error.language}>{error.sample}</p>{error.comment&&<small>{error.comment}</small>}</div>)}</details>}
      {voicePractice&&<section className="lesson-card" aria-label="Дополнительное голосовое задание">
        {practiceOpen?<>
          <strong>Голосовая практика</strong>
          <p>{voicePractice.prompt}</p>
          {practiceFeedback?<>
            <div><small>Что услышали в записи</small><p lang="de">{practiceFeedback.answer}</p></div>
            {practiceFeedback.comment&&<p>{practiceFeedback.comment}</p>}
            {practiceFeedback.pronunciation&&<div><small>Произношение</small><p>{practiceFeedback.pronunciation}</p></div>}
            <button type="button" className="soft-action" lang="de" onClick={()=>speakGerman(practiceFeedback.sample)}>{practiceFeedback.sample} ♪</button>
          </>:<VoiceMessage live={live} disabled={loading} send={submitPractice}/>}
          {practiceError&&<p role="alert">{practiceError}</p>}
          <button type="button" className="soft-action" disabled={loading} onClick={()=>setPracticeOpen(false)}>
            {practiceFeedback?"Свернуть разбор":"Свернуть задание"}
          </button>
        </>:<>
          <button type="button" className="soft-action" disabled={loading} onClick={()=>setPracticeOpen(true)}>
            {practiceFeedback?"Посмотреть разбор записи":"Попробовать голосовое задание"}
          </button>
          <small>Практика по желанию. Урок уже засчитан.</small>
        </>}
      </section>}
      {lesson.passed?<button className="primary-action" disabled={loading} onClick={()=>{
        if(lesson.daily&&lesson.dailyLast){resetView();setLesson(null);return;}
        void start(lesson.daily?"daily":"course",undefined,undefined,lesson.daily?level:lesson.level as Level,lesson.difficulty);
      }}>{lesson.daily?(lesson.dailyLast?"Готово на сегодня":"Начать урок дня"):"Следующее занятие"}</button>:
        <button className="primary-action" disabled={loading} onClick={()=>void start(lesson.daily?"daily":lesson.kind,lesson.lessonId??undefined,lesson.week??undefined,lesson.daily?level:lesson.level as Level,lesson.difficulty)}>Повторить это занятие</button>}
    </div>}
  </section>;
}
