import {paintBlanket} from "./blankets";
import {clamp,mix,type Point} from "./hoof-rig";

type Bounds={left:number;top:number;right:number;bottom:number};
type Fit=readonly [back:number,front:number,backTop:number,frontTop:number,depth:number];
export type BlanketFit={back:Point;front:Point;depth:number};

// Side panels on unusual silhouettes follow the visible torso below wings, humps or collars.
const calibrated:Partial<Record<string,readonly Fit[]>>={
  pegasus:[
    [.21,.44,.66,.64,.13],[.27,.54,.58,.57,.14],[.31,.59,.46,.47,.17],
    [.31,.59,.44,.45,.17],[.31,.61,.44,.44,.18],[.31,.60,.43,.44,.18],[.31,.60,.43,.44,.18],
  ],
  donkey:[
    [.18,.48,.72,.72,.14],[.25,.58,.64,.63,.15],[.27,.59,.50,.48,.17],
    [.22,.56,.43,.44,.18],[.23,.58,.46,.46,.19],[.24,.59,.44,.45,.19],[.26,.60,.43,.44,.19],
  ],
  camel:[
    [.23,.49,.61,.59,.17],[.27,.58,.54,.56,.18],[.20,.59,.50,.47,.20],
    [.21,.62,.43,.42,.19],[.21,.62,.41,.42,.19],[.19,.63,.39,.39,.22],[.20,.64,.39,.40,.22],
  ],
  secret:[
    [.18,.43,.69,.69,.15],[.23,.51,.54,.56,.17],[.26,.55,.51,.53,.18],
    [.29,.55,.50,.53,.18],[.32,.57,.47,.50,.19],[.33,.57,.46,.48,.20],[.30,.59,.47,.49,.21],
  ],
  skeleton:[
    [.22,.47,.67,.66,.14],[.30,.58,.57,.57,.17],[.34,.62,.49,.46,.19],
    [.38,.65,.43,.43,.19],[.40,.65,.43,.43,.19],[.40,.65,.44,.43,.20],[.39,.65,.43,.42,.20],
  ],
  ghost:[
    [.25,.50,.66,.65,.15],[.26,.57,.58,.58,.16],[.36,.66,.46,.46,.19],
    [.37,.66,.43,.42,.19],[.37,.65,.42,.42,.20],[.37,.65,.42,.43,.20],[.37,.66,.43,.42,.20],
  ],
  wendy:[
    [.15,.48,.59,.61,.22],[.15,.52,.56,.57,.22],[.26,.63,.44,.44,.23],
    [.26,.65,.41,.43,.25],[.28,.64,.41,.42,.27],[.27,.63,.43,.43,.25],[.27,.65,.43,.43,.26],
  ],
  casper:[
    [.18,.47,.61,.62,.22],[.23,.54,.55,.57,.23],[.29,.65,.46,.46,.23],
    [.28,.64,.45,.46,.26],[.30,.63,.44,.46,.27],[.28,.64,.44,.46,.26],[.28,.64,.42,.44,.27],
  ],
};

export function fitBlanket(source:ImageData,bounds:Bounds,stage:number,special?:string):BlanketFit {
  const {left,top,right,bottom}=bounds;
  const width=right-left+1,height=bottom-top+1;
  const toPixel=(x:number,y:number):Point=>[left+width*x,top+height*y];
  const marked=special?calibrated[special]?.[stage]:undefined;
  if(marked){
    const [back,front,backTop,frontTop,depth]=marked;
    return {back:toPixel(back,backTop),front:toPixel(front,frontTop),depth:height*depth};
  }
  const rear=stage===0?.20:stage===1?.25:.27;
  const shoulder=stage===0?.47:stage===1?.56:.63;
  const expectedTop=[.60,.49,.40,.35,.35,.35,.34][stage]??.36;
  const depth=[.16,.19,.22,.23,.24,.24,.24][stage]??.23;
  const solid=(x:number,y:number)=>source.data[(y*source.width+x)*4+3]>=150;
  function upperEdge(at:number) {
    const x=Math.round(left+width*at);
    const start=top+Math.round(height*(expectedTop+depth*.46));
    const limit=top+Math.round(height*(expectedTop-.10));
    const bodyRow=(y:number)=>[-1,0,1].every(offset=>solid(x+offset,y));
    // Follow the connected back from the interior, rather than measuring the highest
    // pixel in a column where a mane or a raised tail can cross the body.
    let y=start;
    while(y<top+height*(expectedTop+.13)&&!bodyRow(y))y++;
    if(!bodyRow(y))return expectedTop+.06;
    while(y>limit&&bodyRow(y-1))y--;
    return clamp((y-top)/height+.028,expectedTop-.055,expectedTop+.085);
  }
  const backY=upperEdge(rear+.045);
  const frontY=clamp(upperEdge(shoulder-.05),backY-.085,backY+.085);
  const clearance=[.23,.36,.50,.64,.77].map(fraction=>{
    const [x,y]=toPixel(mix(rear,shoulder,fraction),mix(backY,frontY,fraction));
    const column=Math.round(x),start=Math.ceil(y);
    let edge=start+Math.floor(height*.055);
    const limit=start+height*depth;
    while(edge<limit&&solid(column,edge))edge++;
    return (edge-y)/height;
  }).sort((a,b)=>a-b);
  // Keep the hem over the rib cage when the frame has a very narrow belly.
  const fittedDepth=clamp(clearance[1]-.012,depth*.68,depth);
  return {back:toPixel(rear,backY),front:toPixel(shoulder,frontY),depth:height*fittedDepth};
}

export function paintFittedBlanket(ctx:CanvasRenderingContext2D,id:string,fit:BlanketFit) {
  const {back:[x,y],front:[endX,endY],depth}=fit;
  const width=endX-x;
  ctx.save();
  ctx.transform(1,(endY-y)/width,0,1,x,y);
  paintBlanket(ctx,id,0,0,width,depth);
  ctx.restore();
}
