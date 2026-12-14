import {useEffect,useRef,useState} from "react";
import content from "../../app/study_dialogues.json";
import {ApiError,request} from "./game-client";
import {playCue} from "./retro-audio";
import {levels,type Level} from "./study-data";
import {SourceWords} from "./study-words";
import {telegram} from "./telegram-host";

type Scene=(typeof content)[number];
type Turn={user:string;reply:string;accepted:boolean;feedback:string};
type Session={revision:number;step:number;completed:boolean;turns:Turn[]};
type Overview=Record<string,"new"|"active"|"done">;
const emptySession:Session={revision:0,step:0,completed:false,turns:[]};
const endpoint="/api/study/dialogues";

export function StudyDialogues({live,initialLevel,guided,onBack,onComplete}:{live:boolean;initialLevel:Level;guided:boolean;onBack:()=>void;onComplete:(id:string)=>void}) {
  const [level,setLevel]=useState(initialLevel);
  const [scene,setScene]=useState<Scene|null>(null);
  const [overview,setOverview]=useState<Overview>({});
  const [preview,setPreview]=useState<Record<string,Session>>({});
  const header=useRef<HTMLElement>(null);

  useEffect(()=>{
    if(!live||scene)return;
    let active=true;
    void request<Overview>(endpoint).then(index=>{if(active)setOverview(index);}).catch(()=>{});
    return()=>{active=false;};
  },[live,scene]);
  useEffect(()=>{header.current?.scrollIntoView({block:"start"});},[scene]);

  return <section className="page-panel study-page" ref={header}>
    <button className="textbook-back soft-action" onClick={()=>scene?setScene(null):onBack()}>
      {scene?"‹ К перепискам":"‹ К учебнику"}
    </button>
    {scene
      ?<DialogueChat key={scene.id} scene={scene} live={live} guided={guided} stored={preview[scene.id]??emptySession} onComplete={()=>onComplete(scene.id)}
        onPreview={state=>{
          setPreview(current=>({...current,[scene.id]:state}));
          setOverview(current=>({...current,[scene.id]:state.completed?"done":state.turns.length?"active":"new"}));
        }}/>
      :<>
        <h2>Переписки</h2>
        <div className="segmented" aria-label="Уровень переписки">{levels.map(item=>
          <button key={item} aria-pressed={level===item} onClick={()=>setLevel(item)}>{item}</button>)}</div>
        <div className="textbook-weeks">{content.filter(item=>item.level===level).map(item=>
          <section className="textbook-week" key={item.id}>
            <button className="week-title" onClick={()=>setScene(item)}>
              <span><strong>{item.title}</strong><small>{item.goal}</small></span>
              <small>{overview[item.id]==="done"?"Пройдено":overview[item.id]==="active"?"Продолжить":"Открыть"} ›</small>
            </button>
          </section>)}</div>
      </>}
  </section>;
}

