import {usePet3D} from "./pet-mode";
import worlds from "../../app/worlds.json";
import {winter,winterLabel} from "./winter";
import patriarchs from "../art/patriarchs-evening.jpg";
import moscowCity from "../art/moscow-city.webp";
import earth from "../art/earth.jpg";
import sheregesh from "../art/sheregesh.webp";

import rewardCatalog from "../../app/reward_catalog.json";
import {useEffect,useRef,useState} from "react";
import secretYard from "../art/secret-yard.webp";
import doorCathedral from "../art/berlin-door-cathedral.webp";
import marzahnDoner from "../art/berlin-marzahn-doner.webp";
import {germanArt,stableArt} from "./art-data";
import {portraitStable,landmarkArt,berlinArt} from "./phone-art";
import {berghain, ruegen, hainich} from "./new-art";
import {travelArt} from "./travel-art";
import {landmarkSize,berlinSize} from "./motion-layout";
import {practiceMet,type PracticeCounts,type RecoveryMetric} from "./catalog";
import type {Snapshot} from "./game-client";

type Weather="stable"|"wind"|"clouds"|"water"|"forest"|"snow"|"metro"|"lantern"|"coast"|"mist"|"festival"|"cascade"|"night"|"concert";
type Source="sheregesh"|"secret-yard"|"stable"|"classic"|"winter"|"berlin"|"germany"|"berghain"|"ruegen"|"hainich"|"berlin-door"|"berlin-marzahn"|keyof typeof travelArt;
type Place=readonly [name:string,need:number,region:string,source:Source,slot:number,weather:Weather,focal:number,focusY?:number];
type LocationArtSource = readonly [Place[0], Place[2], Place[3], Place[4], Place[5], Place[6], Place[7]?];
const locationArt: LocationArtSource[]=[
  ["Фахверковая конюшня","Бавария","stable",0,"stable",.58],
  ["Берлин · Бранденбургские ворота","Берлин","classic",0,"wind",.52],
  ["Берлин · жёлтое метро","Берлин","berlin",1,"metro",.50],
  ["Мюнхен · Мариенплац","Бавария","classic",1,"clouds",.52],
  ["Берлин · телебашня на Александерплац","Берлин","berlin",0,"clouds",.49],
  ["Берлин · East Side Gallery и «Братский поцелуй»","Берлин","berlin",2,"wind",.50],
  ["Гамбург · Шпайхерштадт","Гамбург","classic",2,"water",.52],
  ["Берлин · Рейхстаг","Берлин","berlin",3,"clouds",.50],
  ["Берлин · Обербаумбрюкке","Берлин","berlin",4,"water",.52],
  ["Хайдельберг · замок над Неккаром","Баден-Вюртемберг","classic",3,"water",.46],
  ["Берлин · Музейный остров","Берлин","berlin",5,"water",.53],
  ["Бавария · замок Нойшванштайн","Бавария","germany",2,"clouds",.49],
  ["Шварцвальд · ферма среди елей","Баден-Вюртемберг","classic",4,"forest",.53],
  ["Баварская пивная","Бавария","germany",7,"lantern",.51],
  ["Бавария · озеро Кёнигсзе","Бавария","walkways-coast-concert",0,"water",.50,.81],
  ["Любек · ворота Хольстентор","Шлезвиг-Гольштейн","germany",3,"wind",.50],
  ["Кёльн · Кёльнский собор","Северный Рейн — Вестфалия","germany",0,"clouds",.52],
  ["Трир · Порта-Нигра","Рейнланд-Пфальц","germany",4,"wind",.50],
  ["Дрезден · Фрауэнкирхе","Саксония","germany",1,"clouds",.50],
  ["Саксонская Швейцария · мост Бастай","Саксония","germany",5,"forest",.51],
  ["Ахен · Ахенский собор","Северный Рейн — Вестфалия","germany",8,"clouds",.50],
  ["Ротенбург-об-дер-Таубер · зимняя площадь","Бавария","winter",0,"snow",.49],
  ["Рюген · меловые скалы","Мекленбург — Передняя Померания","ruegen",0,"coast",.50],
  ["Берлин · Berghain","Берлин","berghain",0,"night",.50],
  ["Эльбские Песчаниковые горы","Саксония","ruegen",1,"mist",.50],
  ["Мюнхен · Октоберфест","Бавария","ruegen",2,"festival",.50],
  ["Ваттовое море","Шлезвиг-Гольштейн","walkways-coast-concert",1,"coast",.50,.81],
  ["Трибергские водопады","Баден-Вюртемберг","walkways-coast-concert",2,"cascade",.50,.81],
  ["Национальный парк Хайних","Тюрингия","hainich",0,"forest",.50],
  ["Котбус · Старый рынок","Бранденбург","hainich",1,"lantern",.50],
  ["Котбус · университет BTU","Бранденбург","hainich",2,"clouds",.50],
  ["Берлин · концерт Rammstein","Берлин","walkways-coast-concert",3,"concert",.50,.81],
  ["Берлин · подъезд Ангелы Меркель","Вымышленная сцена","berlin-door",0,"forest",.50],
  ["Берлинский кафедральный собор","Берлин","berlin-door",1,"clouds",.50],
  ["Берлин · Марцан","Берлин","berlin-marzahn",0,"metro",.50],
  ["Берлин · дёнерная","Берлин","berlin-marzahn",1,"lantern",.50],
  ["Цугшпитце","Бавария","walkways-nature",0,"snow",.50,.81],
  ["Шпревальд","Бранденбург","walkways-nature",1,"water",.50,.81],
  ["Люнебургская пустошь","Нижняя Саксония","german-nature-a",2,"wind",0.5,0.62],
  ["Боденское озеро","Баден-Вюртемберг","walkways-nature",2,"water",.50,.81],
  ["Лорелей · долина Среднего Рейна","Рейнланд-Пфальц","walkways-nature",3,"mist",.50,.81],
  ["Берлин · Унтер-ден-Линден","Берлин","berlin-streets-a",0,"wind",0.5],
  ["Берлин · Курфюрстендамм","Берлин","berlin-streets-a",1,"lantern",0.54],
  ["Берлин · Фридрихштрассе","Берлин","berlin-streets-b",0,"clouds",0.5],
  ["Берлин · Ораниенштрассе","Берлин","berlin-streets-b",1,"wind",0.5],
  ["Мюнхен · Карлсплац","Бавария","munich-streets",0,"cascade",0.5],
  ["Мюнхен · Виктуалиенмаркт","Бавария","munich-streets",1,"wind",0.5],
  ["Мюнхен · пивоварня Spaten","Бавария","munich-streets",2,"lantern",0.5,0.34],
  ["Москва · Останкинская телебашня","Москва","moscow-landmarks",0,"night",0.5,0.29],
  ["Москва · ВДНХ","Москва","moscow-landmarks",1,"water",0.5,0.45],
  ["Москва · метро «Алексеевская»","Москва","alekseevskaya-rotunda",0,"lantern",0.5,0.72],
  ["Москва · Проспект Мира, 97","Алексеевский район","prospekt-mira-97",0,"night",0.5,0.70],
  ["Москва · конная школа «Матадор»","Лианозово · Алтуфьево","matador-altufyevo",0,"forest",0.5],
  ["Москва · Азбука вкуса","Проспект Мира, 97","azbuka-mira",0,"clouds",.50,.82],
  ["Москва · Ozon","Улица Бочкова, 6к1","ozon-bochkova",0,"clouds",.50,.8],
  ["Москва · ЖК iLove","Алексеевская · улица Годовикова, 11","ilove-alekseevskaya",0,"wind",.50,.83],
  ["Секретная локация","Тайный двор","secret-yard",0,"lantern",.50],
  ["Москва · ЖК «Римского-Корсакова 11»","Отрадное · дом 11к7","rimskogo-korsakova",0,"wind",.50,.86],
  ["Греция · Парфенон","Афины · Акрополь","parthenon",0,"clouds",.46],
];
worlds.earth.forEach((name,i)=>locationArt.push(59+i===winter.land.place
  ?[name,"Горная Шория","sheregesh",0,"snow",.5]
  :[name,i<5?"Греция":"Москва","stable",0,"wind",.5]));
