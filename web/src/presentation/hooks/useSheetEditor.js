import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { MarkupStyle } from '../../domain/annotations';
import { issuesThatSealed } from '../../domain/export/sealingIssues';
import { ToolRegistry } from '../../domain/tools';
import { useServices } from '../ServiceContainer';
import { SaveSequence } from './SaveSequence';

/**
 * Last-resort text collection, used only if no `promptForText` is supplied.
 *
 * Present so the hook still works in a test or a harness that has not wired a
 * dialog. The application always passes the real one — see PromptDialog for why
 * `window.prompt` is not good enough for a required field.
 */
const fallbackPrompt = async ({ title }) => {
  const entered = window.prompt(title);
  return entered === null || entered.trim() === '' ? null : entered.trim();
};

/**
 * The editing session for one sheet: annotations, tool, selection, in-progress
 * gesture, undo/redo, which markups have been issued, what is still missing
 * from them, and who last touched each one.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE ARE ONE HOOK AND NOT FOUR
 * ---------------------------------------------------------------------------
 * They were separate, and it was wrong. Every one of them has to react to the
 * others: committing a gesture changes the list, undo changes the list AND the
 * valid selection, deleting changes both, and switching sheets resets all four.
 * Split across hooks, that coordination becomes a web of callbacks passed
 * between them — the classic sign that the seam was cut in the wrong place.
 *
 * The pieces that genuinely do NOT interact — which document is loaded, and how
 * it is being looked at — stay in their own hooks, because a zoom must not
 * re-run annotation loading and a new pin must not re-render the canvas.
 *
 * This hook contains no coordinate maths and no branch on annotation type. It
 * likewise does not decide what may be edited or what counts as finished — it
 * asks `EditorService` and passes the answers on.
 *
 * @param {object} options
 * @param {(request: object) => Promise<import('../../domain/media/MediaRef').MediaRef|null>} [options.capturePhoto]
 *        How to obtain an image a tool has declared it needs. Same seam as
 *        `promptForText`: the hook never opens a camera, it asks.
 * @param {(request: object) => Promise<string|null>} [options.promptForText]
 *        How to collect text a tool has declared it needs. Injected rather than
 *        called directly so the hook does not own a dialog, and so swapping the
 *        modal for an inline editor on the sheet changes one component.
 */
