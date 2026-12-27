import {Badge,rarity,TierFilter} from "./rarity";
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {blankets} from "./blankets";
import {collection} from "./catalog";
import {BlanketPreview,type CollectionTab} from "./collection-pane";
import {EggVisual,FoodArt} from "./egg-visual";
import type {Snapshot,useGame} from "./game-client";
import {destinations,LocationArt} from "./places";
import {playCue} from "./retro-audio";
import {telegram} from "./telegram-host";
import {StudyMark} from "./study-celebration";
import {wheelPrizes,type WheelPrize} from "./wheel";
import "./wheel.css";
import {Icon} from "./adventure";

const sectors={
  horse:{label:"Лошадь",icon:<Icon name="egg"/>,color:"#da793b"},
  location:{label:"Локация",icon:<Icon name="trail"/>,color:"#158472"},
  blanket:{label:"Попона",icon:<Icon name="blanket"/>,color:"#bc536c"},
  potion:{label:"Зелье роста",icon:<Icon name="potion"/>,color:"#6462a8"},
  brezels:{label:"3 брецеля",icon:<Icon name="pretzel"/>,color:"#d38c26"},
  secretHorse:{label:"Секретная лошадь",icon:<Icon name="star"/>,color:"#327a92"},
  secretLocation:{label:"Секретная локация",icon:<Icon name="gem"/>,color:"#894e86"},
};
const goalNames:Record<string,string>={
  welcome:"Первый жетон",A1:"Пройти A1",A2:"Пройти A2",B1:"Пройти B1",
  visits:"100 дней в игре с любыми перерывами",reviews:"Пройти 100 повторений",pictures:"Узнать 100 разных слов по картинкам",
};
const sectorAngle=360/wheelPrizes.length;
const wheelPaint=`conic-gradient(from ${-sectorAngle/2}deg, ${wheelPrizes.map((kind,index)=>
  `${sectors[kind].color} ${index*sectorAngle}deg ${(index+1)*sectorAngle}deg`).join(", ")})`;

function prizeDetails(prize:WheelPrize) {
  const {kind,item}=prize;
  if((kind==="horse"||kind==="secretHorse")&&typeof item==="number")return {
    title:`Яйцо «${collection[item].name}»`,tab:"pets" as const,art:<EggVisual index={item} opening={false} eager/>,
    detail:"Яйцо в коллекции. Открой его, чтобы познакомиться с питомцем.",
  };
  if((kind==="location"||kind==="secretLocation")&&typeof item==="number")return {
    title:destinations[item][0],tab:"places" as const,art:<LocationArt place={destinations[item]} thumbnail/>,
    detail:"Локация уже в коллекции. Её можно выбрать как фон двора.",
  };
  if(kind==="blanket"&&typeof item==="string")return {
    title:`Попона «${blankets.find(entry=>entry.id===item)?.name??""}»`,tab:"blankets" as const,art:<BlanketPreview id={item}/>,
    detail:"Попона уже в коллекции. Её можно примерить на питомца.",
  };
  return {title:sectors[kind].label,tab:undefined,art:kind==="brezels"?<FoodArt name="brezel"/>:sectors[kind].icon,
    detail:kind==="potion"
      ?"Зелье уже в корме. Дай его растущему питомцу, и он сразу станет взрослым."
      :"Брецели уже в корме. Ими можно угостить питомца во дворе."};
}

export function WheelCelebration({win,close,openCollection,openFood,hasPet}:{
  win:WheelPrize;close:()=>void;openCollection:(tab:CollectionTab)=>void;openFood:()=>void;hasPet:boolean;
}){
  const {title,tab,detail,art}=prizeDetails(win);
  return <div className="reward-layer"><section className="reward-card celebration wheel-celebration" role="dialog" aria-modal="true"
    aria-labelledby="wheel-win-title" aria-describedby="wheel-win-detail" onKeyDown={event=>{if(event.key==="Escape")close();}}>
    <StudyMark kind="perfect"/><h2 id="wheel-win-title">Твой выигрыш!</h2>
    <span className="wheel-win-art" data-prize={win.kind} aria-hidden="true">{art}</span>
    <strong className="reward-name">{title}</strong>{tab&&win.item!==null&&<Badge level={rarity(tab,win.item)}/>}{win.bonus===69&&<p>Бонус · Патриаршие пруды <Badge level={2}/></p>}<p id="wheel-win-detail">{detail}</p>
    <button autoFocus className="primary-action" onClick={()=>tab?openCollection(tab):openFood()}>
      {tab?"В коллекцию":hasPet?"Открыть корм":"Во двор"}
    </button>
    <button className="soft-action" onClick={close}>Продолжить</button>
  </section></div>;
}

