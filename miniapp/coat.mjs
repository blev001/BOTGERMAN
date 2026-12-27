import {ages} from "./src/age-art";
import {egg_a} from "./src/new-art";
import {loadSprite,clearMatte} from "./src/sprite-image";
const anatomy=[29,43,44,35,9,17,26,3,14,37];
const casings=[1,6,11,7,3,9,0,5,10,4];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export async function renderCoat(spec,id,stage,land,frameSize=256){
 const egg=stage===7,atlas=egg?egg_a:ages[anatomy[id]];
 const [sx,sy,w,h]=atlas.cells[egg?(land?casings[id]:[4,5,6,7,0,3,11,2,1][id%9]):stage];
 const c=document.createElement("canvas");c.width=w;c.height=h;
 const pen=c.getContext("2d");pen.drawImage(await loadSprite(atlas.url),sx,sy,w,h,0,0,w,h);
 const image=pen.getImageData(0,0,w,h),buf=image.data;
 if(atlas.matte)clearMatte(image,true);
 const coat=rgb(spec.color),accent=rgb(spec.accent);
 for(let i=0;i<buf.length;i+=4){
  if(!egg)buf[i+3]=Math.min(255,Math.max(0,(buf[i+3]-117)*2.65));
  if(!buf[i+3])continue;
  const x=i/4%w/w,y=Math.floor(i/4/w)/h,l=(buf[i]*.32+buf[i+1]*.54+buf[i+2]*.14)/255;
  if(egg&&((Math.abs(x-.5)<.242&&y>.282&&y<.625)||y>.63&&y<.77&&Math.abs(x-.5)<.197))continue;
  const light=egg?l>.75: id===9?buf[i]>buf[i+1]+18:id===0||id===5?buf[i+1]>140:id===8?y>.68:id===1||id===3||id===7?l<.4:false;
  const tone=light?accent:coat;
  const amount=egg?.84:id===3?Math.max(.5,1.04-x*.75):id===9?.85:.57;
  for(let k=0;k<3;k++){
   const base=tone[k],hue=l<.6?base*l/.6:base+(255-base)*(l-.6)/.4;
   const shade=id===3&&!egg&&x<.49&&y>.25&&y<.7?Math.max(hue,base*.67):hue;
   buf[i+k]+=(shade-buf[i+k])*amount;
  }
 }
 pen.putImageData(image,0,0);
 const frame=document.createElement("canvas");frame.width=frame.height=frameSize;
 const f=frame.getContext("2d"),scale=(frameSize-8)/Math.max(w,h);
 f.imageSmoothingQuality="high";f.drawImage(c,(frameSize-w*scale)/2,egg?(frameSize-h*scale)/2:frameSize-2-h*scale,w*scale,h*scale);
 return frame
}
