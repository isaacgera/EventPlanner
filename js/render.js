// Draws the invitation (one page) and the event summary (A4 pages) onto canvases.
// Canvas output feeds PNG export, PDF export (pdf.js) and the on-screen preview.
// Everything is drawn from the event record; nothing leaves the device.

import { documentColours, mix } from "./palette.js";
import * as D from "./dates.js";
import { mapsUrl } from "./geo.js";
import { qrMatrix, QR_MAX_BYTES } from "./qr.js";
import { APP_NAME } from "./config.js";
import { splitOf } from "./store.js";

export const PAGE_W = 1240; // A4 at ~150 dpi
export const PAGE_H = 1754;
const FONT = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const INK = "#1d1b2b";
const BODY = "#3a3750";
const MUTED = "#5d5a70";
const RULE = "#d9d4ea";
const PANEL = "#f0edf8";

export const INVITE_STYLES = [["classic", "Classic"], ["festive", "Festive"], ["minimal", "Minimal"]];
export const RSVP_TEXT = { invited: "Awaiting reply", yes: "Going", maybe: "Maybe", no: "Can't come" };

/* ------------------------------------------------------------ helpers */

function newCanvas() {
  const c = document.createElement("canvas");
  c.width = PAGE_W;
  c.height = PAGE_H;
  return c;
}

function setFont(ctx, size, weight = "400", style = "") {
  ctx.font = `${style} ${weight} ${size}px ${FONT}`.trim();
}

function setSpacing(ctx, px) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px";
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text ?? "").split(/\r?\n/).forEach((par) => {
    const words = par.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); return; }
    let line = "";
    words.forEach((word) => {
      let w = word;
      while (ctx.measureText(w).width > maxW) {
        let i = w.length;
        while (i > 1 && ctx.measureText(w.slice(0, i)).width > maxW) i--;
        if (line) { out.push(line); line = ""; }
        out.push(w.slice(0, i));
        w = w.slice(i);
      }
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width <= maxW) line = t;
      else { out.push(line); line = w; }
    });
    if (line) out.push(line);
  });
  return out;
}

