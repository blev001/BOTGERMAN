type Beat=readonly [time:number,head:number,body:number,tail:number];
const takes:Record<string,readonly Beat[]> = {
  look:[[0,0,0,0],[190,1,0,0],[550,-4,.5,2],[1100,0,0,0]],
  sniff:[[0,0,0,0],[95,-3,-.4,-3],[250,6,.8,2],[430,10,1.2,4],[780,2,.25,0],[1150,0,0,0]],
  nuzzle:[[0,0,0,0],[110,-4,-.5,-3],[300,7,1,5],[650,8,.7,2],[1050,0,0,0]],
  startle:[[0,0,0,0],[65,-9,-2,7],[185,-13,1,12],[460,-3,.75,3],[820,0,0,0]],
  yawn:[[0,0,0,0],[230,3,1,0],[660,-9,.1,2],[1050,-8,0,2],[1500,0,0,0]],
  giggle:[[0,0,0,0],[125,-5,-.4,3],[270,1,1,6],[440,-3,.3,5],[770,0,0,0]],
  sad:[[0,0,0,0],[180,-2,0,-1],[520,8,1.7,-4],[1080,6,1.3,-2],[2000,1,0,0]],
  worry:[[0,0,0,0],[170,-2,0,-1],[470,5,.75,2],[940,2,.25,1],[1500,0,0,0]],
  victory:[[0,0,0,0],[115,6,1.8,-6],[320,-8,-1.5,8],[490,-5,1.2,12],[660,-6,-.5,5],[1130,0,0,0]],
  eat:[[0,0,0,0],[125,-3,0,-1],[370,11,1,3],[730,2,.4,1],[1110,0,0,0]],
  groom:[[0,0,0,0],[185,-2,-.3,-2],[420,-7,.9,4],[790,-3,.3,2],[1210,0,0,0]],
};
const linear=(a:number,b:number,t:number)=>a+(b-a)*t;

export function petTake(action:string,age:number,elapsed:number,phase:number,stride:number){
  const beats=takes[action];
  const time=elapsed*(age<=1?1.13:age===6?.88:1);
  let head=0,body=0,tail=0;
  if(beats&&time<beats[beats.length-1][0]){
    const index=beats.findIndex(([at])=>at>time);
    const from=beats[index-1],to=beats[index];
    const t=(time-from[0])/(to[0]-from[0]);
    const ease=t*t*(3-2*t);
    head=linear(from[1],to[1],ease);body=linear(from[2],to[2],ease);tail=linear(from[3],to[3],ease);
  }
  if(stride>4){
    const weight=(age<=1?.78:age>=5?1.22:1)*stride*.115;
    body+=weight*(.56+.42*Math.cos(phase*2));
    head+=weight*Math.sin(phase-.7);
  }
  return {head,body,tail};
}
