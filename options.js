import { DAY_NAMES, normalizeDomain, isActive, describe } from "./schedule.js";

const $ = (id) => document.getElementById(id);
const form = $("add");
const save = (sites) => chrome.storage.sync.set({ sites });

$("days").innerHTML = DAY_NAMES.map((d, i) =>
  `<label><input type="checkbox" value="${i}" ${i % 6 ? "checked" : ""}>${d}</label>`).join(""); // Mon–Fri default

form.addEventListener("change", () => { $("sched").hidden = form.mode.value === "always"; });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const domain = normalizeDomain(form.domain.value);
  const always = form.mode.value === "always";
  const days = [...$("days").querySelectorAll(":checked")].map((c) => +c.value);
  $("err").textContent = !domain ? "Enter a valid domain, like reddit.com" : !always && !days.length ? "Pick at least one day" : "";
  if ($("err").textContent) return;
  const { sites = [] } = await chrome.storage.sync.get("sites");
  sites.push({ id: crypto.randomUUID(), domain, enabled: true, always, days, start: form.start.value, end: form.end.value });
  await save(sites);
  form.domain.value = "";
});

async function render() {
  const { sites = [] } = await chrome.storage.sync.get("sites");
  $("list").replaceChildren();
  if (!sites.length) $("list").innerHTML = `<p class="muted">No sites yet.</p>`;
  for (const s of sites) {
    const on = isActive(s);
    const row = document.createElement("div");
    row.className = "site";
    row.innerHTML = `
      <input type="checkbox" title="Enabled" ${s.enabled ? "checked" : ""}>
      <div class="info"><div class="domain">${s.domain}</div><div class="muted">${describe(s)}</div></div>
      <span class="badge ${on ? "on" : ""}">${on ? "Blocking now" : s.enabled ? "Not now" : "Off"}</span>
      <button class="link" title="Remove">✕</button>`;
    row.querySelector("input").onchange = (e) => { s.enabled = e.target.checked; save(sites); };
    row.querySelector("button").onclick = () => save(sites.filter((x) => x !== s));
    $("list").append(row);
  }
}

chrome.storage.onChanged.addListener(render);
render();
