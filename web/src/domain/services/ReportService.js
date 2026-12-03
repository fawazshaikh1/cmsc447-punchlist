import { CalendarDate } from '../details/CalendarDate';
import { PdfPoint } from '../geometry/PdfPoint';
import { StaticIdentityProvider } from '../identity/StaticIdentityProvider';
import { IdentityProvider } from '../ports/IdentityProvider';
import { ReportRenderer } from '../ports/ReportRenderer';
import { SheetScope } from '../projects/SheetScope';
import { assignOrdinals, PunchListRegistry } from '../punchlist';
import { ItemSummary, isOverdue, PunchListReport, ReportScope, scopeIncludes } from '../reports';
import { assertInstanceOf } from '../support/contracts';
import { AnnotationService } from './AnnotationService';

/**
 * Use case: make a punch list report of a drawing set — for the weekly
 * meeting, for a trade, for the owner at close-out.
 *
 * ===========================================================================
 * WHY THIS IS NOT AN EXPORT
 * ===========================================================================
 * ExportService issues a drawing: it writes the markups into the drawing,
 * records the export, and — flattened — locks them for good. That is an
 * admin's act and a deliberate one.
 *
 * A report is a read. It lists the items and shows where they are, and leaves
 * everything exactly as it was: no export record, no seal, nothing anyone has
 * to be allowed to do beyond seeing the project. So anyone on the project can
 * make one, as often as they like, and it gets its own service rather than a
 * flag on the one that seals.
 *
 * ---------------------------------------------------------------------------
 * NUMBERS COME FROM THE WHOLE SET
 * ---------------------------------------------------------------------------
 * Items are numbered across every sheet BEFORE any are left out, by the same
 * `assignOrdinals` the drawing and the schedule use. A report of open items
 * that renumbered them 1, 2, 3 would send a trade to pin 2 when the item is
 * pin 7 on the drawing in their hand.
 */
export class ReportService {
  /**
   * @param {AnnotationService} annotations
   * @param {ReportRenderer} renderer
   * @param {object} [options]
   * @param {IdentityProvider} [options.identity] Who is making the report.
   * @param {() => Date} [options.now] Injected so a test can fix the date.
   * @param {string} [options.anonymousAuthor] Who a report made with nobody
   *        signed in is "prepared by" — the product, as on an issued PDF.
   */
  constructor(annotations, renderer, { identity = new StaticIdentityProvider(), now = () => new Date(), anonymousAuthor = 'Punch List' } = {}) {
    assertInstanceOf(annotations, AnnotationService, 'annotations');
    assertInstanceOf(renderer, ReportRenderer, 'renderer');
    assertInstanceOf(identity, IdentityProvider, 'identity');

    this.annotations = annotations;
    this.renderer = renderer;
    this.identity = identity;
    this.now = now;
    this.anonymousAuthor = anonymousAuthor;
  }

  /**
   * @param {object} request
   * @param {ArrayBuffer|null} request.sourceBytes The drawing set, for the
   *        views of where each item is. Read, never changed.
   * @param {number} request.pageCount
   * @param {(pageIndex: number) => string} request.sheetIdFor
   * @param {(pageIndex: number) => string} [request.sheetLabelFor] A sheet's
   *        number — "A-101" — for the list.
   * @param {(pageIndex: number) => string} [request.sheetTitleFor] Its full
   *        name — "A-101 · LEVEL 1 FLOOR PLAN" — for the item pages.
   * @param {string} request.documentName
   * @param {string} [request.projectName]
   * @param {string} [request.scope] One of ReportScope.
   * @param {boolean} [request.includePhotos]
   * @param {boolean} [request.includeLocations]
   * @param {(done: number, total: number) => void} [request.onProgress]
   * @returns {Promise<{ bytes: Uint8Array|null, fileName: string, pageCount: number, itemCount: number, totalCount: number, report: PunchListReport|null }>}
   *          `bytes` is null when the set has no punch items at all — there
   *          is nothing to report, and an empty PDF would only say so.
   */
  async generate({
    sourceBytes,
    pageCount,
    sheetIdFor,
    sheetLabelFor,
    sheetTitleFor,
    documentName,
    projectName = '',
    scope = ReportScope.ALL,
    includePhotos = true,
    includeLocations = true,
    onProgress,
  }) {
    const actor = this.identity.current();
    const generatedAt = this.now();
    const today = CalendarDate.fromLocalDate(generatedAt);

    const pages = [];
    const everything = [];
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const annotations = await this.annotations.listForSheet(sheetIdFor(pageIndex));
      if (annotations.length > 0) {
        pages.push(sheetLabelFor ? { pageIndex, annotations, sheetLabel: sheetLabelFor(pageIndex) } : { pageIndex, annotations });
        everything.push(...annotations);
      }
      onProgress?.(pageIndex + 1, pageCount);
    }

    const summary = ItemSummary.of(everything, { today });
    if (summary.total === 0) {
      return { bytes: null, fileName: '', pageCount: 0, itemCount: 0, totalCount: 0, report: null };
    }

    const byId = new Map(everything.map((annotation) => [annotation.id, annotation]));
    const entries = PunchListRegistry.collect(pages, assignOrdinals(pages))
      .filter((entry) => scopeIncludes(scope, byId.get(entry.itemId)?.status ?? entry.statusKey))
      .sort((a, b) => a.number - b.number);

    // Where each listed item is. Asked by capability, as the panel asks: an
    // item that has a point on the drawing has a `position`; a task off the
    // drawings has none and simply gets no view of the drawing.
    const locations = new Map();
    const sheetTitles = new Map();
    const overdueIds = new Set();
    for (const entry of entries) {
      const item = byId.get(entry.itemId);
      if (item?.position instanceof PdfPoint) {
        locations.set(entry.itemId, { pageIndex: entry.pageIndex, x: item.position.x, y: item.position.y });
      }
      if (sheetTitleFor && !sheetTitles.has(entry.pageIndex)) sheetTitles.set(entry.pageIndex, sheetTitleFor(entry.pageIndex));
      if (item && isOverdue(item, { today })) overdueIds.add(entry.itemId);
    }

    const report = new PunchListReport({
      projectName,
      projectId: SheetScope.projectOf(String(sheetIdFor(0) ?? '')),
      documentName,
      generatedAt,
      generatedBy: actor.isAnonymous ? this.anonymousAuthor : actor.toString(),
      scope,
      includePhotos,
      includeLocations,
      entries,
      locations,
      sheetTitles,
      summary,
      overdueIds,
    });

    const rendered = await this.renderer.render(report, { sourceBytes: sourceBytes ?? null });

    return {
      bytes: rendered.bytes,
      fileName: report.fileName,
      pageCount: rendered.pageCount,
      itemCount: entries.length,
      totalCount: summary.total,
      report,
    };
  }
}
