import {useEffect,useState} from "react";
import dialogues from "../../app/study_dialogues.json";
import {request} from "./game-client";
import {speakGerman} from "./retro-audio";

declare const __BREZEL_PREVIEW__:boolean;
type Entry={de:string;ru:string;example:string;title:string;plural?:string};
export type SavedWord=Entry&{source:string;entry:number;saved:boolean};
declare function require(path:string):Record<string,Entry[]>;
const vocabulary=__BREZEL_PREVIEW__?require("./preview-words.json"):{};
const endpoint="/api/study/words";
const storage="brezel-preview-words";

export function previewSavedWords():SavedWord[] {
  try{return JSON.parse(localStorage.getItem(storage)??"[]");}
  catch{return [];}
}

function previewSource(source:string):SavedWord[] {
  const saved=previewSavedWords();
  const scene=source.startsWith("dialogue:")&&dialogues.find(item=>"dialogue:"+item.id===source);
  const items=scene?scene.steps.map(step=>({de:step.sample,ru:step.prompt,example:step.reply,title:scene.title})):vocabulary[source]??[];
  return items.map((item,entry)=>({...item,source,entry,saved:saved.some(word=>word.source===source&&word.entry===entry)}));
}

export function WordList({live,source,onPractice}:{live:boolean;source?:string;onPractice?:()=>void}) {
  const [words,setWords]=useState<SavedWord[]>([]);
  const [query,setQuery]=useState("");
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [loadKey,setLoadKey]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setWords([]);
    if(!live){
      setWords(source?previewSource(source):previewSavedWords());
      setLoading(false);
      return;
    }
    void request<{words:SavedWord[]}>(endpoint+(source?"?source="+encodeURIComponent(source):""))
      .then(result=>{if(active)setWords(result.words);})
      .catch(problem=>{if(active)setError(problem.message);})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[live,source,loadKey]);
  async function toggle(word:SavedWord){
    if(pending)return;
    const saved=!word.saved;
    setPending(true);setError("");
    try{
      if(live){
        const result=await request<{words:SavedWord[]}>(endpoint,{source:word.source,entry:word.entry,saved});
        setWords(current=>source?result.words:current.filter(item=>item.source!==word.source||item.entry!==word.entry));
      }else{
        const items=previewSavedWords().filter(item=>item.source!==word.source||item.entry!==word.entry);
        localStorage.setItem(storage,JSON.stringify(saved?[{...word,saved},...items]:items));
        setWords(source?previewSource(source):previewSavedWords());
      }
    }catch(problem){setError((problem as Error).message);}
    finally{setPending(false);}
  }
  const needle=query.trim().toLocaleLowerCase();
  const shown=source||!needle?words:words.filter(word=>[word.de,word.ru,word.plural].some(value=>value?.toLocaleLowerCase().includes(needle)));
  return <div className="personal-words">
    {loading&&<p role="status">Загружаем слова…</p>}
    {error&&<p role="alert">{error} <button type="button" className="soft-action" onClick={()=>setLoadKey(key=>key+1)}>Обновить</button></p>}
    {!loading&&!error&&!words.length&&<p>{source?"Для этой темы пока нет слов.":"Здесь появятся слова и фразы, которые ты сохранишь из уроков и переписок."}</p>}
    {!source&&words.length>0&&<>
      <label className="word-search">Найти слово<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Немецкое слово или перевод"/></label>
      <button type="button" className="primary-action" onClick={onPractice}>Повторить сохранённое</button>
      {shown.length===0&&<p>Ничего не найдено.</p>}
    </>}
    {shown.map(word=><article className="lesson-card personal-word" key={word.source+":"+word.entry}>
      <div><strong lang="de">{word.de}</strong><p>{word.ru}</p></div>
      {word.plural&&<small>Множественное число <span lang="de">{word.plural}</span></small>}
      {word.example&&<button type="button" className="word-example" lang="de" onClick={()=>speakGerman(word.example)}>{word.example} ♪</button>}
      {!source&&<small>{word.title}</small>}
      <div className="practice-actions">
        <button type="button" className="soft-action" onClick={()=>speakGerman(word.de)}>Послушать</button>
        <button type="button" className="soft-action" aria-pressed={source?word.saved:undefined} disabled={pending} onClick={()=>void toggle(word)}>
          {source?(word.saved?"Сохранено ✓":"Сохранить"):"Убрать"}
        </button>
      </div>
    </article>)}
  </div>;
}

export function SourceWords({live,source,label="Слова темы"}:{live:boolean;source:string;label?:string}) {
  const [open,setOpen]=useState(false);
  return <details className="source-words" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{label}</summary>
    {open&&<WordList live={live} source={source}/>}
  </details>;
}
