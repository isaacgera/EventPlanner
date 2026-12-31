// Event Planner UI: state, rendering, event handling.
// Rendering is template-string based; every dynamic value goes through esc().

import { APP_NAME, APP_VERSION } from "./config.js";
import { EventStore, RSVP, COURSES, splitOf } from "./store.js";
import { Master } from "./master.js";
import * as D from "./dates.js";
import { esc, uid, toast, releaseToast, ICONS, downloadFile, shareFile, slug } from "./util.js";
import { PALETTES, applyPalette, setPalette, setCustom, getSelection, getCustom } from "./palette.js";
import { parseLocation, mapsUrl, mapFieldValue, mapLinkLabel } from "./geo.js";
import { renderInvitation, qrTarget, renderSummary, stitchPages, canvasToBlob, inviteText, summaryText, INVITE_STYLES } from "./render.js";
import { canvasesToPdf } from "./pdf.js";
import { watchForUpdates } from "./updates.js";
import { initAdmin } from "./admin.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const CATEGORIES = ["General", "Birthday", "Anniversary", "Wedding", "Party", "Gathering", "Holiday", "Trip", "Deadline", "Event"];
const TABS = [["overview", "Overview"], ["guests", "Guests"], ["tasks", "To-do & Buy"], ["menu", "Menu"]];
const RSVP_LABEL = { invited: "Invited", yes: "Going", maybe: "Maybe", no: "Can't come" };
const KEY_CATS = "ep_categories";
const KEY_GROUP = "ep_groupby";
const KEY_SORT = "ep_sort";
const SORTS = ["soonest", "latest", "name", "category"];
const NEW_CATEGORY = "__new__";

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: setting lasts this session only */ } },
};

const PAGE_SIZE = 10; // events per page in the list

const state = {
  filter: "upcoming", query: "", cat: "", group: store.get(KEY_GROUP) === "1",
  selectedId: null, tab: "overview", editingId: null, page: 1,
  sort: SORTS.includes(store.get(KEY_SORT)) ? store.get(KEY_SORT) : "soonest",
};

/* ------------------------------------------------- service worker + updates */
// Registered first, so an error later in this module can't stop offline support.
// The worker does not skipWaiting by itself: when a new version is ready, updates.js shows
// "Update now / Later" and only swaps it in if the user agrees.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js")
    .then((reg) => watchForUpdates(reg))
    .catch((err) => console.warn("Service worker registration failed:", err));
}

const layout = $("#main");
const detailPane = $("#detailPane");
const isNarrow = () => window.matchMedia("(max-width: 899px)").matches;
const isPhone = () => window.matchMedia("(max-width: 599px)").matches;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const setPane = (p) => { layout.dataset.pane = p; };

/* ------------------------------------------------------ view transitions */
// Soft cross-fade for navigation (see .kiro/steering/view-transitions.md). Data changes
// happen immediately inside the callback; only the visual swap is animated.
function withTransition(update) {
  if (!document.startViewTransition || reduceMotion.matches || document.querySelector("dialog[open]:not(.as-page)")) {
    update();
    return Promise.resolve();
  }
  return document.startViewTransition(update).updateCallbackDone.catch(() => {});
}

/* ---------------------------------------------------------- focus helpers */
/** A selector that finds "the same" control again after render() rebuilds the HTML. */
function selectorFor(el) {
  if (!el || el === document.body || !(el instanceof Element)) return "";
  if (el.id) return "#" + CSS.escape(el.id);
  const d = el.dataset || {};
  for (const k of ["action", "nav", "doc", "change", "form", "tab", "filter", "pal"]) {
    if (d[k] !== undefined) {
      let s = `[data-${k}="${CSS.escape(d[k])}"]`;
      if (d.id) s += `[data-id="${CSS.escape(d.id)}"]`;
      return s;
    }
  }
  if (el.closest("#menu")) return "#btnMenu";
  return "";
}

/** Fallback focus target when the control that opened something no longer exists. */
function fallbackFocus() {
  const h = $("#detailPane h2");
  if (h && h.offsetParent) return h;
  const first = $(".event-card[aria-current]") || $(".event-card");
  if (first && first.offsetParent) return first;
  return isPhone() ? $('.bottom-nav [data-nav="events"]') : $("#btnNew");
}

/* ------------------------------------------- dialogs: open and return focus */
function openModal(dlg) {
  const opener = document.activeElement;
  dlg._opener = opener && opener !== document.body ? opener : null;
  dlg._openerSel = selectorFor(opener);
  if (dlg.hasAttribute("data-page") && isPhone()) openAsPage(dlg);
  else dlg.showModal();
}

/* ------------------------------------------------- phone pages (Add/Edit, Settings) */
// On phones, Add/Edit event and Settings are pages: a non-modal <dialog> laid over the area
// between the title bar and the bottom bar, so the bottom bar stays usable. Each page has one
// history entry, so the phone's Back button closes it. Wide screens keep the pop-ups.

const pageDialogs = () => $$("dialog.as-page[open]");
const openPage = () => pageDialogs()[0] || null;
let ignorePops = 0;        // popstate events caused by our own history.back()
let afterBack = null;      // work that must wait until that history.back() has happened
const rootEl = document.documentElement;

function setPageBounds() {
  rootEl.style.setProperty("--page-top", Math.round($(".app-header").getBoundingClientRect().height) + "px");
  rootEl.style.setProperty("--page-bottom", Math.round($(".bottom-nav").getBoundingClientRect().height) + "px");
}

