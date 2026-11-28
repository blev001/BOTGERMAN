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
      <header><h1>Brezel</h1></header>
      <p>Открой приложение из чата в Telegram, чтобы продолжить с сохранённого места.</p>
      <a href="https://t.me/GermanBrezelBot">Перейти в чат</a>
    </main>);
    return;
  }
  root.render(__BREZEL_PREVIEW__&&(location.hash==="#ages"||document.documentElement.dataset.review==="ages")?<AgePreview/>:<Brezel/>);
}
render();
if(__BREZEL_PREVIEW__)window.addEventListener("hashchange",render);
requestAnimationFrame(connectTelegram);
