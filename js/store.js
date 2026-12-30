// EventStore: the shared data layer, lifted from Countdown Timer and extended.
//
// Contract (see Countdown's SPEC-design "Event Planner integration"):
//   - same localStorage key as Countdown: forje_events_v1
//   - same export envelope: { type: "forje-events", schemaVersion, ... }
//   - Event Planner fields are ADDITIVE and OPTIONAL on the same record.
//
// Difference from Countdown's store: normalise() keeps fields it does not
// know about, and import merges into the existing record instead of
// replacing it, so nothing a sibling app wrote is ever dropped.

import { uid } from "./util.js";
import { APP_NAME, APP_VERSION } from "./config.js";
import { Master, cleanMembers } from "./master.js";

export const STORAGE_KEY = "forje_events_v1";
export const SCHEMA_VERSION = 1;
export const SOURCE = "event-planner";

export const RSVP = ["invited", "yes", "maybe", "no"];
export const TASK_KINDS = ["todo", "buy"];
export const COURSES = ["Starter", "Main", "Side", "Dessert", "Drinks", "Other"];

const VALID_REPEAT = { none: 1, weekly: 1, monthly: 1, yearly: 1, custom: 1 };
const VALID_UNIT = { day: 1, week: 1, month: 1, year: 1 };
const MAX_ITEMS = 500; // per list, guards against runaway/hostile imports

const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Adults and kids for a guest entry; older entries only have a total, read as adults. */
export function splitOf(g) {
  const hasSplit = g.adults !== undefined || g.kids !== undefined;
  return hasSplit ? { adults: g.adults || 0, kids: g.kids || 0 } : { adults: g.count || 1, kids: 0 };
}

function cleanGuests(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, MAX_ITEMS).map((g) => {
    const out = {
      id: typeof g.id === "string" && g.id ? g.id.slice(0, 40) : uid("g"),
      name: clip(g.name, 60),
      rsvp: RSVP.includes(g.rsvp) ? g.rsvp : "invited",
    };
    if (g.adults !== undefined || g.kids !== undefined) {
      let a = Math.min(50, Math.max(0, parseInt(g.adults, 10) || 0));
      const k = Math.min(50, Math.max(0, parseInt(g.kids, 10) || 0));
      if (a + k === 0) a = 1;
      out.adults = a; out.kids = k; out.count = a + k;
    } else {
      out.count = Math.min(50, Math.max(1, parseInt(g.count, 10) || 1));
    }
    if (typeof g.masterId === "string" && g.masterId) out.masterId = g.masterId.slice(0, 40);
    const members = cleanMembers(g.members);
    if (members.length) out.members = members;
    return out;
  }).filter((g) => g.name);
}

function cleanCaterers(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, 10).map((c) => ({
    id: typeof c.id === "string" && c.id ? c.id.slice(0, 40) : uid("c"),
    name: clip(c.name, 60),
    phone: clip(c.phone, 30),
    note: clip(c.note, 80),
  })).filter((c) => c.name);
}

function cleanCoHosts(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, 5).map((h) => ({
    id: typeof h.id === "string" && h.id ? h.id.slice(0, 40) : uid("h"),
    name: clip(h.name, 60),
    phone: clip(h.phone, 30),
  })).filter((h) => h.name);
}

function cleanTasks(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, MAX_ITEMS).map((t) => ({
    id: typeof t.id === "string" && t.id ? t.id.slice(0, 40) : uid("t"),
    text: clip(t.text, 100),
    kind: TASK_KINDS.includes(t.kind) ? t.kind : "todo",
    done: !!t.done,
  })).filter((t) => t.text);
}

function cleanMenu(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, MAX_ITEMS).map((m) => ({
    id: typeof m.id === "string" && m.id ? m.id.slice(0, 40) : uid("m"),
    item: clip(m.item, 80),
    course: COURSES.includes(m.course) ? m.course : "Other",
    note: clip(m.note, 80),
  })).filter((m) => m.item);
}