export function useSheetEditor({
  sheetId,
  documentName,
  page,
  scale,
  rotation,
  promptForText = fallbackPrompt,
  capturePhoto = async () => null,
}) {
  const { annotations: reader, editor, exportHistory, changeLog, activeSeals } =
    useServices();

  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [toolId, setToolId] = useState(() => ToolRegistry.default().getId());
  // The markup this person last drew, once it is saved. Reported, not acted
  // on: what happens next (back to Select, the new markup selected) is the
  // tool latch's rule — see presentation/tools/ToolLatch. `seq` makes two
  // creations two different values even if nothing else about them differs.
  const [lastCreated, setLastCreated] = useState(null);
  const [style, setStyle] = useState(() => new MarkupStyle());
  const [draft, setDraft] = useState(null);
  const [moving, setMoving] = useState(null);
  const [error, setError] = useState(null);
  /** annotationId -> the most recent ChangeRecord for it. */
  const [lastChanges, setLastChanges] = useState(() => new Map());
  // Bumped after every command so undo/redo button state re-reads from history.
  const [revision, setRevision] = useState(0);
  // Saves one at a time, in order, and reads that know when they are stale —
  // see SaveSequence for the edits this stopped losing.
  const [saves] = useState(() => new SaveSequence());

  // Gesture state lives in refs as well as state. Several pointermove events
  // can fire before React commits a render, and a stale closure would then
  // extend an out-of-date draft — producing a stroke that loses points or a
  // box that snaps back mid-drag.
  const draftRef = useRef(null);
  const movingRef = useRef(null);
  // The tool a draft was started with, which finishes it whatever is in hand
  // by then: a markup made a moment earlier can still be saving when the next
  // drag starts, and the return to Select it triggers must not turn a box
  // half dragged out into a Select draft.
  const draftToolRef = useRef(null);
  // A markup is waiting on its photo or description — the dialog is open, and
  // there is no draft yet. Counts as drawing, so Escape leaves the tool alone.
  const [placing, setPlacing] = useState(false);

  /**
   * Whether the signed-in person's role lets them use this tool: selecting is
   * always allowed, a drawing tool when they may create what it makes. Asked
   * of the policy, so this hook holds no rule about roles (SCRUM-47).
   */
  const canUseTool = useCallback(
    (candidate) => candidate.isSelection() || editor.canCreate(candidate.createsKind()).allowed,
    [editor],
  );

  // A tool the role may not use is never the active one — a collaborator who
  // opens the app with Pin as the default lands on the first tool they may
  // use instead of on a tool whose every tap would be refused.
  const chosen = ToolRegistry.resolve(toolId) ?? ToolRegistry.default();
  const tool = canUseTool(chosen) ? chosen : (ToolRegistry.all().find(canUseTool) ?? chosen);

  const context = useMemo(
    () => ({
      sheetId,
      geometry: page.getGeometry(),
      transformer: page.createTransformer(scale, rotation),
      style,
    }),
    [sheetId, page, scale, rotation, style],
  );

  // --- seals --------------------------------------------------------------

  /**
   * Which markups on this sheet have already been issued.
   *
   * `useSyncExternalStore` rather than `useState` plus a subscription, because
   * the policy reads this same object DURING render. Without it a concurrent
   * render could paint one markup using the old seal set and its neighbour
   * using the new one, and two identical markups would disagree about whether
   * they are locked.
   */
  const sealedIds = useSyncExternalStore(
    useCallback((onChange) => activeSeals.subscribe(onChange), [activeSeals]),
    useCallback(() => activeSeals.ids, [activeSeals]),
  );

  /**
   * Reads which markups on this sheet are sealed. Returns a cancel function:
   * the user may change sheets while it is in flight, and applying a stale
   * result would lock the wrong markups on the wrong drawing.
   */
  const loadSeals = useCallback(() => {
    let cancelled = false;

    if (!sheetId || !documentName) {
      activeSeals.replace([]);
      return () => {};
    }

    void (async () => {
      try {
        const [ids, issues] = await Promise.all([
          exportHistory.sealedIdsForSheet(documentName, sheetId),
          // When and by whom each was issued, for the lock's words (D-05). Not
          // worth failing over: without it a markup is locked just the same.
          exportHistory.listForDocument(documentName).then(issuesThatSealed, () => undefined),
        ]);
        if (!cancelled) activeSeals.replace(ids, issues);
      } catch (cause) {
        // FAILING OPEN is the wrong answer, but it is the only one available:
        // we cannot know what was sealed. Say so loudly rather than letting the
        // user believe nothing was ever issued.
        if (!cancelled) {
          activeSeals.replace([]);
          setError(
            'Could not read the export history, so previously issued markups ' +
              'may appear editable. ' +
              (cause instanceof Error ? cause.message : String(cause)),
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [exportHistory, activeSeals, documentName, sheetId]);

  useEffect(() => loadSeals(), [loadSeals]);

  /**
   * Whether a given markup may be changed, and why not.
   *
   * Delegates straight to the service. The hook deliberately does not know that
   * "issued" is the reason — when roles are switched on, this same call starts
   * returning role refusals and every caller keeps working.
   */
  const lockFor = useCallback(
    (annotation) => editor.canEdit(annotation),
    // `sealedIds` is in the list even though it is not referenced: the DECISION
    // depends on it, so this must be re-created when the seals change or the
    // panel would keep showing a stale answer.
    [editor, sealedIds],
  );

  // --- completeness -------------------------------------------------------

  /** What is still missing from a markup. Empty array when it is finished. */
  const problemsFor = useCallback(
    (annotation) => editor.problemsWith(annotation),
    [editor],
  );

  /**
   * Markups on this sheet that are not finished.
   *
   * New work cannot be incomplete — the tool collects the description and
   * `EditorService` refuses a blank one. So in practice this is pins placed
   * before the rule existed, which is exactly who needs surfacing: they are the
   * ones that would otherwise reach an architect as bare numbers.
   */
  const incompleteIds = useMemo(
    () =>
      new Set(
        items
          .filter((annotation) => editor.problemsWith(annotation).length > 0)
          .map((annotation) => annotation.id),
      ),
    [items, editor],
  );

  // --- loading ------------------------------------------------------------

  /**
   * A markup to select as soon as it is on screen — chosen in the punch list,
   * on a sheet that is still loading. Consumed by the load that brings it.
   */
  const selectWhenLoaded = useRef(null);

  const reload = useCallback(async () => {
    // Taken first, so even switching to no sheet overtakes a read still on
    // its way for the previous one.
    const current = saves.read();
    if (!sheetId) {
      setItems([]);
      setLastChanges(new Map());
      return;
    }
    try {
      const loaded = await reader.listForSheet(sheetId);
      // Overtaken — by a newer read, or by a save still on its way, whose own
      // read will follow. Showing this answer would put an older copy of an
      // item back on screen and let the next edit build on it.
      if (!current()) return;
      setItems(loaded);
      setError(null);
      // Drop a selection whose annotation no longer exists — after an undo of
      // an add, or a delete. Leaving it would show a properties panel for
      // something that is not on the sheet.
      const wanted = selectWhenLoaded.current;
      if (wanted && loaded.some((a) => a.id === wanted)) {
        selectWhenLoaded.current = null;
        setSelectedId(wanted);
      } else {
        setSelectedId((current) =>
          current && loaded.some((a) => a.id === current) ? current : null,
        );
      }
    } catch (cause) {
      if (current()) setError(cause instanceof Error ? cause.message : String(cause));
      return;
    }

    // Attribution is loaded separately and is allowed to fail quietly. "Who
    // last touched this" is useful context; it is not the user's work, and a
    // history read that fails must never stop a drawing from opening.
    try {
      const latest = await changeLog.latestBySheet(sheetId);
      if (current()) setLastChanges(latest);
    } catch {
      if (current()) setLastChanges(new Map());
    }
  }, [reader, changeLog, sheetId, saves]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // ---------------------------------------------------------------------------
  // STAYING CURRENT
  // ---------------------------------------------------------------------------
  // On the server, teammates work on the same sheets. The sheet is read again
  // — markups, attribution and seals — when the user comes back to the tab,
  // and when they open the same drawing again, so a colleague's new photo or
  // an item issued in the office appears without reloading the page. Never in
  // the middle of a gesture: a drag or a half-drawn box is left alone.
  const refresh = useCallback(() => {
    if (draftRef.current || movingRef.current) return;
    void reload();
    loadSeals();
  }, [reload, loadSeals]);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refresh]);

  // The same drawing opened again arrives as a new page on the same sheet id,
  // which changes nothing the loaders above depend on — so it is noticed here.
  const lastOpened = useRef({ page, sheetId });
  useEffect(() => {
    const previous = lastOpened.current;
    lastOpened.current = { page, sheetId };
    if (previous.page !== page && previous.sheetId === sheetId) refresh();
  }, [page, sheetId, refresh]);

  /**
   * Runs a mutation, then re-reads so the screen always matches storage.
   * Mutations queue behind each other (SaveSequence), so two made in quick
   * succession reach storage in the order they were made.
   */
  const run = useCallback(
    async (mutate) => {
      let failure = null;
      try {
        await saves.write(mutate);
      } catch (cause) {
        failure = cause instanceof Error ? cause.message : String(cause);
      }
      setRevision((n) => n + 1);
      await reload();
      // AFTER the reload, which clears the error when the sheet loads fine. Set
      // before it, a refused or failed change was wiped off the screen a moment
      // later, and the button looked as if it simply did nothing.
      if (failure) setError(failure);
    },
    [reload, saves],
  );

  // --- gestures -----------------------------------------------------------

  const setDraftBoth = useCallback((value) => {
    draftRef.current = value;
    setDraft(value);
  }, []);

  const setMovingBoth = useCallback((value) => {
    movingRef.current = value;
    setMoving(value);
  }, []);

  /**
   * Pointer down.
   *
   * ASYNC, because a tool may need text before anything can be created and
   * collecting it is now a proper dialog rather than a blocking `window.prompt`.
   * The pointerup that follows arrives while the dialog is open, finds no draft
   * in progress, and correctly does nothing.
   *
   * @param {import('../../domain/geometry/ViewportPoint').ViewportPoint} at
   * @param {string|null} hitId Annotation under the pointer, from the layer's
   *        hit test. The layer does the hit test because only it knows the DOM.
   */
  const begin = useCallback(
    async (at, hitId) => {
      // The WHOLE body is guarded. Now that this is async, anything thrown
      // becomes a rejected promise rather than an error the pointer handler
      // surfaces — and an unhandled rejection means a tap that silently does
      // nothing, which is the hardest kind of fault to report from a site.
      //
      // The selection branch is inside deliberately: `toClampedPdfPoint`
      // asserts its argument's coordinate space and throws on a mismatch.
      try {
        if (tool.isSelection()) {
          setSelectedId(hitId);
          if (!hitId) return;

          const target = items.find((a) => a.id === hitId);
          if (!target) return;

          // An issued markup can be SELECTED but not dragged. Selecting it is
          // how the user gets the panel that explains why it is locked, so
          // refusing the selection outright would hide the explanation behind
          // silence.
          if (editor.canEdit(target, 'move').denied) return;

          // Record where the drag started, in PDF points, so the delta can be
          // computed in the same space the annotation is stored in.
          setMovingBoth({
            original: target,
            preview: target,
            from: reader.toClampedPdfPoint(context, at),
          });
          return;
        }

        const extras = {};
        setPlacing(true);

        // Photo first, because it is the step most likely to be abandoned —
        // a denied camera permission or a cancelled file picker. Asking for
        // a caption before knowing there IS a photo would waste the typing.
        if (tool.requiresPhoto()) {
          const photo = await capturePhoto(tool.getPhotoPrompt());
          if (photo === null) return;
          extras.photo = photo;
        }

        if (tool.requiresText()) {
          // The TOOL describes what it needs; the presentation layer decides
          // how to ask. That is why a pin says "What needs fixing?" and a
          // callout says "Callout text" without this hook knowing either.
          const entered = await promptForText(tool.getTextPrompt());
          if (entered === null) return;
          extras.text = entered;
        }

        const created = reader.beginDraft(tool, context, at, extras);

        if (tool.isInstant()) {
          // A tap on a tablet always carries a pixel or two of movement.
          // Instant tools skip the drag phase so that jitter never turns a pin
          // into a discarded degenerate gesture.
          setDraftBoth(null);
          void run(async () => {
            const finalized = reader.finalizeDraft(tool, created);
            if (!finalized) return;
            await editor.add(finalized);
            setLastCreated((last) => ({ id: finalized.id, seq: (last?.seq ?? 0) + 1 }));
          });
          return;
        }

        draftToolRef.current = tool;
        setDraftBoth(created);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setPlacing(false);
      }
    },
    [
      tool,
      items,
      reader,
      editor,
      context,
      run,
      promptForText,
      capturePhoto,
      setDraftBoth,
      setMovingBoth,
    ],
  );

  /** Pointer move. */
  const extend = useCallback(
    (at) => {
      const drag = movingRef.current;
      if (drag) {
        const to = reader.toClampedPdfPoint(context, at);
        setMovingBoth({
          ...drag,
          preview: drag.original.movedBy(to.x - drag.from.x, to.y - drag.from.y),
        });
        return;
      }

      const current = draftRef.current;
      if (!current) return;

      const next = reader.updateDraft(draftToolRef.current ?? tool, context, current, at);
      // The tool may return the same instance when it judged the movement too
      // small to record. Skipping the write keeps React from repainting on
      // every discarded sample.
      if (next !== current) setDraftBoth(next);
    },
    [reader, tool, context, setDraftBoth, setMovingBoth],
  );

  /** Pointer up. @returns {boolean} true if a move actually happened. */
  const finish = useCallback(() => {
    const drag = movingRef.current;
    if (drag) {
      setMovingBoth(null);
      const moved = drag.preview !== drag.original;
      if (moved) {
        const dx = drag.preview.getAnchor().x - drag.original.getAnchor().x;
        const dy = drag.preview.getAnchor().y - drag.original.getAnchor().y;
        void run(() => editor.move(drag.original, dx, dy));
      }
      return moved;
    }

    const current = draftRef.current;
    if (!current) return false;

    const drawing = draftToolRef.current ?? tool;
    draftToolRef.current = null;
    setDraftBoth(null);
    void run(async () => {
      const finalized = reader.finalizeDraft(drawing, current);
      if (!finalized) return;
      await editor.add(finalized);
      setLastCreated((last) => ({ id: finalized.id, seq: (last?.seq ?? 0) + 1 }));
    });
    return false;
  }, [reader, editor, tool, run, setDraftBoth, setMovingBoth]);

  const cancel = useCallback(() => {
    draftToolRef.current = null;
    setDraftBoth(null);
    setMovingBoth(null);
  }, [setDraftBoth, setMovingBoth]);

  // --- editing ------------------------------------------------------------

  const selected = items.find((a) => a.id === selectedId) ?? null;

  const update = useCallback(
    (previous, next, label) => {
      // On screen at once, not after the round trip. The next edit — a field
      // tabbed into straight away — is built from the item on screen, and
      // building it from the copy before this edit would undo this one. It
      // also shows what the edit means immediately: a past due date is
      // flagged overdue as the field is left. A refused save is put right by
      // the read that follows it.
      setItems((list) => list.map((a) => (a.id === next.id ? next : a)));
      return run(() => editor.update(previous, next, label));
    },
    [editor, run],
  );

  const remove = useCallback(
    (annotation) => run(() => editor.remove(annotation)),
    [editor, run],
  );

  /**
   * Scales a markup about its anchor.
   *
   * Routed through `run` like every other mutation, so a resize is one undo
   * step, is refused on issued work by the same policy, and is recorded with
   * the same attribution. Nothing about resizing needed a new path.
   */
  const resize = useCallback(
    (annotation, factor) => run(() => editor.resize(annotation, factor)),
    [editor, run],
  );

  /** Whether this markup has a size the interface should offer to change. */
  const canResize = useCallback(
    (annotation) => editor.canResize(annotation),
    [editor],
  );

  /**
   * The palette's colour and weight. They set the style of the next markup
   * drawn and — when the selected markup has a style and may be edited — that
   * markup's too: "select it to … recolour" in SRS use case 4. The palette used
   * to change only the next markup, so a selected box kept its colour (testing
   * report, defect D-04). Routed through `run` like a resize, so it is one undo
   * step, refused on issued work and recorded.
   */
  const changeStyle = useCallback(
    (next) => {
      // Which control was used: the Weight list changes only the weight; a
      // swatch is a colour pick — even the one already lit, which is how a
      // red markup is given the colour the palette shows.
      const weightOnly = next.strokeWidth !== style.strokeWidth;
      setStyle(next);
      if (!selected || !editor.canRestyle(selected) || editor.canEdit(selected).denied) return undefined;

      // Only what was changed. The palette hands over its whole style, so
      // passing it on would give a recoloured markup the palette's weight too.
      const restyled = weightOnly
        ? new MarkupStyle(selected.style.color, next.strokeWidth)
        : new MarkupStyle(next.color, selected.style.strokeWidth);
      // On screen at once, as `update` does; the read after the save confirms it.
      setItems((list) => list.map((a) => (a.id === selected.id ? selected.withStyle(restyled) : a)));
      return run(() => editor.restyle(selected, restyled));
    },
    [style, selected, editor, run],
  );

  /**
   * Clears the sheet, reporting anything the seal kept.
   *
   * The service returns what it actually did rather than assuming, so the
   * message is the truth about the sheet and not a guess.
   */
  const clearSheet = useCallback(
    () =>
      run(async () => {
        const { keptSealed } = await editor.clearSheet(sheetId);
        if (keptSealed > 0) {
          setError(
            `${keptSealed} markup(s) were left in place because they have ` +
              'already been issued in a flattened PDF.',
          );
        }
      }),
    [editor, run, sheetId],
  );

  const undo = useCallback(() => run(() => editor.undo()), [editor, run]);
  const redo = useCallback(() => run(() => editor.redo()), [editor, run]);

  // What the overlay should draw: the saved list, with the annotation being
  // dragged swapped for its live preview, plus any in-progress draft.
  const visible = useMemo(() => {
    const base = moving
      ? items.map((a) => (a.id === moving.original.id ? moving.preview : a))
      : items;
    return draft ? [...base, draft] : base;
  }, [items, moving, draft]);

  return {
    annotations: items,
    visible,
    error,
    selected,
    selectedId,
    select: setSelectedId,
    /**
     * Selects a markup now if it is on this sheet, or as soon as the sheet it
     * is on has loaded — for going to an item from the punch list, which may
     * change the sheet first.
     */
    selectSoon: useCallback(
      (id) => {
        if (items.some((a) => a.id === id)) setSelectedId(id);
        else selectWhenLoaded.current = id;
      },
      [items],
    ),

    tool,
    toolId: tool.getId(),
    selectTool: setToolId,
    canUseTool,
    /**
     * `{ id, seq }` of the markup this person last drew, set once it is saved
     * — never by undo, redo, a move or an edit. Null until the first one.
     */
    created: lastCreated,
    style,
    /** The palette: the next markup's style, and the selected markup's too. */
    setStyle: changeStyle,

    begin,
    extend,
    finish,
    cancel,
    isDragging: moving !== null,
    /**
     * A markup is being drawn: dragged out, or waiting on its photo or
     * description. The tool latch leaves the tool alone until it is done.
     */
    isDrawing: draft !== null || placing,

    update,
    remove,
    resize,
    canResize,
    clearSheet,
    canClearSheet: editor.canClearSheet().allowed,

    // Permission and completeness, as data rather than as rules this layer
    // knows. Both come from EditorService so there is one answer in the app.
    lockFor,
    sealedIds,
    problemsFor,
    incompleteIds,

    // Attribution. Anonymous until sign-in exists, then real names, with no
    // change to this hook or anything that reads it.
    lastChangeFor: useCallback(
      (annotation) => lastChanges.get(annotation.id) ?? null,
      [lastChanges],
    ),

    undo,
    redo,
    // `revision` is in the dependency list so these re-evaluate after a command.
    //
    // `sealedIds` and `sheetId` are there because the history is ALSO cleared
    // by things that are not commands: issuing a flattened PDF, and opening a
    // different drawing. Without them the Undo button stays lit after an
    // export — which quietly contradicts the promise the confirmation just
    // made, that nothing can reach back behind a seal. Clicking it was
    // harmless, but a live-looking button is the wrong thing to show at the
    // moment a user has been told their work is now permanent.
    canUndo: useMemo(() => editor.canUndo(), [editor, revision, sealedIds, sheetId]),
    canRedo: useMemo(() => editor.canRedo(), [editor, revision, sealedIds, sheetId]),
    undoLabel: useMemo(() => editor.peekUndo(), [editor, revision, sealedIds, sheetId]),
    redoLabel: useMemo(() => editor.peekRedo(), [editor, revision, sealedIds, sheetId]),
  };
}
