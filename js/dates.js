// Countdown maths, lifted from Countdown Timer (recurrence-aware) plus a
// human "when" label. Pure functions, no DOM.

const MS_DAY = 86400000;

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function baseTarget(ev) {
  if (ev.allDay) {
    const d = new Date(ev.date + "T00:00:00");
    return isNaN(d) ? null : d;
  }
  const t = new Date(ev.date);
  return isNaN(t) ? null : t;
}

function repeatStep(ev) {
  switch (ev.repeat) {
    case "weekly": return { n: 1, unit: "week" };
    case "monthly": return { n: 1, unit: "month" };
    case "yearly": return { n: 1, unit: "year" };
    case "custom": return { n: Math.max(1, parseInt(ev.repeatEvery, 10) || 1), unit: ev.repeatUnit || "week" };
    default: return null;
  }
}

const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

/**
 * The k-th occurrence, always counted from the ORIGINAL date so it never drifts:
 * a monthly event on the 31st lands on the last day of shorter months and returns
 * to the 31st afterwards; a yearly event on 29 February falls on 28 February in
 * other years and on 29 February in leap years. Local time of day is kept.
 */
export function nthOccurrence(base, step, k) {
  if (step.unit === "day" || step.unit === "week") {
    const d = new Date(base);
    d.setDate(d.getDate() + k * step.n * (step.unit === "week" ? 7 : 1));
    return d;
  }
  const months = k * step.n * (step.unit === "year" ? 12 : 1);
  const total = base.getMonth() + months;
  const y = base.getFullYear() + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const day = Math.min(base.getDate(), daysInMonth(y, m));
  return new Date(y, m, day, base.getHours(), base.getMinutes(), base.getSeconds(), base.getMilliseconds());
}

// Longest real length of one step (DST days are 25 h, months up to 31 days, leap years
// 366 days). Dividing by it gives a step count that never overshoots, so occurrence()
// can jump close to "now" instead of looping from the original date.
const MAX_STEP_MS = { day: 25 * 3600000, week: 169 * 3600000, month: 31 * 86400000, year: 366 * 86400000 };

/** Next occurrence (or the base date for non-repeating events). */
export function occurrence(ev) {
  const base = baseTarget(ev);
  if (!base) return null;
  const step = repeatStep(ev);
  if (!step) return base;
  const now = new Date();
  const cmpNow = ev.allDay ? startOfDay(now) : now;
  const cmp = (d) => (ev.allDay ? startOfDay(d) : d);
  if (cmp(base) >= cmpNow) return base;
  // Start a little before the answer (the estimate never overshoots), then step forward.
  let k = Math.max(0, Math.floor((cmpNow - base) / (MAX_STEP_MS[step.unit] * step.n)) - 1);
  let d = nthOccurrence(base, step, k);
  let guard = 0;
  while (cmp(d) < cmpNow && guard < 5000) { k++; d = nthOccurrence(base, step, k); guard++; }
  return d;
}

/** Whole calendar days from today to the occurrence (negative = past). */
export function daysUntil(ev) {
  const tgt = occurrence(ev);
  if (!tgt) return null;
  if (ev.allDay) return Math.round((startOfDay(tgt) - startOfDay(new Date())) / MS_DAY);
  return Math.floor((tgt - new Date()) / MS_DAY);
}

function calendarDelta(ev) {
  const tgt = occurrence(ev);
  if (!tgt) return null;
  return Math.round((startOfDay(tgt) - startOfDay(new Date())) / MS_DAY);
}

export function isPast(ev) {
  if ((ev.repeat || "none") !== "none") return false;
  const d = daysUntil(ev);
  return d !== null && d < 0;
}

export function breakdown(ev) {
  const tgt = occurrence(ev);
  if (!tgt) return null;
  const diff = tgt - new Date();
  const abs = Math.abs(diff);
  return {
    past: diff < 0,
    days: Math.floor(abs / MS_DAY),
    hours: Math.floor((abs % MS_DAY) / 3600000),
    mins: Math.floor((abs % 3600000) / 60000),
  };
}

/** Short text such as "Today", "Tomorrow", "In 12 days", "3 days ago". */
export function whenLabel(ev) {
  const tgt = occurrence(ev);
  if (!tgt) return "";
  const dd = calendarDelta(ev);
  if (dd === 0) {
    if (ev.allDay) return "Today";
    const diff = tgt - new Date();
    if (diff < 0) return "Earlier today";
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return h > 0 ? `Today, in ${h}h ${m}m` : `Today, in ${m} min`;
  }
  if (dd === 1) return "Tomorrow";
  if (dd === -1) return "Yesterday";
  if (dd > 1) return `In ${dd} days`;
  return `${Math.abs(dd)} days ago`;
}

export function whenTone(ev) {
  const dd = calendarDelta(ev);
  if (dd === null) return "";
  if (dd < 0) return "past";
  if (dd === 0) return "today";
  if (dd <= 7) return "soon";
  return "";
}

export function fmtDate(ev) {
  const tgt = occurrence(ev);
  if (!tgt) return "Invalid date";
  let s = tgt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (!ev.allDay) s += " · " + tgt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return s;
}

export function repeatLabel(ev) {
  const r = ev.repeat || "none";
  if (r === "none") return "";
  if (r === "custom") {
    const n = Math.max(1, parseInt(ev.repeatEvery, 10) || 1);
    const u = ev.repeatUnit || "week";
    return n === 1 ? `Every ${u}` : `Every ${n} ${u}s`;
  }
  return r.charAt(0).toUpperCase() + r.slice(1);
}

/** Split an event's date into <input> values (local date and optional time). */
export function toInputParts(ev) {
  if (ev.allDay) return { date: ev.date.slice(0, 10), time: "" };
  const d = new Date(ev.date);
  if (isNaN(d)) return { date: "", time: "" };
  const p = (n) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

/** Build the stored date string from <input> values. */
export function fromInputParts(date, time) {
  if (!time) return { date, allDay: true };
  const d = new Date(`${date}T${time}`);
  return { date: d.toISOString(), allDay: false };
}
