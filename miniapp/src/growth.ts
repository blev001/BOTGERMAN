import {collection,isCat} from "./catalog";

export const stages=[
  [0,"Новорождённый"],[6,"Жеребёнок"],[18,"Подросший жеребёнок"],[36,"Годовалый"],
  [60,"Молодая лошадь"],[90,"Юная взрослая"],[126,"Взрослая лошадь"],
] as const;
export const lifeIndex=(count:number)=>stages.reduce((stage,[n],index)=>n<=count?index:stage,0);


const catStages=["Новорождённый котёнок","Маленький котёнок","Подросший котёнок","Котёнок-подросток","Молодой питомец","Почти взрослый","Взрослый питомец"];
const youngStages={
  deer:["Новорождённый оленёнок","Маленький оленёнок","Подросший оленёнок","Олень-подросток","Молодой олень","Почти взрослый олень","Взрослый олень"],
  moose:["Новорождённый лосёнок","Маленький лосёнок","Подросший лосёнок","Лось-подросток","Молодой лось","Почти взрослый лось","Взрослый лось"],
  elephant:["Новорождённый слонёнок","Маленький слонёнок","Подросший слонёнок","Слон-подросток","Молодой слон","Почти взрослый слон","Взрослый слон"],
  rhinoceros:["Новорождённый носорог","Маленький носорожек","Подросший носорожек","Носорог-подросток","Молодой носорог","Почти взрослый носорог","Взрослый носорог"],
} as const;
export function stageName(pet:number|null,stage:number){
  const special=pet===null?undefined:collection[pet]?.special;
  if(special==="dragon"||special==="dinosaur"||special==="robot-horse")
    return ["Новорождённый","Малыш","Детёныш","Подросток","Молодой питомец","Почти взрослый","Взрослый питомец"][stage];
  if(isCat(special))return catStages[stage];
  if(special==="deer"||special==="moose"||special==="elephant"||special==="rhinoceros")return youngStages[special][stage];
  return stages[stage][1];
}