/** True when the date string can be shown and counted down. All-day dates are "YYYY-MM-DD". */
export function isReadableDate(date, allDay) {
  if (typeof date !== "string" || !date) return false;
  if (allDay) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return false;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  }
  return !isNaN(new Date(date).getTime());
}

function validate(ev) {
  return isObj(ev) && typeof ev.id === "string" && typeof ev.title === "string" && isReadableDate(ev.date, ev.allDay);
}

const timeOf = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? t : 0; };

/**
 * @param {object} input
 * @param {{touch?: boolean}} [opts] touch=false keeps the record's own updatedAt (used by import).
 */
function normalise(input, { touch = true } = {}) {
  const now = new Date().toISOString();
  const out = { ...input }; // keep unknown fields from sibling apps
  out.id = typeof input.id === "string" && input.id ? input.id : uid("ev");
  out.title = clip(input.title, 80);
  out.date = input.date;
  out.allDay = !!input.allDay;
  out.category = clip(input.category, 30) || "General";
  out.repeat = VALID_REPEAT[input.repeat] ? input.repeat : "none";
  if (out.repeat === "custom") {
    const n = parseInt(input.repeatEvery, 10);
    out.repeatEvery = isNaN(n) || n < 1 ? 1 : Math.min(n, 999);
    out.repeatUnit = VALID_UNIT[input.repeatUnit] ? input.repeatUnit : "week";
  } else {
    delete out.repeatEvery;
    delete out.repeatUnit;
  }
  out.notes = clip(input.notes, 140);
  out.createdAt = input.createdAt || now;
  out.updatedAt = touch || !timeOf(input.updatedAt) ? now : input.updatedAt;
  out.source = input.source || SOURCE;
  // Event Planner fields: only touched when present, so a Countdown-only
  // record stays exactly as Countdown wrote it until a planner field is set.
  if ("venue" in input) out.venue = clip(input.venue, 120);
  if ("venueAddress" in input) out.venueAddress = clip(input.venueAddress, 200);
  // Venue map: either coordinates, a pasted maps link, or both.
  if ("venueLat" in input || "venueLng" in input) {
    const has = (v) => v !== null && v !== undefined && v !== "";
    const la = Number(input.venueLat), ln = Number(input.venueLng);
    if (has(input.venueLat) && has(input.venueLng) && Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
      out.venueLat = la; out.venueLng = ln;
    } else { delete out.venueLat; delete out.venueLng; }
  }
  if ("mapUrl" in input) {
    const u = String(input.mapUrl ?? "").trim();
    if (u.length <= 500 && /^https?:\/\/\S+$/i.test(u)) out.mapUrl = u; else delete out.mapUrl;
  }
  // Host and invitation details.
  if ("hostName" in input) out.hostName = clip(input.hostName, 60);
  if ("hostPhone" in input) out.hostPhone = clip(input.hostPhone, 30);
  if ("hostEmail" in input) out.hostEmail = clip(input.hostEmail, 100);
  if ("coHosts" in input) out.coHosts = cleanCoHosts(input.coHosts);
  if ("rsvpBy" in input) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(input.rsvpBy ?? ""))) out.rsvpBy = input.rsvpBy; else delete out.rsvpBy;
  }
  if ("inviteMessage" in input) out.inviteMessage = String(input.inviteMessage ?? "").trim().slice(0, 300);
  if ("plan" in input) out.plan = String(input.plan ?? "").trim().slice(0, 2000);
  if ("guests" in input) out.guests = cleanGuests(input.guests);
  if ("tasks" in input) out.tasks = cleanTasks(input.tasks);
  if ("menu" in input) out.menu = cleanMenu(input.menu);
  if ("caterers" in input || "catererId" in input) {
    out.caterers = cleanCaterers(input.caterers);
    if (out.caterers.some((c) => c.id === input.catererId)) out.catererId = input.catererId; else delete out.catererId;
  }
  return out;
}

