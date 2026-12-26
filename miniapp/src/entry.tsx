import { createRoot } from "react-dom/client";
import Brezel from "./Brezel";
import {AgePreview} from "./age-preview";
import {connectTelegram,telegram} from "./telegram-host";
import "./visual.css";
import "./phone.css";
import "./polish.css";
import "./game.css";
import "./candy.css";

declare const __BREZEL_PREVIEW__:boolean;
const root=createRoot(document.getElementById("root")!);
function render() {
  if(!__BREZEL_PREVIEW__&&!telegram()?.initData){
    root.render(<main className="preview-review">
      <header><h1>Brezel Worlds</h1></header>
      <p>Открой приложение из чата в Telegram, чтобы продолжить с сохранённого места.</p>
      <a href="https://t.me/GermanBrezelBot">Перейти в чат</a>
    </main>);
    return;
  }
  const rewardPreview=__BREZEL_PREVIEW__&&(location.hash==="#new-rewards"||document.documentElement.dataset.review==="new-rewards");
  root.render(rewardPreview?<AgePreview key="new-rewards" rewards/>:
    __BREZEL_PREVIEW__&&(location.hash==="#ages"||document.documentElement.dataset.review==="ages")?<AgePreview key="ages"/>:<Brezel/>);
}
render();
if(!__BREZEL_PREVIEW__ && (telegram() || !new URLSearchParams(location.hash.slice(1)).has("tgWebAppData"))){
  window.dispatchEvent(new Event("brezel-mounted"));
}
if(__BREZEL_PREVIEW__)window.addEventListener("hashchange",render);
requestAnimationFrame(connectTelegram);
import "./worlds.css";

import "./yard-layout.css";
import "./unified.css";
