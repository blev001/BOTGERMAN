import {useEffect,useState} from "react";
import {request} from "./game-client";
import type {WeeklySkill} from "./study-data";

export function StudySkills({live,onPractice}:{live:boolean;onPractice:(skill:WeeklySkill)=>void}){
  const [skills,setSkills]=useState<WeeklySkill[]>();
  const [error,setError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!live)return;
    let active=true;
    void request<{skills:WeeklySkill[]}>("/api/study?skills=1")
      .then(result=>{if(active)setSkills(result.skills);})
      .catch(()=>{if(active)setError(true);});
    return()=>{active=false;};
  },[live,attempt]);
  const weakest=skills?.filter(skill=>skill.current.total>skill.current.correct).sort((left,right)=>
    left.current.correct/left.current.total-right.current.correct/right.current.total||right.current.total-left.current.total)[0];
  return <section className="study-skills">
    <h3>Навыки за неделю</h3>
    {error?<button type="button" className="soft-action" onClick={()=>{setError(false);setAttempt(attempt+1);}}>Загрузить навыки ещё раз</button>:
      !live||skills?.length===0?<p>После занятий здесь появится статистика по темам.</p>:
      !skills?<p role="status">Загружаю статистику…</p>:<>
        <p>Верные ответы за два периода по 7 дней</p>
        <ul className="study-skill-list">
          {skills.map(skill=><li key={skill.id}>
            <h4>{skill.title}</h4>
            <dl className="study-skill-periods">
              <div><dt>Последние 7 дней</dt><dd>{skill.current.total?`${skill.current.correct} из ${skill.current.total}`:"Нет ответов"}</dd></div>
              <div><dt>Предыдущие 7 дней</dt><dd>{skill.previous.total?`${skill.previous.correct} из ${skill.previous.total}`:"Нет ответов"}</dd></div>
            </dl>
            {skill.current.total>0&&<progress value={skill.current.correct} max={skill.current.total} aria-label={`Верные ответы за последние 7 дней · ${skill.title}`}/>}
          </li>)}
        </ul>
        {weakest&&<button type="button" className="soft-action" onClick={()=>onPractice(weakest)}>Потренировать «{weakest.title}»</button>}
      </>}
  </section>;
}