function syncNavMarker() {
  const here = $("#settingsSheet.as-page[open]") ? "settings" : $("#eventDialog.as-page[open]") ? "add" : "events";
  $$(".bottom-nav [data-nav]").forEach((b) => {
    if (b.dataset.nav === here) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

function setPageChrome(on) {
  rootEl.classList.toggle("page-open", on);
  // Keep keyboard and screen-reader focus on the page, not on the list behind it.
  $("#main").inert = on;
  $(".app-footer").inert = on;
}

function openAsPage(dlg) {
  setPageBounds();
  dlg.classList.add("as-page");
  history.pushState({ page: dlg.id }, "");
  dlg.show();
  setPageChrome(true);
  syncNavMarker();
}

/** Close a page (or any dialog). `then` runs once the history entry is gone, so what it does
    next (for example opening the saved event) starts from a clean history. */
function closePage(dlg, then) {
  const wasPage = dlg.classList.contains("as-page") && dlg.open;
  const needsBack = wasPage && history.state?.page === dlg.id;
  dlg.close();
  cleanupPage(dlg); // now, not when the async "close" event fires, so focus can move to the list at once
  if (!needsBack) { then?.(); return; }
  afterBack = then || null;
  ignorePops++;
  history.back();
  setTimeout(() => { if (afterBack === then && ignorePops > 0) { ignorePops--; afterBack = null; then?.(); } }, 400);
}

function cleanupPage(dlg) {
  if (!dlg.classList.contains("as-page")) return;
  dlg.classList.remove("as-page");
  dlg._wasPage = true; // read by onDialogClose: do not pull focus back if another page took over
  if (!openPage()) setPageChrome(false);
  syncNavMarker();
}

window.addEventListener("resize", () => { if (openPage()) setPageBounds(); });

// "close" does not bubble, so each dialog gets its own listener.
document.querySelectorAll("dialog").forEach((d) => d.addEventListener("close", onDialogClose));
function onDialogClose(e) {
  const dlg = e.currentTarget;
  releaseToast(dlg);
  cleanupPage(dlg);
  // Let the dialog's own close handlers (which may re-render) run first.
  setTimeout(() => {
    const wasPage = dlg._wasPage;
    dlg._wasPage = false;
    if (wasPage && openPage()) return; // one page swapped for another: focus belongs to the new one
    if (document.querySelector("dialog[open]:not(.as-page)")) return; // another dialog took over
    let target = dlg._opener && dlg._opener.isConnected && dlg._opener.offsetParent ? dlg._opener : null;
    if (!target && dlg._openerSel) target = $(dlg._openerSel);
    if (!target || !target.offsetParent) target = fallbackFocus();
    target?.focus();
  }, 0);
}

/* ---------------------------------------------------------- categories */

function customCategories() {
  try {
    const a = JSON.parse(store.get(KEY_CATS));
    return Array.isArray(a) ? a.filter((s) => typeof s === "string" && s).slice(0, 30) : [];
  } catch (e) { return []; }
}

function allCategories(events) {
  const set = new Set(CATEGORIES);
  customCategories().forEach((c) => set.add(c));
  events.forEach((e) => e.category && set.add(e.category));
  return [...set];
}

function rememberCategory(name) {
  const known = new Set([...CATEGORIES, ...customCategories()]);
  if (!known.has(name)) store.set(KEY_CATS, JSON.stringify([...customCategories(), name]));
}

/* ---------------------------------------------------------------- list */

function listData() {
  const all = EventStore.all();
  const q = state.query.trim().toLowerCase();
  const upcomingCount = all.filter((e) => !D.isPast(e)).length;
  const usedCats = [...new Set(all.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (state.cat && !usedCats.includes(state.cat)) state.cat = "";
  let list = all.filter((e) => (state.filter === "past" ? D.isPast(e) : !D.isPast(e)));
  if (state.cat) list = list.filter((e) => e.category === state.cat);
  if (q) list = list.filter((e) => [e.title, e.venue, e.category, e.notes, e.hostName].some((v) => String(v || "").toLowerCase().includes(q)));
  // "Nearest first" = closest to today: the earliest date for Upcoming, the most recent for Past.
  // "Furthest first" is the reverse. With grouping on, the occasion always comes first and the
  // chosen order applies inside each group.
  const t = (e) => D.occurrence(e)?.getTime() ?? 0;
  const nearest = state.filter === "past" ? -1 : 1;
  const byDate = (a, b) => (state.sort === "latest" ? -nearest : nearest) * (t(a) - t(b));
  const byName = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
  const byCat = (a, b) => String(a.category || "").localeCompare(String(b.category || ""));
  list.sort((a, b) => {
    if (state.group && byCat(a, b)) return byCat(a, b);
    if (state.sort === "name") return byName(a, b) || byDate(a, b);
    if (state.sort === "category") return byCat(a, b) || byDate(a, b);
    return byDate(a, b) || byName(a, b);
  });
  // Paging: PAGE_SIZE events per page. The page number is kept inside 1..pages, so deleting the
  // last event on the last page, or narrowing a search, can never leave an empty page showing.
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(Math.max(1, state.page || 1), pages);
  const from = (state.page - 1) * PAGE_SIZE;
  const pageItems = list.slice(from, from + PAGE_SIZE);
  return { all, list, pageItems, pages, usedCats, upcomingCount, pastCount: all.length - upcomingCount };
}

/** Move to the page that holds an event (used after saving or opening one). */
function showPageOf(id) {
  const { list } = listData();
  const i = list.findIndex((e) => e.id === id);
  if (i >= 0) state.page = Math.floor(i / PAGE_SIZE) + 1;
}

const chip = (text) => `<span class="chip">${esc(text)}</span>`;

function cardMeta(ev) {
  const bits = [];
  if (!state.group) bits.push(chip(ev.category));
  if (D.repeatLabel(ev)) bits.push(chip(D.repeatLabel(ev)));
  if (Array.isArray(ev.guests) && ev.guests.length) {
    bits.push(chip(`${ev.guests.filter((g) => g.rsvp === "yes").reduce((n, g) => n + g.count, 0)} going`));
  }
  if (Array.isArray(ev.tasks) && ev.tasks.length) bits.push(chip(`${ev.tasks.filter((t) => t.done).length}/${ev.tasks.length} done`));
  return bits.join("");
}

function cardHTML(ev) {
  const sel = ev.id === state.selectedId;
  // Only cards that weren't on screen last time get the entrance animation.
  const fresh = !shownCardIds.has(ev.id);
  return `<li><button type="button" class="event-card${fresh ? " is-new" : ""}" data-action="select" data-id="${esc(ev.id)}"${sel ? ' aria-current="true"' : ""}>
      <span class="ec-main">
        <span class="ec-title">${esc(ev.title)}</span>
        <span class="ec-sub">${esc(D.fmtDate(ev))}${ev.venue ? " · " + esc(ev.venue) : ""}</span>
        <span class="ec-meta">${cardMeta(ev)}</span>
      </span>
      <span class="ec-when ${D.whenTone(ev)}" data-when="${esc(ev.id)}">${esc(D.whenLabel(ev))}</span>
    </button></li>`;
}

function renderCatFilter(usedCats) {
  const sel = $("#catFilter");
  sel.innerHTML = `<option value="">All occasions</option>` + usedCats.map((c) => `<option value="${esc(c)}"${c === state.cat ? " selected" : ""}>${esc(c)}</option>`).join("");
  sel.value = state.cat;
}

function renderPager(total, pages) {
  // The bar (sort + pager) needs at least two events to be useful.
  $("#listBar").hidden = total < 2;
  $("#sortBy").value = state.sort;
  const nav = $("#pager");
  nav.hidden = pages <= 1;
  if (pages <= 1) return;
  const from = (state.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, state.page * PAGE_SIZE);
  // Sighted users see "2 / 3"; screen readers hear the full sentence.
  $("#pagerInfo").innerHTML = `<span aria-hidden="true">${state.page} / ${pages}</span><span class="sr-only">Page ${state.page} of ${pages}, events ${from} to ${to} of ${total}</span>`;
  // aria-disabled (not disabled) so a button that was just pressed keeps keyboard focus.
  $("#pagePrev").setAttribute("aria-disabled", String(state.page <= 1));
  $("#pageNext").setAttribute("aria-disabled", String(state.page >= pages));
}

function renderList() {
  const { list, pageItems, pages, usedCats, upcomingCount, pastCount } = listData();
  $("#countUpcoming").textContent = upcomingCount;
  $("#countPast").textContent = pastCount;
  $$("[data-action=filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter)));
  $("#groupBy").checked = state.group;
  renderCatFilter(usedCats);

  const ul = $("#eventList");
  if (!list.length) {
    const msg = state.query.trim() || state.cat
      ? "No events match your search or filter."
      : state.filter === "past" ? "No past events yet." : `No upcoming events. Use ${isPhone() ? "Add (+)" : "“New event”"} to plan one.`;
    ul.innerHTML = `<li class="empty">${esc(msg)}</li>`;
    shownCardIds = new Set();
    renderPager(0, 1);
    return;
  }
  let html;
  if (!state.group) html = pageItems.map(cardHTML).join("");
  else {
    // Group counts cover the whole list (not just this page); a group that continues
    // onto the next page repeats its heading there.
    const counts = {};
    list.forEach((e) => { counts[e.category] = (counts[e.category] || 0) + 1; });
    let last = null;
    html = pageItems.map((ev) => {
      const head = ev.category !== last ? `<li class="group-head"><h2 class="section-head">${esc(ev.category)} <span class="count">${counts[ev.category]}</span></h2></li>` : "";
      last = ev.category;
      return head + cardHTML(ev);
    }).join("");
  }
  ul.innerHTML = html;
  shownCardIds = new Set(pageItems.map((e) => e.id));
  renderPager(list.length, pages);
}
let shownCardIds = new Set();

/* -------------------------------------------------------------- detail */

function countdownHTML(ev) {
  const b = D.breakdown(ev);
  if (!b) return "";
  const dd = D.daysUntil(ev);
  if (b.past && dd !== 0) return `<p class="cd-text ${D.whenTone(ev)}">${esc(D.whenLabel(ev))}</p>`;
  if (ev.allDay) {
    if (dd === 0) return `<p class="cd-text today">Today</p>`;
    return `<div class="cd"><div><b>${dd}</b><span>${dd === 1 ? "day" : "days"} to go</span></div></div>`;
  }
  if (b.past) return `<p class="cd-text today">${esc(D.whenLabel(ev))}</p>`;
  return `<div class="cd"><div><b>${b.days}</b><span>days</span></div><div><b>${b.hours}</b><span>hours</span></div><div><b>${b.mins}</b><span>min</span></div></div>`;
}

const plural = (n, word, many = word + "s") => `${n} ${n === 1 ? word : many}`;

function guestStats(ev) {
  const s = { going: 0, maybe: 0, no: 0, invited: 0, adults: 0, kids: 0 };
  (ev.guests || []).forEach((g) => {
    const { adults, kids } = splitOf(g);
    const n = adults + kids;
    s.adults += adults;
    s.kids += kids;
    if (g.rsvp === "yes") s.going += n;
    else if (g.rsvp === "maybe") s.maybe += n;
    else if (g.rsvp === "no") s.no += n;
    else s.invited += n;
  });
  s.total = s.adults + s.kids;
  return s;
}

function tabCount(ev, key) {
  if (key === "guests") return (ev.guests || []).length;
  if (key === "tasks") return (ev.tasks || []).length;
  if (key === "menu") return (ev.menu || []).length;
  return null;
}

function renderDetail() {
  const ev = state.selectedId ? EventStore.get(state.selectedId) : null;
  if (!ev) {
    state.selectedId = null;
    detailPane.innerHTML = `<div class="detail-empty"><p>Select an event to see its plan, or create a new one.</p></div>`;
    return;
  }
  const tabs = TABS.map(([key, label]) => {
    const n = tabCount(ev, key);
    return `<button type="button" role="tab" id="tab-${key}" aria-selected="${state.tab === key}" aria-controls="panel" tabindex="${state.tab === key ? 0 : -1}" data-action="tab" data-tab="${key}">${label}${n ? ` <span class="count">${n}</span>` : ""}</button>`;
  }).join("");

  const body = { overview: overviewHTML, guests: guestsHTML, tasks: tasksHTML, menu: menuHTML }[state.tab](ev);

  detailPane.innerHTML = `
    <div class="detail-top">
      <button type="button" class="icon-btn back-btn" data-action="back" title="Back to events" aria-label="Back to events">${ICONS.back}</button>
      <div class="detail-title">
        <h2 tabindex="-1">${esc(ev.title)}</h2>
        <p class="muted">${esc(D.fmtDate(ev))}${D.repeatLabel(ev) ? " · " + esc(D.repeatLabel(ev)) : ""}</p>
      </div>
      <div class="detail-actions">
        <button type="button" class="icon-btn" data-action="edit" title="Edit event" aria-label="Edit event">${ICONS.edit}</button>
        <button type="button" class="icon-btn danger" data-action="delete" title="Delete event" aria-label="Delete event">${ICONS.trash}</button>
      </div>
    </div>
    <div class="cd-wrap" id="cdBlock">${countdownHTML(ev)}</div>
    <div class="doc-buttons">
      <button type="button" class="btn" data-action="doc" data-doc="invite">Create invitation</button>
      <button type="button" class="btn" data-action="doc" data-doc="summary">Event summary</button>
    </div>
    <div class="tabs" role="tablist" aria-label="Event sections">${tabs}</div>
    <div class="panel" id="panel" role="tabpanel" aria-labelledby="tab-${state.tab}" tabindex="0">${body}</div>`;
}

function namesJoin(names) {
  if (names.length <= 1) return names[0] || "";
  return names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
}

function phoneLink(phone) {
  const digits = String(phone).replace(/[^\d+]/g, "");
  return digits ? `<a class="link" href="tel:${esc(digits)}">${esc(phone)}</a>` : esc(phone);
}

function hostHTML(ev) {
  const people = [];
  if (ev.hostName) people.push({ name: ev.hostName, phone: ev.hostPhone, email: ev.hostEmail });
  (ev.coHosts || []).forEach((h) => people.push({ name: h.name, phone: h.phone }));
  if (!people.length) return "";
  return people.map((p) => {
    const bits = [];
    if (p.phone) bits.push(phoneLink(p.phone));
    if (p.email) bits.push(`<a class="link" href="mailto:${esc(encodeURI(p.email))}">${esc(p.email)}</a>`);
    return `<span class="person"><strong>${esc(p.name)}</strong>${bits.length ? " · " + bits.join(" · ") : ""}</span>`;
  }).join("<br>");
}

function overviewHTML(ev) {
  const g = guestStats(ev);
  const tasks = ev.tasks || [];
  const done = tasks.filter((t) => t.done).length;
  const rows = [];
  rows.push(["Occasion", esc(ev.category)]);
  if (D.repeatLabel(ev)) rows.push(["Repeats", esc(D.repeatLabel(ev))]);
  const link = mapsUrl(ev);
  if (ev.venue || ev.venueAddress || link) {
    const addr = ev.venueAddress ? `<br><span class="muted">${esc(ev.venueAddress)}</span>` : "";
    const map = link ? `<br><a class="link" target="_blank" rel="noopener noreferrer" href="${esc(link)}">${mapLinkLabel(ev)}</a>` : "";
    rows.push(["Venue", `${esc(ev.venue || "")}${addr}${map}`]);
  }
  const host = hostHTML(ev);
  if (host) rows.push([(ev.coHosts || []).length ? "Hosts" : "Host", host]);
  const caterer = (ev.caterers || []).find((c) => c.id === ev.catererId);
  if (caterer) rows.push(["Caterer", `<strong>${esc(caterer.name)}</strong>${caterer.phone ? " · " + phoneLink(caterer.phone) : ""}`]);
  if (ev.rsvpBy) rows.push(["Reply by", esc(new Date(ev.rsvpBy + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }))]);
  if (ev.notes) rows.push(["Note", esc(ev.notes)]);
  const summary = `
    <div class="stat-grid">
      <div class="stat"><b>${g.going}</b><span>going</span></div>
      <div class="stat"><b>${g.invited}</b><span>awaiting reply</span></div>
      <div class="stat"><b>${done}/${tasks.length}</b><span>tasks done</span></div>
      <div class="stat"><b>${(ev.menu || []).length}</b><span>menu items</span></div>
    </div>`;
  return `${summary}
    <dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    <h3>Plan</h3>
    ${ev.plan ? `<p class="plan">${esc(ev.plan)}</p>` : `<p class="muted">No plan yet. Use Edit to add a schedule, ideas or reminders.</p>`}`;
}

function guestsHTML(ev) {
  const guests = ev.guests || [];
  const g = guestStats(ev);
  const rows = guests.map((x) => {
    if (isEditing("guests", x.id)) return itemEditor("guests", x.id, x.name, "Guest name", 60);
    const p = splitOf(x);
    const members = (x.members || []).map((m) => esc(m.name) + (m.phone ? ` <span class="muted">(${phoneLink(m.phone)})</span>` : "")).join(", ");
    return `
    <li class="row guest-row">
      <span class="row-main"><span class="row-title">${esc(x.name)}</span>${x.masterId ? ' <span class="chip">master list</span>' : ""}
        ${members ? `<span class="members">${members}</span>` : ""}</span>
      ${editButton("guests", x.id, x.name)}
      <span class="party">
        <label>Adults <input type="number" min="0" max="50" value="${p.adults}" inputmode="numeric" data-change="adults" data-id="${esc(x.id)}" aria-label="Adults for ${esc(x.name)}"></label>
        <label>Kids <input type="number" min="0" max="50" value="${p.kids}" inputmode="numeric" data-change="kids" data-id="${esc(x.id)}" aria-label="Kids for ${esc(x.name)}"></label>
      </span>
      <select class="rsvp ${x.rsvp}" data-change="rsvp" data-id="${esc(x.id)}" aria-label="RSVP for ${esc(x.name)}">
        ${RSVP.map((r) => `<option value="${r}"${r === x.rsvp ? " selected" : ""}>${RSVP_LABEL[r]}</option>`).join("")}
      </select>
      <button type="button" class="icon-btn danger" data-action="del-guest" data-id="${esc(x.id)}" title="Remove ${esc(x.name)}" aria-label="Remove ${esc(x.name)}">${ICONS.trash}</button>
    </li>`;
  }).join("");
  return `
    <p class="summary-line"><strong>${g.total}</strong> people on the list (${plural(g.adults, "adult")}, ${plural(g.kids, "kid")}) · <strong>${g.going}</strong> going · ${g.maybe} maybe · ${g.invited} awaiting reply · ${g.no} declined</p>
    <div class="guest-actions">
      <button type="button" class="btn primary" data-action="pick-guests">Pick from master list</button>
      <button type="button" class="btn" data-action="manage-master">Manage master list</button>
    </div>
    <form class="add-form" data-form="guest" novalidate>
      <div class="field grow"><label for="gName">Add a guest</label><input id="gName" name="name" maxlength="60" autocomplete="off" required></div>
      <div class="field narrow"><label for="gAdults">Adults</label><input id="gAdults" name="adults" type="number" min="0" max="50" value="1" inputmode="numeric"></div>
      <div class="field narrow"><label for="gKids">Kids</label><input id="gKids" name="kids" type="number" min="0" max="50" value="0" inputmode="numeric"></div>
      <div class="field narrow"><label for="gRsvp">RSVP</label><select id="gRsvp" name="rsvp">${RSVP.map((r) => `<option value="${r}">${RSVP_LABEL[r]}</option>`).join("")}</select></div>
      <button type="submit" class="btn primary">Add guest</button>
    </form>
    <ul class="rows">${rows || `<li class="empty">No guests yet. Pick families from your master list, or add a guest above.</li>`}</ul>`;
}

/* ------- inline edit of a guest name, a to-do or buy item, or a menu item */
const ITEM_FIELD = { guests: "name", tasks: "text", menu: "item" };
const isEditing = (list, id) => state.editItem?.list === list && state.editItem?.id === id;

function editButton(list, id, name) {
  const verb = list === "guests" ? "Rename" : "Edit";
  return `<button type="button" class="icon-btn" data-action="edit-item" data-list="${list}" data-id="${esc(id)}" title="${verb} ${esc(name)}" aria-label="${verb} ${esc(name)}">${ICONS.edit}</button>`;
}

function itemEditor(list, id, value, label, max, note) {
  const noteField = note !== undefined
    ? `<div class="field grow"><label for="editItemNote">Note</label><input id="editItemNote" name="note" maxlength="80" autocomplete="off" value="${esc(note)}"></div>` : "";
  return `<li class="row edit-row"><form class="add-form" data-form="edit-item" data-list="${list}" data-id="${esc(id)}" novalidate>
      <div class="field grow"><label for="editItemInput">${label}</label><input id="editItemInput" name="value" maxlength="${max}" autocomplete="off" required value="${esc(value)}"></div>
      ${noteField}
      <button type="submit" class="btn primary">Save</button>
      <button type="button" class="btn" data-action="cancel-item" data-id="${esc(id)}">Cancel</button>
      <p class="field-error" role="alert"></p>
    </form></li>`;
}

function startItemEdit(list, id) {
  state.editItem = { list, id };
  render("#editItemInput");
  $("#editItemInput")?.select();
}

/** Show an error next to a field inside an inline form, instead of a passing toast. */
function inlineError(form, message, input) {
  let p = form.querySelector(".field-error");
  if (!p) { p = document.createElement("p"); p.className = "field-error"; p.setAttribute("role", "alert"); form.append(p); }
  if (!p.id) p.id = uid("err");
  p.textContent = message;
  if (input) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", p.id);
    input.focus();
    input.addEventListener("input", () => { input.removeAttribute("aria-invalid"); p.textContent = ""; }, { once: true });
  }
}

function tasksHTML(ev) {
  const tasks = ev.tasks || [];
  const done = tasks.filter((t) => t.done).length;
  const group = (kind, title) => {
    const items = tasks.filter((t) => t.kind === kind);
    if (!items.length) return "";
    return `<h3>${title}</h3><ul class="rows">${items.map((t) => isEditing("tasks", t.id) ? itemEditor("tasks", t.id, t.text, "Item", 100) : `
      <li class="row${t.done ? " done" : ""}">
        <label class="check"><input type="checkbox" data-change="task" data-id="${esc(t.id)}"${t.done ? " checked" : ""}><span>${esc(t.text)}</span></label>
        ${editButton("tasks", t.id, t.text)}
        <button type="button" class="icon-btn danger" data-action="del-task" data-id="${esc(t.id)}" title="Remove" aria-label="Remove ${esc(t.text)}">${ICONS.trash}</button>
      </li>`).join("")}</ul>`;
  };
  return `
    <p class="summary-line"><strong>${done}</strong> of ${tasks.length} done</p>
    ${tasks.length ? `<progress max="${tasks.length}" value="${done}" aria-label="Tasks completed"></progress>` : ""}
    <form class="add-form" data-form="task" novalidate>
      <div class="field grow"><label for="tText">Item</label><input id="tText" name="text" maxlength="100" autocomplete="off" required></div>
      <div class="field narrow"><label for="tKind">Type</label><select id="tKind" name="kind"><option value="todo">To do</option><option value="buy">To buy</option></select></div>
      <button type="submit" class="btn primary">Add</button>
    </form>
    ${group("todo", "To do")}${group("buy", "To buy")}
    ${tasks.length ? "" : `<p class="empty">Nothing here yet.</p>`}`;
}

function caterersHTML(ev) {
  const list = ev.caterers || [];
  const chosen = list.find((c) => c.id === ev.catererId);
  const saved = Master.caterers().filter((c) => !list.some((x) => x.id === c.id));
  const rows = list.map((c) => `
    <li class="row">
      <label class="check"><input type="radio" name="caterer" data-change="caterer" data-id="${esc(c.id)}"${c.id === ev.catererId ? " checked" : ""}>
        <span><strong>${esc(c.name)}</strong>${c.phone ? " · " + phoneLink(c.phone) : ""}${c.note ? `<br><span class="muted">${esc(c.note)}</span>` : ""}</span></label>
      <button type="button" class="icon-btn danger" data-action="del-caterer" data-id="${esc(c.id)}" title="Remove ${esc(c.name)}" aria-label="Remove ${esc(c.name)}">${ICONS.trash}</button>
    </li>`).join("");
  const status = chosen
    ? `<div class="cater-card"><span class="muted">Chosen caterer</span><strong>${esc(chosen.name)}</strong>${chosen.phone ? phoneLink(chosen.phone) : '<span class="muted">No number saved</span>'}</div>`
    : `<p class="muted">${list.length ? "Choose one of the caterers below." : "No caterer added yet."}</p>`;
  const full = list.length >= 10;
  return `
    <h3>Caterer</h3>
    ${status}
    <ul class="rows">${rows}</ul>
    ${chosen ? `<p><button type="button" class="btn" data-action="cater-clear">Clear choice</button></p>` : ""}
    ${full ? `<p class="muted">Up to 10 caterers per event.</p>` : `
    ${saved.length ? `<form class="add-form" data-form="caterer-saved" novalidate>
      <div class="field grow"><label for="cSaved">Add from my caterers</label><select id="cSaved" name="id">${saved.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.phone ? " · " + esc(c.phone) : ""}</option>`).join("")}</select></div>
      <button type="submit" class="btn">Add to shortlist</button>
    </form>` : ""}
    <details class="form-section"${list.length || saved.length ? "" : " open"}>
      <summary>New caterer</summary>
      <form class="add-form" data-form="caterer-new" novalidate>
        <div class="field grow"><label for="cnName">Name</label><input id="cnName" name="name" maxlength="60" autocomplete="off" required></div>
        <div class="field grow"><label for="cnPhone">Contact number</label><input id="cnPhone" name="phone" type="tel" maxlength="30" autocomplete="off"></div>
        <div class="field grow"><label for="cnNote">Note <span class="opt">(optional)</span></label><input id="cnNote" name="note" maxlength="80" autocomplete="off"></div>
        <button type="submit" class="btn primary">Add and save</button>
      </form>
    </details>`}`;
}

function menuHTML(ev) {
  const menu = ev.menu || [];
  const groups = COURSES.map((course) => {
    const items = menu.filter((m) => m.course === course);
    if (!items.length) return "";
    return `<h3>${course}</h3><ul class="rows">${items.map((m) => isEditing("menu", m.id) ? itemEditor("menu", m.id, m.item, "Dish or drink", 80, m.note) : `
      <li class="row">
        <span class="row-main"><span class="row-title">${esc(m.item)}</span>${m.note ? `<span class="muted"> · ${esc(m.note)}</span>` : ""}</span>
        ${editButton("menu", m.id, m.item)}
        <button type="button" class="icon-btn danger" data-action="del-menu" data-id="${esc(m.id)}" title="Remove" aria-label="Remove ${esc(m.item)}">${ICONS.trash}</button>
      </li>`).join("")}</ul>`;
  }).join("");
  return `
    ${caterersHTML(ev)}
    <h3>Menu</h3>
    <form class="add-form" data-form="menu" novalidate>
      <div class="field grow"><label for="mItem">Dish or drink</label><input id="mItem" name="item" maxlength="80" autocomplete="off" required></div>
      <div class="field narrow"><label for="mCourse">Course</label><select id="mCourse" name="course">${COURSES.map((c) => `<option>${c}</option>`).join("")}</select></div>
      <div class="field grow"><label for="mNote">Note <span class="opt">(optional)</span></label><input id="mNote" name="note" maxlength="80" autocomplete="off"></div>
      <button type="submit" class="btn primary">Add</button>
    </form>
    ${groups || `<p class="empty">No menu items yet.</p>`}`;
}

/* -------------------------------------------------------------- render */

// Which events count as past, plus today's date: when this changes (an event passes while
// the app is open, or midnight comes) the list is redrawn so events move to Past.
let pastSignature = "";
const computePastSignature = (all) => new Date().toDateString() + "|" + all.filter((e) => D.isPast(e)).map((e) => e.id).sort().join(",");

function render(focusSel) {
  const { all, pageItems } = listData();
  if (state.selectedId && !all.some((e) => e.id === state.selectedId)) state.selectedId = null;
  if (!state.selectedId && !isNarrow() && pageItems.length) state.selectedId = pageItems[0].id;
  renderList();
  renderDetail();
  pastSignature = computePastSignature(all);
  if (focusSel) $(focusSel)?.focus({ preventScroll: true });
}

function tick() {
  const all = EventStore.all();
  const busy = document.querySelector("dialog[open]") || document.activeElement?.matches?.("input, textarea, select");
  if (!busy && computePastSignature(all) !== pastSignature) {
    render(selectorFor(document.activeElement));
    return;
  }
  const byId = new Map(all.map((e) => [e.id, e]));
  $$("[data-when]").forEach((el) => {
    const ev = byId.get(el.dataset.when);
    if (ev) { el.textContent = D.whenLabel(ev); el.className = "ec-when " + D.whenTone(ev); }
  });
  const block = $("#cdBlock");
  const ev = byId.get(state.selectedId);
  if (block && ev) block.innerHTML = countdownHTML(ev);
}

/* ---------------------------------------------------------- navigation */

function openEvent(id, { focusDetail = isNarrow() } = {}) {
  withTransition(() => {
    state.selectedId = id;
    state.tab = "overview";
    showPageOf(id); // e.g. a just-saved event may live on another page
    if (isNarrow()) {
      if (!history.state?.detail) history.pushState({ detail: 1 }, "");
      setPane("detail");
    }
    // Phones/tablets: land on the event's heading. Two-pane: stay on the chosen card.
    render(focusDetail ? "#detailPane h2" : `.event-card[data-id="${CSS.escape(id)}"]`);
    if (isNarrow()) window.scrollTo(0, 0);
  });
}

function goBack() {
  if (history.state?.detail) history.back();
  else showListPane();
}

function showListPane() {
  const from = state.selectedId;
  withTransition(() => {
    setPane("list");
    const card = from && $(`.event-card[data-id="${CSS.escape(from)}"]`);
    (card || fallbackFocus())?.focus({ preventScroll: false });
  });
}

window.addEventListener("popstate", () => {
  // A history.back() we asked for (closing a page from code): just carry on with what was waiting.
  if (ignorePops > 0) { ignorePops--; const f = afterBack; afterBack = null; f?.(); return; }
  // The phone's Back button while a page is open closes the page (asking first if a form has changes).
  const page = openPage();
  if (page) {
    if (page.id === "eventDialog" && formIsDirty() && !window.confirm("Discard the changes you made to this event?")) {
      history.pushState({ page: page.id }, ""); // stay on the page
      return;
    }
    if (page.id === "eventDialog") eventDialog._snapshot = null;
    page.close();
    return;
  }
  if (layout.dataset.pane !== "list") showListPane();
});

/** Home: close any page, then clear search and filters, show Upcoming page 1 and scroll to the top.
    Sort and Group are kept. */
function goHome() {
  const reset = () => {
    withTransition(() => {
      state.query = ""; state.cat = ""; state.filter = "upcoming"; state.page = 1; state.selectedId = null;
      $("#search").value = "";
      setPane("list");
      render();
    });
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
    if (history.state?.detail) history.back();
  };
  const page = openPage();
  if (!page) { reset(); return; }
  if (page.id === "eventDialog") {
    if (formIsDirty() && !window.confirm("Discard the changes you made to this event?")) return;
    eventDialog._snapshot = null;
  }
  // The user tapped Events, so focus stays there rather than going back to the button that opened the page.
  page._opener = $('.bottom-nav [data-nav="events"]');
  page._openerSel = '.bottom-nav [data-nav="events"]';
  closePage(page, reset);
}

/* ---------------------------------------------------------- list edits */

function patchList(field, fn) {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  EventStore.update(ev.id, { [field]: fn((ev[field] || []).slice()) });
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const { action, id } = btn.dataset;
  switch (action) {
    case "select": openEvent(id); break;
    case "back": goBack(); break;
    case "page": {
      if (btn.getAttribute("aria-disabled") === "true") break; // already on the first/last page
      const dir = Number(btn.dataset.dir) || 0;
      withTransition(() => {
        state.page += dir;
        render();
        // Bring the top of the list back into view (long pages on phones).
        $(".list-head")?.scrollIntoView({ block: "start" });
      });
      break;
    }
    case "filter":
      withTransition(() => {
        state.filter = btn.dataset.filter;
        state.page = 1;
        state.selectedId = null;
        setPane("list");
        render(`[data-action="filter"][data-filter="${state.filter}"]`);
      });
      break;
    case "tab":
      switchTab(btn.dataset.tab);
      break;
    case "edit-item": startItemEdit(btn.dataset.list, id); break;
    case "cancel-item": state.editItem = null; render(`[data-action="edit-item"][data-id="${CSS.escape(id)}"]`); break;
    case "edit": openEventDialog(state.selectedId); break;
    case "delete": deleteSelected(); break;
    case "doc": openDoc(btn.dataset.doc); break;
    case "add-cohost": addCoHostRow(); $$("#coHostRows .cohost-row").at(-1)?.querySelector("input")?.focus(); break;
    case "rm-cohost": {
      const row = btn.closest(".cohost-row");
      const prev = row?.previousElementSibling;
      row?.remove();
      (prev?.querySelector("input") || $("#btnAddCoHost")).focus();
      break;
    }
    case "del-guest": patchList("guests", (a) => a.filter((x) => x.id !== id)); render("[data-form=guest] input"); break;
    case "del-task": patchList("tasks", (a) => a.filter((x) => x.id !== id)); render("[data-form=task] input"); break;
    case "del-menu": patchList("menu", (a) => a.filter((x) => x.id !== id)); render("[data-form=menu] input"); break;
    case "del-caterer": patchList("caterers", (a) => a.filter((x) => x.id !== id)); render("#tab-menu"); break;
    case "cater-clear": EventStore.update(state.selectedId, { catererId: null }); render("#tab-menu"); break;
    case "pick-guests": openPicker(); break;
    case "manage-master": openMaster(); break;
  }
});

document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-change]");
  if (!el) return;
  const { change, id } = el.dataset;
  if (change === "rsvp") {
    patchList("guests", (a) => a.map((x) => (x.id === id ? { ...x, rsvp: el.value } : x)));
    render(`select[data-id="${CSS.escape(id)}"]`);
  } else if (change === "task") {
    patchList("tasks", (a) => a.map((x) => (x.id === id ? { ...x, done: el.checked } : x)));
    render(`input[data-id="${CSS.escape(id)}"]`);
  } else if (change === "adults" || change === "kids") {
    const v = Math.max(0, Math.min(50, parseInt(el.value, 10) || 0));
    patchList("guests", (a) => a.map((x) => {
      if (x.id !== id) return x;
      const p = splitOf(x);
      return { ...x, adults: p.adults, kids: p.kids, [change]: v };
    }));
    render(`input[data-change="${change}"][data-id="${CSS.escape(id)}"]`);
  } else if (change === "caterer") {
    EventStore.update(state.selectedId, { catererId: id });
    render(`input[data-change="caterer"][data-id="${CSS.escape(id)}"]`);
  }
});

document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-form]");
  if (!form) return;
  e.preventDefault();
  const f = new FormData(form);
  const kind = form.dataset.form;
  if (kind === "edit-item") {
    const { list, id } = form.dataset;
    const value = String(f.get("value") || "").trim();
    if (!value) { inlineError(form, "This can't be empty.", form.elements.value); return; }
    const field = ITEM_FIELD[list];
    patchList(list, (a) => a.map((x) => (x.id === id ? { ...x, [field]: value, ...(f.has("note") ? { note: String(f.get("note") || "") } : {}) } : x)));
    state.editItem = null;
    render(`[data-action="edit-item"][data-id="${CSS.escape(id)}"]`);
    toast("Saved.");
  } else if (kind === "guest") {
    const name = String(f.get("name") || "").trim();
    if (!name) { inlineError(form, "Please enter a guest name.", form.elements.name); return; }
    const adults = Math.max(0, parseInt(f.get("adults"), 10) || 0);
    const kids = Math.max(0, parseInt(f.get("kids"), 10) || 0);
    patchList("guests", (a) => [...a, { id: uid("g"), name, adults, kids, rsvp: f.get("rsvp") }]);
    render("#gName");
  } else if (kind === "task") {
    const text = String(f.get("text") || "").trim();
    if (!text) { inlineError(form, "Please enter an item.", form.elements.text); return; }
    patchList("tasks", (a) => [...a, { id: uid("t"), text, kind: f.get("kind"), done: false }]);
    render("#tText");
  } else if (kind === "caterer-saved") {
    const c = Master.caterers().find((x) => x.id === f.get("id"));
    if (!c) return;
    patchList("caterers", (a) => (a.length >= 10 || a.some((x) => x.id === c.id) ? a : [...a, { id: c.id, name: c.name, phone: c.phone, note: c.note }]));
    render("#cSaved");
  } else if (kind === "caterer-new") {
    const name = String(f.get("name") || "").trim();
    if (!name) { inlineError(form, "Please enter the caterer's name.", form.elements.name); return; }
    const saved = Master.upsertCaterer({ name, phone: f.get("phone"), note: f.get("note") });
    if (!saved) { inlineError(form, "Your caterer list is full (100 entries). Remove one in Master lists first."); return; }
    patchList("caterers", (a) => (a.length >= 10 ? a : [...a, { id: saved.id, name: saved.name, phone: saved.phone, note: saved.note }]));
    toast("Caterer added and saved to your list.");
    render("#cnName");
  } else if (kind === "menu") {
    const item = String(f.get("item") || "").trim();
    if (!item) { inlineError(form, "Please enter a dish or drink.", form.elements.item); return; }
    patchList("menu", (a) => [...a, { id: uid("m"), item, course: f.get("course"), note: String(f.get("note") || "") }]);
    render("#mItem");
  }
});

// Escape inside an inline editor cancels it.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !state.editItem || !e.target.closest?.('[data-form="edit-item"]')) return;
  const { id } = state.editItem;
  state.editItem = null;
  render(`[data-action="edit-item"][data-id="${CSS.escape(id)}"]`);
});

function switchTab(key) {
  if (key === state.tab) return;
  state.editItem = null;
  withTransition(() => {
    state.tab = key;
    render(`#tab-${key}`);
    $(`#tab-${key}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

// Arrow, Home and End keys within the tab list.
document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.('[role="tab"]');
  if (!tab || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const keys = TABS.map((t) => t[0]);
  const i = keys.indexOf(state.tab);
  const next = e.key === "Home" ? 0 : e.key === "End" ? keys.length - 1
    : (i + (e.key === "ArrowRight" ? 1 : keys.length - 1)) % keys.length;
  switchTab(keys[next]);
});

/* ---------------------------------------------------------- event form */

const eventDialog = $("#eventDialog");
const eventForm = $("#eventForm");
const formError = $("#formError");
const fCategory = $("#fCategory");

function fillCategories(selected) {
  const cats = allCategories(EventStore.all());
  if (selected && !cats.includes(selected)) cats.push(selected);
  const current = selected || "General";
  fCategory.innerHTML = cats.map((c) => `<option value="${esc(c)}"${c === current ? " selected" : ""}>${esc(c)}</option>`).join("")
    + `<option value="${NEW_CATEGORY}">+ New occasion...</option>`;
  $("#newCatWrap").hidden = true;
}

function syncRepeatUi() {
  $("#customRepeat").hidden = $("#fRepeat").value !== "custom";
}

function addCoHostRow(h = {}) {
  const rows = $("#coHostRows");
  if (rows.children.length >= 5) { toast("Up to 5 co-hosts."); return; }
  const row = document.createElement("div");
  row.className = "cohost-row";
  row.dataset.id = h.id || "";
  const name = Object.assign(document.createElement("input"), { type: "text", maxLength: 60, placeholder: "Name", value: h.name || "", autocomplete: "off" });
  const phone = Object.assign(document.createElement("input"), { type: "tel", maxLength: 30, placeholder: "Phone", value: h.phone || "", autocomplete: "off" });
  name.setAttribute("aria-label", "Co-host name");
  phone.setAttribute("aria-label", "Co-host phone");
  name.dataset.k = "name";
  phone.dataset.k = "phone";
  const rm = document.createElement("button");
  rm.type = "button";
  rm.className = "icon-btn danger";
  rm.dataset.action = "rm-cohost";
  rm.title = "Remove co-host";
  rm.setAttribute("aria-label", "Remove co-host");
  rm.innerHTML = ICONS.trash;
  row.append(name, phone, rm);
  rows.append(row);
}

function openEventDialog(id) {
  const ev = id ? EventStore.get(id) : null;
  state.editingId = ev ? ev.id : null;
  $("#eventDialogTitle").textContent = ev ? "Edit event" : "New event";
  formError.textContent = "";
  $$("#eventForm .field-error").forEach((x) => x.remove());
  $$("#eventForm [aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
  eventForm.reset();
  fillCategories(ev?.category);
  $("#coHostRows").replaceChildren();
  const f = eventForm.elements; // .elements avoids clashes with built-in form properties such as .title
  if (ev) {
    const parts = D.toInputParts(ev);
    f.title.value = ev.title;
    f.date.value = parts.date;
    f.time.value = parts.time;
    f.notes.value = ev.notes || "";
    f.plan.value = ev.plan || "";
    const daily = ev.repeat === "custom" && ev.repeatUnit === "day" && Number(ev.repeatEvery) === 1;
    f.repeat.value = daily ? "daily" : (ev.repeat || "none");
    if (ev.repeat === "custom") { f.repeatEvery.value = ev.repeatEvery || 2; f.repeatUnit.value = ev.repeatUnit || "week"; }
    f.venue.value = ev.venue || "";
    f.venueAddress.value = ev.venueAddress || "";
    f.map.value = mapFieldValue(ev);
    f.hostName.value = ev.hostName || "";
    f.hostPhone.value = ev.hostPhone || "";
    f.hostEmail.value = ev.hostEmail || "";
    f.rsvpBy.value = ev.rsvpBy || "";
    (ev.coHosts || []).forEach(addCoHostRow);
  }
  $("#secVenue").open = !!(ev && (ev.venue || ev.venueAddress || mapFieldValue(ev)));
  $("#secHost").open = !!(ev && (ev.hostName || ev.hostPhone || ev.hostEmail || (ev.coHosts || []).length || ev.rsvpBy));
  syncRepeatUi();
  openModal(eventDialog);
  eventDialog._snapshot = formSnapshot();
  f.title.focus();
}

$("#btnNew").addEventListener("click", () => openEventDialog(null));
$("#btnCancelEvent").addEventListener("click", () => closeEventForm());
$("#fRepeat").addEventListener("change", syncRepeatUi);
fCategory.addEventListener("change", () => {
  const isNew = fCategory.value === NEW_CATEGORY;
  $("#newCatWrap").hidden = !isNew;
  if (isNew) $("#fNewCategory").focus();
});

$("#btnMyLocation").addEventListener("click", () => {
  if (!navigator.geolocation) { toast("Location is not available on this device."); return; }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      eventForm.elements.map.value = `https://www.google.com/maps/search/?api=1&query=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
      toast("Current location added. Use this only if you are at the venue.");
    },
    () => toast("Could not get your location. Check the permission, or paste a link instead."),
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

/** Show the error next to the field that caused it, link it for screen readers, and focus the field. */
function fail(msg, el) {
  $$("#eventForm [aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
  $$("#eventForm .field-error").forEach((x) => x.remove());
  formError.textContent = msg;
  if (!el) return;
  const field = el.closest(".field") || el.parentElement;
  const p = document.createElement("p");
  p.className = "field-error";
  p.id = "err-" + (el.id || uid("f"));
  p.textContent = msg;
  field.append(p);
  el.setAttribute("aria-invalid", "true");
  const hint = el.dataset.hint || el.getAttribute("aria-describedby") || "";
  if (!el.dataset.hint) el.dataset.hint = hint;
  el.setAttribute("aria-describedby", [p.id, hint].filter(Boolean).join(" "));
  el.focus();
  el.addEventListener("input", () => {
    el.removeAttribute("aria-invalid");
    if (el.dataset.hint) el.setAttribute("aria-describedby", el.dataset.hint); else el.removeAttribute("aria-describedby");
    p.remove();
    formError.textContent = "";
  }, { once: true });
}

eventForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = eventForm.elements;
  const title = f.title.value.trim();
  if (!title) return fail("Please give the event a name.", f.title);
  if (!f.date.value) return fail("Please choose a date.", f.date);

  let category = f.category.value;
  if (category === NEW_CATEGORY) {
    category = f.newCategory.value.trim().slice(0, 30);
    if (!category) return fail("Please name the new occasion.", f.newCategory);
  }

  const loc = parseLocation(f.map.value);
  if (loc.error) { $("#secVenue").open = true; return fail(loc.error, f.map); }

  let repeat = f.repeat.value, repeatEvery, repeatUnit;
  if (repeat === "daily") { repeat = "custom"; repeatEvery = 1; repeatUnit = "day"; }
  else if (repeat === "custom") {
    repeatEvery = parseInt(f.repeatEvery.value, 10);
    if (!(repeatEvery >= 1 && repeatEvery <= 999)) return fail("Repeat interval must be between 1 and 999.", f.repeatEvery);
    repeatUnit = f.repeatUnit.value;
  }

  const coHosts = $$("#coHostRows .cohost-row").map((row) => ({
    id: row.dataset.id || uid("h"),
    name: row.querySelector('[data-k="name"]').value,
    phone: row.querySelector('[data-k="phone"]').value,
  })).filter((h) => h.name.trim());

  const when = D.fromInputParts(f.date.value, f.time.value);
  const data = {
    title, date: when.date, allDay: when.allDay, category,
    repeat, repeatEvery, repeatUnit,
    notes: f.notes.value, plan: f.plan.value,
    venue: f.venue.value, venueAddress: f.venueAddress.value,
    venueLat: loc.lat ?? null, venueLng: loc.lng ?? null, mapUrl: loc.url ?? "",
    hostName: f.hostName.value, hostPhone: f.hostPhone.value, hostEmail: f.hostEmail.value,
    coHosts, rsvpBy: f.rsvpBy.value,
  };
  rememberCategory(category);
  let saved;
  if (state.editingId) { saved = EventStore.update(state.editingId, data); toast("Event updated."); }
  else { saved = EventStore.add(data); toast("Event created."); }
  // After saving, focus goes to the saved event (its heading, or its card in two-pane).
  eventDialog._opener = null;
  eventDialog._openerSel = isNarrow() ? "#detailPane h2" : `.event-card[data-id="${CSS.escape(saved.id)}"]`;
  eventDialog._snapshot = null;
  state.filter = D.isPast(saved) ? "past" : "upcoming";
  state.query = "";
  state.cat = "";
  $("#search").value = "";
  // On a phone the form is a page with its own history entry; open the saved event once that is gone.
  closePage(eventDialog, () => openEvent(saved.id));
});

function deleteSelected() {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  const msg = `Delete "${ev.title}"?\n\nThis also removes it from Countdown on this device, and its guests, tasks and menu. It cannot be undone. Export a backup first if unsure.`;
  if (!window.confirm(msg)) return;
  EventStore.remove(ev.id);
  state.selectedId = null;
  toast("Event deleted.");
  if (isNarrow()) goBack();
  render();
  fallbackFocus()?.focus();
}

/* ----------------------------------------------- unsaved changes in the form */

function formSnapshot() {
  return JSON.stringify([...eventForm.elements].filter((el) => el.matches("input, select, textarea") && el.type !== "button")
    .map((el) => (el.type === "checkbox" ? el.checked : el.value)));
}
const formIsDirty = () => eventDialog._snapshot != null && formSnapshot() !== eventDialog._snapshot;

/** Close the form, asking first if it has changes. Returns false if the user chose to stay. */
function closeEventForm(then) {
  if (formIsDirty() && !window.confirm("Discard the changes you made to this event?")) return false;
  eventDialog._snapshot = null;
  closePage(eventDialog, typeof then === "function" ? then : undefined);
  return true;
}
// Escape fires "cancel" on the dialog: ask before throwing away typed changes.
eventDialog.addEventListener("cancel", (e) => {
  if (!formIsDirty()) return;
  e.preventDefault();
  closeEventForm();
});

/* ---------------------------------------------- search, filter, grouping */

// Sorting keeps the open event, restarts at page 1 and remembers the choice.
$("#sortBy").addEventListener("change", (e) => {
  state.sort = SORTS.includes(e.target.value) ? e.target.value : "soonest";
  store.set(KEY_SORT, state.sort);
  state.page = 1;
  render();
});

// Any change to what the list shows starts again from page 1.
$("#search").addEventListener("input", (e) => {
  state.query = e.target.value;
  state.page = 1;
  state.selectedId = null;
  render();
});

$("#catFilter").addEventListener("change", (e) => {
  state.cat = e.target.value;
  state.page = 1;
  state.selectedId = null;
  render();
});

$("#groupBy").addEventListener("change", (e) => {
  state.group = e.target.checked;
  state.page = 1;
  store.set(KEY_GROUP, state.group ? "1" : "0");
  render();
});

/* --------------------------------------------------------- theme, palette */

function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  const dark = t === "dark";
  const btn = $("#btnTheme");
  btn.innerHTML = dark ? ICONS.sun : ICONS.moon;
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  btn.title = label;
  btn.setAttribute("aria-label", label);
  applyPalette();
}

$("#btnTheme").addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  store.set("ep_theme", next);
  applyTheme(next);
});

