// "New version available" prompt with Update now / Later.
// The service worker never swaps itself in while the app is open (no skipWaiting on install),
// so nothing changes under the user's hands. Update now asks the waiting worker to take over
// and reloads once it has; Later hides the bar until the next time the app is opened.

import { APP_NAME } from "./config.js";

const CHECK_EVERY_MS = 60 * 60 * 1000;
const RELOAD_FALLBACK_MS = 4000;

let bar = null;
let accepted = false;
let reloading = false;
let waitingWorker = null;
let postponed = false;

function buildBar() {
  const el = document.createElement("div");
  el.className = "update-bar";
  el.id = "updateBar";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.innerHTML = `
    <span class="update-text"></span>
    <span class="update-actions">
      <button type="button" class="btn primary" data-update="now">Update now</button>
      <button type="button" class="btn" data-update="later">Later</button>
    </span>`;
  el.querySelector(".update-text").textContent = `A new version of ${APP_NAME} is available.`;
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-update]");
    if (!b) return;
    if (b.dataset.update === "later") hide(true);
    else updateNow();
  });
  document.body.append(el);
  return el;
}

function show() {
  if (postponed) return;
  bar = bar || buildBar();
  // Next frame, so the opacity transition runs.
  requestAnimationFrame(() => bar.classList.add("show"));
}

function hide(later) {
  if (later) postponed = true;
  bar?.classList.remove("show");
}

function reloadOnce() {
  if (reloading) return;
  reloading = true;
  location.reload();
}

function updateNow() {
  // A reload would throw away a form that is half filled in, so ask the user to finish first.
  if (document.querySelector("dialog[open]:not(#settingsSheet)")) {
    const t = document.getElementById("toast");
    if (t) { t.textContent = "Finish or close what is open first, then tap Update now."; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3500); }
    return;
  }
  if (!waitingWorker) { reloadOnce(); return; }
  accepted = true;
  bar?.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
  // Normally controllerchange does the reload. If it never fires, reload anyway.
  setTimeout(reloadOnce, RELOAD_FALLBACK_MS);
}

/** Call once with the service worker registration. */
export function watchForUpdates(reg) {
  const found = (w) => { waitingWorker = w; show(); };

  if (reg.waiting && navigator.serviceWorker.controller) found(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const w = reg.installing;
    w?.addEventListener("statechange", () => {
      if (w.state === "installed" && navigator.serviceWorker.controller) found(w);
    });
  });

  // The first install also fires controllerchange (clients.claim); only reload after the user chose to update.
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (accepted) reloadOnce(); });

  // An app that stays open for days still notices new versions.
  const check = () => reg.update().catch(() => {});
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  setInterval(check, CHECK_EVERY_MS);
}
