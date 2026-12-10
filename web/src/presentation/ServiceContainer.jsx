import { createContext, useContext, useMemo } from 'react';

import { CommandHistory } from '../domain/commands';
import { StaticIdentityProvider } from '../domain/identity/StaticIdentityProvider';
import { CommentThreadsSection } from '../domain/itempages';
import {
  BrowserUploadService,
  UploadingAnnotationRepository,
  UploadingChangeLogRepository,
  UploadingExportHistoryRepository,
  UploadingMediaStore,
} from '../domain/upload';
import {
  ActiveSeals,
  CompositeEditPolicy,
  RoleEditPolicy,
  SealedByExportPolicy,
} from '../domain/policy';
import { AnnotationService } from '../domain/services/AnnotationService';
import { EditorService } from '../domain/services/EditorService';
import { ExportService } from '../domain/services/ExportService';
import { ReportService } from '../domain/services/ReportService';
import { WorkingCopyService } from '../domain/services/WorkingCopyService';
import { PdfJsDocumentSource } from '../infrastructure/pdf/PdfJsDocumentSource';
import { IndexedDbMediaStore } from '../infrastructure/media/IndexedDbMediaStore';
import { HttpMediaStore } from '../infrastructure/media/HttpMediaStore';
import { CanvasImageProcessor } from '../infrastructure/media/CanvasImageProcessor';
import { MediaUrlCache } from './media/MediaUrlCache';
import { PdfLibSheetExporter, FlattenedSheetExporter, PunchListPageWriter, PunchListDetailWriter } from '../infrastructure/export';
import { PdfLibWorkingCopyReader } from '../infrastructure/workingcopy/PdfLibWorkingCopyReader';
import { PdfLibReportRenderer } from '../infrastructure/reports';
import { LocalStorageAnnotationRepository } from '../infrastructure/persistence/LocalStorageAnnotationRepository';
import { LocalStorageChangeLogRepository } from '../infrastructure/persistence/LocalStorageChangeLogRepository';
import { LocalStorageExportHistoryRepository } from '../infrastructure/persistence/LocalStorageExportHistoryRepository';
import { HttpAnnotationRepository } from '../infrastructure/persistence/HttpAnnotationRepository';
import { HttpChangeLogRepository } from '../infrastructure/persistence/HttpChangeLogRepository';
import { HttpExportHistoryRepository } from '../infrastructure/persistence/HttpExportHistoryRepository';
import { LocalStorageUploadLedger } from '../infrastructure/persistence/LocalStorageUploadLedger';
import { CryptoIdGenerator } from '../infrastructure/identity/CryptoIdGenerator';
import { SessionIdentityProvider } from '../infrastructure/identity/SessionIdentityProvider';
import { HttpAccountRepository } from '../infrastructure/auth/HttpAccountRepository';
import { HttpProjectRepository } from '../infrastructure/auth/HttpProjectRepository';
import { HttpProjectRemover } from '../infrastructure/auth/HttpProjectRemover';
import { HttpDrawingLibrary } from '../infrastructure/library/HttpDrawingLibrary';
import { HttpSheetNameRepository } from '../infrastructure/sheets/HttpSheetNameRepository';
import { PdfJsSheetNameDetector } from '../infrastructure/pdf/PdfJsSheetNameDetector';
import { HttpTaskRepository } from '../infrastructure/tasks/HttpTaskRepository';
import { HttpCommentRepository } from '../infrastructure/comments/HttpCommentRepository';
import { HttpBookmarkRepository } from '../infrastructure/bookmarks/HttpBookmarkRepository';
import { HttpTrashRepository } from '../infrastructure/reversals/HttpTrashRepository';
import { HttpIssueRepository } from '../infrastructure/reversals/HttpIssueRepository';
import { HttpItemPhotoRepository } from '../infrastructure/itemphotos/HttpItemPhotoRepository';
import { HttpRevisionRepository } from '../infrastructure/revisions/HttpRevisionRepository';
import { OfflineMode } from '../domain/offline';
import { IndexedDbOfflineStore } from '../infrastructure/offline/IndexedDbOfflineStore';
import { WebLocksSyncLock } from '../infrastructure/offline/WebLocksSyncLock';
import { HttpServerProbe } from '../infrastructure/offline/HttpServerProbe';
import { ServiceWorkerAppShell } from '../infrastructure/offline/ServiceWorkerAppShell';

