import type {ReactNode} from "react";
import {blankets} from "./blankets";
import {foodRewards,type StudyProgress} from "./game-client";
import type {Difficulty,Lesson} from "./study-data";
import "./study-home.css";

const explanations:Record<Difficulty,string>={
  guided:"Правило, примеры и подсказки доступны во время занятия.",
  independent:"Сначала отвечаешь сам. Образец и объяснение увидишь после ответа.",
};
export function StudyDifficulty({value,onChange,compact=false}:{value:Difficulty;onChange:(value:Difficulty)=>void;compact?:boolean}){
  return <div className="study-style">
    {!compact&&<strong>Как проходить задания</strong>}
    <div className="segmented" role="group" aria-label="Подсказки в занятиях">
      <button type="button" aria-pressed={value==="guided"} onClick={()=>onChange("guided")}>С подсказками</button>
      <button type="button" aria-pressed={value==="independent"} onClick={()=>onChange("independent")}>Самостоятельно</button>
    </div>
    <p>{explanations[value]}</p>
  </div>;
}

type CardProps={name:string;icon:string;tone:"violet"|"rose"|"blue"|"amber"|"mint";children:ReactNode;
  status?:string;reward?:string;action:string;onOpen:()=>void;disabled?:boolean};
function ModeCard({name,icon,tone,children,status,reward,action,onOpen,disabled}:CardProps){
  return <article className="study-mode-card" data-tone={tone}>
    <span className="study-mode-icon" aria-hidden="true">{icon}</span>
    <div className="study-mode-copy">
      <h4>{name}</h4>
      <p>{children}</p>
      {status&&<p className="study-mode-status">{status}</p>}
    </div>
    {reward&&<p className="study-mode-reward"><span aria-hidden="true">✦</span>{reward}</p>}
    <button type="button" className="soft-action study-mode-action" disabled={disabled} onClick={onOpen}>{action}<span aria-hidden="true">›</span></button>
  </article>;
}

function outfit(id:string){
  const item=blankets.find(candidate=>candidate.id===id);
  return item&&`Попона «${item.name}». ${item.label}.`;
}

type HomeProps={progress:StudyProgress;studyDays:number;resume:Lesson|null;live:boolean;loading:boolean;
  difficulty:Difficulty;chooseDifficulty:(value:Difficulty)=>void;
  daily:()=>void;resumeLesson:()=>void;openCourse:()=>void;review:()=>void;pictures:()=>void;dialogues:()=>void;theory:()=>void};
export function StudyHome({progress,studyDays,resume,live,loading,difficulty,chooseDifficulty,daily,resumeLesson,openCourse,review,pictures,dialogues,theory}:HomeProps){
  const nextTreats=Object.values(foodRewards).filter(food=>(studyDays+1)%food.days===0)
    .map(food=>food.name.toLocaleLowerCase("ru")).join(", ");
  const reviewEmpty=live&&progress.due===0;
  return <>
    <header className="study-home-header">
      <div><h2>Учебник</h2><p>{progress.level} · {progress.completed} из {progress.total} уроков</p></div>
      <span className="study-home-emblem" aria-hidden="true">Aa</span>
      <progress value={progress.completed} max={progress.total} aria-label="Прогресс учебника"/>
    </header>

    {resume&&<section className="study-resume">
      <div><strong>{resume.title}</strong><small>Незавершённое занятие · {resume.position}/{resume.total}</small></div>
      <button type="button" className="soft-action" onClick={resumeLesson} disabled={loading}>Вернуться</button>
    </section>}
    <section className="study-today" aria-labelledby="study-today-title">
      <div>
        <h3 id="study-today-title">Занятие на сегодня</h3>
        <p>{progress.dailyComplete?"Выполнено. Новое занятие появится завтра.":
          progress.due>0&&!progress.dailyReviewDone?"Сначала короткое повторение, затем урок дня.":"Короткий урок из твоего курса."}</p>
      </div>
      {!progress.dailyComplete&&<>
        <p className="study-today-reward"><span aria-hidden="true">✦</span>За выполнение {nextTreats}</p>
        <details className="study-today-format">
          <summary>Формат · {difficulty==="guided"?"С подсказками":"Самостоятельно"}</summary>
          <StudyDifficulty value={difficulty} onChange={chooseDifficulty} compact/>
        </details>
        <button type="button" className="primary-action" disabled={loading} onClick={daily}>Начать занятие дня</button>
      </>}
    </section>

    <section className="study-modes" aria-labelledby="study-modes-title">
      <h3 id="study-modes-title">Выбери режим</h3>
      <ModeCard name="Курс A1–B1" icon="Aa" tone="violet" action="Открыть курс" onOpen={openCourse} disabled={loading}
        reward="Уроки дают очки роста и открывают награды. За три новых урока — порция сена.">
        Выбери уровень, тему и формат подсказок. В конце каждой недели есть зачёт.
      </ModeCard>
      <div className="study-practice-grid">
        <ModeCard name="Повторение" icon="↻" tone="blue" action={reviewEmpty?"На сегодня всё":"Начать повторение"} onOpen={review} disabled={loading||reviewEmpty}
          status={`${reviewEmpty?"Нет заданий на сегодня":!live&&progress.due===0?"Пробный раунд":`В очереди ${progress.due}`} · Пройдено ${progress.practice?.reviews??0}`}
          reward={outfit("reminder-ribbon")}>
          Ответь на задания, которые пора вспомнить. В одном раунде до 5 заданий.
        </ModeCard>
        <ModeCard name="Слова по картинкам" icon="▧" tone="rose" action="Открыть карточки" onOpen={pictures} disabled={loading}
          status={`Узнано слов ${progress.practice?.pictures??0}`} reward={outfit("picture-book")}>
          Назови по-немецки то, что видишь, голосом или текстом. Слова берутся из пройденных уроков.
        </ModeCard>
        <ModeCard name="Переписки" icon="•••" tone="mint" action="Выбрать переписку" onOpen={dialogues} disabled={loading}
          status={`Завершено ${progress.practice?.dialogues??0}`} reward={outfit("lettercloth")}>
          Напиши собеседнику и добейся цели: например, договорись о встрече или сделай заказ.
        </ModeCard>
        <ModeCard name="Теория" icon="§" tone="amber" action="Открыть справочник" onOpen={theory}>
          Грамматика A1–B1 с поиском, примерами и озвучкой. Можно читать в любом порядке.
        </ModeCard>
      </div>
    </section>
  </>;
}
