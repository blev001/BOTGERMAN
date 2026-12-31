import worlds from "../../app/worlds.json";
import {winter,winterLabel} from "./winter";
import activities from "../../app/yard_activities.json";
export function masteredCount(game:Game){
  const learned=new Set<string>();
  for(const yard of Object.values(game.petYard??game.previewYards??{})){
    for(const [id,progress] of Object.entries(yard.tricks??{})){
      if(progress&&progress.sessions>=activities.trickDays&&id in activities.tricks)learned.add(id);
    }
  }
  return learned.size;
}
import catalog from "../../app/blankets.json";
import type {Game,StudyProgress} from "./game-client";

function counts(game:Game,study:StudyProgress) {
  return {
    shop:0,tricks:masteredCount(game),lessons:study.completed,studyDays:game.foodStudyDays??0,drinks:game.drinks,cleans:game.cleans,
    games:game.balls,sleeps:game.sleeps,grooms:game.grooms,foods:game.foods.length,exams:study.exams,
    perfectExams:study.perfectExams,streak:study.bestStreak??study.streak,pets:game.owned.length,
    adults:game.owned.filter(id=>(game.growth?.[id]??0)>=126).length,A1:study.levels.A1,A2:study.levels.A2,
    careRecoveries:game.careRecoveries??0,dirtyCleanups:game.dirtyCleanups??0,
    pictures:0,reviews:0,errors:0,dialogues:0,voice:0,...study.practice,
  };
}
type Blanket=Omit<(typeof catalog)[number],"metric">&{
  metric:keyof ReturnType<typeof counts>;minLessons?:number;secret?:boolean;
};
export const blankets:readonly Blanket[]=[...catalog,...worlds.solids.map((o,i)=>({id:"solid"+i,name:o.name,metric:"shop",target:o.price,label:"Магазин · "+o.price+" BC",base:o.color,trim:o.color,accent:o.color,pattern:"solid"})),
  {id:winter.hat,name:winter.hatName,metric:"shop",target:winter.price,label:winterLabel,base:"#d82839",trim:"#fff",accent:"#ffd167",pattern:"solid"}] as Blanket[];
const byId=new Map(blankets.map(item=>[item.id,item]));
export function blanketProgress(game:Game,study:StudyProgress) {
  const values=counts(game,study);
  return blankets.map(item=>({...item,current:Math.min(item.target,values[item.metric]),
    unlocked:game.blankets?.includes(item.id)??false}));
}
export function awardDemoBlankets(game:Game,study:StudyProgress) {
  game.blankets=blanketProgress(game,study)
    .filter(item=>item.unlocked||Object.values(game.skins).includes(item.id)||
      (item.current>=item.target&&study.completed>=(item.minLessons??0)))
    .map(item=>item.id);
}

function star(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,points:number) {
  ctx.beginPath();
  for(let i=0;i<points*2;i++){
    const angle=i*Math.PI/points-Math.PI/2;
    const size=i%2?r*.38:r;
    ctx.lineTo(x+Math.cos(angle)*size,y+Math.sin(angle)*size);
  }
  ctx.closePath();
  ctx.fill();
}

