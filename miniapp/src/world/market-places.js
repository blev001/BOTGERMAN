// Greece and Moscow. Ground and architecture share the same camera as the original yard.
export function trip(s){
 const {id,group,box,ball,cyl,beam,cone,move,tree,flowers,lamp,fence,bench,rock,mountain,sail,arch,tower,block,dome,column,portico,windowAt,doorway,rand,part}=s
 const chalk=0xfff6e1,stone=0xc9a879,blue=0x185abc,red=0xb24128,gold=0xf5bd43,slate=0x244462
 const church=(x,z,r=1)=>group(x,0,z,-.11,r,()=>{
  box(chalk,0,1.34,0,3.8,2.7,3)
  for(const a of [-1,1]){
    windowAt(a*1.16,1.38,1.52,.62,1.08,blue)
    arch(a*1.16,1.89,1.57,.32,.11,blue,.09)
  }
  box(blue,0,.98,1.54,.87,1.96,.14)
  arch(0,1.92,1.62,.45,.05,blue,.12)
  cyl(chalk,0,2.88,0,1.28,1.4)
  part("sphere",blue,0,3.54,0,1.35,1.32,1.35)
  box(chalk,0,5.08,0,.077,.71,.077);box(chalk,0,5.17,0,.4,.077,.077)
 })
 if(id===59){
  for(let i=0;i<36;i++){
   const x=rand()*24-12,z=-6-rand()*12,h=1+rand()*2.2
   box(chalk,x,h/2,z,2,h,2);box(blue,x,h-.7,z+1,.49,.79,.05)
  }
  church(-3,-2);church(3,-7,.69)
  for(let i=0;i<26;i++)flowers(-4+rand()*1.7,1+rand()*1.8,.46,i%2?0xfa1388:0xff78d3)
  sail(2,-4,.71)
 }else if(id===60){
  for(let i=-3;i<=3;i++){
   const x=i*4.4,h=3.8+(i*i%3)*1.8,z=-6-2*Math.cos(i)
   group(x,0,z,i*.12,.91,()=>{
    for(let j=0;j<21;j++)rock(rand()*3.2-1.6,.02,-rand()*2,.52+rand()*.63,h*(.78+rand()*.21),[0x917156,0x806347,0xa08365][j%3])
    box(stone,0,h*.79,-1,3,h*.4,2.5)
    group(0,h*.96,-.41,0,.61,()=>{block(0,0,5,2,stone,5,1);cone(red,0,2.45,0,2.5,1.2);tower(1.7,-.5,3.4,1.25,stone,red,true)})
   })
  }
 }else if(id===61){
  for(let i=-1;i<=1;i+=2)for(let k=0;k<23;k++)rock(i*(6.3+rand()*3),0,-3-rand()*12,1.8,3+rand()*5,0xe6bf8c)
  box(0xe4c984,0,.05,.04,13,.1,4)
  group(-.7,.11,-.16,-.25,1,()=>{
   for(let j=-13;j<=13;j++){
    const u=j/13;box(j%3===0?0x9d4622:0x743c26,j*.193,.43+u*u*.29,0,.2,.79,(1.16-u*u)*1.43)
   }
   box(stone,.8,1.15,0,1.6,.69,1.09)
   for(let i=0;i<4;i++)box(slate,.24+i*.36,1.23,.56,.27,.25,.05)
   beam(0x743c26,[-.5,0,0],[-1.2,3,0],.086)
  })
 }else if(id===62){
  for(let i=-3;i<=3;i++)mountain(i*6,-15,6+rand()*4,7,false)
  for(let j=0;j<5;j++)cyl(stone,-1,.1+j*.16,-2,3.7-j*.25,.17)
  for(let j=0;j<14;j++){
   const a=j*.449,x=-1+2.18*Math.cos(a),z=-2+2.18*Math.sin(a)
   column(x,.84,z,.206,j>=5&&j<9?3.9:.23+rand(),chalk)
   if(j>5&&j<9)beam(chalk,[x,4.92,z],[2.18*Math.cos(a-.449)-1,4.92,-2+2.18*Math.sin(a-.449)],.46)
  }
 }else if(id===63){
  for(let i=0;i<4;i++){
   const x=-4+i*3.06,z=-2-i*1.35
   cyl(chalk,x,1.62,z,1.19,3.24);cone(0xb67842,x,3.85,z,1.4,1.41);box(blue,x,.72,z+1.19,.67,1.42,.09)
   move(x,3.18,z+1.35,()=>{
    for(let j=0;j<12;j++){const a=j*Math.PI/6;beam(0x743827,[0,0,0],[1.73*Math.sin(a),1.73*Math.cos(a),0],.048)}
    ball(0x58231a,0,0,0,.19)
   },(g,t)=>g.rotation.z=t*.18+i)
  }
 }else if(id===64){
  for(let i=-3;i<=3;i++){
   const h=[19,30,22,32,14,24,28][i+3]
   for(let j=0;j<h;j++){
    const c=j%3===1?0x31658a:i===1?0xc89144:0x548aac
    group(i*2.35,.17+j*.34,-9+Math.cos(i)*2,i===0?j*.063:i*.12,1,()=>{
     box(c,0,0,0,2.27,.34,2.36);box(0xa6c4df,0,.16,0,2.29,.032,2.38)
     for(let k=0;k<9;k++)box(rand()<.18?"!#ffe189":slate,k*.23-.94,0,1.185,.14,.22,.022)
    })
   }
  }
 }else if(id===65){
  portico(0,-8,8,4,9,chalk)
  for(let i=0;i<3;i++)box(chalk,0,6+i*.67,-9,4-i,.68,3-i)
  cone(gold,0,9,-9,.35,2.9)
  cyl(stone,0,.28,-1.7,3.7,.57);cyl(0x48bfdf,0,.58,-1.7,3.56,.04)
  for(let j=0;j<16;j++){
   const a=j*Math.PI/8,x=Math.cos(a)*2.65,z=-1.7+Math.sin(a)*2.65
   cone(gold,x,1.21,z,.24,1.23);ball(gold,x,1.87,z,.178)
   beam(gold,[x,1.34,z],[x+.34,1.8,z+.13],.077)
   for(let k=0;k<8;k++){const f=k/8;ball(0x9cffff,x*f,1.2+1.48*Math.sin(f*Math.PI),-1.7+(z+1.7)*f,.048)}
  }
 }else if(id===66){
  box(chalk,0,1.59,-4,4,3.2,3)
  for(let i=-2;i<=2;i++)arch(i*.76,.78,-2.36,.34,1.18,chalk,.48)
  cyl(chalk,0,3.5,-4,1.58,2.2);cone(0xcfd4d9,0,6.1,-4,1.48,3.55)
  dome(0,7.6,-4,.39,gold)
  for(let i=0;i<14;i++)box(chalk,2.1+i*.16,1.58-i*.11,-3,.29,.19,1.6)
 }else if(id===67){
  block(0,-4,14,3.42,red,13,2)
  for(let i=-2;i<=2;i++)tower(i*3,-2.67,4.55+(i%2===0?.97:0),1.74,red,0x38736c,true)
  for(let i=-8;i<=8;i++)box(chalk,i*.74,1.67,-2.29,.088,3.22,.14)
 }else if(id===68){
  for(let i=-4;i<=4;i++)tower(i*2.85,-10,3.7,1.42,red,0x22624a)
  box(red,0,1.19,-10,40,2.4,1.22)
  for(let j=0;j<7;j++)dome(j*.98-2,4.68,-13,.88,gold)
  for(const d of [-1,1]){
   beam(chalk,[0,1.42,-.8],[d*9,2.08,-7],.34,1.05)
   for(let i=0;i<36;i++)cyl(slate,i*d*.25,1.87+i*.018,-.8-i*.172,.023,.8)
   beam(slate,[0,2.28,-.8],[d*9,2.94,-7],.073)
  }
 }else if(id===69){
  for(let i=-4;i<=4;i++)block(i*4,-16,4,5+rand()*3,0xdfb07b,4,4)
  box(stone,0,.08,-6,32,.16,4)
  block(0,-6,7,3,0xebc385,7,2);portico(0,-3.3,6,2.86,5.4,chalk)
  for(const d of [-1,1])for(let i=0;i<6;i++)tree(d*(4+i*.88),-4.1-rand()*4,5.4+rand()*2)
  bench(3.2,2);lamp(-3.79,1.7)
 }else if(id===70){
  for(let i=-4;i<=4;i++)mountain(i*6,-23,10+rand()*5,8)
  for(const side of [-1,1]){
   for(let j=0;j<20;j++)tree(side*(2+rand()*13),-10-rand()*6,2+rand()*4,true)
   tree(side*5.7,1,6.3,true)
   lamp(side*3.95,2,2.4)
   for(let j=0;j<9;j++)ball(0xeff8ff,side*(3.7+rand()),0,1+j*.53,.82,.16+rand()*.32,.8)
  }
  s.chalet(-3.31,-4,5,0xbf6130,.23,false,.85)
  s.chalet(.45,-10,5,0xcb8853,-.25,false,.56)
  s.sign("ШЕРЕГЕШ",-3,2.14,-2.16,2.54,.56,"#8d2231")
  tree(3.2,-2,5.3,true)
  for(let i=0;i<96;i++){
   const f=i/96,a=i*.33,r=.2+f*1.12
   ball(["!#ffdd74","!#ff524a","!#7efcff"][i%3],3.2+r*Math.sin(a),5.03-f*3.82,-2+r*Math.cos(a),.068)
  }
  for(let i=0;i<5;i++){
   const a=i*Math.PI*.4
   beam("!#ffdf67",[3.2,5.35,-2],[3.2+.39*Math.sin(a),5.35+.39*Math.cos(a),-2],.14)
  }
  const height=x=>8.9-.11*x
  beam(slate,[-18,height(-18),-7],[18,height(18),-7],.052)
  for(let j=0;j<5;j++)move(0,0,-7,()=>{
   box(slate,0,-.35,0,.088,.7,.088)
   box(0xe92729,0,-1.23,0,1.52,1.21,1.04)
   box(0xfafaff,0,-.61,0,1.57,.11,1.09)
   for(const side of [-1,1])box(0x80caf5,side*.35,-1.05,0,.61,.62,1.07)
  },(g,t)=>{
   const x=(t*.86+j*7.2+15)%36-18
   g.position.set(x,height(x),-7)
  })
  return true
 }else return false
 for(const d of [-1,1]){
  if(id>63)tree(d*5.4,1.32,4.57)
  for(let k=0;k<9;k++)flowers(d*(3.25+rand()*2.8),2.33+rand()*1.7,.36)
 }
 return true
}