function fitSize(ctx, text, maxW, start, min, maxLines, weight) {
  for (let s = start; s >= min; s -= 6) {
    setFont(ctx, s, weight);
    if (wrapLines(ctx, text, maxW).length <= maxLines) return s;
  }
  return min;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function whenParts(ev) {
  const t = D.occurrence(ev);
  if (!t) return { date: "", time: "" };
  return {
    date: t.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    time: ev.allDay ? "" : t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
  };
}

const longDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function joinNames(names) {
  if (names.length <= 1) return names[0] || "";
  return names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
}

function hostNames(ev) {
  return [ev.hostName, ...(ev.coHosts || []).map((h) => h.name)].filter(Boolean);
}

function contactLines(ev) {
  const lines = [];
  if (ev.hostPhone) lines.push(`${ev.hostName || "Host"}: ${ev.hostPhone}`);
  (ev.coHosts || []).forEach((h) => { if (h.phone) lines.push(`${h.name}: ${h.phone}`); });
  if (ev.hostEmail) lines.push(ev.hostEmail);
  return lines;
}

/* ----------------------------------------------------------- invitation */

/** The link a guest's phone camera should open: Google Maps. Falls back to an address search if the pasted link is too long for the code. */
export function qrTarget(ev) {
  let u = mapsUrl(ev);
  if (u && new TextEncoder().encode(u).length > QR_MAX_BYTES) {
    const q = ev.venueAddress || ev.venue;
    u = q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
  }
  return u && qrMatrix(u) ? u : "";
}

function inviteBlocks(ctx, ev, col, o, maxW, withHeader) {
  const wp = whenParts(ev);
  const b = [];
  if (withHeader) b.push({ text: "YOU'RE INVITED", size: 34, weight: "700", color: col.strong, lh: 48, gap: 40, spacing: 8 });
  b.push({ text: String(ev.category || "").toUpperCase(), size: 30, weight: "600", color: MUTED, lh: 42, gap: 26, spacing: 6 });
  const ts = fitSize(ctx, ev.title, maxW, 112, 52, 4, "800");
  b.push({ text: ev.title, size: ts, weight: "800", color: INK, lh: Math.round(ts * 1.15), gap: 40 });
  if (ev.inviteMessage) b.push({ text: ev.inviteMessage, size: 38, weight: "400", style: "italic", color: BODY, lh: 56, gap: 40, maxLines: 7 });
  b.push({ rule: true, gap: 40 });
  if (wp.date) b.push({ text: wp.date, size: 54, weight: "700", color: INK, lh: 70, gap: wp.time ? 6 : 36 });
  if (wp.time) b.push({ text: wp.time, size: 46, weight: "600", color: col.strong, lh: 62, gap: 36 });
  if (ev.venue) b.push({ text: ev.venue, size: 48, weight: "700", color: INK, lh: 64, gap: 8 });
  if (ev.venueAddress) b.push({ text: ev.venueAddress, size: 38, weight: "400", color: BODY, lh: 52, gap: 8, maxLines: 4 });
  const qrUrl = o.showMap === false ? "" : qrTarget(ev);
  if (ev.venue || ev.venueAddress) b[b.length - 1].gap = qrUrl ? 24 : 40;
  if (qrUrl) b.push({ qr: qrUrl, caption: "Scan for directions", gap: 40 });
  const names = hostNames(ev);
  if (names.length || (o.showContact && contactLines(ev).length) || ev.rsvpBy) b.push({ rule: true, gap: 36 });
  if (names.length) b.push({ text: `Hosted by ${joinNames(names)}`, size: 44, weight: "700", color: INK, lh: 60, gap: 14, maxLines: 3 });
  if (o.showContact) contactLines(ev).forEach((l) => b.push({ text: l, size: 36, weight: "400", color: BODY, lh: 50, gap: 4 }));
  if (ev.rsvpBy) b.push({ text: `Please reply by ${longDate(ev.rsvpBy)}`, size: 36, weight: "700", color: col.strong, lh: 52, gap: 4 });
  return b;
}

function measureBlocks(ctx, blocks, maxW, scale = 1) {
  return blocks.map((raw) => {
    const gap = Math.round(raw.gap * scale);
    if (raw.rule) return { ...raw, gap, lines: [], h: 6 + gap };
    if (raw.qr) {
      const matrix = qrMatrix(raw.qr);
      const mod = Math.max(5, Math.round(6 * scale)); // keep it big enough to scan
      const px = (matrix.length + 8) * mod; // 4-module quiet zone each side
      const capSize = Math.round(30 * scale), capH = Math.round(42 * scale);
      return { ...raw, gap, lines: [], matrix, mod, px, capSize, capH, h: px + 6 + capH + gap };
    }
    const b = { ...raw, size: Math.round(raw.size * scale), lh: Math.round(raw.lh * scale), gap };
    setFont(ctx, b.size, b.weight, b.style);
    setSpacing(ctx, b.spacing || 0);
    let lines = wrapLines(ctx, b.text, maxW);
    if (b.maxLines && lines.length > b.maxLines) {
      lines = lines.slice(0, b.maxLines);
      lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\S{0,3}$/, "") + "...";
    }
    setSpacing(ctx, 0);
    return { ...b, lines, h: lines.length * b.lh + b.gap };
  });
}

/** Shrink the whole block stack until it fits the region (long titles, many hosts). */
function fitBlocks(ctx, raw, maxW, region) {
  let m;
  for (let s = 1; s >= 0.5; s -= 0.05) {
    m = measureBlocks(ctx, raw, maxW, s);
    if (m.reduce((n, b) => n + b.h, 0) <= region) return m;
  }
  return m;
}

