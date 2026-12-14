import worlds from "../../app/worlds.json";
import {growth} from "./fish-growth";

export const charmSymbol=(i:number)=>["🫧","⭐","👑","🪸","🌙","🐚","🪷","❄️","💧","🪼","🪢","⚓","☸️","☀️","🧭","🪐","🪶","❤️","🌟","🔱"][i]??"◉";

// Local coordinates in the 256px illustrations, before age and pose transforms.
export function drawCharm(ctx:CanvasRenderingContext2D,id:number,age:number,gem:number){
 const {shape}=worlds.fish[id],stage=growth(age);
 const seal=["seal","walrus","lion"].includes(shape);
 const smallHead=["ray","shell","eel","nautilus"].includes(shape);
 const crown=gem===2||gem===19;
 let x=age===0?-3:5,y=-14,size=28;
 if(shape==="pony"){x=-15;y=-10;size=24}
 else if(shape==="siren"){x=10;y=9;size=23}
 else if(seal){x=13;y=25;size=24}
 else if(smallHead){x=age<2?25:19;y=age<2?28:10;size=age<2?19:23}
 else if(shape==="wing"){x=-16;y=-14;size=24}
 if(crown){
   const round=["disc","puff","sun","angel","lure"].includes(shape);
   const long=["pike","swift","neon","sword","sail","flat","shark","mega","hammer","whaleshark"].includes(shape);
   const height=(round?73:["whale","bream","tang"].includes(shape)?60:long?37:52)*stage.depth;
   x=age===0?36:48;
   y=-(smallHead?50:age===0?68:shape==="dolphin"?37:shape==="hammer"?75:height)-6;
   size=33;
   if(shape==="hammer"){x=64;y=-80}
   if(shape==="pony"){x=24;y=-84}
   if(shape==="siren"){x=11;y=-91}
   if(seal){x=33;y=-80}
 }
 ctx.save();
 ctx.translate(136,136);
 ctx.scale(stage.size,stage.size);
 ctx.rotate(-stage.pitch);
 ctx.translate(x*(.83+.17*age/6),y);
 ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font=size+"px system-ui";
 ctx.fillStyle=worlds.solids[gem%10].color;
 ctx.shadowColor="#251533aa";ctx.shadowBlur=1.5;ctx.shadowOffsetY=1;
 ctx.fillText(charmSymbol(gem),0,0);
 ctx.restore();
}