// Until the user picks Light or Dark, follow the system setting, including changes while open.
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!store.get("ep_theme")) { applyTheme(e.matches ? "dark" : "light"); if (settingsSheet?.open) syncModeButtons(); }
});

const paletteDialog = $("#paletteDialog");

function renderPaletteGrid() {
  const sel = getSelection();
  const c = getCustom();
  const swatch = (id, name, p, a) => `<button type="button" class="swatch" data-pal="${id}" aria-pressed="${sel === id}">
    <span class="sw" aria-hidden="true"><i style="background:${p}"></i><i style="background:${a}"></i></span><span>${esc(name)}</span></button>`;
  $("#paletteGrid").innerHTML = PALETTES.map((p) => swatch(p.id, p.name, p.primary, p.accent)).join("") + swatch("custom", "Custom", c.primary, c.accent);
  $("#cMain").value = c.primary;
  $("#cAccent").value = c.accent;
}

$("#btnPalette").innerHTML = ICONS.palette;
$("#btnPalette").addEventListener("click", () => { renderPaletteGrid(); openModal(paletteDialog); });
$("#btnClosePalette").addEventListener("click", () => paletteDialog.close());
$("#paletteGrid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pal]");
  if (!b) return;
  setPalette(b.dataset.pal);
  renderPaletteGrid();
  $(`[data-pal="${CSS.escape(b.dataset.pal)}"]`)?.focus();
});
function onCustomColour() {
  setCustom($("#cMain").value, $("#cAccent").value);
  $$("#paletteGrid .swatch").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pal === "custom")));
  const sw = $('[data-pal="custom"] .sw');
  if (sw) { sw.children[0].style.background = $("#cMain").value; sw.children[1].style.background = $("#cAccent").value; }
}
$("#cMain").addEventListener("input", onCustomColour);
$("#cAccent").addEventListener("input", onCustomColour);

