import {ages} from "./age-art";
import {horseAtlasA,horseAtlasB,rareArt,mangoDonkeyArt} from "./art-data";
import {atlasA,atlasB,atlasMangoDonkey,atlasRare} from "./atlas-layout";
import {AtlasImage,exoticSource} from "./egg-visual";
import {legacyArt} from "./phone-art";
import {legacyFrames} from "./motion-layout";
import collectionAdults from "../art/collection-adults.webp";

const legacy={url:legacyArt,width:1536,height:1024,cells:legacyFrames};
const first={url:horseAtlasA,...atlasA};
const second={url:horseAtlasB,...atlasB};
const rare={url:rareArt,...atlasRare};
const special={url:mangoDonkeyArt,...atlasMangoDonkey};
const collectionAtlas={url:collectionAdults,width:640,height:560,
  cells:Array.from({length:52},(_,id)=>[id%8*80,Math.floor(id/8)*80,80,80] as const)};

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
  const {atlas,slot}=thumbnail&&stage===6&&collectionAtlas.cells[index]
    ?{atlas:collectionAtlas,slot:index}:horseArt(index,stage);
  return <span className="horse-portrait custom-portrait"><AtlasImage atlas={atlas} index={slot}/></span>;
}