export function WheelPane({data,apply,openCollection,live,onWin}:{
  data:Snapshot;apply:ReturnType<typeof useGame>["apply"];openCollection:(tab:CollectionTab)=>void;live:boolean;onWin:(win:WheelPrize)=>void;
}){
  const {game,wheel}=data;
  const [busy,setBusy]=useState(false);
  const [angle,setAngle]=useState(0);
  const disk=useRef<HTMLDivElement>(null);
  const inFlight=useRef(false);
  const alive=useRef(true);
  const storageKey=live?"brezel-wheel-pending":"brezel-wheel-demo-pending";
  const pending=useRef("");
  const [retrying,setRetrying]=useState(false);
  useEffect(()=>{
    alive.current=true;
    try {pending.current=sessionStorage.getItem(storageKey)??"";}catch{}
    setRetrying(Boolean(pending.current));
    return()=>{alive.current=false;};
  },[storageKey]);
  const lastPrize=Object.values(game.wheelSpins??{}).slice(-1)[0];
  const prize=!busy&&lastPrize?prizeDetails(lastPrize):null;
  const tokens=Math.max(0,wheel?.tokens??0);

  async function spin(){
    if(inFlight.current||(!tokens&&!pending.current))return;
    inFlight.current=true;
    setBusy(true);
    const id=pending.current||crypto.randomUUID();
    pending.current=id;
    try {sessionStorage.setItem(storageKey,id);}catch{}
    playCue("tap");
    try{
      const state=await apply({op:"spinWheel",spin:id});
      const win=state?.game.wheelSpins?.[id];
      if(!win){if(alive.current)setRetrying(true);return;}
      if(!alive.current)return;
      setRetrying(false);
      const stop=360-wheelPrizes.indexOf(win.kind)*sectorAngle;
      const next=Math.floor(angle/360)*360+1800+stop;
      const duration=matchMedia("(prefers-reduced-motion: reduce)").matches?0:3450;
      const motion=disk.current?.animate([{transform:`rotate(${angle}deg)`},{transform:`rotate(${next}deg)`}],
        {duration,easing:"cubic-bezier(.10,.56,.14,1)",fill:"forwards"});
      setAngle(next);
      await motion?.finished.catch(()=>{});
      motion?.cancel();
      if(alive.current){
        pending.current="";
        try {sessionStorage.removeItem(storageKey);}catch{}
        playCue("milestone");
        telegram()?.HapticFeedback?.notificationOccurred("success");
        onWin(win);
      }
    } finally {
      inFlight.current=false;
      if(alive.current)setBusy(false);
    }
  }
  return <section className="page-panel wheel-page" aria-label="Колесо фортуны">
    <div className="wheel-left">
    <div className="wheel-show" data-spinning={busy}>
    <header className="wheel-header">
      <h2 className="wheel-heading" tabIndex={-1}>Колесо фортуны</h2><span className="wheel-balance" aria-label={`Жетонов: ${tokens}`}>◉ <b>{tokens}</b></span>
    </header>
    <div className="wheel-stage" aria-hidden="true">
      <div className="show-lights">{Array.from({length:42},(_,i)=><i key={i} style={{"--lamp":i} as CSSProperties}/>)}</div>
      <div className="wheel-pointer"/>
      <div className="wheel-disk" ref={disk} style={{background:wheelPaint,transform:`rotate(${angle}deg)`}}>
        {wheelPrizes.map((kind,index)=><span className="wheel-sector" key={kind} style={{"--sector-turn":`${index*sectorAngle}deg`} as CSSProperties}>
          <span>{sectors[kind].icon}</span>
        </span>)}
      </div>
      <div className="wheel-hub">★</div>
    </div>
    </div>
    <button className="primary-action wheel-spin" disabled={busy||(!tokens&&!retrying)} onClick={()=>void spin()}>
      {busy?"Колесо крутится…":retrying?"Проверить вращение":"Крутить · 1 жетон"}
    </button>
    </div>
    <div className="wheel-right">
    {prize&&<div className="wheel-result" role="status">
      <span className="wheel-result-art" aria-hidden="true">{prize.art}</span>
      <div><small>Последний выигрыш</small><strong>{prize.title}</strong></div>
      {lastPrize?.kind==="potion"&&<small>Двор → Корм</small>}
      {prize.tab&&<button className="soft-action" onClick={()=>openCollection(prize.tab!)}>В коллекцию</button>}
    </div>}
    <details className="wheel-prizes"><summary>Что можно выиграть</summary>
      <ul>{wheelPrizes.map(kind=><li key={kind}><span aria-hidden="true" style={{background:sectors[kind].color}}>{sectors[kind].icon}</span>{sectors[kind].label}</li>)}</ul>
    </details>
    <p>Бонус за три вращения · Патриаршие пруды · {Math.min(3,Object.keys(data.game.wheelSpins??{}).length)}/3</p>
    <section className="wheel-goals"><h3>Как получить жетоны</h3>
      <ul>{wheel?.goals.map(({id,count,target})=><li key={id} data-done={count>=target}>
        <strong>{goalNames[id]}</strong><span>{count>=target?"Получен":`${count} / ${target}`}</span>
        {count<target&&<progress value={count} max={target} aria-label={goalNames[id]}/>}
      </li>)}</ul>
    </section>
    </div>
  </section>;
}