export const destinations:readonly Place[]=locationArt.map(([name,...details],id)=>[name,rewardCatalog.locations[id]??Infinity,...details]);
const locationGoals=rewardCatalog.locationGoals as Partial<Record<number,{label:string;practice?:PracticeCounts;metric?:RecoveryMetric;target?:number;secret?:boolean;wheel?:boolean}>>;
worlds.earth.forEach((_,i)=>locationGoals[59+i]={label:i===10?"Бонус за 3 вращения":"Магазин · "+(120+55*i)+" BC"});
locationGoals[winter.land.place]={label:winterLabel};
export const locationGoal=(id:number)=>locationGoals[id];
export function placeEarned(id:number,{game,study}:Snapshot){
  if(!destinations[id])return false;
  if(id===0)return true;
  if(id>=59)return !!(game.purchases?.includes(id)||game.wheelLocations?.includes(id));
  const goal=locationGoal(id);
  return Boolean(game.wheelLocations?.includes(id))||(goal?
    !goal.wheel&&practiceMet(study.practice,goal.practice)&&(!goal.metric||(game[goal.metric]??0)>=(goal.target??0)):
    study.completed>=destinations[id][1]);
}
export function placeUnlocked(id:number,state:Snapshot){
  return (id===0||state.game.owned.length>0)&&placeEarned(id,state);
}
export function findPlace(name:string) {
  return destinations.find(([title])=>title===name)??destinations[0];
}

