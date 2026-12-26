type Insets = {top?:number;bottom?:number;left?:number;right?:number};
type HostButton = {setText:(text:string)=>void;show:()=>void;hide:()=>void;onClick:(handler:()=>void)=>void;offClick:(handler:()=>void)=>void};
type Host = {
  platform?:string;
  initData?:string;
  MainButton?:HostButton;
  BackButton?:Omit<HostButton,"setText">;
  HapticFeedback?:{impactOccurred:(style:"light"|"medium"|"heavy")=>void;notificationOccurred:(kind:"success"|"error"|"warning")=>void;selectionChanged?:()=>void};
  requestWriteAccess?:(callback:(allowed:boolean)=>void)=>void;
  ready?:()=>void;expand?:()=>void;onEvent?:(event:string,handler:()=>void)=>void;
  viewportStableHeight?:number;safeAreaInset?:Insets;contentSafeAreaInset?:Insets;colorScheme?:"light"|"dark";
};
const runtime=window as Window & {
  Telegram?:{WebApp?:Host};
  TelegramWebviewProxy?:{postEvent:(name:string,data:string)=>void};
};

// Keep the original signed string intact. Only the server validates the user.
function launchHost():Host|undefined {
  if(location.protocol==="file:")return;
  const params=new URLSearchParams(location.hash.slice(1));
  const initData=params.get("tgWebAppData");
  if(!initData)return;
  function post(eventType:string){
    try {
      if(runtime.TelegramWebviewProxy)runtime.TelegramWebviewProxy.postEvent(eventType,"{}");
      else if(window.parent!==window)window.parent.postMessage(
        JSON.stringify({eventType,eventData:{}}),"https://web.telegram.org");
    } catch {}
  }
  return {initData,platform:params.get("tgWebAppPlatform")||"other",
    ready:()=>post("web_app_ready"),expand:()=>post("web_app_expand")};
}
const launch=launchHost();
export function telegram() {
  const sdk=runtime.Telegram?.WebApp;
  return sdk?.initData?sdk:launch??sdk;
}
export function onTelegramReady(refresh:()=>void){
  if(!runtime.Telegram?.WebApp){
    document.getElementById("telegram-sdk")?.addEventListener("load",refresh,{once:true});
  }
}
let connected:Host|undefined;
export function connectTelegram() {
  const app=telegram();
  if(!app||app===connected)return;
  connected=app;
  const styles=document.documentElement.style;
  function update() {
    if(!app)return;
    if(app.viewportStableHeight&&app.viewportStableHeight>0)styles.setProperty("--telegram-height",app.viewportStableHeight+"px");
    for(const side of ["top","bottom","left","right"] as const) {
      const value=Math.max(app.safeAreaInset?.[side]??0,app.contentSafeAreaInset?.[side]??0);
      styles.setProperty("--telegram-"+side,value+"px");
    }
    document.documentElement.dataset.hostTheme=app.colorScheme??"light";
    window.dispatchEvent(new Event("brezel-theme-change"));
  }
  app.ready?.();
  app.expand?.();
  for(const event of ["viewportChanged","safeAreaChanged","contentSafeAreaChanged","themeChanged"])app.onEvent?.(event,update);
  update();
}
