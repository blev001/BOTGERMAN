const grass=0x9aba50
const wild=[0,7,11,12,14,19,22,24,26,27,28,36,37,38,39,40,52,58,60,61,62,66,67,68,69]
const lakes=[6,8,9,10,14,22,26,37,39,40,59,61,64,68,69]
export function landscape(s){
  const {id,shade,part,box,ball,cyl,cone,beam,group,move,rand,pick,night,dusk,snow}=s
  const nature=wild.includes(id),water=lakes.includes(id),sea=id===22||id===26||id===59||id===61
  const pineForest=[12,14,19,21,24,27,36].includes(id)
  const autumn=[9,24,40,44,47,57].includes(id)
  const foliage=autumn?[0xe98632,0xc34023,0xffb637,0xe25632]:[0x428e44,0x6da639,0x7fbb40,0x2d814d,0x609f43]
  const bark=0x6b4034,leaf=()=>pick(foliage)
  function tree(x,z,h,pine=pineForest,y=0){
    const c=leaf()
    if(!y&&z>-8)shade(x,z,h*.67,h*.48)
    const trunk=h*.033
    cyl(bark,x,y+h*.286,z,trunk,h*.572)
    for(let i=0;i<7;i++){
      const a=i*2.39,b=Math.sin(a),d=Math.cos(a)
      beam(i%2?0x673620:0x88543b,[x+b*h*.067,y+.06,z+d*h*.067],[x+b*trunk*.64,y+h*(.12+i*.044),z+d*trunk*.64],trunk*.59)
      if(!pine){
        const top=[x+b*h*.13,y+h*(.52+i*.042),z+d*h*.135]
        beam(0x5c362a,[x,y+h*(.24+i*.039),z],top,trunk*.82)
        beam(0x5c362a,top,[top[0]+d*h*.09,top[1]+h*.145,top[2]+b*h*.108],trunk*.45)
      }
    }
    if(pine){
      for(let j=0;j<3;j++){
        const w=h*(.24-.046*j),l=h*(.51-.065*j),a=y+h*(.44+j*.177)
        const close=z>-11||h>5
        const hue=[0x14523e,0x206c44,0x408d52][j]
        part("fir",hue,x,a,z,w*.73,l,w*.73,0,j)
        if(close)part("boughs",hue,x,a,z,w*1.17,l,w*1.17,0,j+x)
        if(snow)part(close?"boughs":"fir",0xecf7ff,x,a+.046*h,z,w*1.06,l*.85,w*1.06,0,j+x)
      }
    }else{
      for(let j=0;j<6;j++){
        const k=j*2.4,r=h*(.141+rand()*.078),a=x+Math.sin(k)*h*.135,b=z+Math.cos(k)*h*.115
        const v=y+h*(.52+.063*j)
        if(j<3)beam(bark,[x,y+h*.33,z],[a,v,b],h*.041)
        part(z>(id===28||id===37?-5:-11)?"leaves":"round",j===5?leaf():c,a,v,b,r,r*1.14,r,.2,k)
        if(z>-6&&![28,37,41].includes(id))for(let l=0;l<2;l++){
          const angle=l*1.86+k
          part(l<2?"leaves":"round",l%2?c:leaf(),a+r*.78*Math.cos(angle),v+r*.52*Math.sin(2*angle),b+r*.68*Math.sin(angle),r*.47,r*.57,r*.53,k,l)
        }
        if(snow)ball(0xf7fbff,a,v+r*.79,b,r*.9,r*.38,r*.84)
      }
    }
  }
  function bush(x,z,r=.46,y=0){
    if(!y)shade(x,z,r*4,r*2.6)
    for(let i=0;i<4;i++)part(i===2?"leaves":"round",leaf(),x+(i-1.5)*r*.48,y+r*.49,z+rand()*.19,r*.67,r*(.58+rand()*.42),r*.69,0,i)
  }
  function flowers(x,z,r=.5,c=pick([0xffc829,0xfd5363,0xfff8d7,0xe579cb]),y=0){
    for(let j=0;j<7;j++){
      const a=x+(rand()-.5)*r*2,b=z+(rand()-.5)*r,l=.13+rand()*.21
      box(0x548321,a,y+l*.5,b,.025,l,.026)
      for(let n=0;n<5;n++){
            const angle=1.2566*n
            part("peak",c,a+.048*Math.sin(angle),y+l,b+.048*Math.cos(angle),.041,.087,.036,.95,angle)
          }
      if(j%2===0)ball(0xffcb22,a,y+l+.033,b+.052,.035)
    }
  }
  function fence(x,z,n,color=0x995733){
    for(let j=0;j<=n;j++){
      box(color,x+j*1.27,.51,z,.144,1.02,.148)
      box(0xedbc83,x+j*1.27,1.03,z,.16,.048,.16)
    }
    for(const y of [.37,.77])box(color,x+n*.635,y,z-.058,n*1.27,.125,.11)
  }
  function lamp(x,z,h=2.7){
    shade(x,z,1.42,.84)
    const metal=0x283846,light=night||dusk?"!#ffdf80":"!#fff1c8"
    cyl(metal,x,h*.4,z,.052,h*.8)
    cyl(metal,x,h*.116,z,.106,h*.232)
    for(const y of [.22,.72,.79,.974])cyl(metal,x,y*h,z,y>.76?.213:.096,.081)
    cyl(light,x,h*.88,z,.171,h*.19)
    for(const side of [-1,1])box(metal,x+side*.143,h*.88,z+.111,.035,h*.195,.035)
    cone(metal,x,h*1.025,z,.287,h*.126)
    ball(0xd9a146,x,h*1.105,z,.067)
  }
  function bench(x,z,yaw=0){
    shade(x,z,3.8,1.6)
    group(x,0,z,yaw,1,()=>{
      for(const i of [-1,0,1]){
        box(0xac5d31,0,.49,i*.16,1.9,.084,.144)
        box(0xc57535,0,.86+i*.154,-.231,1.9,.134,.066)
      }
      for(const i of [-.69,.69]){
        box(0x304353,i,.51,-.272,.077,1.02,.07)
        box(0x304353,i,.233,.18,.079,.466,.079)
      }
    })
  }
  function rock(x,y,z,r,h,c=0x868585){
    part("rock",c,x,y,z,r,h,r*.87,rand()*.19,rand()*3,.17*rand(),id===22&&c===0xf5ebce?13:2)
  }
  function mountain(x,z,h,w,ice=true){
    const c=pick([0x577391,0x687e8b,0x466581,0x70829b])
    const rot=rand()*3,lean=(rand()-.5)*.49
    part("ridge",c,x,h*.46,z,w,h*1.08,w*.82,0,rot,lean)
    if(ice){
      const top=x-Math.sin(lean)*h*.372+Math.cos(rot)*w*.12
      part("ridge",0xecfaff,top,h*(.46+.372*Math.cos(lean)),z,w*.338,h*.361,w*.283,0,rot,lean)
      for(let j=0;j<4;j++)part("rock",j%2?0xa9bfca:0xd9e8e9,top+w*(j-1.5)*.108,h*(.69+.089*rand()),z+.147*w,w*.146,h*(.08+rand()*.123),.136*w,0,rot+.15*j,j%2?.274:-.21)
    }
    for(let i=0;i<5;i++)rock(x+(rand()-.5)*w,0,z+w*.33,w*.39,h*(.22+rand()*.39),c)
  }
  function sail(x,z,k=1){
    move(x,0,z,()=>{
      group(0,0,0,.17,k,()=>{
        ball(0x97442f,0,.065,0,1,.195,.34)
        box(0xfef1de,0,.162,0,1.62,.16,.48)
        cyl(bark,0,1,0,.026,2.1)
        for(let i=0;i<16;i++){
          box(0xfff4cd,-.067-i*.021,1.94-i*.098,0,.07+i*.042,.101,.038)
          box(0xea5833,.082+i*.017,1.647-i*.08,0,.05+i*.033,.09,.04)
        }
      })
    },(g,t)=>{g.position.x=x+Math.sin(t*.12)*1.5;g.rotation.z=Math.sin(t*1.4)*.03})
  }
  function terrain(){
    const wood=id===13,sand=sea||id===58||id===52,green=nature&&!sand&&!snow
    const base=wood?0x814231:snow?0xe5f2fb:sand?0xe9be84:green?grass:0xa79385
    const floor=wood?8:snow?13:sand?15:green?autumn?12:0:
      [2,34,41,51].includes(id)?14:[7,10,18,33,49,50,53,54,55,59,63,65].includes(id)?5:4
    part("box",base,0,-.3,water?10:0,80,.59,water?18:75,0,0,0,floor)
    if(water){
      s.waterPlane(sea)
      if(!sea&&!green)box(0xd6c4ac,0,.024,1.02,52,.21,.38)
    }
    if(nature){
      if(green&&![7,11,14,38,39].includes(id)){
        for(let j=0;j<13;j++)part("round",pick([0xd8ae6e,0xe6bf7d,0xe9c887]),(rand()-.5)*3,.003,4.52+rand()*.65,3.98,.018,1.14+rand()*.62,0,0,0,1)
        for(let i=0;i<95;i++){
          const x=rand()*17-8.5,z=1.18+rand()*6.2
          if(z>3&&z<6.4&&Math.abs(x)<4)continue
          const hue=leaf(),height=.12+rand()*.18,yaw=rand()*3
          for(let k=0;k<6;k++)part("peak",hue,x+.055*Math.sin(k),height*.35,z+.043*Math.cos(k),.016,height*(.57+.121*k),.024,k*.113,yaw+k,.22)
        }
      }
      for(let i=0;i<122;i++){
        const r=.022+rand()*.081
        rock(rand()*13-6.5,.008,1.35+rand()*6.1,r,r*.42,pick(snow?[0xd8e6f4,0xffffff]:[0xf5d499,0xc08d61,0xaf8143]))
      }
    }
    if(night){
      for(let i=0;i<100;i++)ball("!#fff9c2",rand()*52-26,3+rand()*18,-34,.018+rand()*.047)
    }
    if(id===70)return
    if(!sea&&id!==13){
      if(nature&&id!==7||[9,15,21].includes(id)){
        for(let i=-5;i<=5;i++)mountain(i*6,-23-rand()*7,(pineForest||id===11?7:id===0?5.3:2.4)+rand()*4.1,5+rand()*5,[11,14,36,39,60].includes(id))
        for(let i=-7;i<=7;i++)ball(pick([0x4c9268,0x74a550,0x539871]),i*3,-1,-17,5,rand()*3+2.9,4)
        for(let i=0;i<44;i++)tree(rand()*40-20,-13-rand()*4,1+rand()*3.5,true)
      }else{
        const old=[1,3,7,10,16,17,18,20,29,33,45,46,47,49,50,63,65].includes(id)
        const masonry=[5,6,8,15,23,35,43,44].includes(id)
        for(let i=-9;i<=9;i++){
          const low=[1,3,7,8,16,17,18,20,23,33,45,48,49,56].includes(id)
          const h=low?(id===48?.5:1.45)+rand()*1.08:old?3+rand()*2.7:2.24+rand()*(id>=51?8.2:4.7),x=i*3.1,z=-14-rand()*3
          const c=pick(old?[0xe7be96,0xf5dfb2,0xcca778,0xcf9978]:masonry?[0x974937,0xb46a48,0xbf5741]:[0x929eb2,0xc8a897,0x8e9ba1,0xd2c3ad])
          box(c,x,h/2,z,3.11,h,3)
          box(old?0xffebce:0x697b87,x,h,z,3.19,.16,3.24)
          if((old||masonry)&&!low){
            const r=pick([0x465269,0x865043,0xba5738,0x524851])
            part("gable",r,x,h,z,3.12,1+rand(),3)
            box(0x885042,x+.79,h+.71,z,.28,1.47,.36)
            for(let j=0;j<3;j++)box(0xfde5c4,x-1.42+j*1.42,h*.5,z+1.53,.1,h,.14)
          }
          for(let y=.78;y<h-.25;y+=1)for(const a of [-.99,-.35,.35,.99]){
            box((night||dusk)&&rand()<.63?"!#ffcd81":0x4f687a,x+a,y,z+1.52,.38,.55,.055)
            if(old)box(0xf5dcbc,x+a,y-.29,z+1.56,.5,.057,.12)
          }
          if(i%3===0)tree(x,z+3.1,2.13+rand()*2.9,false)
        }
        if([3,16,18,20,29,45,47,63,65].includes(id))for(const side of [-1,1]){
          const x=side*(7+rand()*2),z=-6-rand()*4
          s.block(x,z,4.76,4.36,0xe4c191,5,3,-side*.67)
        }
      }
    }
    if(id!==13&&id!==31){
      for(const side of [-1,1]){
        if(!nature){
          if([2,4,10,15,16,21,23,29,44,47,51,59,63,65].includes(id)&&side===(id%2?-1:1))lamp(side*3.93,2.37,2.5+rand()*.57)
          if(!water&&![1,3,11,13,15,17,18,20,23,29,31,32,34,35,41,42,43,44,46,48,50,51,53,54,55,56,57].includes(id)){
            const x=side*(4.67+rand()*1.86),z=rand()*3-1.4
            tree(x,z,3.55+rand()*2.7)
            if(id%3===1)bench(side*4.32,z+1.14,-side*.81)
            if(id%3===2){
              cyl(0xab6344,x*.86,.28,z+1.21,.48,.56)
              cyl(0xd68657,x*.86,.54,z+1.21,.55,.128)
              bush(x*.86,z+1.21,.4,.55); flowers(x*.86,z+1.21,.55,0xfc6382,.86)
            }
          }
        }
        if(nature&&!sand&&![7,19,24,36,37,40].includes(id)&&(![2,5,6,8,10,17,23,34,41,42,43,44,47,50,51,53,54].includes(id))){
          const q=side*(3.46+.42*rand())
          bush(q,4.8,.61)
          flowers(q*.886,5.23,.56)
          flowers(q*.789,5.66,.35)
          if(nature)flowers(q*.83,6.12,.52)
        }
        if(nature&&![7,11,14,19,22,24,26,36,38,40,52,58].includes(id)){
          tree(side*(5.5+rand()*.67),1.28,4.05+rand()*1.27)
          rock(side*3.84,.016,3.75,.65,.42)
        }
      }
    }
  }
  return {tree,bush,flowers,fence,lamp,bench,rock,mountain,sail,terrain}
}
