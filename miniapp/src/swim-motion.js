import activities from "../../app/yard_activities.json";
const durations=Object.values(activities.levels).map(n=>5.5+n*.5);
const {sin,cos,PI}=Math;
export function motion(tank){
 let key="",start=0;
 return function sample(now){
  const action=tank.dataset.effect,trick=Number(tank.dataset.routine??-1);
  const event=trick+":"+action;
  if(event!==key){start=now;key=event}
  const elapsed=now-start;
  if(trick>=0){
    const duration=durations[trick];
    const f=Math.min(1,elapsed/duration),a=f*PI*2,e=sin(PI*f);
    const x=Math.sin(a*2)*e,y=Math.cos(a*2)*e;
    const spin=a-Math.sin(a);
    const routines=[
     [0,-.22*x,.33*x,0],[.8*x,0,0,.24*y],[0,.44*e,.46*e,0],
     [0,-.54*e,-.76*e,0],[.68*x,.39*y,.34*y,.38*x],[0,Math.abs(.84*x),.47*y,0],
     [.78*x,.33*Math.sin(a*4),.34*y,0],[0,.18*x,0,spin],[.72*x,-.39*y,.57*x,.32*y],
     [.95*x,.75*e,.77*x,0],[.43*y,.65*x,spin,.5*x],[.77*Math.sin(a)*e,.76*Math.sin(2*a)*e,0,spin],
     [.62*x,.34*y,spin*2,spin],[.75*x,.65*y,spin,0],[.78*x,.56*y,spin,spin*2]
    ];

    return routines[trick]
  }
  const f=Math.min(1,elapsed/2.8),a=f*2*PI,e=sin(f*PI),x=sin(2*a)*e,y=cos(2*a)*e;
  switch(action){
    case "feed":return [.21*e,.59*e+.13*x,.42*e+.18*y,0];
    case "drink":return [.11*x,.38*e+.12*y,.16*x,.58*e];
    case "pet":return [.13*x,.31*e,.15*sin(a*3)*e,-.48*e];
    case "wash":return [x*.22,y*.26,.4*x,a-sin(a)];
    case "clean":return [-.62*e,.46*e,.22*x,-.5*e];
    case "play":return [.64*x,Math.abs(y)*.77,.6*y,.18*x];
    case "groom":return [.18*x,-.18*e,.24*x,-.6*e];
    case "checkup":return [0,.16*y,.08*x,-.97*e];
    case "walk":return [.94*sin(a),.31*x,.22*x,PI*(1-cos(a))];
    case "sleep":return [0,-.7*Math.min(1,elapsed)+.06*sin(now),-.15,.05];
    case "wake":return [.22*x,-.5*(1-f)+e*.84,.47*y,.48*x];
    default:return [.49*sin(now*.72),.21*cos(now*1.28),.09*cos(now*1.7),.32*sin(now*.6)]
  }
 }
}
