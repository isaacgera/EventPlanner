# Event Planner - Design

- **Version:** 1.2.0 | **Stack:** vanilla HTML, CSS, ES modules, no build step (Live Server / GitHub Pages)

## Why this stack
Same family as Countdown, so `EventStore` and the date maths lift directly. No Node or bundler on Windows. ES modules need an HTTP server (Live Server), not `file://`, which is already the family rule for PWAs.

## Files
| File | Role |
|---|---|
| `index.html` | Shell, dialogs, theme bootstrap (sets theme before first paint) |
| `css/styles.css` | Tokens (CSS variables), light/dark, layout, components |
| `js/config.js` | `APP_NAME`, `APP_VERSION` (single version constant) |
| `js/store.js` | `EventStore`: load/save/validate/normalise, export, merge-import |
| `js/dates.js` | Countdown maths lifted from Countdown, plus `whenLabel`, `whenTone`, form date helpers |
| `js/util.js` | `esc`, `uid`, `toast`, inline SVG icons |
| `js/app.js` | State, rendering, event delegation, dialogs, theme, menu, import/export |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA |

## Data model (extends Countdown's record)
Countdown fields unchanged: `id, title, date, allDay, category, repeat, repeatEvery, repeatUnit, notes, createdAt, updatedAt, source`.
Added, all optional:
```
venue: string(120)        venueAddress: string(200)      plan: string(2000)
guests: [{ id, name(60), count 1..50, rsvp: invited|yes|maybe|no }]
tasks:  [{ id, text(100), kind: todo|buy, done }]
menu:   [{ id, item(80), course, note(80) }]
```
Key `forje_events_v1`, envelope `{ type:"forje-events", schemaVersion:1, ... }`. New records get `source: "event-planner"`; existing records keep their source.

## Key decisions
- **Unknown fields are preserved.** `normalise()` starts from `{...input}`. Planner fields are only written when present, so a Countdown-only record stays untouched until a planner field is set.
- **Import merges** `{...existing, ...incoming}` instead of replacing, so a Countdown backup can't wipe guests, tasks or menu.
- **Sanitised lists.** Guests, tasks and menu are type-checked, clipped and capped at 500 items on every save.
- **Escaping.** All rendered text goes through `esc()`. Template strings, no `innerHTML` with raw data.
- **One render path.** `render()` redraws list and detail from storage after every change; a 30 s tick updates only countdown text so typing is never interrupted. Focus is restored to the control that triggered the change.
- **Phone navigation.** `data-pane` toggles list/detail under 900px; opening an event pushes a history entry so the browser/Android back button returns to the list.
- **Service worker.** Cache-first, core assets atomic, optional assets best-effort. No `skipWaiting`, so an open session never swaps JS mid-use; new version applies on next open. Bump `CACHE_NAME` with `APP_VERSION`.
- **iOS PWA.** Export uses Web Share with a file when installed (blob downloads are ignored in standalone WebKit), anchor download otherwise. Needs a real-iPhone check.

## Same-origin note
`localStorage` is per origin. On GitHub Pages both apps share data if hosted under the same `<user>.github.io`. On Live Server, different ports are different origins, so move events with Export/Import.

## v0.2.0 design notes
New modules: `js/palette.js` (palettes, colour maths, contrast), `js/geo.js` (map parsing and URLs), `js/render.js` (canvas drawing for invitation and summary), `js/pdf.js` (minimal PDF writer).

**New optional record fields:** `venueLat, venueLng, mapUrl, hostName, hostPhone, hostEmail, coHosts[{id,name,phone}], rsvpBy (YYYY-MM-DD), inviteMessage(300)`. Same rules as before: only touched when present, clipped, validated; bad coordinates/URLs/dates are dropped.

**Palette.** `computeVars()` derives `--primary`, `--primary-strong`, `--on-primary`, `--accent`, `--focus` for each mode. Dark mode lightens the main colour; `ensureContrast()` pushes text colours to 4.5:1 against the surface. Both modes are cached in `ep_vars` and applied by an inline script in `<head>` to avoid a colour flash. Settings keys: `ep_palette`, `ep_custom`, `ep_theme`, `ep_categories`, `ep_groupby` (all device-local, outside the shared event store).

