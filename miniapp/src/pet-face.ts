type Bounds={left:number;top:number;right:number;bottom:number};
type Eye={x:number;y:number;r:number;lid:string};
export type PetFace={eye:Eye|null;mouth:{x:number;y:number;width:number;height:number;tone:string}|null;special?:string};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

export function locateFace(source:ImageData,bounds:Bounds,special?:string):PetFace{
  const {left,top,right,bottom}=bounds,w=right-left+1,h=bottom-top+1;
  const sample=(x:number,y:number)=>{
    const i=(Math.round(y)*source.width+Math.round(x))*4;
    const [r,g,b,a]=source.data.subarray(i,i+4);
    return {r,g,b,a,light:(r+g+b)/3};
  };
  const eyeRange=special==="secret"?[.08,.25]:[.15,.39];
  let eye:Eye|null=null,best=-Infinity;
  const rad=Math.max(1,Math.round(w*.032));
  for(let y=Math.ceil(top+h*eyeRange[0]);y<=top+h*eyeRange[1];y++){
    for(let x=Math.ceil(left+w*.66);x<=left+w*.91;x++){
      const center=sample(x,y);
      if(center.a<120)continue;
      const ring=[sample(x-rad-1,y),sample(x+rad+1,y),sample(x,y-rad-1),sample(x,y+rad+1)];
      const solid=ring.filter(value=>value.a>=120);
      if(solid.length<3)continue;
      const background=solid.reduce((sum,value)=>sum+value.light,0)/solid.length;
      const prior=12*Math.abs((x-left)/w-.80)+15*Math.abs((y-top)/h-.25);
      const score=background-center.light-prior;
      if(score<=best||score<17)continue;
      best=score;
      const cover=solid.reduce((first,second)=>second.light>first.light?second:first);
      eye={x,y,r:Math.max(1.6,Math.min(5.7,w*.04)),lid:`rgb(${cover.r} ${cover.g} ${cover.b})`};
    }
  }
  const mouthY=special==="secret"?.283:special==="camel"?.31:.36;
  let mouth:PetFace["mouth"]=null;
  for(let y=Math.round(top+h*mouthY);y>=top+h*.21&&!mouth;y--){
    for(let x=Math.round(right-w*.055);x>=left+w*.72;x--){
      const value=sample(x,y);
      if(value.a<140||sample(x-1,y+1).a<100)continue;
      if(eye&&Math.hypot(x-eye.x,y-eye.y)<eye.r*2.5)continue;
      mouth={x,y,width:Math.max(2.5,w*(special==="secret"?.034:.052)),height:Math.max(1,h*.024),tone:`rgb(${Math.round(value.r*.42)} ${Math.round(value.g*.42)} ${Math.round(value.b*.42)})`};
      break;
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
