# Working offline — design

SCRUM-59 (story) with SCRUM-85, 86 and 87. Requirements FR-7.1 to FR-7.3 and
decision D9: *offline read and create, queued sync, server wins on conflict
with a visible conflict list.*

## Why

Basements and stairwells have no signal. A punch walk happens exactly there,
and a tool that needs bars is a tool left in the truck. Today a dropped
connection in server mode stops everything: a new pin is refused with "Cannot
reach the Punch List server", and a reload shows a blank page.

## Goals

1. **Previously opened work opens with no connection** (FR-7.1, SCRUM-85): the
   app itself, the project, its drawing list, any drawing opened on this
   device before, its sheets' markups, seals, sheet names and photos.
2. **Items can be created and edited offline** (FR-7.2, SCRUM-86): every
   markup type, item fields and status (as the person's role allows), deletes,
   comments, an item's photos and photo markups. Each change is kept on the
   device and sent, in order, when the server answers again.
3. **The server wins, visibly** (FR-7.3, SCRUM-87): a queued change to an item
   someone else changed, deleted or issued in the meantime is not applied. It
   is listed with the reason, and the server's copy is shown.
4. **The person can always see the state**: offline, how many changes are
   waiting, syncing, and what was not applied.

## Non-goals

- **Issuing offline.** An issue locks items for everyone (D5); doing it from a
  device the server cannot hear would let a teammate edit an item after it
  was issued. Issuing is refused while offline, and while changes made offline
  are still waiting, so the PDF always matches what everyone sees.
- Library and project changes offline: uploading drawings or revisions,
  renaming sheets, members, bookmarks, Recently deleted, voiding an issue.
  Each already says it failed; nothing is queued.
- Field-level merging. The unit of conflict is the item: server wins for the
  whole item.
- Drawings never opened on this device, and browser mode (already local).

## Constraints

- Three tiers; domain imports nothing; only `ServiceContainer.jsx` imports
  infrastructure; new behaviour arrives as new files (docs/ARCHITECTURE.md).
- iPad Safari is the primary device (NFR-1): no Background Sync API, so
  syncing is driven by the page.
- Every write already goes through `EditorService` and is checked, undoable
  and recorded. Offline must not add a second write path.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | **Service worker only** — cache every GET, queue every write in the worker | Simple wiring, but the worker cannot tell which sheet a write belongs to, whether an item was issued, or what changed since — so no overlay of pending work on cached reads and no meaningful conflict check. Background Sync is missing on iPad Safari |
| B | **Domain decorators only** — an offline cache behind each of ~15 ports | Precise, but ~30 read methods would each need their own serialisation, and the app shell still needs a worker to load with no connection |
| C | **Both, split by job** *(chosen)* | The worker keeps the app shell and the last answer to each read; domain decorators own the work itself — markups, history, comments, item photos, photos — with a queue, local copies, and a sync that checks each change against the server first |

C keeps the clever part testable in Node, in the domain, and leaves the
worker deliberately dumb.

## Design

### The service worker (`web/public/sw.js`)

- **App shell**: navigations are network-first and fall back to the cached
  `/`; other same-origin GETs (scripts, styles, the pdf.js worker) are
  network-first with a cached fallback. When it first takes control, the page
  sends it the URLs it already loaded, so the very first visit is cached too.
- **API reads**: network-first, falling back to the last good answer when the
  network fails or a gateway answers 502/503/504 for a dead server. Drawings
  and photos are immutable by id, so they are cache-first.
- **Network-only**: markups by sheet, the project's items, seals and
  `/api/health`. The domain keeps its own copies of these, which it updates on
  every write as well as every read, so they are never staler than the last
  thing this device did.
- **Privacy**: signing in, registering, signing out, or a 401 from the session
  endpoints empties the API caches, so one person's cached data is never
  shown to the next.
- Registered only in server mode, so the browser-mode end-to-end tests run
  without it.

### The domain (`web/src/domain/offline/`)

- `ServerUnreachableError` — "nothing answered". `HttpJsonClient` already tells
  this case apart in its message; it now also throws this type, so callers can
  tell *offline* (keep the change) from *refused* (do not).
- `PendingChange` — one queued write: who made it, when, its kind, sheet and
  item, and for markups the item **before** (`base`) and **after** (`result`).
- `OfflineQueue` over a new `OfflineStore` port (an async JSON key-value
  store; IndexedDB in the browser, in memory in tests): the queue per person
  in order, the conflicts list, and the last known server copy of each sheet,
  each project's items and each sheet's seals.
- **Decorators** around the server stores, wired in `ServiceContainer`:
  `OfflineAnnotationRepository`, `OfflineChangeLogRepository`,
  `OfflineExportHistoryRepository`, `OfflineProjectRepository` (the project's
  items), `OfflineCommentRepository`, `OfflineItemPhotoRepository`,
  `OfflineMediaStore`. Each one:
  - **writes** to the server; if it is unreachable — or anything is already
    waiting, so order is kept — queues the change instead and succeeds;
  - **reads** from the server and records the answer as the last known copy;
    if unreachable, answers from that copy;
  - **overlays** this person's waiting changes on whatever it returns, so the
    sheet, the Tasks tab, the history and the thread all show them.
- `SyncService` replays the queue in order, one tab at a time (Web Locks):
  - a markup change is applied only if the server's copy is still the `base`
    it was made from and the item has not been issued since. If the server
    already shows the `result`, it counts as done (a retry is harmless);
  - otherwise the change becomes a **conflict** — "changed by someone else",
    "deleted on the server", "issued", "your role no longer allows this" —
    and every later change to the same item is folded into it, with its
    history entries dropped (they describe changes that did not happen);
  - comments, item photos and photo uploads are replayed with the ids and
    times they were made with, so a retry is not a second comment and history
    shows when the work was done, not when it synced;
  - "unreachable" or a server error stops the run and keeps the change for
    the next one. Refusals (4xx) become conflicts.
- `OfflineStatus` — online or offline, syncing, what is waiting, the
  conflicts, the last error; observable, read by the presentation.

### The presentation (`web/src/presentation/offline/`)

- `SyncStatus` in the top bar: hidden when online with nothing waiting;
  otherwise **Offline**, **Offline · 3 waiting**, **Syncing…**, **3 waiting**,
  or **2 not applied**. It opens `SyncPanel`: what is waiting, what was not
  applied and why (each dismissable), and **Sync now**.
- `useSyncStatus` drives syncing: when the browser says it is online, every
  15 seconds while anything is waiting or the server is unreachable, and on
  **Sync now**. After a sync that changed anything, the screens re-read the
  way they do when the person returns to the tab.

### Edits to existing files (the seams)

- `HttpJsonClient`: throw `ServerUnreachableError` (same messages).
- `HttpCommentRepository.post` and `HttpItemPhotoRepository.add` accept an
  optional id (and a comment its time), so a queued one keeps them.
- `ServiceContainer`: the server stores are wrapped once more, as they are
  already wrapped for the one-time upload; `offline` is exposed.
- `HttpMediaStore.upload` may be told the project, since a photo taken
  offline can sync after another project was opened.
- `App.jsx`: `<SyncStatus />` in the top bar, beside the session menu.

Not in this change: a web app manifest for adding the app to the iPad's Home
Screen (NFR-1). The worker already keeps the app; the manifest needs an icon
set designed for it.

## Left to the builder

Wording of each reason, the exact sync interval, and what each waiting change
is called in the panel.