**Documents.** Everything is drawn on A4-ratio canvases (1240 x 1754). The invitation stacks measured text blocks and shrinks them together (down to 50%) until they fit; the summary uses a small flow layout with automatic pagination, repeated page headers and footers. PNG for multi-page summaries stitches the pages vertically, scaled to stay under about 12 megapixels. PDF embeds each page as a JPEG (DCTDecode); xref offsets are computed from written byte lengths. Trade-off: no selectable text and no live links in the PDF, no library or font files needed, works offline.

**Sharing.** `navigator.share({files})` where supported (phones, installed PWAs); falls back to a download with a message. Invitation shares the picture plus a text caption; the summary shares the PDF.

**Repeat mapping.** UI "daily" is stored as `repeat: "custom", repeatEvery: 1, repeatUnit: "day"` so Countdown reads it without changes.

## v0.3.0 design notes
**Master lists** (`js/master.js`, key `ep_master_v1`, not the shared event key): `{ guests: [{id,name,adults,kids,phone,group}], caterers: [{id,name,phone,note}] }`, capped at 500 and 100. Not shared with Countdown.

**Event guest record** gains optional `adults`, `kids`, `masterId`; `count` is kept equal to adults + kids so older readers still work. `splitOf(g)` reads old records (count only) as all adults. **Event caterers:** `caterers: [{id,name,phone,note}]` (max 10) and `catererId`, which is dropped unless it matches a shortlisted caterer.

**Copy, not reference.** Picking a master guest copies name/adults/kids into the event, linked by `masterId`. Re-opening the picker keeps per-event numbers and only adds/removes linked guests; hand-added guests are never touched. Deleting a master entry leaves event copies in place.

**Backup envelope** gains a top-level `master` field (ignored by Countdown). Import merges master entries by id with the same sanitising as the UI.

## v0.9.0 design notes
- **Import precedence:** same id on both sides -> the later `updatedAt` wins; incoming older copies are skipped (`older` count). Winning incoming copies merge over the existing record, so fields only the existing record has survive. Imported records keep their own `updatedAt` (`normalise(..., {touch:false})`).
- **Unreadable data is never destroyed:** `load()` keeps records failing `validate()` in `unreadable` and `save()` writes them back; unparseable JSON is copied to `forje_events_v1_unreadable_<timestamp>` first. `validate()` now requires a readable date (`isReadableDate`).
- **Recurrence:** `nthOccurrence(base, step, k)` counts from the original date (month-end clamp, local time kept); `occurrence()` jumps near "now" using maximum step lengths, then steps forward.
- **Dialogs:** every modal opens via `openModal()` (records opener + a re-findable selector); a per-dialog `close` listener moves the toast back to `<body>` and restores focus after re-renders (fallback: detail heading, selected card, New/Events button).
- **Transitions:** `withTransition(update)` wraps navigation (open event, back, Upcoming/Past, tabs) in `document.startViewTransition`; skipped when reduced motion is on or a dialog is open. Dialogs fade via CSS keyframes.
- **Sharing:** previews pre-build PNG + PDF (`prepareFiles`); in the installed app (`isStandalone()`), Download buttons go through the share sheet and failures never claim a download.
- **Palette:** text colours are pushed to 4.5:1 against `--surface-2` (the hardest text background in each mode). New token `--field-border` for form fields (3:1).
- **Master members:** `members: [{id,name,phone}]` (max 20) on master guests and copied onto event guests; counts still come from adults/kids.

