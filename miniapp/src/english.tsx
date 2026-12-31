import {LevelExam,LearningContext} from "./learning-progress";
import {useState,useEffect,useRef,useContext} from "react";
import cases from "../../app/english_cases.json";
import {CaseTask,type Assessment} from "./english-case";
import {cleanEnglish,dailyProgress} from "./learning";
import course from "../../app/english.json";
import {request,type Sea} from "./game-client";
import {VoiceMessage} from "./voice-message";
import {ModeCard,StudyHome,TextbookWeeks,StudyDifficulty} from "./study-home";
import {playCue,speakEnglish as hear,stopSpeech} from "./retro-audio";
import {StudyMark} from "./study-celebration";
import {lifeIndex} from "./growth";
import {Fish,feeds,type Apply} from "./market";

const names={lesson:"Урок",review:"Повторение",errors:"Разбор ошибок",words:"Мои слова",pictures:"Слова по картинкам",dialogue:"Переписки",listening:"На слух",theory:"Теория",exam:"Зачёт",meeting:"Вести встречу",repeat:"Произношение",phrase:"Как сказать",chat:"Разговор с рыбкой"};
type Mode=keyof typeof names;
type Tutor={reply:string;transcript:string;model:string;tip:string};
const sentence=(i:number)=>course[i].line.replace("___",course[i].word);

export const level=(i:number)=>["B1","B2","C1"][Math.min(Math.floor(i/32),2)];
const visuals=[["📩","an email","письмо"],["📅","a calendar","календарь"],["🎧","a headset","гарнитура"],["🔐","a lock","замок"],["🛠️","tools","инструменты"],["🔑","a key","ключ"],["💻","a laptop","ноутбук"],["📊","a chart","диаграмма"],["🖥️","a monitor","монитор"],["🛡️","a shield","щит"],["🧾","a receipt","чек"],["📦","a package","посылка"],["🗂️","folders","папки"],["💾","a floppy disk","дискета"],["🔋","a battery","батарея"],["🖱️","a mouse","мышь"],["🎙️","a microphone","микрофон"],["⚙️","a gear","шестерёнка"],["📎","a paper clip","скрепка"],["🧩","a puzzle piece","деталь пазла"]];
const scenarios=["Договорись о сроке, хотя QA просит ещё день.","Выясни причину задержки и назначь ответственного.","Сравни два плана релиза и добейся решения.","Верни обсуждение к цели и зафиксируй следующие шаги."];
let unfinished:{answers:string[];i:number;step:number;intro:boolean;difficulty:"guided"|"independent"}|undefined;

