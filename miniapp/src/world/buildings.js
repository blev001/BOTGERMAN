const cream=0xffe6bc,timber=0x61332a,slate=0x35485b,copper=0x328581,gold=0xf9b93c
export function buildings(s){
  const {shade,box,ball,part,cyl,beam,cone,group,rand,pick,sign,dusk,night,snow}=s
  const glow=night||dusk
  function windowAt(x,y,z,w=.58,h=.84,frame=cream){
    const glass=glow&&rand()>.26?pick(["!#ffcf6a","!#ffe19f","!#ff9b44"]):pick([0x264358,0x345570,0x386479])
    box(frame,x,y,z,w+.14,h+.14,.12)
    box(glass,x,y,z+.065,w,h,.06)
    box(frame,x,y,z+.102,.044,h,.027)
    box(frame,x,y+h*.17,z+.103,w,.043,.027)
    box(frame,x,y-h*.51,z+.054,w+.25,.091,.22)
  }
  function doorway(x,y,z,w,h,color=timber){
    box(0x40252b,x,y+h/2,z,w+.17,h+.14,.115)
    for(let i=0;i<8;i++)box(color,x+(i-3.5)*w/8,y+h/2,z+.076,w/8-.017,h,.075)
    for(const i of [-1,1]){
      box(timber,x+i*w*.486,y+h/2,z+.142,.085,h,.084)
      ball(gold,x+i*.084,y+h*.48,z+.18,.056)
    }
    for(const a of [.07,.93])box(timber,x,y+h*a,z+.14,w,.095,.075)
  }
  function roof(w,y,d,h,c){
    const length=Math.hypot(w/2,h),tilt=Math.atan2(h,w/2)
    for(const side of [-1,1]){
      box(snow?0xf9faff:c,side*w/4,y+h/2,0,length+.28,.166,d+.52,0,0,-side*tilt)
      box(timber,side*w/4,y+h/2-.063,d/2+.24,length+.27,.139,.11,0,0,-side*tilt)
      for(let j=0;j<8;j++){
        const f=j/8
        box(snow?0xd4e7fc:c,side*w*f/2,y+h*(1-f)+.092,0,.066,.074,d+.53,0,0,-side*tilt)
      }
    }
  }
  function chalet(x,z,width,wall,angle=0,stable=false,scale=1){
    shade(x,z+1,width*1.84,5.32)
    group(x,0,z,angle,scale,()=>{
      const w=width,h=stable?3.11:3.88,d=3.12,a=w*.5,face=d/2,peak=stable?1.86:1.75
      box(wall,0,h*.5,0,w,h,d)
      part("gable",wall,0,h,0,w,peak,d)
      box(0x967456,0,.21,0,w+.12,.41,d+.12)
      for(const side of [-1,1]){
        for(let i=0;i<3;i++)box(timber,side*(a-.047),h/2,i*1.52-1.52,.144,h,.16)
        for(let j=0;j<2;j++)group(side*a,0,j*1.46-.73,side*Math.PI/2,1,()=>windowAt(0,h*.52,.012,.7,.98))
        box(timber,side*(a-.043),h*.5,face,.164,h,.158)
        beam(timber,[side*a,h,face+.03],[0,h+peak,face+.03],.15)
        beam(timber,[side*a*.87,h,face+.03],[side*a*.44,h+peak*.55,face+.03],.12)
        for(let j=1;j<=3;j++)box(timber,side*a*j*.23,h+peak*(1-j*.23)/2,face,.105,peak*(1-j*.23),.11)
      }
      box(timber,0,h+peak*.5,face,.14,peak,.12)
      for(const y of [.36,h*.64,h])box(timber,0,y,0,w+.21,.157,d+.18)
      roof(w+.28,h,d,peak+.05,stable?0xc55332:pick([0xa43f2d,0x773c2a,0x9b442f]))
      box(0x99533f,a*.55,h+peak*.58,-.54,.46,peak*1.1,.55)
      box(cream,a*.55,h+peak*1.1,-.54,.55,.18,.64)
      if(stable){
        doorway(0,0,face+.08,w*.43,2.52,0xad5a2a)
        for(const i of [-1,1]){
          beam(cream,[i*w*.202,.22,face+.31],[0,2.18,face+.31],.115)
          windowAt(i*w*.35,1.35,face+.07,.75,1.09)
          box(0x285e50,i*w*.35,.8,face+.24,.98,.18,.31)
          for(let j=-2;j<=2;j++)ball(j%2?0xdf3439:0xffae25,i*w*.35+j*.158,.99,face+.31,.121)
          box(timber,i*w*.241,h/2,face+.08,.135,h,.12)
        }
        part("arch",gold,0,3.97,face+.16,.37,.37,.7,0,0,Math.PI)
        for(const side of [-1,1]){
          box(gold,.37*side,4.126,face+.16,.102,.346,.107)
          box(gold,.37*side,4.298,face+.162,.149,.087,.11)
        }

      }else{
        doorway(0,0,face+.07,1.11,2,0x336159)
        for(const i of [-1,1]){
          windowAt(i*w*.31,1.24,face+.09)
          windowAt(i*w*.26,h*.81,face+.08,.72,.91)
        }
        windowAt(0,h+.64,face+.11,.55,.67)
      }
    })
  }
  function block(x,z,w,h,c,cols=4,floors=3,angle=0,modern=false){
    group(x,0,z,angle,1,()=>{
      const d=3
      shade(0,0,w*1.53,2.24)
      box(c,0,h/2,-d/2,w,h,d)
      box(modern?slate:cream,0,h,-d/2,w+.26,.25,d+.25)
      box(0x927769,0,.22,-d/2,w+.09,.44,d+.09)
      if(!modern){
        for(let k=0;k<cols*3;k++)box(cream,(k+.5)*w/(cols*3)-w/2,h-.18,.074,.11,.22,.21)
        for(const side of [-1,1]){
          for(let i=0;i<h/.32;i++)box(0xe4caab,side*(w*.5-.124),i*.32+.12,.041,i%2?.24:.42,.293,.156)
        }
      }
      for(let j=0;j<floors;j++){
        const y=h*(j+.53)/floors,wide=w/cols,high=h/floors
        for(let i=0;i<cols;i++){
          const a=(i-(cols-1)/2)*wide
          if(!j&&i===Math.floor(cols/2))doorway(a,0,.05,wide*.74,high*.88,slate)
          else if(modern){
            box(glow&&rand()<.42?"!#ffcf74":pick([0x386080,0x52859b,0x304c69]),a,y,.023,wide*.83,high*.69,.086)
            box(slate,a,y,.07,.043,high*.72,.03)
          }else{
            windowAt(a,y,.03,wide*.56,high*.53)
            if(j===floors-1)part("gable",cream,a,y+high*.32,.128,wide*.78,.18,.21)
            if(j===1&&i%3===1){
              box(cream,a,y-high*.32,.22,wide*.94,.1,.56)
              box(slate,a,y,.48,wide*.93,.033,.039)
              for(let k=-4;k<=4;k++)box(slate,a+k*.109*wide,y-high*.16,.48,.024,high*.32,.024)
            }
          }
        }
        if(j)box(modern?slate:cream,0,j*high,-1.5,w+.08,.082,3.13)
        for(const side of [-1,1])for(let i=0;i<2;i++)box(glow&&rand()<.33?"!#ffe49a":0x436174,side*w/2,y,-.8-i*1.49,.065,high*.61,.87)
      }
    })
  }
  function arch(x,y,z,r,h,c=cream,depth=.46){
    for(const side of [-1,1])box(c,x+side*r,y+h/2,z,.33*r,h,depth)
    for(let i=0;i<13;i++){
      const a=i/12*Math.PI
      box(c,x+Math.cos(a)*r,y+h+Math.sin(a)*r,z,r*.34,r*.28,depth,0,0,a)
    }
    box(c,x,y+h+r,z,.38*r,.49*r,depth+.13)
  }
  function column(x,y,z,r,h,c){
    if(y<.3)shade(x,z,1.85,1.39)
    cyl(c,x,y+h/2,z,r,h)
    if([1,7,10,49,58].includes(s.id)&&r>.15){
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        box(0xf7dcb2,x+.985*r*Math.sin(a),y+h*.5,z+.985*r*Math.cos(a),r*.074,h-.27,.021,0,a)
      }
      for(let j=1;j<5;j++)cyl(0xc69e76,x,y+h*j/5,z,r*1.013,.018)
    }
    for(const a of [0,h]){
      box(c,x,y+a,z,r*3.1,.18,r*3.1)
      cyl(c,x,y+a+(a?-.19:.19),z,r*1.29,.21)
    }
  }
  function portico(x,z,n,h,w,c,pediment=true){
    group(x,0,z,0,1,()=>{
      shade(0,.61,w*1.58,2.1)
      for(let i=0;i<4;i++)box(c,0,i*.135,-.63,w+.94-.32*i,.15,3.26-.36*i)
      for(let j=0;j<n;j++){
        const a=w*(j/(n-1)-.5)
        for(const b of [0,-1.49])column(a,.54,b,Math.min(.3,w/(n*3.5)),h,c)
      }
      for(const a of [0,.45])box(cream,0,h+.57+a,-.75,w+1,.16,2.56)
      box(c,0,h+.8,-.75,w+.83,.44,2.48)
      for(let j=0;j<n*2-1;j++)box(cream,w*(j/(n*2-2)-.5),h+.8,.51,.155,.31,.103)
      if(pediment){
        part("gable",c,0,h+1.05,-.75,w+.8,w*.165,2.37)
        for(const i of [-1,1])beam(cream,[i*(w/2+.58),h+1,.502],[0,h+1.12+w*.165,.502],.158,.214)
      }
    })
  }
  function dome(x,y,z,r,c=copper){
    cyl(cream,x,y+r*.24,z,r*.95,r*.55)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      box(slate,x+Math.sin(a)*r*.951,y+r*.253,z+Math.cos(a)*r*.951,.139*r,.356*r,.066,0,a)
    }
    part("sphere",c,x,y+r*.52,z,r,r*.973,r)
    if(r>.56){
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        function rib(k){
          const u=k*Math.PI/16,d=r*Math.cos(u)*1.01
          return [x+Math.sin(a)*d,y+r*(.52+.973*Math.sin(u)),z+Math.cos(a)*d]
        }
        for(let j=0;j<7;j++)beam(c===copper?0x225d5b:0x806444,rib(j),rib(j+1),.027*r)
      }
      for(const u of [.04,.49,.59])cyl(c===copper?0x33746c:0xc1965d,x,y+r*u,z,r*1.031,.055*r)
    }
    cyl(c,x,y+r*1.48,z,.167*r,.38*r)
    cone(gold,x,y+r*1.83,z,r*.188,.46*r)
    ball(gold,x,y+2.06*r,z,.076*r)
  }
  function tower(x,z,h,w,c,cap=slate,round=false){
    if(round)cyl(c,x,h/2,z,w*.54,h)
    else box(c,x,h/2,z,w,h,w)
    for(let j=0;j<3;j++){
      const y=h*(.25+j*.283)
      windowAt(x,y,z+w*.532,w*.24,h*.135,c)
      if(round)cyl(cream,x,y+h*.119,z,w*.578,.11)
      else box(cream,x,y+h*.119,z,w*1.12,.119,w*1.12)
    }
    if(round){
      for(let j=0;j<14;j++){
        const a=j*Math.PI/7
        box(s.id===15?0x532c23:slate,x+Math.sin(a)*.54*w,h*.87,z+Math.cos(a)*.54*w,.069*w,h*.093,.059,0,a)
        box(c,x+Math.sin(a)*.561*w,h*.975,z+Math.cos(a)*.561*w,.118*w,h*.074,.16,0,a)
      }
      cyl(c,x,h,z,.64*w,.112)
    }
    cone(cap,x,h+w*.75,z,w*.73,w*1.595)
    ball(gold,x,h+w*1.61,z,.067)
  }
  function stall(x,z,w,name,color,angle=0){
    group(x,0,z,angle,1,()=>{
      box(timber,0,.48,0,w,.96,1.44)
      box(0xe9aa64,0,1,0,w+.14,.133,1.62)
      for(const side of [-1,1])box(timber,side*(w*.5-.09),1.27,0,.125,2.54,.125)
      for(let j=0;j<11;j++){
        const c=j%2?cream:color
        const a=(j-5)*w/11
        box(c,a,2.46,0,w/11+.012,.117,2.36,.25)
        box(c,a,2.04,1.12,w/11,.27,.11)
      }
      for(let j=0;j<7;j++)for(let k=0;k<3;k++)ball([0xd33523,0xee8f2e,0x94b63b][Math.floor(j*3/7)],(j-3)*w*.118,1.163+.05*(k%2),k*.2,.136)
      sign(name,0,.61,.739,w*.68,.55,"#533435")
    })
  }
  return {windowAt,doorway,roof,chalet,block,arch,column,portico,dome,tower,stall}
}