/* ----------------------------------------------- invitation and summary */

const docDialog = $("#docDialog");
const docState = { mode: null, opts: {}, pages: [], busy: false };
let messageTimer = 0;

function docOptionsHTML(ev) {
  if (docState.mode === "invite") {
    return `
      <div class="field"><label for="oStyle">Style</label>
        <select id="oStyle" data-opt="style">${INVITE_STYLES.map(([v, l]) => `<option value="${v}"${v === docState.opts.style ? " selected" : ""}>${l}</option>`).join("")}</select></div>
      <div class="field"><label for="oMessage">Personal message <span class="opt">(shown on the invitation)</span></label>
        <textarea id="oMessage" rows="3" maxlength="300" data-opt="message" placeholder="e.g. Join us for an evening of food, music and fun!">${esc(ev.inviteMessage || "")}</textarea></div>
      <label class="toggle"><input type="checkbox" data-opt="showContact"${docState.opts.showContact ? " checked" : ""}> Show host phone and email</label>
      ${qrTarget(ev) ? `<label class="toggle"><input type="checkbox" data-opt="showMap"${docState.opts.showMap ? " checked" : ""}> Show map QR code (scan for directions)</label>` : ""}`;
  }
  const has = { plan: !!ev.plan, guests: (ev.guests || []).length > 0, tasks: (ev.tasks || []).length > 0, menu: (ev.menu || []).length > 0 || (ev.caterers || []).length > 0 };
  const names = { plan: "Plan", guests: "Guests", tasks: "To-do and Buy", menu: "Menu and caterer" };
  return `<fieldset><legend>Include</legend>${Object.keys(names).map((k) => `
    <label class="toggle"><input type="checkbox" data-opt="${k}"${docState.opts[k] && has[k] ? " checked" : ""}${has[k] ? "" : " disabled"}> ${names[k]}${has[k] ? "" : ' <span class="muted">(nothing yet)</span>'}</label>`).join("")}</fieldset>`;
}

