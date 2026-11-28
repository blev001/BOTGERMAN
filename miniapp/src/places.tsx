import {useEffect,useRef,useState} from "react";
import doorCathedral from "../art/berlin-door-cathedral.webp";
import marzahnDoner from "../art/berlin-marzahn-doner.webp";
import concertImage from "../art/rammstein.webp";
import {germanArt,stableArt} from "./art-data";
import {portraitStable,landmarkArt,berlinArt} from "./phone-art";
import {berghain, ruegen, koenigssee, hainich} from "./new-art";
import {landmarkSize,berlinSize} from "./motion-layout";

type Weather="stable"|"wind"|"clouds"|"water"|"forest"|"snow"|"metro"|"lantern"|"coast"|"mist"|"festival"|"cascade"|"night"|"concert";
type Source="stable"|"classic"|"winter"|"berlin"|"germany"|"berghain"|"ruegen"|"koenigssee"|"hainich"|"concert"|"berlin-door"|"berlin-marzahn";
type Place=readonly [name:string,need:number,region:string,source:Source,slot:number,weather:Weather,focal:number];
export const destinations: readonly Place[]=[
  ["Фахверковая конюшня",0,"Бавария","stable",0,"stable",.58],
  ["Берлин · Бранденбургские ворота",6,"Берлин","classic",0,"wind",.52],
  ["Берлин · жёлтое метро",12,"Берлин","berlin",1,"metro",.50],
  ["Мюнхен · Мариенплац",18,"Бавария","classic",1,"clouds",.52],
  ["Берлин · телебашня на Александерплац",24,"Берлин","berlin",0,"clouds",.49],
  ["Берлин · East Side Gallery и «Братский поцелуй»",30,"Берлин","berlin",2,"wind",.50],
  ["Гамбург · Шпайхерштадт",36,"Гамбург","classic",2,"water",.52],
  ["Берлин · Рейхстаг",42,"Берлин","berlin",3,"clouds",.50],
  ["Берлин · Обербаумбрюкке",48,"Берлин","berlin",4,"water",.52],
  ["Хайдельберг · замок над Неккаром",54,"Баден-Вюртемберг","classic",3,"water",.46],
  ["Берлин · Музейный остров",60,"Берлин","berlin",5,"water",.53],
  ["Бавария · замок Нойшванштайн",66,"Бавария","germany",2,"clouds",.49],
  ["Шварцвальд · ферма среди елей",72,"Баден-Вюртемберг","classic",4,"forest",.53],
  ["Баварская пивная",84,"Бавария","germany",7,"lantern",.51],
  ["Бавария · озеро Кёнигсзе",90,"Бавария","koenigssee",0,"water",.50],
  ["Любек · ворота Хольстентор",102,"Шлезвиг-Гольштейн","germany",3,"wind",.50],
  ["Кёльн · Кёльнский собор",108,"Северный Рейн — Вестфалия","germany",0,"clouds",.52],
  ["Трир · Порта-Нигра",120,"Рейнланд-Пфальц","germany",4,"wind",.50],
  ["Дрезден · Фрауэнкирхе",126,"Саксония","germany",1,"clouds",.50],
  ["Саксонская Швейцария · мост Бастай",144,"Саксония","germany",5,"forest",.51],
  ["Ахен · Ахенский собор",162,"Северный Рейн — Вестфалия","germany",8,"clouds",.50],
  ["Ротенбург-об-дер-Таубер · зимняя площадь",180,"Бавария","winter",0,"snow",.49],
  ["Рюген · меловые скалы",216,"Мекленбург — Передняя Померания","ruegen",0,"coast",.50],
  ["Берлин · Berghain",48,"Берлин","berghain",0,"night",.50],
  ["Эльбские Песчаниковые горы",78,"Саксония","ruegen",1,"mist",.50],
  ["Мюнхен · Октоберфест",96,"Бавария","ruegen",2,"festival",.50],
  ["Ваттовое море",114,"Шлезвиг-Гольштейн","koenigssee",1,"coast",.50],
  ["Трибергские водопады",132,"Баден-Вюртемберг","koenigssee",2,"cascade",.50],
  ["Национальный парк Хайних",150,"Тюрингия","hainich",0,"forest",.50],
  ["Котбус · Старый рынок",168,"Бранденбург","hainich",1,"lantern",.50],
  ["Котбус · университет BTU",198,"Бранденбург","hainich",2,"clouds",.50],
  ["Берлин · концерт Rammstein",156,"Берлин","concert",0,"concert",.50],
  ["Берлин · подъезд Ангелы Меркель",92,"Вымышленная сцена","berlin-door",0,"forest",.50],
  ["Берлинский кафедральный собор",104,"Берлин","berlin-door",1,"clouds",.50],
  ["Берлин · Марцан",138,"Берлин","berlin-marzahn",0,"metro",.50],
  ["Берлин · дёнерная",36,"Берлин","berlin-marzahn",1,"lantern",.50],
];
export function findPlace(name:string) {
  return destinations.find(([title])=>title===name)??destinations[0];
}

