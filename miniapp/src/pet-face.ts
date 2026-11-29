import {isCat} from "./catalog";

type Bounds={left:number;top:number;right:number;bottom:number};
type Outline={front:number;ridge:number;jaw:number;top:number};
type Eye={x:number;y:number;r:number;lid:string};
export type PetFace={eye:Eye|null;mouth:{x:number;y:number;width:number;height:number;tone:string}|null;special?:string};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

export function measureHead(source:ImageData,bounds:Bounds,stage:number,special?:string):Outline {
  const {left,top,right,bottom}=bounds,w=right-left+1,h=bottom-top+1;
  const young=Math.max(0,1-stage/4);
  const cat=isCat(special);
  const start=Math.round(top+h*(special==="secret"?.13:.19));
  const end=Math.round(top+h*(special==="secret"?.49:special==="elephant"?.42:special==="camel"?.54:cat?.65:.56+young*.16));
  const rowEdge=(y:number)=>{
    for(let x=right;x>=left+w*.57;x--){
      const i=(y*source.width+x)*4;
      const data=source.data;
      if(data[i+3]>=(special==="ghost"?155:140)&&
        (special!=="ghost"||data[i+2]-data[i]>=35))return x;
    }
    return -1;
  };
  const silhouette=Array.from({length:end-start+1},(_,i)=>rowEdge(start+i));
  const prior=h*(special==="secret"?.26:special==="camel"?.31:cat?.42+.05*young:.34+young*.13)+top;
  let score=-Infinity,nose=0;
  for(let i=0;i<silhouette.length;i++){
    const x=silhouette[i];
    const value=(x+Math.max(x-w*.1,silhouette[i-1]??x)+Math.max(x-w*.1,silhouette[i+1]??x))/3
      -Math.abs(start+i-prior)*.32;
    if(x>=0&&value>score){score=value;nose=i;}
  }
  if(score===-Infinity)return {front:right,ridge:prior,jaw:prior+h*.08,top:start};
  const edge=silhouette[nose]-Math.max(3,w*(.11+young*.027));
  let first=nose,last=nose;
  while(first>0&&silhouette[first-1]>=edge)first--;
  while(last+1<silhouette.length&&silhouette[last+1]>=edge)last++;
  return {front:silhouette[nose],ridge:start+nose,jaw:start+last,top:start+first};
}

