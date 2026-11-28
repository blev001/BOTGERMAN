type Bounds={left:number;top:number;right:number;bottom:number};
type Outline={front:number;ridge:number;jaw:number;top:number};
type Eye={x:number;y:number;r:number;lid:string};
export type PetFace={eye:Eye|null;mouth:{x:number;y:number;width:number;height:number;tone:string}|null;special?:string};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

export function measureHead(source:ImageData,bounds:Bounds,stage:number,special?:string):Outline {
  const {left,top,right,bottom}=bounds,w=right-left+1,h=bottom-top+1;
  const young=Math.max(0,1-stage/4);
  const start=Math.round(top+h*(special==="secret"?.13:.19));
  const end=Math.round(top+h*(special==="secret"?.49:special==="camel"?.54:.56+young*.16));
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
  const prior=h*(special==="secret"?.26:special==="camel"?.31:.34+young*.13)+top;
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
  return {eye,mouth,special};
}
export function paintFace(ctx:CanvasRenderingContext2D,face:PetFace,action:string,phase:number,elapsed:number){
  const {eye,mouth,special}=face;
  const nap=action==="nap",sad=action==="sad"||action==="worry";
  const happy=["pet","nuzzle","happy","groom","victory","giggle"].includes(action);
  const peek=["sniff","perk","look","curious","call","startle"].includes(action);
  const blinkTime=action==="blink"?elapsed:(elapsed+420)%3450-155;
  const blink=clamp(1-Math.abs(blinkTime-105)/105,0,1);
  const smiling=happy?clamp((Math.sin(phase*.72)-.17)*2.8,0,1):0;
  const closure=nap?1:Math.max(blink,smiling);
  if(eye&&(closure>0||sad||peek)){
    const {x,y,r,lid}=eye;
    ctx.save();
    ctx.translate(x,y);
    if(closure>0){
      ctx.fillStyle=lid;ctx.globalAlpha=.93;
      ctx.beginPath();ctx.ellipse(0,-r*.77*(1-closure),r*1.13,r*.88*closure,-.14,0,Math.PI*2);ctx.fill();
      if(closure>.6){
        ctx.globalAlpha=clamp((closure-.6)/.4,0,1);
        ctx.strokeStyle=special==="skeleton"?"#60564d":"#382833";
        ctx.lineWidth=Math.max(.65,r*.22);ctx.beginPath();
        ctx.moveTo(-r*.8,-r*.1);ctx.quadraticCurveTo(0,(happy?-1:1)*r*.57,r*.83,-r*.18);ctx.stroke();
      }
    }else if(sad){
      ctx.strokeStyle="#3d3442";ctx.lineWidth=Math.max(.65,r*.23);ctx.beginPath();
      ctx.moveTo(-r*.9,-r*.85);ctx.quadraticCurveTo(0,-r*.9,r*.88,-r*1.31);ctx.stroke();
    }else{
      ctx.fillStyle="#fff9ed";ctx.globalAlpha=.74;
      ctx.beginPath();ctx.ellipse(clamp(Math.sin(phase*.83)*r*.52,-r*.6,r*.6),-r*.46,Math.max(.55,r*.22),Math.max(.42,r*.18),0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  if(!mouth)return;
  const chewing=["eat","drink","graze","lick","sniff","talk","yawn","giggle","startle"].includes(action);
  if(!chewing&&!happy&&!sad)return;
  const {x,y,width,height,tone}=mouth;
  const bite=(1+Math.sin(phase*1.6))/2;
  ctx.save();
  ctx.fillStyle=tone;ctx.strokeStyle=tone;ctx.lineWidth=.72;
  if(chewing){
    let open=bite*height,stretch=1,shift=0,baseline=0;
    if(action==="yawn"){
      open=Math.pow(Math.sin(Math.min(elapsed,1550)/1550*Math.PI),1.35)*height*2.2;
      stretch=.81;baseline=open*.36;
    }else if(action==="talk"){
      open=height*(.21+.92*bite*(.7+.3*Math.sin(phase*.61)));
      stretch=.8+.33*(1-bite);
    }else if(action==="sniff"){
      open=height*(.22+bite*.27);
      stretch=.33;shift=width*.23;baseline=-height*.65;
    }else if(action==="drink"){
      open=height*(.3+.55*bite);
      shift=width*.14;stretch=.76;
    }else if(action==="graze"||action==="eat"){
      shift=Math.sin(phase*1.6-.66)*width*.14;
      baseline=height*.22;
    }
    ctx.beginPath();ctx.ellipse(x-width*.33+shift,y+baseline,width*.55*stretch,Math.max(.28,open),.18,0,Math.PI*2);ctx.fill();
    if(action==="lick"){
      const flick=clamp(Math.sin(Math.min(elapsed,570)/570*Math.PI)-.2,0,1);
      if(flick){
        ctx.fillStyle="#c47287";ctx.globalAlpha=flick;
        ctx.beginPath();ctx.ellipse(x-width*.11,y+height*.35,width*.34*flick,height*.52,-.38,0,Math.PI*2);ctx.fill();
      }
    }
  }else{
    const lift=happy?1.1:-.8;
    ctx.beginPath();ctx.moveTo(x-width,y-.4);ctx.quadraticCurveTo(x-width*.45,y+lift,x,y-1);ctx.stroke();
  }
  ctx.restore();
}
