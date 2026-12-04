# Progress log

Running record of what is built, what is verified, and what is not. Update this
at the end of each work session — it is the thing that makes a sprint review
easy to write.

**Last updated:** 2026-12-04 — the issue warns of items whose place on a revised sheet is unchecked, comment threads in the issued PDF and the report, 44 px targets on a touch screen
**Stack:** React 19 + pdf.js + pdf-lib, plain JavaScript, Vite · Go + pgx · PostgreSQL 17 · AWS (S3, RDS) planned
**Codebase:** 314 source files, ~34,900 lines (app and server)

---

## Status by capability

| Capability | Status | Verified how |
|---|---|---|
| Render an uploaded PDF (SCRUM-18) | **Done** | 153-page set opened by hand |
| Markups survive zoom / pan (SCRUM-19) | **Done** | Automated invariant run + manual 153-page test |
| Survive page reload | **Done** | localStorage round-trip after F5 |
| Survive rotation | **Done** | viewBox swap + geometry check at 0/90/180/270 |
| Six markup types (pin, box, cloud, arrow, ink, text) | **Done** | All drawn, round-trip verified |
| Colour + stroke weight | **Done** | Any colour — hue disc, brightness, hex, eyedropper, punch and recent colours — and 4 weights; a selected markup is recoloured or reweighted, undoably (`verify -- colour`, `verify -- restyle`) |
| Live drag preview | **Done** | Draft renders through the same marker component |
| **Undo / redo** | **Done** | Add, move, edit, delete, clear — all reversible |
| **Select + drag to reposition** | **Done** | `(200,642) → (350,532)`, undo restores exactly |
| **Issued markups become read-only** | **Done** | `npm run verify:sealing` (10/10) + browser: 6 pins locked, survived reload; the notice names the issue date and who issued it (`verify -- seal-dates`) |
| **Confirmation before closing an item** | **Done** | Dialog shown; status stays Open until confirmed |
| **Confirmation before issuing a flattened PDF** | **Done** | "6 markups on 1 sheet will become permanent"; names items still flagged *Sheet revised* first, while there is time to check them (K-5, `verify -- cautions`, `issue-cautions.spec.js`) |
| **Roles per project** (admin · power collaborator · collaborator) | **Done** | Browser hides what a role cannot do; the server refuses it (`access.go`). `go test` role matrix, cross-project attacks; `verify -- accounts` |
| **A pin must have a description** | **Done** | Prompted at placement; `npm run verify` (16/16) incl. whitespace and repair paths |
| **Unfinished items surfaced** | **Done** | Marked on sheet + panel; export confirmation names the count |
| **Who changed what, and when** | **Done** | Change log per annotation; shown in the panel |
| **Sign-in, sign-up, sessions** | **Done** | PBKDF2 passwords, HttpOnly session cookies, rate limits, CSRF header; real names in every change and export. `go test` + browser end to end |
| **Photos — camera and upload** | **Done** | Placed, stored, survived reload, embedded in the export as a real JPEG |
| **Photo anchoring** | **Done** | Stored point identical through rotate + zoom; round-trip exact |
| **Touch targets** | **Done** | On a touch screen every control is at least 44 px and a pin answers to a tap within 44 px at any zoom; a mouse keeps the compact layout. `touch-targets.spec.js` on a touch-emulated iPad — a real iPad is still to do |
| **Interface** | **Done** | Sky blue and white; a header with Home, the project menu and where you are; a rail of sections (a tab bar on a phone); tools in a dock over the sheet. Browser at 390, 1024 and 1440px |
| **Punch list report** | **Done** | A PDF anyone on the project can make, locking nothing: cover with totals, the list, a page per item with its place on the drawing and its photos (`verify -- report`, `shell-and-report.spec.js`) |
| **Resize photos, text and shapes** | **Done** | `scaledBy` capability; exactly reversible; 4 domain checks |
| **Text fields never lose an edit** | **Fixed** | Commit on blur OR unmount, carrying the right annotation |
| **Edit pin description + status** | **Done** | Persisted and undoable |
| **Delete a markup** | **Done** | Undoable; panel closes; selection cleared |
| Keyboard: Ctrl/Cmd+Z, Shift+Z, Delete, Esc | **Done** | Bound in SheetViewer, ignored while typing |
| **Export to native PDF annotations** | **Done** | Structural inspection of the exported file |
| Original drawing left unmodified | **Done** | Content-stream SHA identical before/after |
| Pre-existing PDF annotations preserved | **Done** | Source had 2, export had 8, 6 added |
| Unicode in descriptions | **Done** | é, —, Ø, curly quotes survive the round trip |
| **Show comments already in the PDF** | **Done** | 2 read from test file, rendered, tooltips, toggle |
| **Render errors cannot kill the app** | **Done** | Per-marker + app-level ErrorBoundary |
| Verified in other viewers | **Partial** | Preview's engine (PDFKit), Chrome's viewer (PDFium) and pdf.js open the working copy and the issued PDF with every markup type: the working copy's markups are native annotations with appearances and the print flag; the issued PDF is flat, with no app-only structures. Acrobat and PlanGrid not checked — neither is available on the test Mac (SCRUM-89) |
| Verified on a physical iPad | **NOT DONE** | See "Open risks" |
| **Photos shared across devices** | **Done** | Kept on the server with the project (Postgres now, S3 at deploy); older photos upload themselves. Second-origin browser test; `go test`; `verify -- photos` |
| **Projects and people** | **Done** | Start a project, add people by email, change roles; a project always keeps an admin (race-tested) |
| **Punch list with filters** | **Done** | Status, company, trade, assigned to me, search; same numbers as the pins and the issued PDF. `verify -- task` |
| **Assigning to teammates** | **Done** | "Assigned to" offers the project's people |
| **Pinch-zoom and two-finger pan** | **Done** | `verify -- pinch`; synthetic touch in the browser — a real iPad is SCRUM-38 |
| **Overdue items flagged** | **Done** | Sheet + panel + list; `verify -- flags` |
| **Returned working copy opens as its drawing** | **Done** | Markups come back live, as the same items; `verify -- working` |
| **Checks on every pull request** | **Done** | GitHub Actions: verify, lint, build, `go test -race` against Postgres; end to end in the browser alone, and against the API and Postgres — one path through each Sprint 3 feature (SCRUM-75) |
| **Go API persistence** | **Done** | Markups, change history and exports in Postgres (SCRUM-39, 40, 41); the sheet keeps up with teammates |
| **Working offline** | **Done** | With no connection the app, the project, its drawing list and every drawing opened before still open; markups, item fields, comments and photos are kept on the device and sent in order when the server answers. The server wins: a change to an item someone else changed, deleted or issued meanwhile is listed under **Not applied** with why. Issuing waits for the server. `verify -- offline` (35 checks); browser with the API stopped and restarted |
| **Drawings stored on the server** | **Done** | Each project keeps its PDFs; an admin's drawing is saved when opened, anyone on the project opens it from **Drawings** on any device. `go test` (4 tests), `verify -- library`, browser: second user opened it with every markup |
| **Select by default, one-shot tools** | **Done** | A tool places one markup and hands back to Select with it open; double-click (hold on a tablet) keeps a tool on; V P B C A D T I pick tools, Esc returns to Select. `verify -- tool-latch` (18 checks); browser at three widths, three roles |
| **Sheet numbers from the title block** | **Done** | "A-101 · LEVEL 1 FLOOR PLAN" read from each sheet once, kept with the project, renamed by an admin; in the sheet picker, the punch list and the issued schedule. `go test` (6 tests), `verify -- sheet-names` (18 checks); browser |
| **Tasks tab** | **Done** | Every task in the project in one list: sorted and grouped by sheet (or status, priority, due date, last update), filtered, created on a sheet or off one (G-1, G-2), placed on a sheet later, edited in bulk as one undo step, exported to CSV; a Priority field. `verify -- tasks-tab` (19 checks), 3 Go tests; browser as all three roles at desktop, iPad and phone |
| **Comments and replies** | **Done** | A thread under every task's details, in the side panel and the Tasks tab; replies one level deep; anyone on the project may comment, even on an issued task, whose fields stay locked; the count is on the Tasks tab and in the CSV, and the threads are printed on each item's page in the issued PDF and the report. `verify -- comments-bookmarks`, `verify -- sections`, 3 Go tests, `comments-in-pdfs.spec.js`; browser as admin and collaborator |
| **Sheet bookmarks and search** | **Done** | A star beside the sheet picker keeps a sheet for each person; **Bookmarks** lists them and finds any sheet in the project by number ("a101" finds A-101) or title. `verify -- comments-bookmarks` (8 checks), 2 Go tests; browser at desktop and phone |
| **Send a task back** | **Done** | Moving a task towards Open (side panel, task panel or bulk bar) asks why, once; recorded as "Send back", the reason posted as a comment on each task that went back. Editors only. `verify -- reversals`, Go role test; browser as admin, power collaborator and collaborator |
| **Recently deleted** | **Done** | Every markup deleted in the last 30 days, kept by a database trigger; admins restore it with its id, number, fields, comments and history, or are told its drawing has gone. `verify -- reversals`, 3 Go tests; browser |
| **Void an issue** | **Done** | Issue history lists every issued PDF; an admin voids one with a warning and a reason, which unlocks what only it locked, and it stays in the list marked void. `verify -- reversals` (12 checks), Go tests incl. a later issue still holding; browser |
| **Photos on an item** | **Done** | **Add photo** under an item's details, in the side panel and the task panel, from the camera or a file. Anyone on the project may add one; editors, and whoever added it, may remove one. They stay with the item when it moves. `go test` (3 tests), `verify -- item-photos`; browser as admin and collaborator |
| **A page per item in the issued PDF** | **Done** | After the schedule, each item has its own page: number, sheet, status, description, details, and its photos with who added them and when. `verify -- item-photos` (7 checks); a real issue from the app with two photos, read back, then voided |
| **Upload a revision** | **Done** | An admin uploads the next revision from a drawing's row in **Drawings**; it keeps its own name, or "Set (rev 2).pdf" when that is taken. The list marks **Rev 2** and **Superseded**. `go test` (2 tests), `verify -- revisions`; browser |
| **Carry open items forward** | **Done** | Opening a revised set offers to move the old set's open items to the sheets with the same numbers, as one undo step, each flagged *Sheet revised* until someone confirms its location. Closed and issued items stay, and anything that cannot move is listed with why. `verify -- revisions` (10 checks); browser |