## v0.9.2 design notes (pagination)
`PAGE_SIZE = 10` and `state.page` in `app.js`. `listData()` filters and sorts the whole list, then clamps `state.page` into `1..pages` and returns `pageItems` (the slice for this page) next to the full `list`; every caller that needs "what is on screen" uses `pageItems`, anything that needs the whole result (group counts, `showPageOf`, the totals in the pager) uses `list`. The pager (`#pager`, a `<nav aria-label="Event pages">`) is static HTML updated by `renderPager()`, so a focused Previous/Next button is never rebuilt; the first/last-page state is `aria-disabled`, not `disabled`, so it keeps focus. Page changes go through `withTransition()`. `openEvent()` calls `showPageOf(id)` so a saved or opened event is always on a visible page. Paging is not stored (a reload starts at page 1).

## v0.9.3 design notes (sort + pager bar)
The pager moved from under the list into `#listBar` (above `#eventList`), next to `#sortBy`, matching Countdown. The pager buttons are round 44px `.pager-btn` ("‹" / "›") with `aria-disabled`; `#pagerInfo` shows "n / N" visibly (`aria-hidden`) and a full sentence in an `.sr-only` span inside a `role="status"` live region. `state.sort` (`soonest | latest | name | category`, stored under `ep_sort`) feeds one comparator in `listData()`: occasion first when grouping is on, otherwise name or occasion or date, with date or name as the tie-break; "Nearest" flips direction on the Past tab. `#listBar` is hidden when fewer than two events are listed. Changing the sort resets `state.page` to 1.

