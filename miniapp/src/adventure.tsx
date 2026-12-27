import {useContext,type ReactNode} from "react";
import {LearningContext} from "./learning-progress";
import {destinations,LocationArt,locationGoal} from "./places";
import {Reef} from "./market";
import worlds from "../../app/worlds.json";

const glyphs={
 home:"M3 10 12 3l9 7v10H3Zm6 10v-7h6v7M12 8v1",
 fish:"M3 12Q11 1 18 10l4-3v10l-4-3Q11 23 3 12Zm5-1v.5M12 6l2-3 2 5",
 book:"M12 7Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 2v13",
 album:"M4 5h16v16H4zM7 2h10M8 14c0-2 2-6 4-6s4 4 4 6c0 4-8 4-8 0Z",
 trail:"M5 19c6-4 12 4 15-3 2-5-16 0-16-6q0-3 5-3M19 6q0 3-4 6-4-3-4-6a4 4 0 0 1 8 0Zm-4 0v.2",
 wheel:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18M3 12h18M6 6l12 12M6 18 18 6",
 shop:"M3 9h18l-1 12H4ZM8 11V7a4 4 0 1 1 8 0v4",
 pet:"M12 21C-6 10 6 0 12 8c6-8 18 2 0 13Z",
 play:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM4 9Q15 14 17 5M10 21Q15 13 21 14M12 11l1 6",
 feed:"M3 21q0-7 8-15c4-2 9 3 7 7q-8 8-15 8Zm12-15 2-4m1 6 4-2M8 10l3 3m-5 2 2 2",
 drink:"M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Zm-3 13 1 2",
 clean:"M14 11l7-9M9 9l7 5-5 8-9-6Zm-3 10 3-4",
 wash:"M13 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm7-8a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm1 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
 groom:"M4 9h16v6H4zM6 15v4m4-4v4m4-4v4m4-4v4M8 9a4 4 0 1 1 8 0",
 sleep:"M20 15A10 10 0 0 1 9 3a9 9 0 1 0 11 12Z",
 wake:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
 walk:"M3 9q6-6 10 0t8 0M3 16q6-6 10 0t8 0",
 checkup:"M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
 star:"m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z",
 chat:"M4 5h16v13H9l-5 4ZM8 10h8m-8 4h5",
 call:"M3 10h5l11-6v16L8 15H3Zm4 5 2 6",
 egg:"M20 14a8 8 0 1 1-16 0C4 8 9 2 12 2s8 6 8 12ZM9 9l-1 3",
 gem:"M2 9l5-6h10l5 6-10 12Zm0 0h20M12 3 8 9l4 12 4-12Z",
 potion:"M8 3h8m-6 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8",
 blanket:"M4 5h15l3 13H6L4 5 2 15h3m1 6v-3m5 3v-3m5 3v-3m5 3v-3",
 pretzel:"M12 18C-7 2 7 0 12 10 17 0 31 2 12 18Zm-7-5q0 12 7-3 7 15 7 3",
};
export function Icon({name}:{name:keyof typeof glyphs}){
 return <svg className="game-glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round"><path d={glyphs[name]}/></svg>;
}

export function Journey({compact=false}:{compact?:boolean}){
 const {data,go}=useContext(LearningContext)!;
 if(!data)return null;
 const {game,study}=data,sea=game.world==="ocean"?game.ocean:undefined;
 const count=sea?sea.done.length:study.completed;
 const stops=sea?worlds.sea.slice(0,28).map((name,i)=>({i,name,goal:i*3})):
   destinations.flatMap(([name,goal],i)=>Number.isFinite(goal)&&!locationGoal(i)?[{i,name,goal}]:[]).sort((a,b)=>a.goal-b.goal);
 const target=sea??game;
 const next=stops.find(s=>s.goal>count&&!target.wheelLocations?.includes(s.i));
 const stop=next??stops[stops.length-1];
 const start=stops[stops.indexOf(stop)-1]?.goal??0;
 const span=Math.max(1,stop.goal-start),steps=Math.min(8,span);
 const art=sea?<Reef id={stop.i}/>:<LocationArt place={destinations[stop.i]} thumbnail/>;
 const title=next?stop.name:"Маршрут пройден";
 if(compact)return <button className="yard-quest" onClick={()=>go("Учебник")}>
   <span className="journey-art">{art}</span>
   <span><small>{next?`Уроки · ${count}/${stop.goal}`:"Продолжить занятия"}</small><strong>{title.split(" · ")[0]}</strong></span>
   <b>К урокам ›</b></button>;
 return <section className="journey">
   <div className="journey-art" aria-hidden="true">{art}</div>
   <div className="journey-copy"><small>{sea?"Английский":"Немецкий"} · {next?`${count}/${stop.goal} уроков`:"Все остановки открыты"}</small>
   <h3>{title}</h3>
   <div className="trail" aria-hidden="true">{Array.from({length:steps},(_,i)=>
    <i key={i} data-reached={!next||count-start>=Math.ceil((i+1)*span/steps)}/>)}</div>
   </div>
 </section>;
}

type Goal={id:number;art:ReactNode;description:string;care?:boolean};
export function AlbumGoals({goals}:{goals:Goal[]}){
 const {go}=useContext(LearningContext)!;
 if(!goals.length)return null;
 return <section className="album-goals"><h3>Следующие открытия</h3><div>{goals.map(g=>
  <button key={g.id} onClick={()=>go(g.care?"Домик":"Учебник")}>
   <span className="album-shadow" aria-hidden="true">{g.art}</span>
   <small>{g.description}</small><strong>{g.care?"К питомцу":"К урокам"} ›</strong>
  </button>)}</div></section>;
}