const classicRects=[
  [30,354,466,301],[534,354,467,301],[1032,354,471,301],
  [30,694,466,291],[533,694,466,291],[1030,694,471,291],
] as const;
function atlasCell(width:number,height:number,cols:number,rows:number,slot:number) {
  const w=width/cols,h=height/rows;
  return [(slot%cols)*w+2,Math.floor(slot/cols)*h+2,w-4,h-4] as const;
}
export function LocationArt({place,thumbnail=false}:{place:Place;thumbnail?:boolean}) {
  const [, , , source,slot, , focal]=place;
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
  if(source==="stable") return <div className="portrait-art home-meadow" ref={box}><img src={portraitStable} alt="" loading={thumbnail?"lazy":"eager"} /></div>;
  const portrait = source === "ruegen" ? ruegen : source === "koenigssee" ? koenigssee : source === "hainich" ? hainich : null;
  if(source==="berghain"||source==="concert") return <div className="portrait-art full-portrait" data-location-art={source} ref={box}><img src={source==="concert"?concertImage:berghain.url} alt="" loading={thumbnail?"lazy":"eager"} /></div>;
  const neighbourhood=source==="berlin-door"?[doorCathedral,1536,1024] as const:
    source==="berlin-marzahn"?[marzahnDoner,1448,1086] as const:null;
  const [url,imageW,imageH,cell]=neighbourhood?[...neighbourhood,atlasCell(neighbourhood[1],neighbourhood[2],2,1,slot)]:portrait?[portrait.url,portrait.width,portrait.height,atlasCell(portrait.width,portrait.height,3,1,slot)]:source==="winter"?[stableArt,1536,1024,[1033,548,465,408]]:
    source==="classic"?[germanArt,1536,1024,classicRects[slot]]:
    source==="berlin"?[berlinArt,berlinSize[0],berlinSize[1],atlasCell(...berlinSize,3,2,slot)]:
    [landmarkArt,landmarkSize[0],landmarkSize[1],atlasCell(...landmarkSize,3,3,slot)];
  const [x,y,w,h]=cell;
  const scale=Math.max(bounds.w/w,bounds.h/h);
  return <div className="portrait-art" ref={box}>
    {scale>0&&<div className="portrait-cell"
      style={{width:w*scale,height:h*scale,left:Math.max(bounds.w-w*scale,(bounds.w-w*scale)*focal),top:Math.min(0,(bounds.h-h*scale)*.58)}}>
      <img src={url} alt="" loading={thumbnail?"lazy":"eager"} style={{position:"absolute",maxWidth:"none",width:imageW*scale,height:imageH*scale,left:-x*scale,top:-y*scale}}/>
    </div>}
  </div>;
}

export function LocationMotion({place}: {place: Place}) {
  return <div className="scene-atmosphere" data-weather={place[5]} aria-hidden="true">
    <div className="land-motion"><i/><i/><i/><i/><i/><i/></div>
    <div className="location-detail"><i/><i/><i/></div>
  </div>;
}
