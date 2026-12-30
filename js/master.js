// Master lists kept on this device and reused across events:
//   guests:   families / households with adult and kid counts
//   caterers: name, phone, note
// Stored under their own key, separate from the shared event store.
// Events copy the values they need, so editing a master entry never
// silently rewrites an old event.

import { uid } from "./util.js";

export const MASTER_KEY = "ep_master_v1";
const MAX_GUESTS = 500;
const MAX_CATERERS = 100;

const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const int = (v, min, max) => Math.min(max, Math.max(min, parseInt(v, 10) || 0));
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const idOf = (v, prefix) => (typeof v === "string" && v ? v.slice(0, 40) : uid(prefix));

export const MAX_MEMBERS = 20;

/** Optional named members of a family: name plus an optional phone. Counts still come from adults/kids. */
export function cleanMembers(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).slice(0, MAX_MEMBERS)
    .map((m) => ({ id: idOf(m.id, "mm"), name: clip(m.name, 60), phone: clip(m.phone, 30) }))
    .filter((m) => m.name);
}

export function cleanMasterGuest(g) {
  let adults = int(g.adults, 0, 50);
  const kids = int(g.kids, 0, 50);
  if (adults + kids === 0) adults = 1;
  const out = { id: idOf(g.id, "mg"), name: clip(g.name, 60), adults, kids, phone: clip(g.phone, 30), group: clip(g.group, 30) };
  const members = cleanMembers(g.members);
  if (members.length) out.members = members;
  return out;
}

export function cleanCaterer(c) {
  return { id: idOf(c.id, "mc"), name: clip(c.name, 60), phone: clip(c.phone, 30), note: clip(c.note, 80) };
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(MASTER_KEY));
    return {
      guests: Array.isArray(d?.guests) ? d.guests.filter(isObj).slice(0, MAX_GUESTS).map(cleanMasterGuest).filter((g) => g.name) : [],
      caterers: Array.isArray(d?.caterers) ? d.caterers.filter(isObj).slice(0, MAX_CATERERS).map(cleanCaterer).filter((c) => c.name) : [],
    };
  } catch (e) {
    return { guests: [], caterers: [] };
  }
}

function save(m) {
  localStorage.setItem(MASTER_KEY, JSON.stringify(m));
}

const byName = (a, b) => a.name.localeCompare(b.name);

export const Master = {
  all: load,
  guests: () => load().guests.sort(byName),
  caterers: () => load().caterers.sort(byName),

  upsertGuest(input) {
    const m = load();
    const g = cleanMasterGuest(input);
    if (!g.name) return null;
    const i = m.guests.findIndex((x) => x.id === g.id);
    if (i >= 0) m.guests[i] = g; else if (m.guests.length < MAX_GUESTS) m.guests.push(g); else return null;
    save(m);
    return g;
  },
  removeGuest(id) { const m = load(); m.guests = m.guests.filter((g) => g.id !== id); save(m); },

  upsertCaterer(input) {
    const m = load();
    const c = cleanCaterer(input);
    if (!c.name) return null;
    const i = m.caterers.findIndex((x) => x.id === c.id);
    if (i >= 0) m.caterers[i] = c; else if (m.caterers.length < MAX_CATERERS) m.caterers.push(c); else return null;
    save(m);
    return c;
  },
  removeCaterer(id) { const m = load(); m.caterers = m.caterers.filter((c) => c.id !== id); save(m); },

  /** Empty both lists (used by the guarded "Delete master lists" admin action). */
  clearAll() { save({ guests: [], caterers: [] }); },

  /** Merge a backup's master data by id. Returns counts. */
  merge(payload) {
    const m = load();
    let added = 0, updated = 0;
    const fold = (list, incoming, clean, max) => {
      if (!Array.isArray(incoming)) return;
      for (const raw of incoming.filter(isObj)) {
        const item = clean(raw);
        if (!item.name) continue;
        const i = list.findIndex((x) => x.id === item.id);
        if (i >= 0) { list[i] = item; updated++; } else if (list.length < max) { list.push(item); added++; }
      }
    };
    fold(m.guests, payload?.guests, cleanMasterGuest, MAX_GUESTS);
    fold(m.caterers, payload?.caterers, cleanCaterer, MAX_CATERERS);
    save(m);
    return { added, updated };
  },
};
