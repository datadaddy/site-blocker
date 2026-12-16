import { nextUnblock } from "./schedule.js";

const domain = new URLSearchParams(location.search).get("d");
document.getElementById("title").textContent = `${domain} is blocked`;
document.getElementById("settings").onclick = () => chrome.runtime.openOptionsPage();

// Original URL arrives in the hash; only ever navigate back to a web page on the blocked site.
const u = URL.parse(location.hash.slice(1));
const original = u && /^https?:$/.test(u.protocol) && (u.hostname === domain || u.hostname.endsWith(`.${domain}`))
  ? u.href : `https://${domain}/`;
document.querySelectorAll("#snooze button").forEach((b) => b.onclick = async () => {
  await chrome.runtime.sendMessage({ snooze: domain, minutes: +b.textContent });
  location.replace(original);
});

const { sites = [] } = await chrome.storage.sync.get("sites");
const t = nextUnblock(sites, domain);
document.getElementById("when").textContent = t
  ? `Available again ${t.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.`
  : "Blocked at all times. Stay focused.";
