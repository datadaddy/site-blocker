// Shared schedule logic. A site looks like:
// { id, domain, enabled, always, days: [0..6] (0=Sun), start: "HH:MM", end: "HH:MM" }

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function normalizeDomain(input) {
  let s = String(input || "").trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].split(":")[0].replace(/^www\./, "");
  return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(s) ? s : null;
}

const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

export function isActive(site, now = new Date()) {
  if (!site.enabled) return false;
  if (site.always) return true;
  const day = now.getDay();
  const m = now.getHours() * 60 + now.getMinutes();
  const s = toMin(site.start), e = toMin(site.end);
  const days = site.days || [];
  if (s === e) return days.includes(day);                       // whole day
  if (s < e) return days.includes(day) && m >= s && m < e;      // same-day window
  // overnight window, e.g. 22:00-06:00 started on a selected day
  return (days.includes(day) && m >= s) || (days.includes((day + 6) % 7) && m < e);
}

export function hostMatches(host, domain) {
  host = host.replace(/^www\./, "");
  return host === domain || host.endsWith("." + domain);
}

// Next time (Date) this domain is no longer blocked by any entry, or null if never.
export function nextUnblock(sites, domain, now = new Date()) {
  const relevant = sites.filter((s) => s.domain === domain);
  if (relevant.some((s) => s.enabled && s.always)) return null;
  const t = new Date(now); t.setSeconds(0, 0);
  for (let i = 0; i < 7 * 24 * 60 + 1; i++) {
    if (!relevant.some((s) => isActive(s, t))) return t;
    t.setMinutes(t.getMinutes() + 1);
  }
  return null;
}

export function describe(site) {
  if (site.always) return "Always";
  const days = site.days.length === 7 ? "Every day" : site.days.map((d) => DAY_NAMES[d]).join(", ");
  return `${days} · ${site.start}–${site.end}`;
}
