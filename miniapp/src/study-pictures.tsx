import {useCallback,useEffect,useRef,useState} from "react";
import vocabulary from "../../app/picture_words.json";
import {request} from "./game-client";
import {playCue,speakGerman} from "./retro-audio";
import {VoiceMessage} from "./voice-message";

declare const __BREZEL_PREVIEW__:boolean;
const endpoint="/api/study/pictures";
const previewWords:Record<string,{image:string;de:string;ru:string;lessons:string[]}>=__BREZEL_PREVIEW__?vocabulary:{};
type Card={id:string;image:string};
type Feedback={correct:boolean;articleMissing:boolean;answer:string;de:string;ru:string;typo?:boolean};
type Deck={cards:Card[];voice:boolean};
type Props={live:boolean;completed:readonly string[];onBack:()=>void;onCorrect:(card:string)=>void};

export function StudyPictures({live,completed,onBack,onCorrect}:Props){
  const [deck,setDeck]=useState<Deck|null>(null);
  const [position,setPosition]=useState(0);
  const [score,setScore]=useState(0);
  const [answer,setAnswer]=useState("");
  const [feedback,setFeedback]=useState<Feedback|null>(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const submitBusy=useRef(false);
  const section=useRef<HTMLElement>(null);
  const completedLessons=useRef(completed);
  completedLessons.current=completed;
  const start=useCallback(async()=>{
    setLoading(true);setError("");setDeck(null);
    setPosition(0);setScore(0);setAnswer("");setFeedback(null);
    try{
      if(live)setDeck(await request<Deck>(endpoint));
      else{
        const cards=Object.entries(previewWords).filter(([,word])=>word.lessons.some(id=>completedLessons.current.includes(id)))
          .map(([id,word])=>({id,image:word.image}));
        setDeck({cards:cards.slice(0,10),voice:false});
      }
    }catch(problem){setError((problem as Error).message);}
    finally{setLoading(false);}
  },[live]);
  useEffect(()=>{section.current?.scrollIntoView({block:"start"});void start();},[start]);
  const card=deck?.cards[position];
  async function submit(value:string|Blob){
    if(!card||feedback||submitBusy.current)return false;
    submitBusy.current=true;setSaving(true);setError("");
    try{
      let result:Feedback;
      if(live){
        let body:object={answer:value};
        if(value instanceof Blob){
          const form=new FormData();
          form.append("audio",value,"voice");
          body=form;
        }
        result=await request<Feedback>(`${endpoint}/${card.id}`,body);
      }else{
        if(typeof value!=="string")return false;
        const word=previewWords[card.id];
        const name=value.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^das (ist|sind) /,"");
        const [article,noun]=word.de.toLowerCase().split(" ");
        const accepted=[noun,`${article} ${noun}`];
        if(!["bücher","zähne"].includes(noun))accepted.push(`${article==="die"?"eine":"ein"} ${noun}`);
        result={correct:accepted.includes(name),articleMissing:name===noun,answer:value,de:word.de,ru:word.ru};
      }
      setFeedback(result);
      if(result.correct){setScore(count=>count+1);onCorrect(card.id);}
      playCue(result.correct?"correct":"retry");
      return true;
    }catch(problem){setError((problem as Error).message);return false;}
    finally{setSaving(false);submitBusy.current=false;}
  }

  return <section className="page-panel study-page" ref={section}>
    <button type="button" className="textbook-back soft-action" onClick={onBack}>‹ К учебнику</button>
    <h2>Слова по картинкам</h2>
    {loading&&<p role="status">Загружаю карточки…</p>}
    {error&&<p role="alert">{error}</p>}
    {!loading&&!deck&&<button type="button" className="soft-action" onClick={()=>void start()}>Попробовать снова</button>}
    {deck?.cards.length===0&&<p>Карточки появятся, когда ты пройдёшь уроки со словами, которые можно изобразить.</p>}
    {deck&&deck.cards.length>0&&!card&&<div className="lesson-card">
      <h3>Повторение завершено</h3>
      <p>Узнано слов: {score} из {deck.cards.length}</p>
      <button type="button" className="primary-action" onClick={()=>void start()}>Ещё раз</button>
    </div>}
    {card&&deck&&<div className="lesson-card picture-card" key={card.id}>
      <progress value={position+1} max={deck.cards.length} aria-label="Номер карточки"/>
      <span className="picture-card-art" role="img" aria-label="Слово на картинке">{card.image}</span>
      {feedback?<div className="lesson-feedback" data-correct={feedback.correct} role="status">
        <strong>{feedback.typo?"Засчитано с опечаткой":feedback.articleMissing?"Слово верное. Запомни артикль.":feedback.correct?"Верно!":"Вот ответ"}</strong>
        {feedback.answer&&<small>Твой ответ · <span lang="de">{feedback.answer}</span></small>}
        <p><b lang="de">{feedback.de}</b> · {feedback.ru}</p>
        <button type="button" className="soft-action" onClick={()=>speakGerman(feedback.de)}>♪ Послушать</button>
        <button type="button" className="primary-action" onClick={()=>{setPosition(position+1);setAnswer("");setFeedback(null);}}>
          {position+1===deck.cards.length?"К итогам":"Следующая карточка"}
        </button>
      </div>:<>
        <h3>Что на картинке?</h3>
        <small>Назови по-немецки. Попробуй вспомнить артикль.</small>
        {deck.voice&&<VoiceMessage live={live} disabled={saving} send={submit}/>}
        <form onSubmit={event=>{event.preventDefault();if(answer.trim())void submit(answer);}}>
          <input type="text" value={answer} onChange={event=>setAnswer(event.currentTarget.value)} placeholder="Ответ по-немецки"
            aria-label="Ответ по-немецки" lang="de" autoComplete="off" spellCheck={false} maxLength={120} disabled={saving}/>
          <button className="primary-action" disabled={saving||!answer.trim()}>Проверить</button>
        </form>
        <button type="button" className="soft-action" onClick={()=>void submit("")} disabled={saving}>Показать ответ</button>
      </>}
    </div>}
  </section>;
}
