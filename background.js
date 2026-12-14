import { isActive, hostMatches } from "./schedule.js";

let chain = Promise.resolve();
const sync = () => (chain = chain.then(applyRules).catch((e) => console.error(e)));

async function applyRules() {
  const { sites = [] } = await chrome.storage.sync.get("sites");
  const domains = [...new Set(sites.filter((s) => isActive(s)).map((s) => s.domain))];

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules: domains.map((d, i) => ({
      id: i + 1,
      priority: 1,
      action: { type: "redirect", redirect: { extensionPath: `/blocked.html?d=${encodeURIComponent(d)}` } },
      condition: { urlFilter: `||${d}^`, resourceTypes: ["main_frame"] },
    })),
  });

  // Rules only catch new navigations, so also redirect tabs already open on a blocked site.
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.url || !/^https?:/.test(tab.url)) continue;
    const host = new URL(tab.url).hostname;
    const d = domains.find((dom) => hostMatches(host, dom));
    if (d) chrome.tabs.update(tab.id, { url: chrome.runtime.getURL(`blocked.html?d=${encodeURIComponent(d)}`) });
  }
}

function ensureAlarm() {
  chrome.alarms.get("tick", (a) => { if (!a) chrome.alarms.create("tick", { periodInMinutes: 1 }); });
}

chrome.runtime.onInstalled.addListener(() => { ensureAlarm(); sync(); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm(); sync(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "tick") sync(); });
chrome.storage.onChanged.addListener((c, area) => { if (area === "sync" && c.sites) sync(); });
ensureAlarm();