---

## Export verification — measured

| Our markup | PDF annotation written | `/AP` | Extras |
|---|---|---|---|
| Pin | `/Stamp` | yes | numbered circle in status colour |
| Box | `/Square` | yes | |
| Cloud | `/Polygon` | yes | `/BE <</S /C /I 2>>` + `/Vertices` |
| Arrow | `/Line` | yes | `/LE [/None /ClosedArrow]` |
| Freehand | `/Ink` | yes | `/InkList` |
| Text | `/FreeText` | yes | `/DA` |

Every annotation carries `/F 4` (Print flag) so markups appear on printouts.

```
sourceAnnotations      2      (pre-existing in the test file)
exportedAnnotations    8
addedByUs              6
drawingUnmodified      true   content-stream SHA 7a86ba0a… on both sides
```

---

## Architecture state

**Five registries** now make an annotation type a pure addition:

| Registry | Answers | Tier |
|---|---|---|
| `AnnotationRegistry` | how to rebuild it from storage | domain |
| `MarkerRegistry` | how to draw it on screen | presentation |
| `ToolRegistry` | how to create it from a gesture | domain |
| `PdfWriterRegistry` | how to write it into an exported PDF | infrastructure |

**Command pattern** for undo/redo. `EditorService` is the ONLY class that
writes; `AnnotationService` reads and shapes drafts but never persists. One
write path means undo is correct by construction rather than by discipline.

**Honest note:** `movedBy` was added to the `Annotation` contract AFTER the five
markup types existed, which meant implementing it in four places. The "new types
are pure additions" property only holds once the base contract is complete —
moving was fundamental enough that it should have been there from the start.

---

## Open risks

**1. Only Chrome has opened the export.** Acrobat and macOS Preview are still
unverified. Chrome ignores `/BE`, which is why every shape carries an `/AP` —
that fallback is now known to work, but Acrobat's own rendering of `/BE`, `/LE`
and `/Stamp` is not. **Ten minutes, highest remaining value.**

**2. Nothing has run on a physical iPad.** dpr verified at 1.5; an iPad is 2–3.
Touch drawing (`touchAction: none`, pointer capture) has only been exercised
with synthetic pointer events.

**3. Export holds the whole document in browser memory.** Fine for 153 pages.
If it becomes a problem the exporter moves behind a Go job queue — a new adapter
plus one line in `ServiceContainer`.

**4. Text callouts still use `window.prompt`.** Functional but unstyleable, and
it cannot be cancelled gracefully on a tablet. Replacing it touches one block in
`useSheetEditor`.

**5. Non-Latin text is transliterated in the drawn appearance.** `/Contents`
carries full Unicode, but the appearance stream uses Helvetica/WinAnsi, so
characters outside it become `?` on the page. Real Unicode on the page needs an
embedded font (~300KB per export) — a deliberate Sprint 3 decision.

---

## Session log

### 2026-12-04 — three gaps the SRS found, closed

The SRS v3 run through the app found three things it could only call partly
done: issuing said nothing about items still flagged *Sheet revised* (K-5),
comment threads never reached a PDF (4.9.2), and about half the controls were
smaller than a finger on an iPad (8.3.1).

- **The issue question names unchecked places.** A carried item lands where it
  was on the old sheet, and issuing would lock it there. The question now
  says how many items are still flagged, above the explanation of
  permanence, and how to clear them. A new seam: `IssueCaution` and
  `IssueCautionRegistry` (`domain/cautions`); `ExportService.summarize`
  returns `cautions`, the question shows them. `RevisedSheetCaution` asks
  `RevisedSheetFlag`. `verify -- cautions` (11 checks), `issue-cautions.spec.js`.
- **Comment threads in both PDFs.** Each item's page in the issued PDF and the
  report prints what was said about it, oldest first, replies indented under
  their comment, continued over pages as needed. A new seam:
  `ItemPageSection` (`domain/itempages`) and a `sections` slot on both
  documents; `CommentThreadsSection` reads the counts once, then only items
  with comments. `verify -- sections` (11 checks, real PDFs),
  `comments-in-pdfs.spec.js`.
- **44 px for a finger.** `theme/touch-targets.css`, only where the pointer is
  coarse: a floor for every control, the mouse-sized rules raised,
  checkboxes and radios redrawn, the style panel widened, and the landscape
  iPad bar kept to one row. Pins get a touch ring in `PinMarker` — a
  round-capped line whose stroke does not scale — so a pin a few pixels
  across still answers to a thumb. `touch-targets.spec.js` audits Sheets,
  Tasks, Reports and Home on a touch-emulated iPad.

Verified: 34 suites, lint, build, `go test`; end to end, 14 against the
server (three new) and 2 in the browser alone; touch emulation at 390, 768,
1024 and 1180 px wide, the toolbar never taking more rows than with a mouse.

### 2026-12-02 — the interface redone, and the punch list report

Asked for: a report button that makes "a final punch list report" with the
pictures; the sky blue and white of the tools the team uses on site; a colour
wheel for markups instead of four swatches; a way back to the start without
signing out and in; a professional layout; and a logo of our own.

