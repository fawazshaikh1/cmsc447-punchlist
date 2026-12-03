import { CalendarDate } from '../details/CalendarDate';
import { ItemSummary } from './ItemSummary';
import { ReportScope, scopeLabel } from './ReportScope';

/**
 * A punch list report, decided and ready to be laid out: which items it
 * lists, in order, with everything a renderer prints about them.
 *
 * Plain data on purpose. The renderer (a ReportRenderer adapter) reads it and
 * decides nothing — not which items belong, not their numbers, not what
 * counts as overdue — so a second renderer cannot list a different set or
 * number an item differently from the first.
 */
export class PunchListReport {
  /**
   * @param {object} fields
   * @param {string} [fields.projectName]
   * @param {number|null} [fields.projectId] Whose item photos to read.
   * @param {string} fields.documentName The drawing set.
   * @param {Date} fields.generatedAt
   * @param {string} fields.generatedBy A person — "Avery Admin (Demo GC)".
   * @param {string} [fields.scope] One of ReportScope.
   * @param {boolean} [fields.includePhotos]
   * @param {boolean} [fields.includeLocations] A view of the drawing around
   *        each item.
   * @param {import('../punchlist/PunchListEntry').PunchListEntry[]} [fields.entries]
   *        The items listed, numbered as on the drawing.
   * @param {Map<string, { pageIndex: number, x: number, y: number }>} [fields.locations]
   *        Where each listed item is, in PDF user space, by item id. An item
   *        off the drawings has none.
   * @param {Map<number, string>} [fields.sheetTitles] "A-101 · LEVEL 1 FLOOR
   *        PLAN" by page, for the item pages.
   * @param {ItemSummary} [fields.summary] The whole set, not only what is listed.
   * @param {Set<string>} [fields.overdueIds] Listed items that are overdue.
   */
  constructor({
    projectName = '',
    projectId = null,
    documentName,
    generatedAt,
    generatedBy,
    scope = ReportScope.ALL,
    includePhotos = true,
    includeLocations = true,
    entries = [],
    locations = new Map(),
    sheetTitles = new Map(),
    summary = new ItemSummary(),
    overdueIds = new Set(),
  }) {
    this.projectName = String(projectName ?? '');
    this.projectId = Number.isInteger(projectId) ? projectId : null;
    this.documentName = String(documentName ?? '');
    this.generatedAt = generatedAt instanceof Date ? generatedAt : new Date(generatedAt);
    this.generatedBy = String(generatedBy ?? '');
    this.scope = scope;
    this.includePhotos = includePhotos !== false;
    this.includeLocations = includeLocations !== false;
    this.entries = Object.freeze([...entries]);
    this.locations = locations;
    this.sheetTitles = sheetTitles;
    this.summary = summary;
    this.overdueIds = overdueIds;
    Object.freeze(this);
  }

  /** "Open and ready for review". */
  get scopeLabel() {
    return scopeLabel(this.scope);
  }

  /** The day it was made, as printed and as put in the file name. */
  get generatedOn() {
    return CalendarDate.fromLocalDate(this.generatedAt).toString();
  }

  /** "A-set-punch-list-report-2026-12-02.pdf". */
  get fileName() {
    const base = this.documentName.replace(/\.pdf$/i, '').trim() || 'drawing';
    return `${base}-punch-list-report-${this.generatedOn}.pdf`;
  }

  /** @returns {{ pageIndex: number, x: number, y: number } | null} */
  locationOf(entry) {
    return this.locations.get(entry.itemId) ?? null;
  }

  /** The sheet's full name where it has one, its number otherwise. */
  sheetTitleOf(entry) {
    return this.sheetTitles.get(entry.pageIndex) || entry.sheetLabel;
  }

  isOverdue(entry) {
    return this.overdueIds.has(entry.itemId);
  }
}
