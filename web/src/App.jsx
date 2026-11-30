import { useCallback, useContext, useEffect, useRef, useState } from 'react';

import { useServices } from './presentation/ServiceContainer';
import { useSheetDocument } from './presentation/hooks/useSheetDocument';
import { useViewState } from './presentation/hooks/useViewState';
import { useExport } from './presentation/hooks/useExport';
import { SheetViewer } from './presentation/components/SheetViewer';
import { Toolbar } from './presentation/components/Toolbar';
import { useConfirmation } from './presentation/components/ConfirmDialog';
import { Icon } from './presentation/components/Icon';
import { FlattenExportNotice } from './presentation/components/SealingNotice';
import { useSheetIdentity } from './presentation/session/useSheetIdentity';
import { SessionMenu } from './presentation/session/SessionMenu';
import { WhereWorkIsSaved } from './presentation/session/WhereWorkIsSaved';
import { useLibrary } from './presentation/library/useLibrary';
import { DrawingList } from './presentation/library/DrawingList';
import { LibraryButton } from './presentation/library/LibraryButton';
import { useSheetNames } from './presentation/sheets/useSheetNames';
import { RenameSheetDialog } from './presentation/sheets/RenameSheetDialog';
import { SessionContext } from './presentation/session/useSession';
import { TasksView } from './presentation/tasks/TasksView';
import { ViewSwitch } from './presentation/tasks/ViewSwitch';
import { CommentsSection } from './presentation/comments/CommentsSection';
import { useBookmarks } from './presentation/bookmarks/useBookmarks';
import { BookmarkStar } from './presentation/bookmarks/BookmarkStar';
import { BookmarksMenu } from './presentation/bookmarks/BookmarksMenu';
import { useSendBack } from './presentation/reversals/useSendBack';
import { ReversalsTools } from './presentation/reversals/ReversalsTools';
import { ItemPhotosSection } from './presentation/itemphotos/ItemPhotosSection';
import { useRevisionLinks } from './presentation/revisions/useRevisionLinks';
import { RevisionControls } from './presentation/revisions/RevisionControls';
import { useCarryForward } from './presentation/revisions/useCarryForward';
import { CarryForwardBanner } from './presentation/revisions/CarryForwardBanner';
import { SyncStatus } from './presentation/offline/SyncStatus';
import { documentNameOf } from './domain/documents/sheetNames';
import { PIN_KIND } from './domain/annotations';
import { ToolRegistry } from './domain/tools';

// Loading these three barrels is what registers every annotation type with
// AnnotationRegistry, every marker component with MarkerRegistry, and every
// tool with ToolRegistry. Registration is an import side effect, so it has to
// happen somewhere deliberate — see the comments in each index file.
//
// The fourth registry (PdfWriterRegistry) is populated by PdfLibSheetExporter,
// which imports its own writers barrel.
import './domain/annotations';
import './domain/tools';
// Registers the completeness rules the product enforces — today, that a pin
// must carry a description. See domain/rules/index.js for why registration
// lives in the barrel rather than in each rule's own file.
import './domain/rules';
// Registers the fields a punch item carries — trade, responsible company,
// assignee, due date — before any pin is read from storage, so stored values
// are cleaned on the way in. See domain/details/index.js.
import './domain/details';
// Registers the flags the sheet and panel highlight — today, overdue items.
import './domain/flags';
import './presentation/components/markers';
// Registers the key that picks each tool — V Select, P Pin, B Box and so on.
import './presentation/tools';

/**
 * Application shell.
 *
 * Three regions: a top bar for the document and how it leaves, a tool rail down
 * the left, and the sheet with its properties panel. `SheetViewer` renders the
 * last three as siblings so they are direct children of the `.app-body` grid —
 * which is what lets the panel become a slide-over at tablet width without any
 * of them being re-nested.
 *
 * Still only a shell: routing, a project picker and sign-in all land in Sprint
 * 2. What matters architecturally is that replacing it touches nothing below.
 * The domain and infrastructure tiers have no idea this file exists.
 */
