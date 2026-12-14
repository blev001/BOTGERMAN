// Local architecture and planting, using the same instance batches as the main building.
export function features(s){
 const {id,group,part,box,ball,cyl,beam,cone,rand,pick,tree,flowers,bush,rock,windowAt,arch,chalet,column}=s
 const stone=0xe6bf8c,ivory=0xffefcd,metal=0x203846,copper=0x327868,red=0xb7412b,slate=0x36405b,wood=0x653824,gold=0xf5b830
 const sides=[-1,1]
 function vine(x,y,z,n,pink=false){
   for(let j=0;j<n;j++){
     const a=x+.23*Math.sin(j*1.6),b=y-.14*j
     beam(wood,[a,b,z],[x+.23*Math.sin((j+1)*1.6),b-.14,z],.029)
     for(const side of sides){
       const color=pink&&j%3===0?0xf881a1:pick([0x3e722c,0x679238,0x95b73b])
       part("round",color,a+side*.111,b,z+.034,.137,.063,.071,.38,.16,side*.53)
     }
   }
 }
 function cornice(x,y,z,w,c){
   for(const k of [-1,0,1])box(k?c:ivory,x,y+.095*k,z,w+(k+1)*.142,.092,.23+.067*k)
   for(let i=0;i<w*4;i++)box(c,x-w/2+.24*i,y-.23,z,.117,.15,.147)
 }
 function balcony(x,y,z,w){
   box(wood,x,y,z,w,.16,.73)
   for(let i=0;i<=w*8;i++)box(wood,x-w/2+i/8,y+.31,z+.33,.046,.53,.065)
   box(wood,x,y+.56,z+.32,w,.07,.08)
   for(let i=-1;i<2;i++){
     box(0xa84620,x+i*w*.31,y+.39,z+.45,w*.26,.2,.18)
     flowers(x+i*w*.31,z+.46,w*.125,i?0xf13354:0xff9f22,y+.42)
   }
 }
 function chairs(x,z){
   cyl(metal,x,.49,z,.056,.98);cyl(wood,x,.94,z,.534,.064)
   for(const side of sides){
     const u=x+side*.75
     box(wood,u,.47,z,.45,.07,.47)
     for(const k of sides){
       box(metal,u+side*.2,.49,z+k*.183,.037,.98,.04)
       box(metal,u-side*.2,.226,z+k*.183,.037,.45,.04)
     }
     box(wood,u+side*.2,.83,z,.07,.27,.47)
     cyl(ivory,x+side*.213,1.053,z,.096,.18)
   }
 }
 function bike(x,z,color){
   for(const k of sides){
     part("ring",metal,x+k*.46,.354,z,.34,.34,.51)
     for(let j=0;j<7;j++)box(0xb7bdba,x+k*.46,.354,z,.014,.66,.014,0,0,j*.449)
     beam(color,[x+k*.46,.354,z],[x-.12,.33,z],.046)
     beam(color,[x+k*.46,.354,z],[x+.22*k,.75,z],.036)
     beam(color,[x-.12,.33,z],[x+.22*k,.75,z],.048)
   }
   box(color,x,.75,z,.5,.054,.043);box(metal,x-.24,.82,z,.271,.086,.102)
   cyl(metal,x+.21,.863,z,.03,.256);box(metal,x+.21,1,z,.05,.05,.47)
 }
 function cliff(x,y,z,r,h,c){
   for(let j=0;j<12;j++){
     const a=x+.08*Math.sin(j*.55),v=r*(.9+rand()*.16)
     part("rock",j%4===0?0x917159:c,a,y+(j+.1)*h/12,z,v,h*.085,v*.74,0,rand()*.28,.033,3)
   }
   bush(x,z,.43,y+h)
 }
 function truss(x,y,z,n,w,h){
   for(let j=0;j<n;j++){
     const u=x+j*w
     beam(metal,[u,y,z],[u+w,y+h,z],.047)
     beam(metal,[u,y+h,z],[u+w,y,z],.047)
     cyl(metal,u,y+h/2,z,.031,h)
   }
   for(const k of [0,h])box(metal,x+n*w*.5,y+k,z,n*w,.062,.087)
 }
 switch(id){
  case 0:
   group(-1.85,0,-2.95,.26,1,()=>{
    arch(0,.01,1.85,1.31,1.87,wood,.18)
    for(let i=-5;i<=5;i++)box(0x743523,.205*i,1.18,1.822,.022,2.24,.045)
    for(const i of sides)vine(i*2.88,3.37,1.88,16,true)
   })
   break
  case 1:
   group(0,0,-3.18,-.116,1,()=>{
    cornice(0,4.27,.476,8.48,stone)
    for(let j=-7;j<=7;j++)box(0xbe8f5e,j*.286,4.61,.327,.122,.281,.07,0,0,Math.sin(j)*.68)
    for(let k=-2;k<=2;k++)box(0x957851,k*1.508,.064,1.87,.058,.021,3.6)
    for(const side of sides){part("ring",copper,side*.45,5.23,-.81,.307,.307,.68,0,1.57);beam(copper,[0,5.71,-.81],[side*.54,5.48,-.17],.073)}
   })
   break
  case 2:
   truss(-10,2.17,-2.98,40,.5,.44)
   for(let i=-3;i<=3;i++){
     const x=3.37*i
     for(const k of sides)beam(copper,[x,.87,-3.01],[x+k*1.3,2.15,-3.01],.16)
     for(const y of [.23,1.78,2.02])box(0xc59c49,x,y,-3.12,.48,.074,.44)
   }
   for(let i=0;i<5;i++){
     const z=2.9-i*2.42
     cyl(metal,-3.35,2.46,z,.101,4.92)
     for(const side of sides)beam(metal,[-3.35,3.65,z],[-3.35+side*1.32,4.87,z],.095)
     box(0x9b663d,-3.31,5.12,z,3.41,.183,2.46)
     box("!#ffe583",-3.31,4.76,z,1.11,.087,.24)
   }
   break
  case 3:
   for(let i=-8;i<=8;i++){
     const x=i*.883
     if(!i)continue
     arch(x,0,-4.33,.412,.81,0xae9074,.26)
     part("gable",stone,x,3.39,-4.46,.86,.72,.24)
     cone(slate,x,4.13,-4.46,.049,.46)
   }
   for(const x of [-7,-5.7]){cyl(0xb98967,x,2.77,-7,.45,5.54);ball(copper,x,5.68,-7,.453,.57,.453);cone(copper,x,6.31,-7,.098,.39)}
   break
  case 4:
   for(let i=0;i<12;i++){
     const a=i*Math.PI/6
     box(0x5c5758,-1.6+.806*Math.sin(a),4.93,-7+.806*Math.cos(a),.046,.34,.05)
     box(0xd29941,-3.09+.84*Math.sin(a),1.81,-.17+.84*Math.cos(a),.022,.47,.03)
   }
   for(let i=-3;i<5;i++)arch(4.96+i*.77,0,-4.8,.36,.83,red)
   break
  case 5:
   group(0,0,-1.31,.249,1,()=>{
     for(let i=-7;i<8;i++){
       const x=1.39*i
       part("disk",0x9a8b7b,x,3.18,0,.172,1.38,.171,0,0,1.571)
       if(Math.abs(i)>2)for(let k=0;k<11;k++)box(pick([0x11608a,0xffcb22,0xfffeec,0xe83944]),x+rand()-.5,.24+rand()*2.38,.24,.062,.23+rand()*.591,.072,0,0,rand()*3)
     }
   })
   break
  case 6:
   for(const k of sides)for(let j=0;j<9;j++){
     const z=-.94-j*1.46
     cyl(wood,k*3.59,.41,z,.112,1.44)
     for(const y of [.77,.92])cyl(metal,k*3.59,y,z,.129,.067)
   }
   break
  case 7:
   for(const side of sides){
     for(let i=0;i<9;i++)flowers(side*(2.9+i*.42),.59,.34,i%2?0xffde37:ivory)
     tree(side*7.18,-1,4.4,false)
     cornice(side*5.27,4.54,-3.61,2.63,stone)
   }
   for(let i=1;i<8;i++)box(0xd8bc95,0,.03*i,-1.8-i*.11,5.69-i*.09,.056,.14)
   break
  case 8:case 9:
   for(let j=-10;j<=10;j++)box(id===8?red:stone,j*.87,3.04,-3.024,.148,.49,.162)
   if(id===8){
     for(const x of [-2.57,2.57])for(let i=0;i<8;i++){
       const a=.7854*i
       box(0x572d25,x+.587*Math.sin(a),4.5,-3.7+.587*Math.cos(a),.124,.38,.083,0,a)
       cone(red,x+.614*Math.sin(a),5.81,-3.7+.614*Math.cos(a),.167,.72)
     }
     truss(-2,3.92,-3.28,8,.5,.45)
   }else for(let j=-6;j<=6;j++)tree(j,-9.62,1.6+rand(),false,1.26)
   break
  case 10:
   group(2.84,0,-4.41,-.49,1,()=>{cornice(0,3.31,.26,6.44,stone);for(let i=-4;i<=4;i++)arch(i*.681,0,.177,.29,1.19,stone)})
   break
  case 11:
   for(let j=-8;j<=8;j++)tree(j*.769,-2.76,.81+rand()*.81,true)
   for(const k of sides)for(let j=0;j<8;j++)flowers(k*(2.38+rand()*2),3.22+rand()*2,.45,j%2?0xffdb29:ivory)
   break
  case 12:
   group(1.31,0,-4.3,-.28,1.08,()=>{
     balcony(0,2.27,1.97,5.19)
     for(let i=-3;i<=3;i++)box(wood,i*.81,2.1,1.68,.105,3.69,.105)
     for(const k of sides)beam(wood,[k*2.38,.13,1.709],[k*.89,2.28,1.709],.123)
   })
   break
  case 13:
   for(let j=0;j<5;j++)for(const side of sides){
     const z=3.79-j*3.64,x=side*3.29
     for(let a=-2;a<=2;a++)for(let b=0;b<8;b++)box((a+b)%2?ivory:0x146cd5,x+.17*a,4.71-b*.19,z,.173,.193,.041)
     for(let i=0;i<12;i++)box(0xb17539,side*3.92,.93,z+i*.202-1.11,1.25,.022,.193)
   }
   break
  case 14:
   chalet(-3.55,-6,5.14,0xd4b477,.23,false,.51)
   for(let i=0;i<13;i++)tree(i*.48-1,-9,2.46+rand()*3,true)
   for(let i=0;i<9;i++)rock(i*.54-2.2,-.01,-4.64,.55,.18,0xab9f86)
   break
  case 15:
   group(0,0,-3.31,.158,1,()=>{
    for(let i=-2;i<=2;i++){const y=4.98-.43*Math.abs(i);box(red,i*.46,y-.39,0,.364,.99,1.79);cone(slate,i*.46,y+.29,0,.146,.5)}
    for(let i=0;i<2;i++)box(0xa27450,0,2.6+i*.312,.91,4.41,.088,.093)
   })
   break
  case 16:
   for(const side of sides)for(let j=0;j<5;j++){
     const x=side*(2.16+j*.303)
     beam(0x897358,[x,1.3,-2.86],[side*1.77,4.72-j*.25,-3.61],.104)
     cone(0x685845,x,3.05-j*.212,-2.81,.126,1.13)
   }
   break
  case 17:
   for(const x of [-3.68,3.68])for(let j=-4;j<=4;j++){
     const a=j*.395
     group(x+1.316*Math.sin(a),0,-3.16+1.316*Math.cos(a),a,1,()=>{
       for(let i=0;i<7;i++)box(i%2?0x76644b:0x84735e,0,.132+i*.244,0,.502,.221,.095)
       column(.26,1.96,0,.065,3.54,0x9a8668)
     })
   }
   break
  case 18:case 33:
   for(let j=-1;j<2;j++)arch(j*.89,0,-2.91,.411,1.27,stone,.27)
   if(id===33)for(const k of sides){
     box(0x46935e,k*3.67,.132,.952,3.5,.268,1.43)
     for(let i=0;i<10;i++)flowers(k*(2.35+i*.33),.99,.23,i%2?0xf8a0d4:0xf93770,.263)
   }
   break
  case 19:case 24:
   for(let j=0;j<5;j++){
     cliff(4.34+j*.81,0,-2-j*1.71,1.182,4.17+Math.sin(j*2.15),0xb28b64)
     if(id===19)cliff(-5.3-j*.9,0,-3-j,1.6,4.1+j*.33,0x9c7658)
   }
   break
  case 20:
   group(.72,0,-5,-.17,1,()=>{
    for(let j=0;j<5;j++){
      const x=2.21+j*.53
      windowAt(x,2.52,-.367,.374,2.56,0x987653)
      beam(stone,[x-.217,3.67,-.23],[x,4.24,-.23],.072)
      beam(stone,[x+.217,3.67,-.23],[x,4.24,-.23],.072)
    }
   })
   break
  case 21:
   for(let j=-16;j<=16;j++){
     const x=.49*j,y=3.24+x*x*.035
     beam(metal,[x,y,0],[x+.49,3.24+(x+.49)**2*.035,0],.021)
     ball("!#ffd277",x,y-.094,0,.063)
   }
   for(let j=0;j<4;j++)cyl(j%2?0x9b7855:0xfafcff,3.44,.62-j*.146,2.52,1.12-j*.113,.15)
   break
  case 22:
   for(let i=0;i<36;i++)rock(5*rand()-4.67,.02,.28+rand()*1.94,.087+rand()*.16,.096,0x93664e)
   break
  case 23:
   for(const k of sides)for(const x of [3.8,4.55]){cyl(0x71443a,k*x,5.49,-4.76,.29,2.29);cyl(0x463d3a,k*x,6.6,-4.76,.312,.126)}
   cornice(0,5.51,-3.69,10.4,0xa88779)
   for(let j=-3;j<3;j++)beam(metal,[j*1.53+1,.89,.09],[(j+1)*1.53+1,.89,.09],.049)
   break
  case 25:
   for(const side of sides)for(let j=0;j<15;j++){
     const x=side*(1+j*.35),y=4.34+j*.125
     beam(metal,[x,y,.98],[x+side*.35,y+.125,.98],.024)
     ball("!#ffcd56",x,y,.98,.054)
     if(j%2===0)part("peak",j%4?ivory:0x2965d6,x,y-.213,.98,.175,.42,.028,0,0,Math.PI)
   }
   break
  case 26:
   for(let i=0;i<17;i++){
     const x=rand()*11-5.5,z=-rand()*5.13
     beam(wood,[x,0,z],[x+.026,.16,z],.016)
     ball(0xebebda,x,.196,z,.12,.064,.083);ball(0x242436,x+.074,.271,z,.061)
   }
   break
  case 27:
   for(let j=0;j<23;j++){
     const x=(j%2?1:-1)*(1.32+rand()*2.68),y=rand()*2.46
     rock(x,y,-y*.9,.52+rand()*.7,.56,0x4c5d47);bush(x,-y*.9,.53,y+.22)
   }
   break
  case 28:
   for(let j=0;j<240;j++){
     const x=rand()*6.2-3.1,z=rand()*11-6
     part("peak",pick([0xc49945,0xf7c654,0xb6b52d,0x819b2a]),x,.048,z,.048,.22,.022,1.56,rand()*6)
   }
   break
  case 29:
   for(let j=-2;j<=2;j++){
     const x=j*3.59,z=-3.87+Math.abs(j)*.45
     group(x,0,z,-.093*j,1,()=>{
       const color=[0xe99c66,0xe29d89,0xf0af6c,0xbfd186,0xf3daaa][j+2]
       for(let i=0;i<5;i++)box(color,0,3.86+i*.27,0,3.52-i*.592,.3,.239)
       cornice(0,3.69,.13,3.44,ivory);windowAt(0,4.48,.15,.46,.54)
       for(const k of sides)part("ring",ivory,k*.83,4.21,.163,.223,.223,.69)
     })
   }
   break
  case 30:bike(-2.39,.76,0xdc2f1e);bike(-3.06,1.03,0x166c8a);break
  case 31:
   truss(-5.96,5.1,-3.12,26,.456,.416)
   for(const side of sides){
     for(let i=0;i<9;i++){
       const x=side*(i*.52+.32)
       part("disk","!#ff5247",x,4.97,-2.91,.083,.094,.084,1.57)
       if(i%2===0)beam(0xd9492a,[side*1.46,3.2,-2.84],[x,4.92,-2.84],.072)
     }
   }
   break
  case 32:
   for(const k of sides){
     for(let i=0;i<3;i++)vine(k*(1.97+i*.38),5.31,-.93,9+i*3,true)
     for(let i=0;i<3;i++)box(stone,k*.677,1.12+i*.79,-1.364,.871,.033,.08)
     windowAt(k*.68,2.39,-1.43,.681,1.16,wood)
   }
   cornice(0,5.149,-1.57,5.24,stone)
   break
  case 34:
   for(let i=-1;i<=1;i++)for(let j=1;j<=6;j++){
     const x=i*5+1.23,z=-7.55+Math.abs(i)*1.58
     box(0xe69362,x,j*.947,z,2.097,.42,.682)
     if(j%2===0)flowers(x,z+.34,.59,0xff4276,j*.947+.19)
   }
   for(let i=-8;i<=8;i++)flowers(i*.61,.22,.391,i%3?0xff77ae:0xfad250)
   break
  case 35:
   truss(-2.5,2.76,-.38,20,.25,.109)
   for(let j=-8;j<=8;j++)ball("!#ffd061",j*.298,2.78,-.236,.047)
   for(const k of sides){cyl(wood,k*3.02,.52,-.61,.39,1.04);bush(k*3.02,-.61,.41,.92);flowers(k*3.02,-.61,.55,0xee4676,1.27)}
   break
  case 36:
   for(let i=0;i<8;i++)rock(-2.88+rand()*1.9,rand()*1.1,-2,.68,1.43,0x56697d)
   cyl(gold,-1.91,3.44,-1.93,.074,2.92);box(gold,-1.91,4.31,-1.93,1.08,.104,.119)
   part("ring",gold,-1.91,4.31,-1.93,.331,.331,.67)
   for(let i=0;i<12;i++)box(gold,-1.91,4.31,-1.93,.017,.914,.026,0,0,i*Math.PI/12)
   break
  case 37:case 40:
   for(let j=-14;j<=14;j++){
     const x=j*.39
     if(Math.abs(x)<2)continue
     for(let k=0;k<8;k++){
       const u=x+rand()*.41,z=1.09+rand()*.31
       beam(0x62782f,[u,.06,z],[u+.11,.39+rand()*.62,z],.025)
     }
   }
   break
  case 38:
   for(let i=0;i<185;i++){
     const x=rand()*12-6,z=rand()*6-2
     if(Math.abs(x-Math.sin(z))<1.38)continue
     part("peak",pick([0xb93693,0xe6739f,0x8e38ad]),x,.42,z,.078,.84,.069,.37,rand()*3)
   }
   break
  case 39:
   for(let j=0;j<12;j++){const x=-9+j*.721;rock(x,0,-13,1.36,.41,0x7d7056);tree(x,-14,1.9+rand()*2.16,false,.28)}
   break
  case 41:
   group(5.15,0,-4.33,-1.26,1,()=>s.portico(0,0,9,3.69,11,ivory,false))
   break
  case 42:
   for(const k of sides)chairs(k*3.03,1.96)
   break
  case 43:
   truss(-4.3,3.12,-4.12,20,.43,.383)
   for(const k of sides)for(let i=0;i<12;i++){
     const x=k*(3.52+rand()*.41),z=-i*.661
     box(i%2?"!#ffdd8a":"!#edd9ae",x,1.04,z,.089,1.79,.537)
     for(let j=0;j<4;j++)box(0xb1774a,x*.89,.011+j*.001,z+.138*j,.06+.075*rand(),.018,.116,0,.73)
   }
   break
  case 44:
   bike(2.07,.58,0xda3124);chairs(-2.96,2)
   for(let i=0;i<7;i++)vine(-3.68+.21*i,4.77,-.34,13,true)
   break
  case 45:
   for(const x of [-2.33,2.33])for(let i=-2;i<3;i++)box(stone,x+i*.48,4.13,-4.16,.301,.454,.48)
   break
  case 46:
   cyl(ivory,1.67,3.13,-3.61,.105,6.26)
   for(let j=0;j<26;j++)cyl(0x297ccc,1.67,.26*j,-3.61,.113,.13)
   for(let j=0;j<4;j++){
     box(wood,1.67,3.31+j*.77,-3.61,2.57-j*.27,.083,.087)
     for(const side of sides)part("gable",side>0?red:0x297ccc,1.67+side*(1-.12*j),3.37+j*.77,-3.61,.397,.318,.078)
   }
   break
  case 47:
   part("gable",ivory,0,5.54,-4.14,10.7,1.63,1.98)
   for(const k of sides)beam(red,[0,7.19,-3.11],[k*5.4,5.55,-3.11],.119)
   cyl(red,-5.22,3.83,-5,.431,7.66);cyl(wood,-5.22,7.58,-5,.514,.24)
   break
  case 48:
   for(let j=0;j<14;j++){bush(-6+j*.94,-3,.74);if(j%2===0)ball("!#ffdb85",-6+j*.94,.81,-3,.041)}
   break
  case 49:
   for(let i=0;i<16;i++){
     const a=i*Math.PI/8,x=1.27+Math.sin(a)*1.58,z=-1.13+Math.cos(a)*1.58
     for(const k of sides)beam(gold,[x,1.35,z],[x+k*.184,1.52+.19*Math.sin(i),z+.11],.09)
   }
   break
  case 50:
   for(let i=-3;i<=3;i++)box(0x9a462c,0,.152+.042*i,-.41-.149*i,7.4-.26*i,.073,.161)
   break
  case 51:
   group(2.41,0,-1.16,.26,1,()=>{
     box(wood,0,1.46,0,4.26,2.93,2.17)
     for(let j=-3;j<=3;j++)windowAt(j*.594,1.94,1.14,.466,.95,0xcb9962)
     box(wood,0,2.89,1.27,4.59,.138,.65)
     for(let j=-11;j<=11;j++)ball("!#ffcf6a",j*.189,2.72,1.53,.036)
   })
   break
  case 52:
   group(0,0,-6,.14,1,()=>{
    for(let i=-3;i<=3;i++){
     windowAt(i*2,1.61,1.628,1.18,.79,ivory)
     for(const side of sides)beam(ivory,[i*2+side*.67,.11,1.661],[i*2-side*.67,1.12,1.661],.059)
    }
   })
   break
  case 53:
   for(let j=-8;j<=8;j++){
    const x=j*.629,z=-1.49+.215*x
    cyl(0x615142,x,.301,z,.25,.61);bush(x,z,.353,.516)
   }
   break
  case 54:
   group(0,0,-2.41,.215,1,()=>{for(const k of sides){
     const x=3.81*k
     for(let i=0;i<5;i++)box(i%2?0x888280:ivory,x,3.4+i*.058,.881,2.039,.053,.29)
     box(0xfaf9ee,x,4.51,.162,.971,.55,.281)
     part("disk",metal,x,4.51,.32,.227,.072,.227,1.57)
   }})
   break
  case 55:case 57:
   for(const k of sides){
     const x=k*2.39
     if(id===55){
       part("ring",wood,x,.52,1.21,.92,.92,2.27,1.571)
       cyl(metal,x,.25,1.21,.691,.413);bush(x,1.21,.341,.386)
     }else{
       for(const t of sides)beam(wood,[x+t*.669,0,1.35],[x,1.97,1.35],.094)
       for(const t of sides)beam(metal,[x,1.91,1.35],[x+t*.144,.56,1.44],.022)
       box(red,x,.531,1.44,.51,.063,.389)
     }
   }
   break
  case 56:
   for(let j=-8;j<=8;j++)if(Math.abs(j)>3)vine(.582*j,5.31,-2.03,12+Math.floor(rand()*16))
   for(let i=0;i<17;i++)bush(i*.6-4.8,-1.81,.42)
   break
  case 58:
   for(let i=0;i<29;i++){
     const x=rand()*12-6
     if(Math.abs(x)>2.47)rock(x,.06,rand()*3.2,.11+rand()*.47,.163,0xe5cc8d)
   }
   break
 }
}
