import { createRoot } from "react-dom/client";
import Brezel from "./Brezel";
import {AgePreview} from "./age-preview";
import { connectTelegram } from "./telegram-host";
import "./visual.css";
import "./phone.css";
import "./polish.css";
import "./game.css";
import "./candy.css";

declare const __BREZEL_PREVIEW__:boolean;
const root=createRoot(document.getElementById("root")!);
function render() {
  root.render(__BREZEL_PREVIEW__&&(location.hash==="#ages"||document.documentElement.dataset.review==="ages")?<AgePreview/>:<Brezel/>);
}
render();
if(__BREZEL_PREVIEW__)window.addEventListener("hashchange",render);
requestAnimationFrame(connectTelegram);