function buildPreview() {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  try {
    docState.pages = docState.mode === "invite" ? [renderInvitation(ev, docState.opts)] : renderSummary(ev, docState.opts);
  } catch (err) {
    console.error(err);
    $("#docPreview").textContent = "Could not draw this document.";
    docState.pages = [];
    return;
  }
  docState.pages.forEach((p) => { p.className = "doc-page"; });
  $("#docPreview").replaceChildren(...docState.pages);
  $("#docPreview").setAttribute("aria-label", `Preview of the ${docState.mode === "invite" ? "invitation" : "summary"}, ${docState.pages.length} page${docState.pages.length > 1 ? "s" : ""}`);
  prepareFiles();
}

// The PNG and PDF are built in the background after each preview, so a tap on Share can
// open the share sheet straight away (iOS refuses sharing that isn't close to the tap).
let prepTimer = 0;
function prepareFiles() {
  const gen = (docState.gen = (docState.gen || 0) + 1);
  docState.files = {};
  clearTimeout(prepTimer);
  prepTimer = setTimeout(async () => {
    for (const kind of ["png", "pdf"]) {
      try {
        const file = await docFile(kind);
        if (gen !== docState.gen) return; // options changed meanwhile
        docState.files[kind] = file;
      } catch (err) { console.warn("Could not prepare " + kind, err); }
    }
  }, 250);
}