function drawBlocks(ctx, blocks, cx, top, region, col) {
  const total = blocks.reduce((n, b) => n + b.h, 0);
  let y = top + Math.max(0, (region - total) / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  blocks.forEach((b) => {
    if (b.rule) {
      ctx.fillStyle = col.accent;
      roundRect(ctx, cx - 80, y, 160, 6, 3);
      ctx.fill();
    } else if (b.qr) {
      const x0 = Math.round(cx - b.px / 2);
      ctx.fillStyle = "#ffffff";
      roundRect(ctx, x0, y, b.px, b.px, 12);
      ctx.fill();
      ctx.strokeStyle = RULE; ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#000000";
      b.matrix.forEach((row, r) => row.forEach((dark, c) => {
        if (dark) ctx.fillRect(x0 + (c + 4) * b.mod, y + (r + 4) * b.mod, b.mod, b.mod);
      }));
      setFont(ctx, b.capSize, "600");
      ctx.fillStyle = MUTED;
      ctx.fillText(b.caption, cx, y + b.px + 6 + b.capH / 2);
    } else {
      setFont(ctx, b.size, b.weight, b.style);
      setSpacing(ctx, b.spacing || 0);
      ctx.fillStyle = b.color;
      b.lines.forEach((l, i) => ctx.fillText(l, cx + (b.spacing ? b.spacing / 2 : 0), y + i * b.lh + b.lh / 2));
      setSpacing(ctx, 0);
    }
    y += b.h;
  });
}

export function renderInvitation(ev, opts = {}) {
  const style = opts.style || "classic";
  const showContact = opts.showContact !== false;
  const showMap = opts.showMap !== false;
  const col = documentColours();
  const c = newCanvas();
  const ctx = c.getContext("2d");
  const W = PAGE_W, H = PAGE_H, cx = W / 2;
  const maxW = W - 2 * 170;
  let blocks, top, region;

  if (style === "festive") {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, col.primary);
    g.addColorStop(1, col.rawAccent);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const rand = rng(ev.title + ev.id);
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = 0.25 + rand() * 0.35;
      ctx.fillStyle = ["#ffffff", mix(col.primary, "#ffffff", 0.5), mix(col.rawAccent, "#ffffff", 0.4)][i % 3];
      const x = rand() * W, y = rand() * H, s = 10 + rand() * 26;
      if (i % 2) { ctx.beginPath(); ctx.arc(x, y, s / 1.6, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.save(); ctx.translate(x, y); ctx.rotate(rand() * Math.PI); ctx.fillRect(-s / 2, -s / 4, s, s / 2); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 90, 200, W - 180, H - 400, 56);
    ctx.fill();
    top = 230; region = H - 460;
    blocks = fitBlocks(ctx, inviteBlocks(ctx, ev, col, { showContact, showMap }, maxW, true), maxW, region);
  } else if (style === "minimal") {
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = col.primary; ctx.lineWidth = 8;
    ctx.strokeRect(60, 60, W - 120, H - 120);
    ctx.strokeStyle = col.accent; ctx.lineWidth = 2;
    ctx.strokeRect(86, 86, W - 172, H - 172);
    top = 150; region = H - 330;
    blocks = fitBlocks(ctx, inviteBlocks(ctx, ev, col, { showContact, showMap }, maxW, true), maxW, region);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = col.primary;
    ctx.fillRect(0, 0, W, 520);
    ctx.fillStyle = col.onPrimary;
    ctx.globalAlpha = 0.12;
    [[160, 120, 200], [1080, 420, 260], [820, 40, 120], [300, 470, 90]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalAlpha = 1;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    setFont(ctx, 40, "700"); setSpacing(ctx, 10);
    ctx.fillStyle = col.onPrimary;
    ctx.fillText("YOU'RE INVITED", cx + 5, 250);
    setSpacing(ctx, 0);
    ctx.fillStyle = col.accent;
    ctx.fillRect(0, H - 30, W, 30);
    top = 580; region = H - 580 - 140;
    blocks = fitBlocks(ctx, inviteBlocks(ctx, ev, col, { showContact, showMap }, maxW, false), maxW, region);
  }

  drawBlocks(ctx, blocks, cx, top, region, col);

  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  setFont(ctx, 26, "400");
  ctx.fillStyle = style === "festive" ? "#ffffff" : MUTED;
  ctx.fillText("Powered by Forjé", cx, H - (style === "festive" ? 100 : style === "minimal" ? 118 : 70));
  return c;
}

/* -------------------------------------------------------------- summary */

const M = 90;
const CW = PAGE_W - 2 * M;
const FOOT = 120;

class Doc {
  constructor(ev, col) {
    this.ev = ev;
    this.col = col;
    this.pages = [];
    this.newPage();
  }

  newPage() {
    const canvas = newCanvas();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    this.canvas = canvas;
    this.ctx = ctx;
    this.pages.push(canvas);
    this.y = 110;
    if (this.pages.length > 1) {
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      setFont(ctx, 26, "600");
      ctx.fillStyle = MUTED;
      const t = wrapLines(ctx, this.ev.title, CW)[0] || "";
      ctx.fillText(t, M, 64);
      ctx.fillStyle = RULE;
      ctx.fillRect(M, 92, CW, 2);
    }
  }

  ensure(h) { if (this.y + h > PAGE_H - FOOT) this.newPage(); }
  gap(n) { this.y += n; }

  header(lines) {
    const { ctx, col } = this;
    setFont(ctx, 66, "800");
    const title = wrapLines(ctx, this.ev.title, CW);
    const h = 70 + title.length * 78 + lines.length * 48 + 40;
    ctx.fillStyle = col.primary;
    ctx.fillRect(0, 0, PAGE_W, h);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = col.onPrimary;
    setFont(ctx, 26, "700"); setSpacing(ctx, 5);
    ctx.fillText("EVENT SUMMARY", M, 52);
    setSpacing(ctx, 0);
    setFont(ctx, 66, "800");
    title.forEach((l, i) => ctx.fillText(l, M, 70 + i * 78 + 39));
    setFont(ctx, 32, "500");
    lines.forEach((l, i) => ctx.fillText(l, M, 70 + title.length * 78 + i * 48 + 24));
    this.y = h + 44;
  }

  section(title) {
    this.ensure(120);
    const { ctx } = this;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    setFont(ctx, 36, "800");
    ctx.fillStyle = this.col.strong;
    ctx.fillText(title, M, this.y + 24);
    ctx.fillStyle = RULE;
    ctx.fillRect(M, this.y + 56, CW, 3);
    this.y += 84;
  }

  text(str, { size = 30, weight = "400", color = BODY, lh = 44, x = M, width = CW, style = "" } = {}) {
    setFont(this.ctx, size, weight, style);
    const lines = wrapLines(this.ctx, str, width);
    lines.forEach((l) => {
      this.ensure(lh);
      // Read ctx after ensure(): a page break swaps this.ctx to the new page.
      const ctx = this.ctx;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      setFont(ctx, size, weight, style); ctx.fillStyle = color;
      ctx.fillText(l, x, this.y + lh / 2);
      this.y += lh;
    });
  }

  kv(label, value) {
    setFont(this.ctx, 30, "400");
    const lines = wrapLines(this.ctx, value, CW - 260);
    const h = Math.max(1, lines.length) * 44;
    this.ensure(h);
    const ctx = this.ctx; // after ensure(): the page may have changed
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    setFont(ctx, 28, "700"); ctx.fillStyle = MUTED;
    ctx.fillText(label, M, this.y + 22);
    setFont(ctx, 30, "400"); ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText(l, M + 260, this.y + i * 44 + 22));
    this.y += h + 6;
  }

  stats(items) {
    this.ensure(150);
    const { ctx } = this;
    const gap = 20, w = (CW - gap * (items.length - 1)) / items.length;
    items.forEach(([n, label], i) => {
      const x = M + i * (w + gap);
      ctx.fillStyle = PANEL;
      roundRect(ctx, x, this.y, w, 130, 20);
      ctx.fill();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      setFont(ctx, 52, "800"); ctx.fillStyle = INK;
      ctx.fillText(String(n), x + w / 2, this.y + 50);
      setFont(ctx, 26, "400"); ctx.fillStyle = MUTED;
      ctx.fillText(label, x + w / 2, this.y + 98);
    });
    this.y += 160;
  }

  row(cells, widths, { head = false, zebra = false } = {}) {
    const lh = 48;
    this.ensure(lh + 8);
    const { ctx } = this;
    if (head || zebra) { ctx.fillStyle = head ? this.col.strong : PANEL; ctx.fillRect(M, this.y, CW, lh); }
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    let x = M + 16;
    cells.forEach((cell, i) => {
      setFont(ctx, 28, head ? "700" : "400");
      ctx.fillStyle = head ? "#ffffff" : INK;
      let t = String(cell);
      if (ctx.measureText(t).width > widths[i] - 24) {
        // Trim until the text plus the ellipsis fits.
        while (t.length > 1 && ctx.measureText(t + "…").width > widths[i] - 24) t = t.slice(0, -1);
        t = t.trimEnd() + "…";
      }
      ctx.fillText(t, x, this.y + lh / 2);
      x += widths[i];
    });
    this.y += lh;
  }

  check(textStr, done) {
    setFont(this.ctx, 30, "400");
    const lines = wrapLines(this.ctx, textStr, CW - 70);
    const h = Math.max(1, lines.length) * 44 + 10;
    this.ensure(h);
    const ctx = this.ctx; // after ensure(): the page may have changed
    ctx.strokeStyle = done ? this.col.strong : MUTED;
    ctx.lineWidth = 3;
    roundRect(ctx, M, this.y + 6, 30, 30, 6);
    if (done) { ctx.fillStyle = this.col.strong; ctx.fill(); }
    ctx.stroke();
    if (done) {
      ctx.strokeStyle = this.col.onPrimary; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(M + 7, this.y + 22); ctx.lineTo(M + 13, this.y + 29); ctx.lineTo(M + 24, this.y + 14); ctx.stroke();
    }
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    setFont(ctx, 30, "400"); ctx.fillStyle = done ? MUTED : INK;
    lines.forEach((l, i) => {
      ctx.fillText(l, M + 50, this.y + i * 44 + 22);
      if (done) { const w = ctx.measureText(l).width; ctx.fillStyle = MUTED; ctx.fillRect(M + 50, this.y + i * 44 + 22, w, 2); ctx.fillStyle = MUTED; }
    });
    this.y += h;
  }

  finish() {
    const stamp = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    this.pages.forEach((p, i) => {
      const ctx = p.getContext("2d");
      ctx.fillStyle = RULE;
      ctx.fillRect(M, PAGE_H - 96, CW, 2);
      setFont(ctx, 24, "400"); ctx.fillStyle = MUTED; ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(`${APP_NAME} · Powered by Forjé · ${stamp}`, M, PAGE_H - 60);
      ctx.textAlign = "right";
      ctx.fillText(`Page ${i + 1} of ${this.pages.length}`, PAGE_W - M, PAGE_H - 60);
    });
    return this.pages;
  }
}

export function renderSummary(ev, opts = {}) {
  const o = { plan: true, guests: true, tasks: true, menu: true, ...opts };
  const col = documentColours();
  const doc = new Doc(ev, col);
  const wp = whenParts(ev);
  const names = hostNames(ev);

  const headLines = [[wp.date, wp.time].filter(Boolean).join(" · "), ev.venue || ""].filter(Boolean);
  headLines.push(`${ev.category}${D.repeatLabel(ev) ? " · " + D.repeatLabel(ev) : ""}${D.whenLabel(ev) ? " · " + D.whenLabel(ev) : ""}`);
  doc.header(headLines);

  const guests = ev.guests || [], tasks = ev.tasks || [], menu = ev.menu || [], caterers = ev.caterers || [];
  const s = { yes: 0, maybe: 0, no: 0, invited: 0 };
  let totalAdults = 0, totalKids = 0;
  guests.forEach((g) => {
    const p = splitOf(g);
    s[g.rsvp] += p.adults + p.kids;
    totalAdults += p.adults;
    totalKids += p.kids;
  });
  const done = tasks.filter((t) => t.done).length;
  doc.stats([[s.yes, "going"], [s.maybe, "maybe"], [s.invited, "awaiting reply"], [`${done}/${tasks.length}`, "tasks done"]]);

  doc.section("Details");
  if (ev.venueAddress) doc.kv("Address", ev.venueAddress);
  const mapLink = mapsUrl(ev);
  if (mapLink) doc.kv("Map", mapLink);
  if (names.length) doc.kv(names.length > 1 ? "Hosts" : "Host", joinNames(names));
  contactLines(ev).forEach((l, i) => doc.kv(i === 0 ? "Contact" : "", l));
  if (ev.rsvpBy) doc.kv("RSVP by", longDate(ev.rsvpBy));
  if (ev.notes) doc.kv("Note", ev.notes);
  doc.gap(14);

  if (o.plan && ev.plan) {
    doc.section("Plan");
    doc.text(ev.plan);
    doc.gap(20);
  }

  if (o.guests && guests.length) {
    doc.section("Guests");
    doc.text(`Total on list: ${totalAdults + totalKids} people (${totalAdults} adults, ${totalKids} kids)`, { size: 28, weight: "700", color: INK, lh: 42 });
    doc.text(`Going ${s.yes} · Maybe ${s.maybe} · Awaiting reply ${s.invited} · Can't come ${s.no}   (people)`, { size: 26, color: MUTED, lh: 38 });
    doc.gap(10);
    const widths = [CW - 640, 150, 150, 340];
    doc.row(["Name", "Adults", "Kids", "RSVP"], widths, { head: true });
    guests.forEach((g, i) => { const p = splitOf(g); doc.row([g.name, p.adults, p.kids, RSVP_TEXT[g.rsvp]], widths, { zebra: i % 2 === 1 }); });
    doc.gap(30);
  }

  if (o.tasks && tasks.length) {
    [["todo", "To do"], ["buy", "To buy"]].forEach(([kind, title]) => {
      const items = tasks.filter((t) => t.kind === kind);
      if (!items.length) return;
      doc.section(`${title} (${items.filter((t) => t.done).length} of ${items.length} done)`);
      items.forEach((t) => doc.check(t.text, t.done));
      doc.gap(20);
    });
  }

  if (o.menu && (menu.length || caterers.length)) {
    const courses = [...new Set(menu.map((m) => m.course))];
    doc.section("Menu and catering");
    const chosen = caterers.find((c) => c.id === ev.catererId);
    const line = (c) => [c.name, c.phone, c.note].filter(Boolean).join(" · ");
    if (chosen) doc.text(`Caterer: ${line(chosen)}`, { weight: "700", color: INK });
    const others = caterers.filter((c) => c !== chosen);
    if (others.length) doc.text(`${chosen ? "Also considered" : "Caterers to choose from"}: ${others.map(line).join("; ")}`, { size: 28, color: MUTED, lh: 40 });
    if (caterers.length) doc.gap(14);
    courses.forEach((course) => {
      doc.ensure(80);
      doc.text(course.toUpperCase(), { size: 26, weight: "700", color: col.strong, lh: 40 });
      menu.filter((m) => m.course === course).forEach((m) => doc.text(m.note ? `${m.item}  (${m.note})` : m.item, { x: M + 24, width: CW - 24 }));
      doc.gap(14);
    });
  }

  return doc.finish();
}

/* -------------------------------------------------------------- output */

export function canvasToBlob(canvas, type = "image/png", quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image."))), type, quality);
  });
}

