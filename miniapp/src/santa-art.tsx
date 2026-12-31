// The origin is the centre of the fur brim, in sprite coordinates.
export function paintSantaHat(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,angle=0){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle-.12);
  ctx.scale(width/100,width/100);
  function velvet(path:string,fill:string|CanvasGradient,outline?:string){
    const shape=new Path2D(path);
    ctx.fillStyle=fill;
    ctx.fill(shape);
    if(outline){
      ctx.lineWidth=1.6;
      ctx.strokeStyle=outline;
      ctx.stroke(shape);
    }
  }
  const red=ctx.createLinearGradient(-18,-58,7,-4);
  red.addColorStop(0,"#ff6450");
  red.addColorStop(.4,"#ec1929");
  red.addColorStop(1,"#920c29");
  velvet("M-43 0 L-62 -25 Q-66 -41 -40 -56 C-4 -80 35 -46 44 -1Z",red,"#802033");
  velvet("M-62 -25 C-52 -44 -33 -52 -12 -48 Q-45 -43 -43 -9Z","#a00a23");
  velvet("M-8 -50 Q17 -46 29 -20 Q6 -40 -8 -50","#ff8d71");
  const fur=ctx.createLinearGradient(0,-14,0,10);
  fur.addColorStop(0,"#fff");
  fur.addColorStop(.56,"#fff8e9");
  fur.addColorStop(1,"#d7c5c6");
  velvet("M-48 1 Q-53 -11 -40 -13 C-23 -20 16 -20 39 -13 Q53 -11 49 1 Q48 12 35 8 Q27 11 19 6 Q7 9 0 5 Q-11 9 -20 6 Q-31 12 -38 8 Q-46 12 -48 1",fur,"#aa7263");
  const pom=ctx.createRadialGradient(-64,-30,2,-59,-24,17);
  pom.addColorStop(0,"#fff");
  pom.addColorStop(.6,"#fff7dd");
  pom.addColorStop(1,"#d1afae");
  velvet("M-74 -23 Q-79 -33 -69 -35 Q-66 -44 -57 -40 Q-48 -42 -46 -34 Q-37 -29 -43 -21 Q-42 -12 -51 -12 Q-58 -5 -65 -11 Q-75 -10 -74 -23",pom,"#aa7263");
  ctx.restore();
}

export function SantaHatPreview(){
  return <canvas aria-hidden="true" width={280} height={180} style={{width:"100%",height:"100%",objectFit:"contain"}}
    ref={canvas=>{
      const ctx=canvas?.getContext("2d");
      if(ctx){
        ctx.clearRect(0,0,280,180);
        paintSantaHat(ctx,166,135,202);
      }
    }}/>;
}