// Records in storage that this app cannot show (missing fields, unreadable date) are
// kept aside and written back unchanged on every save, so they are never lost.
let unreadable = [];
export const CORRUPT_PREFIX = STORAGE_KEY + "_unreadable_";

function load() {
  let raw;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { unreadable = []; return []; }
  if (!raw) { unreadable = []; return []; }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    // Keep a copy of the unreadable text before the next save replaces it.
    try {
      const already = Object.keys(localStorage).some((k) => k.startsWith(CORRUPT_PREFIX) && localStorage.getItem(k) === raw);
      if (!already) localStorage.setItem(CORRUPT_PREFIX + Date.now(), raw);
    } catch (err) { /* storage full or blocked: nothing more we can do */ }
    console.warn("EventStore: stored events could not be read; a copy was kept under " + CORRUPT_PREFIX + "*.", e);
    unreadable = [];
    return [];
  }
  if (!Array.isArray(data)) { unreadable = data == null ? [] : [data]; return []; }
  unreadable = data.filter((e) => !validate(e));
  return data.filter(validate);
}

function save(events) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...events, ...unreadable]));
}

export const EventStore = {
  all: load,
  get: (id) => load().find((e) => e.id === id) || null,

  add(input) {
    const events = load();
    const ev = normalise(input);
    events.push(ev);
    save(events);
    return ev;
  },

  update(id, input) {
    const events = load();
    const i = events.findIndex((e) => e.id === id);
    if (i === -1) return null;
    const merged = normalise({ ...events[i], ...input, id, createdAt: events[i].createdAt });
    events[i] = merged;
    save(events);
    return merged;
  },

  remove(id) {
    save(load().filter((e) => e.id !== id));
  },

  /** Delete several events at once. Returns how many were removed. Unreadable records are never touched. */
  removeMany(ids) {
    const drop = new Set(ids);
    const before = load();
    const keep = before.filter((e) => !drop.has(e.id));
    if (keep.length !== before.length) save(keep);
    return before.length - keep.length;
  },

  exportEnvelope() {
    return {
      type: "forje-events",
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: APP_NAME,
      appVersion: APP_VERSION,
      events: load(),
      master: Master.all(), // extra top-level field; Countdown ignores it
    };
  },

  /**
   * Merge by id. When the same event exists on both sides, the copy edited most recently
   * (updatedAt) wins; an older incoming copy is skipped and counted in `older`. When the
   * incoming copy wins, fields only the existing record has (e.g. planner fields that a
   * Countdown backup doesn't carry) are kept. A plain array of events is also accepted,
   * as in Countdown's import.
   */
  importEnvelope(payload) {
    let incoming;
    if (Array.isArray(payload)) incoming = payload;
    else if (isObj(payload) && payload.type === "forje-events" && Array.isArray(payload.events)) incoming = payload.events;
    else throw new Error("Unrecognised file. Expected a forje-events backup.");

    const byId = new Map(load().map((e) => [e.id, e]));
    let added = 0, updated = 0, skipped = 0, older = 0;
    for (const raw of incoming) {
      if (!validate(raw)) { skipped++; continue; }
      const existing = byId.get(raw.id);
      if (!existing) { added++; byId.set(raw.id, normalise(raw, { touch: false })); continue; }
      if (timeOf(raw.updatedAt) < timeOf(existing.updatedAt)) { older++; continue; }
      updated++;
      byId.set(raw.id, normalise({ ...existing, ...raw, createdAt: existing.createdAt || raw.createdAt }, { touch: false }));
    }
    const merged = [...byId.values()];
    save(merged);
    const masterRes = !Array.isArray(payload) && payload.master ? Master.merge(payload.master) : { added: 0, updated: 0 };
    return { added, updated, skipped, older, total: merged.length, masterAdded: masterRes.added, masterUpdated: masterRes.updated };
  },

  /** Records kept in storage that this app cannot show (for a notice in the UI). */
  unreadableCount() { load(); return unreadable.length; },
};
