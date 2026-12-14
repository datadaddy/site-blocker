import { isActive } from "./schedule.js";

// Serialize runs: overlapping updateDynamicRules calls would clash on rule IDs.
let chain = Promise.resolve();
const sync = () => (chain = chain.then(applyRules).catch(console.error));

async function applyRules() {
  const { sites = [] } = await chrome.storage.sync.get("sites");
  const domains = [...new Set(sites.filter((s) => isActive(s)).map((s) => s.domain))];

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id),
    addRules: domains.map((d, i) => ({
      id: i + 1,
      action: { type: "redirect", redirect: { extensionPath: `/blocked.html?d=${d}` } },
      condition: { urlFilter: `||${d}^`, resourceTypes: ["main_frame"] },
    })),
  });

  // Rules only catch new requests; reload open tabs on blocked sites so they get redirected.
  if (!domains.length) return;
  const tabs = await chrome.tabs.query({ url: domains.flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]) });
  tabs.forEach((t) => chrome.tabs.reload(t.id));
}

// Alarms can be lost on browser restart, so recreate on startup as well as install.
const init = () => { chrome.alarms.create("tick", { periodInMinutes: 1 }); sync(); };
chrome.runtime.onInstalled.addListener(init);
chrome.runtime.onStartup.addListener(init);
chrome.alarms.onAlarm.addListener(sync);
chrome.storage.onChanged.addListener(sync);