## v0.9.4 to v1.0.0 design notes
- **List controls (v0.9.4).** `.list-tools` is a flex row (`.search` grows, `.cat-wrap` is 44% wide, 8.5 to 12rem). `#listBar` is `flex-wrap: wrap`: `.sort-wrap` (`flex: 1 1 0`, min 6rem), the `#groupBy` toggle (moved into the bar, so it hides with it) and the pager (`margin-left: auto`).
- **Summary page break bug (v0.9.5).** In `render.js` `Doc.text()`, `kv()` and `check()` destructured `this.ctx` before calling `ensure()`, which can swap to a new page canvas, so overflow lines were drawn on the previous page. They now read `this.ctx` after `ensure()`. Rule for any new `Doc` method: take `this.ctx` after `ensure()`.
- **QR code (v0.9.6).** New `js/qr.js`: own encoder, byte mode, error correction M, versions 1 to 10 (max 213 bytes), mask chosen by penalty score. `render.js` `qrTarget(ev)` returns the URL (`mapsUrl`, or a Maps address search if the link exceeds 213 bytes); `inviteBlocks` adds a `{ qr, caption }` block (white panel with a 4-module quiet zone, module size at least 5px, black on white for scanners). Option `showMap` (default true). Verified by decoding with jsQR in real Edge: 20 payload sizes (5 to 213 bytes), all three invitation styles, a pasted link, the long-link fallback, and QR off. `sw.js` precaches `js/qr.js`.
- **Map links (v0.9.7).** `geo.js` `mapFieldValue()` returns the Maps link for coordinate-only events; `mapText()` was removed; the summary "Map" row prints `mapsUrl(ev)`. `parseLocation()` still accepts typed coordinates and Maps URLs.
- **Release (v1.0.0).** Dev-only pages removed; `sw.js` keeps `NEVER_CACHE` for the loader and sample data. Publishing scan (no employer or personal identifiers, no local paths) before the first push. Reusable test tools live in `Projects\scripts\edge-cdp\` (`ep-cdp-lib.mjs`, `ep-phone-real.mjs`, `ep-pager-real.mjs`, `ep-toast-real.mjs`, `ep-qr-dec.mjs`, `ep-shots.mjs`); `ep-qr-dec.mjs` needs `jsQR.js` downloaded with curl to `C:\Temp` (npm is blocked on this network).

## v1.1.0 design notes
- **Update prompt** (`js/updates.js`, `watchForUpdates(reg)` called from the registration in `app.js`): shows `#updateBar` (built in JS, `role="status"`) when `reg.waiting` exists or an installing worker reaches `installed` while a controller exists. Update now posts `{type:"SKIP_WAITING"}` to the waiting worker; `controllerchange` reloads once, only if the user accepted (the first install also fires it). `sw.js` has a `message` handler and still no `skipWaiting()` on install. Later sets an in-memory flag; the next page load announces the waiting worker again. `reg.update()` runs on `visibilitychange` and every hour.
- **Manage events** (`js/admin.js`, `initAdmin({ openModal, isStandalone, afterChange })`): `#manageDialog` (selection list built from `EventStore.all()`, upcoming first then past) and a reusable `#guardDialog` driven by `askGuard({title, summary, shared, goLabel, run})`, which resolves with `run()`'s result or `false` when cancelled. Backup: `showSaveFilePicker` then write, close, `getFile()` size check; AbortError means cancelled; any other picker error or no picker falls back to download (or the share sheet when installed) plus a required tick box. Go is enabled only when the backup step succeeded, the tick box (if shown) is ticked and the typed word equals `DELETE`.
- **Store:** `EventStore.removeMany(ids)` (leaves unreadable records alone) and `Master.clearAll()`.
- **Prototype method:** built in `prototypes/v1.1/` on its own port (separate origin, so separate storage) and ported unchanged apart from version strings. Tests: `ep-admin-real.mjs` (38 checks), `ep-update-real.mjs` (15 checks) in `Projects\scripts\edge-cdp\`.

## v1.2.0 design notes (phone pages, marker, Events = Home)
- **Pages are the existing dialogs.** `#eventDialog` and `#settingsSheet` carry `data-page`. `openModal(dlg)` calls `openAsPage(dlg)` when `isPhone()` (under 600px): the dialog gets class `as-page`, a history entry (`history.pushState({page: dlg.id})`), and is opened with `dlg.show()` (non-modal), so it is not in the top layer and the bottom bar (`z-index: 40`) stays above and usable. Wide screens still use `showModal()`.
- **Layout.** `dialog.as-page` is `position: fixed` between `--page-top` (title bar height) and `--page-bottom` (bottom bar height), both measured by `setPageBounds()` on open and on resize; `z-index: 25`; `html.page-open` stops background scrolling; `#main` and `.app-footer` are `inert` while a page is open. The sticky `.dialog-actions` has extra bottom padding so Cancel and Save clear the raised Add button. The Settings page hides the grip and Close button (`.as-page` rules at the end of `styles.css`).
- **History.** One entry per page. `closePage(dlg, then)` removes it with `history.back()` and runs `then` after the matching `popstate` (counted by `ignorePops`; a 400 ms fallback). This ordering matters: Save runs `closePage(eventDialog, () => openEvent(id))` so `openEvent` pushes its detail entry from a clean history. The `popstate` handler first handles our own back, then a user Back while a page is open (closes it; if the form has changes and the user declines, the page entry is pushed again), then the old detail-pane rule.
- **Marker.** `syncNavMarker()` sets `aria-current="page"` on exactly one of Events / Add / Settings (Settings page, Add/Edit page, otherwise Events). CSS: `.nav-btn::after` bar under the label, heavier weight, ring on the Add button.
- **Events = Home.** `goHome()`: closes any page (asking if the form is dirty; sets the page's focus-return target to the Events button), then resets `query`, `cat`, `filter = "upcoming"`, `page = 1`, `selectedId = null`, pane to list, renders, scrolls to the top and pops a detail history entry if there is one. `sort` and `group` are kept.
- **Focus and toast.** `cleanupPage()` runs synchronously in `closePage` (and again on the `close` event); `onDialogClose` skips focus restore when one page replaces another. `toast()` ignores `.as-page` dialogs when choosing a host, so toasts stay on the page body above the bottom bar. `updates.js` ignores the Settings page when deciding whether Update now is safe.
- **Tests.** `ep-pages-real.mjs`, 51 checks, in `Projects\scripts\edge-cdp\`. The older `ep-phone-real.mjs` checks tied to the Settings bottom sheet (backdrop tap, aria-expanded via sheet close, focus return) and to "Events returns focus to the card" describe replaced behaviour.
- **Known limit.** Rotating a phone to a wide landscape with a page open leaves it in page layout until closed.
