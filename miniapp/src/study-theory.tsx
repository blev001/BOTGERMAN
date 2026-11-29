import {useEffect,useRef,useState} from "react";
import {findPlace,LocationArt} from "./places";
import {speakGerman} from "./retro-audio";
import {levels,type Level} from "./study-data";
import {findTopics,topics,type Topic} from "./theory-topics";
import "./study-theory.css";

const bookmarkKey="brezel.theory.bookmarks";
const scenes:Record<string,{place:ReturnType<typeof findPlace>;caption:string}>={
  "two-way":{place:findPlace("Бавария · озеро Кёнигсзе"),caption:"Wo? Am See."},
  subjunctive:{place:findPlace("Берлин · дёнерная"),caption:"Ich hätte gern einen Döner."},
};
const coverPlace=findPlace("Берлинский кафедральный собор");

function readBookmarks():Set<string> {
  try {
    const value:unknown=JSON.parse(localStorage.getItem(bookmarkKey)??"[]");
    return new Set(Array.isArray(value)?value.filter((id):id is string=>typeof id==="string"):[]);
  } catch {
    return new Set();
  }
}

export function StudyTheory({onBack}:{onBack:()=>void}) {
  const [query,setQuery]=useState("");
  const [level,setLevel]=useState<Level|"">("");
  const [onlySaved,setOnlySaved]=useState(false);
  const [saved,setSaved]=useState(readBookmarks);
  const [article,setArticle]=useState<Topic|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const page=useRef<HTMLElement>(null);

  useEffect(()=>{
    page.current?.scrollIntoView({block:"start"});
    heading.current?.focus({preventScroll:true});
  },[article]);

  function toggleBookmark(id:string) {
    const next=new Set(saved);
    if(next.has(id))next.delete(id);
    else next.add(id);
    setSaved(next);
    try { localStorage.setItem(bookmarkKey,JSON.stringify([...next])); } catch {}
  }

  if(article){
    const isSaved=saved.has(article.id);
    const scene=scenes[article.id];
    const related=topics.filter(topic=>topic.category===article.category&&topic.id!==article.id);
    const order=topics.indexOf(article);
    related.sort((left,right)=>Math.abs(topics.indexOf(left)-order)-Math.abs(topics.indexOf(right)-order));

    return <article className="page-panel study-page theory-page" ref={page}>
      <button type="button" className="textbook-back soft-action" onClick={()=>setArticle(null)}>‹ К теории</button>
      <header className="theory-article-head">
        <p className="theory-topic-meta">{article.level} · {article.category}</p>
        <h2 ref={heading} tabIndex={-1}>{article.title}</h2>
        <p lang="de">{article.term}</p>
        <button type="button" className="soft-action" aria-pressed={isSaved} onClick={()=>toggleBookmark(article.id)}>
          {isSaved?"★ В закладках":"☆ В закладки"}
        </button>
      </header>
      <section className="theory-rule">
        <h3>Правило</h3>
        {article.rules.map(rule=><p key={rule}>{rule}</p>)}
      </section>
      {article.diagram&&<figure className="theory-diagram">
        <figcaption>Схема</figcaption>
        <ol>{article.diagram.map(([label,value])=><li key={label}><small>{label}</small><strong lang="de">{value}</strong></li>)}</ol>
      </figure>}
      <section className="theory-examples">
        <h3>Примеры с переводом</h3>
        {scene&&<figure className="theory-scene">
          <div className="theory-scene-picture"><LocationArt place={scene.place} thumbnail/></div>
          <figcaption lang="de">{scene.caption}</figcaption>
        </figure>}
        {article.examples.map(([de,ru,why])=><div className="theory-example" key={de}>
          <p lang="de"><strong>{de}</strong></p>
          <p>{ru}</p>
          <p className="theory-example-note">{why}</p>
          <button type="button" className="soft-action" onClick={()=>speakGerman(de)} aria-label={`Послушать пример: ${de}`}>♫ Послушать</button>
        </div>)}
      </section>
      {article.notice&&<aside className="theory-note"><h3>Обрати внимание</h3><p>{article.notice}</p></aside>}
      {related.length>0&&<section className="theory-related">
        <h3>По этой теме</h3>
        {related.slice(0,3).map(topic=><button className="soft-action" type="button" key={topic.id} onClick={()=>setArticle(topic)}>{topic.title} <span aria-hidden="true">›</span></button>)}
      </section>}
    </article>;
  }

  const results=findTopics(query,level,onlySaved,saved);
  return <section className="page-panel study-page theory-page" ref={page} aria-labelledby="theory-title">
    <button type="button" className="textbook-back soft-action" onClick={onBack}>‹ К учебнику</button>
    <header className="theory-cover">
      <LocationArt place={coverPlace}/>
      <div className="theory-cover-title">
        <h2 id="theory-title" ref={heading} tabIndex={-1}>Теория</h2>
        <p>Грамматика немецкого A1–B1</p>
      </div>
    </header>
    <div className="theory-filters">
      <label htmlFor="theory-search">Найти правило</label>
      <div className="theory-search">
        <input id="theory-search" type="search" placeholder="Например, артикли или Perfekt" autoComplete="off" value={query} onChange={event=>setQuery(event.currentTarget.value)} />
        {query&&<button type="button" className="soft-action" onClick={()=>setQuery("")} aria-label="Очистить поиск">×</button>}
      </div>
      <div className="segmented" role="group" aria-label="Уровень правил">
        <button type="button" aria-pressed={level===""} onClick={()=>setLevel("")}>Все</button>
        {levels.map(item=><button type="button" className="theory-level" key={item} aria-pressed={level===item} onClick={()=>setLevel(item)}>{item}</button>)}
      </div>
      <button type="button" className="soft-action theory-bookmarks" aria-pressed={onlySaved} onClick={()=>setOnlySaved(!onlySaved)}>★ Закладки{saved.size>0?` · ${saved.size}`:""}</button>
    </div>
    <p className="theory-count" role="status">Найдено тем: {results.length}</p>
    {results.length===0&&<p className="theory-note">{onlySaved&&saved.size===0?"Здесь появятся правила, которые ты добавишь в закладки.":"Попробуй другой запрос или выбери все уровни."}</p>}
    <ul className="theory-results">
      {results.map(topic=><li className="textbook-week" key={topic.id}>
        <button className="lesson-entry" type="button" onClick={()=>setArticle(topic)}>
          <span className="lesson-number">{topic.level}</span>
          <span><strong>{topic.title}</strong><small lang="de">{topic.term}</small></span>
          <span aria-hidden="true">›</span>
        </button>
      </li>)}
    </ul>
  </section>;
}