/** On the installed app on iPhone and similar, downloads are ignored: save via the share sheet. */
const saveViaShare = () => isStandalone() && typeof navigator.share === "function";

function syncDocButtons() {
  const viaShare = saveViaShare();
  $("#btnDocPng").textContent = viaShare ? "Save or share image" : "Download image";
  $("#btnDocPdf").textContent = viaShare ? "Save or share PDF" : "Download PDF";
}

function openDoc(mode) {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  docState.mode = mode;
  docState.opts = mode === "invite"
    ? { style: "classic", showContact: true, showMap: true }
    : { plan: true, guests: true, tasks: true, menu: true };
  $("#docTitle").textContent = mode === "invite" ? "Invitation" : "Event summary";
  $("#docOptions").innerHTML = docOptionsHTML(ev);
  $("#btnDocCopy").textContent = mode === "invite" ? "Copy text" : "Copy as text";
  $("#btnDocShare").textContent = "Share";
  syncDocButtons();
  $("#docNote").textContent = mode === "invite"
    ? "Share sends the invitation picture. Host contact details are included only if ticked. The image and PDF have no selectable text; use Copy text for a text version."
    : "The summary lists guest names and RSVPs. Share it only with people you trust. The image and PDF have no selectable text; use Copy as text for a readable version.";
  buildPreview();
  openModal(docDialog);
  $("#docOptions").querySelector("select, input:not(:disabled), textarea")?.focus();
}

$("#docOptions").addEventListener("input", (e) => {
  const el = e.target.closest("[data-opt]");
  if (!el) return;
  const key = el.dataset.opt;
  if (key === "message") {
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => {
      EventStore.update(state.selectedId, { inviteMessage: el.value });
      buildPreview();
    }, 350);
    return;
  }
  docState.opts[key] = el.type === "checkbox" ? el.checked : el.value;
  buildPreview();
});

$("#btnCloseDoc").addEventListener("click", () => docDialog.close());
docDialog.addEventListener("close", () => {
  $("#docPreview").replaceChildren();
  docState.pages = []; docState.files = {}; docState.gen = (docState.gen || 0) + 1;
  clearTimeout(prepTimer);
});

async function docFile(kind) {
  const ev = EventStore.get(state.selectedId);
  const base = `${slug(ev.title)}-${docState.mode === "invite" ? "invitation" : "summary"}`;
  if (kind === "png") {
    const blob = await canvasToBlob(stitchPages(docState.pages), "image/png");
    return new File([blob], base + ".png", { type: "image/png" });
  }
  const blob = await canvasesToPdf(docState.pages, `${ev.title} - ${docState.mode === "invite" ? "Invitation" : "Summary"}`);
  return new File([blob], base + ".pdf", { type: "application/pdf" });
}