export default function App() {
  const {
    page, pageCount, pageIndex, fileName, documentName, sourceFile, isLoading, error, openFile, openPage,
  } = useSheetDocument();
  // The project's drawings: open one from the list, and an admin's drawing
  // opened from this device is saved there for everyone (FR-10).
  const library = useLibrary({ openFile });

  const { scale, rotation, zoomIn, zoomOut, resetZoom, zoomTo, rotateClockwise } = useViewState();
  const { busy: isExporting, message: exportMessage, error: exportError, exportDocument } = useExport();
  const { editor, exportsFlattened, tasks: taskRepository, library: drawingLibrary } = useServices();
  const project = useContext(SessionContext)?.project ?? null;
  const { ask, dialog } = useConfirmation();
  // Sending a task back asks why, wherever its status is changed (spec 8.1).
  const sendBack = useSendBack();
  // Sheet ids inside the open project — see presentation/session.
  const sheetIdOf = useSheetIdentity();
  // Failures from the checks that run BEFORE the export confirmation, which
  // useExport never sees because the export has not started yet.
  const [exportPrecheckError, setExportPrecheckError] = useState(null);
  // What each sheet is called — "A-101 · LEVEL 1 FLOOR PLAN" — read from the
  // title blocks, kept with the project, and renamed by an admin (spec 5.2).
  const sheetNames = useSheetNames({ documentName, sourceFile, pageCount, libraryVersion: library.version });
  const [renamingSheet, setRenamingSheet] = useState(false);

  // Sheets or Tasks (spec 6.1). The Tasks tab is a project's, so it exists in
  // server mode only — in browser mode there is no project to list.
  const tasksAvailable = Boolean(taskRepository && project);
  const [view, setView] = useState('sheets');
  const showingTasks = tasksAvailable && view === 'tasks';

  // Whether the side panel is showing. Lives here rather than in SheetViewer
  // because the `.app-body` grid needs it too, to give the stage the panel's
  // column back. Hiding it matters most at tablet width, where the panel slides
  // over the drawing instead of sitting beside it.
  //
  // It STARTS hidden where it would slide over the drawing (900px and below,
  // matching the stylesheet): on a phone it covered the whole sheet, so the
  // first thing anyone saw of a drawing was a panel. "Details" brings it in.
  const [panelOpen, setPanelOpen] = useState(
    () => !globalThis.matchMedia?.('(max-width: 900px)').matches,
  );

  // Discard undo history when a different drawing is opened. Commands hold
  // references to the previous document's annotations, and undoing one after
  // switching would write a stale annotation into the new document's storage.
  useEffect(() => {
    editor.reset();
  }, [editor, documentName]);

  // Identity for one sheet — see domain/documents/sheetNames for why it is
  // derived from the drawing's name. The DRAWING's, not the file's: a working
  // copy that came back under another name is the same drawing, with the same
  // sheets (see WorkingCopyService).
  const sheetIdFor = useCallback(
    (index) => (documentName ? sheetIdOf(documentName, index) : null),
    [documentName, sheetIdOf],
  );

  const sheetId = sheetIdFor(pageIndex);

  const { numberFor: sheetNumberFor } = sheetNames;
  const runExport = useCallback(
    (flatten) =>
      void exportDocument({
        sourceFile,
        documentName,
        pageCount,
        sheetIdFor,
        sheetLabelFor: (index) => sheetNumberFor(documentName, index),
        flatten,
      }),
    [exportDocument, sourceFile, documentName, pageCount, sheetIdFor, sheetNumberFor],
  );

  const handleExport = useCallback(() => runExport(false), [runExport]);

  // ---------------------------------------------------------------------------
  // GOING TO A SHEET FROM THE TASKS TAB (spec 6.4, 6.8)
  // ---------------------------------------------------------------------------
  // Open the drawing if another is on screen, then the page, then hand the
  // sheet what to do there: select a task, or arm the tool a new task is
  // placed with, its description waiting.
  const [target, setTarget] = useState(null);
  const requested = useRef(null);
  const { openFromLibrary } = library;

  // A drawing's revisions on each row of the Drawings list (SCRUM-90). An
  // uploaded revision opens at once, so its sheet numbers are read and the
  // previous set's open items can carry forward (SCRUM-91).
  const revisionLinks = useRevisionLinks(library.version);
  const { changed: libraryChanged } = library;
  const { reload: reloadRevisions } = revisionLinks;
  const rowExtras = useCallback(
    (drawing, drawings) => (
      <RevisionControls
        drawing={drawing}
        drawings={drawings}
        links={revisionLinks.links}
        onUploaded={(added) => {
          reloadRevisions();
          libraryChanged();
          void openFromLibrary(added);
        }}
      />
    ),
    [revisionLinks.links, reloadRevisions, libraryChanged, openFromLibrary],
  );
  const carry = useCarryForward({
    documentName: page ? documentName : null,
    namedSheets: sheetNames.namedSheets,
    version: library.version,
    // The sheet on screen re-reads, so the items that arrived appear on it.
    onCarried: () => void openPage(pageIndex),
  });
  const goTo = useCallback((next) => {
    requested.current = null;
    setTarget(next);
    setView('sheets');
  }, [setTarget, setView]);
  useEffect(() => {
    if (!target || isLoading) return;
    if (target.documentName !== documentName) {
      if (requested.current === target) return;
      requested.current = target;
      if (!drawingLibrary || !project) return;
      drawingLibrary.list(project.id).then(
        (drawings) => {
          const drawing = drawings.find((candidate) => candidate.name === target.documentName);
          if (drawing) void openFromLibrary(drawing);
          else setTarget(null);
        },
        () => setTarget(null),
      );
      return;
    }
    const page = `${target.documentName}#${target.pageIndex}`;
    if (pageIndex !== target.pageIndex && requested.current !== page) {
      requested.current = page;
      void openPage(target.pageIndex);
    }
  }, [target, isLoading, documentName, pageIndex, drawingLibrary, project, openFromLibrary, openPage]);
  const arrival =
    target && page && target.documentName === documentName && target.pageIndex === pageIndex ? target : null;

  // The sheets a new task can go on: every page of the drawing on screen, and
  // the named sheets of the others.
  const { labelOf, namedSheets } = sheetNames;
  const sheetsFor = useCallback(
    (drawing) => {
      if (drawing === documentName && pageCount) {
        return Array.from({ length: pageCount }, (_, index) => ({ pageIndex: index, label: labelOf(drawing, index) }));
      }
      const named = namedSheets(drawing)
        .map((name) => ({ pageIndex: name.pageIndex, label: labelOf(drawing, name.pageIndex) }))
        .sort((a, b) => a.pageIndex - b.pageIndex);
      return named.length > 0 ? named : [{ pageIndex: 0, label: 'Sheet 1' }];
    },
    [documentName, pageCount, labelOf, namedSheets],
  );
  // Each person's starred sheets, and finding any sheet by its number
  // (spec 7.2, SRS 4.9.7). Server mode only, like the Tasks tab.
  const bookmarks = useBookmarks();
  const { allNamedSheets } = sheetNames;
  const describeSheet = useCallback(
    (id) => {
      const drawing = documentNameOf(id);
      const page = /#(\d+)$/.exec(String(id));
      if (!drawing || !page) return null;
      const index = Number(page[1]);
      return { documentName: drawing, pageIndex: index, label: labelOf(drawing, index) };
    },
    [labelOf],
  );

  // A new task on a sheet is placed with whichever tool makes pins.
  const pinToolId = ToolRegistry.all().find((tool) => tool.createsKind() === PIN_KIND)?.getId() ?? null;

  /**
   * The flattened export, behind a confirmation.
   *
   * This is the only irreversible action in the product: it issues the drawing
   * and makes every markup in it permanent. The user is told exactly how much
   * work that covers before they commit, because "31 markups on 4 sheets" is
   * something they can weigh and a generic warning is not.
   *
   * The count is read fresh here rather than tracked, so it is the truth at the
   * moment of asking. If the exporter were ever swapped for one that does not
   * flatten, `seals()` would say so and the question would not be asked — the
   * dialog follows the capability, not the button.
   */
  const handleExportFlat = useCallback(async () => {
    if (!exportsFlattened.seals()) {
      runExport(true);
      return;
    }

    // Only what is not locked yet: an earlier issue's markups stay as they are.
    const { annotationCount, sheetCount, incompleteCount, alreadyLockedCount } =
      await exportsFlattened.summarize({ pageCount, sheetIdFor, documentName });

    // None of OUR markups means nothing of ours gets sealed — but the file may
    // still be covered in markups from a previous export, and flattening those
    // is exactly what the user is asking for. So run it, and let the export
    // report what it actually burned in.
    //
    // No confirmation in this case, deliberately: the seal is what the warning
    // is about, and with nothing of ours to seal there is nothing to warn of.
    if (annotationCount === 0) {
      runExport(true);
      return;
    }

    const confirmed = await ask({
      title: 'Issue a flattened PDF?',
      body: (
        <FlattenExportNotice
          annotationCount={annotationCount}
          sheetCount={sheetCount}
          incompleteCount={incompleteCount}
          alreadyLockedCount={alreadyLockedCount}
        />
      ),
      confirmLabel: `Issue and lock ${annotationCount} markup(s)`,
      cancelLabel: 'Cancel',
      tone: 'danger',
    });

    if (confirmed) runExport(true);
  }, [exportsFlattened, pageCount, sheetIdFor, documentName, ask, runExport]);

  /**
   * The click handler proper.
   *
   * `handleExportFlat` reads storage before it can ask its question, and a
   * rejection there would otherwise become an unhandled promise — the button
   * would appear to do nothing at all. Surfaced through the same banner the
   * export itself uses, so there is one place a user looks when export
   * misbehaves.
   */
  const onExportFlatClicked = useCallback(() => {
    handleExportFlat().catch((cause) => {
      setExportPrecheckError(cause instanceof Error ? cause.message : String(cause));
    });
  }, [handleExportFlat]);

  return (
    <div className={showingTasks ? 'app tasks-mode' : 'app'}>
      {dialog}
      {sendBack.dialog}
      {renamingSheet && (
        <RenameSheetDialog
          pageIndex={pageIndex}
          name={sheetNames.nameFor(pageIndex)}
          onSave={async (name) => {
            await sheetNames.rename(pageIndex, name);
            setRenamingSheet(false);
          }}
          onCancel={() => setRenamingSheet(false)}
        />
      )}

      <Toolbar
        fileName={fileName}
        documentName={documentName}
        pageCount={pageCount}
        pageIndex={pageIndex}
        scale={scale}
        isLoading={isLoading}
        onOpenFile={(file) => void library.openFromDisk(file)}
        onSelectPage={(index) => void openPage(index)}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onResetZoom={resetZoom}
        onRotate={rotateClockwise}
        onExport={page ? handleExport : undefined}
        // Offered only to a role that may lock markups — RoleEditPolicy decides,
        // and the server refuses it from anyone else regardless.
        onExportFlat={page && editor.canIssue().allowed ? onExportFlatClicked : undefined}
        isExporting={isExporting}
        sheetLabelFor={sheetNames.labelFor}
        onRenameSheet={page && sheetNames.canRename ? () => setRenamingSheet(true) : undefined}
        lead={tasksAvailable ? <ViewSwitch view={view} onChange={setView} /> : null}
        sheetExtras={
          bookmarks.available && sheetId ? (
            <BookmarkStar starred={bookmarks.isStarred(sheetId)} onToggle={() => void bookmarks.toggle(sheetId)} />
          ) : null
        }
      >
        {bookmarks.available && (
          <BookmarksMenu starred={bookmarks.ids} describe={describeSheet} sheets={allNamedSheets} onGo={goTo} />
        )}
        <LibraryButton
          onOpen={(drawing) => void library.openFromLibrary(drawing)}
          version={library.version}
          onChanged={library.changed}
          openName={documentName}
          rowExtras={rowExtras}
        />
        <SyncStatus />
        <SessionMenu />
      </Toolbar>

      {(error || exportError || exportPrecheckError || exportMessage || library.busy || library.notice || library.error || carry.visible) && (
        <div className="banner-row">
          <CarryForwardBanner carry={carry} documentName={documentName} />
          {library.busy && (
            <p className="notice" role="status">
              <Icon name="upload" size={18} /> {library.busy}
            </p>
          )}
          {library.notice && (
            <p className="notice" role="status">
              <Icon name="check" size={18} /> {library.notice}
            </p>
          )}
          {library.error && (
            <p className="error" role="alert">
              <Icon name="alert" size={18} /> {library.error}
            </p>
          )}
          {error && (
            <p className="error">
              <Icon name="alert" size={18} /> {error}
            </p>
          )}
          {(exportError || exportPrecheckError) && (
            <p className="error">
              <Icon name="alert" size={18} /> Export failed: {exportError ?? exportPrecheckError}
            </p>
          )}
          {exportMessage && (
            <p className="notice">
              <Icon name="check" size={18} /> {exportMessage}
            </p>
          )}
        </div>
      )}

      {showingTasks ? (
        <TasksView
          sheetLabelFor={labelOf}
          sheetsFor={sheetsFor}
          openSheet={page && documentName ? { documentName, pageIndex } : null}
          onOpenOnSheet={goTo}
          // The conversation about the open task, as on its sheet (spec 7.1).
          renderTaskExtras={(row, onChanged) => (
            <>
              <ItemPhotosSection annotation={row.annotation} onChanged={onChanged} />
              <CommentsSection annotation={row.annotation} onPosted={onChanged} />
            </>
          )}
          // Putting accidents right, for admins (spec 8.2, 8.3).
          renderAdminTools={(onChanged) => <ReversalsTools sheetLabelFor={labelOf} onChanged={onChanged} />}
          gate={sendBack.gate}
          onCreateOnSheet={({ documentName: drawing, pageIndex: index, description }) =>
            goTo({ documentName: drawing, pageIndex: index, armTool: pinToolId, prefill: description })
          }
        />
      ) : page && sheetId ? (
        <div className={panelOpen ? 'app-body' : 'app-body no-panel'}>
          <SheetViewer
            sheetId={sheetId}
            documentName={documentName}
            page={page}
            scale={scale}
            rotation={rotation}
            panelOpen={panelOpen}
            onPanelOpenChange={setPanelOpen}
            onZoomTo={zoomTo}
            pageIndex={pageIndex}
            pageCount={pageCount}
            sheetIdFor={sheetIdFor}
            sheetNumberFor={sheetNames.numberFor}
            onSelectPage={(index) => void openPage(index)}
            arrival={arrival}
            onArrived={() => setTarget(null)}
            gate={sendBack.gate}
          />
        </div>
      ) : (
        <div className="stage stage-empty">
          {!isLoading && (
            <div className="empty-state">
              <h1>Mark up a drawing, issue it as a PDF</h1>
              <p>
                Open an architectural or engineering PDF to begin. <WhereWorkIsSaved />
              </p>
              <DrawingList
                onOpen={(drawing) => void library.openFromLibrary(drawing)}
                version={library.version}
                onChanged={library.changed}
                rowExtras={rowExtras}
              />
              <ol className="empty-steps">
                <li>Pick a tool from the left, then tap the drawing to place a markup.</li>
                <li>
                  Add a photo straight from the camera, or from a file, and it lands on the
                  sheet where you tapped.
                </li>
                <li>
                  Zoom, rotate and change sheets &mdash; every markup holds its exact point on
                  the drawing. Reload and they come back.
                </li>
                <li>
                  Issue the PDF and open it in Acrobat, Bluebeam or PlanGrid. The original
                  drawing is never modified.
                </li>
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
