import { isActive } from "./schedule.js";

// Serialize runs: overlapping updateDynamicRules calls would clash on rule IDs.
let chain = Promise.resolve();
const sync = () => (chain = chain.then(applyRules).catch(console.error));

async function applyRules() {
  const { sites = [] } = await chrome.storage.sync.get("sites");
  const { snoozes = {} } = await chrome.storage.local.get("snoozes"); // { domain: unblockedUntilMs }
  const domains = [...new Set(sites.filter((s) => isActive(s)).map((s) => s.domain))]
    .filter((d) => !(snoozes[d] > Date.now()));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id),
    addRules: domains.map((d, i) => ({
      id: i + 1,
      // Whole-URL regex so \0 carries the original URL to the block page (for "unblock briefly").
      action: { type: "redirect", redirect: { regexSubstitution: chrome.runtime.getURL(`blocked.html?d=${d}#\\0`) } },
      condition: { regexFilter: `^https?://([^/?#]*\\.)?${d.replaceAll(".", "\\.")}([:/?#].*)?$`, resourceTypes: ["main_frame"] },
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

// Block page asks to unblock a domain for 1-5 minutes; reply once the rule is gone so it can navigate.
chrome.runtime.onMessage.addListener(({ snooze, minutes }, _sender, reply) => {
  const until = Date.now() + Math.min(Math.max(minutes, 1), 5) * 60000;
  chrome.storage.local.get("snoozes")
    .then(({ snoozes = {} }) => chrome.storage.local.set({ snoozes: { ...snoozes, [snooze]: until } }))
    .then(() => { chrome.alarms.create(`snooze-${snooze}`, { when: until }); return sync(); })
    .then(() => reply());
  return true; // keep the channel open for the async reply
});