type Ground=readonly [left:number,right:number,level:number];
const groundByPlace:Partial<Record<number,Ground>>={
  0:[27,73,88],2:[29,64,92],6:[29,71,95],7:[30,70,92],8:[29,71,93],9:[28,72,94],10:[28,72,95],
  11:[29,69,92],13:[33,67,92],14:[28,72,93],15:[29,71,92],22:[25,65,94],24:[32,68,94],
  26:[29,71,94],27:[33,67,94],28:[36,70,92],30:[32,70,93],31:[31,69,94],33:[28,70,93],34:[28,67,94],
  35:[30,67,94],36:[29,71,93],37:[27,73,94],38:[35,70,93],39:[29,71,94],40:[29,71,93],
  41:[27,70,92],44:[32,68,92],45:[27,73,94],46:[35,65,94],47:[38,64,94],48:[37,63,94],49:[41,73,94],
  50:[25,75,93],51:[27,73,94],52:[28,72,91],53:[23,77,94],54:[24,76,94],55:[26,73,94],57:[24,76,94],58:[24,76,91],
};
export function locationGround(place:Place):Ground {
  return groundByPlace[destinations.indexOf(place)]??[27,73,92];
}

const classicRects=[
  [30,354,466,301],[534,354,467,301],[1032,354,471,301],
  [30,694,466,291],[533,694,466,291],[1030,694,471,291],
] as const;
function atlasCell(width:number,height:number,cols:number,rows:number,slot:number) {
  const w=width/cols,h=height/rows;
  return [(slot%cols)*w+2,Math.floor(slot/cols)*h+2,w-4,h-4] as const;
}
export function locationCrop(place:Place) {
  const [, , , source,slot]=place;
  if(source==="sheregesh")return [sheregesh,1200,1800,[0,0,1200,1800]] as const;
  if(source==="stable")return [portraitStable,941,1672,[0,0,941,1672]] as const;
  if(source==="berghain")return [berghain.url,berghain.width,berghain.height,[0,0,berghain.width,berghain.height]] as const;
  const portrait=source==="ruegen"?ruegen:source==="hainich"?hainich:null;
  const neighbourhood=source==="berlin-door"?[doorCathedral,1536,1024] as const:
    source==="berlin-marzahn"?[marzahnDoner,1448,1086] as const:null;
  const travel=travelArt[source as keyof typeof travelArt];
  return travel?[travel[0],travel[1],travel[2],atlasCell(travel[1],travel[2],travel[3],travel.length===5?travel[4]:1,slot)] as const:
    neighbourhood?[...neighbourhood,atlasCell(neighbourhood[1],neighbourhood[2],2,1,slot)] as const:
    portrait?[portrait.url,portrait.width,portrait.height,atlasCell(portrait.width,portrait.height,3,1,slot)] as const:
    source==="winter"?[stableArt,1536,1024,[1033,548,465,408]] as const:
    source==="classic"?[germanArt,1536,1024,classicRects[slot]] as const:
    source==="berlin"?[berlinArt,berlinSize[0],berlinSize[1],atlasCell(...berlinSize,3,2,slot)] as const:
    [landmarkArt,landmarkSize[0],landmarkSize[1],atlasCell(...landmarkSize,3,3,slot)] as const;
}

