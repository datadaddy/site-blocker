import { nextUnblock } from "./schedule.js";

const domain = new URLSearchParams(location.search).get("d");
document.getElementById("title").textContent = `${domain} is blocked`;
document.getElementById("settings").onclick = () => chrome.runtime.openOptionsPage();

const { sites = [] } = await chrome.storage.sync.get("sites");
const t = nextUnblock(sites, domain);
document.getElementById("when").textContent = t
  ? `Available again ${t.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.`
  : "Blocked at all times. Stay focused.";
