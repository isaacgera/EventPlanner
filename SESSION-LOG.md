# Event Planner - Session Log

- **Category:** Home
- **Complexity tier:** Medium
- **Status:** In Progress (v0.1.0, working build, awaiting Isaac's review)
- **Description:** Plan an occasion: details, guests and RSVPs, to-do and shopping list, menu, countdown. Builds on Countdown Timer's shared event record (`forje_events_v1`, `forje-events` envelope) by adding optional fields.
- **Scope (v1):** Events, guests, To-do/Buy, menu, export/import, mobile-first PWA with two-pane layout on wide screens.

---

## Scaffold - 22 Dec 2026
Placeholder folder + docs created from the Ideas backlog via the New App Scaffolder.

## Session 1 - 22 Dec 2026 (Quick Spec)
**Decisions:** rigour Medium; vanilla ES modules, no build; mobile-first installable PWA, two panes from 900px; GitHub Pages + Live Server only (no servers); MIT licence, "© 2026 Isaac A Gera" + "Powered by Forjé". Row re-tiered Simple -> Medium and set to In Progress.

**Built (v0.1.0):** store, dates, UI, styles, PWA files, icons (SVG + PNG generated through headless Edge), LICENSE. Specs written (requirements, design, tasks).

**Verified:** 20 automated checks in headless Edge against a local Python server (`test.html` harness): render and counts, HTML escaping, auto-select on wide, guests/RSVP, tasks, menu, import merge keeps planner fields, import counts, bad file rejected, hostile list items sanitised, edit dialog, delete, no console errors. Screenshot of the dark two-pane layout reviewed.
**Not verified:** phone-width layout by eye, real Android/iPhone install, iPhone share-sheet export, service worker offline behaviour, light theme by eye.

**Finding (cross-app):** Countdown's `normalise()` rebuilds records from a fixed field list, so edits/imports in Countdown drop Event Planner fields, contrary to the "ignores unknown fields" note in its SPEC-design. Event Planner's own store preserves them. Countdown fix queued in SPEC-tasks.

**Gotchas for next time:** runner `cwd` fails in this synced-folder path (use `python -m http.server 5510 -d "<path>"`); msedge `--dump-dom` output can't be redirected, use `--screenshot` of a results page; `eventForm.elements.title` not `eventForm.title`.

**Open:** `test.html` still in the app folder (dev-only, delete before publishing; awaiting Isaac's OK).

## Session 1, part 2 - 22 Dec 2026 (v0.2.0)
**Requested by Isaac:** occasion grouping, repeat N days/weeks/months/years, two-colour palettes + custom (like Travel Planner/Countdown), host and co-hosts with phone, venue map coordinates, shareable invitation (image/PDF), downloadable event summary (image/PDF).
**Defaults taken (not answered):** one shared invitation, not per-guest; one app-wide palette.
**Built:** palette.js, geo.js, render.js, pdf.js, new form sections (Venue and map, Host and co-hosts), list tools (filter, group), documents dialog, personalise dialog. App version 0.2.0, SW cache `event-planner-v0.2.0`.
**Verified:** 41 headless-Edge checks incl. PDF structure (header, xref, page count, JPEG streams), contrast of all palettes in both modes, hostile input in cards and documents, merge-safe import, edit round-trips. Reviewed screenshots: three invitation styles, summary pages, desktop two-pane, 390px phone views.
**Found and fixed during testing:** invitation text overflowed on long titles/many hosts (added auto-fit); Minimal footer overlapped the frame; close button took focus ring on open; host/co-host fields cramped on phones.
**Gotchas:** headless Edge never completes `canvas.toBlob` under virtual time (test shims it; real browsers fine); `<script>` text inside an inline test script ends the script; Edge caches test pages (use a fresh profile + `?v=`).
**Not verified:** real-device sharing/PDF viewing, geolocation, offline, light theme by eye.
**Dev-only files to delete before publishing:** `test.html`, `mobile-test.html` (awaiting Isaac's OK).

## Session 1, part 3 - 22 Dec 2026 (v0.3.0)
**Requested by Isaac:** master guest list (families with adults and kids) to pick from per event with an overall count; caterers with name and contact, one or more per event to choose from.
**Defaults taken:** master lists are device-level (key `ep_master_v1`), reused across events; an event stores its own copy, so editing the master never rewrites past events; per-event adults/kids can differ from the master; caterers shortlisted per event (max 10) with one chosen; member names inside a family not tracked.
**Built:** `js/master.js`; picker dialog (search, select all, clear, live total of entries/adults/kids/people), master-lists dialog (add, edit, delete for guests and caterers), Guests tab with adults/kids inputs and total people line, Caterer section on the Menu tab (chosen card with tap-to-call, radio choice, add from saved, add new and save), caterer on Overview and summary, adults/kids columns in the summary, master lists in Export/Import (merge by id, sanitised). Old guests with only `count` read as adults.
**Verified:** 78 headless-Edge checks pass (37 new for this part); phone-width screenshots reviewed for the Guests tab, picker, Menu/Caterer and Master lists. Fixed: radio buttons stretched full width; master-list chip wrapping on phones.
**Harness note:** headless Edge can't answer `confirm()`; stub `w.confirm` before any delete in tests.

## Session 1, part 4 - 22 Dec 2026 (v0.4.0)
**Requested by Isaac:** phone bottom bar: Events (default, shows Upcoming/Past), Add (+), Settings (sheet with Import/Export, Personalisation, Master lists, About).
**Built:** fixed bottom bar under 600px (Events, raised + Add, Settings) with safe-area padding; Settings bottom sheet grouped Data / Personalise (Colours + Light/Dark) / Lists / App; Events returns to the list from an event; header icons and "+ New event" hidden on phones; toast lifted above the bar. Tablets/laptops unchanged. Menu actions share one `runMenu()`.
**Verified:** 8 phone-width checks (bar shown, header hidden, sheet opens, mode switch, Add opens New event, sheet item opens Master lists and closes sheet, Events returns to list) + full 78-check desktop suite still passes; screenshots reviewed.

## Session 1, part 5 - 22 Dec 2026 (audits + sample data)
**Sample data (Sample Data Generator):** `sample-data.json` (50 events: 46 planner + 4 Countdown-style; 25 households; 6 caterers; ids `ev_sample_`, `mg_sample_`, `mc_sample_`) and `load-sample-data.html` (backup first, merge load via the app's import, prefix-only remove with confirm). Forjé verified it in a clean headless profile with `sample-verify.html` (dev-only): valid JSON, 50 added / 0 skipped, nothing clipped by the store, all dates parse, 30 upcoming / 20 past / 7 within a week / 3 today, 6 repeating (2 yearly, monthly, weekly, every 2 weeks, daily), 10 fully loaded, 170 event guests with all masterIds resolving, phones +91/+44, example.com emails, invitation + summary render for all 50, app renders with no errors. Committed later like Travel Planner's.
**Audits run:** PWA Readiness (via wf-coder; report `.agents/tasks/event-planner-pwa-readiness.md`: no blockers, 8 should-fix, 6 nice-to-have), Use Case Agent (98 use cases: 77 Pass / 11 Fail / 3 Gap / 7 Can't-determine; confirmed real: monthly/yearly repeat drift, older backup overwriting newer lists; R3 closed as Pass). Pre-Live pending.
**Isaac's decisions:** delete test.html/mobile-test.html at release; Countdown fix approved straight to main as v1.2.5 (also fix repeat drift there); one shared invitation; optional family member names + phones in the master list; app-wide palette but make the accent colour visibly used; new repo `isaacgera/EventPlanner` on the same GitHub account; SPEC/session docs public like Countdown and Travel Planner; iPhone Download buttons become "Save or share"; release as v1.0.0 after sign-off.
**Dev-only files to remove before first commit:** test.html, mobile-test.html, sample-verify.html.

## Session 1, part 6 - 22 Dec 2026 late (v0.9.0, fix list A-F built; NOT released)
**Isaac approved the combined fix list A-G** (from PWA Readiness, Use Case, Pre-Live audits + his requests). Built directly in the main session (delegated coders stall on his apps). Version now **0.9.0** (`js/config.js`, `sw.js` CACHE_NAME `event-planner-v0.9.0`) = release candidate; becomes 1.0.0 at release.

**Done (A-E):**
- A Data safety: import keeps the copy with the later `updatedAt` (older incoming counted as `older`, toast says "kept as they were"); `normalise(input, {touch:false})` keeps imported updatedAt; unreadable stored records are kept aside and written back on every save (`unreadable` in store.js), corrupt JSON copied to `forje_events_v1_unreadable_<ts>` before any overwrite, startup toast if any; `isReadableDate()` rejects bad dates (also impossible ones like 2026-02-31); iPhone-installed Export never claims success (share sheet; cancelled/failed messages); event form warns before discarding typed changes (Cancel + Escape via `cancel` event).
- B iPhone/PWA: in the installed app Download buttons become "Save or share image/PDF"; PNG+PDF pre-built after each preview (`prepareFiles`) so share() runs inside the tap; opaque `icon-180.png` and `icon-maskable-192/512.png` (generated from icon-maskable.svg via headless Edge, verified opaque); manifest `id`, `lang`, `dir`, maskable PNGs, screenshot entries; `apple-mobile-web-app-title` "Events"; SW precache uses `cache: "reload"`, never caches test/sample pages, same-origin only; SW registration moved to the top of app.js with an "update ready, reopen" toast.
- C Functional: repeat dates computed from the original date (`nthOccurrence`, month-end clamp; 15 Node tests in C:\Temp\ep-dates-test.mjs pass); list re-renders when an event passes or midnight comes (`pastSignature` in tick); "awaiting reply" = Invited only everywhere (overview, summary stats now going/maybe/awaiting/tasks); "Open map" for non-Google links (`isGoogleMapsUrl`, `mapLinkLabel` in geo.js); summary truncation fixed; master-list full errors; theme follows OS live until the user picks; inline rename/edit for guests, to-dos and menu items (with note), Escape cancels.
- D Accessibility: toast moves into the open dialog (`toast()`/`releaseToast` in util.js; per-dialog close listeners because `close` doesn't bubble); `openModal()` remembers the opener and restores focus (fallbacks), phones focus the event heading, two-pane keeps focus on the card; focus rings drawn inside seg/tabs; `--field-border` tokens (3:1), caterer card on surface, count badge solid, static `--accent` #a95d0e, palette.js now checks against surface-2; field-level errors with aria-invalid on the event form and inline forms; settings sheet closes only on a backdrop tap (coordinates); menu is a plain disclosure (closes on focus-out); Home/End on tabs; skip-link target and preview focusable; "* Required" key; Date/Time stack under 480px; laptop detail pane scrolls; cards animate only when new; group headings h2; reduced-motion scroll; "Copy as text" summary (`summaryText` in render.js).
- E Requests: optional family members (name + phone, up to 20) in master entries, copied into event guests, shown under the family; accent colour visibly used (tab underline, stat top border, section headings with accent marker, chips, progress, countdown underline, + button ring, caterer card); fade transitions (`withTransition` with View Transitions API; dialogs fade in; reduced motion respected) per the new standing rule `.kiro/steering/view-transitions.md`.

**Verified:** desktop harness `test.html` = **132 PASS, 0 failing** (headless Edge with `--force-prefers-reduced-motion`), incl. ~50 new checks for A-E. All JS `node --check` OK.
**Open: phone harness `mobile-test.html` has 4 FAILs to investigate first next time:** "detail pane shown", "Settings button aria-expanded resets", "phone: opening an event focuses its heading", "focus back on the event's card". Likely cause: in that harness motion is ON, so `withTransition` runs its update asynchronously (View Transition) and the checks run too early; but this is NOT confirmed. Next step: rerun with longer waits / `await` transition, then fix any real bug (also check `aria-expanded` reset on sheet close). The screenshot showed the bottom bar, sheet, accent colours and phone layout looking right.

**Not started:** F (Countdown v1.2.5: keep unknown fields, merge on import by updatedAt, repeat-drift fix; local only, no push). G release: delete test.html, mobile-test.html, sample-verify.html; take the 3 manifest screenshots (files listed in manifest but NOT yet created: icons/screenshot-narrow-list.png, screenshot-narrow-detail.png, screenshot-wide.png); README, userguide.html, overview.html, CHANGELOG; bump to 1.0.0; Ideas.md -> Built; publishing guard; new repo isaacgera/EventPlanner + Pages. Then real-device checks (iPhone installed share/export/PDF, Android, offline, location prompt).

**Test gotchas:** headless Edge can't answer confirm() (stub it); a `<script>` string inside the inline test script breaks it; extract the test script and `node --check` it when the page stays at "running"; screenshot window over ~2200px tall can fail; use a fresh `--user-data-dir` + `?v=` each run. Run server with `python -m http.server 5510 -d "<app folder>"` (runner cwd fails on this synced-folder path).

## Session 2 - 23 Dec 2026 (phone-test investigation)
**Result: no app bug.** The 4 failing checks in `mobile-test.html` (detail pane shown, Settings aria-expanded reset, heading focus, focus back on the card) were artefacts of the harness. Polling them in headless virtual time showed 1.7-2.8 s delays and blank iframes (virtual time barely paints frames, and a view transition waits for a painted frame). A **real-time** run in Edge via the DevTools protocol (real mouse events, View Transitions on) passes everything: card tap opens detail in ~125 ms and a transition really ran; heading gets focus; tab switch ~60 ms; Events returns to the list (~27 ms) and focuses the card; rapid open-then-back ends on the list; Settings sheet opens, margin tap keeps it open, backdrop tap closes it, `aria-expanded` resets, focus returns to the Settings button; + opens New event and Cancel returns focus to +; no uncaught errors.
**One real-world note:** while a fade runs (about 0.2 s) the browser routes taps to the page root, so a tap fired within ~60 ms of another navigation can be ignored. Normal use is unaffected. Not changed.
**New tool (keep):** `Projects\scripts\edge-cdp\ep-cdp-lib.mjs` (launch Edge headless in real time, evaluate, real mouse clicks, device-size screenshots) and `ep-phone-real.mjs` (the phone test). Run: start `python -m http.server 5510 -d "<Event Planner folder>"`, then `node <path>\ep-phone-real.mjs`; results go to `C:\Temp\ep-real-out.txt`. Gotcha: don't launch `node` in the same tool block that writes the script (it starts before the file exists).
`mobile-test.html` is now redundant and goes with the other dev files at release.

## v0.9.1 - 23 Dec 2026 (title-bar buttons on phones)
**Requested by Isaac:** on the phone, show the light/dark toggle and the colours (palette) option at the top right of the title bar too; keep them in Settings as usual.
**Changed:** `css/styles.css` (phone media query now hides only `.menu-wrap` and `#btnNew`; tighter header spacing; title ellipsis; version pill and buttons never shrink). No JS or HTML change: the existing `#btnTheme` and `#btnPalette` are simply no longer hidden under 600px. Version 0.9.1 (`config.js`, `sw.js` CACHE_NAME `event-planner-v0.9.1`). Settings sheet unchanged (still has Colours and Light/Dark).
**Verified (real-time Edge, 38 checks, all pass):** both buttons visible, 44px+ targets, at the top right, with accessible names; tapping the theme button switches and remembers the mode, label follows, and the Settings sheet's Mode buttons agree; tapping Colours opens the palette dialog, choosing a palette recolours the app and closing returns focus to the Colours button; at 360px and 320px the title, version and buttons do not overlap and there is no sideways scroll; at 700px the full header (including "...") returns with no bottom bar; plus all earlier phone checks (open/back/tab/sheet/+).
**Test tool:** `Projects\scripts\edge-cdp\ep-phone-real.mjs` updated.

## v0.9.2 - 23 Dec 2026 (pagination, 10 events per page)
**Requested by Isaac** after comparing with Countdown: the sample data makes Upcoming 25-27 events long.
**Changed:** `js/app.js` (`PAGE_SIZE`, `state.page`, `listData()` returns `pageItems`/`pages`, `showPageOf()`, `renderPager()`, `page` click action, page reset on filter/search/occasion/grouping), `index.html` (static `<nav id="pager">`), `css/styles.css` (pager). Version 0.9.2, SW cache `event-planner-v0.9.2`. Spec: requirement 26 and design notes added.
**Verified (real-time Edge, 43 pagination checks, all pass):** 10 cards per page with the right "Page x of y" and range; Previous/Next by tap, Enter and Space; focus stays on the button; disabled Previous/Next are inert; last page shows the remainder; Past/search/occasion/grouping reset to page 1 and the pager hides for 10 or fewer results; grouped pages hold 10 events with whole-list counts and a repeated heading; phone pager targets are 88x44 with no overlap or sideways scroll and the list scrolls back to the top; deleting the only event on page 2 falls back to page 1; saving a new event jumps to the page that holds it (Page 3 of 3 with 26 events) with it selected. Plus the phone suite (35 checks) and the toast checks (8, real time) all pass.
**Desktop virtual-time harness (`test.html`):** 131 pass; the one failure ("toast moved back after the dialog closed") was only an 80 ms wait that was too short for the dialog's close event (about 190 ms in real time); wait lengthened and the same behaviour re-proved in real time.
**Test tools saved in `Projects\scripts\edge-cdp\`:** `ep-pager-real.mjs`, `ep-toast-real.mjs` (with `ep-phone-real.mjs`, `countdown-real.mjs`, `ep-cdp-lib.mjs`).

## v0.9.3 - 23 Dec 2026 (pager moved to the top + sort, like Countdown)
**Requested by Isaac:** make the pagination like Countdown's (top of the list) and add a sort option; he shared a screenshot of Countdown's "Nearest first v" + "‹ 1 / 3 ›" bar.
**Changed:** `index.html` (new `#listBar`: `#sortBy` + compact `#pager`; old bottom pager removed), `css/styles.css` (`.list-bar`, round 44px `.pager-btn`), `js/app.js` (`state.sort` stored as `ep_sort`, one comparator in `listData()`, `renderPager()` shows "n / N" with a screen-reader sentence, sort change handler, bar hidden under 2 events). Version 0.9.3, SW cache `event-planner-v0.9.3`. Spec: requirements 26 reworded, 27 added; design notes added.
**Sort choices (same as Countdown):** Nearest first, Furthest first, By name, By occasion. "Nearest" = earliest for Upcoming, most recent for Past. Remembered across reloads; resets to page 1; with grouping on, occasions stay together and the order applies inside each.
**Verified (real-time Edge, 60+ checks, all pass):** the bar sits between the filters and the first card, sort and pager on one row, fits one row at 390/360/320px (sort 208/186/146px wide, 44px tall); pager "1 / 3" with full sentence for screen readers; all earlier pagination checks (10 per page, Prev/Next by tap/Enter/Space, resets, grouping, delete-last-on-page, new event jumps to its page); sorting checked across ALL pages for Furthest, Nearest, By name (A to Z with numbers in order), By occasion, Past (both directions), Group + By name; sort remembered after reload; bar hidden for one result. The phone suite (35 checks) still passes.
**Test script:** `Projects\scripts\edge-cdp\ep-pager-real.mjs` updated.

## v0.9.4 - List controls in two rows
- Row 1: search (shortened) + occasion filter (`.cat-wrap`). Row 2: sort + compact "Group" toggle (accessible name "Group by occasion") + pager.
- Group toggle moved into `#listBar`, so it is hidden with it when fewer than 2 events are listed. Removed `.tool-row` CSS.
- Pager text min-width trimmed so everything fits one row at 360px and up; at 320px the pager wraps to a third row (accepted).
- Verified: real-Edge `ep-pager-real.mjs` all pass except the old 320px one-row check (now wraps by design). Version and cache bumped to 0.9.4.

## v0.9.5 - Summary page-break bug
- Bug: in the summary, text/kv/check captured the canvas context before `ensure()`. When a line overflowed to a new page, it was drawn on the PREVIOUS page at the new y (about 110), over the purple header ("Rakesh: venue and banquet contract" over the title).
- Fix: `text()`, `kv()` and `check()` in `js/render.js` now read `this.ctx` after `ensure()`. Version and cache bumped to 0.9.5. Not yet re-tested in a browser.

## v0.9.6 - Map QR code on the invitation
- Isaac: printed coordinates ("Map: 12.90100, 77.68700") are no use to an invitee. Replaced by a QR code ("Scan for directions") that opens Google Maps. The text invitation already carries the full Maps link.
- New `js/qr.js` (own QR encoder, byte mode, level M, versions 1 to 10, up to 213 bytes, no dependency); `render.js` `qrTarget()` + a `qr` block in all 3 styles; option "Show map QR code" (default on, only shown when the event has a location). A pasted link longer than 213 bytes falls back to a Maps search for the address/venue.
- Uses the existing link: coordinates, else the pasted map link, else a Maps search for address/venue.
- Verified by decoding with jsQR in real Edge: 20 payload sizes (5 to 213 bytes), all 3 styles, pasted link, long-link fallback, QR off. Not yet scanned by a phone camera.
- Event summary still prints "Map: coordinates" for the organiser (unchanged). `sw.js` caches `qr.js`; version 0.9.6.

## v0.9.7 - Links instead of coordinates everywhere
- Event form: field is now "Map link (Google Maps link)" with a Share, Copy link hint; no coordinates in the label or placeholder (coordinates typed in still parse).
- "Use my current location" now fills a Google Maps link instead of raw numbers; saved coordinate-only events show their link when edited (`mapFieldValue`).
- Event summary "Map" row prints the Maps link (was coordinates). `mapText` removed (unused). Not yet re-run in a browser.

## v1.0.0 - 29 Dec 2026 (release prep, NOT yet pushed)
- Version 1.0.0 (`config.js`, SW cache `event-planner-v1.0.0`). Deleted dev-only `test.html`, `mobile-test.html`, `sample-verify.html` (Isaac approved earlier).
- Created the 3 manifest screenshots in `icons/` (real Edge, sample data): narrow list and narrow detail 780x1688, wide 1440x900.
- Wrote README.md, CHANGELOG.md, userguide.html, overview.html (replaced the scaffold stubs). Branding footer on both HTML docs.
- Publishing scan (employer and personal identifiers, internal hosts, local paths) over the whole folder: clean after genericising 5 wording hits in SESSION-LOG, SPEC-requirements and SPEC-tasks.
- Still to do: Isaac's go to create `isaacgera/EventPlanner` and push; verify the live Pages site; set Ideas.md row to Built; real-device checks on the live URL (installed iPhone share/PDF, Android, offline, location prompt).

## v1.0.0 SHIPPED - 29 Dec 2026
- Pushed commit `629fef1` to `isaacgera/EventPlanner` (main); GitHub Pages live at https://isaacgera.github.io/EventPlanner/.
- Live check in real Edge: title and v1.0.0 shown; service worker active with cache `event-planner-v1.0.0`; manifest (id `./`), 3 icons, 3 screenshots, `js/qr.js`, user guide, overview, sample data all return 200; importing the sample data adds 50 and the list shows 10 cards.
- Ideas.md row set to `Built (Event Planner v1.0.0)` locally (public backlog repo not pushed; needs Isaac's go).
- Still open: real-device checks on the live URL (installed iPhone: share/save image and PDF, Add to Home Screen; Android install; offline; location prompt; scanning the invitation QR with a phone), Countdown v1.2.5 phone re-test, `SPEC-requirements.md`/`SPEC-design.md` notes for v0.9.4 to v0.9.7.

## Wrap-up - 29 Dec 2026
- Docs synced: SPEC-requirements (status Built v1.0.0; items 28 to 31 and "Not yet verified"), SPEC-design (v0.9.4 to v1.0.0 notes), SPEC-tasks (Next list refreshed). Sample data on the live site: open `load-sample-data.html` on the same site, then Load (merge); Remove deletes only sample records.
- Local, not yet pushed: these doc edits (commit after `629fef1`) and the Ideas.md Built flip.
- Next session: real-device checks on the live URL, same-origin check with Countdown, push the docs commit and the backlog (each needs Isaac's go).

## Final wrap-up - 29 Dec 2026
- Isaac completed the phone checks on the live app (including loading the sample data). Real-device verification is done.
- Still to test later: Countdown to Event Planner sync on `isaacgera.github.io` (same browser, not the installed app): (1) an event added in Countdown shows in Event Planner; (2) guest, to-do, menu and venue added in Event Planner survive an edit in Countdown 1.2.5; (3) importing an older backup does not overwrite a newer event; (4) monthly repeat on the 31st does not drift.
- Local, not yet pushed: docs commit after `629fef1` and the Ideas.md Built flip (each needs Isaac's go).

## 30 Dec 2026 - v1.1 prototype (update prompt + manage events), NOT released
- Isaac's requests: (1) a "new version available" prompt with Update now / Later; (2) bulk delete or reset of events across Event Planner and Countdown Timer. Choices: both apps; tick-and-delete plus "select past" plus delete all; prototype first.
- Built in `prototypes/v1.1/` (own port 5511, so its storage is separate from the live app; `prototypes/` is git-ignored). Details and the port-to-live checklist are in `prototypes/README.md`.
- Update prompt: `js/updates.js`, service worker message `SKIP_WAITING`, no change to the "never swap mid-session" rule; Update now is refused while a dialog is open; update checks on return to the app and hourly.
- Manage events: `js/admin.js`; guarded wipe (backup saved and read back, or download plus tick box; then type DELETE; cancel anywhere changes nothing); also "Delete master lists"; shared-with-Countdown warning in the text.
- Verified in real Edge: 38 of 38 admin checks; update flow 14 of 15 (the last check raced the reload). Phone layout reviewed from screenshots.
- Not done: port to the live app (1.1.0), docs for the new features (userguide, SPEC), real-device checks, and the cross-app tests (needs both ported).

## v1.1.0 SHIPPED - 30 Dec 2026
- Pushed commit `12a5c2a` to `isaacgera/EventPlanner` (main). Live check: Pages serves `sw.js` with `event-planner-v1.1.0`, the page shows v1.1.0, `js/admin.js` returns 200 and Manage events is present.
- Still to do: Isaac's live check on his phone and laptop (Update now / Later bar appears on a device that still has 1.0.0 installed; Manage events guard; delete crossing over to Countdown).

## 31 Dec 2026 - v1.2 prototype (bottom-bar marker, Events = Home, Add/Edit and Settings as pages on phones), NOT released
- Isaac's request after asking what the Events button did: add a "you are here" marker, make Events do more (clear search/filters, Upcoming, page 1, scroll to top, close an open event, return Home), and open Add/Edit event and Settings as pages instead of pop-ups. Agreed: A = Add/Edit and Settings, B = phone only, C = Settings page with the same items. Quick Spec = requirements 35 to 38.
- Built in `prototypes/v1.2/` (own port 5512). Details and the port checklist are in `prototypes/README.md`.
- Verified in real Edge: `ep-pages-real.mjs` 51 of 51; admin 38 of 38 (unchanged behaviour); toast 8 of 8; pager all but the known 320px one-row check; the older phone test fails only on checks tied to the replaced bottom sheet (backdrop tap, aria-expanded via sheet close) and the old "Events returns focus to the card".
- Not done: Isaac's try-out of the prototype, port to live (1.2.0), docs for the live app (user guide, CHANGELOG), real-device check of the Back button on iPhone and Android.

## v1.2.0 - 31 Dec 2026 (ported from prototype, release)
- Ported `prototypes/v1.2/` to the live files: `js/app.js`, `js/util.js`, `js/updates.js`, `index.html`, `css/styles.css`; version 1.2.0 in `js/config.js`, cache `event-planner-v1.2.0` in `sw.js`. Before copying, a byte compare showed only those seven files differed between live and prototype, so nothing else was overwritten.
- Docs updated: userguide (Getting around rewritten for the marker, Events = Home, pages and Back; Adding an event), README, overview, CHANGELOG 1.2.0, SPEC-requirements (status, note that items 24 and 25 are superseded on phones, items 35 to 38), SPEC-design (v1.2.0 notes), SPEC-tasks, prototypes README (git-ignored).
- Verified on the LIVE files in real Edge: pages 51 of 51, admin 38 of 38, update flow 15 of 15, toast 8 of 8 (pager run last, see below).
- Publishing scan over the folder (employer and personal identifiers, internal hosts, local paths): clean.
- Findings worth remembering: a non-modal `<dialog>` plus `history.pushState` gives native Back-button behaviour for free, but the history entry must be removed before the next navigation starts (`closePage(dlg, then)`); toasts and the "another dialog took over" check must ignore page-mode dialogs; chained node test runs can hang after one finishes, so run them in separate processes.
- Still to do: Isaac's check on real phones (Back button, swipe back on iPhone, page layout with the keyboard open, Events reset), then the phone update path (devices on 1.1.0 should show the Update now / Later bar).

## v1.2.0 SHIPPED - 31 Dec 2026
- Pushed commit `a5a2e1b` (15 files) to `isaacgera/EventPlanner` (main). Public backlog `Ideas.md` row set to `Built (Event Planner v1.2.0)` and pushed (`67a4b4f`, one-line diff, no work or employer details).
- Regression on the live files before the push: pages 51/51, admin 38/38, update flow 15/15, toast 8/8, pager all except the known 320px one-row check (by design since 0.9.4).
- Live site check: Pages serves `sw.js` with `event-planner-v1.2.0` (fetched from a page in headless Edge), and the published CHANGELOG and user guide show 1.2.0. A full headless click-through of the live site was not possible afterwards: the corporate web filter showed its "Internet Security" interstitial to the fresh test browser profile. The same click-through passed 51/51 against the identical files served locally.
- Open: Isaac's real-phone check (Back button and swipe-back, keyboard open on the Add page, Events reset, Settings items); phones on 1.1.0 should offer the Update now / Later bar.

## v1.2.0 real-phone check - 31 Dec 2026
- Isaac checked 1.2.0 on his phone and all six checks passed: the Update now / Later bar appeared and the update worked; Back button and swipe-back close the Add and Settings pages; Events with typed text asks first; the Add form is usable with the keyboard open; the "you are here" marker is correct; Events resets the view and keeps Sort.
- First real-device confirmation of the update bar (1.1.0 and later).
