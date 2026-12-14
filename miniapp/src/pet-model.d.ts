import type {Entry} from "./catalog";
import type {paintBlanket} from "./blankets";
export function createPet(index:number,entry:Entry,age:number,skin:string,paint:typeof paintBlanket):{
  frame(ctx:CanvasRenderingContext2D,dt:number,action:string,sleepingTouch:boolean,snack?:string,yaw?:number):void;
  dispose():void;
};
export function propView(name:string):string;
