import {buildSync} from "esbuild";
import {writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import catalog from "../app/worlds.json" with {type:"json"};
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||"playwright-core");
const bundle=buildSync({stdin:{resolveDir:process.cwd(),contents:`
import {renderCoat} from "./coat.mjs";import {illustrate} from "./illustrations.mjs";import * as T from "three";import {swimmer} from "./src/marine";import {createPet} from "./src/pet-model";import cat from "../app/worlds.json";
Object.assign(window,{renderCoat,illustrate,T,cat,swimmer,createPet})`},loader:{".webp":"dataurl",".jpg":"dataurl",".png":"dataurl"},bundle:true,write:false}).outputFiles[0].text
const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]}),page=await b.newPage();
try{
await page.addScriptTag({content:bundle})
await page.evaluate(()=>{
 const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(320,320)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2.16,2.16,2.16,-2.16,.1,30);
 camera.position.set(0,1.4,9);camera.lookAt(0,0,0);scene.add(new T.HemisphereLight(0xfffaff,0xace2ff,2.04))
 const sun=new T.DirectionalLight(0xffefdd,2.28);sun.position.set(3,5,4);scene.add(sun)
 const grid=document.createElement("canvas");grid.width=1280;grid.height=1024;const g=grid.getContext("2d");g.fillStyle="#bbe8ec";g.fillRect(0,0,1280,1024)
 window.grid=grid;
 window.renderSheet=async (i,drawing)=>{
 const land=i<10,id=land?i:i-10,spec=(land?cat.land:cat.fish)[id];
 const cell=drawing?512:256;
 const c=document.createElement("canvas");c.width=cell*4;c.height=cell*2;const ctx=c.getContext("2d");
 for(let j=0;j<7;j++){
 let source;
 if(land)source=await renderCoat(spec,id,j,true);
 else if(drawing){
 source=document.createElement("canvas");source.width=source.height=512;
 const pen=source.getContext("2d");pen.scale(2,2);
 illustrate(pen,spec,id,j);
 }else{
 const actor=swimmer(id,j);scene.add(actor.root);actor.move(.25);r.render(scene,camera);scene.remove(actor.root);source=r.domElement;actor.dispose();
 }
 ctx.drawImage(source,j%4*cell,Math.floor(j/4)*cell,cell,cell);
 const pixels=ctx.getImageData(j%4*cell,Math.floor(j/4)*cell,cell,cell).data;
 for(let k=0;k<cell;k++){
  if([k,(cell-1)*cell+k,k*cell,k*cell+cell-1].some(i=>pixels[i*4+3]))
   throw new Error(`Clipped illustration: ${spec.name}, stage ${j}`);
 }
 if(j===6)g.drawImage(source,i%8*160,Math.floor(i/8)*128-16,160,160);
 }
 if(!land&&id===54){
  ctx.save();ctx.translate(3*cell,cell);ctx.scale(cell/256,cell/256);
  illustrate(ctx,spec,id,7);ctx.restore();
 }else ctx.drawImage(await renderCoat(spec,id,7,land,cell),3*cell,cell,cell,cell);
 return c.toDataURL("image/webp",.94).split(",")[1];
 }
})
const drawing=process.argv.includes("--illustrate");
for(let i=10;i<10+catalog.fish.length;i++){
 const data=await page.evaluate(([i,d])=>window.renderSheet(i,d),[i,drawing])
 writeFileSync("art/ages/"+(drawing?"sea":"ocean")+(i-10)+".webp",Buffer.from(data,"base64"))
}
writeFileSync(drawing?"/tmp/drawings.jpg":"/tmp/worlds-grid.jpg",Buffer.from(await page.evaluate(()=>window.grid.toDataURL("image/jpeg",.92).split(",")[1]),"base64"))
}finally{await b.close()}