function ScenicPan({place}:{place:Place}){
  const scene=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=scene.current!,parent=el.parentElement!;
    let pointer=-1,start=0,last=0;
    function move(e:PointerEvent){
      if(pointer!==e.pointerId)return;
      last=Math.max(-1,Math.min(1,last+(e.clientX-start)*3/Math.max(1,el.clientWidth)));
      start=e.clientX;
      el.style.setProperty("--pan",String(last));
      parent.dataset.cameraYaw=String(last*.14);
    }
    function down(e:PointerEvent){
      if(!e.isPrimary||e.button!==0||!(e.target instanceof Element)||e.target.closest("button,dialog,.animated-foal,.horse-actor"))return;
      pointer=e.pointerId;start=e.clientX;
      parent.setPointerCapture(pointer);
    }
    function up(){pointer=-1}
    parent.addEventListener("pointerdown",down);
    parent.addEventListener("pointermove",move);
    parent.addEventListener("lostpointercapture",up);
    return ()=>{
      delete parent.dataset.cameraYaw;
      parent.removeEventListener("pointerdown",down);
      parent.removeEventListener("pointermove",move);
      parent.removeEventListener("lostpointercapture",up);
    }
  },[place]);
  return <div ref={scene} className="scenery scenic-pan"><LocationArt place={place}/></div>
}

function SkiResort(){
  const host=useRef<HTMLDivElement>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(failed)return;
    let closed=false,dispose:(()=>void)|undefined;
    const fallback=()=>{if(!closed)setFailed(true)};
    void import("./world/view").then(({mountLocation})=>{
      if(!closed&&host.current)dispose=mountLocation(host.current,winter.land.place,fallback);
    }).catch(fallback);
    return ()=>{closed=true;dispose?.()};
  },[failed]);
  return <div ref={host} className="scenery ski-resort"><LocationArt place={destinations[winter.land.place]}/></div>
}

export function YardLocation({place}:{place:Place}){
  const depth=usePet3D(),id=destinations.indexOf(place),ski=place[3]==="sheregesh";
  return <>{!depth?<div className="scenery"><LocationArt place={place}/></div>:
    ski?<SkiResort/>:<ScenicPan key={id} place={place}/>}
    {(id<59||ski)&&<LocationMotion place={place}/>}</>
}

