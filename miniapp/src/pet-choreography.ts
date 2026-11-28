import {ease} from "./hoof-rig";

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
  nod:[[0,0,0,0],[155,-5,-.2,0],[315,13,1,1],[485,-3,.2,-1],[700,0,0,0]],
  pet:[[0,0,0,0],[170,-3,0,0],[430,-8,1,4],[940,-5,.5,1],[1250,0,0,0]],
  scratch:[[0,0,0,0],[240,5,0,0],[510,12,1,4],[1040,8,.6,4],[1480,0,0,0]],
  content:[[0,0,0,0],[240,4,.5,1],[620,8,1.5,3],[1350,4,.6,1],[1700,0,0,0]],
  bashful:[[0,0,0,0],[170,-4,-.3,-3],[400,10,1,-5],[790,5,.7,-1],[1200,0,0,0]],
  impatient:[[0,0,0,0],[145,-5,-.4,5],[390,6,1,-4],[720,-6,-.7,6],[1050,0,0,0]],
  drowsy:[[0,0,0,0],[350,3,.4,0],[820,12,1.3,-1],[1140,-8,-.6,2],[1590,5,.5,0],[1850,0,0,0]],
  proud:[[0,0,0,0],[170,3,.8,-3],[510,-11,-1.2,7],[1130,-8,-.6,5],[1640,0,0,0]],
  eager:[[0,0,0,0],[140,4,.9,-3],[335,-10,-1.6,7],[560,-1,.6,-2],[930,-6,-1,4],[1290,0,0,0]],
};
type Posture=readonly [at:number,lean:number,reach:number,drop:number,ear:number,wing:number];
const poses:Record<string,readonly Posture[]> = {
  sniff:[[0,0,0,0,0,0],[110,-2,-1,-.5,-4,0],[390,3,7,1.2,6,0],[735,1,3,.4,2,0],[1150,0,0,0,0,0]],
  nuzzle:[[0,0,0,0,0,0],[115,-1,-2,0,-3,0],[400,2,5,1.2,-4,0],[920,0,1,.3,1,0],[1250,0,0,0,0,0]],
  paw:[[0,0,0,0,0,0],[130,-3,-1,1,6,0],[290,-2,1,.5,2,0],[630,0,0,0,0,0]],
  stretch:[[0,0,0,0,0,0],[260,2,8,1,-3,0],[700,5,10,3,-5,0],[1450,0,0,0,0,0]],
  startle:[[0,0,0,0,0,0],[75,-4,-6,-1,9,4],[235,-2,-4,1,5,-3],[730,0,0,0,0,0]],
  victory:[[0,0,0,0,0,0],[140,2,3,2,-3,-2],[340,-4,-5,-3,7,9],[560,-1,-2,2,3,-2],[1120,0,0,0,0,0]],
  shake:[[0,0,0,0,0,0],[120,-1,0,0,-3,0],[280,1,-2,1,6,-3],[490,-1,2,0,-6,6],[760,0,0,0,0,0]],
  perk:[[0,0,0,0,0,0],[135,-1,-3,0,8,1],[520,0,-2,0,4,0],[990,0,0,0,0,0]],
  graze:[[0,0,0,0,0,0],[320,2,9,1,-4,0],[930,2,9,1,-2,0],[1650,0,0,0,0,0]],
  drink:[[0,0,0,0,0,0],[345,2,10,2,-4,0],[1100,2,8,1,-3,0],[1700,0,0,0,0,0]],
  yawn:[[0,0,0,0,0,0],[275,-1,-1,0,-3,0],[710,-3,-5,-1.5,-7,0],[1230,-1,-1,0,-2,0],[1550,0,0,0,0,0]],
  scratch:[[0,0,0,0,0,0],[220,-3,4,.5,-2,0],[495,-3,8,1,-5,0],[1080,-1,5,.4,-2,0],[1490,0,0,0,0,0]],
  roll:[[0,0,0,0,0,0],[280,7,8,1,-2,0],[620,14,5,4,-7,-5],[920,-8,-5,3,3,-2],[1230,9,3,3,-3,-4],[1550,-3,-1,1,2,2],[1820,0,0,0,0,0]],
  poop:[[0,0,0,0,0,0],[340,-2,1,2,3,0],[820,-3,0,3,1,0],[1350,-1,-1,1,0,0],[1800,0,0,0,0,0]],
  clean:[[0,0,0,0,0,0],[220,-2,-5,0,5,0],[540,1,0,1,2,0],[1000,0,0,0,0,0]],
  bashful:[[0,0,0,0,0,0],[300,-2,2,1,-9,0],[660,-2,3,0,-4,0],[1150,0,0,0,0,0]],
  impatient:[[0,0,0,0,0,0],[285,-3,1,.6,-10,0],[760,1,-2,-.5,-7,0],[1220,0,0,0,0,0]],
  drowsy:[[0,0,0,0,0,0],[650,3,6,1,-8,0],[1130,-2,-3,0,5,0],[1760,0,0,0,0,0]],
  proud:[[0,0,0,0,0,0],[490,-3,-6,-.6,8,4],[1200,-2,-2,0,3,1],[1600,0,0,0,0,0]],
  eager:[[0,0,0,0,0,0],[170,2,2,1,4,0],[340,-4,-4,-1,10,3],[1150,0,0,0,0,0]],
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
  let lean=0,reach=0,drop=0,ear=0,wing=0,flight=0;
  const posture=poses[action];
  if(posture&&time<posture[posture.length-1][0]){
    const index=posture.findIndex(([at])=>at>time);
    const from=posture[index-1],to=posture[index];
    const t=(time-from[0])/(to[0]-from[0]);
    const weight=t*t*(3-2*t);
    lean=linear(from[1],to[1],weight);
    reach=linear(from[2],to[2],weight);
    drop=linear(from[3],to[3],weight);
    ear=linear(from[4],to[4],weight);
    wing=linear(from[5],to[5],weight);
  }
  const crouch=action==="roll"?ease(160,650,time)*(1-ease(1210,1740,time)):0;
  if(crouch>0)tail+=crouch*Math.sin(phase*1.8)*7;
  if(action==="poop")tail-=ease(130,510,time)*(1-ease(1230,1740,time))*17;
  if(action==="look"||action==="rest"||action==="nap")body+=Math.sin(phase)*.48;
  if(stride>4&&action!=="paw"&&action!=="roll"&&action!=="scratch"&&action!=="impatient"){
    const fast=action==="gallop"||action==="play";
    const weight=(age<=1?.78:age>=5?1.22:1)*stride*.115;
    body+=weight*(.25+.6*Math.cos(phase*(fast?1:2)));
    head+=weight*Math.sin(phase-.7);
    lean+=weight*(fast?2.1:.8)*Math.sin(phase-.5);
    if(fast){
      const turns=phase/(Math.PI*2);
      const cycle=turns-Math.floor(turns);
      const suspended=Math.max(0,(cycle-.76)/.24);
      flight=-stride*(age<2?.22:.35)*Math.sin(Math.PI*suspended)**2;
      lean+=1.8*Math.sin(phase+.74);
    }
  }
  return {head,body,tail,lean,reach,drop,ear,wing,flight,crouch};
}