/**
 * ===========================================================================
 * THE COMPOSITION ROOT
 * ===========================================================================
 * This is the ONE AND ONLY file that knows which concrete implementation backs
 * each contract. Every other file in the application depends on the abstract
 * base classes in `domain/`, so this is the single place to edit when an
 * implementation changes.
 *
 *   Persistence moves to the Go API by CONFIGURATION, not by a code change:
 *   start the app with `VITE_API_BASE=/api` and markups, change history and
 *   export history are read from and written to the server (SCRUM-41).
 *   Without it they stay in this browser, so working on the frontend does
 *   not require Go and Postgres to be running.
 *
 *   Sign-in comes with the server (SCRUM-42 to 47). In server mode the
 *   identity is the signed-in person on the open project
 *   (SessionIdentityProvider instead of StaticIdentityProvider), and
 *   RoleEditPolicy joins the permission model below. Browser mode has
 *   neither: nobody signs in there.
 *
 *   Testing a component against fakes is exactly this:
 *       <ServiceContainer repository={new InMemoryAnnotationRepository()}>
 *
 * Nothing else changes in any of those cases. That is the whole return on
 * routing every write through one service and every question through a port.
 *
 * >>> If you ever find yourself importing from `infrastructure/` anywhere other
 * >>> than this file, the dependency rule has been broken and the one-line swap
 * >>> above has quietly stopped being one line. That import is the thing to
 * >>> catch in code review.
 */
const ServiceContext = createContext(null);

/**
 * @param {object} props
 * @param {React.ReactNode} props.children
 * @param {import('../domain/ports/AnnotationRepository').AnnotationRepository} [props.repository]
 *        Override for tests. Defaults to local storage so pins survive reload.
 * @param {import('../domain/ports/DocumentSource').DocumentSource} [props.documentSource]
 *        Override for tests. Defaults to the pdf.js adapter.
 * @param {import('../domain/ports/SheetExporter').SheetExporter} [props.exporter]
 *        Override for tests. Defaults to the pdf-lib adapter.
 * @param {import('../domain/ports/ExportHistoryRepository').ExportHistoryRepository} [props.exportHistory]
 *        Override for tests. Defaults to local storage so seals survive reload.
 * @param {import('../domain/ports/ChangeLogRepository').ChangeLogRepository} [props.changeLog]
 *        Override for tests. Defaults to local storage.
 * @param {import('../domain/ports/MediaStore').MediaStore} [props.mediaStore]
 *        Override for tests. Defaults to IndexedDB, which unlike
 *        localStorage can hold a photograph without a size penalty.
 * @param {import('../domain/ports/IdentityProvider').IdentityProvider} [props.identity]
 *        Override for tests — pass a `StaticIdentityProvider(actor)` to work as
 *        a named user before sign-in exists. Defaults to anonymous.
 */
