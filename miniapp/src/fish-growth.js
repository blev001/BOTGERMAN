// Body length, depth, fin spread, eye size, pigment, body pitch, tail beats per second.
const stages=[
 [.53,1.37,.29,1.42,.27,-.17,6.7],
 [.64,1.22,.44,1.29,.43,.09,5.9],
 [.73,1.12,.62,1.14,.59,-.06,5.0],
 [.82,.88,.72,1.02,.77,.13,4.4],
 [.88,1.03,.86,.96,.89,-.04,3.8],
 [.94,.96,.96,.87,.96,.07,3.25],
 [1,1,1.12,.8,1,0,2.85]
];
export function growth(stage){
 const [size,depth,spread,eye,pigment,pitch,tempo]=stages[stage];
 return {size,depth,spread,eye,pigment,pitch,tempo}
}

// Half-height in the 256px drawing, also used to position crowns.
const depths={0:58,1:33,2:30,3:41,4:26,5:48,6:43,7:30,8:63,9:32,11:64,14:46,16:46,18:50,26:65,27:23,31:39,34:45,36:22,39:42,40:70,42:47,45:29,48:35,51:48};
export function fishDepth(id,shape){
 return depths[id]??(["disc","puff","sun","lure","nautilus"].includes(shape)?73:shape==="tang"?60:
  ["hammer","shark","dolphin","sword","sail"].includes(shape)?37:52);
}

const rhythms={ray:.62,pony:.72,angel:.55,seal:.85,walrus:.48,lion:1.1,eel:1.35,whale:.52,neon:1.6};
export const swimRhythm=shape=>rhythms[shape]??1;
