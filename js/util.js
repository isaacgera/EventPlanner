// Small shared helpers: HTML escaping, ids, toast, inline icons.

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape any value for safe insertion into HTML text or attributes. */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
}

export function uid(prefix) {
  return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

let toastTimer = 0;
/**
 * Show a short message. A modal dialog sits in the browser's top layer, above every
 * z-index, so the toast is moved into the topmost open dialog while one is open and
 * back to <body> otherwise; that keeps it visible.
 */
export function toast(message, { long = false } = {}) {
  const el = document.getElementById("toast");
  if (!el) return;
  // Phone pages (.as-page) are not in the top layer, so the toast stays on the page body for them.
  const open = [...document.querySelectorAll("dialog[open]:not(.as-page)")];
  const host = open.length ? open[open.length - 1] : document.body;
  if (el.parentElement !== host) host.append(el);
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), long || message.length > 90 ? 6000 : 3200);
}

/** Put the toast back on the page when a dialog closes, so it isn't hidden inside it. */
export function releaseToast(dialog) {
  const el = document.getElementById("toast");
  if (el && dialog.contains(el)) document.body.append(el);
}

/** Save a Blob/File through a normal browser download. */
export function downloadFile(file, name = file.name) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const canShareFile = (file) => !!(navigator.canShare && navigator.canShare({ files: [file] }));

/**
 * Open the system share sheet with a file.
 * @returns {Promise<"shared"|"cancelled"|"unsupported">}
 */
export async function shareFile(file, { title, text } = {}) {
  if (!canShareFile(file)) return "unsupported";
  try {
    await navigator.share({ files: [file], title: title || file.name, text });
    return "shared";
  } catch (err) {
    return err && err.name === "AbortError" ? "cancelled" : "unsupported";
  }
}

export const slug = (s) => String(s || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "event";

const svg = (body, extra = "") =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`;

export const ICONS = {
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>'),
  more: svg('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
  palette: svg('<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="15.5" cy="10" r="1.2"/><path d="M12 21c-1.5 0-2-1.5-1-2.5s0-2.5 2-2.5h3a3 3 0 003-3"/>'),
  pin: svg('<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
};
