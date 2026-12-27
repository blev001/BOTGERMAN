const normal={tempo:1,stride:1,head:1,ears:1,tail:1,mane:1,travel:1};
const profiles:Record<string,typeof normal>={
  billionaire:{...normal,tempo:.96,head:.91,ears:1.04,stride:1.05,tail:1.12,mane:1.1},
  hairless:{...normal,mane:0,tail:.68,head:1.07},
  deer:{...normal,tempo:1.15,stride:1.05,head:.79,ears:1.17,tail:.53,travel:1.09},
  moose:{...normal,tempo:.83,stride:1.04,head:.59,ears:.89,tail:.43,travel:.82},
  fjord:{...normal,tempo:.9,stride:.89,mane:.55,travel:.89},
  marwari:{...normal,tempo:1.04,stride:1.07,ears:1.14,travel:1.05},
  "gypsy-silver":{...normal,tempo:.96,stride:.92,head:.91,mane:1.18},
  noriker:{...normal,tempo:.84,stride:.86,head:.83,mane:1.1,travel:.83},
  akhal:{...normal,tempo:1.12,stride:1.11,mane:.65,travel:1.12},
  dragon:{...normal,tempo:1.04,stride:.88,head:.82,ears:.45,tail:1.22,mane:0},
  dinosaur:{...normal,tempo:.87,stride:.79,head:.49,ears:.3,tail:.95,mane:0,travel:.82},
  "robot-horse":{...normal,tempo:1.09,stride:.92,head:.68,ears:.71,tail:.76,mane:.55},
  elephant:{...normal,tempo:.71,stride:.73,head:.42,ears:1.47,tail:.69,mane:0,travel:.68},
  rhinoceros:{...normal,tempo:.84,stride:.74,head:.66,ears:1.17,tail:.63,mane:0,travel:.76},
  "balloon-horse":{...normal,tempo:1.04,stride:.96,head:1.04,ears:1.08,tail:1.18,mane:1.12,travel:.94},
};
export const petMotionProfile=(species?:string)=>profiles[species??""]??normal;