const smallTalk=[
 ["👋 На вечеринке","I'm Sam. What's your name?","I'm Alex.","It's Monday.","Я Алекс."],
 ["🍳 На кухне","What are you making?","Pancakes. Want one?","At breakfast.","Блинчики. Хочешь один?"],
 ["🎬 После кино","How was the movie?","I loved it!","At seven.","Мне очень понравилось!"],
 ["🧳 Такси уже ждёт","Ready to go?","Almost. Where are my keys?","By train.","Почти. Где мои ключи?"],
 ["🍕 Договоритесь об ужине","What time shall we meet?","How about six?","Just one slice.","Может, в шесть?"],
 ["📦 Тяжёлая коробка","Need a hand?","Yes, please!","Two tickets, please.","Да, помоги, пожалуйста!"],
 ["🎧 Звонок из метро","Can you hear me?","Loud and clear!","It's mine.","Отлично слышно!"],
 ["🎾 Позови друга на корт","When are you free?","On Saturday.","With my sister.","В субботу."],
 ["☔ Перенеси прогулку","It's pouring outside!","Let's go tomorrow.","Let's walk faster.","Давай пойдём завтра."],
 ["🏖️ Каникулы","Any plans for the weekend?","I'm going to the beach.","Last weekend.","Поеду на пляж."],
 ["🎲 Пикник под угрозой","What if it rains?","We can play cards indoors.","It rained yesterday.","Можем поиграть в карты дома."],
 ["📚 В библиотеке","When is this book due?","Next Friday.","On the top shelf.","В следующую пятницу."],
 ["🚆 В поезде","How long is the ride?","About an hour.","At noon.","Около часа."],
 ["🐶 Щенок у двери","Why is he barking?","He's hungry.","He's three.","Он голодный."],
 ["🚲 Велопрогулка","What's wrong with your bike?","I've got a flat tyre.","It's blue.","У меня спустило колесо."],
 ["🔑 У подъезда","How do I get in?","Press the green button.","On the third floor.","Нажми зелёную кнопку."],
 ["🥐 В пекарне","How many would you like?","Two, please.","Yes, please.","Два, пожалуйста."],
 ["🧣 На рынке","How much is this scarf?","Ten pounds.","Ten minutes.","Десять фунтов."],
 ["👟 В магазине","Are these too small?","Yes. Do you have a bigger size?","Yes. What time is it?","Да. Есть размер побольше?"],
 ["🎢 В парке","What shall we do first?","Let's try the roller coaster!","Last summer.","Давай прокатимся на американских горках!"],
 ["🕶️ На пляже","Whose sunglasses are these?","They're mine.","They're black.","Они мои."],
 ["🐈 Кот ждёт ужин","Can you feed the cat?","Sure, I'll do it now.","He's orange.","Конечно, сейчас покормлю."],
 ["🍜 Выбираешь блюдо","What do you recommend?","Try the noodles.","For two, please.","Попробуй лапшу."],
 ["🥪 В кафе","For here or to go?","To go, please.","No onions, please.","С собой, пожалуйста."],
 ["🗺️ В незнакомом городе","Where's the station?","Just around the corner.","In ten minutes.","Сразу за углом."],
 ["🏨 В отеле","How many nights?","Just one.","Room twelve.","Всего одна ночь."],
 ["📞 Плохо слышно. Переспроси","The code is …","Could you say that again?","Got it, thanks!","Повторите, пожалуйста."],
 ["📷 Помоги с камерой","How do I take a photo?","Tap here.","It's a nice photo.","Нажми сюда."],
 ["⚽ После матча","Who won?","We did!","Yesterday!","Мы!"],
 ["🌱 Пообещай полить цветы","Can you water my plants?","Of course I will.","I'm afraid I can't.","Конечно, полью."],
 ["🎒 Перед выходом","Have we got everything?","Yes, it's all here.","At the bus stop.","Да, всё здесь."],
 ["🌙 Попрощайся","See you tomorrow!","Good night!","Nice to meet you!","Спокойной ночи!"],
];