async function runDocAction(kind, how) {
  if (docState.busy || !docState.pages.length) return;
  const ev = EventStore.get(state.selectedId);
  const share = how === "share" || saveViaShare();
  const ready = docState.files?.[kind];
  // Fast path: the file is ready, so call share() inside the tap with no await before it.
  const pending = ready ? Promise.resolve(ready) : null;
  docState.busy = true;
  const buttons = $$(".doc-actions .btn");
  buttons.forEach((b) => { b.disabled = true; });
  try {
    if (share) {
      const text = docState.mode === "invite" && how === "share" ? inviteText(ev, { showContact: docState.opts.showContact }) : undefined;
      const res = ready ? await shareFile(ready, { title: ev.title, text }) : await shareFile(await docFile(kind), { title: ev.title, text });
      if (res === "shared") toast(how === "share" ? "Shared." : "Done.");
      else if (res === "unsupported") {
        if (isStandalone()) {
          // Installed apps on iPhone ignore downloads, so never claim one happened.
          toast("The share sheet could not open, so nothing was saved. Please tap the button again.", { long: true });
        } else {
          downloadFile(await (pending || docFile(kind)));
          toast("Sharing isn't available in this browser, so the file was downloaded instead.");
        }
      }
    } else {
      const file = await (pending || docFile(kind));
      downloadFile(file);
      toast("Downloaded " + file.name);
    }
  } catch (err) {
    console.error(err);
    toast("Could not create the file: " + err.message);
  } finally {
    docState.busy = false;
    buttons.forEach((b) => { b.disabled = false; });
  }
}

// Invitation shares as a picture; the summary shares as a PDF.
$("#btnDocShare").addEventListener("click", () => runDocAction(docState.mode === "invite" ? "png" : "pdf", "share"));
$("#btnDocPng").addEventListener("click", () => runDocAction("png", "download"));
$("#btnDocPdf").addEventListener("click", () => runDocAction("pdf", "download"));
$("#btnDocCopy").addEventListener("click", async () => {
  const ev = EventStore.get(state.selectedId);
  const isInvite = docState.mode === "invite";
  const text = isInvite ? inviteText(ev, { showContact: docState.opts.showContact }) : summaryText(ev, docState.opts);
  try { await navigator.clipboard.writeText(text); toast(isInvite ? "Invitation text copied." : "Summary copied as text."); }
  catch (e) { toast("Could not copy. Your browser blocked clipboard access."); }
});

/* ------------------------------------------- master list: pick for event */

const pickDialog = $("#pickDialog");
const pick = { checked: new Set(), q: "" };

function pickSources(ev) {
  return new Map((ev.guests || []).filter((g) => g.masterId).map((g) => [g.masterId, g]));
}

function updatePickTotal() {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  const inEvent = pickSources(ev);
  const master = Master.guests();
  let fam = 0, adults = 0, kids = 0;
  master.forEach((m) => {
    if (!pick.checked.has(m.id)) return;
    const src = inEvent.has(m.id) ? splitOf(inEvent.get(m.id)) : m;
    fam++; adults += src.adults; kids += src.kids;
  });
  // Master-linked guests whose master entry was deleted stay in the event while ticked.
  inEvent.forEach((g, id) => {
    if (master.some((m) => m.id === id) || !pick.checked.has(id)) return;
    const p = splitOf(g);
    fam++; adults += p.adults; kids += p.kids;
  });
  let otherAdults = 0, otherKids = 0;
  (ev.guests || []).filter((g) => !g.masterId).forEach((g) => { const p = splitOf(g); otherAdults += p.adults; otherKids += p.kids; });
  const total = adults + kids;
  const all = total + otherAdults + otherKids;
  $("#pickTotal").textContent =
    `Selected: ${plural(fam, "entry", "entries")} · ${plural(adults, "adult")} · ${plural(kids, "kid")} = ${plural(total, "person", "people")}.` +
    (otherAdults + otherKids ? ` With guests added by hand, the event has ${all} people.` : "");
}

function renderPicker() {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  const inEvent = pickSources(ev);
  const master = Master.guests();
  const q = pick.q.trim().toLowerCase();
  const shown = master.filter((m) => !q || `${m.name} ${m.group}`.toLowerCase().includes(q));
  $("#pickList").innerHTML = shown.length
    ? shown.map((m) => {
      const src = inEvent.has(m.id) ? splitOf(inEvent.get(m.id)) : m;
      return `<li><label class="pick-row">
        <input type="checkbox" data-pick="${esc(m.id)}"${pick.checked.has(m.id) ? " checked" : ""}>
        <span class="pick-main"><strong>${esc(m.name)}</strong>${m.group ? ` <span class="chip">${esc(m.group)}</span>` : ""}</span>
        <span class="pick-count">${plural(src.adults, "adult")}, ${plural(src.kids, "kid")}</span>
      </label></li>`;
    }).join("")
    : `<li class="empty">${master.length ? "No matches." : "Your master list is empty. Choose “Edit master list” to add families."}</li>`;
  updatePickTotal();
}

function openPicker() {
  const ev = EventStore.get(state.selectedId);
  if (!ev) return;
  pick.checked = new Set((ev.guests || []).filter((g) => g.masterId).map((g) => g.masterId));
  pick.q = "";
  $("#pickSearch").value = "";
  renderPicker();
  openModal(pickDialog);
}

$("#pickSearch").addEventListener("input", (e) => { pick.q = e.target.value; renderPicker(); });
$("#pickList").addEventListener("change", (e) => {
  const cb = e.target.closest("[data-pick]");
  if (!cb) return;
  if (cb.checked) pick.checked.add(cb.dataset.pick); else pick.checked.delete(cb.dataset.pick);
  updatePickTotal();
});
$("#pickAll").addEventListener("click", () => {
  $$("#pickList [data-pick]").forEach((cb) => { cb.checked = true; pick.checked.add(cb.dataset.pick); });
  updatePickTotal();
});
$("#pickNone").addEventListener("click", () => {
  pick.checked.clear();
  $$("#pickList [data-pick]").forEach((cb) => { cb.checked = false; });
  updatePickTotal();
});
$("#pickCancel").addEventListener("click", () => pickDialog.close());
$("#pickManage").addEventListener("click", () => { pickDialog.close(); openMaster(); });
$("#pickApply").addEventListener("click", () => {
  const master = Master.guests();
  let added = 0, removed = 0;
  patchList("guests", (arr) => {
    const keep = arr.filter((g) => {
      const stay = !g.masterId || pick.checked.has(g.masterId);
      if (!stay) removed++;
      return stay;
    });
    const have = new Set(keep.filter((g) => g.masterId).map((g) => g.masterId));
    master.filter((m) => pick.checked.has(m.id) && !have.has(m.id)).forEach((m) => {
      keep.push({ id: uid("g"), masterId: m.id, name: m.name, adults: m.adults, kids: m.kids, members: m.members || [], rsvp: "invited" });
      added++;
    });
    return keep;
  });
  pickDialog.close();
  state.tab = "guests";
  render("#tab-guests");
  toast(added || removed ? `Guest list updated: ${added} added, ${removed} removed.` : "No changes to the guest list.");
});

/* ------------------------------------------------- master list: manager */

const masterDialog = $("#masterDialog");
const mgForm = $("#mgForm");
const mcForm = $("#mcForm");

function renderMaster() {
  const guests = Master.guests();
  const adults = guests.reduce((n, g) => n + g.adults, 0);
  const kids = guests.reduce((n, g) => n + g.kids, 0);
  $("#mgTotal").textContent = guests.length
    ? `${plural(guests.length, "entry", "entries")} · ${plural(adults, "adult")} · ${plural(kids, "kid")} · ${plural(adults + kids, "person", "people")} in total`
    : "No guests saved yet. Add a family or household below.";
  const actions = (kind, id, name) => `
    <button type="button" class="icon-btn" data-m="edit-${kind}" data-id="${esc(id)}" title="Edit ${esc(name)}" aria-label="Edit ${esc(name)}">${ICONS.edit}</button>
    <button type="button" class="icon-btn danger" data-m="del-${kind}" data-id="${esc(id)}" title="Remove ${esc(name)}" aria-label="Remove ${esc(name)}">${ICONS.trash}</button>`;
  $("#mgList").innerHTML = guests.map((g) => `<li class="row">
      <span class="row-main"><span class="row-title">${esc(g.name)}</span>
        <span class="muted"> · ${plural(g.adults, "adult")}, ${plural(g.kids, "kid")}${g.group ? " · " + esc(g.group) : ""}${g.phone ? " · " + esc(g.phone) : ""}</span>
        ${(g.members || []).length ? `<span class="members">${g.members.map((x) => esc(x.name) + (x.phone ? ` (${esc(x.phone)})` : "")).join(", ")}</span>` : ""}</span>
      ${actions("g", g.id, g.name)}</li>`).join("");
  const caterers = Master.caterers();
  $("#mcList").innerHTML = caterers.length
    ? caterers.map((c) => `<li class="row">
      <span class="row-main"><span class="row-title">${esc(c.name)}</span><span class="muted">${c.phone ? " · " + esc(c.phone) : ""}${c.note ? " · " + esc(c.note) : ""}</span></span>
      ${actions("c", c.id, c.name)}</li>`).join("")
    : `<li class="empty">No caterers saved yet.</li>`;
}

function openMaster() {
  resetMasterForms();
  renderMaster();
  openModal(masterDialog);
}

/* family members inside a master-list entry */
function addMemberRow(m = {}) {
  const rows = $("#memberRows");
  if (rows.children.length >= 20) { inlineError(mgForm, "Up to 20 members per entry."); return null; }
  const row = document.createElement("div");
  row.className = "cohost-row member-row";
  row.dataset.id = m.id || "";
  const name = Object.assign(document.createElement("input"), { type: "text", maxLength: 60, placeholder: "Name", value: m.name || "", autocomplete: "off" });
  const phone = Object.assign(document.createElement("input"), { type: "tel", maxLength: 30, placeholder: "Phone (optional)", value: m.phone || "", autocomplete: "off" });
  name.dataset.k = "name"; phone.dataset.k = "phone";
  name.setAttribute("aria-label", "Member name"); phone.setAttribute("aria-label", "Member phone");
  const rm = document.createElement("button");
  rm.type = "button"; rm.className = "icon-btn danger"; rm.dataset.m = "rm-member";
  rm.title = "Remove member"; rm.setAttribute("aria-label", "Remove member"); rm.innerHTML = ICONS.trash;
  row.append(name, phone, rm);
  rows.append(row);
  return row;
}

