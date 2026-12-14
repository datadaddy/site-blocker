import { normalizeDomain, isActive } from "./schedule.js";

const $ = (id) => document.getElementById(id);
const { sites = [] } = await chrome.storage.sync.get("sites");
const active = sites.filter((s) => isActive(s)).length;
$("status").textContent = `${active} of ${sites.length} site${sites.length === 1 ? "" : "s"} blocked right now`;

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const domain = tab?.url && /^https?:/.test(tab.url) ? normalizeDomain(new URL(tab.url).hostname) : null;
$("host").textContent = domain || "—";
if (!domain || sites.some((s) => s.domain === domain)) {
  $("block").disabled = true;
  if (domain) $("block").textContent = "Already on your list";
}
$("block").addEventListener("click", async () => {
  sites.push({ id: crypto.randomUUID(), domain, enabled: true, always: true, days: [], start: "09:00", end: "17:00" });
  await chrome.storage.sync.set({ sites });
  window.close();
});
$("manage").addEventListener("click", () => chrome.runtime.openOptionsPage());
