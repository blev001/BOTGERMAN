import {useEffect,useRef,useState} from "react";
import {speakGerman} from "./retro-audio";
import {VoiceMessage} from "./voice-message";
import {HorseArt} from "./horse-art";
import {usePet3D} from "./pet-mode";

type SceneId="chat"|"meet"|"bakery"|"station";
type Line={de:string;ru:string;hint:string};
type Turn=Line&{user:string;correction:string;summary:string;done:boolean};
type Dialogue={revision:number;turns:Turn[];opening:Line};
const scenes:Record<SceneId,{title:string;goal:string;opening:Line;steps:Line[]}> = {
  chat:{title:"Поболтать",goal:"Любая тема на немецком",opening:{de:"Hallo! Wie geht es dir heute?",ru:"Привет! Как у тебя сегодня дела?",hint:"Mir geht es gut. Und dir?"},
    steps:[{de:"Was hast du heute gemacht?",ru:"Что ты сегодня делал?",hint:"Ich habe Deutsch gelernt."},{de:"Was machst du gern in deiner Freizeit?",ru:"Что ты любишь делать в свободное время?",hint:"Ich gehe gern spazieren."}]},
  meet:{title:"Знакомство",goal:"Представься и скажи, откуда ты",opening:{de:"Hallo, ich bin Mia. Wie heißt du?",ru:"Привет, я Миа. Как тебя зовут?",hint:"Ich heiße Lena."},
    steps:[{de:"Freut mich! Woher kommst du?",ru:"Приятно познакомиться! Откуда ты?",hint:"Ich komme aus Russland."},{de:"Schön, dich kennenzulernen. Bis morgen!",ru:"Приятно познакомиться. До завтра!",hint:"Bis morgen!"}]},
  bakery:{title:"В пекарне",goal:"Закажи выпечку и узнай цену",opening:{de:"Guten Morgen! Was darf es sein?",ru:"Доброе утро! Что желаете?",hint:"Ich hätte gern eine Brezel."},
    steps:[{de:"Gerne. Möchten Sie noch etwas?",ru:"С удовольствием. Хотите что-нибудь ещё?",hint:"Nein, danke. Was kostet die Brezel?"},{de:"Zwei Euro, bitte. Schönen Tag noch!",ru:"Два евро, пожалуйста. Хорошего дня!",hint:"Danke, gleichfalls!"}]},
  station:{title:"На вокзале",goal:"Купи билет и спроси время отправления",opening:{de:"Guten Tag! Wohin möchten Sie fahren?",ru:"Добрый день! Куда вы хотите поехать?",hint:"Eine Fahrkarte nach Berlin, bitte."},
    steps:[{de:"Möchten Sie hin und zurück?",ru:"Вам билет туда и обратно?",hint:"Nur hin, bitte. Wann fährt der Zug?"},{de:"Um 14 Uhr, von Gleis drei. Gute Reise!",ru:"В 14:00 с третьего пути. Счастливого пути!",hint:"Vielen Dank!"}]},
};
const blank=(scene:SceneId):Dialogue=>({revision:0,turns:[],opening:scenes[scene].opening});

function initData(){
  const runtime=window as Window & {Telegram?:{WebApp?:{initData?:string}}};
  return window.location.protocol!=="file:"?runtime.Telegram?.WebApp?.initData??"":"";
}

async function exchange(scene:SceneId,body?:{revision:number;text?:string;reset?:boolean;audio?:Blob},signal?:AbortSignal):Promise<Dialogue>{
  const form=body?.audio?new FormData():null;
  if(form&&body?.audio){form.append("revision",String(body.revision));form.append("audio",body.audio,"voice");}
  const request = await fetch("/api/horse-talk/"+scene,{
    method:body?"POST":"GET",signal,
    headers:{"X-Telegram-Init-Data":initData(),...(body&&!form?{"Content-Type":"application/json"}:{})},
    body:form??(body?JSON.stringify(body):undefined),
  });
  const response=await request.json();
  if(!request.ok)throw new Error(response.error??"Не удалось открыть диалог.");
  if(!Array.isArray(response.turns)||typeof response.revision!=="number"||typeof response.opening?.de!=="string"){
    throw new Error("Не удалось прочитать диалог.");
  }
  return response;
}

function scripted(scene:SceneId,text:string,data:Dialogue):Dialogue{
  const entry=scenes[scene];
  const number=data.turns.length;
  const step=entry.steps[Math.min(number,entry.steps.length-1)];
  const looksGerman=/\b(ich|du|guten|danke|bitte|ja|nein|mir|eine|wann|nach|bis|was|sie|hallo)\b/i.test(text);
  const correction=(!looksGerman&&/\p{Script=Cyrillic}/u.test(text))?"В этой сцене попробуй ответить по-немецки. Подсказка под репликой даст пример.":"";
  const next=correction?{de:"Versuch es auf Deutsch.",ru:"Попробуй ответить по-немецки.",hint:number===0?entry.opening.hint:entry.steps[Math.min(number-1,entry.steps.length-1)].hint}:step;
  const finished=number+1>=4 || (scene!=="chat"&&number>=1&&!correction);
  const turn:Turn={...next,user:text,correction,done:finished,summary:finished?"Сцена завершена. Можешь попробовать её ещё раз с другими фразами.":""};
  return {...data,revision:data.revision+1,turns:[...data.turns,turn]};
}

