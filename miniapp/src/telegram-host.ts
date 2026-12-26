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
export function telegram() {
  return (window as Window & {Telegram?:{WebApp?:Host}}).Telegram?.WebApp;
}
export function connectTelegram() {
  const app=telegram();
  if(!app)return;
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
