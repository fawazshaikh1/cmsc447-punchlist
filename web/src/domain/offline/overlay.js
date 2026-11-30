import { AnnotationRegistry } from '../annotations/AnnotationRegistry';
import { canonicalJson } from './canonicalJson';
import { PendingChange } from './PendingChange';

const { SAVE, DELETE } = PendingChange.KIND;

/**
 * Lays waiting markup changes over what the server (or this device's copy of
 * it) said, in the order they were made: a save replaces the item in its place
 * or adds it at the end, a delete removes it. What the person sees is their
 * own work, whether or not it has been sent.
 *
 * @param {import('../annotations/Annotation').Annotation[]} annotations
 * @param {PendingChange[]} changes Already narrowed to the sheet or project.
 * @returns {import('../annotations/Annotation').Annotation[]}
 */
export function overlayMarkups(annotations, changes) {
  const byId = new Map(annotations.map((annotation) => [annotation.id, annotation]));
  for (const change of changes) {
    if (change.kind === SAVE) {
      const annotation = AnnotationRegistry.tryFromJSON(change.result);
      if (annotation) byId.set(annotation.id, annotation);
    } else if (change.kind === DELETE) {
      byId.delete(change.annotationId);
    }
  }
  return [...byId.values()];
}

/**
 * The same, over stored rows (markup JSON) — used to find the copy a new
 * change is made from.
 *
 * @param {object[]} rows
 * @param {PendingChange[]} changes
 * @returns {Map<string, object>} By id.
 */
export function overlayRows(rows, changes) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const change of changes) {
    if (change.kind === SAVE) byId.set(change.annotationId, change.result);
    else if (change.kind === DELETE) byId.delete(change.annotationId);
  }
  return byId;
}

/** True for a change to a markup — the two kinds `overlayMarkups` applies. */
export const isMarkupChange = (change) => change.kind === SAVE || change.kind === DELETE;

/**
 * A markup as compared with the server's: read back through its own type, as
 * the server's copy is, then written canonically — so a field this build adds
 * a default for, or a key Postgres reordered, is not mistaken for an edit.
 *
 * @param {object|null} row
 * @returns {string}
 */
export function canonicalMarkup(row) {
  if (row === null || row === undefined) return 'null';
  return canonicalJson(AnnotationRegistry.tryFromJSON(row)?.toJSON() ?? row);
}
