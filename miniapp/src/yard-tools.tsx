import {useEffect,useRef,type CSSProperties} from "react";
import type {Dropping} from "./game-client";
import {FoodArt} from "./egg-visual";

export function Sweep({piles,depth}:{piles:Dropping[];depth:boolean}){
  const broom=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=broom.current;
    if(!node||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const pass=node.animate(piles.flatMap(({x})=>[
      {left:x-7+"%",rotate:"32deg",translate:"-50% -106%"},
      {left:x+"%",rotate:"15deg",translate:"-50% -94%"},
      {left:x+8+"%",rotate:"-12deg",translate:"-50% -98%"},
    ]),{duration:1950,easing:"linear",fill:"forwards"});
    return ()=>pass.cancel();
  },[piles]);
  return <div className="sweep-pass" aria-hidden="true">
    {piles.map(({id,x},i)=><span className="sweep-pile" key={id} style={{left:x+"%",animationDelay:1950*(3*i+1)/(3*piles.length-1)+"ms"}}>
      {depth?<FoodArt name="pile"/>:<span className="manure-spot"><i/><i/><i/></span>}
    </span>)}
    <div className="sweep-broom" ref={broom}>
      {depth?<FoodArt name="broom"/>:<svg viewBox="0 0 56 116" fill="none" strokeLinecap="round">
        <path d="M28 6V85" stroke="#74361f" strokeWidth="9"/><path d="M27 5V83" stroke="#eda553" strokeWidth="4"/>
        <path d="M18 72Q28 64 38 72L52 108Q29 118 4 108Z" fill="#ffca4c" stroke="#9e5319" strokeWidth="3"/>
        {[0,1,2,3,4].map(i=><path key={i} d={`M${21+i*3.5} 80L${10+i*9} 108`} stroke={i%2?"#fff0a1":"#d98027"} strokeWidth="3"/>)}
        <path d="M17 76H39M15 82H41" stroke="#c92d54" strokeWidth="5"/>
      </svg>}
    </div>
  </div>;
}

const props:Record<string,string>={wash:"🧽",pet:"🖐️",checkup:"🩺",groom:"🪮",call:"📣",wake:"☀️",sleep:"🌙"};
export function YardTool({effect,depth}:{effect:string;depth:boolean}){
  if(!props[effect])return null;
  return <div className="yard-tool" data-tool={effect} aria-hidden="true">
    <span>{depth&&effect==="groom"?<FoodArt name="brush"/>:props[effect]}</span>
    {effect==="wash"&&Array.from({length:12},(_,i)=><i key={i} style={{"--i":i} as CSSProperties}/>)}
  </div>;
}