function DialogueChat({scene,live,guided,stored,onPreview,onComplete}:{scene:Scene;live:boolean;guided:boolean;stored:Session;onPreview:(state:Session)=>void;onComplete:()=>void}) {
  const [session,setSession]=useState<Session|null>(live?null:stored);
  const [loading,setLoading]=useState(live);
  const [retrieval,setRetrieval]=useState(0);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [showSample,setShowSample]=useState(guided);
  const inFlight=useRef(false);
  const active=useRef(true);
  const log=useRef<HTMLOListElement>(null);
  const path=endpoint+"/"+scene.id;

  useEffect(()=>{
    active.current=true;
    if(live){
      setLoading(true);setError("");
      void request<Session>(path).then(state=>{if(active.current)setSession(state);})
        .catch(problem=>{if(active.current)setError(problem.message);})
        .finally(()=>{if(active.current)setLoading(false);});
    }
    return()=>{active.current=false;};
  },[live,path,retrieval]);
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[session]);

  const step=session&&scene.steps[session.step];
  async function send(reset=false) {
    if(!session||inFlight.current||!reset&&(!step||!message.trim()))return;
    inFlight.current=true;setLoading(true);setError("");
    try{
      let next:Session;
      if(live)next=await request<Session>(path,{revision:session.revision,reset,text:message.trim()});
      else{
        if(reset)next={...emptySession,revision:session.revision+1,completed:session.completed};
        else if(step){
          const clean=(text:string)=>text.normalize().toLowerCase().match(/[\p{L}\p{N}_]+/gu)?.join(" ");
          const accepted=[step.sample,...step.alternatives].some(sample=>clean(sample)===clean(message));
          const position=session.step+Number(accepted);
          next={revision:session.revision+1,step:position,completed:session.completed||position===scene.steps.length,
            turns:[...session.turns,{user:message.trim(),accepted,reply:accepted?step.reply:step.repair,
              feedback:accepted?"":"В макете можно продолжить, отправив фразу из подсказки."}].slice(-16)};
        }else return;
      }
      if(!active.current)return;
      if(!live)onPreview(next);
      setSession(next);setMessage("");setShowSample(guided);
      if(!reset&&next.step===scene.steps.length){
        onComplete();
        playCue("correct");
        telegram()?.HapticFeedback?.notificationOccurred("success");
      }
    }catch(problem){
      if(!active.current)return;
      if(problem instanceof ApiError&&problem.status===409){
        setSession(problem.body as Session);
        setError("Переписка обновилась. Проверь последнюю реплику.");
      }else setError((problem as Error).message);
    }finally{
      inFlight.current=false;
      if(active.current)setLoading(false);
    }
  }

  return <>
    <div className="lesson-card">
      <small>{scene.level} · {scene.partner}</small>
      <h2>{scene.title}</h2><p>{scene.goal}</p>
      {session&&<progress aria-label="Шаги переписки" value={session.step} max={scene.steps.length}/>}
    </div>
    <SourceWords live={live} source={"dialogue:"+scene.id} label="Сохранить фразы из переписки"/>
    {error&&<p role="alert">{error}</p>}
    {!session&&(loading?<p role="status">Открываем переписку…</p>:<button className="soft-action" onClick={()=>setRetrieval(value=>value+1)}>Попробовать ещё раз</button>)}
    {session&&<>
      <ol className="practice-chat" aria-label="Реплики переписки" aria-live="polite" ref={log}>
        <li className="practice-message" lang="de">{scene.opening}</li>
        {session.turns.map((turn,index)=><li className="practice-exchange" key={session.revision-session.turns.length+index}>
          <p className="practice-message from-player" lang="de">{turn.user}</p>
          <p className="practice-message" lang="de">{turn.reply}</p>
          {turn.feedback&&<small className="practice-coach">{turn.feedback}</small>}
        </li>)}
      </ol>
      {step?<form className="lesson-card practice-reply" onSubmit={event=>{event.preventDefault();void send();}}>
        <label htmlFor="dialogue-reply">{step.prompt}</label>
        <textarea id="dialogue-reply" lang="de" value={message} disabled={loading} maxLength={500} rows={2}
          placeholder="Напиши свою реплику" onChange={event=>setMessage(event.target.value)}/>
        <div className="practice-actions">
          <button type="button" className="soft-action" aria-expanded={showSample} onClick={()=>setShowSample(value=>!value)}>
            {showSample?"Скрыть подсказку":"Подсказка"}
          </button>
          <button className="primary-action" disabled={loading||!message.trim()}>{loading?"Отправляем…":"Отправить"}</button>
        </div>
        {showSample&&<button type="button" className="soft-action" disabled={loading} lang="de" onClick={()=>setMessage(step.sample)}>{step.sample}</button>}
      </form>:<div className="lesson-feedback" data-correct="true" role="status">
        <strong>Договорились!</strong><p>{scene.result}</p>
        <button className="soft-action" disabled={loading} onClick={()=>void send(true)}>Пройти ещё раз</button>
      </div>}
    </>}
  </>;
}
