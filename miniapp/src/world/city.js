import {berlinArt} from "../phone-art"

const steel=0x203644,iron=0x276358,cream=0xffe6bc,timber=0x603322,brick=0xb9452c,gold=0xf5b029
export function city(s){
  const {id,group,part,box,ball,cyl,beam,cone,move,sign,panel,pick,rand,tree,bush,flowers,lamp,fence,bench,chalet,arch,tower,block,windowAt,doorway,stall}=s
  function lane(color,modern=false){
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const w=4.2,h=4.44+rand()*2.2
        group(side*4.48,0,-1.62-j*4.27,-side*1.48,1,()=>{
          block(0,0,w,h,pick(color),4,4,0,modern)
          if(!modern){
            for(let k=-3;k<=3;k++)box((k%2?cream:pick([0xcf4239,0x29716b])),k*.553,1.52,.46,.556,.116,1.07,.31)
            sign([["BÄCKEREI","CAFÉ","KINO","BÜCHER","HOTEL"],["KIOSK","APOTHEKE","KUNST","BAR","MARKT"]][side<0?0:1][j],0,1.95,.144,2.95,.54,"#392831")
          }
        })
      }
      for(let j=0;j<5;j++)lamp(side*3.49,-j*3.72,2.66)
    }
  }
  function tram(y,z,yellow=true){
    move(0,y,z,()=>{
      for(let j=-1;j<=1;j++)group(j*5.31,0,0,0,1,()=>{
        const c=yellow?0xffbc0b:0xe9432e
        box(c,0,.98,0,5.19,1.57,1.27)
        box(steel,0,1.11,0,5.22,.86,1.29)
        box(0xece7cc,0,1.79,0,5.24,.104,1.32)
        for(let i=-3;i<=3;i++){
          box(0x5ca3c4,i*.703,1.14,.65,.637,.709,.057)
          box(0x96d5df,i*.703-.143,1.14,.686,.108,.63,.018,0,0,-.37)
        }
        for(const x of [-1.4,1.4]){
          box(c,x,.926,.7,.85,1.56,.055)
          for(const d of [-.21,.21])box(steel,x+d,1.21,.747,.327,.614,.061)
          box(steel,x,.803,.743,.028,1.37,.028)
        }
        for(const x of [-1.99,1.99]){
          part("disk",steel,x,.243,0,.27,1.13,.27,Math.PI/2)
          ball("!#fff0a0",x*1.297,.51,.51,.084)
        }
      })
    },(g,t)=>{g.position.x=23-((t*2.35+14)%46)})
  }
  function festival(){
    move(2,3.54,-6.59,()=>{
      part("ring",0xb93e28,0,0,0,3.03,3.03,1.4)
      part("ring",gold,0,0,.06,2.67,2.67,.88)
      for(let i=0;i<18;i++){
        const a=i*Math.PI/9,x=Math.cos(a)*2.87,y=Math.sin(a)*2.87
        beam(cream,[0,0,0],[x,y,0],.06)
        ball(i%2?"!#fff274":"!#ff5a36",x,y,.11,.187,.219,.24)
      }
    },(g,t)=>g.rotation.z=t*.13)
    for(const x of [0,4])beam(steel,[x,0,-6.22],[2,3.54,-6.22],.19)
    cyl(0xbb3e36,-2.62,1.16,-3,2.37,2.32)
    cone(cream,-2.62,3.44,-3,2.85,2.36)
    for(let i=0;i<18;i++){
      const a=i*Math.PI/9
      if(i%2)beam(0xd02c24,[-2.62,4.59,-3],[-2.62+2.8*Math.sin(a),2.27,-3+2.8*Math.cos(a)],.222)
    }
    stall(3.21,.04,3.29,"BREZN",0x207bb0,-.42)
    stall(-3.75,.28,2.53,"BIER",0xbf2746,.407)
    strings()
  }
  function strings(){
    for(let i=0;i<29;i++){
      const f=j=>[j*.51-7.3,4.7+Math.pow(j-14,2)*.008,-1.58]
      beam(steel,f(i),f(i+1),.027)
      const [x,y,z]=f(i)
      ball("!#ffe67a",x,y-.122,z,.085)
      if(i%2)part("peak",i%4===1?cream:0x2384c2,x,y-.39,z,.208,.47,.12,0,0,Math.PI)
    }
  }
  function store(name,color,fg,wall){
    group(0,0,-2.41,id===54?.215:-.211,1,()=>{
      block(0,-.4,16,7.26,wall,10,5)
      box(steel,0,1.26,0,14,2.54,.742)
      for(let i=-6;i<=6;i++){
        box(id===54?0xf9ebdf:0x436d69,i,1.2,.39,.938,2.18,.081)
        if(id===54&&Math.abs(i)>1){
          box(0x445470,i,1.43,.451,.71,1.21,.074)
          box(i%2?0x0062f4:0xf92280,i,1.427,.498,.55,.72,.036)
          for(let k=-1;k<=1;k++)box(cream,i,1.42+k*.126,.534,.43,.037,.03)
        }
        if(Math.abs(i)>1&&id===53)for(let y=0;y<3;y++){
          box(0x9c745a,i,.41+y*.43,.46,.91,.086,.129)
          for(let j=-2;j<=2;j++)box(pick([0xe7a350,0xae523f,0x7d9940,cream]),i+.168*j,.55+y*.43,.46,.133,.237,.073)
        }
        box("!#ffe3a2",i,2.15,.45,.802,.091,.092)
      }
      for(const x of [-.61,.61]){
        box(steel,x,1.18,.558,1.21,2.345,.1)
        box(0x5591a4,x,1.18,.62,1.04,2.1,.07)
        box(cream,x*.35,1.1,.7,.046,.68,.09)
      }
      box(steel,0,2.94,.37,12,1,1.07)
      sign(name,0,2.964,.921,id===54?4.41:8.61,.966,color,fg)
      for(const side of [-1,1]){
        for(let k=0;k<5;k++)box(side===1?0x94684c:0x536977,side*3.88,.085+k*.115,1.08-k*.125,1.86,.17,.97)
        for(let k=0;k<14;k++)box(color==="#1751ca"?0x477aff:0x335743,side*(2.5+.29*k),2.48,1.08,.27,.12,1.25,.19)
        for(const x of [2.41,6.41])cyl(steel,side*x,1.21,1.54,.044,2.42)
        sign(side===1?"24 / 7":id===54?"ВЫДАЧА":"КАФЕ",side*4.34,2.06,1.71,1.44,.42,"#33465a")
      }
      for(const x of [-2.61,2.61]){box(0x815134,x,.28,1.1,1.39,.56,.71);bush(x,1.1,.45,.51)}
    })
  }
  function concert(){
    box(0x211429,0,2.78,-4,14,5.62,1.36)
    box(0x39263d,0,.53,-2.61,14,1.06,2.41)
    for(let i=-3;i<=3;i++){
      const x=i*1.86
      box(steel,x,3.57,-3,.18,5.18,.25)
      for(let j=0;j<7;j++)box(j%2?"!#ff5124":"!#cb1f23",x,1.86+j*.48,-2.787,.84,.18,.11)
      ball("!#ffef9d",x,5.54,-2.58,.186)
    }
    for(const x of [-4.94,4.94]){
      box(steel,x,2.39,-1.85,1.24,2.91,1.13)
      for(const y of [1.73,3.06])part("ring",0x7c7482,x,y,-1.21,.47,.47,1.52)
    }
    move(0,0,0,()=>{
      for(let i=-3;i<=3;i++){
        const x=i*1.31
        cone("!#ff4a19",x,1.14,-1.6,.234,1.34)
        cone("!#ffda4b",x,1.05,-1.49,.117,.83)
      }
    },(g,t)=>g.scale.y=1.48+.38*Math.sin(t*5))
    sign("RAMMSTEIN",0,4.2,-2.224,6.31,1.21,"#2b1222","#ffca72")
    for(let i=0;i<52;i++){
      const a=rand()*13-6.5,z=rand()*1.69-1.42,h=.71+rand()*.56
      ball(0x24172d,a,h*.32,z,.325,h*.64,.21);ball(0x211736,a,h,z,.192)
      if(i%3===1)beam(0x24172d,[a,h*.72,z],[a+.281,h*1.45,z],.085)
    }
  }
  switch(id){
    case 2:
      group(0,0,-4,0,1,()=>{
        block(0,-2,10,4.81,brick,9,3)
        part("gable",brick,0,4.8,-3.3,10,1.74,2.72)
        box(0x345974,0,3.81,-1.84,8.48,3.51,.19)
        for(let i=-9;i<=9;i++)box(steel,i*.459,3.81,-1.71,.064,3.54,.122)
        for(let i=-3;i<=3;i++){
          box(iron,i*3.37,1.22,0,.29,2.5,1.31)
          arch(i*3.37+1.685,.14,.414,1.621,.676,iron,.259)
        }
        box(iron,0,2.43,0,24,.436,1.89)
        box(cream,0,2.67,0,24,.091,1.91)
      })
      // Train uses its own moving group on the viaduct.
      tram(2.71,-4)
      sign("U",3.42,2.54,.18,1,1,"#164599","#ffffff")
      cyl(steel,3.42,1.16,.116,.061,2.32)
      break
    case 5:{
      for(let j=-2;j<=2;j++)block(j*4,-11,3.91,4+Math.cos(j)*1.69,0xb4a48f,3,5)
      group(0,0,-1.31,.249,1,()=>{
        box(0x9c9b87,0,1.486,0,24,2.96,.28)
        box(0xf1dfd0,0,3,0,24,.18,.39)
        for(let i=-8;i<=8;i++){
          const x=i*1.39
          box(pick([0x43969e,0x484493,0xfdac26,0xe7644e]),x,1.52,.155,1.37,2.74,.061)
          part("ring",cream,x,1.43,.197,.582,.78,.62)
          beam(0xf95739,[x-.56,.21,.23],[x+.56,2.67,.23],.235,.055)
        }
        // Only the mural is sampled, projected onto the rebuilt wall.
        panel(-.39,1.55,.29,4.38,2.72,(ctx,texture)=>{
          ctx.fillStyle="#438f94";ctx.fillRect(0,0,768,256)
          const image=new Image()
          image.onload=()=>{
            for(let i=0;i<768;i++){
              const u=i/768,y=151+53*u
              ctx.drawImage(image,1115+208*u,y,1,222-112*u,i,0,1,256)
            }
            texture.needsUpdate=true;s.refresh?.()
          }
          image.src=berlinArt
        })
      })
      cyl(steel,4.76,3.1,-11,.119,6.2);ball(0xc0c1c3,4.76,5.88,-11,.56)
      for(let i=-4;i<=4;i++)cyl(steel,i*1.42,.37,.67,.074,.74)
      break
    }
    case 6:
      for(const side of [-1,1]){
        for(let j=0;j<5;j++){
          group(side*(4.68+j*.27),0,-3.12-j*4.27,-side*1.19,1,()=>{
            block(0,0,4.26,5.9,j%2?0xa94428:0xc25a33,5,5)
            part("gable",brick,0,5.95,-1.5,4.26,1.5,3)
            windowAt(0,6.34,.04,.65,.53)
            for(let i=-2;i<=2;i++)box(0x813222,i*.843,2.96,.125,.082,5.93,.167)
          })
        }
      }
      box(iron,0,1.13,-8,10,.21,1.33)
      for(const z of [-7.36,-8.64])for(let i=-10;i<10;i++){
        const roof=j=>[j*.4,2.44-.0121*j*j,z]
        beam(iron,roof(i),roof(i+1),.109)
        beam(steel,[i*.4,1.18,z],roof(i+1),.052)
        beam(steel,[i*.4,1.18,z],roof(i),.04)
        if(z===-7.36)beam(iron,roof(i),[i*.4,roof(i)[1],-8.64],.044)
      }
      fence(-6.34,1.29,10,steel)
      break
    case 13:
      for(let i=0;i<6;i++){
        const z=4-i*3.64
        arch(0,0,z,5.27,1.14,timber,.268)
        box(timber,0,5.46,z,10.36,.206,.23)
        cyl(timber,0,4.78,z,.039,1.37)
        cyl(gold,0,4.22,z,.79,.11)
        for(let k=0;k<8;k++)ball("!#ffd574",Math.sin(k*.785)*.72,4.366,z+Math.cos(k*.785)*.72,.103,.188,.103)
        for(const side of [-1,1]){
          const x=side*3.88
          box(0xc58339,x,.86,z,1.24,.135,2.75)
          for(const k of [-1,1])box(timber,x+k*.89,.44,z,.38,.17,2.71)
          for(const y of [-.91,.91]){
            box(timber,x,.414,z+y,.55,.827,.17)
            cyl(gold,x,1.175,z+y,.172,.47);cyl(cream,x,1.442,z+y,.19,.107)
          }
          box(0xc58a5b,side*5.46,2.88,z,.29,5.76,3.64)
          group(side*5.24,0,z,-side*Math.PI/2,1,()=>windowAt(0,2.57,.1,1.69,2.33))
        }
      }
      box(0x6f3a24,0,6.68,-5,13,.4,26)
      box(0xb86737,0,3.35,-13,15,7,.6)
      sign("BAYERISCHES BIER",0,2.82,-12.59,7.55,1.36,"#1860a2")
      break
    case 21:case 29:
      for(let i=-2;i<=2;i++)chalet(i*3.59,-5.7+Math.abs(i)*.45,3.73,[0xd4854a,cream,0xc65840,0xffcb71,0xaac38c][i+2],-.093*i,false,1+Math.sin(i)*.123)
      if(id===21){
        tower(-3.12,-4.75,4.68,1.28,cream)
        for(let j=0;j<4;j++)tree(3+j*.44,-1.46,3.5-j*.44,true)
        lamp(-3.6,.91)
        move(0,0,0,()=>{
          for(let j=0;j<139;j++)ball("!#ffffff",rand()*16-8,rand()*13,rand()*8-4,.033)
        },(g,t)=>{g.position.y=-t%6.4;g.position.x=Math.sin(t*.73)*.57})
      }else{
        stall(-3.61,.46,3.2,"COTTBUS",0x227963,.52)
        bench(3.04,1.22,-.65)
      }
      break
    case 23:
      block(0,-4,10.55,5.49,0x554958,7,3)
      for(let j=-3;j<=3;j++){
        box(0x231e37,j*1.22,3.29,-3.79,.92,3.35,.17)
        box(0x976f66,j*1.22-.61,3.22,-3.56,.27,4.49,.69)
        for(let k=0;k<5;k++)box(0x776473,j*1.22,2+k*.65,-3.66,.92,.05,.22)
      }
      sign("BERGHAIN",0,1.45,-3.15,3.34,.45,"#232035","#ff7971")
      for(let i=0;i<6;i++)cyl(steel,-3.55+i*1.53,.61,.09,.062,1.22)
      break
    case 25:festival();break
    case 30:
      group(.35,0,-4,-.23,1,()=>{
        for(let j=-34;j<=34;j++){
          const a=j*.053,x=Math.sin(a)*5.6,z=1.25+.84*Math.cos(a*4)+.76*Math.cos(a)
          const b=Math.atan2(3.36*Math.sin(a*4)+.76*Math.sin(a),5.6*Math.cos(a))
          group(x,0,z,b,1,()=>{
            box(j%4?0x78bfc1:0x6bb2b4,0,2.64,-.26,.39,5.28,.53)
            box(0xcdede5,0,2.64,.013,.018,5.28,.026)
            for(let i=0;i<7;i++){
              box(0xe0f3db,0,.7+i*.736,.011,.384,.029,.035)
              for(let k=0;k<3;k++)box(0xc4e4cc,rand()*.21-.1,.22+i*.736+k*.161,.023,.12,.024,.021,0,0,rand()*3)
            }
          })
        }
        sign("BTU",0,1.27,2.96,2.36,.93,"#134557")
      })
      for(let j=0;j<4;j++)tree(-4.3+j*3,-.93,2.26,false)
      break
    case 31:concert();break
    case 32:
      block(0,-2,14,8,0xe9be83,6,3)
      doorway(0,0,-1.65,2.67,3.38,0x834326)
      arch(0,0,-1.249,1.57,3.34,cream,.49)
      for(let i=-1;i<=1;i++)windowAt(i*.67,3.95,-1.67,.53,.78,timber)
      for(const side of [-1,1]){
        cyl(0xaa4d30,side*2,.47,-.88,.41,.92);bush(side*2,-.89,.59,.89);flowers(side*2,-.89,.51,0xef559c,1.33)
        lamp(side*3.48,-1.18)
      }
      sign("12",2.34,2.38,-1.72,.45,.38,"#1a4165")
      break
    case 34:
      for(let j=-2;j<=2;j++){
        block(j*5,-8+Math.abs(j)*1.58,4.95,6.56+Math.cos(j)*.85,j%2?0xd7b6ac:0xe3dabf,6,8,-j*.12,true)
        box(0xef8d3e,j*5,3.38,-7.66+Math.abs(j)*1.58,.43,6.76,.18)
      }
      tram(0,-1.94);bench(-2.87,1.72);break
    case 35:
      block(0,-3.7,14,7,0xa55334,7,3)
      stall(0,-.82,5.43,"DÖNER KEBAP",0xc63322,.033)
      sign("DÖNER",0,3.23,-.52,4.91,.93,"#c42026")
      cone(0xab441f,1.57,1.68,-.46,.39,1.28)
      for(const x of [-3.76,3.76]){cyl(timber,x,.52,.964,.079,1.04);cyl(0xbd8151,x,1,.964,.647,.114)}
      break
    case 41:
      lane([0xf6d8b8,0xe3c68d,cream])
      for(let j=0;j<7;j++)for(const side of [-1,1])tree(side*2.98,-j*2.77,3.79)
      group(0,0,-15,0,.87,()=>s.portico(0,0,6,3.68,7.74,0xc1ac80,false))
      break
    case 42:
      lane([cream,0xefad88,0xb55a38])
      tower(-.47,-9,5.38,1.99,0x876b56)
      for(const x of [-2.96,2.96])stall(x,.11,2.83,x<0?"CAFÉ":"KUCHEN",0xae232c,-x*.23)
      break
    case 43:
      lane([0x44627a,0x748098,0x426681],true)
      for(const x of [-.64,.64])box(steel,x,.026,-2,.111,.051,15)
      arch(0,.2,-4.98,3.29,.87,iron,1.34)
      box(iron,0,3.49,-4.98,9,.46,1.58)
      tram(3.75,-4.98,false)
      sign("FRIEDRICHSTRASSE",0,3.53,-4.12,3,.43,"#18376c")
      break
    case 44:
      lane([0xd8774c,0x97be8e,0xffc270,0xbda2b8])
      strings();stall(-2.91,.37,2.88,"BLUMEN",0x438456,.73)
      for(let j=0;j<6;j++)flowers(-3.43+rand(),1+rand(),.5)
      tree(2.96,-1.22,4.56)
      break
    case 46:
      for(let j=-2;j<=2;j++)chalet(j*3.83,-7,3.97,j%2?cream:0xda9359,.083*j)
      for(let j=-1;j<=1;j++)stall(j*3.66,-1.69+Math.abs(j)*1.47,3.43,["OBST","MARKT","KÄSE"][j+1],[0xd53531,0x408637,0xe09824][j+1],-j*.29)
      break
    case 47:
      block(0,-3.86,14,5.6,brick,8,3)
      for(const x of [-3.74,0,3.74]){
        doorway(x,0,-3.67,2.65,2.48,iron)
        arch(x,0,-3.51,1.53,2.31,cream,.46)
      }
      sign("SPATEN",0,4.59,-3.21,5.21,1.13,"#fff4dc","#176442")
      for(let j=0;j<5;j++){
        const x=2.4+j*.61,z=.31+Math.sin(j)*.44
        cyl(timber,x,.641,z,.434,1.273)
        for(const y of [.23,.96])cyl(steel,x,y,z,.462,.124)
      }
      break
    case 51:
      block(0,-5,15,9,0xc68a67,12,8,.159)
      store("97  ·  ПРОСПЕКТ МИРА","#352039","#fff2b0",0x987567)
      lamp(-3.88,.64);bench(3.29,1.35)
      break
    case 53:store("Азбука вкуса","#426a32","#fff9ce",0xce955c);break
    case 54:store("OZON","#054bf1","#ffffff",0x969da8);break
    case 55:case 57:{
      const love=id===55
      for(const j of [-2,-1,0,1,2]){
        const x=j*3.9,z=-8+Math.abs(j)*1.88,h=(love?[7,6,4,8,5]:[5,7,7,4,6])[j+2]
        block(x,z,3.83,h,love?j%2?0xc57948:0xf0ddbe:j%2?0xa05442:0x76504c,5,Math.round(h*1.38),-.21*j,true)
      }
      for(const x of [-3,2.94])tree(x,-1,3.19)
      box(0x56493f,.25,.69,-1,4.56,1.38,.49)
      sign(love?"iLove":"РИМСКОГО-КОРСАКОВА 11",.25,.693,-.734,4.51,love?1.26:.81,love?"#ea4054":"#56493f")
      if(!love)bench(-3.12,1.24)
      for(let i=0;i<7;i++)flowers(i*.6-1.84,-.25)
      break
    }
    case 56:
      for(const side of [-1,1])block(side*4.67,-4.45,6.5,6.38,0xa68777,5,5,-side*.41)
      box(0x76438c,0,2.6,-2.48,15,5.2,.43)
      for(let j=0;j<18;j++)for(let k=-9;k<=9;k++)box(pick([0x864378,0xb35a82,0x844a8b,0x6a4174]),(k+.5*(j%2))*.735,j*.285+.14,-2.232,.721,.266,.08)
      sign("Даша - Вонючка!",0,2.04,-2.19,6.52,1.42,"#8b4577","#ffeb9e")
      tree(-4.28,-1.09,4.72)
      bench(2.48,.41,-.35);lamp(-3.45,.42);break
    default:return false
  }
  return true
}