export function locateFace(source:ImageData,bounds:Bounds,outline:Outline,special?:string):PetFace{
  const {left,top,right,bottom}=bounds,w=right-left+1,h=bottom-top+1;
  const sample=(x:number,y:number)=>{
    const i=(Math.round(y)*source.width+Math.round(x))*4;
    const [r,g,b,a]=source.data.subarray(i,i+4);
    return {r,g,b,a,light:(r+g+b)/3};
  };
  const eyeTop=top+h*(special==="secret"?.08:.14);
  const eyeBottom=clamp(outline.ridge+h*.025,top+h*.29,top+h*.58);
  const expectedEyeY=clamp(outline.top+h*.033,eyeTop,eyeBottom);
  let eye:Eye|null=null,best=-Infinity;
  const rad=Math.max(1,Math.round(w*.032));
  for(let y=Math.ceil(eyeTop);y<=eyeBottom;y++){
    for(let x=Math.ceil(left+w*.66);x<=left+w*.91;x++){
      const center=sample(x,y);
      if(center.a<120)continue;
      const ring=[sample(x-rad-1,y),sample(x+rad+1,y),sample(x,y-rad-1),sample(x,y+rad+1)];
      const solid=ring.filter(value=>value.a>=120);
      if(solid.length<3)continue;
      const background=solid.reduce((sum,value)=>sum+value.light,0)/solid.length;
      const prior=12*Math.abs((x-left)/w-.80)+35*Math.abs(y-expectedEyeY)/h;
      const score=background-center.light-prior;
      if(score<=best||score<17)continue;
      best=score;
      const cover=solid.reduce((first,second)=>second.light>first.light?second:first);
      eye={x,y,r:Math.max(1.6,Math.min(5.7,w*.04)),lid:`rgb(${cover.r} ${cover.g} ${cover.b})`};
    }
  }
  const muzzleDepth=Math.max(3,outline.jaw-outline.top);
  const mouthY=clamp(outline.jaw-muzzleDepth*.24,top+2,bottom-2);
  const mouthAt=(x:number,y:number,value:ReturnType<typeof sample>)=>({
    x,y,width:Math.max(2.5,w*(special==="secret"?.034:.052)),height:clamp(muzzleDepth*.13,1,h*.032),
    tone:`rgb(${Math.round(value.r*.42)} ${Math.round(value.g*.42)} ${Math.round(value.b*.42)})`,
  });
  let mouth:PetFace["mouth"]=null;
  for(let y=Math.round(mouthY);y>=Math.max(outline.top,mouthY-h*.09)&&!mouth;y--){
    for(let x=Math.round(outline.front-1);x>=Math.max(left+w*.63,outline.front-w*.20);x--){
      const value=sample(x,y);
      if(value.a<140||sample(x-1,y+1).a<100)continue;
      if(eye&&Math.hypot(x-eye.x,y-eye.y)<eye.r*1.35)continue;
      mouth=mouthAt(x,y,value);
      break;
    }
  }
  if(!mouth){
    const y=Math.round(outline.ridge);
    for(let x=outline.front-1;x>=outline.front-w*.14;x--){
      const value=sample(x,y);
      if(value.a>=140){mouth=mouthAt(x,y,value);break;}
    }
  }
  return {eye,mouth:special==="elephant"?null:mouth,special};
}
type Expression={lid:number;curve:number;brow:number;gaze:number;shine:number;cheek?:number};
const expressions:Record<string,Expression>={
  look:{lid:0,curve:.15,brow:0,gaze:.45,shine:.44},
  curious:{lid:0,curve:-.2,brow:.74,gaze:.81,shine:.73},
  happy:{lid:.49,curve:-.76,brow:.54,gaze:.24,shine:.80},
  content:{lid:.67,curve:-.9,brow:.13,gaze:.13,shine:.31},
  bashful:{lid:.28,curve:-.32,brow:-.38,gaze:-.72,shine:.39,cheek:.26},
  impatient:{lid:.32,curve:.15,brow:-.93,gaze:.63,shine:.32},
  drowsy:{lid:.77,curve:.27,brow:-.21,gaze:-.21,shine:.17},
  proud:{lid:.25,curve:-.54,brow:.81,gaze:.44,shine:.71},
  eager:{lid:0,curve:-.21,brow:.86,gaze:.85,shine:.90},
  sad:{lid:.43,curve:.38,brow:-.62,gaze:-.36,shine:.23,cheek:.08},
  worry:{lid:.13,curve:.56,brow:-.78,gaze:-.63,shine:.36},
  startle:{lid:0,curve:.12,brow:1,gaze:.25,shine:1},
  giggle:{lid:.61,curve:-.84,brow:.66,gaze:.12,shine:.61,cheek:.14},
};
const calm:Expression={lid:0,curve:.24,brow:0,gaze:.24,shine:.18};
export function paintFace(ctx:CanvasRenderingContext2D,face:PetFace,action:string,phase:number,elapsed:number,stage:number){
  const {eye,mouth,special}=face;
  const expression=expressions[action]??(["pet","nuzzle","groom","victory"].includes(action)?expressions.happy:calm);
  const timing=elapsed*(stage===0?1.11:stage>=5?.92:1);
  const pulse=Math.sin(phase*.92-.3);
  const nap=action==="nap";
  const blinkCycle=stage<2?2860:3450;
  const blinkTime=action==="blink"?timing:(timing+510)%blinkCycle-220;
  const blinkSpan=stage<2?94:108;
  const blink=clamp(1-Math.abs(blinkTime-blinkSpan)/blinkSpan,0,1);
  const wake=action==="drowsy"?1-.78*Math.exp(-Math.pow((timing-1150)/180,2)):1;
  const closure=nap?1:Math.max(blink,clamp((expression.lid+pulse*expression.lid*.28)*wake,0,1));
  if(eye){
    const {x,y,r,lid}=eye;
    const pigment=special==="skeleton"?"#60564d":"#382833";
    ctx.save();ctx.translate(x,y);
    if(expression.cheek){
      ctx.globalAlpha=expression.cheek*(.77+.19*pulse);ctx.fillStyle="#d9856d";
      ctx.beginPath();ctx.ellipse(-r*.82,r*.78,r*.64,r*.28,-.17,0,Math.PI*2);ctx.fill();
    }
    if(closure>.06){
      ctx.fillStyle=lid;ctx.globalAlpha=.90;
      ctx.beginPath();ctx.ellipse(0,-r*.67*(1-closure),r*1.1,r*.88*closure,-.14,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=clamp((closure-.15)/.66,0,1)*(nap?1:.72);
      ctx.strokeStyle=pigment;ctx.lineWidth=Math.max(.6,r*.18);ctx.beginPath();
      ctx.moveTo(-r*.8,-r*.13);
      ctx.quadraticCurveTo(0,r*(expression.curve*.55+.18),r*.83,-r*.16);
      ctx.stroke();
    }
    if(!nap&&Math.abs(expression.brow)>.12){
      const settle=1-Math.exp(-timing/155);
      const brow=expression.brow*settle*(.84+.16*pulse);
      const height=(-1.05-Math.max(0,brow)*.34)*r;
      ctx.strokeStyle=pigment;ctx.globalAlpha=.36+Math.abs(brow)*.34;
      ctx.lineWidth=Math.max(.6,r*.18);ctx.beginPath();ctx.moveTo(-r*.82,height-brow*r*.17);
      ctx.quadraticCurveTo(0,height-r*(.2+Math.max(0,brow)*.21),r*.82,height+brow*r*.19);ctx.stroke();
    }
    if(!nap&&closure<.57){
      const gaze=clamp(expression.gaze*(.65+.35*pulse)+Math.sin(phase*.39)*.18,-.67,.67);
      const glint=Math.max(.42,r*(.15+expression.shine*.115));
      ctx.globalAlpha=(1-closure)*expression.shine*.8;ctx.fillStyle="#fff9ed";
      ctx.beginPath();ctx.ellipse(gaze*r,-r*.42,glint,glint*.84,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  // Keep the original lip through head gestures and feeding. Older stages get a
  // localized accent only when the action specifically calls for an open mouth.
  if(!mouth||stage===0||!["talk","yawn","lick"].includes(action))return;
  const {x,y,width,height,tone}=mouth;
  const bite=(1+Math.sin(phase*1.6))/2;
  ctx.save();
  ctx.fillStyle=tone;
  const open=action==="yawn"?Math.sin(Math.min(timing,1550)/1550*Math.PI)*height*1.6:height*(.25+.65*bite);
  ctx.globalAlpha=.78;
  ctx.beginPath();ctx.ellipse(x-width*.38,y+open*.18,width*.43,Math.max(.27,open),.18,0,Math.PI*2);ctx.fill();
  if(action==="lick"){
    const flick=clamp(Math.sin(Math.min(elapsed,570)/570*Math.PI)-.2,0,1);
    if(flick){
      ctx.fillStyle="#c47287";ctx.globalAlpha=flick;
      ctx.beginPath();ctx.ellipse(x-width*.11,y+height*.35,width*.34*flick,height*.52,-.38,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}
