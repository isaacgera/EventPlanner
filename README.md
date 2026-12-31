# Event Planner

Plan an occasion from start to finish: countdown, venue, guests, to-dos and shopping, menu and caterers. Then send an invitation (with a scan-for-directions QR code) and share a one-page summary.

Mobile-first, installable, works offline. Your data stays on your device: no account, no server, no tracking.

**Live:** https://isaacgera.github.io/EventPlanner/

## Features

- Upcoming and Past lists with search, occasion filter, sort, grouping and paging (10 per page)
- Repeating events: every N days, weeks, months or years
- Host and co-hosts, reply-by date
- Venue with a Google Maps link, "Open in Google Maps" and a map QR code on the invitation
- Guests by family (adults, kids, optional member names, phone), RSVP totals, reusable master list
- To-do and Buy checklists, menu by course, caterers with tap-to-call
- Invitation in three styles with a personal message: share, image, PDF or copy text
- Event summary (plan, guests, tasks, menu) as image, PDF or text
- Light and dark themes, two-colour palettes or your own
- Backup and restore (JSON, merges by newest copy); same event format as Countdown Timer
- Manage events: tick and delete several at once, select past events, delete all, or empty the master lists, behind a saved-backup check and a typed confirmation
- "New version available" prompt with Update now / Later
- Phone navigation: a bottom bar that marks where you are, Events as a "home" button that resets the view, and Add/Edit event and Settings as full pages that the phone's Back button closes
- Installable PWA (Chrome, Edge, Android, iPhone "Add to Home Screen"), works offline

## Run it locally

No build step. Serve the folder over HTTP (a service worker does not run from `file://`):

```
python -m http.server 5510
```

Then open http://localhost:5510/.

## Sample data

`sample-data.json` holds 50 made-up events. Open `load-sample-data.html` to load it, or use Import in the app. Importing merges and does not wipe existing events.

## Project layout

```
index.html            app shell
css/styles.css        design tokens, layout, themes
js/app.js             UI and event handling
js/store.js           storage, import/export, validation
js/render.js          invitation and summary drawn on canvas
js/qr.js              small QR code encoder (no dependency)
js/pdf.js             small PDF writer
js/admin.js           manage events and the guarded delete
js/updates.js         "new version available" prompt
js/dates.js, geo.js, master.js, palette.js, util.js, config.js
sw.js, manifest.webmanifest, icons/
userguide.html, overview.html
SPEC-*.md, SESSION-LOG.md, CHANGELOG.md
```

## Documents

- [User guide](userguide.html)
- [Overview](overview.html)
- [Changelog](CHANGELOG.md)

## Licence

MIT. See [LICENSE](LICENSE).

Powered by Forjé. &copy; 2026 Isaac A Gera.