export function LocationArt({place,thumbnail=false}:{place:Place;thumbnail?:boolean}){
  const id=destinations.indexOf(place);
  if(id===64)return <span style={{position:"absolute",inset:0,background:`url(${moscowCity}) left 52% / cover`}}/>;
  if(place[3]==="sheregesh")return <span style={{position:"absolute",inset:0,background:`url(${sheregesh}) center 47% / cover`}}/>;
  if(id===69){
    if(thumbnail)return <span style={{position:"absolute",inset:0,background:"url("+patriarchs+") center 29% / cover"}}/>;
    return <svg className="patriarchs" aria-hidden="true" viewBox="0 0 1024 1536" preserveAspectRatio="xMidYMid slice">
      <image href={patriarchs} width="1024" height="1536"/>
      {[[158,136],[245,157],[325,165],[408,164],[487,152],[564,137],[639,124],[708,109],[776,92],[835,74],[894,55],[253,342],[207,696],[878,683]].map(([x,y],j)=>
        <circle key={x} cx={x} cy={y} r={j>10?23:10} fill="#fff5c2" style={{animationDelay:-j*1.41+"s"}}/>)}
      {[461,484,516,685,724,756,795,810,845].map((x,j)=>
        <path key={x} d={`M${x} 522 l8 0 m-12 8 h15 m-11 13 h9 m-17 10 h18 m-8 9 h4`} stroke="#ffdc86" strokeWidth="3" strokeLinecap="round" style={{animationDelay:-j*.79+"s"}}/>)}
    </svg>
  }
  if(id>=59)return <span style={{position:"absolute",inset:0,overflow:"hidden",display:"block"}}><span style={{position:"absolute",inset:0,backgroundImage:"url("+earth+")",backgroundSize:"300% 400%",backgroundPosition:(id-59)%3*50+"% "+Math.floor((id-59)/3)*100/3+"%",transform:"scale(1.025)"}}/></span>;
  return <Illustration place={place} thumbnail={thumbnail}/>;
}

function Illustration({place,thumbnail=false}:{place:Place;thumbnail?:boolean}) {
  const [, , , source, , , focal,focusY=.58]=place;
  const box=useRef<HTMLDivElement>(null);
  const [bounds,setBounds]=useState({w:0,h:0});
  useEffect(()=>{
    const element=box.current;
    if(!element)return;
    const update=()=>setBounds({w:element.clientWidth,h:element.clientHeight});
    update();
    const observer=new ResizeObserver(update);
    observer.observe(element);
    return()=>observer.disconnect();
  },[]);
  if(source==="secret-yard")return <div className="portrait-art full-portrait secret-yard" ref={box}>
    <img src={secretYard} alt="" loading={thumbnail?"lazy":"eager"}/>
    {!thumbnail&&<span className="secret-yard-graffiti" aria-label="Даша - Вонючка!">Даша -<br/>Вонючка!</span>}
  </div>;
  if(source==="stable") return <div className="portrait-art home-meadow" ref={box}><img src={portraitStable} alt="" loading={thumbnail?"lazy":"eager"} /></div>;
  if(source==="berghain") return <div className="portrait-art full-portrait" data-location-art={source} ref={box}><img src={berghain.url} alt="" loading={thumbnail?"lazy":"eager"} /></div>;
  const [url,imageW,imageH,cell]=locationCrop(place);
  const [x,y,w,h]=cell;
  const scale=Math.max(bounds.w/w,bounds.h/h);
  return <div className="portrait-art" ref={box}>
    {scale>0&&<div className="portrait-cell"
      style={{width:w*scale,height:h*scale,left:Math.max(bounds.w-w*scale,(bounds.w-w*scale)*focal),top:Math.min(0,(bounds.h-h*scale)*focusY)}}>
      <img src={url} alt="" loading={thumbnail?"lazy":"eager"} style={{position:"absolute",maxWidth:"none",width:imageW*scale,height:imageH*scale,left:-x*scale,top:-y*scale}}/>
    </div>}
  </div>;
}

const features:Partial<Record<Weather,string>>={
  water:"water",coast:"water",cascade:"cascade",metro:"windows",lantern:"lantern",
  night:"windows",forest:"leaves",wind:"leaves",festival:"pennant",stable:"lantern",
};
export function LocationMotion({place}: {place: Place}) {
  const feature=place[3]==="matador-altufyevo"?"pennant":
    features[place[5]];
  return <div className="scene-atmosphere" data-weather={place[5]} aria-hidden="true">
    <div className="land-motion"><i/><i/><i/><i/><i/><i/></div>
    <div className="location-detail"><i/><i/><i/></div>
    {feature&&<span className="location-feature" data-feature={feature}><i/><i/><i/></span>}
  </div>;
}
