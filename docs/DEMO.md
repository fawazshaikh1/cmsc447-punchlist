# Demo — ten minutes, start to finish

A walk through the whole product as one job site would use it: the project
manager sets up and marks up on a laptop, a subcontractor works the same items
from a tablet, and the drawing is issued at the end.

## Before you start (5 minutes, once)

1. Postgres running, then the API and the app — see the README:
   `cd backend && go run .` and `cd web && npm run dev`.
2. Two windows side by side: a normal one (**the PM**) and a private one, or a
   second browser (**the sub**). They must not share cookies.
3. Have `web/public/sample-drawing-set.pdf` to hand, and one photo to upload.

## 1. Set up the job — the PM (1 min)

- **Create account**: name, company, title, and a passphrase of 15+
  characters. *A passphrase is easier to type on site than symbols.*
- **Start a project**: "Engineering Building". You are its admin.
- **Open drawing** → the sample set. Four sheets, and a moment after it opens
  the sheet picker names them from their title blocks: *A-101 · LEVEL 1 FLOOR
  PLAN*, A-102, A-201, A-601. **Rename this sheet…** at the foot of the picker
  is there for a title block that says nothing useful. It is saved to the
  project as it opens: everyone on it can now open it from
  **Drawings**, on any device, without the file.

## 2. Raise punch items (2 min)

- **Pin** → tap a spot → "What needs fixing?" → *Fire door closer missing*.
  The pin is numbered 1, and the rail is back on **Select** with the pin open
  — no trip to the rail to edit what you just placed.
- **Box**, **Cloud** and **Arrow**: drag on the sheet. Double-click **Box** to
  keep it on for several boxes, then Esc. The keys work too: P, B, C, A, and V
  for Select. **Photo**: tap, choose a
  file, *Place photo*.
- Select the pin. In **Assignment**: trade *Doors*, company *Metro Drywall*,
  **Assigned to** — the project's people are offered — and a due date last
  week. The pin turns overdue, on the sheet and in the panel.
- Undo and redo the last few steps: every change is reversible.

*Point to make:* zoom to 400%, rotate, pinch on a tablet — open **Coordinate
check** at the foot of the panel: the stored PDF points never move, and every
one round-trips exactly. That is the core technical risk of the project,
proven.

## 3. The punch list (1 min)

- Panel → **Punch list**. Every item in the project, numbered like the pins
  and named by its sheet — *A-101 · Open*.
- Filter **Overdue**, then a company, then search "door". Tap an item: it goes
  to its sheet and selects it.

## 3b. The Tasks tab (1 min)

- **Tasks** in the top bar: every task in the project, grouped by sheet. Sort
  by priority; group by company. Tick two, set them to *Ready for review* —
  one **Undo** puts both back.
- **New task → Off a sheet**: *Order replacement ceiling tiles*, High. It is
  G-1. **Place on a sheet** → A-102: the sheet opens with it selected.
- **New task → On a sheet** → A-201, *Cracked glazing at storefront*: the sheet
  opens with Pin armed; tap, and the description is already there.
- **Export CSV** and open it in Excel.

## 3c. Talk about a task, find a sheet (1 min)

- Open a task: under its details, **Comment** — *Closer on order, fitting
  Thursday.* The sub (step 4) answers with **Reply**; the Tasks tab shows 💬 2.
- Comment on an issued (🔒) task: allowed — its fields are still locked.
- ☆ beside the sheet picker stars the sheet. **Bookmarks** → type "a101": A-101
  opens, even on the other drawing; the starred sheet is one tap back.

## 3d. Put an accident right (1 min)

- Open a task that is *Ready for review* and set it back to **Open**: it asks
  why. Type *Bracket still loose — re-anchor it*: the task's comments now say
  "Sent back from Ready for review to Open: …".
- Tick a test task and delete it. **Recently deleted** shows it with who
  deleted it and when; **Restore** brings it back with the same number.
- **Issue history**: every issued PDF. **Void issue** warns that sent copies
  cannot be recalled and asks why; the issued tasks it alone locked unlock.

## 4. Bring in the subcontractor (2 min)

- PM: account menu (top right) → **People on this project**. The sub must have
  an account first — in the second window, **Create account** as them.
- PM adds them by email as **Collaborator**.
- Sub: sign in → the project → tap the drawing in the list — no file needed. They see every item and
  photo the PM made. Their tool rail is **Select** and **Photo** only; Delete,
  Issue PDF and Clear sheet are gone; dragging a pin does nothing.
- Sub adds a photo. PM clicks back into their window: it appears — the sheet
  re-reads when you return to it.
- Sub selects one of their items → **Add photo** under its details. The photo
  is the item's own: it follows the item, and it is on the item's page when
  the drawing is issued. The sub can remove their own photos, not the PM's.
- Sub: Punch list → **Assigned to me** shows just their items.

*Point to make:* the hiding is a courtesy. The server checks the role on every
request — in DevTools, a collaborator's direct `PUT` to `/api/annotations/…`
comes back `403` with the reason.

## 4b. A revised set arrives — the PM (1 min)

- **Drawings** → **Upload revision** on the set's row → the revised PDF (for
  the demo, the same file will do). It is saved as *sample-drawing-set (rev
  2).pdf* and opens; the list marks it **Rev 2** and the old set
  **Superseded**.
- A banner offers to carry the open items forward to the sheets with the same
  numbers. **Carry forward**: each arrives at the same spot, with its photos
  and comments, flagged *Sheet revised — check this item is still in the
  right place*. Look at one and press **Confirm location**. One **Undo** would
  have put them all back.
- Closed items, and any already issued, stay with the old set; the banner says
  which, and why.

## 4c. No signal — working offline (1 min)

- Cut the connection: stop the API (Ctrl+C in its terminal). On a real iPad,
  Airplane Mode does the same.
- Keep working: add a pin, set its trade, comment on it. Each appears at once,
  and the top bar says **Offline · 3 waiting** — tap it to see what is kept on
  the device.
- Reload the page: the app, the project, the drawing and the waiting work all
  come back with no server at all.
- Start the API again. Within a few seconds the changes are sent, in order; the
  other window shows them, and the item's history says when each was made, not
  when it synced.

*Point to make:* the server wins. Had someone changed, deleted or issued the
same item meanwhile, their version would stay and the change would be listed
under **Not applied**, with why. Issuing waits for the connection, so a PDF
never shows what the server has not got.

## 5. Issue the drawing — the PM (2 min)

- **Working copy**: markups stay selectable and repliable in Acrobat. Reopen
  that file here: the markups come back live, as the same items — not copies.
- **Issue PDF** → the confirmation counts what will be locked → issue. Open
  the PDF: markups painted in, a punch list page appended with each item's sheet
  number, trade, company and due date, issued by the PM by name — then a page
  for each item, with its photos and who took them.
- Back in the app, the issued items are read-only, with the reason, and undo
  cannot reach behind the issue.

## 6. Questions you will get

| Question | Answer |
|---|---|
| Where is the data? | PostgreSQL behind a Go API; photos too. `npm run dev:browser` runs with no server at all. |
| How are passwords stored? | PBKDF2-SHA256, 600,000 iterations, a random salt each. Sessions are HttpOnly cookies; the database holds only their digest. |
| What stops a collaborator editing? | The server: every write is checked against the role on that project (`backend/access.go`). |
| How do you add a markup type? | A new class, a marker component and an export writer, each registering itself — no existing file changes. See ARCHITECTURE.md. |
| How is it tested? | 26 domain suites (`npm run verify`), Go integration tests against a real Postgres, and both on every pull request in GitHub Actions. |
