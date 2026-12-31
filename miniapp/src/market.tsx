import {useEffect,useRef,useState} from "react";
import {charmSymbol} from "./fish-charm";
import worlds from "../../app/worlds.json";
import {winter,winterEnd} from "./winter";
import {type Game,type Operation,type Snapshot,type Food,foodRewards} from "./game-client";
import {playCue} from "./retro-audio";
import {Badge,byCost} from "./rarity";
import {HorseArt} from "./horse-art";
import {BlanketPreview} from "./collection-pane";
import {destinations,LocationArt} from "./places";
import {EggVisual,FoodArt} from "./egg-visual";
import {sheets,drawings} from "./sea-art";
import {usePet3D,PetMode} from "./pet-mode";
import {lifeIndex} from "./growth";
import sea1 from "../art/sea1.jpg";
import sea2 from "../art/sea2.jpg";
import antarctica from "../art/antarctica.webp";
export const seascape=(i:number)=>i===winter.ocean.place?antarctica:i<20?sea1:sea2;
export function Reef({id}:{id:number}){
 if(id===winter.ocean.place)return <span className="reef-photo" style={{background:`url(${antarctica}) center / 100% 100%`}}/>;
 return <span className="reef-photo" style={{backgroundImage:'url('+seascape(id)+')',backgroundPosition:(id%4)*100/3+'% '+Math.floor(id%20/4)*25+'%'}}/>;
}
export function Fish({id,age=6}:{id:number;age?:number}){
 const sheet=usePet3D()?sheets:drawings;
 return <span className="ocean-pet" style={{backgroundImage:'url('+sheet[id]+')',backgroundPosition:age%4*100/3+'% '+Math.floor(age/4)*100+'%'}}/>;
}
export function Charm({id}:{id:string}){
 if(id===winter.hat)return <BlanketPreview id={id}/>;
 const i=id.startsWith("solid")?20+Number(id.slice(5)):Number(id);
 return <span className="charm" style={{color:worlds.solids[i%10].color}}>{charmSymbol(i)}</span>;
}
export const feeds:Record<Food,string>={hay:"Хлопья",carrot:"Криль",apple:"Артемия",oats:"Планктон",brezel:"Морской брецель"};
const costs={hay:4,carrot:8,apple:14,oats:24,brezel:36};
export const seaTier=(kind:string,i:number)=>kind==="pet"?byCost((worlds.fish[i].need??0)*2):byCost((kind==="place"?i*3:2+i*4)*2);
export function marketList(ocean:boolean,day:string,target:Game){
 const stamp=Date.parse(day)/86400000+719163;
 const weekday=(stamp-1)%7;
 const sale=[1,5].includes(weekday)?["food","skin","place","pet"][(Math.floor(stamp/7)*2+Number(weekday===5))%4]:"";
 const sku=(kind:string,index:string|number,name:string,base:number,owned=false,tier=-1)=>({kind,key:kind+":"+index,name,base,owned,tier,price:kind===sale?Math.floor(base*.8):base});
 return [
 ...(Object.keys(costs) as Food[]).map(k=>sku("food",k,ocean?feeds[k]:k==="hay"?"Сено":foodRewards[k].name,costs[k])),
 sku("ticket",0,"Билет на колесо",180),
 ...(ocean?worlds.fish.slice(44,winter.ocean.pet):worlds.land).map((v,i)=>sku("pet",i,v.name,v.price!,[...target.owned,...target.eggs].includes((ocean?44:67)+i),byCost(v.price!/6))),
 ...(ocean?worlds.sea.slice(28,winter.ocean.place):worlds.earth.slice(0,10)).map((n,i)=>sku("place",i,n,120+55*i,target.purchases?.includes((ocean?28:59)+i),byCost((120+55*i)/6))),
 ...worlds.solids.map((o,i)=>sku("skin",i,o.name,o.price,target.blankets?.includes("solid"+i),byCost(o.price/6)))];
}
type Item=ReturnType<typeof marketList>[number];
export type Apply=(op:Operation)=>Promise<Snapshot|null>;
export function Market({game,serverTime,apply,close,earn}:{game:Game;serverTime:number;apply:Apply;close:()=>void;earn:()=>void}){
 const [group,select]=useState(""),[query,search]=useState(""),[item,pick]=useState<Item>(),[busy,lock]=useState(false),[note,set]=useState("");
 const key="brezel.store.hideGuide";
 const [hidden,hide]=useState(()=>{try{return localStorage.getItem(key)==="1"}catch{return false}});
 const [available,limit]=useState(false);
 const body=useRef<HTMLDivElement>(null),guide=useRef<HTMLDetailsElement>(null),receipt=useRef<HTMLDialogElement>(null);
 function help(show:boolean){
   hide(!show);try{localStorage.setItem(key,show?"0":"1")}catch{}
   if(show)requestAnimationFrame(()=>{if(guide.current)guide.current.open=true;body.current?.scrollTo(0,0)})
 }
 useEffect(()=>{if(item)receipt.current?.showModal()},[item]);
 const modal=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(!item&&note)modal.current?.querySelector(".market-body")?.scrollTo(0,0)},[item,note]);
 useEffect(()=>{modal.current?.showModal()},[]);
 const ocean=game.world==="ocean",target=ocean?game.ocean!:game;
 const wallet=game.wallet!,list=marketList(ocean,wallet.day,target),deal=list.find(x=>x.base>x.price);
 const labels:Record<string,string>={"":"Все",pet:"Питомцы",place:"Локации",skin:ocean?"Украшения":"Наряды",food:"Корм",ticket:"Билет"};
 const season=ocean?winter.ocean:winter.land,open=serverTime*1000<winterEnd;
 useEffect(()=>{
   if(!open&&item?.key.endsWith(":winter")&&!busy){pick(undefined);set("Новогодняя акция завершилась.")}
 },[open,item,busy]);
 function offer(kind:string,name:string,owned=false):Item{
   return {kind,key:kind+":winter",name,owned,base:winter.price,price:winter.price,tier:-1};
 }
  function art(it:Item){
    const code=it.key.split(":")[1],n=Number(code);
    if(code==="winter"){
      if(it.kind==="pet")return ocean?<Fish id={season.pet}/>:<HorseArt index={season.pet} stage={6} thumbnail/>;
      if(it.kind==="place")return ocean?<Reef id={season.place}/>:<LocationArt place={destinations[season.place]} thumbnail/>;
      return <BlanketPreview id={winter.hat}/>;
    }
   switch(it.kind){
    case "pet":{
      const id=n+(ocean?44:67);
      if(target.eggs.includes(id))return ocean?<Fish id={id} age={7}/>:<EggVisual index={id} opening={false}/>;
      const age=it.owned?lifeIndex(target.growth[id]??0):6;
      return ocean?<Fish id={id} age={age}/>:<HorseArt index={id} stage={age} thumbnail/>;
    }
    case "place":return ocean?<Reef id={28+n}/>:<LocationArt place={destinations[59+n]} thumbnail/>;
    case "skin":return ocean?<Charm id={"solid"+n}/>:<BlanketPreview id={"solid"+n}/>;
    case "food":return ocean?["🌾","🦐","🦞","🦠","🥨"][Object.keys(costs).indexOf(code)]:<FoodArt name={code}/>;
    default:return "🎟️";
   }
 }
 async function buy(it:Item){
   if(busy)return;
   lock(true);
   try{
    const next=await apply({op:"buy",sku:it.key,world:ocean?"ocean":"land",price:it.price,seq:wallet.seq});
    if(next){playCue("milestone");pick(undefined);set("Куплено · "+it.name+"   −"+it.price+" BC");}
    else set(!target.owned.length?"Сначала открой первое яйцо.":"Покупка не прошла. Обнови магазин.");
   }finally{lock(false)}
 }
 const matches=(it:Item)=>(!available||!it.owned&&it.price<=wallet.coins)&&(!group||it.kind===group)&&it.name.toLowerCase().includes(query.trim().toLowerCase());
 const results=list.filter(matches);
 const specials=open?[
   offer("pet",ocean?worlds.fish[season.pet].name:winter.horseName,target.owned.includes(season.pet)||target.eggs.includes(season.pet)),
   offer("place",ocean?worlds.sea[season.place]:destinations[season.place][0],target.purchases?.includes(season.place)),
   offer("skin",winter.hatName,target.blankets?.includes(winter.hat))
 ].filter(matches):[];
 return <dialog className="market" ref={modal} onCancel={close}>
 <header><strong><i className="bc-medal">🥨</i> {wallet.coins} BC</strong><button className="help-trigger" aria-label="Как заработать BC" onClick={()=>help(true)}>?</button><PetMode/><button aria-label="Закрыть магазин" onClick={close}>✕</button></header>
 <div className="market-body" ref={body}>
 <section className="store-banner"><div><small>BREZEL · {ocean?"OCEAN":"LAND"}</small><h2>Магазин</h2>
 <b>{deal?"−20% сегодня · "+labels[deal.kind]:"Скидки по вторникам и субботам"}</b></div>
 <div className="treasure" aria-hidden="true"><i className="bc-medal">🥨</i><i className="bc-medal">🥨</i><i className="bc-medal">🥨</i></div></section>
 {!hidden&&<div className="market-promo">
 <details className="coin-guide" ref={guide}><summary>Что такое BC и как их заработать?</summary>
 <p>BC (Bretzel Coin) — общие монеты Land и Ocean. На них можно купить корм, яйца, локации, наряды и билеты.</p>
 <p>Открой «Учебник» и пройди новый урок. За первое прохождение каждого урока получишь <b>20 BC</b> без дневного лимита.</p>
 <p>За повторения и зачёты — по 10 BC, до 60 BC в день на оба мира. За одно и то же занятие платим раз в день.</p>
 <small>Повторения и зачёты сегодня · {wallet.earned}/60 BC</small><progress max={60} value={wallet.earned}/></details>
 <button className="hide-guide" aria-label="Скрыть подсказку" onClick={()=>help(false)}>×</button></div>}
 <div className="store-search"><input type="search" aria-label="Найти в магазине" placeholder="Поиск" value={query} onChange={e=>search(e.target.value)}/><button aria-pressed={available} onClick={()=>limit(!available)}>{available?"✓ ":""}По карману</button></div>
 <div className="w-filters">{Object.entries(labels).map(([k,v])=><button key={k} aria-pressed={group===k} onClick={e=>{select(k);e.currentTarget.scrollIntoView({block:"nearest",inline:"nearest"});const host=body.current!;const stock=host.querySelector<HTMLElement>(".stock")!;const offset=stock.getBoundingClientRect().top-host.getBoundingClientRect().top;if(offset<60)host.scrollTop+=offset-60}}>{v}</button>)}</div>
 {note&&!item&&<p role="status">{note}</p>}
 {specials.length>0&&<section className="winter-shop" aria-label="Новогодняя акция">
   <h3>❄ Новогодняя акция</h3>
   <small>До 10 января включительно · МСК</small>
   <div>{specials.map(it=><button key={it.key} className="lot" disabled={it.owned} onClick={()=>{pick(it);set("")}}>
     <span className="product">{art(it)}</span><b>{it.name}</b>
     <strong>{it.owned?"Куплено":`${it.price} BC`}</strong>
   </button>)}</div>
 </section>}
 <div className="stock">{results.map(it=><button className="lot" data-tier={it.tier} data-kind={it.kind} key={it.key} disabled={it.owned} onClick={()=>{pick(it);set("")}}>
   <span className="product" data-mask={it.tier>=0&&!it.owned}>{art(it)}</span>
   {it.price<it.base&&<small className="sale-flag">−20%</small>}<b>{it.name}</b>{it.tier>=0&&<Badge level={it.tier}/>}
   <strong>{!it.owned&&<i className="bc-medal">🥨</i>}{it.owned?"В коллекции":<>{it.base!==it.price&&<del>{it.base}</del>} {it.price} BC</>}</strong></button>)}</div>
 {!results.length&&!specials.length&&<p>Подходящих товаров нет. <button onClick={()=>{search("");select("");limit(false)}}>Сбросить фильтры</button></p>}
 </div>
 {item&&<dialog className="receipt" ref={receipt} aria-label="Подтверждение покупки" onCancel={e=>{e.preventDefault();if(!busy)pick(undefined)}} onClick={e=>{if(!busy&&e.target===e.currentTarget)pick(undefined)}}><section><span className="product" data-mask={item.tier>=0}>{art(item)}</span>
 <b>{item.name}</b>{item.tier>=0&&<Badge level={item.tier}/>}<p>{item.key==="skin:winter"?(ocean?"Для рыбок Ocean · вместо украшения":"Для питомцев Land · вместо попоны"):item.kind==="pet"?"Яйцо появится в коллекции":item.kind==="ticket"?"Одно вращение в этом мире":item.kind==="food"?"Одна порция":"Навсегда в коллекции"}</p>
 {wallet.coins>=item.price?<small>Останется {wallet.coins-item.price} BC</small>:<small>Пройди новый урок в «Учебнике» и получи 20 BC.</small>}
 <button disabled={busy} onClick={()=>wallet.coins<item.price?earn():void buy(item)}>{wallet.coins<item.price?"Не хватает "+(item.price-wallet.coins)+" BC · К урокам":"Купить за "+item.price+" BC"}</button>
 <button disabled={busy} onClick={()=>pick(undefined)}>Назад</button>{note&&<p>{note}</p>}</section></dialog>}
 </dialog>
}
