# Changelog

## 1.2.0 (December 2026)

Phone navigation (screens under 600px wide; laptops and tablets are unchanged):

- The bottom bar now shows where you are: the current tab's label is bold with a small bar under it, and screen readers hear "current page".
- Events takes you home. It closes any open page, clears the search and occasion filter, switches to Upcoming, shows page 1, closes an open event and scrolls to the top. Sort and Group are kept. A form with unsaved typing asks before it is discarded.
- Add/Edit event and Settings open as full pages instead of pop-ups, with the bottom bar still visible. The phone's Back button or swipe closes the page (asking first if the form has changes). After saving, the new event opens as before.
- Cancel and Save stay pinned above the bottom bar on the Add page, clear of the raised + button.
- Other dialogs (invitation, summary, guest picker, Master lists, Manage events, Colours, About, the backup/DELETE check) are still pop-ups, and closing one returns you to the page you were on.

## 1.1.0 (December 2026)

- New "A new version is available" bar with Update now and Later. New versions no longer wait silently for the app to be reopened. Update now is refused while a form or dialog is open.
- Manage events: tick and delete several events, select all past events, or delete everything; also Delete master lists. Every wipe needs a backup that is really saved (Save dialog, checked by reading it back, or a download plus a confirmation tick) and the word DELETE typed. Cancelling changes nothing.
- The app checks for new versions when you return to it and once an hour.

## 1.0.0 (December 2026)

First release.

- Events with countdown, repeat, occasions, venue, host and co-hosts, notes and plan
- Upcoming and Past lists with search, filter, sort, grouping and paging
- Guests by family with adults and kids, RSVP totals and a master list
- To-do and Buy checklists, menu by course, caterers
- Invitation (three styles, personal message, map QR code) and event summary, as image, PDF or text
- Light and dark themes, two-colour palettes and a custom picker
- Backup and restore that merges by newest copy; shared format with Countdown Timer
- Installable PWA with offline support and an update prompt

Changes since the 0.9 release candidate:

- 0.9.7: map links replace coordinates in the form, summary and "use my location"
- 0.9.6: map QR code on the invitation (own QR encoder, no library)
- 0.9.5: fixed summary text that overflowed a page being drawn over the previous page's header
- 0.9.4: list controls tightened from three rows to two
- 0.9.3: sort and page controls above the list
- 0.9.2: 10 events per page
- 0.9.1: theme and colour buttons in the phone title bar
- 0.9.0: data-safety, iPhone/PWA, accessibility and functional fixes from the pre-release audits
