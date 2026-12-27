import {PetCanvas,PetThumbnail} from "./pet-canvas";
import {usePet3D} from "./pet-mode";
import {ages} from "./age-art";
import {horseAtlasA,horseAtlasB,rareArt,mangoDonkeyArt} from "./art-data";
import {atlasA,atlasB,atlasMangoDonkey,atlasRare} from "./atlas-layout";
import {AtlasImage,exoticSource} from "./egg-visual";
import {legacyArt} from "./phone-art";
import {legacyFrames} from "./motion-layout";

const legacy={url:legacyArt,width:1536,height:1024,cells:legacyFrames};
const first={url:horseAtlasA,...atlasA};
const second={url:horseAtlasB,...atlasB};
const rare={url:rareArt,...atlasRare};
const special={url:mangoDonkeyArt,...atlasMangoDonkey};

export function horseArt(index:number,stage?:number) {
  const age=ages[index];
  if(stage!==undefined&&age?.cells[stage])return {atlas:age,slot:stage};
  if(age?.egg)return {atlas:age,slot:0};
  const exotic=exoticSource(index);
  if(exotic)return {atlas:exotic[0],slot:exotic[1]};
  if(index<6)return {atlas:legacy,slot:index};
  if(index<18)return {atlas:first,slot:index-6};
  if(index<30)return {atlas:second,slot:index-18};
  if(index===31||index===33)return {atlas:special,slot:Number(index===33)};
  return {atlas:rare,slot:index-30};
}
export function HorseArt({index,stage,thumbnail=false}:{index:number;stage?:number;thumbnail?:boolean}) {
  const enabled=usePet3D();
  if(enabled)return <span className="horse-portrait custom-portrait portrait-3d">
    {thumbnail?<PetThumbnail index={index} growth={stage??6}/>:<PetCanvas index={index} action="look" growth={stage??1}/>}
  </span>;
  const {atlas,slot}=horseArt(index,stage);
  return <span className="horse-portrait custom-portrait"><AtlasImage atlas={atlas} index={slot}/></span>;
}