/** Stack pages into one tall image, scaled down if needed to stay within canvas limits. */
export function stitchPages(pages) {
  if (pages.length === 1) return pages[0];
  const s = Math.min(1, Math.sqrt(12e6 / (PAGE_W * PAGE_H * pages.length)));
  const w = Math.round(PAGE_W * s), h = Math.round(PAGE_H * s);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h * pages.length;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  pages.forEach((p, i) => ctx.drawImage(p, 0, i * h, w, h));
  return c;
}

/** Plain-text invitation for pasting into a message. */
export function inviteText(ev, { showContact = true } = {}) {
  const wp = whenParts(ev);
  const lines = [`You're invited: ${ev.title}`];
  if (ev.inviteMessage) lines.push("", ev.inviteMessage);
  lines.push("", `When: ${[wp.date, wp.time].filter(Boolean).join(", ")}`);
  if (ev.venue) lines.push(`Where: ${ev.venue}`);
  if (ev.venueAddress) lines.push(ev.venueAddress);
  const link = mapsUrl(ev);
  if (link) lines.push(`Map: ${link}`);
  const names = hostNames(ev);
  if (names.length) lines.push("", `Hosted by ${joinNames(names)}`);
  if (showContact) contactLines(ev).forEach((l) => lines.push(l));
  if (ev.rsvpBy) lines.push(`Please reply by ${longDate(ev.rsvpBy)}`);
  return lines.join("\n");
}

