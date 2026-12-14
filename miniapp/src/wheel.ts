import catalog from "../../app/reward_catalog.json";
import {blankets} from "./blankets";
import {ordinaryPetCount,petUnlockDescription} from "./catalog";
import type {Game,Snapshot} from "./game-client";
import {stages} from "./growth";
import {destinations,locationGoal,placeEarned} from "./places";

type PrizeKind="horse"|"location"|"blanket"|"potion"|"brezels"|"secretHorse"|"secretLocation";
export type WheelPrize={kind:PrizeKind;bonus?:number;item:number|string|null};
export type Wheel={tokens:number;goals:{id:string;count:number;target:number}[]};
export const wheelPrizes=catalog.wheel.prizes as PrizeKind[];

export const wheelEggOrigin="Яйцо выиграно на «Колесе фортуны». Одно вращение стоит 1 жетон.";
export const wheelLocationOrigin="Локация выиграна на «Колесе фортуны». Одно вращение стоит 1 жетон.";
export const wheelUnlockHint="Можно выиграть на «Колесе фортуны» за вращение (1 жетон).";

export function wonWheelPet(game:Game,id:number) {
  return Object.values(game.wheelSpins??{}).some(prize=>
    (prize.kind==="horse"||prize.kind==="secretHorse")&&prize.item===id);
}

export function collectionPetOrigin(game:Game,id:number) {
  return wonWheelPet(game,id)?wheelEggOrigin:petUnlockDescription(id,game.owned[0]);
}

export function updateDemoWheel(state:Snapshot,today:string) {
  const {game,study}=state;
  const best=game.wheelBestVisitRun??0,current=game.wheelVisitRun??0;
  game.wheelVisitDays??=current<best?best+current:current;
  if(today>(game.wheelVisitDay??"")){
    game.wheelVisitDays++;
    game.wheelVisitDay=today;
  }
  const goals=[
    {id:"welcome",count:1,target:1},
    ...["A1","A2","B1"].map(id=>({id,count:study.levels[id]??0,target:72})),
    {id:"visits",count:Math.min(100,game.wheelVisitDays),target:100},
    {id:"reviews",count:study.practice?.reviews??0,target:100},
    {id:"pictures",count:study.practice?.pictures??0,target:100},
  ];
  state.wheel={goals,tokens:(game.tickets??0)+goals.filter(goal=>goal.count>=goal.target).length-Object.keys(game.wheelSpins??{}).length};
}

export function demoSpin(state:Snapshot,id:string) {
  const {game,wheel}=state;
  const spins=game.wheelSpins??={};
  if(spins[id])return;
  if(!wheel||wheel.tokens<=0)throw Error("Нужен жетон, чтобы покрутить колесо.");
  const pets=new Set([...game.owned,...game.eggs]);
  const locations=game.wheelLocations??=[];
  const outfits=game.blankets??=[];
  const pools:Record<PrizeKind,(number|string|null)[]>={
    horse:Array.from({length:ordinaryPetCount},(_,i)=>i).filter(i=>!pets.has(i)),
    location:destinations.flatMap((_,i)=>i<59&&!locationGoal(i)?.secret&&!placeEarned(i,state)?[i]:[]),
    blanket:blankets.filter(item=>item.metric!=="shop"&&item.metric!=="tricks"&&!outfits.includes(item.id)).map(item=>item.id),
    potion:[null],
    brezels:[null],
    secretHorse:pets.has(catalog.wheel.secretPet)?[]:[catalog.wheel.secretPet],
    secretLocation:locations.includes(catalog.wheel.secretLocation)?[]:[catalog.wheel.secretLocation],
  };
  const available=wheelPrizes.filter(kind=>pools[kind].length);
  const kind=available[Math.floor(Math.random()*available.length)];
  const pool=pools[kind];
  const item=pool[Math.floor(Math.random()*pool.length)];
  if((kind==="horse"||kind==="secretHorse")&&typeof item==="number")game.eggs.push(item);
  if((kind==="location"||kind==="secretLocation")&&typeof item==="number")locations.push(item);
  if(kind==="blanket"&&typeof item==="string")outfits.push(item);
  if(kind==="potion")game.growthPotions=(game.growthPotions??0)+1;
  if(kind==="brezels")game.inventory.brezel+=3;
  spins[id]={kind,item};
  if(Object.keys(spins).length>=3&&!locations.includes(69)){locations.push(69);spins[id].bonus=69;}
}

export const adultGrowth=stages[stages.length-1][0];

export function demoPotion(state:Snapshot,pet:number) {
  const {game}=state;
  if(!game.owned.includes(pet))throw Error("Выбери вылупившегося питомца.");
  if((game.growth[pet]??0)>=adultGrowth)throw Error("Этот питомец уже взрослый.");
  if(!game.growthPotions)throw Error("Зелье роста можно выиграть на колесе.");
  game.growthPotions--;
  game.growth[pet]=adultGrowth;
  if(game.foodBoosts)delete game.foodBoosts[pet];
}
