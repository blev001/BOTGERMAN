export function countryside(s){
  const {id,group,part,box,ball,cyl,beam,cone,move,sign,pick,rand,tree,bush,flowers,lamp,fence,bench,mountain,sail,rock,chalet,arch,tower,block}=s
  const pine=0x326c53,wood=0x845135,slate=0x344354,cream=0xffecc8
  function barnyard(){
    const farm=id===12
    chalet(farm?1.31:-1.85,farm?-4.3:-2.95,farm?5.4:5.86,farm?cream:0xffdfa1,farm?-.28:.26,!farm,farm?1.08:1)
    if(!farm){
      for(const x of [-3.23,-4.01]){
        cyl(wood,x,.52,.86,.411,1.04)
        for(const y of [.11,.68,.94])cyl(slate,x,y,.86,.423,.059)
      }
      for(let j=0;j<4;j++){
        const x=1.44+j*.846
        part("disk",0xeda62a,x,.481,-1.23,.493,1.16,.493,Math.PI/2)
        part("ring",0xb37a27,x,.481,-.636,.309,.309,.31)
      }
      lamp(-3.76,1.67)
      fence(1.43,.22,6)
      fence(-8.57,.22,5)
      tree(4.14,-3.15,5.1,false)
      for(let i=0;i<5;i++)flowers(1.68+.54*i,.56,.52)
      bush(-3.72,.79);flowers(-3.48,1.12)
    }else{
      fence(-7,1,6)
      for(let j=0;j<9;j++)tree(-2.2-j*.68,-3-rand()*3,4+rand()*3,true)
      bench(3.1,1.3,-.17)
    }
  }
  switch(id){
    case 0:case 12:barnyard();break
    case 14:
      mountain(-10,-8,8.5,8);mountain(10,-11,9,9)
      box(0x5d8852,-3,-.21,-6,9,.58,3)
      for(let i=0;i<9;i++)tree(-8+i*.8,-6,2.1+rand()*1.23,true)
      group(1.33,.04,-5.6,-.19,.67,()=>{
        for(let i=-1;i<=1;i++){
          cyl(cream,i*2,1.18,0,1.28,2.36)
          ball(0xc03624,i*2,2.35,0,1.33,.81,1.31)
          box(0x41586c,i*2,1.33,1.28,.34,.72,.093)
        }
        for(const [x,h] of [[-.8,4.7],[1,3.8]]){
          cyl(cream,x,h/2,0,.49,h);ball(0xa32a25,x,h+.19,0,.81,.95,.79);cone(0xd34c31,x,h+1.05,0,.46,1.46)
        }
      })
      sail(-2.87,-2.86,.55);break
    case 19:case 24:
      for(let j=-5;j<=5;j++){
        if(id===24&&j<2||id===19&&Math.abs(j)<3)continue
        const h=id===24?3.2+rand()*4.1:1.75+rand()*.63
        const x=j*1.83
        rock(x,0,-6,1.63,h,0x92745e)
        rock(x-.2,h*.46,-6.2,1.47,h*.65,0xaf9270)
        tree(x,-6,h*.32,true,h*.85)
      }
      if(id===19){
        for(let j=-4;j<=4;j++)arch(j*1.69,1.28,-4.24,.84,1.45,0xd3b58a,1.05)
        box(0xaf967b,0,3.68,-4.24,15.46,.44,1.37)
        
        for(let j=0;j<13;j++)box(0x695347,-7.5+j*1.27,4.1,-3.66,.08,.54,.08)
        box(wood,0,4.36,-3.66,15,.07,.07)
      }
      for(const side of (id===24?[1]:[-1,1])){rock(side*4.77,0,-2,2.19,3.79);tree(side*3.93,-1.24,4.49,true)}
      if(id===19)fence(-6.3,1.75,10)
      else for(let j=-22;j<7;j++){
        const x=j*.46,z=-8-rand()*4
        rock(x,-.64,z,2.05,1.16+rand(),0x69824d)
        tree(x,z,1.32+rand()*1.27,false,.42)
      }
      break
    case 22:
      for(let j=0;j<8;j++){
        const x=-7.6+j*.99,h=6.9-j*.55
        for(let k=0;k<6;k++){
          const l=h*(.93+.09*rand())
          part("rock",0xc4c4ae,x+k*.274,.21,-3.8-j*1.16-k*.12,.91,l,1.28,-.095,rand()*.24,.054,2)
        }
        tree(x,-4.6-j*1.16,2,false,h*.86)
      }
      for(let j=0;j<12;j++)rock(rand()*7-5,0,.48-rand()*3,.33+rand()*.42,.23+rand()*.32)
      sail(4,-8,.75);break
    case 26:
      for(let j=0;j<45;j++)ball(j%3?0xb39565:0xc1ac7d,rand()*21-10,-.071,-rand()*14,1.88+rand()*3,.104,.53)
      ball(0x80a651,-1.2,-.12,-18.3,6,.83,2)
      chalet(-1.58,-18.2,3.4,cream,0,false,.33)
      for(let j=0;j<8;j++)box(wood,-4.63+j*.36,.44-j*.052,.61,.145,1.34-j*.07,.15)
      group(3.73,0,-9,0,1,()=>{
        for(let j=0;j<5;j++)cyl(j%2?cream:0xc04130,0,j*.66+.33,0,.65-j*.033,.66)
        cyl(0x374051,0,3.31,0,.73,.22);cyl("!#ffdf89",0,3.77,0,.43,.83);cone(0xc04130,0,4.49,0,.79,.69)
      })
      sail(-1.88,-9,.68);break
    case 27:
      for(let i=-6;i<=6;i++){
        const x=i*1.19
        rock(x,0,-5.7,1.94,3.22+rand()*2.2)
        tree(x,-5.7,2+rand()*3,true,3.35)
        if(Math.abs(i)>2){tree(x,-2,3+rand()*3,true);rock(x,.1,-1.5,1.85,1.12+rand())}
      }
      for(let j=0;j<4;j++){
        const a=Math.sin(j*3.6)*.61,z=-3.57+j*1.33,y=4.87-j*1.19
        for(let m=-2;m<=2;m++){
          const x=a+m*.75
          rock(x,(y-1.19)*.5,z-.37,1.44,.55*y,0x425453)
          rock(x,y-.813,z+.037,1.063,.744,0x526554)
        }
        for(let k=0;k<22;k++)ball(0xc9f0fb,a+rand()*(2.63+j*.25)-1.4,y-1.28,z+1.61,.15+rand()*.146,.065,.43)
      }
      for(let i=-5;i<=5;i++)rock(i*.55,.017,2.095+Math.sin(i)*.27,.41,.224,0x4c6769)
      ball(0x49888e,0,.014,1.44,2.87,.054,1.04)
      fence(-7.67,2.59,12);break
    case 28:
      for(let j=0;j<51;j++){
        const x=(j%2?1:-1)*(1.37+rand()*8),z=-rand()*14+1.4
        tree(x,z,5+rand()*5,false)
        bush(x,z,.44+rand()*.51)
        if(j%3===0)flowers(x,z)
      }
      for(let j=0;j<13;j++)ball(0xc39c68,Math.sin(j*.5),0,3-j,1.46,.034,1.2)
      break
    case 36:
      mountain(0,-12,8.15,9);mountain(-9,-7,7.3,5);mountain(8,-6,6.6,6.2)
      for(let j=0;j<11;j++)rock(rand()*20-10,-.16,-5,2.92,1+rand()*1.5,0xdbeaf5)
      beam(0x3a414c,[-9,6.38,-3],[9,3.46,-3],.044)
      move(0,0,-3,()=>{
        box(0x47535d,0,-.37,0,.055,.74,.075)
        box(0xe54331,0,-1.14,0,1.45,1.01,.92)
        box(0x2d4556,0,-.98,0,1.55,.59,.97)
        for(const x of [-.64,0,.64])box(cream,x,-1,.49,.045,.58,.04)
      },(g,t)=>{g.position.x=4.2*Math.sin(t*.21);g.position.y=4.92-g.position.x*.162})
      for(const x of [-4.3,4.51])tree(x,-.5,3.4,true)
      break
    case 37:
      for(const side of [-1,1])for(let i=0;i<16;i++){
        const x=side*(3.74+rand()*3.05),z=-i*.82
        ball(pine,x,-.08,z,2.28,.36,1.54)
        tree(x,z,4.55+rand()*3,false)
      }
      arch(0,.1,-6,2.13,.37,wood)
      for(let k=-12;k<=12;k++)box(wood,k*.322,2.86,-5.43,.065,.72,.095)
      for(const y of [2.77,3.22])box(wood,0,y,-5.42,8.2,.105,.116)
      for(let k=0;k<6;k++)part("box",0x986039,0,.06,1.12+k*.39,17,.128,.379,0,0,0,8)
      box(wood,0,2.48,-6,8.2,.23,1.26)
      move(.45,.095,-2,()=>{
        ball(0x603322,0,0,0,1.97,.185,.55)
        for(const x of [-1.12,-.36,.41,1.12])box(0xd29446,x,.173,0,.32,.115,.85)
      },(g,t)=>g.position.x=.5+Math.sin(.36*t))
      break
    case 38:
      for(let j=0;j<175;j++){
        const x=rand()*22-11,z=rand()*11-9.2
        if(Math.abs(x-Math.sin(z))<1.6)continue
        const c=pick([0x9f4b99,0xc3539e,0xd570ac,0x8e539c])
        part("leaves",c,x,.21,z,.86,.27+rand()*.34,.78,0,rand(),0)
        if(j%3===0)flowers(x,z,.81,c,.33)
      }
      tree(-2.8,-3.2,4.77,false);tree(4,-8,3.2,false);break
    case 39:
      sail(-3,-5,1.15);sail(.17,-2.26,.83);sail(4,-9,1.57)
      for(let j=0;j<7;j++)chalet(-9+j*2.35,-15,3.6,cream,.19,false,.62)
      bench(2.5,2.06,-.27);break
    case 40:
      for(let j=0;j<8;j++){
        const x=6.85-j*.81,z=-2-j*1.57
        rock(x,0,z,2.8,4-j*.22,0x75614d)
        tree(x,z,1.6,true,3.43-j*.18)
      }
      tower(-4.12,-10,3.84,1.1,0xb17b52);block(-5.84,-10,2.67,2.6,0xb77a51,3,2)
      sail(-1.7,-6,.76);fence(-6.4,1.95,10);break
    case 52:
      group(0,0,-6,.14,1,()=>{
        box(0x9b442f,0,1.45,0,15,2.9,3)
        part("gable",cream,0,2.9,0,15,1.73,3)
        for(const side of [-1,1])box(slate,side*3.84,3.74,0,8.09,.21,3.5,0,0,-side*.221)
        for(const x of [-6,-4,-2,0,2,4,6])box(wood,x,1.14,1.54,1.6,2.23,.11)
        sign("МАТАДОР",0,3.36,1.52,4.64,.77,"#822e26")
      })
      fence(-7.6,-.27,12,cream)
      for(const side of [-1,1])group(side*3.4,0,1.55,-side*.45,1,()=>{
        for(const a of [-1,1])box(cream,a,.96,0,.145,1.92,.17)
        for(let j=0;j<3;j++)for(let k=-2;k<=2;k++)box((j+k)%2?cream:0xc0352a,.4*k,.53+j*.42,0,.4,.11,.14)
      })
      break
    default:return false
  }
  return true
}
