// Personalisation: two-colour palettes (main + accent) plus a custom pair.
// Colours are adjusted per light/dark mode so text stays readable.

export const PALETTES = [
  { id: "violet", name: "Violet", primary: "#6a45d6", accent: "#b8650f" },
  { id: "blue", name: "Blue", primary: "#3b82f6", accent: "#e0a94a" },
  { id: "teal", name: "Teal", primary: "#0d9488", accent: "#f2994a" },
  { id: "green", name: "Green", primary: "#22a85a", accent: "#d9564f" },
  { id: "amber", name: "Amber", primary: "#d99411", accent: "#3a8fb0" },
  { id: "orange", name: "Orange", primary: "#e2622a", accent: "#3a8fb0" },
  { id: "crimson", name: "Crimson", primary: "#d12f4b", accent: "#3aa6a0" },
  { id: "magenta", name: "Magenta", primary: "#c0379a", accent: "#4cae8a" },
];

const KEY_PALETTE = "ep_palette";
const KEY_CUSTOM = "ep_custom";
const KEY_VARS = "ep_vars";
const DEFAULT_CUSTOM = { primary: "#2f6fed", accent: "#e07a1f" };
// Text colours are checked against the hardest background each mode uses for text:
// the tinted panel (--surface-2). It is darker than the white surface and page in light
// mode, and lighter than the surface and page in dark mode, so passing here passes everywhere.
const SURFACE = { light: "#f0edf8", dark: "#292539" };

/* ---- colour maths ---- */
const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
export function hexToRgb(h) {
  let s = String(h).replace("#", "");
  if (s.length === 3) s = [...s].map((c) => c + c).join("");
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (rgb) => "#" + rgb.map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
function lum(h) {
  const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Nudge a colour toward black/white until it reaches the contrast ratio on bg. */
export function ensureContrast(c, bg, min) {
  const target = lum(bg) > 0.5 ? "#000000" : "#ffffff";
  let x = c, i = 0;
  while (contrast(x, bg) < min && i++ < 25) x = mix(x, target, 0.08);
  return x;
}
export const readableOn = (bg) => (contrast(bg, "#ffffff") >= contrast(bg, "#17112e") ? "#ffffff" : "#17112e");

export function computeVars(primary, accent, mode) {
  const surface = SURFACE[mode];
  const p = mode === "dark" ? mix(primary, "#ffffff", 0.35) : primary;
  const strong = ensureContrast(p, surface, 4.5);
  return {
    "--primary": p,
    "--primary-strong": strong,
    "--on-primary": readableOn(p),
    "--accent": ensureContrast(accent, surface, 4.5),
    "--focus": strong,
  };
}

/* ---- selection ---- */
const safeGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: applies for this session only */ } };
const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export function getCustom() {
  try {
    const c = JSON.parse(safeGet(KEY_CUSTOM));
    if (c && isHex(c.primary) && isHex(c.accent)) return c;
  } catch (e) { /* fall through to default */ }
  return { ...DEFAULT_CUSTOM };
}

export function getSelection() {
  const id = safeGet(KEY_PALETTE) || "violet";
  return id === "custom" || PALETTES.some((p) => p.id === id) ? id : "violet";
}

export function baseColours() {
  const id = getSelection();
  if (id === "custom") return getCustom();
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

export function setPalette(id) { safeSet(KEY_PALETTE, id); applyPalette(); }
export function setCustom(primary, accent) {
  if (!isHex(primary) || !isHex(accent)) return;
  safeSet(KEY_CUSTOM, JSON.stringify({ primary, accent }));
  safeSet(KEY_PALETTE, "custom");
  applyPalette();
}

/** Resolved colours (light-mode) for drawing invitations and summaries. */
export function documentColours() {
  const { primary, accent } = baseColours();
  const v = computeVars(primary, accent, "light");
  return { primary: v["--primary"], strong: v["--primary-strong"], accent: v["--accent"], onPrimary: v["--on-primary"], rawAccent: accent };
}

export function applyPalette() {
  const { primary, accent } = baseColours();
  const mode = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const vars = computeVars(primary, accent, mode);
  const style = document.documentElement.style;
  Object.entries(vars).forEach(([k, v]) => style.setProperty(k, v));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "dark" ? "#1e1b2b" : vars["--primary"]);
  // Cache both modes so index.html can paint the right colours before this module loads.
  safeSet(KEY_VARS, JSON.stringify({ light: computeVars(primary, accent, "light"), dark: computeVars(primary, accent, "dark") }));
}