export function ServiceContainer({
  children,
  repository,
  documentSource,
  exporter,
  exportHistory,
  changeLog,
  identity,
  mediaStore,
}) {
  // useMemo, not a plain expression: these are stateful singletons. pdf.js holds
  // a Web Worker, the repository holds a cache and ActiveSeals holds
  // subscribers, so rebuilding them on every render would leak workers and drop
  // in-flight state.
  //
  // Note that the service constructors validate what they are handed against
  // the contracts — a mis-wiring throws HERE, at startup, with a message naming
  // the expected type, rather than three screens deep as "undefined is not a
  // function".
  const services = useMemo(() => {
    // WHERE MARKUPS AND THEIR HISTORY LIVE. The Go API by default —
    // VITE_API_BASE is `/api` in web/.env, proxied to the Go server by
    // vite.config.js — and this browser's local storage when started with
    // `npm run dev:browser`. All three switch together: markups on the server
    // with their history left on one tablet would split the audit trail from
    // the thing it describes.
    const api = import.meta.env?.VITE_API_BASE;
    const ids = new CryptoIdGenerator();

    // WHO IS WORKING. In server mode, the signed-in person on the project they
    // opened — presentation/session sets the project once it is chosen. In
    // browser mode nobody signs in, and the anonymous actor stands in (see
    // Actor for why that is a real object rather than null). Every write
    // already asks this and every record already stores the answer.
    const who = identity ?? (api ? new SessionIdentityProvider(api) : new StaticIdentityProvider());

    // WORKING OFFLINE (SCRUM-59). In server mode every store that holds the
    // person's work is wrapped once more — as it is already wrapped for the
    // one-time upload — so a change made with no connection is kept on this
    // device and sent when the server answers, and what was opened before
    // opens again. Nothing that uses the stores knows. See domain/offline.
    const offline = api
      ? new OfflineMode({
          store: new IndexedDbOfflineStore(),
          identity: who,
          ids,
          probe: new HttpServerProbe(api),
          lock: new WebLocksSyncLock(),
          shell: new ServiceWorkerAppShell('/sw.js'),
        })
      : null;

    const stores = api ? serverStores(api, offline) : browserStores();
    const repo = repository ?? stores.annotations;
    const exports_ = exportHistory ?? stores.exports;
    const log = changeLog ?? stores.changeLog;
    const annotations = new AnnotationService(repo, ids);

    // WHERE PHOTOGRAPHS LIVE. A separate store from annotations because the two
    // have nothing in common operationally — see MediaStore. On the server in
    // server mode (SCRUM-45), filed under the open project, with photos this
    // browser took earlier uploaded the first time they are shown; in this
    // browser otherwise.
    const media = mediaStore ?? (api ? serverMedia(api, who, offline) : new IndexedDbMediaStore());
    const imageProcessor = new CanvasImageProcessor();
    // Photos attached to punch items (SCRUM-88): in the panels, and on each
    // item's page in the issued PDF. Server mode only.
    const itemPhotos = api ? offline.itemPhotos(new HttpItemPhotoRepository(api)) : null;
    // Comments and replies (spec 7): in the item's panel, and printed on its
    // page in the issued PDF and the report (SRS 4.9.2). One object for all
    // three, because the offline wrapper replays what it holds exactly once.
    const comments = api ? offline.comments(new HttpCommentRepository(api)) : null;
    // What each item's page prints after its details, in both documents.
    const itemPageSections = [new CommentThreadsSection(comments)];

    // Object URLs, created once per photo and revoked together. Held here
    // rather than per component so the same photo on the sheet and in the
    // panel shares one URL rather than pinning the Blob twice.
    const mediaUrls = new MediaUrlCache(media);

    // Which markups on the open sheet have already been issued. Loaded from the
    // export history when a sheet opens, and added to when an export completes.
    // Lives here rather than in a hook because the policy below closes over it
    // and both must be the same object for the life of the session.
    const activeSeals = new ActiveSeals();

    // -----------------------------------------------------------------------
    // THE PERMISSION MODEL, IN FULL
    // -----------------------------------------------------------------------
    // Every write in the application passes this. Order matters only for which
    // reason a blocked user is shown first — the composite requires unanimous
    // consent regardless — so the most explanatory policy goes first.
    //
    // RoleEditPolicy reads the actor off the request, which EditorService
    // supplies from `who`. Server mode only: in browser mode the actor is
    // always anonymous, which has no role, and the policy would correctly
    // refuse everything.
    const policy = new CompositeEditPolicy([
      new SealedByExportPolicy(() => activeSeals.ids, (id) => activeSeals.issueOf(id)),
      ...(api ? [new RoleEditPolicy()] : []),
    ]);

    return {
      annotations,
      // Every write goes through this one object, so every change is checked,
      // validated, reversible and recorded. All four follow from there being
      // exactly one write path. See EditorService.
      editor: new EditorService(repo, {
        history: new CommandHistory(),
        policy,
        identity: who,
        changeLog: log,
        ids,
      }),
      documents: documentSource ?? new PdfJsDocumentSource(),
      // Brings back the markups a working copy carries when it is reopened,
      // so they are live and selectable rather than part of the page picture.
      workingCopies: new WorkingCopyService(new PdfLibWorkingCopyReader(), repo, {
        changeLog: log,
        media,
      }),
      identity: who,
      // Signing in and choosing a project. Null in browser mode, which is how
      // presentation/session knows there is nothing to sign in to.
      accounts: api ? new HttpAccountRepository(api) : null,
      projects: api ? offline.projects(new HttpProjectRepository(api)) : null,
      // Deleting a whole project — admins only, checked again by the server.
      projectRemover: api ? new HttpProjectRemover(api) : null,
      // The project's drawings, opened from any device (FR-10). Server mode only.
      library: api ? new HttpDrawingLibrary(api) : null,
      // What each sheet is called — "A-101 · LEVEL 1 FLOOR PLAN" — kept with
      // the project in server mode (spec 5.2), and read from title blocks in
      // either mode.
      sheetNames: api ? new HttpSheetNameRepository(api) : null,
      sheetNameDetector: new PdfJsSheetNameDetector(),
      // The Tasks tab's project-wide reads — locks, last changes, history
      // across sheets (spec 6). Server mode only, like the tab itself.
      tasks: api ? new HttpTaskRepository(api) : null,
      // Comments and replies, and each person's starred sheets (spec 7).
      comments,
      bookmarks: api ? new HttpBookmarkRepository(api) : null,
      // What admins can put right (spec 8): deleted markups, and voiding an issue.
      trash: api ? new HttpTrashRepository(api) : null,
      issues: api ? new HttpIssueRepository(api) : null,
      itemPhotos,
      // What is waiting to sync, what was not applied, and syncing it (SCRUM-87).
      // Null in browser mode, where nothing is ever waiting for a server.
      offline,
      // Which drawing replaces which (SCRUM-90).
      revisions: api ? new HttpRevisionRepository(api) : null,
      // Both read directly by the editor hook. Exposed because they are domain
      // ports — the presentation layer depending on them is the dependency rule
      // working, not a leak.
      exportHistory: exports_,
      changeLog: log,
      activeSeals,
      media,
      mediaUrls,
      /**
       * Downscales an image and stores it, returning what an annotation
       * carries. Exposed as one call so no caller can store the ORIGINAL by
       * doing the two steps separately — which would defeat every reason
       * the downscale exists (NFR-4).
       *
       * @param {Blob} blob
       * @returns {Promise<import('../domain/media/MediaRef').MediaRef>}
       */
      storePhoto: (blob) => imageProcessor.storeAsRef(blob, media),
      // Export runs in the browser today. When a 153-page set proves too large
      // to hold in memory, this becomes an HttpSheetExporter posting to a Go
      // job queue — a new adapter and this one line, because ExportService
      // depends on the SheetExporter contract rather than on pdf-lib.
      //
      // TWO export services, differing only in which SheetExporter they hold.
      // Neither knows how a markup reaches the page, or whether that way of
      // reaching it is permanent — each exporter answers `seals()` for itself.
      exports: new ExportService(
        annotations,
        exporter ?? new PdfLibSheetExporter({ media }),
        exports_,
        ids,
        { identity: who },
      ),
      exportsFlattened: new ExportService(
        annotations,
        // The schedule, then a page per item with its comments and photos
        // (SCRUM-88, SRS 4.9.2).
        new FlattenedSheetExporter({
          media,
          reports: [new PunchListPageWriter(), new PunchListDetailWriter({ itemPhotos, sections: itemPageSections })],
        }),
        exports_,
        ids,
        { identity: who },
      ),
      // The punch list report: a PDF of the items with their places on the
      // drawing, what was said about them and their photos, for anyone on the
      // project, locking nothing.
      reports: new ReportService(
        annotations,
        new PdfLibReportRenderer({ media, itemPhotos, sections: itemPageSections }),
        { identity: who },
      ),
    };
  }, [repository, documentSource, exporter, exportHistory, changeLog, identity, mediaStore]);

  return <ServiceContext.Provider value={services}>{children}</ServiceContext.Provider>;
}

