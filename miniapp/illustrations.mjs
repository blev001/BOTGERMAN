// Painted vector originals for the eight-cell sprite atlases. Coordinates are local to one 256 px frame.
import {growth,fishDepth} from "./src/fish-growth";
export function illustrate(c,spec,id,stage){
 const g=growth(Math.min(stage,6));
 const {color:rawCoat,accent:rawA,shape}=spec,t=stage/6,ink="#2b2030",milk="#fff4dd";
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 function mix(hex,to,p){
  const b=rgb(to);
  return "#"+rgb(hex).map((v,i)=>Math.round(v+(b[i]-v)*p).toString(16).padStart(2,"0")).join("")
 }
 const natural=v=>mix(v,"#8a7771",.11);
 const coat=natural(rawCoat),a=natural(rawA);
 const rgba=(hex,alpha)=>{const [r,g,b]=rgb(hex);return "rgba("+r+","+g+","+b+","+alpha+")"};
 const stroke=(col,alpha)=>col.startsWith("rgba(")?col:rgba(col,alpha);
 const dark=mix(coat,"#241333",.58),edge=mix(a,"#2c1038",.54);
 const deep=mix(coat,"#1b1230",.72);
 function glaze(v,y=-45,h=90){
  const g=c.createLinearGradient(-14,y,16,y+h);
  [mix(v,milk,.42),mix(v,milk,.16),v,mix(v,"#28143a",.26),mix(v,milk,.18)].forEach((col,i)=>g.addColorStop([0,.24,.5,.78,1][i],col));
  return g
 }
 function paint(path,fill,line=dark,w=.8){
  if(fill){c.fillStyle=fill;c.fill(path)}
  if(fill){
   c.save();c.clip(path);
   const sheen=c.createLinearGradient(-62,-62,72,72);
   sheen.addColorStop(0,"rgba(255,249,222,.16)");
   sheen.addColorStop(.40,"rgba(255,255,255,0)");
   sheen.addColorStop(.70,"rgba(25,10,42,.10)");
   sheen.addColorStop(1,"rgba(25,10,42,.25)");
   c.fillStyle=sheen;c.fill(path);
   const glow=c.createRadialGradient(6,-32,2,6,-32,98);
   glow.addColorStop(0,"rgba(255,252,236,.14)");
   glow.addColorStop(.52,"rgba(255,252,236,.02)");
   glow.addColorStop(1,"rgba(255,255,255,0)");
   c.fillStyle=glow;c.fill(path);
   if(line){c.strokeStyle=stroke(line,.34);c.lineWidth=Math.max(2.6,w*3);c.stroke(path)}
   c.restore();
  }
  if(line){c.lineWidth=w;c.strokeStyle=stroke(line,.78);c.stroke(path)}
 }
 const p=(d,...args)=>paint(new Path2D(d),...args);
 function oval(x,y,w,h,fill,line=null,r=0,sw=1.25){
  const f=new Path2D();f.ellipse(x,y,w,h,r,0,Math.PI*2);paint(f,fill,line,sw)
 }
 function dot(x,y,w,h,fill,r=0){
  const f=new Path2D();f.ellipse(x,y,w,h,r,0,Math.PI*2);c.fillStyle=fill;c.fill(f)
 }
 function local(x,y,s,r,fn,sy=s){
  c.save();c.translate(x,y);c.rotate(r);c.scale(s,sy);fn();c.restore()
 }
 function star(x,y,r,angle){
  local(x,y,r/16,angle,()=>{
   p("M0 -16L5 -5L16 -4L8 4L10 15L0 9L-10 15L-8 4L-16 -4L-5 -5Z","#ffda37","#a64b13",1.3);
   p("M0 -15L0 1L-14 -4L-5 -5Z","#fff9bb",null)
  })
 }
 if(stage===7){
  c.save();c.translate(128,128);
  const shell=c.createRadialGradient(-30,-44,4,0,0,101);
  shell.addColorStop(0,"#fffbb0");shell.addColorStop(.52,"#ffad25");shell.addColorStop(.88,"#ef5420");shell.addColorStop(1,"#ffcd79");
  oval(0,0,91,99,shell,"#fff2b7",0,3);
  star(-4,-13,39,-.18);star(54,-32,14,.32);star(-57,5,12,-.3);
  p("M-86 30Q-15 58 86 30L76 54Q0 85 -76 54Z",glaze("#da1537",30,34),dark);
  p("M-86 30Q-15 58 86 30M-76 54Q0 85 76 54",null,milk,5);
  oval(-43,-61,24,9,"#fff9e6",null,-.65);dot(-68,-34,5,6,milk);
  c.restore();return
 }
 function face(x,y,s){
  local(x,y,s*(.92+.08*g.eye),0,()=>{
   const socket=c.createRadialGradient(0,1,2,0,1,18);
   socket.addColorStop(0,rgba(mix(coat,"#1a1028",.5),.42));
   socket.addColorStop(1,rgba(mix(coat,"#1a1028",.5),0));
   c.fillStyle=socket;c.beginPath();c.arc(0,1,18,0,Math.PI*2);c.fill();
   dot(0,0,10.4,11.8,"#17111f");
   const iris=c.createRadialGradient(-2.2,-3,1,0,1,11.2);
   iris.addColorStop(0,"#fff0b4");
   iris.addColorStop(.30,mix("#e6ad44",coat,.12));
   iris.addColorStop(.72,mix("#a2682f",a,.16));
   iris.addColorStop(1,"#2a1924");
   c.fillStyle=iris;c.beginPath();c.ellipse(.4,.5,8.3,9.6,0,0,Math.PI*2);c.fill();
   dot(.5,.5,4.5,6.2,"#100c16");
   c.strokeStyle="rgba(255,239,190,.26)";c.lineWidth=.9;c.beginPath();c.ellipse(.4,.5,7.2,8.4,0,0,Math.PI*2);c.stroke();
   dot(-2.9,-3.9,2.5,2.9,"rgba(255,253,244,.95)");
   dot(2.8,3.9,1,1.2,"rgba(255,245,225,.68)");
   p("M-10.6 -2.6Q-.5 -12.6 10.6 -3.1",null,rgba(ink,.86),1.5);
  })
 }
 c.save();c.lineJoin=c.lineCap="round";
 c.translate(128,128);c.scale(g.size,g.size);
 const body=glaze(coat),trim=glaze(a),fin=(d)=>p(d,trim,edge,.75);
 {
  c.rotate(-g.pitch);
  c.scale(.83+.17*t,1);
  const is=(...k)=>k.includes(shape),shark=is("shark","mega","hammer","whaleshark");
  const rays=(x,y,n,col)=>{for(let j=0;j<n;j++)oval(x+j*7,y+6*Math.sin(j*3),2+j%3,3,col)};
  const pearl=rgba(milk,.68);
  if(is("ray")){
   const manta=id===52;
   p("M-29 -10C-70 -8 -82 45 -121 21Q-89 54 -35 8Z",body);
   local(0,0,1,0,()=>{
    p(manta?"M76 -21C32 -26 6 -106 -89 -115Q-48 -58 -58 -25Q-72 0 -58 25Q-48 58 -89 115C6 106 32 26 76 21Z":
     "M89 0C84 -40 6 -80 -38 -94C-69 -99 -38 -48 -65 -21Q-79 0 -65 21C-38 48 -69 99 -38 94C6 80 84 40 89 0Z",glaze(coat,-104,208));
    for(const side of [-1,1])local(0,0,1,0,()=>{
     p(manta?"M53 21Q-6 40 -76 106Q-10 56 53 21":"M67 27Q5 51 -36 87Q-5 51 67 27",trim,null);
     for(let j=0;j<5+stage;j++)dot(14-j*5,37+j*3+6*Math.sin(j*2),j%3+1.6,j%3+1.6,pearl);
    },side);
   },.72+.28*t);
   if(manta)for(const side of [-1,1])local(0,0,1,0,()=>p("M49 15Q97 18 107 44Q73 32 49 36",body),side);
   p("M-55 0C-3 -11 17 -40 65 -27Q109 0 65 27C17 40 -3 11 -55 0",glaze(coat,-34,68),null);
   for(const y of [-18,18])face(53,y,.8*g.eye);
   p("M75 -9Q83 0 75 9",null,pearl,2.3);
  }else if(is("angel")){
   local(-34,0,.72+.28*t,0,()=>{
    fin("M8 0L-65 -39Q-48 -6 -66 38Z");
    for(let j=-2;j<=2;j++)p(`M0 0L-56 ${j*14}`,null,pearl,1.3);
   });
   for(const side of [-1,1])local(0,0,1,0,()=>{
    fin("M-44 16C-12 53 -62 99 -72 118Q-8 96 38 29Z");
    p("M-57 106Q-14 63 -12 34M-36 88L6 41",null,pearl,2);
   },side*(.61+.39*t));
   const diamond="M-54 0Q-15 -41 2 -65Q43 -66 85 -2Q46 46 9 60Q-12 38 -54 0Z";
   p(diamond,glaze(coat,-60,120));
   c.save();c.clip(new Path2D(diamond));
   for(const x of [-28,5,48])local(x,0,1,0,()=>fin("M-17 -74Q-2 -7 -8 72L6 69Q17 0 2 -74Z"));
   c.restore();
   p("M34 34Q24 89 -21 111M43 31Q32 85 4 101",null,edge,3);
   p("M34 34Q24 89 -21 111M43 31Q32 85 4 101",null,milk,1.6);
   p("M24 5Q-13 -1 -29 22Q7 30 24 5",rgba(milk,.58));
   face(52,-6,g.eye);p("M66 6Q71 10 78 4",null,ink,1.5);
  }else if(is("pony")){
   const dragon=id===46;
   local(-29,-10,.56+.48*t,0,()=>{
    fin("M7 -18Q-51 -50 -37 -13Q-51 5 -27 8Q-28 26 8 22Z");
    p("M0 0L-32 -19M0 5L-31 0",null,pearl,1.6);
   });
   local(0,-74,.6+.42*t,0,()=>fin("M-35 39L-51 11L-33 15L-43 -13L-22 -4L-21 -33L0 -13L12 -36L22 5Z"));
   p("M-39 -37C-49 -94 33 -110 46 -56L79 -41Q90 -44 84 -24L42 -31Q30 -21 10 -25C-6 -11 40 -4 37 39C35 87 -2 119 -40 97C-79 74 -39 32 -17 57C-7 70 -24 84 -30 71C-22 74 -22 62 -32 63C-55 70 -28 101 -6 80C14 54 -38 30 -39 -37Z",glaze(coat,-85,189));
   p("M5 -18C1 3 51 14 17 67Q17 40 -6 17Q-15 -1 5 -18",rgba(milk,.53),null);
   for(let j=0;j<6;j++)p(`M${-5+4*j} ${j*9}q10 -2 17 -7`,null,rgba(dark,.4),1.5);
   for(let j=0;j<4+stage;j++)dot(-29+j*3,-40+j*9,3,3,pearl);
   if(dragon)for(const [x,y,r] of [[-24,-62,.6],[-36,-36,.28],[-33,0,-.34],[-13,34,-.3],[-39,89,-.8],[26,40,2.7],[29,-71,2.1]])
    local(x,y,.65+.4*t,r,()=>{fin("M0 0Q-27 10 -55 -6Q-33 -29 -16 -10Z");p("M0 0L-41 -7",null,edge,1)});
   face(17,-54,g.eye);oval(82,-33,3,7,dark);p("M78 -30Q66 -30 61 -37",null,ink,1.5);
  }else if(is("siren")){
   p("M32 17Q35 93 -46 66L-91 95L-77 60L-101 26L-47 45Q5 40 -15 12Z",glaze(coat,10,65));
   p("M-8 22Q-65 39 -88 -27Q-66 -13 -50 -60C-11 -139 86 -83 60 -6L70 20Z",glaze(a,-92,118));
   oval(8,1,29,36,body,dark);oval(13,-39,45,41,"#ffce99",edge);
   face(5,-40,.77);face(39,-40,.62);p("M19 -20Q25 -14 31 -21",null,ink,1.3);
   p("M-42 -23Q-35 -112 39 -76Q66 -61 64 -33L33 -63Q8 -39 -42 -23",glaze(a,-95,78),edge);
   oval(-25,-64,10,9,"#ffe173");rays(-12,10,6,milk)
  }else if(is("seal","lion","walrus")){
   const bull=is("walrus"),lion=is("lion");
   p(lion?"M-42 50Q-110 33 -115 74L-87 71L-106 94Q-58 95 -42 50":"M-57 25Q-115 37 -116 -4L-93 1Q-111 -24 -94 -36Q-80 -34 -57 25",body);
   p(lion?"M-86 63C-67 26 -20 49 -11 -57L52 -45Q45 98 -86 63Z":bull?"M-86 18C-72 -60 32 -53 70 -3Q107 109 -51 66Q-83 57 -86 18Z":"M-89 6Q-39 -25 5 -22L73 -5Q86 62 -10 54Q-63 51 -89 6Z",glaze(coat,-45,115));
   if(!bull&&!lion){
    p("M-68 26Q-5 45 34 -4L65 8Q46 75 -68 26",pearl,null);
    for(let j=0;j<7+stage;j++)dot(-71+5*j,9+12*Math.sin(j*4),3+j%4,2+j%3,rgba(a,.57),.3);
   }
   if(bull)for(let j=0;j<3;j++)p(`M${-62+j*12} 0q-12 19 3 37`,null,rgba(deep,.32),3);
   p(lion?"M18 13Q43 60 -26 99Q-39 101 -28 72L-11 20":bull?"M-20 27Q-69 71 -37 80L-27 76Q0 92 13 41":"M0 20Q-47 42 -44 71Q-7 74 18 32",body);
   local(lion?6:0,lion?-26:bull?-6:6,lion?.85:bull?1.09:1,0,()=>{
    if(lion)oval(-12,-49,10,19,body,dark,-.5);
    oval(32,-27,bull?58:52,bull?43:48,glaze(coat,-74,96),dark);
    face(16,-32,(bull?.74:1)*g.eye);face(67,-33,(bull?.63:.81)*g.eye);
    if(bull)for(const x of [23,62])local(x,1,.58+.48*t,0,()=>p("M-6 0Q-2 45 11 52Q7 23 10 0",milk,dark,1.1));
    for(const x of [36,61]){
     oval(x,-5,bull?22:16,bull?19:13,mix(coat,bull||lion?a:milk,.74));
     if(bull)for(let j=-2;j<=2;j++)p(`M${x+j*6} -6l-2 16`,null,dark,1.4);
    }
    p("M39 -16Q49 -23 59 -16Q49 1 39 -16Z",ink);
    p("M49 -9Q44 4 37 -3M49 -9Q55 4 64 -4M29 -7L-3 -12M30 -2L0 4M70 -7L98 -10M70 -3L100 3",null,ink,1.45);
   })
  }else{
   const animal=is("shell");
   const H=fishDepth(id,shape)*g.depth;
   const C=glaze(coat,-H,H*2),jet=glaze(a,-57,114);
   if(is("eel")){
    if(id===49){
     p("M12 -30C-64 -81 -46 49 -118 18C-61 107 -37 7 13 34Z",C);
     p("M10 -14L-35 9L-30 -6L-73 32L-60 15L-98 35",null,a,5)
    }else{
     fin("M23 -25Q-30 -70 -63 12L-86 49L-33 35Z");
     p("M2 -31C-118 -36 -48 88 -114 24Q-90 115 -30 51Q-20 23 1 32Z",C);
     rays(-85,51,7,trim)
    }
   }else if(is("shell")){
    oval(-44,-36,38,16,C,dark,.7);oval(-61,29,39,19,C,dark,-.5);
    oval(-18,1,71,55,jet,edge);
    for(let k=0;k<Math.min(6,stage+1);k++)oval(-44+k%3*26,Math.floor(k/3)*36-17,14,16,"#6237136e","#ffca65",0,1.7);
    oval(-3,54,18,40,C,dark,.56);
   }else if(is("nautilus")){
    oval(-25,0,81,76,C,dark);
    for(let k=0;k<6+stage;k++)local(-25,0,1,k*.524,()=>p("M-12 -72L0 -29L6 -74Z",a,null));
    p("M-26 5C-3 -23 -64 -17 -45 15C-10 56 40 -14 -15 -38Q-74 -59 -88 14",null,edge,4.2);
    for(let k=0;k<5;k++)local(66,k*7,1,k*.3,()=>p("M0 0Q34 25 45 4",null,a,5.2))
   }else{
     local(-42,0,.65+.29*g.spread,.1*Math.sin(stage),()=>{
      const tails={
       0:"M7 0C-17 -13 -55 -96 -74 -57Q-82 -23 -39 -4Q-87 8 -69 66Q-29 57 7 0Z",
       1:"M0 0L-58 -68Q-95 0 -58 68Z",
       3:"M4 0Q-22 -82 -71 -74Q-61 -49 -80 -34Q-64 -14 -80 0Q-64 14 -80 34Q-61 49 -71 74Q-22 82 4 0Z",
       7:"M0 0L-57 -24Q-74 3 -57 23Z",
       9:"M6 0L-58 -28L-36 1L-73 66Z",
       11:"M5 0Q-29 -48 -78 -38L-51 0L-76 40Q-29 43 5 0Z",
       14:"M0 0C-65 -45 -83 45 0 0Z",
       19:"M7 0L-74 -68L-56 -14L-81 0L-56 14L-74 68Z",
       24:"M0 0L-71 -51Q-32 0 -71 51Z",
       25:"M5 0Q-28 -59 -74 -40L-43 0L-73 42Q-32 52 5 0Z",
       27:"M4 0L-63 -32L-44 0L-65 31Z",
       29:"M3 0L-48 -33Q-63 0 -48 33Z",
       30:"M0 0L-63 -28Q-77 0 -63 28Z",
       39:"M5 0C-88 -104 -91 100 5 0Z",
       47:"M10 -55Q-48 -38 -33 0Q-48 38 10 55Z",
       48:"M3 0C-80 -88 -106 72 3 0Z",
       51:"M5 0Q-41 -58 -62 -38L-59 -13L-80 0L-59 13L-62 38Q-41 58 5 0Z",
       53:"M8 0Q-22 -61 -79 -90L-55 -24L-79 -32L-55 0L-78 60Q-20 54 8 0Z",
       54:"M5 0C-12 -30 -81 -93 -74 -44Q-69 -20 -43 0Q-82 24 -71 58Q-43 68 5 0Z"
      };
      const tail=tails[id]??(shark?"M8 0Q-23 -60 -78 -85L-47 -6L-71 52Q-23 42 8 0Z":
       is("sail","sword")||id===34?"M8 0L-72 -75Q-27 0 -72 75Z":
       is("swift","pike","perch","deep","dolphin")?"M7 0L-69 -43L-42 0L-69 43Z":null);
      if(tail){
       fin(tail);c.clip(new Path2D(tail));
       for(let j=-6;j<=6;j++)p(`M0 0Q-36 ${j*5} -83 ${j*14}`,null,rgba(milk,.42),1.4);
       if(id===1)for(let j=-3;j<=3;j++)dot(-62,j*15,5,5,deep);
       return
      }
      fin("M11 0C-18 -9 -52 -78 -72 -39Q-90 -4 -69 41Q-53 77 11 0Z");
      for(let j=-4;j<=4;j++)p("M-12 0Q-42 "+(j*6)+" -67 "+(j*9),null,"rgba(255,237,217,.56)",1.15);
    });
     if(is("puff"))for(let j=0;j<26;j++)local(17,0,1,j*Math.PI/13,()=>fin(`M-8 -45L0 ${-H-13}L8 -45Z`));
     else if(is("spike"))for(let j=0;j<9;j++)local(9,0,.54+.46*g.spread,(j-4)*.26,()=>fin(id===42?"M-11 -29Q-16 -91 -37 -106L10 -30Z":"M-11 -29L0 -83L10 -30Z"));
     else if(is("sail"))fin("M-62 -5Q-46 -71 -76 -92Q32 -126 45 -16Z");
     else if(is("sun"))for(const side of [-1,1])local(0,0,1,0,()=>fin("M-41 34L-45 118Q2 104 11 40Z"),side);
     else if(id===3)for(const side of [-1,1])local(0,0,1,0,()=>fin("M47 22Q13 103 -74 86Q-45 61 -78 43L-18 8Z"),side);
     else if(id===7||id===29||id===40)oval(12,0,89,H+16,jet,edge);
     else if(id===4||id===36||id===48)fin("M-68 -5L-77 -47Q-37 -45 -8 -16Z");
     else if(id===34)for(let k=0;k<5;k++)fin(`M${-69+k*9} -4l7 -${14+k*7}l9 32Z`);
     else if(is("neon","cat"))fin("M-27 -10L-33 -49L7 -17Z");
    else if(!is("blob","whale","flat")){
      local(0,-H+13,.35+.64*g.spread,0,()=>{
       if(id===53)fin("M-66 18L-90 -67L-40 -29L-49 -65L-7 -28L-2 -51L37 14Z");
       else if(id===39)fin("M-56 7Q-66 -37 -21 -27L-5 -65L27 9Z");
       else if(is("veil","star"))fin("M-55 14Q-39 -38 -99 -54Q-12 -72 26 -6Z");
      else if(shark||is("dolphin","sun"))fin("M-38 16Q-15 -13 -41 -54Q5 -44 20 9Z");
      else if(is("band","disc","pike","perch","flat","swift","neon"))fin("M-47 20Q-73 -24 -34 -22Q16 -31 36 11Z");
      else fin("M-44 17L-60 -34Q6 -50 31 4Z");
      if(!shark&&!is("dolphin","sun"))for(let j=0;j<6;j++)p("M"+(-31+j*6)+" -1l-9 -17",null,"rgba(255,249,231,.36)",1.05);
     });
     local(-15,H-15,g.spread,0,()=>fin("M-27 -12Q-22 30 -52 39Q-8 43 23 -4Z"));
    }
   }
   if(is("lure")){
    p("M15 -53Q36 -143 90 -85",null,dark,6.4);
    oval(90,-81,20,20,a,edge);oval(86,-86,10,9,milk)
   }
   if(is("sword","sail"))p("M60 -11L125 -24L67 5",C);
   const outline=animal||is("nautilus","eel")?"M-6 7C-6 -64 96 -67 99 -5C107 54 3 65 -6 7Z":
    is("pike")?`M-74 0Q-25 ${-H*1.4} 48 ${-H*.8}L76 -10L112 -9Q125 13 75 16Q-22 ${H*1.7} -74 0Z`:
    is("whale","whaleshark")?`M-72 0C-27 -10 -5 ${-H} 57 ${-H}Q105 ${-H} 104 3Q106 ${H} 53 ${H}Q-3 ${H} -72 0Z`:
    is("shark","mega","sword","sail","swift","neon")?`M-78 0Q34 ${-H*2} 110 0Q37 ${H*2} -78 0Z`:
    is("puff","sun")||id===29?`M-59 0C-59 ${-H*1.36} 94 ${-H*1.36} 94 0C94 ${H*1.36} -59 ${H*1.36} -59 0Z`:
    id===26||id===40?`M-67 0Q-20 ${-H*1.8} 47 ${-H*.85}L94 -6L110 4L71 15Q5 ${H*1.95} -67 0Z`:
    is("blob")?"M-69 0C-8 -15 40 -91 86 -31Q122 15 66 51Q0 50 -69 0Z":
   is("dolphin")?"M-68 0Q44 -90 80 -13Q125 -6 104 5L72 15Q29 68 -68 0Z":
   "M-66 0C-50 "+(-H*.71)+" 0 "+(-H*1.12)+" 43 "+(-H)+
   "C107 "+(-H*.86)+" 111 "+(H*.72)+" 55 "+H+"Q-22 "+(H*1.28)+" -66 0Z";
   p(outline,C);
   c.save();c.clip(new Path2D(outline));
   // Painterly countershading: cool back, warm belly and a soft form shadow.
   const back=c.createLinearGradient(0,-H*1.18,0,-H*.05);
   back.addColorStop(0,rgba(mix(coat,"#17102e",.48),.56));back.addColorStop(1,rgba(mix(coat,"#17102e",.48),0));
   c.fillStyle=back;c.fillRect(-140,-140,280,280);
   const belly=c.createLinearGradient(0,H*.02,8,H*1.12);
   belly.addColorStop(0,rgba(mix(coat,milk,.56),0));belly.addColorStop(.62,rgba(mix(coat,milk,.6),.28));belly.addColorStop(1,rgba(mix(coat,milk,.76),.66));
   c.fillStyle=belly;c.fillRect(-140,-140,280,280);
   // Broad painted strokes and soft mottling break up the vector gradient.
   let seed=(id*131+stage*17+91)>>>0;
   const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   for(let k=0;k<9;k++)dot(-54+rnd()*110,-H*.86+rnd()*H*1.7,9+rnd()*17,4+rnd()*9,rgba(rnd()>.5?mix(coat,milk,.5):mix(coat,"#1b1230",.45),.055),0);
   for(let k=0;k<58;k++){
    const x=-58+rnd()*110,y=-H*1.02+rnd()*H*2.04,len=6+rnd()*16,bend=(rnd()-.5)*7;
    c.strokeStyle=rnd()>.48?rgba(mix(coat,milk,.58),.045+rnd()*.06):rgba(mix(coat,"#1b1230",.5),.04+rnd()*.055);
    c.lineWidth=.8+rnd()*2.3;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x-len*.5,y+bend,x-len,y+bend*.45);c.stroke();
   }
   if(!animal&&!is("nautilus")){
    c.globalAlpha=g.pigment;
    const scaly=!is("whale","dolphin","shark","hammer","mega","whaleshark","blob");
    if(scaly)for(let row=-8;row<=8;row++)for(let col=-8;col<=5;col++){
     const x=col*8+(row&1)*4,y=row*7.6;
     if(x<-63||x>45)continue;
     p("M"+x+" "+y.toFixed(1)+"q-4.6 3.4 0 7.8",null,"rgba(255,249,229,.24)",.9);
     p("M"+(x-.8)+" "+(y+.5).toFixed(1)+"q-4.6 3.4 0 7.8",null,"rgba(30,9,44,.19)",.72)
    }
     if(id===26||id===40){
      if(id===26){dot(-27,-21,18,19,milk);dot(-27,-21,15,16,deep)}
      else for(let x=-45;x<48;x+=16)p(`M${x} -65q-25 57 0 130`,null,a,5);
      p("M20 -70Q68 -5 47 48",null,deep,16);
     }else if(id===39||id===29){
      for(let x=-50;x<45;x+=13)p(`M${x} -70q-24 38 0 61t-3 78`,null,a,id===39?7:3);
      if(id===39)for(const x of [-25,9]){dot(x,-10,11,11,deep);dot(x,-10,6,6,coat)}
     }else if(id===45){
      p("M-67 0H34",null,deep,3);
      for(let x=-51;x<35;x+=8)p(`M${x} -1l-9 27`,null,milk,1.7)
     }else if(id===54){
      c.globalAlpha=1;
      star(-14,-H*.29,15,-.21);star(-41,1,9,.24);star(8,-H*.62,8,.35);
     }else if(id===19||id===53){
      for(let x=-38;x<39;x+=24)local(x,-14+13*Math.sin(x),.75,0,()=>p(id===19?"M0 -14L3 -3L13 0L3 3L0 14L-3 3L-13 0L-3 -3Z":"M-16 1L7 -17L2 -4L16 -10L-4 14L1 0Z",milk,null))
     }else if(is("band","perch","shark")||id===42||id===36){
     for(let k=0;k<3;k++)local(26-k*33,0,1,0,()=>p("M0 -95Q-32 -11 -3 90L11 90Q-13 -6 15 -90Z",trim,edge,1.1))
     }else if(id===4||id===31||id===16){
      for(let j=0;j<4;j++)for(let k=0;k<8;k++)dot(-45+k*12+j%2*6,H*(j*.32-.64),id===4?4:2.4,2,id===31?deep:milk)
     }else if(is("neon","swift","pike","deep")){
     p("M-58 2Q5 -16 43 0L-43 12Z",trim,null);p("M-58 -5Q10 -23 45 -5",null,"rgba(218,252,255,.62)",2.4)
    }else if(is("koi","flat","blob")){oval(-9,-25,19,28,trim,edge,.2,0.7);oval(41,-44,27,19,trim,edge,.1,0.7);oval(-40,11,11,12,trim,edge,0,.7)}
    else if(is("tang"))p("M-52 -4Q5 -57 39 -19Q7 -26 -3 25Z",mix(a,"#101537",.32),null);
    else if(scaly)for(let j=-1;j<3;j++)for(let k=0;k<5;k++){
     const x=-42+14*k+6*(j%2),y=14*j-16;
     if(is("star","whaleshark","fan","puff","disc","cat","eel"))oval(x,y,2+(j+k+id)%3,3,id===16?milk:trim,null)
     else p("M"+x+" "+y+"q-8 6 0 11",null,"rgba(255,248,226,.36)",1.5);
    }
   }
   c.globalAlpha=1;
   if(is("whale","dolphin"))for(let k=0;k<5;k++)p("M"+(52+k*4)+" 12Q"+(40+k*4)+" 30 "+(47+k*4)+" 48",null,rgba(deep,.26),.9);
   if(shark&&!is("hammer"))for(let k=0;k<3;k++)p("M"+(35+k*6.5)+" -16Q"+(31+k*6.5)+" 0 "+(36+k*6.5)+" 14",null,rgba(deep,.5),1.15);
   if(!is("ray","shell")){
    oval(29,-H*.78,24,4.2,rgba(milk,.22),null,-.09);
    oval(7,-H*.64,5.4,2.3,rgba(milk,.16),null);
   }
   c.restore();
   if(is("hammer"))oval(61,-31,22,44,C,dark,.18);
   if(!animal&&!is("nautilus","eel")){
     const spread=(.49+.51*g.spread)*(is("wing")?1:Math.min(1,H/52));
     local(24,9,spread,is("wing")?.77:-.1,()=>{
      if(id===42)for(let j=0;j<7;j++)local(0,0,1,-j*.21,()=>fin("M0 0L-87 10L-43 13Z"));
     p(is("wing")?"M2 -8Q-53 -27 -95 -4Q-64 51 -2 17Z":"M2 -7C-17 -2 -47 -3 -59 34Q-27 53 4 14",shark||is("dolphin","whale")?C:jet,shark?dark:edge,1.05);
     p("M-7 5Q-32 10 -44 28M-4 12Q-20 26 -37 32",null,"rgba(255,249,229,.44)",1.6)
    })
   }
   if(is("blob"))oval(91,5,16,12,trim,dark);
   if(is("flat"))face(80,-16,.6);
   face(stage===0?44:56,is("hammer")?-40:-5,g.eye);
   if(id===54){
    const wool=glaze("#ea173b",-H,2*H);
    local(26,H*.73,.57+.47*g.spread,.18,()=>{
     p("M0 -8Q-29 17 -69 12L-66 32Q-21 35 9 4Z",wool);
     p("M-63 13L-60 31M-55 13L-52 31",null,milk,4)
    });
    const band=`M32 ${-H}Q9 0 32 ${H}`;
    p(band,null,dark,20);p(band,null,milk,18);p(band,null,"#d41736",12);
    star(24,H*.49,9,.15)
   }else if(!animal&&!is("nautilus","eel","hammer","blob","flat")&&stage>0){
    p("M36 -28Q14 -4 33 12",null,rgba(deep,.42),1.45);
    p("M37 -25Q18 -4 34 10",null,"rgba(255,250,232,.4)",1)
   }
   if(stage>=4&&!animal&&!shark)for(let k=0;k<stage-2;k++)oval(34-k*12,-H*.47+4*Math.sin(k*4),2.3,1.6,rgba(milk,.36));
   if(is("cat"))p("M84 9Q105 -5 120 19M83 11Q109 14 114 40",null,dark,1.65);
   if(is("mega","deep","lure"))p("M63 10L78 25L91 6L84 16L78 11L73 18Z",milk,ink,1.25);
    p(is("blob")?"M59 25Q70 13 82 22":is("pike")?"M74 5Q87 10 110 4":"M71 6Q79 11 89 5",null,rgba(ink,.88),1.55)
  }
 }
 c.restore();
}
