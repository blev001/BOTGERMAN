import {useEffect,useRef,useState,type CSSProperties} from "react";
import {usePet3D,fallbackToSprites} from "./pet-mode";
import {clearMatte,loadSprite} from "./sprite-image";
import { eggShellArt } from "./phone-art";
import { eggCells, eggSize } from "./egg-layout";
import {ages} from "./age-art";
import {rewardAges} from "./reward-age-art";
import {egg_a,egg_b,egg_c,egg_d,food,pet_extra,pet_exotic,pet_mule,pet_secret} from "./new-art";

type Atlas = {url:string;width:number;height:number;matte?:boolean;cells:readonly (readonly [number,number,number,number])[]};
export function AtlasImage({atlas,index,eager=false}:{atlas:Atlas;index:number;eager?:boolean}) {
  const cell=atlas.cells[index];
  const canvas=useRef<HTMLCanvasElement>(null);
  const [failed,setFailed]=useState("");
  useEffect(()=>{
    const target=canvas.current;
    if(!atlas.matte||!cell||!target)return;
    let active=true;
    const [x,y,w,h]=cell;
    function draw(){
      void loadSprite(atlas.url).then(image=>{
        if(!active)return;
        const ctx=target?.getContext("2d",{willReadFrequently:true});
        if(!ctx)return;
        ctx.drawImage(image,x,y,w,h,0,0,w,h);
        const pixels=ctx.getImageData(0,0,w,h);
        clearMatte(pixels);
        ctx.putImageData(pixels,0,0);
      }).catch(()=>{if(target)target.dataset.missing="true";});
    }
    if(eager){draw();return()=>{active=false;};}
    const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){draw();observer.disconnect();}});
    observer.observe(target);
    return()=>{active=false;observer.disconnect();};
  },[atlas,cell,eager]);
  if(!cell)return null;
  const [x,y,w,h]=cell;
  return <span className="illustration-crop" style={{aspectRatio:w/h,"--art-ratio":w/h} as CSSProperties}>
    {eager&&failed===atlas.url?<small className="collection-art-error">Изображение недоступно</small>:
      atlas.matte?<canvas ref={canvas} width={w} height={h} aria-hidden="true"/>:
      <img src={atlas.url} alt="" loading={eager?"eager":"lazy"} decoding="async" onError={eager?()=>setFailed(atlas.url):undefined}
        style={{width:atlas.width/w*100+"%",height:atlas.height/h*100+"%",left:-x/w*100+"%",top:-y/h*100+"%"}}/>}
  </span>;
}
const eggStart:Atlas={url:eggShellArt,width:eggSize[0],height:eggSize[1],cells:eggCells};
const rewardEggColors=["#b44073","#8c5741","#744733","#655235","#813b2d","#644d5b","#4b5e5e","#99713d","#525c8a","#96552b","#277f82","#697f90"];
export function EggVisual({index,opening,eager=false}:{index:number;opening:boolean;eager?:boolean}) {
  const age=ages[index];
  const [atlas,slot]=age?.egg?[{...age,cells:[age.egg]},0]:index<6?[eggStart,index]:index<18?[egg_a,index-6]:index<30?[egg_b,index-18]:index<39?[egg_c,index-30]:[egg_d,index-39];
  const buttonColor=index===66?"#d91437":rewardEggColors[index-52];
  if(rewardAges[index]&&age&&buttonColor){
    return <div className="egg-visual device-egg" data-opening={opening} style={{"--egg-button":buttonColor} as CSSProperties}>
      <span className="device-egg-loop" aria-hidden="true"/>
      <AtlasImage atlas={atlas} index={slot} eager={eager}/>
      <span className="device-egg-display" aria-hidden="true"><span className="device-egg-mascot"><AtlasImage atlas={age} index={0} eager={eager}/></span></span>
      <span className="device-egg-controls" aria-hidden="true"><i/><i/><i/></span>
    </div>;
  }
  return <div className="egg-visual" data-opening={opening}><AtlasImage atlas={atlas} index={slot} eager={eager}/></div>;
}
export function exoticSource(index:number):[Atlas,number]|undefined {
  if(index===34||index===35||index===37)return [pet_exotic,index-34];
  if(index===36)return [pet_mule,0];
  if(index===38)return [pet_secret,0];
  if(index>=39&&index<=46)return [pet_extra,index-39];
}
const foodKeys=["hay","carrot","apple","oats","brezel","water"];
const foodCutout={...food,matte:true};
export function FoodArt({name}:{name:string}){
  const depth=usePet3D();
  const [icon,setIcon]=useState<{name:string;url:string}>();
  useEffect(()=>{
    if(!depth)return;
    let live=true;
    import("./pet-model").then(({propView})=>{if(live)setIcon({name,url:propView(name)});}).catch(()=>{if(live)fallbackToSprites();});
    return ()=>{live=false;};
  },[depth,name]);
  if(depth&&icon?.name===name)return <span className="food-art"><img alt="" className="prop-model" src={icon.url}/></span>;
  if(!foodKeys.includes(name))return null;
  return <span className="food-art"><AtlasImage atlas={foodCutout} index={foodKeys.indexOf(name)}/></span>;
}
