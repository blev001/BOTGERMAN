// Painted vector originals for the eight-cell sprite atlases. Coordinates are local to one 256 px frame.
import {growth} from "./src/fish-growth";
export function illustrate(c,spec,id,stage){
 const g=growth(stage);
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
  if(is("pony")){
   p("M15 -74Q-68 -79 -34 4C-1 48 14 57 -13 71C-44 85 -55 46 -31 50Q-13 61 -18 44C-37 19 -76 66 -43 91C1 122 67 64 12 4Q-4 -21 23 -32Z",glaze(coat,-80,185));
   fin("M-25 -2Q-85 -47 -68 4Q-69 27 -23 12Z");
   for(let j=0;j<2+stage;j++)oval(-20+j*4,j*10-3,15-j,6,rgba(milk,.36),null,-.3);
   local(0,-66,g.spread,0,()=>fin("M-23 0L-22 -35L4 -17L21 -38L28 -3Z"));
   p("M-27 -44C-21 -111 55 -89 52 -48L83 -38L81 -19L33 -24Q-24 0 -27 -44Z",glaze(coat,-86,68));
   face(23,-49,g.eye);p("M81 -25Q68 -23 66 -30",null,ink,1.3);
   if(id===46)for(let k=0;k<6;k++)oval(-49+k*6,k*24-67,14,6,trim,edge,.76);
  }else if(is("siren")){
   p("M32 17Q35 93 -46 66L-91 95L-77 60L-101 26L-47 45Q5 40 -15 12Z",glaze(coat,10,65));
   p("M-8 22Q-65 39 -88 -27Q-66 -13 -50 -60C-11 -139 86 -83 60 -6L70 20Z",glaze(a,-92,118));
   oval(8,1,29,36,body,dark);oval(13,-39,45,41,"#ffce99",edge);
   face(5,-40,.77);face(39,-40,.62);p("M19 -20Q25 -14 31 -21",null,ink,1.3);
   p("M-42 -23Q-35 -112 39 -76Q66 -61 64 -33L33 -63Q8 -39 -42 -23",glaze(a,-95,78),edge);
   oval(-25,-64,10,9,"#ffe173");rays(-12,10,6,milk)
  }else if(is("seal","lion","walrus")){
   fin("M-53 46Q-122 58 -110 21L-92 17L-104 -11Q-70 -12 -53 46");
   p("M-88 34Q-26 20 -6 -30L67 -10Q87 98 -66 56Z",glaze(coat,-38,105));
   oval(32,-27,52,48,glaze(coat,-74,96),dark);
   face(24,-29,g.eye);face(71,-30,.62*g.eye);
   oval(51,-4,26,17,mix(coat,milk,.74));oval(54,-13,10,6,ink);
   p("M53 -9Q50 4 42 -3M53 -9Q58 4 64 -4M31 -7L3 -12M30 -2L5 2M70 -7L98 -10M70 -3L100 3",null,ink,1.45);
   if(id===22)for(const x of [37,62])local(x,1,g.spread,0,()=>p("M-3 0L4 36L10 0",milk,dark,1.1));
   p("M-6 23Q-49 69 -8 78Q16 68 23 37",body)
  }else{
   const round=is("disc","puff","sun","angel","lure","nautilus"),animal=is("shell","ray"),long=is("eel","pike","swift","neon","sword","sail");
   const H=(round?73:is("whale","bream","tang")?60:long||shark||is("dolphin","flat","ray")?37:52)*g.depth;
   const C=glaze(coat,-H,H*2),jet=glaze(a,-57,114);
   if(is("ray")){
    p("M15 -8Q-21 -114 -100 -108Q-33 -54 -65 0L-120 36L-40 20Q-63 95 -96 104Q-13 111 33 11Z",glaze(coat,-110,200));
    rays(-70,-72,5,trim);rays(-53,65,4,trim)
   }else if(is("eel")){
    p("M2 -31C-118 -36 -48 88 -114 24Q-90 115 -30 51Q-20 23 1 32Z",C);
    rays(-85,51,7,trim)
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
    local(stage<3?-49:-42,0,.64+.35*g.spread,.1*Math.sin(stage),()=>{
     if(stage<3){
      const shape=["M11 0C-47 -50 -81 -55 -78 -5C-82 43 -46 53 11 0Z","M8 0Q-39 -46 -63 -24L-54 1L-62 29Q-32 40 8 0Z","M8 0L-59 -51Q-94 1 -59 47Z"][stage];
      fin(shape);for(let n=-stage;n<=stage;n++)p("M-10 0L-52 "+n*15,null,"rgba(255,249,226,.5)",1.7);return
     }
     if(stage===6&&is("band","perch","puff","tang","koi","disc","cat","lure","spike")){
      fin("M11 0C-18 -9 -52 -78 -72 -39Q-90 -4 -69 41Q-53 77 11 0Z");
      for(let j=-4;j<=4;j++)p("M-12 0Q-42 "+(j*6)+" -67 "+(j*9),null,"rgba(255,237,217,.56)",1.15);
      if(is("band","perch","koi"))p("M-64 -43Q-78 3 -60 43",null,edge,4.2);
      return
     }
     if(stage===6&&is("veil","fan","star","wing","angel","sail")){
      const plume="M13 1C-35 -13 -14 -90 -79 -82Q-61 -59 -75 -42Q-87 -20 -59 -4Q-94 30 -69 73Q-53 54 -38 60C-13 63 -18 13 13 1Z";
      fin(plume);c.clip(new Path2D(plume));
      for(let j=-9;j<=9;j++)p("M-5 0Q-48 "+(j*7)+" -83 "+(j*11),null,j%2?"rgba(255,250,232,.5)":rgba(coat,.5),1.05);
      return
     }
     if(is("veil","fan","star","wing"))fin("M13 1C-35 -13 -14 -87 -77 -77Q-64 -63 -76 -44Q-86 -19 -63 -4Q-94 30 -69 73Q-53 54 -38 60C-13 63 -18 13 13 1Z");
     else if(is("sun"))fin("M4 -44Q-49 -36 -39 31L3 48Z");
     else if(stage===5)fin("M8 1Q-32 -75 -83 -63Q-62 -40 -39 0Q-58 20 -77 60Q-21 56 8 1Z");
     else fin("M14 1Q-9 -46 -71 -59Q-41 -22 -54 -5L-67 52Q-13 42 14 1Z");
     for(let j=-2;j<=2;j++)p("M-8 0Q-42 "+(j*13)+" -59 "+(j*22),null,"rgba(255,249,229,.42)",1.7)
    });
    if(is("spike","puff","lion"))for(let j=0;j<9;j++)local(9,0,.54+.46*g.spread,(j-4)*.26,()=>fin("M-11 -29L0 -93L10 -30Z"));
    else if(!is("blob","whale","flat")){
     local(0,-H+13,.23+.78*g.spread,0,()=>{
      if(is("veil","sail","star","angel"))fin("M-55 14Q-39 -38 -99 -54Q-12 -72 26 -6Z");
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
   if(is("sword","sail"))p("M60 -11L126 -30L67 5",C);
   const outline=animal||is("nautilus","eel")?"M-6 7C-6 -64 96 -67 99 -5C107 54 3 65 -6 7Z":
   stage===0?"M-56 0C-54 -93 94 -91 96 -3C99 79 -58 92 -56 0Z":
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
    if(is("band","angel","perch","shark")||id===42){
     for(let k=0;k<3;k++)local(26-k*33,0,1,0,()=>p("M0 -95Q-32 -11 -3 90L11 90Q-13 -6 15 -90Z",trim,edge,1.1))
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
    local(24,12,.27+.77*g.spread,is("wing")?1.18:-.1,()=>{
     p(is("wing")?"M2 -8Q-53 -27 -95 -4Q-64 51 -2 17Z":"M2 -7C-17 -2 -47 -3 -59 34Q-27 53 4 14",shark||is("dolphin","whale")?C:jet,shark?dark:edge,1.05);
     p("M-7 5Q-32 10 -44 28M-4 12Q-20 26 -37 32",null,"rgba(255,249,229,.44)",1.6)
    })
   }
   if(is("blob"))oval(91,5,16,12,trim,dark);
   if(is("flat"))face(80,-16,.6);
   face(stage===0?44:56,is("hammer")?-40:-5,g.eye);
   if(!animal&&!is("nautilus","eel","hammer","blob","flat")&&stage>0){
    p("M36 -28Q14 -4 33 12",null,rgba(deep,.42),1.45);
    p("M37 -25Q18 -4 34 10",null,"rgba(255,250,232,.4)",1)
   }
   if(stage>=4&&!animal&&!shark)for(let k=0;k<stage-2;k++)oval(34-k*12,-H*.47+4*Math.sin(k*4),2.3,1.6,rgba(milk,.36));
   if(is("cat"))p("M84 9Q105 -5 120 19M83 11Q109 14 114 40",null,dark,1.65);
   if(is("mega","deep","lure"))p("M63 10L78 25L91 6L84 16L78 11L73 18Z",milk,ink,1.25);
   p("M74 9Q83 14 93 9",null,rgba(ink,.88),1.35)
  }
 }
 c.restore();
}
