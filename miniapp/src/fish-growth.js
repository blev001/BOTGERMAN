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