export function HorseTalk({horse,breed,growth,close}:{horse:string;breed:number;growth:number;close:()=>void}){
  const pet3d=usePet3D();
  const [scene,setScene]=useState<SceneId>("chat");
  const [history,setHistory]=useState<Partial<Record<SceneId,Dialogue>>>({});
  const [input,setInput]=useState("");
  const [pending,setPending]=useState(false);
  const [warning,setWarning]=useState("");
  const [hint,setHint]=useState(false);
  const [translation,setTranslation]=useState(false);
  const lines=useRef<HTMLDivElement>(null);
  const alive=useRef(true);
  const busy=useRef(false);
  const online=Boolean(initData());
  const data=history[scene]??blank(scene);
  const last=data.turns.at(-1);
  const done=last?.done??false;

  useEffect(()=>{
    alive.current=true;
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")close();};
    document.addEventListener("keydown",escape);
    return()=>{alive.current=false;document.removeEventListener("keydown",escape);};
  },[]);
  useEffect(()=>{
    if(!online)return;
    const controller=new AbortController();
    setPending(true);
    exchange(scene,undefined,controller.signal).then(result=>{
      if(!controller.signal.aborted)setHistory(previous=>({...previous,[scene]:result}));
    }).catch(error=>{
      if(!controller.signal.aborted)setWarning(error instanceof Error?error.message:"Связь прервалась.");
    }).finally(()=>{if(!controller.signal.aborted)setPending(false);});
    return()=>controller.abort();
  },[scene,online]);
  useEffect(()=>{
    if(lines.current)lines.current.scrollTop=lines.current.scrollHeight;
  },[data.revision,hint,translation,pending]);

  function choose(id:SceneId){
    setScene(id);setInput("");setHint(false);setTranslation(false);setWarning("");
  }
  async function send(reset=false,audio?:Blob){
    const message=input.trim();
    if(busy.current||pending||(!reset&&((!message&&!audio)||done)))return false;
    busy.current=true;
    setPending(true);setWarning("");setHint(false);setTranslation(false);
    try {
      const result= online ? await exchange(scene,{revision:data.revision,text:message,reset,audio}) :
          reset?blank(scene):scripted(scene,message,data);
      if(alive.current){setHistory(previous=>({...previous,[scene]:result}));setInput("");}
      return true;
    } catch(error){
      if(alive.current)setWarning(error instanceof Error?error.message:"Не получилось отправить реплику.");
      return false;
    } finally {
      busy.current=false;
      if(alive.current)setPending(false);
    }
  }

  return <section className="talk-overlay" role="dialog" aria-modal="true" aria-label="Диалог с питомцем">
    <div className="talk-portrait-head"><div className="talk-identity"><HorseArt index={breed} stage={pet3d?growth:undefined}/><div><strong>{horse.split(" · ")[0]}</strong><small>{online?"Разговор по-немецки":"Тренировка · демо"}</small></div></div><button type="button" onClick={close} aria-label="Закрыть диалог">×</button></div>
    <nav className="talk-scenes" aria-label="Выбери сцену">
      {(Object.keys(scenes) as SceneId[]).map(id=><button key={id} type="button" disabled={pending}
        aria-pressed={scene===id} onClick={()=>choose(id)}>{scenes[id].title}</button>)}
    </nav>
    <div className="talk-goal">{scenes[scene].goal}</div>
    <div className="talk-lines" ref={lines} aria-live="polite">
      <p className="talk-pet" lang="de">{data.opening.de}</p>
      {data.turns.map((turn,index)=><div className="talk-pair" key={index}>
        <p className="talk-user">{turn.user}</p>
        <p className="talk-pet" lang="de">{turn.de}</p>
        {turn.correction&&<p className="talk-note">{turn.correction}</p>}
        {turn.summary&&<p className="talk-note">{turn.summary}</p>}
      </div>)}
      {translation&&<p className="talk-note">{last?.ru??data.opening.ru}</p>}
      {hint&&<p className="talk-note" lang="de">{last?.hint||data.opening.hint}</p>}
      {pending&&<p className="talk-note">Подбирает слова…</p>}
      {warning&&<p className="talk-note" role="alert">{warning}</p>}
    </div>
    <div className="talk-tools">
      <button type="button" onClick={()=>speakGerman(last?.de??data.opening.de)}>Прослушать ответ</button>
      <button type="button" aria-pressed={translation} onClick={()=>setTranslation(!translation)}>Перевод</button>
      <button type="button" aria-pressed={hint} onClick={()=>setHint(!hint)}>Подсказка</button>
      {done&&<button type="button" onClick={()=>send(true)} disabled={pending}>Заново</button>}
    </div>
    <div className="talk-compose">
    <VoiceMessage key={scene} disabled={done||pending} live={online} send={audio=>send(false,audio)}/>
    <form className="talk-send" onSubmit={(event:{preventDefault():void})=>{event.preventDefault();void send();}}>
      <input aria-label="Твоя реплика" placeholder="Напиши по-немецки" value={input} maxLength={500} disabled={done||pending}
        onChange={(event:{currentTarget:HTMLInputElement})=>setInput(event.currentTarget.value)}/>
      <button type="submit" disabled={!input.trim()||done||pending}>Отправить</button>
    </form>
    </div>
  </section>;
}