/**
 * Accessor for the wired services.
 * @throws {Error} if used outside the provider — a wiring mistake, not a state.
 */
export function useServices() {
  const services = useContext(ServiceContext);
  if (!services) {
    throw new Error('useServices() must be called inside a <ServiceContainer>.');
  }
  return services;
}

/** This browser's local storage — `npm run dev:browser`, and the source of the one-time upload. */
function browserStores() {
  return {
    annotations: new LocalStorageAnnotationRepository(),
    changeLog: new LocalStorageChangeLogRepository(),
    exports: new LocalStorageExportHistoryRepository(),
  };
}

/**
 * The Go API, wrapped so that whatever this browser saved before server mode
 * existed is uploaded the first time each sheet or document is used, and so
 * that work goes on with no connection. Nothing that reads these stores knows
 * either happens — see domain/upload and domain/offline.
 *
 * @param {string} api Base URL, e.g. '/api'.
 * @param {OfflineMode} offline
 */
function serverStores(api, offline) {
  const server = {
    annotations: new HttpAnnotationRepository(api),
    changeLog: new HttpChangeLogRepository(api),
    exports: new HttpExportHistoryRepository(api),
  };
  const uploads = new BrowserUploadService({
    local: browserStores(),
    server,
    ledger: new LocalStorageUploadLedger(),
  });

  return {
    annotations: offline.annotations(new UploadingAnnotationRepository(server.annotations, uploads)),
    changeLog: offline.changeLog(new UploadingChangeLogRepository(server.changeLog, uploads)),
    exports: offline.exportHistory(new UploadingExportHistoryRepository(server.exports, uploads)),
  };
}

/**
 * Photos on the server (SCRUM-45), shown from this browser when the server
 * does not answer, and kept here to be uploaded when taken offline.
 *
 * @param {string} api
 * @param {import('../domain/ports/IdentityProvider').IdentityProvider} who
 * @param {OfflineMode} offline
 */
function serverMedia(api, who, offline) {
  const server = new HttpMediaStore(api, { projectOf: () => who.projectId ?? null });
  const local = new IndexedDbMediaStore();
  return offline.media(new UploadingMediaStore(server, local), { server, local });
}
