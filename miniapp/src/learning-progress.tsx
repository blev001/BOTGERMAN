import {createContext,useContext,useRef,useState} from "react";
import {finals as rules} from "../../app/worlds.json";
import {billionaire} from "./catalog";
import type {Snapshot} from "./game-client";
import type {Apply} from "./market";
import {courseLevels,dailyDifficultyLabels,dailyProgress,dailyRewards,type Day} from "./learning";
import {playCue} from "./retro-audio";
import "./learning.css";
import {Icon} from "./adventure";

export const LearningContext=createContext<{data:Snapshot|null;apply:Apply;go:(view:"Домик"|"Учебник")=>void}|null>(null);
function useCourse(){
 const {data,apply,go}=useContext(LearningContext)!;
 const {game,study}=data!,world=game.world??"land",ocean=world==="ocean";
 return {eggs:game.eggs,target:ocean?game.ocean!:game,done:game.ocean?.done??[],world,levels:courseLevels(ocean),study,apply,go,day:game.wallet!.day};
}

export function LevelExam({level}:{level:string}){
 const {eggs,target,done,levels,world,study,apply,day}=useCourse();
 const rank=levels.indexOf(level),bonus=rules.bonuses[rank],sea=world==="ocean";
 const count=sea?new Set(done.filter(n=>Math.floor(n/32)===rank)).size:study.levels[level]??0;
 const total=sea?32:72,record=target.finals?.[level],a=record?.attempt,r=record?.result;
 const [egg,earnedEgg]=useState(false);
 const [daily,earnedDaily]=useState(0);
 const dailyTotal=dailyProgress(target,world,day).total;
 const dialog=useRef<HTMLDialogElement>(null);
 const [busy,lock]=useState(false),[error,note]=useState(""),[text,write]=useState(""),[order,setOrder]=useState<number[]>([]);
 const card=a?.card,options=card?.options??[],pos=a?.responses.length??0;
 async function send(answer?:string){
  if(busy)return;
  lock(true);note("");
  try{
   const next=await apply(a&&answer!==undefined?{op:"answerFinal",world,level,id:a.id,position:pos,answer}:{op:"startFinal",level,world});
   if(!next){note("Не удалось сохранить ответ. Закрой экзамен и открой его заново.");return}
   write("");setOrder([]);dialog.current?.scrollTo(0,0);
   if(pos===rules.total-1){
    earnedDaily(next.paidDaily?dailyTotal:0);
    earnedEgg(!eggs.includes(billionaire.id)&&next.game.eggs.includes(billionaire.id));
    playCue("milestone")
   }
  }finally{lock(false)}
 }
 return <div className="level-exam">
  <div><strong>🏆 {sea?"Экзамен курса":"Экзамен"} {level}</strong><b>{record?.paid?"✓ Сдан":"+"+bonus+" BC"}</b></div>
  {count<total?<small>Пройди все уроки уровня · {count}/{total}</small>:<>
    <small>{record?.paid?"Лучший результат "+record.best+"/"+rules.total+" · Бонус получен":rules.pass+" из "+rules.total+" верных ответов · Бонус за первую сдачу"}</small>
    <button className="soft-action" onClick={()=>{note("");earnedDaily(0);earnedEgg(false);dialog.current?.showModal()}}>{a?"Продолжить · "+(pos+1)+"/"+rules.total:r?"Итоги и пересдача":"К экзамену"}</button>
  </>}
  <dialog ref={dialog} className="final-sheet" aria-label={"Экзамен "+level}>
   <header><strong>{sea?"Ocean":"Land"} · Экзамен {level}</strong><button aria-label="Закрыть экзамен" onClick={()=>dialog.current?.close()}>×</button></header>
   {card?<section key={pos}>
    <small>Задание {pos+1} из {rules.total}</small>
    <progress max={rules.total} value={pos}/>
    <strong>{a?.format==="cases"?(card.kind==="gap"?(options.length?"Выбери пропущенную часть":"Впиши пропущенную часть"):"Какой вывод следует из текста?"):card.kind==="gap"?"Впиши пропущенное слово":card.kind==="order"?"Собери фразу":"Выбери перевод"}</strong>
    <p>{card.prompt}</p>
    {card.kind==="gap"&&options.length>0&&<b lang="en">{card.line}</b>}
    {card.kind==="choice"||card.kind==="gap"&&options.length>0?options.map(v=><button className="soft-action" disabled={busy} key={v} onClick={()=>send(v)}>{v}</button>):
    card.kind==="order"?<>
     <p className="final-line">{order.map(n=>options[n]).join(" ")||"…"}</p>
     <div className="final-words">{options.map((v,n)=><button className="soft-action" disabled={busy||order.includes(n)} key={n} onClick={()=>setOrder([...order,n])}>{v}</button>)}</div>
     <button className="soft-action" disabled={busy||!order.length} onClick={()=>setOrder(order.slice(0,-1))}>Убрать слово</button>
     <button className="primary-action" disabled={busy||order.length!==options.length} onClick={()=>send(order.map(n=>options[n]).join(" "))}>Ответить</button>
    </>:<form onSubmit={e=>{e.preventDefault();if(text.trim())void send(text)}}>
     <b>{card.line}</b><input aria-label="Пропущенная часть" autoComplete="off" autoCorrect="off" spellCheck={false} value={text} onChange={e=>write(e.target.value)} maxLength={100}/>
     <button className="primary-action" disabled={busy||!text.trim()}>Ответить</button>
    </form>}
    <small>Можно закрыть экзамен. Принятые ответы сохранятся.</small>
   </section>:<section>
    {r?<>
     <h2>{r.score>=rules.pass?"Экзамен сдан!":"Пока не сдан"} · {r.score}/{rules.total}</h2>
     {daily>0&&<strong role="status">Задания дня выполнены! +{daily} BC в кошельке</strong>}
     {egg&&<strong role="status">🎩 В коллекции Land появилось яйцо «{billionaire.name}»!</strong>}
     {r.award>0&&<b className="final-prize">+{r.award} BC в кошельке магазина</b>}
     {r.mistakes.length>0&&<strong>Разбор ошибок</strong>}
     {r.mistakes.map((item,n)=><div className="final-line" key={n}><b>{item.prompt}</b><p>Твой ответ · {item.answer}</p><p>Верно · {item.expected}</p>{item.phrase&&item.phrase!==item.expected&&item.phrase!==item.prompt&&<small>{item.phrase}</small>}{item.why&&<p>{item.why}</p>}</div>)}
    </>:<h2>Проверка всего уровня {level}</h2>}
    <p>{sea?"Разбери шесть ситуаций и выбери шесть формулировок с тем же смыслом. Экзамен проверяет понимание текста и грамматику в рамках курса.":"Выбери перевод, собери фразу и заполни пропуски."} Для сдачи нужно {rules.pass} верных ответов из {rules.total}.</p>
    <strong>{record?.paid?"Бонус уже получен. Можно улучшить личный рекорд.":"За первую сдачу получишь "+bonus+" BC сверх дневного лимита."}</strong>
    <button className="primary-action" disabled={busy} onClick={()=>send()}>{r?"Пересдать бесплатно":"Начать экзамен"}</button>
   </section>}
   {error&&<p role="alert">{error}</p>}
  </dialog>
 </div>
}