function fashionPattern(ctx:CanvasRenderingContext2D,item:Blanket) {
  const {accent,trim,base,pattern}=item;
  ctx.fillStyle=accent;
  ctx.strokeStyle=trim;
  ctx.lineWidth=1;
  switch(pattern){
    case "tracks":
      ctx.fillStyle=trim;
      for(const y of [21,31,41])ctx.fillRect(0,y,100,3.5);
      break;
    case "ribbon":
      ctx.fillRect(36,0,28,64);
      ctx.strokeRect(33,0,34,64);
      ctx.fillStyle=trim;ctx.fillRect(49,15,2,34);
      break;
    case "sprint":
    case "speed":
      ctx.save();ctx.translate(49,34);ctx.rotate(-.46);
      ctx.fillRect(-60,-4,120,15);
      ctx.fillStyle=trim;ctx.fillRect(-60,13,120,2);
      ctx.fillRect(-26,-15,78,pattern==="speed"?4:1.5);
      ctx.restore();
      break;
    case "panels":
      ctx.beginPath();ctx.moveTo(5,48);ctx.lineTo(43,18);ctx.lineTo(75,17);
      ctx.lineTo(95,44);ctx.lineTo(92,63);ctx.lineTo(0,64);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle=trim;ctx.fillRect(40,32,20,4);
      break;
    case "cargo":
      ctx.setLineDash([2,1.2]);
      ctx.beginPath();ctx.roundRect(10,12,80,42,8);ctx.stroke();
      ctx.beginPath();ctx.moveTo(36,23);ctx.lineTo(64,23);ctx.lineTo(64,41);ctx.lineTo(50,49);
      ctx.lineTo(36,41);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle=trim;ctx.fillRect(44,27,12,2);
      break;
    case "tartan":
      ctx.fillRect(0,23,100,10);ctx.fillRect(24,0,10,64);ctx.fillRect(68,0,10,64);
      ctx.fillStyle=trim;
      ctx.fillRect(0,20,100,2);ctx.fillRect(0,34,100,2);
      ctx.fillRect(20,0,2,64);ctx.fillRect(35,0,2,64);ctx.fillRect(64,0,2,64);ctx.fillRect(79,0,2,64);
      ctx.fillStyle="#a7414d";ctx.fillRect(0,48,100,1.5);ctx.fillRect(50,0,1.5,64);
      break;
    case "quilt":
      ctx.strokeStyle=accent;
      for(let x=-68;x<=105;x+=18){
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+64,64);
        ctx.moveTo(x,64);ctx.lineTo(x+64,0);ctx.stroke();
      }
      ctx.fillStyle=trim;
      ctx.beginPath();ctx.ellipse(50,31,6,4,-.1,0,Math.PI*2);ctx.fill();
      break;
    case "silk":
      ctx.lineWidth=2;
      ctx.strokeRect(15,13,70,38);
      ctx.beginPath();ctx.ellipse(50,32,28,12,-.14,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle=accent;
      ctx.beginPath();ctx.ellipse(50,32,20,7,.34,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=trim;star(ctx,50,32,7,4);
      break;
    case "mosaic":
      ctx.strokeStyle=accent;ctx.lineWidth=2;
      for(let x=0;x<100;x+=16){
        for(const y of [13,43]){
          ctx.beginPath();ctx.moveTo(x,y+9);ctx.lineTo(x,y);ctx.lineTo(x+11,y);
          ctx.lineTo(x+11,y+9);ctx.lineTo(x+4,y+9);ctx.lineTo(x+4,y+4);ctx.lineTo(x+8,y+4);ctx.stroke();
        }
      }
      ctx.fillStyle=trim;star(ctx,50,33,12,8);
      break;
    case "woven":
      for(let y=0;y<=64;y+=8)for(let x=0;x<=100;x+=8){
        const horizontal=(x+y)%16===0;
        ctx.fillRect(x,y,horizontal?8:6,horizontal?6:8);
        ctx.strokeRect(x+1,y+1,horizontal?6:4,horizontal?4:6);
      }
      break;
    default:
      for(let y=11;y<=56;y+=13)for(let x=10+y%2*7;x<=96;x+=15){
        ctx.fillStyle=accent;
        if(pattern==="rosettes"){
          star(ctx,x,y,5,4);
          ctx.fillStyle=trim;star(ctx,x,y,2,4);
        }else if(pattern==="tapestry"){
          ctx.beginPath();ctx.ellipse(x,y,6,3,-.7,0,Math.PI*2);ctx.fill();
          ctx.fillStyle=base;ctx.fillRect(x-2,y-1,4,2);
        }else{
          ctx.fillRect(x,y,2,2);ctx.fillRect(x+5,y+3,2,2);
        }
      }
  }
}

function pattern(ctx:CanvasRenderingContext2D,item:Blanket) {
  if(item.pattern==="solid")return;
  if(item.inspiration&&item.pattern!=="peaks"){
    fashionPattern(ctx,item);
    return;
  }
  const {accent,trim,pattern}=item;
  const dot=(x:number,y:number,r:number)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  ctx.fillStyle=accent;
  ctx.strokeStyle=accent;
  ctx.lineWidth=.8;
  if(pattern==="punk"){
    ctx.fillRect(0,13,100,11);
    for(let x=0;x<100;x+=16){
      ctx.fillRect(x,36,8,8);
      ctx.fillRect(x+8,44,8,8);
    }
    ctx.fillStyle=trim;
    for(let x=8;x<100;x+=12)dot(x,18,1.8);
    ctx.strokeStyle=trim;ctx.lineWidth=1.5;ctx.setLineDash([3,2]);
    ctx.strokeRect(33,25,32,31);ctx.setLineDash([]);
    return;
  }
  if(pattern==="gothic"){
    for(const x of [19,50,81]){
      ctx.strokeStyle=trim;ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(x-9,51);ctx.lineTo(x-9,29);
      ctx.quadraticCurveTo(x-9,18,x,10);ctx.quadraticCurveTo(x+9,18,x+9,29);
      ctx.lineTo(x+9,51);ctx.closePath();ctx.stroke();
      star(ctx,x,32,x===50?8:4,4);
    }
    return;
  }
  if(pattern==="engraving"){
    ctx.fillStyle=accent;
    ctx.beginPath();ctx.moveTo(0,13);ctx.lineTo(50,43);ctx.lineTo(100,13);
    ctx.lineTo(100,26);ctx.lineTo(50,58);ctx.lineTo(0,26);ctx.closePath();ctx.fill();
    ctx.strokeStyle=trim;ctx.lineWidth=1.2;
    for(const y of [11,15,28,31]){
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(50,y+31);ctx.lineTo(100,y);ctx.stroke();
    }
    return;
  }
  if(pattern==="plaid"||pattern==="checker"){
    for(let i=5;i<100;i+=10){
      if(pattern==="plaid"){
        ctx.fillRect(i,0,4,64);
        ctx.fillRect(0,i,100,4);
      }else{
        for(let j=0;j<64;j+=10)if((i+j)%20===5)ctx.fillRect(i,j,10,10);
      }
    }
    ctx.globalAlpha=.6;
    ctx.strokeStyle=trim;
    for(let i=5;i<100;i+=10){ctx.strokeRect(i+1,0,.25,64);ctx.strokeRect(0,i+1,100,.25);}
    ctx.globalAlpha=1;
    return;
  }
  if(pattern==="waves"||pattern==="rainbow"){
    const colors=pattern==="waves"?[accent,trim]:[accent,"#e99972","#f6ca77","#a8dfa1","#9bd7eb","#acacf5"];
    colors.forEach((color,i)=>{
      ctx.strokeStyle=color;ctx.lineWidth=pattern==="waves"?3:4;
      ctx.beginPath();ctx.moveTo(0,48-i*5);ctx.bezierCurveTo(32,63-i*5,52,6-i*5,100,27-i*5);ctx.stroke();
    });
    return;
  }
  if(pattern==="circus"){
    for(let i=-1;i<8;i++){
      ctx.fillStyle=accent;
      ctx.beginPath();ctx.moveTo(i*16,0);ctx.lineTo(i*16+8,0);ctx.lineTo(50+(i*16-46)*1.45,64);ctx.fill();
    }
    ctx.fillStyle="#007782";dot(50,30,17);
    ctx.fillStyle=trim;star(ctx,50,30,14,5);
    return;
  }
  if(pattern==="peaks"){
    ctx.beginPath();ctx.moveTo(0,56);ctx.lineTo(26,18);ctx.lineTo(49,46);ctx.lineTo(73,13);ctx.lineTo(99,56);ctx.fill();
    ctx.fillStyle=trim;
    ctx.beginPath();ctx.moveTo(13,37);ctx.lineTo(26,18);ctx.lineTo(39,34);ctx.lineTo(27,31);ctx.lineTo(22,36);ctx.closePath();
    ctx.moveTo(60,32);ctx.lineTo(73,13);ctx.lineTo(86,34);ctx.lineTo(74,27);ctx.lineTo(68,31);ctx.closePath();ctx.fill();
    return;
  }
  if(pattern==="pennants"){
    ctx.beginPath();ctx.moveTo(0,19);ctx.quadraticCurveTo(48,36,100,16);ctx.stroke();
    for(let x=12;x<92;x+=13){
      const y=27-Math.abs(50-x)*.16;
      ctx.fillStyle=(x%2)?trim:accent;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+9,y);ctx.lineTo(x+5,y+12);ctx.fill();
    }
    return;
  }
  if(pattern==="medal"){
    ctx.fillStyle=trim;dot(50,30,13);
    ctx.fillStyle=accent;dot(50,30,10);
    ctx.fillStyle=item.base;star(ctx,50,30,8,5);
    return;
  }
  for(let y=12;y<=48;y+=18)for(let x=14+(y===30?9:0);x<92;x+=18){
    ctx.fillStyle=accent;
    if(pattern==="flowers"){
      for(let n=0;n<5;n++)dot(x+Math.cos(n*Math.PI*.4)*3,y+Math.sin(n*Math.PI*.4)*3,2.4);
      ctx.fillStyle=trim;dot(x,y,2);
    }else if(pattern==="pretzels"){
      ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(x-3,y-5);
      ctx.bezierCurveTo(x+1,y-4,x+10,y+5,x,y+4);
      ctx.bezierCurveTo(x-10,y+5,x-1,y-4,x+3,y-5);ctx.stroke();
      ctx.fillStyle=trim;dot(x-3,y+2,.7);dot(x+2,y+3,.7);
    }else if(pattern==="leaves"){
      ctx.beginPath();ctx.ellipse(x,y,5,2.4,-.6,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=trim;dot(x+4,y-4,1);
    }else if(pattern==="dots"){
      dot(x,y,3);ctx.fillStyle=trim;dot(x-1,y-1,.8);
    }else{
      ctx.fillStyle=y===30?trim:accent;
      star(ctx,x,y,pattern==="snow"?5:4,pattern==="snow"?6:pattern==="stars"?5:4);
    }
  }
}

function drawCloth(ctx:CanvasRenderingContext2D,item:Blanket) {
  ctx.save();
  ctx.scale(2,2);
  ctx.beginPath();ctx.moveTo(2,8);ctx.quadraticCurveTo(45,-3,98,7);
  ctx.lineTo(91,55);ctx.quadraticCurveTo(44,65,9,60);ctx.closePath();
  ctx.save();ctx.clip();
  const cloth=ctx.createLinearGradient(0,0,0,64);
  cloth.addColorStop(0,item.base);cloth.addColorStop(.54,item.base);cloth.addColorStop(1,item.base+"ad");
  ctx.fillStyle=cloth;ctx.fillRect(0,0,100,64);
  pattern(ctx,item);
  ctx.restore();
  ctx.strokeStyle=item.trim;ctx.lineWidth=3;ctx.stroke();
  ctx.setLineDash([2,2]);ctx.lineWidth=.7;ctx.strokeStyle=item.base;ctx.stroke();
  ctx.restore();
}


const swatches=new Map<string,HTMLCanvasElement>();
export function paintBlanket(ctx:CanvasRenderingContext2D,id:string,x:number,y:number,w:number,h:number) {
  const item=byId.get(id);
  if(!item)return;
  let swatch=swatches.get(id);
  if(!swatch){
    swatch=document.createElement("canvas");
    swatch.width=200;swatch.height=128;
    const brush=swatch.getContext("2d");
    if(!brush)return;
    drawCloth(brush,item);
    swatches.set(id,swatch);
  }
  ctx.drawImage(swatch,x,y,w,h);
}