function readMemberRows() {
  return $$("#memberRows .member-row").map((row) => ({
    id: row.dataset.id || undefined,
    name: row.querySelector('[data-k="name"]').value,
    phone: row.querySelector('[data-k="phone"]').value,
  })).filter((m) => m.name.trim());
}

$("#btnAddMember").addEventListener("click", () => addMemberRow()?.querySelector("input").focus());

function resetMasterForms() {
  mgForm.reset(); mcForm.reset();
  $("#memberRows").replaceChildren();
  mgForm.elements.id.value = ""; mcForm.elements.id.value = "";
  mgForm.elements.adults.value = 2; mgForm.elements.kids.value = 0;
  $("#mgSave").textContent = "Add"; $("#mcSave").textContent = "Add";
  $("#mgCancel").hidden = true; $("#mcCancel").hidden = true;
}

mgForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = mgForm.elements;
  if (!f.name.value.trim()) { inlineError(mgForm, "Please enter a name.", f.name); return; }
  const editing = !!f.id.value;
  const savedGuest = Master.upsertGuest({ id: f.id.value || undefined, name: f.name.value, adults: f.adults.value, kids: f.kids.value, phone: f.phone.value, group: f.group.value, members: readMemberRows() });
  if (!savedGuest) { toast("The master list is full (500 entries). Remove one before adding another."); return; }
  resetMasterForms();
  renderMaster();
  toast(editing ? "Guest updated." : "Guest added to the master list.");
  f.name.focus();
});

mcForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = mcForm.elements;
  if (!f.name.value.trim()) { inlineError(mcForm, "Please enter the caterer's name.", f.name); return; }
  const editing = !!f.id.value;
  const savedCaterer = Master.upsertCaterer({ id: f.id.value || undefined, name: f.name.value, phone: f.phone.value, note: f.note.value });
  if (!savedCaterer) { toast("Your caterer list is full (100 entries). Remove one before adding another."); return; }
  resetMasterForms();
  renderMaster();
  toast(editing ? "Caterer updated." : "Caterer saved.");
  f.name.focus();
});

$("#mgCancel").addEventListener("click", resetMasterForms);
$("#mcCancel").addEventListener("click", resetMasterForms);
$("#btnCloseMaster").addEventListener("click", () => masterDialog.close());
masterDialog.addEventListener("close", () => render());

masterDialog.addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]");
  if (!b) return;
  const { m, id } = b.dataset;
  if (m === "edit-g") {
    const g = Master.guests().find((x) => x.id === id);
    if (!g) return;
    const f = mgForm.elements;
    f.id.value = g.id; f.name.value = g.name; f.adults.value = g.adults; f.kids.value = g.kids; f.phone.value = g.phone; f.group.value = g.group;
    $("#memberRows").replaceChildren();
    (g.members || []).forEach(addMemberRow);
    $("#mgSave").textContent = "Save"; $("#mgCancel").hidden = false;
    f.name.focus();
  } else if (m === "rm-member") {
    const row = b.closest(".member-row");
    const prev = row?.previousElementSibling;
    row?.remove();
    (prev?.querySelector("input") || $("#btnAddMember")).focus();
  } else if (m === "edit-c") {
    const c = Master.caterers().find((x) => x.id === id);
    if (!c) return;
    const f = mcForm.elements;
    f.id.value = c.id; f.name.value = c.name; f.phone.value = c.phone; f.note.value = c.note;
    $("#mcSave").textContent = "Save"; $("#mcCancel").hidden = false;
    f.name.focus();
  } else if (m === "del-g") {
    const g = Master.guests().find((x) => x.id === id);
    if (g && window.confirm(`Remove "${g.name}" from the master list?\n\nEvents that already include them keep their copy.`)) { Master.removeGuest(id); renderMaster(); }
  } else if (m === "del-c") {
    const c = Master.caterers().find((x) => x.id === id);
    if (c && window.confirm(`Remove "${c.name}" from your caterers?\n\nEvents that already list them keep their copy.`)) { Master.removeCaterer(id); renderMaster(); }
  }
});

/* -------------------------------------------------------- options menu */

const menu = $("#menu");
const btnMenu = $("#btnMenu");
btnMenu.innerHTML = ICONS.more;

function setMenu(open) {
  menu.hidden = !open;
  btnMenu.setAttribute("aria-expanded", String(open));
  if (open) menu.querySelector("button").focus();
}
btnMenu.addEventListener("click", () => setMenu(menu.hidden));
document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".menu-wrap")) setMenu(false); });
// Close when keyboard focus leaves the menu (it is a simple disclosure, not an ARIA menu).
$(".menu-wrap").addEventListener("focusout", (e) => {
  if (!menu.hidden && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(false);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); btnMenu.focus(); } });

function runMenu(action) {
  if (action === "master") openMaster();
  else if (action === "manage") admin.openManage();
  else if (action === "export") exportBackup();
  else if (action === "import") $("#importFile").click();
  else if (action === "about") openModal($("#aboutDialog"));
  else if (action === "palette") { renderPaletteGrid(); openModal(paletteDialog); }
}

menu.addEventListener("click", (e) => {
  const item = e.target.closest("[data-menu]");
  if (!item) return;
  setMenu(false);
  runMenu(item.dataset.menu);
});

/* ------------------------------------------------ admin: manage / reset */

// After events or master lists are deleted in bulk: redraw, and leave the detail view if its event is gone.
const admin = initAdmin({
  openModal,
  isStandalone,
  afterChange: () => {
    render();
    if (isNarrow() && layout.dataset.pane === "detail" && !state.selectedId) showListPane();
  },
});

/* --------------------------------------------- phone bottom bar + sheet */

const settingsSheet = $("#settingsSheet");

function syncModeButtons() {
  const t = document.documentElement.getAttribute("data-theme");
  $$("#settingsSheet [data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === t)));
}

$(".bottom-nav").addEventListener("click", (e) => {
  const b = e.target.closest("[data-nav]");
  if (!b) return;
  const nav = b.dataset.nav;
  const page = openPage();
  if (nav === "events") {
    goHome();
  } else if (nav === "add") {
    if (page?.id === "eventDialog" && !state.editingId) { $("#fTitle").focus(); return; } // already on the Add page
    const open = () => openEventDialog(null);
    if (page?.id === "eventDialog") closeEventForm(open); // editing an event: leave it (asks first), then start a new one
    else if (page) closePage(page, open);                 // from Settings
    else open();
  } else if (nav === "settings") {
    if (page?.id === "settingsSheet") return;             // already here
    const open = () => { syncModeButtons(); b.setAttribute("aria-expanded", "true"); openModal(settingsSheet); };
    if (page) closeEventForm(open);                        // from the Add/Edit page: asks first if it has changes
    else open();
  }
});

settingsSheet.addEventListener("click", (e) => {
  if (e.target === settingsSheet) {
    // Only a tap outside the sheet's box (on the backdrop) closes it, not one on its padding.
    // (As a page it has no backdrop, so there is nothing to tap outside.)
    if (settingsSheet.classList.contains("as-page")) return;
    const r = settingsSheet.getBoundingClientRect();
    const outside = e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right;
    if (outside && (e.clientX || e.clientY)) settingsSheet.close();
    return;
  }
  const item = e.target.closest("[data-menu]");
  // As a page, Settings stays open underneath whatever the item opens, so closing that returns here.
  if (item) { if (!settingsSheet.classList.contains("as-page")) settingsSheet.close(); runMenu(item.dataset.menu); return; }
  const mode = e.target.closest("[data-mode]");
  if (mode) { store.set("ep_theme", mode.dataset.mode); applyTheme(mode.dataset.mode); syncModeButtons(); }
});
$("#btnCloseSettings").addEventListener("click", () => closePage(settingsSheet));
settingsSheet.addEventListener("close", () => $('.bottom-nav [data-nav="settings"]').setAttribute("aria-expanded", "false"));
$("#btnCloseAbout").addEventListener("click", () => $("#aboutDialog").close());

/* ----------------------------------------------------- export / import */

async function exportBackup() {
  if (!EventStore.all().length && !Master.guests().length && !Master.caterers().length) { toast("Nothing to export yet."); return; }
  const text = JSON.stringify(EventStore.exportEnvelope(), null, 2);
  const name = `event-planner-events-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([text], name, { type: "application/json" });
  // Installed apps on iPhone ignore downloads, so the backup goes through the share sheet
  // ("Save to Files"). If that can't open, say so plainly: never report a backup that didn't happen.
  if (isStandalone()) {
    const res = await shareFile(file, { title: name });
    if (res === "shared") { toast("Backup ready. Check it arrived where you saved it (for example in Files)."); return; }
    if (res === "cancelled") { toast("Backup cancelled. Nothing was saved."); return; }
    toast("The share sheet could not open, so no backup was saved. Please try Export again.", { long: true });
    return;
  }
  downloadFile(file);
  toast("Backup downloaded: " + name);
}

$("#importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast("That file is too large to be an events backup."); return; }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const res = EventStore.importEnvelope(JSON.parse(reader.result));
      render();
      const m = res.masterAdded + res.masterUpdated;
      const parts = [`${res.added} new`, `${res.updated} updated`];
      if (res.older) parts.push(`${res.older} kept as they were (this device had newer changes)`);
      if (res.skipped) parts.push(`${res.skipped} skipped (missing name or unreadable date)`);
      toast(`Imported: ${parts.join(", ")}${m ? `; master lists: ${res.masterAdded} new, ${res.masterUpdated} updated` : ""}.`, { long: true });
    } catch (err) {
      toast("Import failed: " + err.message);
    }
  };
  reader.onerror = () => toast("Could not read that file.");
  reader.readAsText(file);
});

/* ---------------------------------------------------------------- init */

$("#verTag").textContent = "v" + APP_VERSION;
$("#aboutVersion").textContent = `${APP_NAME} v${APP_VERSION}`;
$("#sheetVersion").textContent = `Version ${APP_VERSION}, help and licence`;
applyTheme(document.documentElement.getAttribute("data-theme"));
render();
setInterval(tick, 30000);
{
  const kept = EventStore.unreadableCount();
  if (kept) toast(`${kept} saved ${kept === 1 ? "event" : "events"} could not be read and ${kept === 1 ? "was" : "were"} kept aside unchanged.`, { long: true });
}
