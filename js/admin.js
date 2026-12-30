// Admin actions: delete several events at once, and reset the master lists.
// Every wipe goes through the same guard: a backup that is really saved first, then a typed word.
// Nothing is deleted if the user cancels at any step.

import { EventStore } from "./store.js";
import { Master } from "./master.js";
import * as D from "./dates.js";
import { esc, toast, downloadFile, shareFile } from "./util.js";

const $ = (sel, root = document) => root.querySelector(sel);

const CONFIRM_WORD = "DELETE";
const SHARED_NOTE = "Events are shared with Countdown Timer on this device, so deleting them here removes them there too.";

export function initAdmin({ openModal, isStandalone, afterChange }) {
  const manage = $("#manageDialog");
  const guard = $("#guardDialog");
  const sel = new Set();
  let query = "";

  /* ------------------------------------------------------------ manage */

  const sorted = () => {
    const all = EventStore.all();
    const t = (e) => D.occurrence(e)?.getTime() ?? 0;
    const up = all.filter((e) => !D.isPast(e)).sort((a, b) => t(a) - t(b));
    const past = all.filter((e) => D.isPast(e)).sort((a, b) => t(b) - t(a));
    return [...up, ...past];
  };

  const shown = () => {
    const q = query.trim().toLowerCase();
    const list = sorted();
    return q ? list.filter((e) => [e.title, e.venue, e.category].some((v) => String(v || "").toLowerCase().includes(q))) : list;
  };

  function renderManage() {
    const all = EventStore.all();
    const ids = new Set(all.map((e) => e.id));
    [...sel].forEach((id) => { if (!ids.has(id)) sel.delete(id); });
    const list = shown();
    $("#manageList").innerHTML = list.length
      ? list.map((e) => `
        <li><label class="pick-row">
          <input type="checkbox" data-manage-id="${esc(e.id)}"${sel.has(e.id) ? " checked" : ""}>
          <span class="pick-main">${esc(e.title)}<br><span class="muted">${esc(D.fmtDate(e))}${e.category ? " &middot; " + esc(e.category) : ""}</span></span>
          <span class="pick-count">${D.isPast(e) ? "Past" : "Upcoming"}</span>
        </label></li>`).join("")
      : `<li class="empty">${all.length ? "No matches." : "There are no events."}</li>`;
    updateManageTotal(all.length);
    const m = Master.all();
    const mCount = m.guests.length + m.caterers.length;
    const mBtn = $("#btnManageMaster");
    mBtn.disabled = mCount === 0;
    mBtn.textContent = mCount ? `Delete master lists (${m.guests.length} guests, ${m.caterers.length} caterers)…` : "Master lists are empty";
  }

  function updateManageTotal(totalCount = EventStore.all().length) {
    const n = sel.size;
    $("#manageTotal").textContent = totalCount ? `${n} of ${totalCount} events selected` : "";
    const del = $("#btnManageDelete");
    del.disabled = n === 0;
    del.textContent = n ? `Delete ${n} selected…` : "Delete selected…";
  }

  function openManage() {
    sel.clear();
    query = "";
    $("#manageSearch").value = "";
    renderManage();
    openModal(manage);
  }

  $("#manageSearch").addEventListener("input", (e) => { query = e.target.value; renderManage(); });
  $("#manageList").addEventListener("change", (e) => {
    const cb = e.target.closest("[data-manage-id]");
    if (!cb) return;
    if (cb.checked) sel.add(cb.dataset.manageId); else sel.delete(cb.dataset.manageId);
    updateManageTotal();
  });
  manage.addEventListener("click", (e) => {
    const b = e.target.closest("[data-manage]");
    if (!b) return;
    const list = shown();
    if (b.dataset.manage === "all") list.forEach((ev) => sel.add(ev.id));
    else if (b.dataset.manage === "past") list.filter((ev) => D.isPast(ev)).forEach((ev) => sel.add(ev.id));
    else if (b.dataset.manage === "none") sel.clear();
    renderManage();
  });
  $("#btnCloseManage").addEventListener("click", () => manage.close());

  $("#btnManageDelete").addEventListener("click", async () => {
    const current = new Set(EventStore.all().map((e) => e.id));
    const ids = [...sel].filter((id) => current.has(id));
    if (!ids.length) return;
    const everything = ids.length === current.size;
    const removed = await askGuard({
      title: ids.length === 1 ? "Delete 1 event" : `Delete ${ids.length} events`,
      summary: everything
        ? `This deletes ALL ${ids.length} events, with their guests, to-dos and menus. It cannot be undone, except by importing the backup.`
        : `This deletes ${ids.length} selected event${ids.length === 1 ? "" : "s"}, with their guests, to-dos and menus. It cannot be undone, except by importing the backup.`,
      shared: SHARED_NOTE,
      goLabel: `Delete ${ids.length}`,
      run: () => EventStore.removeMany(ids),
    });
    if (removed === false) return;
    ids.forEach((id) => sel.delete(id));
    renderManage();
    afterChange();
    toast(`Deleted ${removed} event${removed === 1 ? "" : "s"}.`);
  });

  $("#btnManageMaster").addEventListener("click", async () => {
    const m = Master.all();
    const done = await askGuard({
      title: "Delete master lists",
      summary: `This deletes all ${m.guests.length} guest entries and ${m.caterers.length} caterers from the master lists. Guests already added to events are not changed. It cannot be undone, except by importing the backup.`,
      shared: "",
      goLabel: "Delete master lists",
      run: () => { Master.clearAll(); return true; },
    });
    if (done === false) return;
    renderManage();
    afterChange();
    toast("Master lists deleted.");
  });

  /* ------------------------------------------------------------- guard */

  let ctx = null; // the action waiting for confirmation

  const els = {
    title: $("#guardTitle"), summary: $("#guardSummary"), shared: $("#guardShared"),
    backup: $("#guardBackup"), state: $("#guardBackupState"), check: $("#guardCheck"), checkWrap: $("#guardCheckWrap"),
    word: $("#guardWord"), wordShow: $("#guardWordShow"), msg: $("#guardMsg"), go: $("#guardGo"), cancel: $("#guardCancel"),
  };

  function refreshGo() {
    if (!ctx) return;
    const needsCheck = !els.checkWrap.hidden;
    const ready = ctx.backupOk && (!needsCheck || els.check.checked) && els.word.value.trim() === CONFIRM_WORD;
    els.go.disabled = !ready;
  }

  function askGuard({ title, summary, shared, goLabel, run }) {
    return new Promise((resolve) => {
      ctx = { run, resolve, backupOk: false, busy: false, finished: false };
      els.title.textContent = title;
      els.summary.textContent = summary;
      els.shared.textContent = shared;
      els.shared.hidden = !shared;
      els.state.textContent = "";
      els.check.checked = false;
      els.checkWrap.hidden = true;
      els.word.value = "";
      els.wordShow.textContent = CONFIRM_WORD;
      els.msg.textContent = "";
      els.go.textContent = goLabel;
      els.go.disabled = true;
      els.backup.disabled = false;
      openModal(guard);
    });
  }

  async function saveBackup() {
    const text = JSON.stringify(EventStore.exportEnvelope(), null, 2);
    const name = `event-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    // Best case: the browser's Save dialog. The file is written and read back before we say it is saved.
    if (typeof window.showSaveFilePicker === "function") {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: "Event Planner backup", accept: { "application/json": [".json"] } }],
        });
        const w = await handle.createWritable();
        await w.write(text);
        await w.close();
        const written = await handle.getFile();
        if (written.size !== new Blob([text]).size) return { ok: false, message: "The backup file could not be checked, so nothing was deleted. Please try again." };
        return { ok: true, verified: true, name: handle.name };
      } catch (err) {
        if (err && err.name === "AbortError") return { ok: false, message: "Backup cancelled. Nothing was changed." };
        // Blocked or unsupported here: use the manual route below.
      }
    }
    const file = new File([text], name, { type: "application/json" });
    if (isStandalone()) {
      const r = await shareFile(file, { title: name });
      if (r === "shared") return { ok: true, verified: false, name };
      if (r === "cancelled") return { ok: false, message: "Backup cancelled. Nothing was changed." };
      return { ok: false, message: "The share sheet could not open, so no backup was saved. Nothing was changed." };
    }
    downloadFile(file);
    return { ok: true, verified: false, name };
  }

  els.backup.addEventListener("click", async () => {
    if (!ctx || ctx.busy) return;
    ctx.busy = true;
    els.backup.disabled = true;
    els.msg.textContent = "";
    const r = await saveBackup();
    ctx.busy = false;
    els.backup.disabled = false;
    if (!r.ok) {
      ctx.backupOk = false;
      els.state.textContent = "";
      els.msg.textContent = r.message;
      refreshGo();
      return;
    }
    ctx.backupOk = true;
    if (r.verified) {
      els.state.textContent = `Saved and checked: ${r.name}`;
      els.checkWrap.hidden = true;
    } else {
      els.state.textContent = `Backup file sent: ${r.name}`;
      els.checkWrap.hidden = false; // the browser cannot confirm a download, so the user does
      els.check.checked = false;
    }
    refreshGo();
  });

  els.check.addEventListener("change", refreshGo);
  els.word.addEventListener("input", refreshGo);
  els.cancel.addEventListener("click", () => guard.close());

  els.go.addEventListener("click", () => {
    if (!ctx || els.go.disabled) return;
    const c = ctx;
    ctx.finished = true;
    let result;
    try { result = c.run(); } catch (err) { console.error(err); result = false; toast("Something went wrong. Please check your events."); }
    ctx = null;
    guard.close();
    c.resolve(result);
  });

  guard.addEventListener("close", () => {
    if (ctx && !ctx.finished) { const c = ctx; ctx = null; c.resolve(false); }
  });

  return { openManage };
}
