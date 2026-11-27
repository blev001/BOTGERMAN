export const stages=[
  [0,"Новорождённый"],[6,"Жеребёнок"],[18,"Подросший жеребёнок"],[36,"Годовалый"],
  [60,"Молодая лошадь"],[90,"Юная взрослая"],[126,"Взрослая лошадь"],
] as const;
export const lifeIndex=(count:number)=>stages.reduce((stage,[n],index)=>n<=count?index:stage,0);
