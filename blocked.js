import { nextUnblock } from "./schedule.js";

const domain = new URLSearchParams(location.search).get("d") || "";
document.getElementById("title").textContent = `${domain || "This site"} is blocked`;
document.getElementById("settings").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });

const { sites = [] } = await chrome.storage.sync.get("sites");
const t = nextUnblock(sites, domain);
const fmt = { weekday: "short", hour: "numeric", minute: "2-digit" };
document.getElementById("when").textContent = t
  ? `Available again ${t.toLocaleString([], fmt)}.`
  : "Blocked at all times. Stay focused.";
