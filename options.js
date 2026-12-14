import { DAY_NAMES, normalizeDomain, isActive, describe } from "./schedule.js";

const $ = (id) => document.getElementById(id);
const getSites = async () => (await chrome.storage.sync.get("sites")).sites || [];
const saveSites = (sites) => chrome.storage.sync.set({ sites });

$("days").innerHTML = DAY_NAMES.map((d, i) =>
  `<label><input type="checkbox" value="${i}" ${i >= 1 && i <= 5 ? "checked" : ""}>${d}</label>`).join("");

document.querySelectorAll("input[name=mode]").forEach((r) =>
  r.addEventListener("change", () => { $("sched").hidden = r.value !== "scheduled" || !r.checked; }));

$("add").addEventListener("click", async () => {
  $("err").textContent = "";
  const domain = normalizeDomain($("domain").value);
  if (!domain) return ($("err").textContent = "Enter a valid domain, like reddit.com");
  const always = document.querySelector("input[name=mode]:checked").value === "always";
  const days = [...$("days").querySelectorAll("input:checked")].map((c) => +c.value);
  if (!always && !days.length) return ($("err").textContent = "Pick at least one day");
  const sites = await getSites();
  sites.push({ id: crypto.randomUUID(), domain, enabled: true, always, days, start: $("start").value, end: $("end").value });
  await saveSites(sites);
  $("domain").value = "";
});
$("domain").addEventListener("keydown", (e) => { if (e.key === "Enter") $("add").click(); });

async function render() {
  const sites = await getSites();
  const list = $("list");
  if (!sites.length) { list.innerHTML = `<p class="muted">No sites yet.</p>`; return; }
  list.innerHTML = "";
  for (const s of sites) {
    const row = document.createElement("div");
    row.className = "site";
    const on = isActive(s);
    row.innerHTML = `
      <input type="checkbox" title="Enabled" ${s.enabled ? "checked" : ""}>
      <div class="info"><div class="domain"></div><div class="muted">${describe(s)}</div></div>
      <span class="badge ${on ? "on" : ""}">${on ? "Blocking now" : s.enabled ? "Not now" : "Off"}</span>
      <button class="link" title="Remove">✕</button>`;
    row.querySelector(".domain").textContent = s.domain;
    row.querySelector("input").addEventListener("change", async (e) => {
      const all = await getSites(); const t = all.find((x) => x.id === s.id);
      if (t) { t.enabled = e.target.checked; await saveSites(all); }
    });
    row.querySelector("button").addEventListener("click", async () => {
      await saveSites((await getSites()).filter((x) => x.id !== s.id));
    });
    list.appendChild(row);
  }
}

chrome.storage.onChanged.addListener((c) => { if (c.sites) render(); });
setInterval(render, 30000);
render();