/** Plain-text event summary (readable by screen readers, pasteable into a message or notes). */
export function summaryText(ev, opts = {}) {
  const o = { plan: true, guests: true, tasks: true, menu: true, ...opts };
  const wp = whenParts(ev);
  const L = [`${ev.title}`, [wp.date, wp.time].filter(Boolean).join(", ")];
  if (ev.venue) L.push(`Venue: ${ev.venue}`);
  if (ev.venueAddress) L.push(ev.venueAddress);
  const link = mapsUrl(ev);
  if (link) L.push(`Map: ${link}`);
  L.push(`Occasion: ${ev.category}${D.repeatLabel(ev) ? " (" + D.repeatLabel(ev) + ")" : ""}`);
  const names = hostNames(ev);
  if (names.length) L.push(`Hosted by ${joinNames(names)}`);
  contactLines(ev).forEach((l) => L.push(l));
  if (ev.rsvpBy) L.push(`Reply by ${longDate(ev.rsvpBy)}`);
  if (ev.notes) L.push(`Note: ${ev.notes}`);

  if (o.plan && ev.plan) L.push("", "PLAN", ev.plan);

  const guests = ev.guests || [];
  if (o.guests && guests.length) {
    let a = 0, k = 0;
    const by = { yes: 0, maybe: 0, invited: 0, no: 0 };
    guests.forEach((g) => { const p = splitOf(g); a += p.adults; k += p.kids; by[g.rsvp] += p.adults + p.kids; });
    L.push("", `GUESTS: ${a + k} people (${a} adults, ${k} kids). Going ${by.yes}, maybe ${by.maybe}, awaiting reply ${by.invited}, can't come ${by.no}.`);
    guests.forEach((g) => {
      const p = splitOf(g);
      const members = (g.members || []).map((m) => m.name).join(", ");
      L.push(`- ${g.name}: ${p.adults} adults, ${p.kids} kids, ${RSVP_TEXT[g.rsvp]}${members ? ` (${members})` : ""}`);
    });
  }

  const tasks = ev.tasks || [];
  if (o.tasks && tasks.length) {
    [["todo", "TO DO"], ["buy", "TO BUY"]].forEach(([kind, title]) => {
      const items = tasks.filter((t) => t.kind === kind);
      if (!items.length) return;
      L.push("", `${title} (${items.filter((t) => t.done).length} of ${items.length} done)`);
      items.forEach((t) => L.push(`[${t.done ? "x" : " "}] ${t.text}`));
    });
  }

  const menu = ev.menu || [], caterers = ev.caterers || [];
  if (o.menu && (menu.length || caterers.length)) {
    L.push("", "MENU AND CATERING");
    const chosen = caterers.find((c) => c.id === ev.catererId);
    const line = (c) => [c.name, c.phone, c.note].filter(Boolean).join(", ");
    if (chosen) L.push(`Caterer: ${line(chosen)}`);
    caterers.filter((c) => c !== chosen).forEach((c) => L.push(`Option: ${line(c)}`));
    [...new Set(menu.map((m) => m.course))].forEach((course) => {
      L.push(`${course}: ${menu.filter((m) => m.course === course).map((m) => m.note ? `${m.item} (${m.note})` : m.item).join("; ")}`);
    });
  }
  return L.join("\n");
}
