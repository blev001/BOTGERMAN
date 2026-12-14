const cream=0xffe6bc,stone=0xd6ac7d,brick=0xb44f31,copper=0x398775,slate=0x384051,gold=0xf5ab33
export function monument(s){
  const {id,group,part,box,ball,cyl,beam,cone,move,sign,tree,bush,flowers,lamp,fence,bench,rock,chalet,arch,tower,block,dome,column,portico,windowAt,doorway}=s
  function flag(x,y,z){
    cyl(slate,x,y+.51,z,.026,1.08)
    for(let i=0;i<3;i++)box([0x202136,0xe8392a,0xffbb29][i],x+.394,y+1-.158*i,z,.789,.16,.032)
  }
  function clock(x,y,z,r){
    part("disk",gold,x,y,z,r,.118,r,Math.PI/2)
    part("disk",0x293d54,x,y,z+.064,r*.83,.067,r*.83,Math.PI/2)
    for(const i of [-1,1])beam(cream,[x,y,z+.11],[x+i*r*.48,y+r*(i===1?.37:.5),z+.11],r*.116)
    ball(gold,x,y,z+.12,r*.144)
  }
  function cross(x,y,z){
    box(gold,x,y,z,.074,.57,.07);box(gold,x,y+.091,z,.36,.069,.069)
  }
  function spire(x,z,h,w,c){
    box(c,x,h/2,z,w,h,w)
    for(const side of [-1,1]){
      const a=x+w*.43*side
      box(c,a,h*.52,z+w*.51,.153,h*1.04,.21)
      cone(slate,a,h*1.11,z+w*.51,.148,h*.22)
    }
    for(let j=0;j<3;j++){
      const y=h*(.18+j*.32)
      box(slate,x,y,z+w*.501,w*.52,h*.234,.072)
      box(c,x,y,z+w*.527,.081,h*.251,.088)
      box(cream,x,y+h*.145,z,w*1.16,.128,w*1.13)
    }
    if([3,16].includes(id)){
      const face=z+w*.56
      for(const side of [-1,1]){
        for(let i=0;i<4;i++){
          const q=side*w*(.28+i*.064),v=h*(1.12-.098*(i%2))
          cyl(c,x+q,v*.5,face,.027,v)
          cone(c,x+q,v+.186,face,.056,.39)
        }
        beam(c,[x+side*w*.58,h,face],[x,h*1.46,face],.041)
        for(let j=0;j<3;j++){
          const y=h*(.18+j*.32)
          for(const k of [.085,.19]){
            const a=x+side*w*k
            box(0xc9ae87,a,y,face,.025,h*.21,.027)
            beam(c,[a,y+h*.09,face],[x,y+h*.132,face],.054)
          }
          part("ring",0xb5987a,x+side*w*.119,y+h*.071,face,.104*w,.104*w,.41)
        }
      }
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        beam(c,[x+w*.64*Math.sin(a),h,z+w*.64*Math.cos(a)],[x,h*1.485,z],.037)
      }
    }
    cone(slate,x,h*1.23,z,w*.667,h*.51)
    for(let i=1;i<6;i++)cyl(c,x,h*(1+i*.074),z,w*(.702-.104*i),.079)
    cross(x,h*1.484,z)
  }
  function fountain(x,z,r){
    cyl(stone,x,.216,z,r,.433)
    cyl(0x43b9ce,x,.443,z,r*.926,.057)
    cyl(gold,x,.912,z,r*.17,1.46)
    cyl(cream,x,1.48,z,.63*r,.173)
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5
      for(let i=0;i<8;i++){
        const point=k=>[x+Math.cos(a)*k*r*.108,1.53+Math.sin(k*Math.PI/8)*1.32-k*.122,z+Math.sin(a)*k*r*.108]
        beam(0x86e5f8,point(i),point(i+1),.039)
      }
    }
    move(x,0,z,()=>{
      for(let j=0;j<19;j++)ball(0xc9f9ff,Math.sin(j)*r*.843,.59+.067*(j%3),Math.cos(j)*r*.843,.086)
    },(g,t)=>g.position.y=.12*Math.sin(t*5))
  }
  function bridge(x,z,n,c){
    for(let j=0;j<n;j++){
      const a=x+(j-(n-1)/2)*3.81
      arch(a,0,z,1.89,.492,c,1.53)
      for(const side of [-1,1])cyl(stone,a+side*1.86,.24,z,.48,.62)
    }
    box(c,x,2.52,z,n*3.86,.46,1.56)
    box(cream,x,2.8,z,n*3.89,.13,1.61)
  }
  function tv(moscow){
    const x=moscow?1:-1.6,z=-7,c=moscow?0xb8a5ba:0xe6d6c6
    if(moscow){
      for(let i=0;i<9;i++){
        const a=i*Math.PI*2/9
        beam(c,[x+1.66*Math.sin(a),0,z+1.66*Math.cos(a)],[x,3.55,z],.314)
      }
      cone(c,x,3.97,z,.739,4.76)
      for(let i=0;i<6;i++)cyl(i%2?"!#ffbb64":slate,x,5.14+i*.094,z,.54,.093)
    }else{
      part("sphere",0xa1b7c3,x,4.94,z,.784,.78,.785)
      for(let j=-1;j<=1;j++)cyl(j===0?0x344256:cream,x,4.94+.098*j,z,.8,.087)
    }
    cyl(c,x,2.45,z,.179,4.92)
    for(let j=0;j<9;j++)cyl(j%2?(moscow?"!#ff66b7":0xe44530):cream,x,5.75+j*.193,z,.112-j*.009,.197)
    ball("!#ff3e42",x,7.44,z,.062)
    if(moscow){
      for(let j=0;j<20;j++){
        const a=j*Math.PI/10
        cyl(j%4?"!#ff5db5":"!#fff0ad",x,3.8+j*.064,z,.436-j*.006,.029)
        beam(0xcf8cb8,[x+.41*Math.sin(a),3.7,z+.41*Math.cos(a)],[x+.173*Math.sin(a),5.13,z+.173*Math.cos(a)],.035)
      }
      for(let i=0;i<7;i++)if(i<2||i>4)tree(i*1.72-5.3,-1.74,2.12+i%2*.7)
      lamp(-3.48,1.68);bench(3.21,1)
    }else{
      block(5.18,-5.43,7.2,2.91,brick,7,2,-.12)
      tower(3.03,-5.12,4.59,1.12,brick,0x684d3e)
      clock(3.03,4.01,-4.49,.417)
      group(-3.09,0,-.17,.23,1,()=>{
        cyl(slate,0,.98,0,.136,1.96)
        cyl(0xe4b65d,0,1.84,0,.83,.49)
        for(let i=0;i<3;i++)part("ring",slate,0,2.58,0,.828,.44,.77,.44,i*.85,.35)
        ball(gold,0,2.59,0,.19)
      })
    }
  }
  switch(id){
    case 1:
      group(0,0,-3.18,-.116,1,()=>{
        portico(0,0,6,3.39,7.54,stone,false)
        box(stone,0,4.59,-.76,4.91,.54,2.11)
        box(cream,0,4.9,-.76,5.1,.171,2.18)
        for(const side of [-1,1]){
          portico(side*6.28,0,4,1.95,3.23,stone,false)
          for(const j of [1,2]){
            const a=(j-.5)*.49*side
            ball(copper,a,5.457,-.37,.204,.253,.441)
            beam(copper,[a,5.5,-.17],[a,5.86,.053],.167)
            ball(copper,a,5.87,.083,.116,.135,.18)
            for(const k of [-.118,.118])box(copper,a+k,5.19,-.25,.069,.486,.069)
          }
        }
        cyl(copper,0,5.63,-.69,.2,1.35);part("ring",copper,0,6.42,-.69,.295,.295,.74)
        ball(gold,0,6.45,-.69,.127)
      })
      break
    case 3:
      block(0,-4.63,15,3.4,0xc0ad95,15,3)
      for(const x of [-5,-3.16,3.16,5])spire(x,-4.38,3.51,.94,0x937d66)
      spire(0,-4.07,5.43,1.69,0xb09776)
      clock(0,4.49,-3.16,.56)
      for(const x of [-.7,.7])cyl(copper,x,3.46,-3.12,.13,1.35)
      column(-2.87,.24,-.42,.16,2.43,brick);ball(gold,-2.87,2.98,-.42,.19,.47,.19)
      break
    case 4:case 48:tv(id===48);break
    case 7:
      block(0,-5,15,3.55,0xd1ae87,13,3)
      for(const x of [-5.27,5.27]){
        block(x,-3.82,2.6,4.66,stone,3,3)
        flag(x,4.74,-4.33)
      }
      part("sphere",0x6da6c1,0,4,-5.49,2.13,2.24,2.13)
      for(let j=1;j<=6;j++)cyl(slate,0,4+.293*j,-5.49,2.162*Math.sqrt(1-(j*.145)**2),.052)
      for(let i=0;i<7;i++)part("arch",slate,0,4,-5.49,2.08,2.24,.34,0,i*Math.PI/7)
      portico(0,-2.86,6,2.56,5.26,stone)
      break
    case 8:
      bridge(0,-3.9,5,brick)
      for(let j=-9;j<=9;j++)arch(j*.85,2.84,-3.29,.421,.53,brick)
      box(brick,0,3.86,-3.48,17,.14,.8)
      for(const x of [-2.57,2.57])group(x,2.6,-3.7,0,1,()=>tower(0,0,2.87,1.065,brick,brick,true))
      fence(-7.61,1.34,12,slate)
      break
    case 9:
      rock(0,.29,-10,7.77,3.49,0x648741)
      group(0,2.18,-9.6,.15,1,()=>{
        block(0,0,7.44,2.16,0xba7451,9,2)
        for(const x of [-3.34,-1.47,2.38])tower(x,.32,x<0?2.45:3.26,1.18,brick,slate,true)
      })
      bridge(-.25,-3.84,5,0xc48761)
      for(let j=0;j<7;j++)chalet(j*2.45-7.4,-7.42,3.77,j%2?stone:cream,.1,false,.57)
      break
    case 10:
      group(2.84,0,-4.41,-.49,1,()=>{
        block(0,0,6.35,3.55,stone,6,3)
        portico(0,1.18,6,2.44,5.64,stone)
        dome(0,3.41,-.7,1.7,slate)
      })
      dome(-4,2.35,-7,1.74)
      block(-4,-6,5.37,2.79,cream,6,2)
      bridge(-4,-3.64,2,stone)
      fence(-6.34,1.33,10,slate)
      break
    case 11:
      for(let j=-4;j<=4;j++){
        rock(j*1.44,.13,-6.61,2.24,2.27,0x748476)
        tree(j*1.66,-3.85,1.46+Math.abs(j)*.41,true)
      }
      group(0,1.45,-6.05,.236,1,()=>{
        block(0,0,5.73,2.74,cream,8,3)
        roofHall()
        function roofHall(){for(const side of [-1,1])box(slate,0,3.16,-1.42+side*.84,6.05,.176,2.06,side*.54)}
        for(const [x,h,w] of [[-2.61,3.12,.92],[-1.88,4.65,.96],[.61,3.7,.732],[2.52,4.02,1.16],[3.1,2.46,.63]])tower(x,.14,h,w,0xfff3d9,slate,true)
      })
      break
    case 15:
      group(0,0,-3.31,.158,1,()=>{
        for(const x of [-2.42,2.42])tower(x,0,3.84,1.91,brick,slate,true)
        arch(0,0,0,1.36,1.21,brick,1.51)
        for(let j=0;j<5;j++)box(brick,0,2.83+j*.46,0,4.54-j*.83,.53,1.63)
        for(let j=-2;j<=2;j++)windowAt(j*.56,3.28,.813,.234,.51,stone)
        clock(0,4.36,.864,.36)
      })
      for(const x of [-5.8,5.8])chalet(x,-6,4.3,cream)
      break
    case 20:{
      group(.72,0,-5,-.17,1,()=>{
        cyl(0x9d8162,0,1.92,0,2.44,3.84)
        cyl(0xc9aa87,0,3.79,0,2.58,.22)
        dome(0,3.82,0,2.24,slate)
        for(let k=0;k<12;k++){
          const a=k*Math.PI/6
          group(Math.sin(a)*2.34,0,Math.cos(a)*2.34,a,1,()=>{
            box(0x755a41,0,1.48,0,1.23,2.96,1.18)
            part("gable",stone,0,2.91,0,1.25,1.02,1.19)
            for(const x of [-.22,.22])windowAt(x,1.88,.62,.23,1.36,stone)
            for(const x of [-.55,.55])column(x,0,.62,.102,2.92,stone)
          })
        }
        tower(-3.31,.84,4.41,1.74,0x927966,slate)
        block(3.16,-.6,2.76,4.31,stone,4,2)
        for(let i=0;i<5;i++)spire(2+i*.67,-.44,4.15,.42,0x88765e)
        doorway(-3.31,0,1.8,1.08,1.72)
      })
      break
    }
    case 16:{
      const c=0x716463
      block(0,-5,7.1,3.95,c,7,2)
      for(const x of [-3.34,-2.45,-1.87,1.87,2.45,3.34])spire(x,-4.46,3.66,.61,c)
      spire(-1.35,-3.86,5.57,1.69,c)
      spire(1.35,-3.86,5.57,1.69,c)
      for(const x of [-1.34,0,1.34]){
        box(0x241e31,x,.94,-2.95,1.084,1.87,.093)
        arch(x,0,-2.81,.59,1.38,stone)
        doorway(x,0,-2.81,.87,1.28,0x412c24)
        for(const side of [-1,1]){
          for(let j=0;j<3;j++)beam(c,[x+side*(.66-.064*j),1.71,-2.51],[x,2.68-.156*j,-2.51],.089)
          for(let j=0;j<5;j++)ball(stone,x+side*.61,1.03+j*.16,-2.48,.064)
          cone(0xaa9673,x+side*.604,2.17,-2.53,.1,.76)
        }
      }
      part("disk",0x527b8b,0,3.29,-3,.72,.24,.72,Math.PI/2)
      part("ring",gold,0,3.29,-2.85,.644,.644,.8)
      for(let j=0;j<6;j++)box(cream,0,3.29,-2.82,.041,1.27,.048,0,0,j*Math.PI/6)
      break
    }
    case 17:
      for(let i=0;i<2;i++)arch(i*2.32-1.16,0,-3.82,1.12,1.17,0x685945,2)
      for(const x of [-3.68,3.68]){
        const h=x<0?5.86:5.52
        cyl(0x5d5147,x,h/2,-3.16,1.29,h)
        for(let k=0;k<5;k++)cyl(0x867768,x,1.88+.94*k,-3.16,1.36,.174)
        for(let i=-3;i<=3;i++){
          const a=i*.49
          group(x+1.285*Math.sin(a),0,-3.16+1.285*Math.cos(a),a,1,()=>{
            for(let j=0;j<4;j++){
              const y=2+j*.94
              box(0x2a292c,0,y+.34,0,.39,.73,.11)
              arch(0,y,.031,.24,.46,0x928171,.19)
            }
          })
        }
      }
      for(let j=0;j<2;j++){
        box(0x827665,0,2.42+j*1.32,-3.75,9.42,.27,2.73)
        for(let i=-5;i<=5;i++)arch(i*.822,2.52+j*1.32,-2.53,.39,.69,0x73685e,.63)
      }
      box(0x897863,0,5.03,-3.75,9.52,.38,2.74)
      break
    case 18:case 33:{
      const berlin=id===33,c=berlin?0xc0b29f:0xe1b882
      block(0,-4.18,berlin?9.13:5.63,3.67,c,9,2)
      dome(0,3.43,-4.66,berlin?2.22:2,berlin?copper:stone)
      for(const side of [-1,1]){
        const x=side*(berlin?3.68:2.41)
        if(berlin){block(x,-3.62,1.89,3.77,c,2,3);dome(x,3.78,-4.04,.895)}
        else tower(x,-3.61,4.07,1.13,cream,slate)
      }
      if(berlin){
        arch(0,0,-3.62,1.02,1.38,stone,.95)
        for(const side of [-1,1]){
          for(let j=0;j<2;j++)column(side*(1.26+j*.43),.12,-3.09,.176,2.61,cream)
          part("ring",gold,side*2.19,2.51,-3.97,.41,.41,.52)
        }
        part("gable",stone,0,2.84,-3.5,4.42,1.1,1.41)
      }else{
        portico(0,-3,4,2.13,3.44,c)
        for(let k=0;k<16;k++){
          const a=k*Math.PI/8
          group(Math.sin(a)*1.95,0,-4.66+Math.cos(a)*1.95,a,1,()=>{
            cyl(stone,0,3.62,0,.119,1.44)
            ball(cream,0,4.33,0,.145)
          })
        }
        cyl(cream,0,6.12,-4.66,.47,1.16)
        cone(slate,0,6.99,-4.66,.64,.98)
      }
      cross(0,berlin?8:7.6,-4.66)
      if(berlin)for(const x of [-3.41,3.41])flowers(x,2.21,1.34,0xff5d92)
      break
    }
    case 45:
      for(const side of [-1,1]){
        block(side*5.11,-6.27,4.5,3.21,0xc9a898,5,2)
        block(side*2.35,-4.33,1.93,4.01,0xd3c0a3,2,3)
      }
      arch(0,0,-4.67,1.42,1.76,0xe6ceaa,1.24)
      box(0xe4cda2,0,3.48,-4.67,3.67,.63,1.44)
      for(let j=-4;j<=4;j++)box(stone,j*.35,3.84,-4.13,.205,.28,.36)
      fountain(2.42,-.01,1.24)
      break
    case 49:
      block(0,-8,11,2.95,cream,12,2)
      portico(0,-6.3,8,2.81,7,cream)
      for(let j=0;j<4;j++)box(cream,0,4.23+j*.5,-7.1,3.31-j*.67,.56,1.77)
      cone(gold,0,6.56,-7,.335,2.39)
      fountain(1.27,-1.13,2.34)
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,x=1.27+Math.sin(a)*1.58,z=-1.13+Math.cos(a)*1.58
        cone(gold,x,1.04,z,.307,1.19);ball(gold,x,1.62,z,.141)
      }
      break
    case 50:
      group(0,0,-5.67,-.16,1,()=>{
        cyl(0x862c24,0,.23,0,4.84,.46)
        cyl(0x528698,0,2,0,4.1,3.15)
        for(let i=0;i<28;i++){
          const a=i*Math.PI/14
          column(Math.sin(a)*4.39,.38,Math.cos(a)*4.39,.149,3.07,0xf6c67b)
          for(let j=0;j<3;j++)box(0xffcc89,Math.sin(a+.115)*4.15,1.05+j*.77,Math.cos(a+.115)*4.15,.88,.054,.084,0,a+.115)
          box("!#ffdd8f",Math.sin(a+.115)*4.14,3.03,Math.cos(a+.115)*4.14,.76,.58,.076,0,a+.115)
        }
        cyl(cream,0,3.68,0,4.89,.43)
        cyl(0xbd5030,0,3.95,0,4.79,.16)
        sign("АЛЕКСЕЕВСКАЯ",0,3.69,4.91,3.54,.41,"#efd6b1","#891e22")
        sign("М",0,4.65,4.2,1.16,1.07,"#fff8dd","#df142d")
      })
      break
    case 58:
      group(0,0,-4.08,.45,1,()=>{
        portico(0,1.31,8,3.25,8.15,0xe8c08f)
        for(const x of [-4.075,4.075])for(let j=0;j<15;j++)column(x,.54,-.84-j*1.11, .286,3.25,0xe6bd87)
        for(let j=0;j<3;j++)box(stone,0,j*.135,-7.41,9.13-j*.31,.148,17.54)
        box(cream,0,4.04,-7.41,9,.55,17.54)
        for(const side of [-1,1]){
          for(let j=0;j<34;j++)box(0xba8d62,side*4.5,4.06,1-j*.51,.11,.44,.18)
          for(let j=0;j<6;j++)box(0xe4c28d,side*4.04,4.4+j*.139,-9+j*.73,.67,.141,9-j*1.25)
        }
      })
      for(const side of [-1,1])for(let i=0;i<5;i++)box(0xe5b786,side*(3.28+i*.54),.24,1+Math.sin(i),.87,.52,.79,0,i)
      break
    default:return false
  }
  return true
}
