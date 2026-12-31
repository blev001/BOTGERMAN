import worlds from "../../app/worlds.json";
import {growth,fishDepth} from "./fish-growth";
import {paintSantaHat} from "./santa-art";

export const charmSymbol=(i:number)=>["🫧","⭐","👑","🪸","🌙","🐚","🪷","❄️","💧","🪼","🪢","⚓","☸️","☀️","🧭","🪐","🪶","❤️","🌟","🔱"][i]??"◉";

// Local coordinates in the 256px illustrations, before age and pose transforms.
export function drawCharm(ctx:CanvasRenderingContext2D,id:number,age:number,gem:number){
 const {shape}=worlds.fish[id],stage=growth(age);
 const seal=["seal","walrus","lion"].includes(shape);
 const smallHead=["ray","shell","eel","nautilus"].includes(shape);
  const crown=gem===2||gem===19||gem===30;
 let x=age===0?-3:5,y=-14,size=28;
  if(shape==="pony"){x=-15;y=-10;size=24}
  else if(shape==="ray"){x=16;y=0;size=21}
  else if(shape==="angel"){x=4;y=11;size=21}
 else if(shape==="siren"){x=10;y=9;size=23}
 else if(seal){x=13;y=25;size=24}
 else if(smallHead){x=age<2?25:19;y=age<2?28:10;size=age<2?19:23}
 else if(shape==="wing"){x=-16;y=-14;size=24}
 if(crown){
    const height=fishDepth(id,shape)*stage.depth;
   x=age===0?36:48;
    y=-(smallHead?50:shape==="dolphin"?37:height)-6;
   size=33;
   if(shape==="hammer"){x=64;y=-80}
    if(shape==="pony"){x=16;y=-91}
    if(shape==="ray"){x=49;y=-39}
    if(shape==="angel"){x=27;y=-64}
   if(shape==="siren"){x=11;y=-91}
    if(seal){x=33;y=shape==="lion"?-96:shape==="seal"?-75:-86}
 }
 ctx.save();
 ctx.translate(136,136);
 ctx.scale(stage.size,stage.size);
 ctx.rotate(-stage.pitch);
  ctx.translate(x*(.83+.17*age/6),y);
  if(gem===30){
   const offset=id===26||id===40?16:shape==="hammer"?17:10;
   paintSantaHat(ctx,0,offset,age<2?39:46,.28);
   ctx.restore();return
  }
 ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font=size+"px system-ui";
 ctx.fillStyle=worlds.solids[gem%10].color;
 ctx.shadowColor="#251533aa";ctx.shadowBlur=1.5;ctx.shadowOffsetY=1;
 ctx.fillText(charmSymbol(gem),0,0);
 ctx.restore();
}
