// Vector originals for the eight-cell sprite atlases. Coordinates are local to one 256 px frame.
import {growth} from "./src/fish-growth";
export function illustrate(c,spec,id,stage){
 const g=growth(stage);
 const {color:coat,accent:a,shape}=spec,t=stage/6,ink="#302336",milk="#fff4dd";
 function mix(hex,to,p){
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),b=rgb(to);
  return "#"+rgb(hex).map((v,i)=>Math.round(v+(b[i]-v)*p).toString(16).padStart(2,"0")).join("")
 }
 const dark=mix(coat,"#241333",.64),edge=mix(a,"#2c1038",.6);
 function glaze(v,y=-45,h=90){
  const g=c.createLinearGradient(-12,y,10,y+h);
  [mix(v,milk,.54),v,mix(v,"#331139",.34),mix(v,milk,.22)].forEach((col,i)=>g.addColorStop([0,.36,.83,1][i],col));
  return g
 }
 function paint(path,fill,line=dark,w=1.55){
  if(fill){c.fillStyle=fill;c.fill(path)}
  if(fill&&line){
   c.save();c.clip(path);
   const sheen=c.createRadialGradient(34,-27,1,25,-20,106);
   sheen.addColorStop(0,"#fff9d34a");sheen.addColorStop(.54,"#ffffff00");sheen.addColorStop(1,"#390c3852");
   c.fillStyle=sheen;c.fill(path);c.shadowBlur=15;c.shadowColor="#310b39b3";c.strokeStyle=line;c.lineWidth=.9;c.stroke(path);c.restore();
  }
  if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke(path)}
 }
 const p=(d,...args)=>paint(new Path2D(d),...args);
 function oval(x,y,w,h,fill,line=null,r=0,sw=1.45){
  const f=new Path2D();f.ellipse(x,y,w,h,r,0,Math.PI*2);paint(f,fill,line,sw)
 }
 function local(x,y,s,r,fn,sy=s){
  c.save();c.translate(x,y);c.rotate(r);c.scale(s,sy);fn();c.restore()
 }
 function face(x,y,s){
  local(x,y,s*(.92+.08*g.eye),0,()=>{
   oval(0,0,15,18,"#fff8ea",dark,.09);
   oval(2,0,12.5,16,ink);
   oval(3,6,9,8,"#925339");oval(2,0,9,12,"#1b1125");
   oval(-2,-7,4.7,5.2,"white");oval(8,5,2.4,2.5,milk);
   p("M-18 -14Q-14 -10 -12 -11Q-2 -23 12 -12M-10 -23Q-6 -28 3 -26",null,ink,3);
   oval(-15,17,11,5,"#ff786e73");oval(-18,16,4,1,"#fff6");
  })
 }
 c.save();c.lineJoin=c.lineCap="round";
 c.translate(128,128);c.scale(g.size,g.size);
 const body=glaze(coat),trim=glaze(a),fin=(d)=>p(d,trim,edge);
 {
  c.rotate(-g.pitch);
  c.scale(.83+.17*t,1);
  const is=(...k)=>k.includes(shape),shark=is("shark","mega","hammer","whaleshark");
  const rays=(x,y,n,col)=>{for(let j=0;j<n;j++)oval(x+j*7,y+6*Math.sin(j*3),2+j%3,3,col)};
  if(is("pony")){
   p("M15 -74Q-68 -79 -34 4C-1 48 14 57 -13 71C-44 85 -55 46 -31 50Q-13 61 -18 44C-37 19 -76 66 -43 91C1 122 67 64 12 4Q-4 -21 23 -32Z",glaze(coat,-80,185));
   fin("M-25 -2Q-85 -47 -68 4Q-69 27 -23 12Z");
   for(let j=0;j<2+stage;j++)oval(-20+j*4,j*10-3,15-j,6,"#fff6",null,-.3);
   local(0,-66,g.spread,0,()=>fin("M-23 0L-22 -35L4 -17L21 -38L28 -3Z"));
   p("M-27 -44C-21 -111 55 -89 52 -48L83 -38L81 -19L33 -24Q-24 0 -27 -44Z",glaze(coat,-86,68));
   face(23,-49,g.eye);p("M81 -25Q68 -23 66 -30",null,ink);
   if(id===46)for(let k=0;k<6;k++)oval(-49+k*6,k*24-67,14,6,trim,edge,.76);
  }else if(is("siren")){
   p("M32 17Q35 93 -46 66L-91 95L-77 60L-101 26L-47 45Q5 40 -15 12Z",glaze(coat,10,65));
   p("M-8 22Q-65 39 -88 -27Q-66 -13 -50 -60C-11 -139 86 -83 60 -6L70 20Z",glaze(a,-92,118));
   oval(8,1,29,36,body,dark);oval(13,-39,45,41,"#ffce99",edge);
   face(2,-40,.77);face(43,-40,.58);p("M19 -20Q27 -13 33 -22",null,ink);
   p("M-42 -23Q-35 -112 39 -76Q66 -61 64 -33L33 -63Q8 -39 -42 -23",glaze(a,-95,78),edge);
   oval(-25,-64,10,9,"#ffe173");rays(-12,10,6,milk)
  }else if(is("seal","lion","walrus")){
   fin("M-53 46Q-122 58 -110 21L-92 17L-104 -11Q-70 -12 -53 46");
   p("M-88 34Q-26 20 -6 -30L67 -10Q87 98 -66 56Z",glaze(coat,-38,105));
   oval(32,-27,52,48,glaze(coat,-74,96),dark);
   face(24,-29,g.eye);face(71,-30,.62*g.eye);
   oval(51,-4,26,17,mix(coat,milk,.74));oval(54,-13,10,6,ink);
   p("M53 -9Q50 4 42 -3M53 -9Q58 4 64 -4M31 -7L3 -12M30 -2L5 2M70 -7L98 -10M70 -3L100 3",null,ink,1.8);
   if(id===22)for(const x of [37,62])local(x,1,g.spread,0,()=>p("M-3 0L4 36L10 0",milk,dark));
   p("M-6 23Q-49 69 -8 78Q16 68 23 37",body)
  }else{
   const round=is("disc","puff","sun","angel","lure","nautilus"),animal=is("shell","ray"),long=is("eel","pike","swift","neon","sword","sail");
   const H=(round?73:is("whale","bream","tang")?60:long||shark||is("dolphin","flat","ray")?37:52)*g.depth;
   const C=glaze(coat,-H,H*2),jet=glaze(a,-57,114);
   if(is("ray")){
    p("M15 -8Q-21 -114 -100 -108Q-33 -54 -65 0L-120 36L-40 20Q-63 95 -96 104Q-13 111 33 11Z",glaze(coat,-110,200));
    rays(-70,-72,5,a);rays(-53,65,4,a)
   }else if(is("eel")){
    p("M2 -31C-118 -36 -48 88 -114 24Q-90 115 -30 51Q-20 23 1 32Z",C);
    rays(-85,51,7,a)
   }else if(is("shell")){
    oval(-44,-36,38,16,C,dark,.7);oval(-61,29,39,19,C,dark,-.5);
    oval(-18,1,71,55,jet,edge);
    for(let k=0;k<Math.min(6,stage+1);k++)oval(-44+k%3*26,Math.floor(k/3)*36-17,14,16,"#6237136e","#ffca65",0,2);
    oval(-3,54,18,40,C,dark,.56);
   }else if(is("nautilus")){
    oval(-25,0,81,76,C,dark);
    for(let k=0;k<6+stage;k++)local(-25,0,1,k*.524,()=>p("M-12 -72L0 -29L6 -74Z",a,null));
    p("M-26 5C-3 -23 -64 -17 -45 15C-10 56 40 -14 -15 -38Q-74 -59 -88 14",null,edge,5);
    for(let k=0;k<5;k++)local(66,k*7,1,k*.3,()=>p("M0 0Q34 25 45 4",null,a,6))
   }else{
    local(stage<3?-49:-42,0,.64+.35*g.spread,.1*Math.sin(stage),()=>{
     if(stage<3){
      const shape=["M11 0C-47 -50 -81 -55 -78 -5C-82 43 -46 53 11 0Z","M8 0Q-39 -46 -63 -24L-54 1L-62 29Q-32 40 8 0Z","M8 0L-59 -51Q-94 1 -59 47Z"][stage];
      fin(shape);for(let n=-stage;n<=stage;n++)p("M-10 0L-52 "+n*15,null,"#fff9",2);return
     }
     if(stage===6&&is("band","perch","puff","tang","koi","disc","cat","lure","spike")){
      fin("M11 0C-18 -9 -52 -78 -72 -39Q-90 -4 -69 41Q-53 77 11 0Z");
      for(let j=-4;j<=4;j++)p("M-12 0Q-42 "+(j*6)+" -67 "+(j*9),null,"#ffedd990",1.3);
      if(is("band","perch","koi"))p("M-64 -43Q-78 3 -60 43",null,edge,5);
      return
     }
     if(stage===6&&is("veil","fan","star","wing","angel","sail")){
      const plume="M13 1C-35 -13 -14 -90 -79 -82Q-61 -59 -75 -42Q-87 -20 -59 -4Q-94 30 -69 73Q-53 54 -38 60C-13 63 -18 13 13 1Z";
      fin(plume);c.clip(new Path2D(plume));
      for(let j=-9;j<=9;j++)p("M-5 0Q-48 "+(j*7)+" -83 "+(j*11),null,j%2?"#fff8":coat,1.2);
      return
     }
     if(is("veil","fan","star","wing"))fin("M13 1C-35 -13 -14 -87 -77 -77Q-64 -63 -76 -44Q-86 -19 -63 -4Q-94 30 -69 73Q-53 54 -38 60C-13 63 -18 13 13 1Z");
     else if(is("sun"))fin("M4 -44Q-49 -36 -39 31L3 48Z");
     else if(stage===5)fin("M8 1Q-32 -75 -83 -63Q-62 -40 -39 0Q-58 20 -77 60Q-21 56 8 1Z");
     else fin("M14 1Q-9 -46 -71 -59Q-41 -22 -54 -5L-67 52Q-13 42 14 1Z");
     for(let j=-2;j<=2;j++)p("M-8 0Q-42 "+(j*13)+" -59 "+(j*22),null,"#fff6",2)
    });
    if(is("spike","puff","lion"))for(let j=0;j<9;j++)local(9,0,.54+.46*g.spread,(j-4)*.26,()=>fin("M-11 -29L0 -93L10 -30Z"));
    else if(!is("blob","whale","flat")){
     local(0,-H+13,.23+.78*g.spread,0,()=>{
      if(is("veil","sail","star","angel"))fin("M-55 14Q-39 -38 -99 -54Q-12 -72 26 -6Z");
      else if(shark||is("dolphin","sun"))fin("M-38 16Q-15 -13 -41 -54Q5 -44 20 9Z");
      else if(is("band","disc","pike","perch","flat","swift","neon"))fin("M-47 20Q-73 -24 -34 -22Q16 -31 36 11Z");
      else fin("M-44 17L-60 -34Q6 -50 31 4Z");
      if(!shark&&!is("dolphin","sun"))for(let j=0;j<6;j++)p("M"+(-31+j*6)+" -1l-9 -17",null,"#fff5",1.25);
     });
     local(-15,H-15,g.spread,0,()=>fin("M-27 -12Q-22 30 -52 39Q-8 43 23 -4Z"));
    }
   }
   if(is("lure")){
    p("M15 -53Q36 -143 90 -85",null,dark,7);
    oval(90,-81,20,20,a,edge);oval(86,-86,10,9,milk)
   }
   if(is("sword","sail"))p("M60 -11L126 -30L67 5",C);
   const outline=animal||is("nautilus","eel")?"M-6 7C-6 -64 96 -67 99 -5C107 54 3 65 -6 7Z":
   stage===0?"M-56 0C-54 -93 94 -91 96 -3C99 79 -58 92 -56 0Z":
   is("dolphin")?"M-68 0Q44 -90 80 -13Q125 -6 104 5L72 15Q29 68 -68 0Z":
   "M-66 0C-50 "+(-H*.71)+" 0 "+(-H*1.12)+" 43 "+(-H)+
   "C107 "+(-H*.86)+" 111 "+(H*.72)+" 55 "+H+"Q-22 "+(H*1.28)+" -66 0Z";
   p(outline,C);
   c.save();c.clip(new Path2D(outline));
   oval(52,H*1.16,101,H*.56,"#fff5d5ab",null,-.12);
   if(!animal&&!is("nautilus")){
    c.globalAlpha=g.pigment;
    for(let row=-5;row<=5;row++)for(let col=-5;col<4;col++){
     const x=col*10+(row%2)*5,y=row*9;
     p("M"+x+" "+y+"q-6 4 0 9",null,"#fff5",1);
     p("M"+(x-1)+" "+(y+1)+"q-6 4 0 9",null,"#32073538",.7)
    }
    if(is("band","angel","perch","shark")||id===42){
     for(let k=0;k<3;k++)local(26-k*33,0,1,0,()=>p("M0 -95Q-32 -11 -3 90L11 90Q-13 -6 15 -90Z",a,edge,2))
    }else if(is("neon","swift","pike","deep")){
     p("M-58 2Q5 -16 43 0L-43 12Z",a,null);p("M-58 -5Q10 -23 45 -5",null,"#d1ffff",3)
    }else if(is("koi","flat","blob")){oval(-9,-25,19,28,a);oval(41,-44,27,19,a);oval(-40,11,11,12,a)}
    else if(is("tang"))p("M-52 -4Q5 -57 39 -19Q7 -26 -3 25Z",edge,null);
    else for(let j=-1;j<3;j++)for(let k=0;k<5;k++){
     const x=-42+14*k+6*(j%2),y=14*j-16;
     if(is("star","whaleshark","fan","puff","disc","cat","eel"))oval(x,y,2+(j+k+id)%3,3,id===16?milk:a);
     else p("M"+x+" "+y+"q-8 6 0 11",null,"#fff5",1.8);
    }
   }
   c.globalAlpha=1;oval(29,-H*.78,25,5,"#fff7",null,-.09);oval(7,-H*.64,6,3,"#fff7");
   c.restore();
   if(is("hammer"))oval(61,-31,22,44,C,dark,.18);
   if(!animal&&!is("nautilus","eel")){
    local(24,12,.27+.77*g.spread,is("wing")?1.18:-.1,()=>{
     p(is("wing")?"M2 -8Q-53 -27 -95 -4Q-64 51 -2 17Z":"M2 -7C-17 -2 -47 -3 -59 34Q-27 53 4 14",shark||is("dolphin","whale")?C:jet,shark?dark:edge);
     p("M-7 5Q-32 10 -44 28M-4 12Q-20 26 -37 32",null,"#fff7",2)
    })
   }
   if(is("blob"))oval(91,5,16,12,trim,dark);
   if(is("flat"))face(80,-16,.6);
   face(stage===0?44:56,is("hammer")?-40:-5,g.eye);
   if(!animal&&!is("nautilus","eel","hammer","blob","flat")&&stage>0){
    p("M36 -28Q14 -4 33 12",null,"#44193870",1.75);
    p("M37 -25Q18 -4 34 10",null,"#fff9",1.1)
   }
   if(stage>=4&&!animal&&!shark)for(let k=0;k<stage-2;k++)oval(34-k*12,-H*.47+4*Math.sin(k*4),2.3,1.6,"#fff5da");
   if(is("cat"))p("M84 9Q105 -5 120 19M83 11Q109 14 114 40",null,dark,2);
   if(is("mega","deep","lure"))p("M63 10L78 25L91 6L84 16L78 11L73 18Z",milk,ink,1.5);
   p("M71 10Q79 20 92 8",null,ink,1.9)
  }
 }
 c.restore();
 const img=c.getImageData(0,0,c.canvas.width,c.canvas.height);
 let seed=id+1;
 for(let i=0;i<img.data.length;i+=4){
  if(!img.data[i+3])continue;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const grain=(seed/4294967296-.5)*36;
  for(let n=0;n<3;n++)img.data[i+n]+=grain;
 }
 c.putImageData(img,0,0)
}