const labels:Record<keyof Day,string>={lesson:"Уроки",practice:"Практика",weekly:"Зачёты",final:"Экзамены",archive:"Архив уроков"};
const asDate=(day:string)=>new Date(day+"T12:00:00Z");
function offset(day:string,n:number){return new Date(+asDate(day)+n*86400000).toISOString().slice(0,10)}
function title(day:string){return asDate(day).toLocaleDateString("ru",{day:"numeric",month:"long",timeZone:"UTC"})}
export function LearningProgress(){
 const {target,day,levels,world,go}=useCourse();
 const daily=dailyProgress(target,world,day),claimed=target.chestDate===day;
 const [page,flip]=useState(0),[picked,pick]=useState("");
 const days=Array.from({length:30},(_,n)=>offset(day,n-29-30*page));
 const history=target.history??{},active=days.filter(d=>history[d]);
 const selected=days.includes(picked)?picked:active.at(-1)??days[29];
 const row=history[selected];
 const lessons=active.reduce((sum,d)=>sum+(history[d].lesson??0)+(history[d].archive??0),0);
 return <>
  <section className="daily-box">
   <div><h3>Задания дня</h3><b>{daily.done.filter(Boolean).length}/3</b></div>
   {daily.tasks.map((task,i)=>
    <button key={task.id} disabled={daily.done[i]} onClick={()=>go(task.target)}>
     <span>{daily.done[i]?"✓":<Icon name={task.category==="study"?"book":task.category==="care"?"pet":"star"}/>}</span>
     <span className="daily-task-copy"><strong>{task.label}</strong>
      {!daily.done[i]&&task.target==="Домик"&&!target.owned.length&&!!target.eggs.length&&<small>Сначала открой яйцо.</small>}
      <small>{task.hint} · {dailyDifficultyLabels[task.difficulty]} · +{dailyRewards[task.difficulty]} BC</small></span>
     {!daily.done[i]&&<b>›</b>}
    </button>)}
   <strong>{claimed?"✓ Начислено "+(target.chestReward??rules.daily)+" BC":"За весь набор · "+daily.total+" BC"}</strong>
  </section>
  <section className="study-log">
   <h3>История обучения</h3>
   <div><button aria-label="Раньше" disabled={page===2} onClick={()=>flip(page+1)}>‹</button>
    <strong>{title(days[0])} – {title(days[29])}</strong>
    <button aria-label="Позже" disabled={!page} onClick={()=>flip(page-1)}>›</button></div>
   <small>Учебных дней · {active.length} из 30　Уроков · {lessons}</small>
   <div className="study-calendar">
    {["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(w=><small key={w}>{w}</small>)}
    {days.map((d,i)=><button key={d} style={i===0?{gridColumn:(asDate(d).getUTCDay()+6)%7+1}:undefined} data-active={!!history[d]} aria-label={title(d)+(history[d]?", есть занятия":"")} aria-pressed={d===selected} onClick={()=>pick(d)}>{Number(d.slice(-2))}</button>)}
   </div>
   <strong>{title(selected)}{selected===day?" · Сегодня":""}</strong>
   <small>{row?(Object.keys(labels) as (keyof Day)[]).filter(k=>row[k]).map(k=>labels[k]+" "+row[k]).join(" · "):"Нет записей за этот день"}</small>
   {world==="ocean"?<small>Даты занятий сохраняются с обновления.</small>:<small>Архив показывает последние сохранённые результаты уроков до обновления.</small>}
  </section>
  <h3>Экзамены за уровень</h3>
  {levels.map(l=><LevelExam key={l} level={l}/>)}
 </>
}
