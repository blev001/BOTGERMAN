import {useMemo,useState} from "react";
import cases from "../../app/english_cases.json";
import {request} from "./game-client";
import {cleanEnglish,shuffle} from "./learning";
import {speakEnglish as hear} from "./retro-audio";
import {VoiceMessage} from "./voice-message";

export type Assessment={accepted:boolean;transcript:string;tip:string;model:string;receipt?:string};
type Props={
 index:number;step:number;weekly:boolean;live:boolean;busy:boolean;guided:boolean;
 lock:(value:boolean)=>void;send:(answer:string,result?:Assessment)=>Promise<void>;
};

function Assembly({model,busy,submit}:{model:string;busy:boolean;submit:(value:string)=>void}){
 const [order,select]=useState<number[]>([]);
 const chunks=model.match(/(?:\S+\s*){1,3}/g)!.map(s=>s.trim());
 const indices=useMemo(()=>{
   const ids=shuffle(Array.from({length:chunks.length},(_,n)=>n));
   if(ids.every((v,n)=>v===n))ids.reverse();
   return ids;
 },[chunks.length]);
 const value=order.map(n=>chunks[n]).join(" ");
 const [hint,show]=useState("");
 return <>
  <p>Собери один из возможных ответов. Используй все части.</p>
  <p lang="en" className="assembly">{value||"…"}</p>
  <div className="word-pool">{indices.map(n=><button lang="en" disabled={busy||order.includes(n)} key={n}
    onClick={()=>{show("");select([...order,n])}}>{chunks[n]}</button>)}</div>
  <button disabled={busy||!order.length} onClick={()=>{show("");select(order.slice(0,-1))}}>Убрать часть</button>
  <button className="primary-action" disabled={busy||order.length!==chunks.length} onClick={()=>{
    if(cleanEnglish(value)===cleanEnglish(model)){submit(value);return}
    const first=order.findIndex((v,n)=>chunks[v]!==chunks[n]);
    show("В этом варианте на месте "+(first+1)+" нужна часть «"+chunks[first]+"». Продолжи с неё.");
    select(order.slice(0,first))
  }}>Проверить</button>
  {hint&&<p role="status">{hint}</p>}
 </>;
}

export function CaseTask({index,step,weekly,live,busy,guided,lock,send}:Props){
 const c=cases[index];
 const [draft,write]=useState(""),[assembly,build]=useState(true),[typing,type]=useState(false),[error,note]=useState("");
 const [assessment,report]=useState<Assessment>();
 const choices=useMemo(()=>shuffle([c.inference,...c.others]),[c]);
 const endings=useMemo(()=>shuffle([c.key,...c.distractors]),[c]);
 async function assess(audio?:Blob){
   if(busy)return false;
   lock(true);note("");
   try{
     const data=new FormData();
     data.append("lesson",String(index));data.append("mode","case");
     if(audio)data.append("audio",audio,"speech.webm");
     const result=await request<Assessment>("/api/ocean-talk",audio?data:{mode:"case",lesson:index,text:draft});
     report(result);
     await send(result.receipt??"",result);
     return true;
   }catch(e){note((e as Error).message);return false}
   finally{lock(false)}
 }
 if(weekly||step===1)return <>
   <strong>{typing?"Впиши пропущенную часть":"Что подходит на место пропуска?"}</strong>
   <div className="case-note"><b lang="en">{c.line}</b><p>{c.cue}</p></div>
   {typing?<form onSubmit={e=>{e.preventDefault();if(draft.trim())void send(draft.trim())}}>
    <input lang="en" aria-label="Пропущенная часть" autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false}
     placeholder="Только пропуск" maxLength={100} value={draft} onChange={e=>write(e.target.value)}/>
    <button className="primary-action" disabled={busy||!draft.trim()}>Проверить</button>
   </form>:endings.map(option=><button lang="en" className="choice-answer soft-action" key={option}
     disabled={busy} onClick={()=>send(option)}>{option}</button>)}
   <button className="soft-action" disabled={busy} onClick={()=>type(!typing)}>{typing?"Выбрать из вариантов":"Ввести самостоятельно"}</button>
 </>;
 const recording=<div className="case-note">
   <div className="case-audio"><button onClick={()=>hear(c.scene)}>▶ Слушать</button><button onClick={()=>hear(c.scene,true)}>Медленно</button></div>
   {guided||step===2?<p lang="en">{c.scene}</p>:<details><summary>Открыть текст записи</summary><p lang="en">{c.scene}</p></details>}
 </div>;
 if(step===0)return <>
   <strong>Какой вывод следует из слов коллеги?</strong>
   {recording}
   {choices.map(option=><button lang="en" className="choice-answer soft-action" key={option} disabled={busy} onClick={()=>send(option)}>{option}</button>)}
 </>;
 return <>
   <strong>{c.task}</strong>
   {recording}
   {assembly?<Assembly model={c.model} busy={busy} submit={send}/>:assessment?.accepted?
    <button className="primary-action" disabled={busy} onClick={()=>send(assessment.receipt!,assessment)}>Сохранить проверенный ответ</button>:<>
    <textarea lang="en" className="case-draft" aria-label="Ответ коллеге" rows={4} maxLength={800}
     value={draft} disabled={busy} placeholder="Ответь по-английски своими словами" onChange={e=>write(e.target.value)}/>
    <button className="primary-action" disabled={busy||!draft.trim()} onClick={()=>assess()}>Проверить ответ</button>
    <VoiceMessage live={live} disabled={busy} send={assess}/>
    <small>Текст или запись проверит Gemini. Можно ответить своими словами. Проверка расходует одну попытку из дневного лимита.</small>
    {assessment&&!assessment.accepted&&<div role="status" className="case-note"><p lang="en">{assessment.transcript}</p><p>{assessment.tip}</p></div>}
   </>}
   {error&&<p role="alert">{error}</p>}
   {live&&!assessment?.accepted&&<button disabled={busy} onClick={()=>{build(!assembly);note("")}}>{assembly?"Ответить голосом или текстом":"Собрать из частей"}</button>}
 </>;
}
