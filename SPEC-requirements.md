# Event Planner - Requirements

- **Category:** Home | **Tier:** Medium | **Mode:** Quick Spec | **Status:** Built (v1.2.0, live on GitHub Pages)
- **Build flags agreed 22 Dec 2026:** rigour Medium; vanilla HTML/CSS/ES modules, no build step; mobile-first installable PWA that also works on tablet and laptop; GitHub Pages + Live Server; MIT licence; local-first, no server, no external dependencies.

## Summary
Plan an occasion in one place: details, guests and RSVPs, a to-do and shopping list, a menu, and a countdown. Builds on Countdown Timer's shared event record (`forje_events_v1`, `forje-events` envelope) by adding optional fields, not by forking it.

## Requirements (v1)
1. **Events.** Create, edit, delete. Fields: name, date, optional time, occasion (category), venue, address, short note (140, shared with Countdown), plan (free text, 2000).
2. **List.** Upcoming and Past views with counts, search, nearest-first (Past most recent first). Card shows date, venue, countdown label, going count, tasks done.
3. **Detail.** Live countdown (days, hours, minutes; all-day events show days), summary stats, facts, plan.
4. **Guests.** Name, party size (1-50), RSVP (Invited, Going, Maybe, Can't come); headcount summary; change RSVP; remove.
5. **To-do and Buy.** Items typed To do or To buy, tick off, progress bar, remove.
6. **Menu.** Dish or drink, course (Starter, Main, Side, Dessert, Drinks, Other), optional note; grouped by course.
7. **Countdown interop.** Events created in Countdown appear here with no migration. Fields Event Planner adds are never dropped by Event Planner's own edits or imports.
8. **Backup.** Export and Import in the `forje-events` envelope; import merges by id, validates, rejects unknown files, skips bad records, caps file size (5 MB) and list lengths.
9. **Layout.** Phone: one pane at a time with Back (including browser back). From 900px: list left, detail right.
10. **Theme and a11y.** Light/dark (follows OS, manual toggle persists), keyboard access, tab roles with arrow keys, labelled controls, 44px targets, visible focus, reduced-motion support.
11. **PWA.** Installable, offline after first load, update applies on next open.

## Out of scope for v1 (v1.1+)
Budget and costs, food order quantities and shopping totals, guest contact details, reminders/notifications, recurring-event editing UI (repeat fields are preserved and shown), merged "all events" view.

## Data and privacy
Local-first. Data stays in `localStorage` on the device. Nothing is sent anywhere. No analytics.

## Known cross-app risk
Countdown's `EventStore.normalise()` rebuilds records from a fixed field list, so editing or importing in Countdown **drops** Event Planner fields. Fix in Countdown (preserve unknown fields) before relying on both apps against the same data. See SPEC-tasks.

## v0.2.0 additions (22 Dec 2026)
12. **Occasion grouping.** Optional "Group by occasion" toggle (remembered), filter by occasion, and user-defined occasions ("+ New occasion...", remembered on the device).
13. **Repeat.** Does not repeat, every day, week, month, year, or custom "every N day(s)/week(s)/month(s)/year(s)" (1-999). Daily is stored as custom 1 day. Repeating events never move to Past.
14. **Personalise.** Eight two-colour palettes (main + accent) plus a custom pair; adjusted automatically for readable contrast in light and dark. Saved on the device and applied before first paint.
15. **Host details.** Host name, phone, email, up to 5 co-hosts (name + phone), optional "reply by" date. Shown on the overview with tap-to-call and mailto links.
16. **Venue map.** One field accepting a Google Maps link or "latitude, longitude"; coordinates are extracted when the link contains them; "Use my current location" button; "Open in Google Maps" link. No API key, no network calls.
17. **Invitation.** Generated in the app from the event: Classic, Festive or Minimal style, optional personal message, optional host contact. Output: share sheet (picture), PNG, PDF (A4), copy as text. One invitation for everyone (per-guest names are a later option).
18. **Event summary.** A4 report for the host: details, hosts, stats, plan, guests with RSVPs, to-do and buy lists, menu; choose sections; multi-page; PNG (stacked) or PDF; shared as PDF. Reminder shown that it lists guest names.

## Still out of scope
Budget and costs, per-guest personalised invitations, reminders/notifications, merged all-events view, selectable text in PDFs.

## v0.3.0 additions (22 Dec 2026)
19. **Master guest list.** Device-level list of families or households: name, adults (0-50), kids (0-50), optional phone and group. Add, edit, delete from the menu ("Master lists") or the Guests tab. Shows entries, adults, kids and total people.
20. **Pick guests per event.** "Pick from master list" opens a searchable checklist; ticking adds, unticking removes; a live total shows entries, adults, kids and people (and the event total including hand-added guests). The event keeps its own copy; adults and kids can be adjusted for that event without changing the master.
21. **Guest counts.** Every guest has adults and kids; the Guests tab shows total people, adults and kids, plus going/maybe/awaiting/declined in people.
22. **Caterers.** Device-level caterer list (name, contact number, note). Per event: shortlist up to 10 (from saved, or new and saved), choose one, clear the choice. The chosen caterer shows on the Menu tab and Overview with tap-to-call, and on the summary along with the other options.
23. **Backup.** Export includes the master lists; import merges them by id.

## v0.4.0 additions (22 Dec 2026)
24. **Phone navigation (under 600px).** Fixed bottom bar: **Events** (default; shows the list with Upcoming/Past; from inside an event it returns to the list), **Add** (raised + button, opens New event), **Settings** (bottom sheet). On phones the title bar shows only the **Light/Dark** and **Colours** buttons at the top right (v0.9.1); the "..." menu and "+ New event" are hidden (their actions are in the bottom bar and Settings). Tablets and laptops keep the full header.
25. **Settings sheet.** Data: Export backup, Import backup. Personalise: Colours (palette dialog), Mode (Light/Dark). Lists: Master lists. App: About (shows version). Closes on Close, backdrop tap or Escape.

## v0.9.2 addition (23 Dec 2026)
26. **Pagination (10 events per page).** The event list shows 10 events per page, as in Countdown. A compact pager ("‹ 2 / 3 ›", with the full "Page 2 of 3, events 11 to 20 of 27" read out by screen readers) sits at the top of the list, to the right of the sort control, as in Countdown (v0.9.3); it appears only when there is more than one page. Any change to what the list shows (Upcoming/Past, search, occasion filter, Group by occasion) returns to page 1. Saving or opening an event jumps to the page that holds it. Deleting the last event on the last page falls back to the previous page (never an empty page). With grouping on, 10 events (not headings) make a page, group counts are totals for the whole list, and a group that continues onto the next page repeats its heading. Buttons are 44px, keyboard operable, and use `aria-disabled` so focus is not lost at the first/last page; paging scrolls the list back into view and uses the standard fade.

## v0.9.3 addition (23 Dec 2026)
27. **Sort.** A sort control above the list (left of the pager) with the same choices as Countdown: **Nearest first** (default: earliest date for Upcoming, most recent for Past), **Furthest first**, **By name** (A to Z, case-insensitive, numbers in order), **By occasion** (A to Z, then by date). It sorts the whole list, not just the page, returns to page 1, keeps the open event, and the choice is remembered on the device. With Group by occasion on, occasions stay together and the chosen order applies inside each group. The sort/pager bar is shown only when two or more events are listed; the buttons keep 44px targets and fit one row down to 320px wide.

## v0.9.4 to v1.0.0 additions (29 Dec 2026)
28. **List controls in two rows.** Row 1: search and the occasion filter. Row 2: sort, a compact "Group" checkbox (accessible name "Group by occasion") and the pager. Row 2 is hidden when fewer than two events are listed. At about 320px wide the pager may wrap to a third row.
29. **Summary page breaks.** Text that runs past the bottom of a page continues on the next page without drawing over the previous page (fixed in v0.9.5; affected long plan text, Details rows and to-do items).
30. **Map link and invitation QR code.** Locations are entered and shown as a Google Maps link, never as raw coordinates (form field "Map link", "Use my current location" fills a link, the summary prints the link). The invitation shows a "Scan for directions" QR code for the venue link (coordinates, else the pasted link, else a Maps search for the address or venue). Option "Show map QR code" (on by default; offered only when the event has a location). Typed "latitude, longitude" is still accepted and converted. The text invitation already includes the full link.
31. **Release.** v1.0.0: user guide, overview, README, CHANGELOG, three install screenshots; published to `isaacgera/EventPlanner` with GitHub Pages.

## Verification status
Real-device checks on the live URL were completed by Isaac on 29 Dec 2026. Still to test: the Countdown to Event Planner sync (same browser, `isaacgera.github.io`).

## v1.1.0 additions (30 Dec 2026)
32. **New version prompt.** When a new version is waiting, a bar offers **Update now** or **Later**. The service worker never takes over by itself; Update now asks it to (`SKIP_WAITING`) and reloads once it has (4 s fallback). Update now is refused while a dialog is open. Later hides the bar until the next visit. The app checks for updates on return to the foreground and hourly.
33. **Manage events.** From the ... menu (phone: Settings sheet). A searchable list of all events with tick boxes, **Select all shown**, **Select past events**, **Clear**, and **Delete N selected...**. Selecting everything resets the list.
34. **Guarded wipe.** Every bulk delete (events, and master lists) needs: (1) a backup of all events and master lists that is really saved (the browser's Save dialog, written and read back; if unavailable, a download or share plus an "I have checked the backup file is saved" tick), then (2) the typed word DELETE (exact, upper case). Cancelling or closing at any step changes nothing. Events are shared with Countdown Timer, so the dialogs say that deletion removes them there too. Unreadable records set aside by the store are never removed by this action.

## v1.2.0 additions (Quick Spec, 31 Dec 2026, released)
Items 24 and 25 above describe the 1.0 and 1.1 phone behaviour. From 1.2.0, items 35 to 38 replace the parts about the Events button, the Add form and the Settings bottom sheet on phones: Settings is no longer a bottom sheet (no backdrop tap or Close button) but a page, and Events always goes home.

Agreed with Isaac: A = Add/Edit event and Settings become pages; B = phone only (under 600px), wide screens keep their pop-ups; C = Settings stays a simple page with the same items as today.

35. **"You are here" marker.** The bottom bar marks the current screen: coloured label, slightly larger icon, a small bar under the label and `aria-current="page"`. Home = Events, the Add page = Add, the Settings page = Settings.
36. **Events returns Home and resets the view.** Tapping Events closes any open page and goes Home. It also clears the search and occasion filter, switches to Upcoming, goes to page 1, closes an open event and scrolls to the top. It keeps the sort and Group choices. A half-filled Add form asks "Discard the changes?" first.
37. **Add/Edit event and Settings open as pages (phone only).** Each fills the screen between the title bar and the bottom bar, which stays visible and usable. The phone's Back button or swipe closes the page (with the same discard question if the form has changes); after saving, the new event opens as before and Back returns to the list. Pop-ups that remain pop-ups on purpose: invitation, summary, guest picker, master lists, manage events, colours, About and the backup/DELETE guard.
38. **Wide screens unchanged.** From 600px up, Add/Edit and Settings behave exactly as in 1.1.0.
