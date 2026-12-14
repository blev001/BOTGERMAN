import {WebGLRenderer,PCFSoftShadowMap} from "three"
import {buildPlace} from "./places"

// Reuse the yard context across tab changes, without keeping the location in memory.
let idle,expiry
function acquire(){
  clearTimeout(expiry)
  const renderer=idle??new WebGLRenderer({antialias:true,alpha:false})
  idle=null
  renderer.shadowMap.enabled=true
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.type=PCFSoftShadowMap
  return renderer
}
function release(renderer){
  renderer.domElement.remove()
  renderer.renderLists.dispose()
  if(renderer.getContext().isContextLost()||idle){renderer.dispose();return}
  idle=renderer
  expiry=setTimeout(()=>{renderer.dispose();renderer.forceContextLoss();idle=null},30000)
}

export function mountLocation(host,id,fallback){
  const renderer=acquire(),canvas=renderer.domElement
  const scene=buildPlace(id,resume)
  const stage=host.parentElement
  host.dataset.light=scene.light
  const reduce=matchMedia("(prefers-reduced-motion: reduce)")
  let yaw=0,target=0,start=0,origin=0,drag=null,dirty=true,visible=false,raf=0,previous=0,time=0
  let w=0,h=0
  function resize(){
    const scale=Math.min(devicePixelRatio,2,900/Math.max(1,host.clientWidth,host.clientHeight))
    w=Math.round(host.clientWidth*scale);h=Math.round(host.clientHeight*scale)
    dirty=true
  }
  function draw(now){
    if(!visible||document.hidden)return
    if(w&&h&&(dirty||now-previous>(drag===null?58:28))){
      const dt=Math.min(.12,(now-previous)/1000)
      previous=now
      if(!reduce.matches)time+=dt
      const x=parseFloat(host.parentElement.style.getPropertyValue("--world-x"))||50
      const drift=reduce.matches||drag!==null?0:.029*Math.sin(time*.32)+(x-50)*.0015
      yaw+=(target+drift-yaw)*(reduce.matches?1:1-Math.exp(-dt*13))
      if(stage.dataset.cameraYaw!==yaw.toFixed(3))stage.dataset.cameraYaw=yaw.toFixed(3)
      try{scene.draw(renderer,w,h,time,yaw)}
      catch(error){console.warn("Location renderer",error);fallback();return}
      dirty=false
    }
    if(!reduce.matches)raf=requestAnimationFrame(draw)
  }
  function resume(){
    cancelAnimationFrame(raf)
    dirty=true
    if(visible&&!document.hidden)raf=requestAnimationFrame(draw)
  }
  function down(e){
    if(!e.isPrimary||e.button!==0)return
    drag=e.pointerId;start=e.clientX;origin=target
    canvas.setPointerCapture(drag)
  }
  function pan(e){
    if(drag!==e.pointerId)return
    target=Math.max(-.37,Math.min(.37,origin-(e.clientX-start)*.92/host.clientWidth))
    if(reduce.matches)resume()
  }
  function up(e){if(drag===e.pointerId)drag=null}
  const listeners={pointerdown:down,pointermove:pan,lostpointercapture:up,pointercancel:up,pointerup:up,webglcontextlost:fallback}
  for(const [event,fn] of Object.entries(listeners))canvas.addEventListener(event,fn)
  const size=new ResizeObserver(()=>{resize();resume()})
  const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()})
  canvas.dataset.place=String(id)
  host.appendChild(canvas)
  size.observe(host);visibility.observe(host)
  document.addEventListener("visibilitychange",resume)
  reduce.addEventListener("change",resume)
  return ()=>{
    visible=false
    cancelAnimationFrame(raf)
    visibility.disconnect();size.disconnect()
    document.removeEventListener("visibilitychange",resume)
    reduce.removeEventListener("change",resume)
    for(const [event,fn] of Object.entries(listeners))canvas.removeEventListener(event,fn)
    delete stage.dataset.cameraYaw
    scene.dispose()
    release(renderer)
  }
}