function Warmup({lesson}:{lesson:number}){
 const [scene,line,reply,other,translation]=smallTalk[lesson%smallTalk.length];
 const [reverse]=useState(()=>Math.random()<.5);
 const [choice,choose]=useState("");
 return <div className="ocean-guide"><div>
  <strong>{scene} · Разминка без оценки</strong>
  <p lang="en">{line}</p>
  <button type="button" onClick={()=>hear(line)}>▶ Слушать</button>
  <p>Что ответишь?</p>
  {(reverse?[other,reply]:[reply,other]).map(text=>
    <button type="button" lang="en" key={text} disabled={choice===reply||choice===text} onClick={()=>choose(text)}>{text}</button>)}
  <p role="status">{choice&&(choice===reply?`Верно! ${translation}`:"Попробуй другую реплику.")}</p>
  {choice===reply&&<button type="button" onClick={()=>hear(reply)}>▶ Послушать ответ</button>}
 </div></div>;
}
export function English({today,balance,sea,apply,live,refresh,initial}:{today:string;balance:number;sea:Sea;apply:Apply;live:boolean;refresh:()=>void;initial?:Mode}){
 const count=sea.done.length;
 const completed=new Set(sea.done);
 const last=sea.done.at(-1)??0;
 function remaining(base:number,size:number){
  const first=last>=base&&last<base+size?last:base;
  for(let n=0;n<size;n++){
   const k=base+(first-base+n)%size;
   if(!completed.has(k))return k
  }
  return base
 }
 const next=count===96?last:remaining(0,96);
 const doneAt=(n:number)=>sea.done.filter(k=>Math.floor(k/32)===n).length;
 const due=Object.entries(sea.reviews??{}).filter(([,r])=>r.due<=today).map(([id])=>Number(id));
 const [i,choose]=useState(next),[mode,open]=useState<Mode|undefined>(initial);
 const [answers,record]=useState<string[]>([]);
 const [assessment,report]=useState<Assessment>();
 const [feedback,showFeedback]=useState(false);
 const [intro,setIntro]=useState(false);
 const [step,setStep]=useState(0),[mistakes,mark]=useState<number[]>(sea.errors??[]),[text,write]=useState(""),[busy,setBusy]=useState(false);
 const feedbackNote=useRef<HTMLParagraphElement>(null);
 const [info,setInfo]=useState(""),[coach,reply]=useState<Tutor>(),[difficulty,setGuide]=useState<"guided"|"independent">(()=>{try{return localStorage.getItem("brezel-study-difficulty")==="independent"?"independent":"guided"}catch{return "guided"}});
 const [turns,add]=useState(0),[variant,shuffle]=useState(0),[ok,pass]=useState(false);
 const exam=mode==="exam",idx=exam?i-7+Math.min(7,step):i,card=course[idx],full=sentence(idx);
 const practice=mode==="lesson"||mode==="review"||mode==="errors",item=cases[idx];
 const pool=Array.from({length:course.length},(_,n)=>n);
 const random=(ids:number[])=>ids[Math.floor(Math.random()*ids.length)]??0;
 function start(m?:Mode,n=next){
   showFeedback(false);setIntro(m==="lesson"&&difficulty==="guided");
   record([]);report(undefined);setStep(0);setInfo("");write("");reply(undefined);add(0);choose(n);open(m);pass(false);shuffle(Math.floor(Math.random()*64));
 }

 async function talk(audio?:Blob){
   if(busy||!mode)return false;
   setBusy(true);setInfo("");
   try{
    if(!live){
      reply({reply:scenarios.length&&turns%2?"What would you suggest as the next step?":"Who can own this action?",tip:"Демо · в Telegram доступен разбор ответа.",transcript:text,model:full});
    }else{
      const data=new FormData();data.append("lesson",String(idx));data.append("mode",mode);if(audio)data.append("audio",audio,"speech.webm");
      const res=await request<Tutor>("/api/ocean-talk",audio?data:{mode,lesson:idx,text});reply(res);refresh();
    }
    write("");add(t=>t+1);return true;
   }catch(e){setInfo((e as Error).message);return false}finally{setBusy(false)}
 }
 const [award,reward]=useState(0);
 const [gains,setGains]=useState<string[]>([]);
 const {go}=useContext(LearningContext)!;
 const total=exam?8:practice?3:2;
 function correct(){
   playCue("correct");write("");setInfo("");showFeedback(true);
 }
 async function answer(value:string,result?:Assessment){
   if(busy||!mode||ok)return;
   const gap=exam||practice&&step===1;
   const accepted=gap?[item.key,...item.also]:practice?[step===0?item.inference:item.model]:[step===0?card.word:full];
   if(!result?.receipt&&!accepted.some(v=>cleanEnglish(value)===cleanEnglish(v))){
     if(!mistakes.includes(idx)){
       mark([...mistakes,idx]);void apply({op:"ocean",action:{op:"mistake",lesson:idx}});
     }
     if(!result)setInfo((gap?item.why:practice?item.reason:card.hint)+" Попробуй ещё раз.");
     playCue("retry");return;
   }
   const submitted=[...answers.slice(0,step),value];
   if(step+1<total){record(submitted);correct();return}
   setInfo("");setBusy(true);
   const saved=await apply({op:"ocean",action:{op:"learn",lesson:i,mode,answers:practice||exam?submitted:[card.word,full]}});
   setBusy(false);
   if(saved){
     const ocean=saved.game.ocean!;
     const id=sea.active;
     const growth=id===null?0:(ocean.growth[id]??0)-(sea.growth[id]??0);
     const treats=(Object.keys(feeds) as (keyof typeof feeds)[]).filter(k=>ocean.inventory[k]>(sea.inventory[k]??0));
     setGains([...(growth>0?[`Рост +${growth}`]:[]),...treats.map(k=>feeds[k]+" +1")]);
     const dailyBonus=sea.chestDate!==today&&ocean.chestDate===today?ocean.chestReward??dailyProgress(ocean,"ocean",today).total:0;
     reward(Math.max(0,(saved.game.wallet?.coins??balance)-balance-dailyBonus));
     write("");report(result);pass(true);mark(ocean.errors??[]);playCue("milestone")
   }else setInfo("Занятие не сохранилось. Попробуй ещё раз.");
 }
 const phrase=mode==="dialogue"?card.question:mode==="pictures"?card.icon:mode==="listening"?"Собери фразу на слух":card.ru;
 const options=step===0?[card.word,...card.wrong]:[full,sentence((idx+1+variant)%96),sentence((idx+9+variant)%96)];
 const rotated=options.map((_,k)=>options[(k+idx+step+variant)%3]);
 const visual=(idx+variant)%visuals.length;
 const speak=["repeat","phrase","meeting","chat"].includes(mode??"");
 const [panel,setPanel]=useState<"home"|"course"|"dialogues">("home");
 const [section,select]=useState(Math.floor(next/32));
 const [week,setWeek]=useState<number|null>(1+Math.floor(next%32/8));
 const [query,search]=useState("");
 const [returnTo,origin]=useState<Mode>();
 const [daily,setDaily]=useState(false);
 const [resume,remember]=useState(()=>unfinished);
 const levels=["B1","B2","C1"],titles=["В команде","Планы и сроки","Приоритеты и оценки","Поездки и итоги встреч","Фасилитация встреч","Планирование спринта","Работа с заказчиком","Договорённости","Условия и дипломатия","Защита решений","Управление конфликтами","Стратегия и риски"];
 const base=section*32,active=levels[section],weekBase=Math.floor(i/8)*8;
 const weeks=Array.from({length:4},(_,j)=>{
   const from=base+j*8,scene=titles[section*4+j];
   return {number:j+1,passed:sea.exams.includes(from+7),lessons:course.slice(from,from+8).map((v,n)=>({
    scene,id:String(from+n),title:v.title,questions:3
   }))}
 });
 function guide(value:"guided"|"independent"){
  setGuide(value);try{localStorage.setItem("brezel-study-difficulty",value)}catch{}
 }
 useEffect(()=>{
   if(info)feedbackNote.current?.scrollIntoView({block:"nearest"});
 },[info]);
 useEffect(()=>{
   document.querySelector(".phone-scroll")?.scrollTo(0,0);
   if(mode==="pictures"&&step===0&&feedback)hear(visuals[visual][1]);
   return stopSpeech;
 },[panel,mode,i,step,ok,intro,feedback]);
 useEffect(()=>{
   if(mode==="lesson"){
    unfinished=ok?undefined:{i,step,difficulty,intro,answers};
    remember(unfinished)
   }
 },[mode,i,step,difficulty,ok,intro,answers]);
 const progress={level:level(last),completed:count,total:96,levels:{},exams:sea.exams.length,perfectExams:0,due:due.length,streak:0,
   dailyComplete:count===96||sea.dailyDay===today,dailyReviewDone:true,practice:{...sea.practice,reviews:sea.practice.review,dialogues:sea.practice.dialogue}};
 const back=<button type="button" className="textbook-back soft-action" disabled={busy} onClick={()=>{
  if(returnTo){start(returnTo);origin(undefined)}
  else if(mode){start();setDaily(false)}else setPanel("home")
 }}>{returnTo==="words"?"‹ К моим словам":returnTo?"‹ К теории":mode&&panel==="course"?"‹ К курсу":mode&&panel==="dialogues"?"‹ К перепискам":"‹ К режимам"}</button>;
 if(!mode&&panel==="course")return <section className="page-panel study-page study-course">
  {back}
  <div className="study-course-intro"><h2>Курс B1–C1</h2>
   <p>В каждой неделе восемь уроков и зачёт. За новый урок получишь 20 BC, за первый зачёт каждой недели — жетон.</p>
   <p>{["Разбери сообщение коллеги, объясни причину и предложи следующий шаг.","Веди обсуждение, сравнивай варианты и договаривайся с заказчиком.","Замечай скрытые допущения, оспаривай выводы и защищай позицию дипломатично."][section]} Можно начать с любого урока.</p></div>
  <div className="study-levels" role="group" aria-label="Уровень английского">{levels.map((name,n)=>
    <button className="soft-action" key={name} aria-pressed={section===n} onClick={()=>{select(n);setWeek(1+Math.floor(remaining(n*32,32)%32/8))}}>
     <strong>{name}</strong><small>{["Общение","Встречи","Переговоры"][n]}</small><small>{doneAt(n)}/32</small>
    </button>)}</div>
  <StudyDifficulty value={difficulty} onChange={guide}/>
  <button className="primary-action" onClick={()=>start("lesson",remaining(base,32))}>
   {doneAt(section)===32?"Повторить "+active:"Продолжить "+active}</button>
  <LevelExam key={active} level={active}/>
    <TextbookWeeks weeks={weeks} completed={new Set(sea.done.map(String))} loading={busy} currentWeek={week} setWeek={setWeek}
    onLesson={id=>start("lesson",+id)} onExam={w=>start("exam",base+w*8-1)}/>
 </section>;
 if(!mode&&panel==="dialogues")return <section className="page-panel study-page english">{back}<h2>Переписки</h2>
  {pool.map(n=><button key={n} className="soft-action" onClick={()=>start("dialogue",n)}>{course[n].title} · {course[n].question}</button>)}
 </section>;
 if(!mode)return <section className="page-panel study-page study-home">
  <StudyHome ocean progress={progress} studyDays={sea.foodStudyDays??0} live={live} loading={busy} difficulty={difficulty} chooseDifficulty={guide}
    resume={resume?{title:course[resume.i].title,total:3,position:resume.step+1}:null}
    resumeLesson={()=>{if(resume){guide(resume.difficulty);start("lesson",resume.i);record(resume.answers);setStep(resume.step);setIntro(resume.intro)}}}
    daily={()=>{setDaily(true);start("lesson")}} openCourse={()=>setPanel("course")} review={()=>start("review",random(due))}
    errors={()=>start("errors",mistakes[0])} words={()=>{search("");start("words")}} pictures={()=>start("pictures",random(pool))}
    dialogues={()=>setPanel("dialogues")} theory={()=>{search("");start("theory")}}/>
  <section className="study-modes"><h3>Разговорная практика</h3><div className="study-practice-grid">
  {(["meeting","listening","repeat","phrase","chat"] as const).map((m,n)=><ModeCard key={m} name={names[m]}
   icon={["🎙","♫","◉","?","🐠"][n]} tone={ (["violet","mint","rose","amber","blue"] as const)[n]}
   action="Начать" onOpen={()=>start(m,m==="meeting"?random(pool.filter(j=>!sea.meetings?.includes(j))):random(pool))}>
   {["Проведи рабочую встречу на английском.","Собери фразу по записи.","Повтори образец вслух.","Подбери рабочую формулировку.","Поговори с питомцем на английском."][n]}</ModeCard>)}</div></section>
 </section>;
 function bookmark(k:number){
  const saved=sea.bookmarks?.includes(k)??false;
  return <button className="soft-action" disabled={busy} aria-pressed={saved} onClick={async()=>{
   setBusy(true);try{if(!await apply({op:"ocean",action:{op:"bookmark",lesson:k,saved:!saved}}))setInfo("Не удалось обновить словарь.")}finally{setBusy(false)}
  }}>{saved?"★ В моих словах":"☆ В мои слова"}</button>
 }
 const list=(mode==="words"?sea.bookmarks??[]:course.map((_,k)=>k)).filter(k=>[level(k),course[k].title,course[k].ru,course[k].hint,cases[k].scene,cases[k].why,sentence(k)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 if(mode==="errors"&&!mistakes.length&&!ok)return <section className="page-panel study-page">{back}<h2>Разбор ошибок</h2><p>Пока нет ошибок. Здесь появятся задания, которые стоит повторить.</p></section>;
 const [before,after]=card.line.split("___");
 const guideCard=<div className="ocean-guide">
  <strong>Твоя задача</strong>
  <p>{item.task}</p>
  <strong>На что обратить внимание</strong>
  <p>{item.why}</p>
  <strong>Как это сказать</strong>
  <p>{card.hint}</p>
  <div><b lang="en">{before}<mark>{card.word}</mark>{after}</b><p>{card.ru}</p>
   <button onClick={()=>hear(full)}>▶ Слушать</button><button onClick={()=>hear(full,true)}>Медленно</button></div>
  <strong>Ещё пример</strong>
  <div><b lang="en">{card.example.en}</b><p>{card.example.ru}</p>
   <button onClick={()=>hear(card.example.en)}>▶ Слушать пример</button></div>
 </div>;
 if(mode==="lesson"&&intro)return <section className="page-panel study-page english">
  {back}<div className="section-kicker">{level(i)} · Разбор темы</div><h2>{card.title}</h2>
   <Warmup key={i} lesson={i}/>
   <p>{item.task}</p>
   <details><summary>Правило и примеры</summary>{guideCard}</details>
  <button className="primary-action" onClick={()=>setIntro(false)}>К заданиям</button>
 </section>;
 const picture=mode==="pictures"&&step===0;
 const gap=exam||practice&&step===1;
 const sample=gap?item.line.replace("___",item.key):practice?step===0?item.inference:assessment?.model||item.model:picture?visuals[visual][1]:full;
 const why=gap?item.why:practice?step===0?item.reason:assessment?.tip||item.reason:card.hint;
 const reaction=<div className="lesson-feedback lesson-feedback-enter" data-correct="true" role="status">
  <div className="study-reaction">
   {sea.active!==null&&<div className="study-pet"><Fish id={sea.active} age={lifeIndex(sea.growth[sea.active])}/></div>}
   <StudyMark kind="correct"/><strong>Верно!</strong>
  </div>
  {assessment&&<div><small>Твой ответ</small><p lang="en">{assessment.transcript}</p></div>}
  <div><small>{practice&&step===2?"Один из вариантов":"Подходящий ответ"}</small><p lang="en">{sample}</p>{!practice&&!exam&&<p>{picture?visuals[visual][2]:card.ru}</p>}</div>
  {!picture&&<div><small>{assessment?"Разбор ответа":"Почему так"}</small><p>{why}</p></div>}
  <button onClick={()=>hear(sample)}>▶ Слушать</button>
 </div>;
 return <section className="page-panel study-page english">
 {back}
 {mode==="theory"||mode==="words"?<>
 <h2>{names[mode]}</h2>
 <input type="search" aria-label="Поиск по фразам" placeholder="Тема, слово или перевод" value={query} onChange={e=>search(e.target.value)}/>
 {!list.length&&<p>{query?"Ничего не найдено.":"Нажми «☆ В мои слова» в уроке или справочнике. Здесь появятся сохранённые фразы."}</p>}
 {list.map(k=><details key={k}><summary>{level(k)} · {mode==="words"?sentence(k):course[k].title}</summary>{mode!=="words"&&<p>{sentence(k)}</p>}<p>{course[k].ru}</p><p>{course[k].hint}</p><p>{cases[k].why}</p><p>{course[k].example.en} · {course[k].example.ru}</p><button onClick={()=>hear(sentence(k))}>▶ Слушать</button>{bookmark(k)}<button onClick={()=>{origin(mode);start("review",k)}}>Повторить</button></details>)}
 </>:ok?<><h2>{exam?"Зачёт сдан":"Готово!"}</h2>
 {(award>0||gains.length>0)&&<p className="growth-bonus">{[...(award>0?[`+${award} BC`]:[]),...gains].join(" · ")}</p>}{reaction}
 {!initial&&<button className="soft-action" onClick={()=>go("Домик")}>В аквариум</button>}
 <button onClick={()=>start("repeat",idx)}>Произнести фразу из правила</button>
 {bookmark(idx)}
 <button className="primary-action" onClick={()=>{
   if(returnTo){start(returnTo);origin(undefined);return}
   if(mode==="lesson"&&!daily&&sea.done.filter(n=>n>=weekBase&&n<weekBase+8).length<8)start("lesson",remaining(weekBase,8));
   else if(mode==="pictures"||mode==="listening")start(mode,random(pool));
   else if(mode==="errors"&&mistakes.length)start(mode,mistakes[0]);
   else if(mode==="review"&&due.length)start(mode,random(due));
   else {start();setDaily(false);if(mode==="lesson"&&!daily){setPanel("course");select(Math.floor(i/32));setWeek(Math.floor(i%32/8)+1)}}
 }}>{mode==="lesson"&&!daily&&sea.done.filter(n=>n>=weekBase&&n<weekBase+8).length===8?"К зачёту недели":"Дальше"}</button></>:feedback?<>{reaction}
 <button className="primary-action" onClick={()=>{showFeedback(false);setStep(step+1)}}>Дальше</button></>:<>
 <div className="section-kicker">{level(i)} · {names[mode]} {!speak&&" · "+(step+1)+"/"+total}</div>
 <h2>{mode==="pictures"&&!step?"Что на картинке?":mode==="pictures"?"Закрепи рабочую фразу":card.title}</h2>
 {!speak&&<progress value={step+1} max={total}/>}
 {practice&&difficulty==="guided"&&<details key={step}><summary>Вспомнить правило и примеры</summary>{guideCard}</details>}
 {practice||exam?<CaseTask key={idx+"-"+step} index={idx} step={step} weekly={exam} live={live}
   busy={busy} guided={difficulty==="guided"} lock={setBusy} send={answer}/>:mode==="pictures"&&step===0?<><div style={{fontSize:88,textAlign:"center"}}>{visuals[visual][0]}</div>
 {[0,1,2].map(j=>(visual+(j+variant)%3)%visuals.length).map(n=><button key={n} onClick={()=>{
  if(n===visual){correct()}else {hear(visuals[n][1]);setInfo("Это "+visuals[n][2]+". Попробуй ещё раз.")}
 }}>{visuals[n][1]}</button>)}</>:speak?<>
 {mode==="meeting"&&<><b>Встреча · {Math.min(turns,3)}/3 реплики</b><p>{scenarios[idx%4]}</p><progress value={turns} max={3}/></>}
 <h3>{coach?.reply??(mode==="repeat"?full:mode==="phrase"?"Что хочешь сказать по-английски?":mode==="chat"?"Hi! How was your day?":card.question)}</h3>
 {mode!=="phrase"&&<button onClick={()=>hear(coach?.reply??(mode==="repeat"?full:mode==="chat"?"Hi! How was your day?":card.question))}>▶ Слушать</button>}
 {coach&&<section><p>{coach.transcript}</p><strong>{coach.model}</strong><p>{coach.tip}</p></section>}
 <form onSubmit={e=>{e.preventDefault();void talk()}}><input maxLength={800} value={text} placeholder="Твоя реплика" onChange={e=>write(e.target.value)}/><button className="primary-action" disabled={busy||!text.trim()}>Отправить</button></form>
 <VoiceMessage live={live} disabled={busy} send={talk}/>
 {mode==="meeting"&&turns>=3&&<button onClick={()=>start("meeting",random(pool))}>Ещё одна встреча</button>}
 </>:<>
 <p>{mode==="pictures"?card.ru:phrase}</p>
 {step===0&&<h3>{card.line}</h3>}
 {difficulty==="guided"&&step===0&&<p>{card.hint}</p>}
 <button onClick={()=>hear(mode==="dialogue"?card.question:full)}>▶ Слушать</button>
 <button onClick={()=>hear(mode==="dialogue"?card.question:full,true)}>Медленно</button>
 {rotated.map(opt=><button className="choice-answer soft-action" key={opt} disabled={busy} onClick={()=>void answer(opt)}>{opt}</button>)}
 </>}
 </>}
 {info&&<p ref={feedbackNote} role="status">{info}</p>}
 </section>
}
