// Site: { id, domain, enabled, always, days: [0..6] (0=Sun), start: "HH:MM", end: "HH:MM" }

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "https://www.Example.com/path" -> "example.com"; null if not a domain.
export function normalizeDomain(input) {
  const s = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#:]/)[0].replace(/^www\./, "");
  return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(s) ? s : null;
}

const toMin = (hhmm) => { const [h, m] = hhmm.split(":"); return h * 60 + +m; };

export function isActive(site, now = new Date()) {
  if (!site.enabled) return false;
  if (site.always) return true;
  const day = now.getDay(), m = now.getHours() * 60 + now.getMinutes();
  const s = toMin(site.start), e = toMin(site.end);
  if (s < e) return site.days.includes(day) && m >= s && m < e;
  // Overnight (or 24h if start == end): starts on a selected day, ends the next day.
  return (site.days.includes(day) && m >= s) || (site.days.includes((day + 6) % 7) && m < e);
}

// First minute when no entry for this domain is active; null if not within a week.
export function nextUnblock(sites, domain, now = new Date()) {
  const own = sites.filter((s) => s.domain === domain);
  const t = new Date(now); t.setSeconds(0, 0);
  for (let i = 0; i < 7 * 24 * 60; i++, t.setMinutes(t.getMinutes() + 1))
    if (!own.some((s) => isActive(s, t))) return t;
  return null;
}

export function describe(site) {
  if (site.always) return "Always";
  const days = site.days.length === 7 ? "Every day" : site.days.map((d) => DAY_NAMES[d]).join(", ");
  return `${days} · ${site.start}–${site.end}`;
}
