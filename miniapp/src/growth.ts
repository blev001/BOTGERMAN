import {collection,isCat} from "./catalog";

export const stages=[
  [0,"Новорождённый"],[6,"Жеребёнок"],[18,"Подросший жеребёнок"],[36,"Годовалый"],
  [60,"Молодая лошадь"],[90,"Юная взрослая"],[126,"Взрослая лошадь"],
] as const;
export const lifeIndex=(count:number)=>stages.reduce((stage,[n],index)=>n<=count?index:stage,0);


const catStages=["Новорождённый котёнок","Маленький котёнок","Подросший котёнок","Котёнок-подросток","Молодой питомец","Почти взрослый","Взрослый питомец"];
export const stageName=(pet:number|null,stage:number)=>pet!==null&&isCat(collection[pet]?.special)?catStages[stage]:stages[stage][1];
