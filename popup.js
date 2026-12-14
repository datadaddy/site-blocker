import { normalizeDomain, isActive } from "./schedule.js";

const $ = (id) => document.getElementById(id);
const { sites = [] } = await chrome.storage.sync.get("sites");
$("status").textContent = `${sites.filter((s) => isActive(s)).length} of ${sites.length} site(s) blocked right now`;

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const domain = /^https?:/.test(tab?.url) && normalizeDomain(new URL(tab.url).hostname);
const listed = sites.some((s) => s.domain === domain);
$("host").textContent = domain || "—";
$("block").disabled = !domain || listed;
if (listed) $("block").textContent = "Already on your list";

$("block").onclick = async () => {
  sites.push({ id: crypto.randomUUID(), domain, enabled: true, always: true });
  await chrome.storage.sync.set({ sites });
  close();
};
$("manage").onclick = () => chrome.runtime.openOptionsPage();