- **The punch list report.** The schedule and the photo pages existed, but only
  inside Issue PDF: an admin's button that also locks every markup. Reports
  (in the rail, and **Report** in the drawing's bar) now makes its own PDF for
  anyone on the project: a cover with open, ready for review, closed, overdue
  and progress; the list of items, numbered as on the drawing; then a page per
  item with its description and details, a view of the drawing around its pin
  with a key plan of the sheet, and its photos. All items, not closed, or open
  only; locations and photos optional. It records nothing and seals nothing.
  `ReportService` (domain), `ReportRenderer` (port), `PdfLibReportRenderer`.
  The drawing is embedded once per sheet and clipped for each view, so the
  file stays small and the views stay vector. `verify -- report` (20 checks).
- **Getting around.** A sky-blue header on every screen: the mark goes Home
  from anywhere, the project menu opens any other project at once (or the
  list), and a trail says where you are. A rail of sections — Home, Sheets,
  Tasks, Reports — replaces the Sheets / Tasks switch, and is a tab bar on a
  phone. Signing in lands on Home: the project's counts, progress, drawings,
  "carry on where you were" and shortcuts.
- **Any colour.** The rail's swatches and weight list are one Style button,
  opening a picker: a hue disc, brightness, the hex code, the eyedropper (in
  Chrome and Edge), the four punch colours, plain ones and the last eight used,
  and the four weights. The maths is `domain/colour` (`verify -- colour`, 20
  checks); a drag previews and only letting go restyles the selected markup.
- **The look.** `presentation/theme/sky-theme.css` replaces the field theme:
  sky blue, white and slate over the same tokens, Inter, the tools in a white
  dock over the sheet, cards for Home and Reports, the sign-in screen beside a
  blue panel. Status colours stay data: red, amber and green mean open, ready
  and closed.
- **The logo.** A location pin with a tick in it, standing over the dimension
  line of a drawing, on a sky-blue tile — the favicon, the header, sign-in and
  the report. The tab says "Punch List", not "web".

Verified: 32 suites, lint, build; end to end, 11 against the server (three
new: the report with a photo that locks nothing, Home and the project menu, a
typed colour reaching the server) and 2 in the browser alone; and in the
browser at 1440, 1024 and 390px — Home, Sheets with the picker, Tasks,
Reports (a report made, and its PDF checked), the project menu, the project list and
sign-in.

### 2026-12-01 — five defects from the system tests (D-01 to D-05)

The black-box tests for the Testing Report — 142 cases over the eleven use
cases of SRS v2 — found five defects. Each is fixed with a test that failed
first.

- **D-01 — a 201-character name was "missing".** Create account refused a
  name or company over 200 characters with the message for an empty one
  ("Enter your name."). `validateRegistration` now says "Use 200 characters
  or fewer for your name." (and the same for the company), and the form's
  name, company and job title stop at 200. `go test`.
- **D-02 — the same for a project name.** The server answered a 201-character
  project name with "Give the project a name."; now "Use 200 characters or
  fewer for the project name." The screen already stopped at 200. `go test`.
- **D-03 — double-clicking a drawing opened another one.** With two drawings
  in Drawings, the first click started opening the drawing, the list redrew
  under the pointer, the second click started opening whichever row was then
  there, and the open that finished last won. One open at a time now: clicks
  while a drawing is on its way are not a new request. A new server
  end-to-end test (`library.spec.js`) failed on every run before the fix. The
  end-to-end helper opens drawings with a double-click too, so a test with two
  drawings could have met it as well.
- **D-04 — a selected markup could not be recoloured.** SRS use case 4: the
  user selects a markup "to move, resize, recolour or delete" it. The palette
  set only the next markup's style, so a selected box stayed red. Box, cloud,
  arrow, freehand and text now have a `withStyle` capability (as `scaledBy` is
  the size capability), and `EditorService.restyle` makes the change one more
  edit through `update`: checked against roles and seals, recorded, and undone
  as "Undo: Recolour box" or "Undo: Change weight of box". The palette still
  sets the next markup's style, and on a selected markup changes only what was
  picked — a new colour keeps the markup's weight. `verify -- restyle`
  (6 checks).
- **D-05 — the issued notice had no date.** SRS use case 4 has a change to a
  sealed markup "refused, with the issue date shown". The seal knew only which
  ids were locked. `issuesThatSealed` finds in the export history the first
  flattened issue holding each markup, `ActiveSeals` keeps it, and the notice
  reads "This markup was issued in a flattened PDF on 1 Dec 2026 by Avery
  Admin (Apex GC), …". Without the history the markup is locked just the same,
  in the old words. `verify -- seal-dates` (6 checks).

Verified: 30 suites, lint, build; `go vet`, `go test -race`; end to end, 8
against the server and 2 in the browser alone; and the five failing cases of
the Testing Report re-run in the app, all now passing.

### 2026-11-29 — issued PDFs in other viewers (SCRUM-89)

- **Opened in Preview, Chrome and pdf.js.** A working copy and an issued PDF
  with one of every markup — pin, box, cloud, arrow, sketch, callout — and a
  photo on an item's page, opened in Preview's engine (PDFKit), Chrome's own
  viewer and pdf.js. Every page and markup drew. In the working copy the
  markups are native annotations, each with its appearance, the print flag,
  a name, author and dates, so Preview lists them and prints them; the issued
  PDF is flat, with no annotations and nothing only this app could read.
- **What broke: words on the sheet.** A pin described "Café door — Ø 50 mm
  hinge" printed "Caf- door - - 50 mm hinge" in every viewer: the pin label
  and the photo caption turned everything outside plain ASCII into a dash,
  though Helvetica draws é and Ø — and the shared label rule already let them
  through. They now print as typed. A character the font cannot draw (a ✓,
  an emoji) is one "?", and a photo caption with one no longer fails the whole
  export, which it did, in both modes. `verify -- pdf-text` (6 checks).
- **Not checked:** Acrobat is not installed on the test Mac, and PlanGrid
  needs an account — for whoever has either.

Verified: 27 suites, lint, build; the same PDFs rebuilt after the fix and read
back in PDFKit, Chrome and pdf.js.

### 2026-11-29 — end to end with the server (SCRUM-75), and a Bookmarks fix

- **One path through each feature, against the real API (SCRUM-75).** The
  end-to-end tests ran in browser mode only, where none of Sprint 3's features
  exist. A second Playwright config starts the Go API on a fresh database and
  the app in server mode, and six tests walk the features through the screens
  a person uses: a task made off the drawings, in the list and its CSV; a
  comment and its reply, still there after a reload; a starred sheet, and
  "a201" finding A-201; a task closed, sent back with a reason and deleted,
  then restored from Recently deleted; a photo on an item, on that item's own
  page in the issued PDF; and an item carried to a revised set, flagged, then
  confirmed. Each signs up its own admin through the API, so no test depends
  on another. CI runs them on every pull request (`server-e2e.yml`).
- **Bookmarks results hidden under the side panel.** Found by the new test: with
  the side panel open, the sheets the Bookmarks search found sat beneath it,
  and the lower ones could not be tapped — the top bar is its own stacking
  context, beneath the panel. The list is now portalled to the end of the page
  and placed under its button, as the session menu is.

- **A tap that came too soon (2026-11-30).** Merged with working offline, the
  revision path failed in CI: it tapped the pin's spot straight after **Carry
  forward**, and on GitHub's slower machine the pin had not been drawn there
  yet. Each test now waits for the pin's marker before tapping its spot. All
  seven paths, the offline one from #31 included, pass with the processor
  slowed six times.

Verified: the six paths pass locally in Chrome against the Go API and Postgres;
26 suites, lint, build.

### 2026-11-28 — working offline (SCRUM-59, 85, 86, 87)

- **What was opened stays open (SCRUM-85).** A service worker keeps the app
  and the last answer to each read, and each drawing and photo the first time
  it is opened. Markups, the project's items and seals are kept by the domain
  instead, current with every write as well as every read, so an offline
  reload shows a pin added a minute before the signal went. Signing in or out
  forgets the kept answers.
- **Changes wait on the device (SCRUM-86).** With no answer from the server,
  a new pin, an edit, a delete, a comment, an item's photo or a photo markup
  is kept in IndexedDB and shown straight away; while anything waits, new
  changes queue behind it so the order holds. When the server answers they
  are sent oldest first, one tab at a time, with the ids and times they were
  made with — history says when the work was done, not when it synced.
- **The server wins, visibly (SCRUM-87).** A waiting change is applied only if
  the server still has the item as the change was made from, and has not
  issued it since. Otherwise it is listed under **Not applied** with the
  reason — changed by someone else, deleted, issued, or refused by the server
  in its own words — together with every later change to that item, and its
  history entries are dropped. The top bar says **Offline**, **Offline · 3
  waiting**, **Syncing…** or **1 not applied**; tapping it lists what is
  waiting and what was not applied.
- **Issuing waits.** An issue is refused offline, and while changes made
  offline are still waiting, so a PDF never shows what the server has not
  got. A working copy is recorded when the server answers.
- **Seams in existing code, named:** `HttpJsonClient` throws
  `ServerUnreachableError` for "nothing answered" (same words as before);
  `HttpCommentRepository.post` and `HttpItemPhotoRepository.add` accept the
  id (and a comment its time); `HttpMediaStore.upload` accepts the project;
  `ServiceContainer` wraps the server stores; `App.jsx` shows `SyncStatus`.

Verified: 27 suites (`verify -- offline`, 35 checks), lint, build. In the
browser, with the API stopped: a pin added and its trade set, the page
reloaded and the drawing reopened from this device, an existing pin edited
while the same pin was changed in the database "from the office"; then the
API restarted — the new pin reached the server with its history at the times
it was made, the other edit was listed as not applied with the office's
version kept, and dismissing it cleared the top bar. Issuing with the API
stopped was refused.

### 2026-11-24 — photos on items, revisions, carrying items forward (SCRUM-88, 90, 91)

- **Photos on an item (SCRUM-88).** **Add photo** under an item's details, in
  the side panel and the task panel, attaches a photo to the item itself
  rather than placing one on the sheet. Anyone on the project may add one —
  a subcontractor photographing finished work is the usual case — and the
  server takes only the project's own uploads. Editors, and whoever added a
  photo, may remove it.
- **A page per item in the issued PDF (SCRUM-88).** After the schedule, each
  item gets a page: its number, sheet, status, description and details, then
  its photos two to a row with who added them and when, running onto a
  "(continued)" page when there are many. A thumbnail on the schedule row
  itself is left for later; comments are not printed.
- **Uploading a revision (SCRUM-90).** An admin uploads the next revision from
  the current set's row in **Drawings**. It keeps its own file name, or
  becomes "Set (rev 2).pdf" when the name is taken, and the server records
  which set it replaces — one revision per set, no loops. The list marks
  **Rev 2** and **Superseded**.
- **Carrying open items forward (SCRUM-91).** Opening a revised set offers to
  move the old set's open items to whichever page has the same sheet number
  ("A-101", "A101" and "a 101" match). They move as themselves — same id,
  fields, comments, photos and history — as one undo step, each flagged
  *Sheet revised — check this item is still in the right place* until someone
  presses **Confirm location**. Closed items stay with the set they were
  closed on; an item whose sheet has no number, or whose number is gone,
  stays and is listed with the reason. Offered to admins and power
  collaborators, never automatic.
- **Found in the browser: issued items moved.** The first carry moved five
  issued items, because the editor's lock check knows only the seals of the
  open sheet, and the revision has none. Undo put them back; the plan now
  reads the project's seals, keeps issued items where they are and says why
  ("void the issue to move them"). `verify -- revisions` checks it.

Verified: 26 suites, `go test -race`, lint, build. In the browser: a revision
uploaded and labelled; one item carried with its photo, flagged, confirmed and
still there after a reload, with five issued items kept back; photos added as
admin and as collaborator, and one removed by an editor; one real issue whose
item page was read back with both photos, then voided.

### 2026-11-17 — three small fixes (SCRUM-82, 83, 84)

- **An evening issue printed tomorrow's date (SCRUM-82).** The schedule's
  Issued date, each row's raised-on date and a pin note's Created date were
  the UTC day (`toISOString`), so after 7 or 8 pm in Maryland they read as the
  next day. They are now the local day, through `CalendarDate.fromLocalDate`,
  which due dates already used. `verify -- punchlist` runs in Eastern time and
  checks all three for a pin made at 9:30 pm.
- **Re-issuing warned about markups already locked (SCRUM-83).** The question
  before an issue counted every markup on the drawing: "21 will become
  permanent" when an earlier issue had locked 10. `ExportService.summarize`
  now counts only what is not locked yet — incomplete pins included — and the
  question says how many were already locked. `verify -- sealing`.
- **Backspace in a drop-down deleted the selected markup (SCRUM-84).** The
  sheet's key handler stood aside for text fields but not for drop-downs, and
  the sheet picker, Status and Priority keep focus after use. Delete and
  Backspace are ignored there now. A new end-to-end test,
  `e2e/keys-in-dropdowns.spec.js`, presses both in the sheet picker and in
  Status, then checks Delete still deletes once focus has moved on.

Verified: 24 suites, `go test -race`, lint, build, both end-to-end tests, and
the issue question in the browser on a part-issued drawing ("11 markups … 10
more were locked by an earlier issue"), cancelled without issuing.

### 2026-11-17 — Fieldwire release, phase 4: reversing the workflow

Putting accidents right, without asking a developer to edit the database.

- **Send a task back.** Moving a task towards Open — Closed to Ready for
  review or Open, Ready for review to Open — asks why, once however many
  tasks are ticked. The change is recorded as "Send back" and the reason is
  posted as a comment ("Sent back from Ready for review to Open: …") on each
  task that went back, so whoever does the work sees it; a task in a mixed
  bulk change that moved forward gets no comment. A collaborator cannot change
  status at all, so cannot send back.
- **Recently deleted** (Tasks tab, admins). A database trigger copies every
  markup as it is deleted — one, ticked in bulk, or a whole sheet cleared —
  and a second forgets the copy when the markup is saved again, so restore
  and undo leave nothing behind. The list shows what it was, its sheet, who
  deleted it and when; copies older than 30 days go when it is read.
  **Restore** is an ordinary create through the editor with the same id and
  creation date, so the item keeps its number, fields, comments and history,
  and Undo deletes it again. A markup whose drawing has left the project is
  refused with "Its drawing is no longer in the project."
- **Issue history** (Tasks tab, admins). Every issued PDF with when, by whom
  and how many markups it locked. **Void issue** warns that copies already
  sent cannot be recalled, asks why, and records who, when and the reason;
  the issue stays in the list marked void. The lock queries skip voided
  issues, so its markups unlock at once — except any a later issue also
  holds.
- New slots, named because they edit existing files: a status-change `gate`
  on `PropertiesPanel`, `TaskDrawer` and `TasksView`, and `TasksView`'s
  `renderAdminTools` (it was documented in phase 2 but never rendered).
  `history.go` and `tasks.go` each gained one condition to skip voided issues.

Verified: `verify -- reversals` (12 checks, a new suite), 5 Go tests
(`reversals_test.go`: the triggers on single delete, clear sheet and re-save;
the trash's admin check and 30-day window; a drawing that has gone; void and
unseal with a later issue still holding; refusals for non-admins, a missing
reason, a native export and voiding twice; who may send back), 24 suites in
all, lint, build, the end-to-end test, and the browser — a send back from the
task panel, from the side panel (the comment shows at once) and in bulk;
a task deleted and restored with its number and comment; a one-markup test
issue locked a task, was voided, and unlocked it while the other issues kept
theirs; a power collaborator and a collaborator saw no admin tools and the
server refused them the trash and the issue list.

### 2026-11-13 — the light field theme

The interface was dark charcoal throughout. Construction software is read on
a tablet in daylight, so the work surfaces are now white with near-black
text, under a steel-grey top bar and tool rail with a safety-orange stripe;
the drawing lies on a steel-grey drafting table so it is still the brightest
thing on screen. Labels — the Tasks list's column heads, sheet groups and
tabs — are in condensed capitals, and corners are square.

- **One new file** (`presentation/theme/field-theme.css`, imported once in
  `main.jsx`): index.css gives every colour token one job (surface, border or
  text), so swapping the values relights every screen; the steel ramp is
  handed back to the top bar and tool rail, and the pale tints made for dark
  backgrounds are darkened selector by selector.
- **A bug it exposed**: from about 1440px down the sheet picker and its star
  were drawn under the zoom controls, since the Tasks switch and Bookmarks
  arrived. The bar now wraps instead, the drawing's name shortens first, and
  the labelled buttons other than Issue PDF show icons. One row from 1180px up.

Verified: 23 suites, lint, build, the end-to-end pin test, and the browser at
375, 768, 1024, 1180, 1280, 1366, 1440, 1600 and 1920px — sheet view, side
panel, Tasks tab and panel, comments, New task, People, Drawings, Bookmarks
and the account menu.

### 2026-11-11 — Fieldwire release, phase 3: comments, bookmarks and finding a sheet

- **Comments** sit under a task's details wherever it is opened — the sheet's
  side panel and the Tasks tab's panel — oldest first, each with who wrote it
  and when, and **Reply** for one level of answers. A comment is a change
  record with the `comment` intent, so it is in the task's history too; the
  server checks the text (required, at most 2,000 characters) and that a reply
  answers a comment on the same task. Commenting is allowed on an issued task:
  the seal stops edits, not conversation.
- The Tasks tab shows **💬 n** beside a task's description, and the CSV has a
  Comments column — one query counts the whole project.
- **Bookmarks**: the ☆ beside the sheet picker stars the sheet on screen, for
  that person only, on every device. The **Bookmarks** menu lists the starred
  sheets and searches every named sheet in the project: "a101", "A-101" and
  "a 101" all find A-101, exact numbers first; words match titles.
- Two new extension slots, named here because they edit existing files:
  `PropertiesPanel` takes `children` after the details, and `Toolbar` takes
  `sheetExtras` after the sheet picker.

Verified: `verify -- comments-bookmarks` (8 checks, a new suite), 5 Go tests
(`comments_test.go`, `bookmarks_test.go`, also under `-race`), 23 suites in
all, lint, build, and the browser — admin starred a sheet, found A-100 on the
second drawing by typing "a100" and came back through the bookmark, commented
in the side panel; the collaborator replied in the Tasks tab (the count went
from 1 to 2) and commented on an issued task while its fields stayed locked.
The star and menu add no height to the phone's top bar.

### 2026-11-10 — Fieldwire release, phase 2: the Tasks tab

A **Sheets / Tasks** switch in the top bar. The Tasks tab lists every task in
the project, like Fieldwire's: sorted by sheet unless asked otherwise, grouped
by sheet (or status, priority, company), filtered, and opened in a panel with
every field, the full history and **Open on sheet** — which opens the drawing
if another is on screen, goes to the page and selects the pin.

- **New task** offers two places. *On a sheet* opens the chosen sheet with the
  Pin tool armed and the description already typed; one tap places it. *Off a
  sheet* saves it at once, numbered G-1, G-2…, for work that is at no one spot;
  **Place on a sheet** later makes it a pin that keeps its id, fields, history
  and number of comments.
- **Priority** (High, Medium, Low) is an item field like trade, so it is also
  in the sheet's side panel, the CSV and the issued schedule. Items with none
  read as Medium.
- **Bulk edit**: tick tasks, then set status, priority, company, assignee or
  due date, or delete — one undo step. Issued tasks are skipped and named.
- **Export CSV** writes the filtered, sorted list for Excel.

Verified: `verify -- tasks-tab` (19 checks, a new suite), 3 Go tests
(`tasks_test.go`), 22 suites in all, lint, build, and the browser — as admin
(priority, off-sheet task placed on A-102, a task created on A-201 with its
description waiting, a bulk change with one issued task skipped and undone in
one step, the CSV's bytes), and as collaborator at phone and iPad width (no
New task, no ticks, a read-only panel).

### 2026-11-05 — Fieldwire release, phase 1: Select by default, sheets called by their numbers

The stakeholders asked for the product to work like Fieldwire: a Tasks tab,
tasks sorted by sheet, bookmarks, a way back from mistakes, and no trip to the
tool rail for Select between every markup. Planned as four phases
(`docs/design/2026-11-04-fieldwire-tasks-design.md`); this is the
first.

- **Select is the default tool.** A tool places one markup and hands back to
  Select with the new markup open, so the next tap edits it instead of placing
  another. Double-click a tool (hold it on a tablet) to keep it on — a lock
  shows on the button — and Escape returns to Select. Keys pick tools: V
  Select, P Pin, B Box, C Cloud, A Arrow, D Draw, T Text, I Photo; ignored
  while typing, with Ctrl or Cmd, and for tools the role does not have.
- **Sheets are called by their numbers.** Each sheet's title block is read
  once, by the first admin or power collaborator to open the drawing, and the
  project keeps "A-101 · LEVEL 1 FLOOR PLAN" for everyone
  (`backend/sheet_names.go`, a `sheet_names` table). An admin renames a sheet
  from the sheet picker, and a later reading never overwrites a rename. The
  punch list and the issued PDF's schedule say "A-101" instead of "Sheet 1".
- **Found on the way.** pdf.js 6 has no `destroy()` on a document, only on
  its loading task: the first reader read every page, then threw closing
  the document, and no drawing was ever named. A check now drives the reader through a loading
  task shaped like pdf.js's. A Rename button beside the picker covered the
  zoom buttons at 1024px; renaming moved into the picker. The last browser
  pass found the picker cut to "A-10…" from 1001 to about 1500px, and on a
  phone pushing Drawings onto a fourth row: it now never goes narrower than
  "Sheet 1 of 4" did, so the bar lays out as before, and on a phone it shares
  its row.
- **Final review, four fixes.** Escape or a tool key in the middle of a drag
  froze the half-drawn box and letting go saved it — the draft is now
  dropped and the tool kept. Names read while a new drawing was still
  uploading were refused and lost — now shown at once and saved once it
  arrives. A long press that ended without a click (Android) ate the next
  tap on the rail. And at 900px and below a new markup was selected behind
  the hidden panel — the panel now opens with it.

Verified: 21 verify suites (`tool-latch` and `sheet-names` new), 6 new Go
tests (39 in all, `-race`), lint, build, and the browser at 1470, 768 and
375px as admin, power collaborator and collaborator — the sample set reads
A-101, A-102, A-201 and A-601.

### 2026-11-01 — Four bugs found taking the SRS screenshots on the live site

- **Pins numbered differently on the sheet.** The sheet counted every
  markup (an arrow made the second pin "3") and restarted at 1 on each
  sheet; the list and the issued PDF count pins only, across the drawing.
  The sheet now numbers through `ordinalsOnSheet` — the same
  `assignOrdinals` call, with the earlier sheets counted first
  (`verify -- numbering`).
- **Clouds clipped in the issued PDF.** The cloud's /Rect (its appearance's
  /BBox) was padded by the first scallop's radius; side scallops reach
  further, and came out cut flat. Now bounds every scallop
  (`verify -- cloud`).
- **Quickly filled-in items lost fields, and showed "Overdue" late.** On
  the live server, trade, company, assignee and due date entered one after
  another kept only company and due date. Edits were built from a copy on
  screen two saves old, and saves raced. `SaveSequence` now orders saves
  and drops reads that a newer read or a pending save has overtaken; an
  update shows at once, so the next edit builds on it
  (`verify -- save-sequence`; four fields back to back all stored in the
  browser, the notice within 60 ms).
- **Phone top bar five rows tall.** Flattened and reordered up to 560px:
  three rows, 189px instead of 289px, every control kept at 44px.

### 2026-10-27 — Drawings on the server (FR-10)

Reported from use: after signing out or switching project, the start screen
asked for the PDF again — markups were on the server, the drawing was not, so
another device or another person had nothing to open them on.

Each project now keeps its drawings (`backend/documents.go`). An admin's
drawing is saved to the project when it opens; the start screen and
**Drawings** in the top bar list the project's drawings with who added them and
when, and one tap opens a drawing with every markup on it. Only an admin adds
or removes drawings (FR-10.4); anyone else opening a local PDF is told it is on
their device only.

Verified: 4 new Go tests (32 in all, `-race`), a 16th verify suite
(`verify -- library`, 13 checks), lint, build, and the browser — added as the
admin, opened as the power collaborator from the list with all 11 markups,
phone width.

### 2026-10-21 — Sprint 2 wrap-up: tested end to end, then the gaps it found

Tested the whole product against the real Go server and Postgres — every tool,
editing, undo, sheets, rotation, zoom, both exports, three roles, a second
"device" on another origin, and 1280 / 1024 / 768 / 375px layouts. Fixed what
broke:

- **Photos never left the tablet.** The markup reached the server but the
  picture did not: teammates saw "not on this device". Photos are now stored
  on the server (SCRUM-45), and older ones upload themselves when shown.
- **A returned working copy opened empty** on the server — restoring its
  markups under the new file name collided with their own ids (409), and one
  refusal abandoned the rest. It now opens as the drawing it came from.
- **Exports said "Issued by Punch List"** with a person signed in.
- **A failed edit looked like a dead button**: its error was cleared by the
  reload that followed it.
- **Teammates' changes needed a page reload** — the sheet now re-reads on
  returning to the tab and on reopening the drawing.
- **Interface:** the top bar crushed the file name at iPad width; the panel
  covered the whole drawing on a phone; the coordinate inspector dominated the
  panel; "Box" made a "rectangle"; the sign-in screen logged two errors.

Built: the punch list with filters and assigning to teammates (SCRUM-32,
SCRUM-52), CI on every pull request (SCRUM-37), the README and a demo script.

Verified: 15 verify suites, 28 Go integration tests (also under `-race`), lint,
build, and the browser end to end.

### 2026-09-06 — SCRUM-18 / SCRUM-19
Three-tier skeleton in plain JavaScript: contracts as abstract base classes with
runtime enforcement, `PdfPoint`/`ViewportPoint` as separate guarded classes,
pdf.js behind a `DocumentSource` contract, three repository implementations.

Bugs fixed: registries threw on Vite hot reload; `getViewport({rotation})` is
absolute not additive; the SVG viewBox must come from a transformer rather than
`PageGeometry`; coordinate-space error hints leaked into unrelated assertions.

*User verified independently on a real 153-page set — pins survived zoom and reload.*

### 2026-09-07 (morning) — Markup tools and native export
Added `MarkupStyle`, `TwoPointMarkup`, five markup types, the `AnnotationTool`
contract, `ToolRegistry`, six tools, the `SheetExporter` contract,
`ExportService`, `PdfWriterRegistry` and six pdf-lib writers. Shared
`scallops.js` so the on-screen cloud and the exported cloud are one geometry.

### 2026-09-07 (afternoon) — Production hardening
Driven by real user feedback after the first hands-on session.

Added: Command pattern (`Command`, `CommandHistory`, four command types),
`EditorService` as the single write path, `SelectTool`, drag-to-move,
`PropertiesPanel` (description, status, delete), keyboard shortcuts, undo/redo
in the palette, `movedBy` on the `Annotation` contract.

**Four bugs found and fixed:**

1. *Pins exported as generic yellow sticky notes.* `/Text` annotation icons are
   drawn by the viewer, so numbered red pins came out unrecognisable and a
   reviewer could not tell pin 3 from pin 11. Now `/Stamp` with our own
   appearance stream — the export matches the app.
2. *Text callouts rendered clipped in half.* The anchor was the first baseline,
   so glyphs extended upward and a callout near the top of a sheet ran off the
   page. The anchor is now the top-left of the text block, in both renderers.
3. *No way back from a mistake.* Only "clear all" existed. Now every mutation
   is a reversible Command, including clear-all as one composite step.
4. *Unicode corrupted in the export.* `PDFString.of()` writes a byte string, so
   an em-dash became 0x14 — silently, with no error. Descriptions are typed by
   people on site ("Café", "Ø50mm"), so this would have shipped corrupted text
   to a client. Now UTF-16BE hex strings, plus transliteration for the drawn
   appearance where Helvetica genuinely has no glyph.

### 2026-09-07 (evening) — Cloud crash + existing PDF comments

**Cloud tool white-screened the app.** Selecting Cloud and touching the sheet
killed the entire session. Root cause: a cloud is zero-sized at pointerdown, and
`scallopArcs` divided by a zero-length edge, producing `NaN` centres. Those
reached `new PdfPoint(NaN, NaN)`, whose constructor correctly throws — but it
threw during a React render, and React's response to an uncaught render error is
to unmount the whole tree.

Reproduced before fixing, which showed a second path nobody had reported: a
perfectly **horizontal or vertical drag** hit the same NaN, because those also
produce zero-length edges.

Fixed in two places:
1. *Root cause* — the scallop radius no longer depends on the smaller dimension
   (each edge derives its own from its own length), and a zero-length edge
   returns no arcs. Verified finite at 0x0, horizontal, vertical, 10x8, 200x140
   and 1200x780.
2. *Defence in depth* — an `ErrorBoundary` around each marker, plus one around
   the app. The same class of bug now costs one missing markup, not the user's
   session. A failed marker draws a dashed placeholder rather than vanishing,
   because a silently missing markup makes users redraw work that is still
   stored and will still export.

**Existing PDF comments are now visible while editing.** Previously the editor
was blind to annotations already in an uploaded file — the yellow sticky notes
you see in Chrome. A user would open a sheet the architect had already commented
on, see it blank, and re-raise the same issues.

New `SourceAnnotation` read-only value object, `SheetPage.getSourceAnnotations()`
on the contract, and a `SourceAnnotationLayer` drawn beneath the editable markups
with a toggle showing the count. They are deliberately NOT a seventh registered
markup kind: they are read-only, they have no stable identity across reloads,
and they must never be re-exported — the exporter copies the original bytes, so
writing them again would duplicate every existing comment on every export.

---

## Next up

1. **Fieldwire release, phases 2–4** — the Tasks tab with on-sheet and
   off-sheet tasks, comments and bookmarks, then reversals (spec
   `docs/design/2026-11-04-fieldwire-tasks-design.md`).
2. **Run it on a real iPad** (SCRUM-38) over the LAN: draw with a finger,
   pinch, take a photo with the camera.
3. **Deploy to AWS with HTTPS** (SCRUM-49): photos move from Postgres to S3 in
   `backend/media.go`; set the cookie's Secure flag behind the load balancer.
4. **An end-to-end browser test in CI** (SCRUM-53): open a drawing, place a
   pin, export.
5. **Open the exports in Acrobat and Preview**, screenshot into
   `docs/verification/`.

---

## 2026-09-07 (late) — Acrobat conformance + visual cleanup

**Export rendered in Chrome but not Acrobat.** Text callouts, clouds and
freehand strokes were missing. Dumped the exported dictionaries uncompressed
and found three objective conformance faults:

1. **Every date was malformed.** `pdfDate` built `/M` from `toISOString()` by
   stripping dashes and colons, which left the ISO `T` in place:
   `D:20260907T234408Z`. PDF dates have no `T`. Chrome ignores the field;
   Acrobat validates it, and a comment whose date it cannot parse is one it may
   decline to manage. Now built from UTC components — no separator to forget.
2. **`/DA` was UTF-16BE hex.** This was self-inflicted: the earlier Unicode fix
   routed EVERY string through `PDFHexString`, but `/DA` is a content-stream
   OPERATOR string, not a text string. Acrobat could not parse it into drawing
   operators, so FreeText callouts did not render. Chrome uses our `/AP` and
   ignores `/DA`, which is exactly why it survived testing.
3. **`/M` was hex too**, for the same reason, and `/C`/`/IC` were written as
   empty arrays rather than omitted.

Fixed by splitting `text()` (UTF-16BE hex, for real text) from `literal()`
(plain ASCII, for dates and `/DA`), and adding a shared `markupFields()` so a
conformance fix is made once for all six writers instead of six times. Also
added `/CreationDate` and `/NM`, both of which Acrobat's Comments engine uses.

Verified: all six annotations now carry `(D:YYYYMMDDHHmmSSZ)`, a `/CreationDate`,
an `/NM`, no empty colour arrays, and `/DA` as `(/Helv 12 Tf 0.910 0.204 0.165 rg)`.

**Existing-comment display was making the sheet unreadable.** Re-opening an
exported file showed every one of the user's own markups a second time as an
"existing comment", with a hard red dashed box around each. Now default OFF,
grey and faint when on, and labelled "Show N markups already in this file".


### 2026-09-07 (night) — Two more Acrobat faults, found by comparing what worked

The conformance pass (dates, `/DA` encoding) was not enough — drawings and text
still did not render. Dumped the appearance streams and dictionaries side by
side and compared the annotations that WORKED against the ones that did not:

```
/Square    rect precision:  0 digits   -> renders
/Ink       geom precision: 14 digits   303.82013258009624   -> fails
/FreeText  DA names /Helv, AP resources define /F1, AcroForm: absent
```

**Fault 1 — number precision.** Content-stream operators went through `num()`
and were rounded to 3 decimals. Values written into the annotation DICTIONARY
did not, so `/InkList` and `/Rect` carried full IEEE-754 expansions. Adobe's
implementation limit for a PDF real is about five significant decimal digits;
past that Acrobat rejects the object rather than rounding it. This explains the
pattern that looked random: a box dragged between two clamped points lands on
integers, a freehand stroke sampled through a scale transform never does.

Fixed with `roundNumbers()` applied inside `appendAnnotation` and
`createAppearance` — one choke point no writer can forget.

**Fault 2 — the FreeText font did not exist.** A `/FreeText`'s `/DA` names a
font, and that name resolves against the document's **AcroForm `/DR /Font`**
dictionary — not against the annotation's own appearance resources. We wrote
`/DA (/Helv …)` into a document with no AcroForm at all, while the appearance
stream called the same font `/F1`. Acrobat regenerates FreeText appearances
rather than trusting `/AP`, that regeneration needs the `/DA` font, and with no
font it drew nothing.

Fixed with `ensureDefaultFontResource()` plus a shared `DEFAULT_FONT_NAME` so
`/DA` and the appearance resources cannot drift apart again.

Verified: max precision anywhere is now 3 digits, `/DR /Font /Helv` is present,
and every appearance stream naming a font names `/Helv`.

**Both faults were invisible in Chrome**, which parses leniently and renders our
`/AP` directly without consulting `/DA`. Testing in one viewer is what let two
separate bugs survive this long.

### 2026-09-07 (late night) — Flattened export

Four rounds of fixes to the native-annotation export (dates, `/DA` encoding,
number precision, AcroForm `/DR`) each corrected a real, objectively-wrong
thing — and Acrobat still did not show drawings or text. Without the ability to
run Acrobat, further guessing had negative expected value.

Added `FlattenedSheetExporter`: a second `SheetExporter` that paints markups
into the page's content stream instead of attaching them as annotations. The
markup stops being a REQUEST to a viewer and becomes part of the page, exactly
like the walls. If a viewer can display the drawing, it displays the markups.

**Verified**: exported flattened, cleared localStorage, re-opened the file in
the app. `overlayMarkers: 0` — the app drew nothing — and all six markup types
were visible, because they are in the page.

It reuses the six existing writers rather than reimplementing any drawing: it
runs them, takes the appearance stream each produced, registers it as a page
XObject and invokes it with `Do`. A new markup type gets flattened export for
free the moment it has a writer, and the two exports cannot disagree about what
a cloud looks like.

Architecturally this cost one new adapter and one line in `ServiceContainer` —
`ExportService`, the hook and the UI are untouched, because none of them knows
how a markup reaches the page. That is the `SheetExporter` contract earning back
its cost.

**The trade:** native markups are selectable, repliable and appear in Acrobat's
Comments panel; flattened markups are permanent and unselectable but visible
everywhere. Both buttons ship. Native is right for a set going back to the
design team; flattened is right for anything going to a client, a sub, or a
printer.

**Still unresolved:** why Acrobat rejects the native annotations. Next step is
Acrobat Preflight (Tools -> Print Production -> Preflight, "PDF syntax" profile),
which reports the object-level error directly.

### 2026-09-08 — Half-flattening, and a severe second-document bug

**"Flattened" was only flattening our OWN markups.** Anything already in the
file was left as an annotation, on the reasoning that it was not ours to touch.
That produced a half-flattened file and a genuinely confusing report:

    export natively -> re-open that export -> draw more -> export flattened

The new markups appeared in Acrobat. The old ones — still annotations from the
earlier native export — did not. So flattened export looked like it was still
dropping drawings and text, when in fact it had never touched them.

Fixed: flattening now burns EVERY annotation on EVERY page into the page
content. Verified on exactly that sequence:

```
step 1  native export        5 annotations, 4 carrying artwork
        (/Text /Square /Stamp /Ink /FreeText)
step 2  re-open + flatten    0 annotations carrying artwork
                             7 markups painted into the page
```

The single remaining `/Text` is the source file's own sticky note, which has no
artwork to burn — the viewer draws that icon itself, and Acrobat renders it
fine. Nothing is left that a viewer can decline to draw.

**Separately — opening a SECOND document threw and blanked the app.**
`PdfJsLoadedDocument.dispose()` called `this.document.destroy()`, but
**`PDFDocumentProxy.destroy()` does not exist in pdfjs-dist 6.x** — the worker
is owned by the loading task. The throw happened inside the same try block that
loads the new file, so it surfaced as a LOAD failure: the user picked a second
drawing and got a blank screen and an error about `destroy` that had nothing to
do with their file.

It survived every test because disposal only runs on the second open, and every
test started from a fresh page load. Fixed to use `loadingTask.destroy()`, to
never throw, and to run outside the load's try block — releasing an old worker
is housekeeping and must never be reported as the new file being broken.

**Also confirmed from the user's Acrobat screenshot:** the revision cloud now
renders, which the earlier number-precision fix was responsible for.

### 2026-09-08 (later) — Flattened markups landed in the wrong place

Everything rendered in Acrobat, but one box was translated down and to the
left. Tellingly, it was the ONLY markup in the file the user had not drawn — it
was already in the source PDF.

**Cause.** Flattening emitted a bare `q /Name Do Q`, which draws a form XObject
in whatever coordinates its own content stream uses. That is correct for OUR
annotations, because our writers deliberately set `BBox === Rect` and draw in
page coordinates. Most other tools do not: they draw in FORM-LOCAL coordinates
with a `BBox` of `[0 0 w h]` and rely on the viewer mapping that box onto the
annotation's `/Rect`. Flattened with a bare `Do`, such an appearance snaps to
the page origin.

The test file made this exact shape:

```
/Square   Rect [190 190 610 510]   BBox [0 0 420 320]   -> needs +190,+190
```

**Fix.** Compute the placement matrix per PDF 32000-1 §12.5.5 — map the BBox
corners through the form's `/Matrix`, take their bounding box, and derive the
matrix that maps it onto `/Rect` — then emit it as a `cm` before the `Do`.

Verified emission:

```
q 1 0 0 1 190 190 cm /PLMarkup0 Do Q      <- source file's Square
q 1 0 0 1   0   0 cm /PLMarkup1 Do Q      <- our pin   (BBox === Rect)
q 1 0 0 1   0   0 cm /PLMarkup2 Do Q      <- our box   (BBox === Rect)
```

Our own markups get the identity, so nothing that already worked can regress —
which is also precisely why the bug stayed hidden for as long as we only ever
flattened our own work.

### 2026-09-18 — Issued work becomes permanent, and the seam for roles

Two requirements that look unrelated turned out to be one: *may this be changed
right now?* Sealing after a flattened export and refusing an edit a user's role
does not cover are the same question asked of different facts. Building them as
one `EditPolicy` contract is what let roles be **prepared without being turned
on**, which is what was asked for.

**What changed, and what deliberately did not.**

| Added | Edited | Untouched |
|---|---|---|
| `domain/policy/` (7 files) | `EditorService` — asks the policy | all 6 annotation types |
| `domain/export/ExportRecord.js` | `ExportService` — records the export | all 6 marker components |
| `ExportHistoryRepository` + 2 adapters | `SheetExporter` — gained `seals()` | all 6 tools |
| `ConfirmDialog.jsx`, `SealingNotice.jsx` | `ServiceContainer` — wiring | all 6 PDF writers |
| `scripts/verify-sealing.mjs` | 4 presentation files | the repository contract |

The right-hand column is the point. Eighteen of the classes most likely to be
touched by "add a rule about editing" were not opened.

**The design decision worth defending in a review: the seal is not a flag.**

There is no `sealed` boolean on an annotation. A flattened export writes an
`ExportRecord` naming what it contained, and *sealed* is derived from it. That
meant no field on the base class, no edit to any markup type, and no migration
of JSON already in users' browsers — and it produced the D14 audit trail
("issued by X on the 18th, with 11 others") as a side effect rather than as a
second feature.

**Only flattened exports seal.** Flattening paints markups into the page, so the
recipient holds a drawing that cannot be un-drawn. A native export writes live
annotation objects any reader can move — a working copy. The exporter answers
this about itself (`SheetExporter.seals()`), so `ExportService` never learns
which formats are which.

**Three things that were not obvious while building it.**

1. **The policy has to be synchronous.** It runs during render, in the
   properties panel. An async check would produce a frame where a sealed markup
   looks editable — long enough for someone to start typing into a box that was
   never going to save. Hence `ActiveSeals`: read the sheet's seals once on
   open, hold them in a small observable, subscribe with
   `useSyncExternalStore` so a concurrent render cannot tear.
2. **Undo is a second door, and the policy cannot see it.** A command replays a
   stored write directly, so it would walk straight past the check. Issuing
   therefore clears the history. The cost is the user's undo stack at the moment
   they issue a document, which is a fair trade against an undo button that
   quietly breaks a promise.
3. **Clear-sheet had to be partial, not all-or-nothing.** A sheet issued last
   week and worked on since holds both kinds. Refusing outright would leave no
   way to clear the new markups; deleting everything would break the promise.
   It now removes what it may, keeps the rest, and reports the count — silently
   removing fewer items than the button implies would be its own kind of lie.

**Verified.**

* `npm run verify:sealing` — 10/10, against the real domain classes with no UI
  and no test framework. Includes the bypass case: `update`, `move` and `remove`
  on a sealed markup all throw `EditNotPermittedError`, and the stored
  annotation is confirmed untouched afterwards.
* In the browser, on a 2-page drawing: 6 pins issued → export record written
  (`mode: "flattened"`, 6 ids) → all 6 marked `data-sealed` → panel read-only
  with the explanation → **survived a page reload and re-open** → a 7th pin
  added afterwards is fully editable.
* Closing an item shows the dialog, and the status stays `Open` behind it until
  confirmed.
* `npm run lint` — 9 warnings, all pre-existing patterns. `npm run build` clean.

**Documentation.** `REQUIREMENTS.md` is now **v1.3**: D5 is revised (closing
locks nothing; issuing does), FR-3.8, FR-3.9, FR-6.8, FR-6.9 and FR-6.10 are
new, and **open question 1 is closed** — the stakeholder no longer needs to
answer it, because the answer built here is better than either option we
offered them.

**Not done, on purpose.** Roles are not assigned. `RoleEditPolicy` is written,
carries the three roles the stakeholder described, and is one uncommented line
away in `ServiceContainer.jsx`. The verify script includes a check that proves a
second policy slots in without editing `EditorService`.

### 2026-09-18 (later) — A pin must say what is wrong, and every change is signed

Two asks that pull in opposite directions: one hard rule that must hold now, and
one capability that must arrive later without disturbing anything. They wanted
different mechanisms, and separating them was most of the work.

**The rule: a punch item needs a description.**

Enforced in two places, deliberately.

* `PinTool.requiresText()` now collects it **before the pin exists**, so it is
  never stored blank even momentarily. The tool supplies its own wording through
  a new `getTextPrompt()` — which is why a pin asks "What needs fixing?" and a
  callout asks for "Callout text" with no conditional in the presentation layer.
* `EditorService` refuses an incomplete write regardless, covering any future
  import, sync or bulk path that never goes near a tool.

Rules are a fifth registry (`AnnotationRuleRegistry`). Adding "a pin needs a
responsible company" in Sprint 2 is a class plus one line — `Pin.js` is not
reopened. Registration lives in the barrel rather than in each rule file,
because *which* rules a project enforces is a policy decision, not a property of
the rule.

The subtle part is `update`. It does NOT demand completeness; it demands that an
edit does not **introduce** a problem:

    complete   -> incomplete   refused
    incomplete -> incomplete   allowed
    incomplete -> complete     allowed

Without that, pins placed before the rule existed would have been frozen —
unmovable and, worse, unfixable, because saving the missing description is
itself an update to something incomplete.

**The capability: attribution, ready for sign-in.**

Nothing was added to the annotation model. Every change writes a `ChangeRecord`
instead — the same pattern as `ExportRecord`, and for the same reasons. No field
on the base class, nothing for six `with*` methods to remember to carry through,
and the full history D14 asks for rather than only the last change.

The seam is `IdentityProvider`. `EditorService` has asked `identity.current()`
on every write since it was written; `ChangeRecord` stores it, `ExportRecord`
stamps it, and `RoleEditPolicy` reads the role off it. Sprint 2 is one line:

    - new StaticIdentityProvider()
    + new SessionIdentityProvider('/api')

`SessionIdentityProvider` is written and unwired, with the Go endpoint it
expects documented in the file. A verify check signs a user in by swapping that
one argument and asserts the log names them — so if the promise ever stops being
true, the suite says so rather than a teammate finding out in April.

Threaded comments (FR-11) will need no new storage: `comment` is already in the
intent vocabulary, so recording one is a `ChangeRecord` with the text in
`detail`.

**Three bugs found while verifying — two of them real.**

1. **`window.prompt` had to go.** It was always marked temporary; making a
   description mandatory turned the crudest thing in the app into the one users
   meet most. It is single-line, blocks the pdf.js render, and — the reason it
   was untenable — browsers suppress it after repeated use, which for a required
   field means pin placement silently stops working. Replaced with a proper
   modal, which upgrades the Text tool for free.
2. **The dialog dismissed itself with the tap that opened it.** The prompt opens
   during `pointerdown`; by the time `click` was dispatched the backdrop had
   rendered under the cursor and took it. Intermittent — it depended on whether
   React had committed first — so it would have been reported as "sometimes pins
   do not work". Fixed in `useBackdropDismiss`: a backdrop click only counts if
   the gesture *began* on the backdrop.
3. **The text field lost focus to the tail of that same gesture.**
   `document.activeElement` was `BODY` and everything typed went nowhere. On a
   desktop that is one extra click; on an iPad it means no keyboard, turning the
   most repeated action in the product into two taps. Fixed in `useAutoFocus`.

A fourth came out of the verify script rather than the browser: `latestBySheet`
compared timestamps with `>`, so two changes inside the same millisecond
resolved to the OLDER one. Placing a pin and immediately dragging it does
exactly that on a fast machine, and the panel would have reported "added" for a
markup the user had just moved. Now `>=` with append order, in both adapters,
and noted for the SQL version.

**Verified.** `npm run verify` — 26/26 (10 sealing, 16 rules and attribution).
In the browser: the prompt appears with pin-specific wording and a disabled
confirm; whitespace keeps it disabled; a described pin saves and is logged as
"this device added it"; a seeded pre-rule pin shows amber on the sheet, an
inline reason in the panel, and repairs cleanly to a `update / Describe` log
entry; the export confirmation reads "1 pin has no description" with correct
singular grammar. Build clean, lint 10 warnings (all pre-existing patterns).

**Documentation.** `REQUIREMENTS.md` is now **v1.4** — D16 and D17 added,
FR-3.10 to FR-3.12, FR-6.11 and FR-11.0 new.

### 2026-09-18 (debug pass) — five defects found and fixed before the PR

A deliberate review-and-test pass over everything added today, rather than
trusting that it worked because the happy path did. Four of the five were real,
and three of them were the kind that only show up on someone else's machine.

**1. `begin()` could lose a tap silently.** It became `async` when placing a pin
started asking for a description first, so a throw inside it turned into an
unhandled rejection instead of an error anyone would see. The selection branch
sat outside the `try` and calls `toClampedPdfPoint`, which asserts its
argument's coordinate space. The whole body is now guarded.

**2. `setPointerCapture` could throw away the gesture.** It raises
`NotFoundError` when the pointer id is not currently active — a fast tap whose
pointer was already released, a stylus the browser re-issued under a new id, a
synthetic event. The existing `?.` guards the method being *missing*, not
*throwing*. Because capture runs BEFORE the gesture reaches the hook, a throw
lost the entire tap and the drawing simply would not respond. Wrapped: capture
is an enhancement, and losing it costs far less than losing the gesture.

**3. Rule de-duplication did not survive hot reload.** Editing a rule file
re-runs the barrel with a brand new class object, so the identity check let a
duplicate through and the panel reported one missing description twice. Now
identity **plus** class name, with the name check confined to development —
because a minifier renames classes, and two rules collapsing to the same short
name would silently drop one in production.

**4. `listForAnnotation` ordered ties arbitrarily.** The same millisecond
problem already fixed in `latestBySheet`, still present in its neighbour. ISO
timestamps resolve to the millisecond and several changes routinely land inside
one — clearing a sheet records every removal in a tight loop. "The most recent
change" could be any of them. Now sorted by timestamp with append order as the
tiebreak, in both adapters, and noted for the SQL version.

Two of these were caught by the verify script rather than the browser, which is
the argument for having written it.

**5. Undo and redo were not audited.** They replay a stored write straight to
the repository, walking past the recording step — so the log would keep
reporting an edit that had just been reversed, and "last updated by" would
describe something no longer true. Fixed by adding `Command.affects()`: a
non-required method with a safe default of `[]`, overridden by the four
concrete commands. `EditorService` records against whatever the command says it
touched, so a fifth command type is audited the moment it answers the question —
no conditional anywhere.

**Also fixed, cosmetic but not trivial:** the Undo button stayed lit
immediately after issuing a flattened PDF. Clicking it was harmless, but a
live-looking Undo is the wrong thing to show at the exact moment a user has been
told their work is now permanent. The history is cleared out of band by issuing
(and by opening another drawing), so the undo state now re-reads on those too.

**Checked and NOT a defect:** a batch of `useServices() must be called inside a
<ServiceContainer>` errors in the console turned out to be Vite hot-reload
artifacts from editing the context module with the page open. A fresh tab loads
with a completely clean console.

**Final state.** `npm run verify` 28/28 (10 sealing, 18 rules and attribution).
Build clean. Lint 18 warnings, all in two known categories: the deliberate
`revision` / `sealedIds` memo dependencies that the linter cannot see are
load-bearing, and `only-export-components` on files that export a hook beside a
component.

Browser pass on a two-sheet drawing: pin and callout prompts each carry their
own wording and field type; whitespace keeps the confirm disabled; Escape and
Cancel create nothing; a described pin saves and logs as "this device added it";
sheets keep separate annotations and separate logs; undo removes the pin and
records the undo; a flattened export completes, writes `exportedBy: "this
device"`, seals its markups and disables Undo.

### 2026-09-23 — Photographs, and an interface that looks like a product

Two pieces: the seventh markup type, and a redesign ahead of the demo.

**Photos cost four files and four registration lines.** `PhotoMarkup`,
`PhotoMarker`, `PhotoTool`, `photoWriter` — exactly what ARCHITECTURE.md has
claimed since Sprint 1. No existing annotation type, service, repository,
overlay or panel was edited. The tool rail and the properties panel picked it up
on their own, because both read registries rather than lists.

**What was new was a port, not an edit.** Image bytes cannot go in the
annotation: `localStorage` is ~5MB for the whole origin and one iPad photo is
3–5MB, so the first photo of the first walk would exhaust it mid-save. So
`MediaStore` is its own port on IndexedDB, and the annotation carries a
`MediaRef` — key, MIME type, dimensions. That is already the Sprint 2 shape,
where the key becomes an S3 key (NFR-5).

**Every image is re-encoded to JPEG**, which solves three things in one pass:
size (1600px longest edge, NFR-4), format (PDF embeds only JPEG and PNG, and an
iPhone hands you HEIC), and EXIF orientation. The third would only have shown up
at a demo — a desktop file picker never produces a rotation flag, so every
portrait phone photo would have exported on its side.

**One writer had to become async.** `pdfDoc.embedJpg` reads bytes.
`PdfWriterRegistry.write` now awaits whatever a writer returns; `await` on a
non-promise resolves immediately, so the other six were untouched. Both
exporters' write loops changed from `forEach` to an indexed `for`, because
`forEach` cannot await — it would have scheduled the writes and saved the
document before any photo finished, producing an export with every photo
missing.

**The coordinate discipline caught a real bug during testing.** The first
`PhotoMarker` passed `{ x, y }` object literals to `project`, and
`assertInstanceOf` threw immediately with the coordinate-space hint. That is
precisely the class of fault the nominal typing exists for — screen and document
coordinates silently mixed. Fixed by giving `PhotoMarkup` a `getCorners()` that
returns real `PdfPoint`s, so the rule is enforced in the model rather than
remembered at each call site.

**Interface.** Rebuilt as a field tool rather than a test harness: dark chrome
so the drawing is the brightest thing on screen, a vertical icon rail on the
left where a tablet-holding thumb reaches, 44px minimum targets, one accent
(the markup red) so the status colours keep meaning what they mean, and IBM Plex
Sans + JetBrains Mono to match the proposal deck. Icons are drawn in `Icon.jsx`
rather than installed — a generic set has no glyph for a revision cloud that a
superintendent would recognise. Responsive to 900px, where the panel becomes a
slide-over.

**Verified in the browser, end to end.** PNG upload transcoded to JPEG (33KB →
13.6KB), stored in IndexedDB, rendered on the sheet, survived a page reload, and
exported — confirmed by re-opening the exported file in the app, where pdf.js
reports one real annotation, and by `/DCTDecode` plus a JPEG SOI marker in the
bytes. Stored point identical through a 90° rotation and a zoom
(220.00, 387.17 both times) while the screen position moved.

`npm run verify` 28/28. Build clean. Lint 22 warnings, all in the three known
categories and none new.

**Not done:** deleting a photo markup does not yet remove its blob from the
media store, so an orphan is left behind. Harmless at this scale and a
deliberate deferral — the clean fix is a `MediaStore` sweep at document close,
which belongs with the Sprint 2 S3 work rather than bolted on now.

### 2026-09-23 (later) — a silent data-loss bug, a cloud that was a wave, resizing

**The caption bug was real, and worse than reported.** Fields committed on
`blur`, chosen so an edit is one undo step rather than one per keystroke. What
that missed is that `blur` does not fire when a focused element is removed from
the DOM. So typing a caption and then closing the panel, selecting another
markup, or changing sheets discarded it silently.

It was never only captions — the pin **description** and the callout **text**
had the same hole, on the field a user is most likely to be in the middle of.
Reproduced exactly: type, click the panel's close button, edit gone.

`useCommitOnBlur` closes it. The subtle part is not the unmount case but the
SELECTION case: the panel does not unmount when you pick a different markup, it
re-renders, so a naive flush would apply the text you typed for photo A onto
photo B. The keystroke therefore stores `{ commit, value }` together, capturing
the commit closure from the render the user was actually typing in. Every flush
path — blur, selection change, unmount — replays that same pair and cannot write
to the wrong annotation.

**The cloud was drawing a wave.** Each bump was an exact semicircle laid end to
end, which meets the edge at a right angle and flows smoothly into the next —
a decorative border, not a revision cloud. Two things were wrong and both had to
change:

* **The sweep.** A cloud bump is a MAJOR arc, about 240 degrees, so the outline
  curves back toward the edge and meets the next bump at a cusp. `scallopArcs`
  now derives the radius and centre offset from the sweep, and `sweep = PI`
  collapses to exactly the old semicircle — so it is a generalisation, not a
  rewrite.
* **The size.** The radius was a flat 9pt whatever the cloud's size, so a large
  one got about seventeen bumps an edge and read as a coil. It is now derived
  from the perimeter for a roughly constant bump COUNT, which is the drafting
  convention and is what makes a small cloud and a large one read as the same
  symbol.

Then the screen renderer had to change too. `A rx ry rot large-arc sweep x y`
does not say which circle to use: two endpoints and a radius admit two circles,
and the flags pick one of four arcs. That was unambiguous enough to reason about
while every bump was a semicircle; with a 240-degree bump the plausible flag
pair selects the major arc on the MIRRORED circle and every bump renders as a
loop crossing its own base. `CloudMarker` now draws the same Béziers the
exporter does, via `arcToBeziers` — no flags, no ambiguity, and the
shared-geometry promise becomes literal rather than approximate.

`arcToBeziers` also had to stop splitting every arc into two segments. That was
right for a semicircle; 120 degrees per cubic is well outside where the
approximation holds, and the exported bumps would have come out lopsided while
looking correct on screen. The split is now derived from the sweep.

**Resizing is a capability, not a feature.** `scaledBy(factor)` on the four
types that have a size — photo, text, and the two-point shapes plus ink — and
`EditorService.resize` routes it through the same single write path, so a resize
is one undo step, is refused on issued work by the same policy, and is recorded
with the same attribution. The panel offers the control to anything that
implements the method, exactly as it offers a description box to anything with
`withLabel`. A pin has no size, implements nothing, and no control appears.

Everything scales about its ANCHOR rather than its centre: a photo grows from
the corner that was tapped and an arrow from its tail, because both mean
something at the point the user put them. Growing about the centre would walk
the markup off the defect it describes. The step is 1.2 and its reciprocal, so a
press each way returns to exactly where it started — verified.

**Every SCRUM-XX reference is gone**, from the coordinate inspector's on-screen
text and from the source comments.

**Verified.** `npm run verify` 32/32 (10 sealing, 22 rules, attribution and
resize). In the browser: typing a caption then closing the panel now SAVES; the
cloud draws as puffy bumps at both large and small sizes; photo 160→230pt, text
12→21pt, cloud 455×179→316×124→455×179 exactly; and an export containing a
photo, a callout and a cloud re-opens with all three readable by pdf.js and the
JPEG embedded. Build clean, lint 22 warnings — the same three pre-existing
categories, none new.

### 2026-09-23 (evening) — the cloud, properly this time

The user reported the exported cloud as a row of crossed loops and the caption
as missing. Both turned out to be my own regressions from earlier the same day,
and one of them I introduced while "fixing" the other.

**The caption was never a rendering fault.** It was the commit-on-blur data loss
fixed earlier in the day: the caption was being discarded before it ever reached
the export, so the writer correctly drew no caption band for an empty string.
With that fixed, the band renders.

**The cloud was two faults stacked.** Raising the bump sweep from 180 to 240
degrees was right in principle, but I also swapped `from` and `to` on the
strength of a hand calculation that used the wrong outward normal. Every arc
then ran BACKWARDS along its own chord, so bump i ended where bump i-1 started.

That hid itself well: the SVG renderer just continues the path, and the absolute
Bezier control points still described bump-shaped curves, so the screen looked
plausible. The PDF writer emits an explicit lineto between arcs, so there the
same geometry came out as teardrops with straight lines slashing the corners —
visible only after exporting and opening the file. Exactly the shape of bug the
shared-geometry module was supposed to prevent, reintroduced by hand.

**Stopped guessing.** Built a scratch page rendering nine sweep-and-count
combinations side by side and looked at them. The first version of that page was
itself wrong — built in screen coordinates while the real code works in PDF
space, which flips the handedness and made all nine look equally broken. Once it
matched the real convention, the answer was obvious: the original traversal
order was correct, and **200 degrees** gives round full lobes with clean cusps.
240 is past the point where each bump's base pinches inward and the outline
reads as a flower.

**Two new checks assert the geometry directly**, where neither renderer can hide
it: consecutive bumps must share an endpoint to within a thousandth of a point
and the outline must close, and every bump's apex must sit further from the
shape's centre than its own chord. Either one fails immediately on the swap.

**Also:** the caption now scales with the photo's width rather than sitting at a
fixed 9pt — photos are resizable now, so a constant size was never going to
hold — and a photo's `/Contents` carries just the caption instead of three lines
including the pixel dimensions.

**On the yellow box.** That is the PDF viewer's own annotation popup, drawn by
Chrome for any annotation carrying `/Contents`. It is not ours to style. It also
cannot appear in the ISSUED file: flattening removes the annotation objects
entirely, verified at 0 live annotations on re-open. The file showing a popup
was a Working copy.

Verified: issued export now matches the editable view exactly — both clouds,
the caption, no popup. `npm run verify` 34/34. Build clean, lint unchanged.

---

## Issuing a drawing that already has markups on it

**Reported:** export a working copy, reopen it, press Issue — "Nothing to
export — no markups yet", about a sheet visibly covered in marks.

A sheet id is `filename#pageIndex`. Exporting renames the file, so reopening
`drawing-marked-up.pdf` looks up a sheet nobody has ever drawn on: our count
came back 0. The flattener underneath was perfectly capable of burning in the
markups the *file* was carrying — it was never asked, because the gate in
`useExport` refused on our count alone.

Two populations of markup, equal on a first export and divergent on a re-issue:
`annotationCount` is what we hold and can seal; `flattenedCount` is what
actually reached the page, including whatever the file arrived with. The
exporter now reports the second, and the gate refuses only when both are zero.

`SheetExporter` **widened** rather than changed: an exporter may return bytes,
as `PdfLibSheetExporter` still does untouched, or `{ bytes, flattenedCount,
flattenedPages }`. `ExportService` normalises both, so the new information is
opt-in and the native path could not be disturbed by it.

The success message now reports what was burned in rather than what we
contributed — "exported 0 markups" about a file full of them was simply false.

## Seeing what a pin is for on an issued PDF

**Reported:** "in the flat, i cannot see what the pin is for, i can't see the
description and stuff, please make it like fieldwire".

A pin's description lived only in the annotation's `/Contents`, which Acrobat
shows on hover. Flattening removes the annotation — that is the whole point of
flattening — so the issued file showed a red circle with a number in it and
nothing anywhere to say what the number meant.

**First attempt: a schedule instead of a label.** The reasoning was that
sentences on the architect's linework bury the drawing, and that the canvas
draws a bare numbered circle so a label in the export only would break the
"export matches the editable view" promise.

**Overruled, correctly.** "i need the pin description to show, or else how would
we know if that thing is done or verified after completion" — somebody walking
the site with a printed sheet has to read the item AT the pin. A schedule on
another page does not answer "is this one done?" while standing in the room.

Both now exist: the label answers "what is this mark", the schedule answers
"what is outstanding across the set".

**A second bug, found on the way.** Pins were numbered by their position in the
sheet's annotation list, which holds every markup. A pin drawn after two boxes
exported as "Punch item 3" — and deleting a box silently renumbered it, on a
document somebody had already printed and walked the site with. `assignOrdinals`
now counts each kind separately, across the whole set, and the same map feeds
both the pin writer and the schedule, so the two cannot disagree.

New: `domain/punchlist/` (`PunchListEntry`, `PunchListRegistry`,
`assignOrdinals`) and `infrastructure/export/PunchListPageWriter`. A markup type
joins the schedule by registering a builder — `Pin.js` was not touched, and the
whole folder can be deleted without breaking it. The schedule is on by default
for a flattened export and off with `new FlattenedSheetExporter({ punchList: null })`.

**On type scaling.** Scaling font sizes with the sheet like everything else
turned 10pt body into 42pt on ARCH D — half an inch tall — and cost a page.
Space scales with the paper; type is sized for a reader at arm's length, and the
reader does not step back because the sheet got bigger. Type now scales as the
square root, capped: ARCH D lands around 21pt.

Verified: `npm run verify` 54/54 (10 sealing + 24 rules/attribution + 8 re-issue
+ 12 punch list). The two new suites drive the real flattener against real PDFs
and read the text back out of the produced file rather than asserting against
the layout code. Build clean, lint unchanged at 22 pre-existing warnings.
Confirmed visually: pin "1" on the plan, row 1 of the schedule, same item.

## The description, on the drawing

The label is drawn beside each pin: the description wrapped to at most three
lines, and the status as a tag — `OPEN`, `READY FOR REVIEW`, `CLOSED` — so
"is this done?" is answerable from the paper alone.

**It had to go on both sides.** An export-only label would have broken the
promise that the issued PDF matches what you see while marking up. So the
layout lives once in `domain/annotations/geometry/pinLabel.js` and is drawn
twice: `PinLabel.jsx` in SVG, `pinLabelOps.js` in PDF operators. Neither decides
where anything goes — both ask. That is the same arrangement the cloud ended up
with after it drifted, for the same reason.

The layout returns PDF space, where **Y is up**, and the SVG side negates it. A
sign error there is invisible on screen and wrong in the export, so
`verify-pin-label.mjs` asserts the geometry directly: first line above last,
status tag last, box straddling the pin, every baseline inside the box.
Confirmed by flipping the sign on purpose — two checks fail, and pass again when
restored.

**A bug this introduced, caught by the existing suite.** `pinLabelOps` measures
with pdf-lib's `widthOfTextAtSize`, which THROWS on anything outside WinAnsi —
so an emoji pasted into a punch item no longer produced a bad label, it failed
the entire export. Sanitizing on the PDF side alone would have been worse: the
canvas would measure a different string and wrap at a different word. The fold
happens once in the shared layout, before anything is measured, so both
renderers work from identical text. Accented Latin survives; WinAnsi covers it.

Verified visually, canvas against export: same wrap point, same box, same leader,
same tag. `npm run verify` 66/66. Build clean, lint unchanged at 22.
