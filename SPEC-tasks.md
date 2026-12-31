# Event Planner - Tasks

## v0.1.0 (22 Dec 2026)
- [x] Requirements, flags and licence (MIT) agreed
- [x] Scaffold folder, Ideas.md row re-tiered to Medium, status In Progress
- [x] Store (preserve unknown fields, merge import, sanitise lists)
- [x] Dates module lifted from Countdown + whenLabel
- [x] Events: create, edit, delete; list with Upcoming/Past, search
- [x] Detail: countdown, stats, facts, plan
- [x] Guests, To-do and Buy, Menu
- [x] Export/Import (envelope, merge, validation)
- [x] Light/dark theme, two-pane layout, phone back navigation
- [x] PWA: manifest, service worker, SVG + PNG icons, MIT LICENSE
- [x] Automated check in headless Edge over a local server: 20 checks pass (render, escaping, guests/tasks/menu, import merge, hostile input, edit, delete)

## v0.2.0 (22 Dec 2026)
- [x] Occasion grouping, filter, custom occasions
- [x] Repeat (daily/weekly/monthly/yearly/custom N)
- [x] Two-colour palettes + custom picker, contrast-corrected, no flash on load
- [x] Host, co-hosts, reply-by date
- [x] Venue map (link or coordinates), Open in Google Maps, use my location
- [x] Invitation (3 styles, message, share/PNG/PDF/copy text), auto-fit for long text
- [x] Event summary (section picker, multi-page, PNG/PDF/share)
- [x] 41 automated checks pass in headless Edge; phone-width (390px) screenshots reviewed: list, detail, form, invitation dialog
- [ ] Not yet verified: real-device share sheet (Android, installed iPhone), PDF opened in a real viewer on a phone, geolocation prompt, service-worker offline, light theme by eye

## v0.3.0 (22 Dec 2026)
- [x] Master guest list (families: adults, kids, phone, group) with add/edit/delete
- [x] Picker per event with search, select all/clear, live totals
- [x] Adults/kids per guest, per-event adjust, totals on Guests tab and summary
- [x] Caterers: saved list, per-event shortlist, choose one, tap-to-call, on overview and summary
- [x] Master lists in export/import (merge by id)
- [x] 78 automated checks pass; phone-width screenshots reviewed

## v0.4.0 (22 Dec 2026)
- [x] Phone bottom bar (Events, Add, Settings) and Settings sheet
- [x] 8 phone checks + 78 desktop checks pass; screenshots reviewed

## v0.9.0 release candidate (22 Dec 2026) - approved fix list A-G
- [x] A Data safety (import newer-wins, keep unreadable records, date validation, honest iPhone export, unsaved-changes warning)
- [x] B iPhone/PWA (Save or share, pre-built files, opaque/maskable icons, manifest id/lang, SW reload-cache + update toast, registration first)
- [x] C Functional (repeat drift, auto-move to Past, awaiting definition, Open map label, truncation, list-full errors, OS theme, inline edit)
- [x] D Accessibility (toast in dialogs, focus restore, rings, contrast tokens, field errors, sheet backdrop, menu, keys, skip link, stacking, scroll pane, animations, summary text)
- [x] E Requests (family members, visible accent, fade transitions)
- [x] Desktop harness 132/132 PASS
- [x] The 4 phone FAILs investigated (23 Dec): NOT app bugs. Headless Edge's virtual-time mode barely paints, so fades look stalled and iframes render blank; and taps within ~60 ms of a fade can be swallowed by the browser. A real-time Edge DevTools test (real mouse events, fades on) passes all 22 checks. Tool saved at `Projects\scripts\edge-cdp\` (ep-cdp-lib.mjs + ep-phone-real.mjs; also reusable for the release screenshots).
- [x] F Countdown v1.2.5 built and tested (23 Dec): keeps unknown fields, merges import by updatedAt, repeat-drift fix; 16/16 real-Edge checks pass. SHIPPED 23 Dec 2026: committed `77582a7` and pushed to `isaacgera/CountdownTimer` (main); Ideas.md row set to Built v1.2.5 locally (backlog repo not pushed). Still to do: phone re-test after Pages updates.
- [x] G Release prep (29 Dec 2026): dev files deleted; 3 manifest screenshots created; README, userguide.html, overview.html, CHANGELOG written; version 1.0.0; publishing scan clean (no employer or personal identifiers; SESSION-LOG wording genericised)
- [x] G Release publish (29 Dec 2026): `isaacgera/EventPlanner` pushed (629fef1), Pages live, verified; Ideas.md set to Built (Event Planner v1.0.0). Note: the SESSION-LOG and SPEC-tasks edits made after this commit are local until the next push.
- [x] v0.9.4 two-row list controls; v0.9.5 summary page-break fix; v0.9.6 invitation map QR code; v0.9.7 map links instead of coordinates
- [x] v0.9.1 title-bar light/dark + colours buttons on phones; v0.9.2 pagination (10 per page): built and tested in real Edge (23 Dec)
- [ ] Real-device checks (installed iPhone share/export/PDF, Android, offline, location prompt)

## Next (after v1.0.0)
- [x] Real-device checks on the live URL done by Isaac (29 Dec 2026), including sample data
- [ ] Countdown to Event Planner sync test on `isaacgera.github.io`, same browser (events show in both; planner data survives a Countdown 1.2.5 edit; older import does not overwrite newer; monthly repeat on the 31st does not drift)
- [ ] Push the docs-only commit (SESSION-LOG, SPEC-requirements, SPEC-design, SPEC-tasks updated after `629fef1`)
- [ ] Push the public Ideas.md backlog repo (needs Isaac's go)
- [x] Done earlier: Countdown fix (v1.2.5), Pre-Live, PWA Readiness and Use Case audits, test.html removal, repo and Pages, Ideas.md flip

## v1.1 ideas
Budget and costs, shopping totals and food quantities, reminders, merged all-events view, repeat editing in the form.

## v1.1.0 (ported 30 Dec 2026, not yet pushed)
- [x] Prototype `prototypes/v1.1/`: update prompt (Update now / Later) and Manage events (tick-and-delete, select past, delete all, delete master lists) with the guarded wipe; Isaac approved
- [x] Ported to live as 1.1.0 (version, cache name `event-planner-v1.1.0`); requirements 32 to 34, design notes, user guide, README, overview, CHANGELOG updated
- [x] Regression run on the live files: admin checks 38/38
- [ ] Publishing scan, commit and push (needs Isaac's go), then Pages check
- [ ] Port Countdown 1.3.0 at the same time, then test the cross-app delete and the update prompt on the live sites (the installed 1.0.0 apps will show the old "close and reopen" note once, then 1.1.0 uses the new bar)

## v1.2.0 (31 Dec 2026)
- [x] Quick Spec agreed with Isaac (requirements 35 to 38)
- [x] Prototype `prototypes/v1.2/`; 51 of 51 page tests pass in real Edge; Isaac signed off
- [x] Ported to live as 1.2.0 (version, cache name `event-planner-v1.2.0`); user guide, README, overview, CHANGELOG, requirements and design notes updated
- [x] Regression run on the live files, publishing scan, commit and push (`a5a2e1b`), Pages serving 1.2.0
- [ ] Real-device check of the Back button and pages on iPhone and Android (Isaac)

## After v1.2.0
- [ ] Isaac: real-phone check of 1.2.0 (Back button and swipe-back, keyboard open on the Add page, Events reset, Settings items); devices on 1.1.0 should show the Update now / Later bar
- [ ] Later idea: if a phone is rotated to a wide landscape with a page open, convert the page back to a pop-up
