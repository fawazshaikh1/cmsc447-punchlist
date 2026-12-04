import { PDFDocument } from 'pdf-lib';

import { CalendarDate } from '../../domain/details/CalendarDate';
import { ItemPageSection } from '../../domain/itempages/ItemPageSection';
import { ReportRenderer } from '../../domain/ports/ReportRenderer';
import { assertInstanceOf } from '../../domain/support/contracts';
import { drawWhole, drawWindow, PlanViews } from './planView';
import {
  COLOURS,
  CONTENT_WIDTH,
  drawLogoMark,
  embedFonts,
  linesOf,
  longDate,
  PAGE,
  pill,
  roundedRect,
  sectionLabel,
  stamp,
  statusStyle,
  widthOf,
  write,
} from './reportStyle';

/**
 * The punch list report as a PDF. TIER 3.
 *
 *   page 1      the cover: project, drawing set, who made it and when, and
 *               where the punch list stands — counts, overdue, progress
 *   page 2..    the item list: every listed item in a line, numbered as on
 *               the drawing
 *   then        a page per item: its description and details, where it is on
 *               the drawing (a view around its pin, and the whole sheet as a
 *               key plan), and its photos, continued over as many pages as
 *               they need
 *
 * Every page after the cover carries the report's name, the project and the
 * drawing set at the top, and who made it, when, and "Page N of M" at the
 * bottom — the footer is written last, once the number of pages is known.
 *
 * Nothing here decides what is in the report: the items, their numbers and
 * the totals arrive in the PunchListReport, decided by ReportService.
 */
export class PdfLibReportRenderer extends ReportRenderer {
  /**
   * @param {object} [options]
   * @param {import('../../domain/ports/MediaStore').MediaStore|null} [options.media]
   *        Where photo bytes are read from.
   * @param {import('../../domain/ports/ItemPhotoRepository').ItemPhotoRepository|null} [options.itemPhotos]
   *        Which photos each item has. Without one (browser mode) items are
   *        listed with no photos.
   * @param {ItemPageSection[]} [options.sections] More to print on each item's
   *        page, under its details — its comment threads, say. See
   *        domain/itempages.
   */
  constructor({ media = null, itemPhotos = null, sections = [] } = {}) {
    super();
    this.media = media;
    this.itemPhotos = itemPhotos;
    for (const section of sections) assertInstanceOf(section, ItemPageSection, 'item page section');
    this.sections = sections;
  }

  /**
   * @param {import('../../domain/reports/PunchListReport').PunchListReport} report
   * @param {{ sourceBytes?: ArrayBuffer|Uint8Array|null }} [options]
   * @returns {Promise<{ bytes: Uint8Array, pageCount: number }>}
   */
  async render(report, { sourceBytes = null } = {}) {
    const pdf = await PDFDocument.create();
    const title = `Punch list report - ${report.projectName || report.documentName}`;
    pdf.setTitle(title);
    pdf.setAuthor(report.generatedBy);
    pdf.setSubject(`${report.documentName} - ${report.scopeLabel}`);
    pdf.setCreator('Punch List');
    pdf.setProducer('Punch List');
    pdf.setCreationDate(report.generatedAt);

    const fonts = await embedFonts(pdf);
    const photosByItem = report.includePhotos ? await this.#photosFor(report) : new Map();
    const sections = await this.#sectionsFor(report);
    const views = new PlanViews(pdf, report.includeLocations ? sourceBytes : null);
    const images = new Map();
    const image = async (photo) => {
      if (!images.has(photo.media.key)) images.set(photo.media.key, await this.#embedPhoto(pdf, photo));
      return images.get(photo.media.key);
    };

    const ctx = { pdf, report, fonts, photosByItem, sections, views, image };

    const cover = pdf.addPage([PAGE.width, PAGE.height]);
    drawItemList(ctx);
    const detailsStart = pdf.getPageCount() + 1;
    for (const entry of report.entries) await drawItem(ctx, entry);

    drawCover(cover, ctx, { listPage: 2, detailsPage: report.entries.length > 0 ? detailsStart : null });
    drawRunningHeads(ctx);

    return { bytes: await pdf.save(), pageCount: pdf.getPageCount() };
  }

  async #photosFor(report) {
    if (!this.itemPhotos || report.projectId === null) return new Map();
    try {
      return await this.itemPhotos.listForProject(report.projectId);
    } catch {
      // The list of items is the report; its photos are worth having but not
      // worth failing it over. Each item then says it has none.
      return new Map();
    }
  }

  /**
   * What each section prints, read once for the report. A section that cannot
   * be read is left out, for the same reason as the photos: the report is a
   * read anyone can make again, so it is better made without the comments than
   * not made at all.
   */
  async #sectionsFor(report) {
    const scope = { projectId: report.projectId, itemIds: report.entries.map((entry) => entry.itemId) };
    return Promise.all(this.sections.map((section) => section.load(scope).catch(() => new Map())));
  }

  /** The photo, embedded once — or null when its bytes cannot be read. */
  async #embedPhoto(pdf, photo) {
    try {
      const blob = await this.media?.get(photo.media.key);
      if (!blob) return null;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return photo.media.mimeType === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    } catch {
      return null;
    }
  }
}

// =============================================================================
// THE COVER
// =============================================================================

const BAND = 262;

function drawCover(page, { report, fonts }, { listPage, detailsPage }) {
  const { width, height, margin } = PAGE;
  const { summary } = report;

  // The band: the app's sky blue, ruled faintly like drawing paper.
  page.drawRectangle({ x: 0, y: height - BAND, width, height: BAND, color: COLOURS.brand });
  for (let x = 24; x < width; x += 24) {
    page.drawLine({ start: { x, y: height - BAND }, end: { x, y: height }, thickness: 0.5, color: COLOURS.white, opacity: 0.07 });
  }
  for (let y = height - BAND + 24; y < height; y += 24) {
    page.drawLine({ start: { x: 0, y }, end: { x: width, y }, thickness: 0.5, color: COLOURS.white, opacity: 0.07 });
  }
  page.drawRectangle({ x: 0, y: height - BAND, width, height: 5, color: COLOURS.brandDeep });

  drawLogoMark(page, { x: margin, y: height - 72, size: 30, inverse: true });
  write(page, 'Punch List', { x: margin + 40, y: height - 62, size: 15, font: fonts.bold, color: COLOURS.white });
  const dated = longDate(report.generatedAt);
  write(page, dated, {
    x: width - margin - widthOf(dated, 10, fonts.regular),
    y: height - 61,
    size: 10,
    font: fonts.regular,
    color: COLOURS.white,
  });

  write(page, 'Punch list report', { x: margin, y: height - 142, size: 34, font: fonts.bold, color: COLOURS.white });
  write(page, report.projectName || report.documentName, {
    x: margin, y: height - 172, size: 17, font: fonts.bold, color: COLOURS.white, maxWidth: CONTENT_WIDTH,
  });
  write(page, `Drawing set: ${report.documentName}`, {
    x: margin, y: height - 196, size: 11, font: fonts.regular, color: COLOURS.brandLine, maxWidth: CONTENT_WIDTH,
  });
  write(page, `${report.scopeLabel}  -  ${report.entries.length} of ${summary.total} item${summary.total === 1 ? '' : 's'} listed`, {
    x: margin, y: height - 216, size: 10, font: fonts.regular, color: COLOURS.white, opacity: 0.9,
  });

  // --- where the punch list stands ---------------------------------------------
  let y = height - BAND - 40;
  sectionLabel(page, 'Where the punch list stands', { x: margin, y, fonts });
  y -= 12;

  const tiles = [
    { label: 'Open', value: summary.open, style: statusStyle('open') },
    { label: 'Ready for review', value: summary.readyForReview, style: statusStyle('ready_for_review') },
    { label: 'Closed', value: summary.closed, style: statusStyle('closed') },
    { label: 'Overdue', value: summary.overdue, style: statusStyle('open'), warn: true },
  ];
  const gap = 12;
  const tileWidth = (CONTENT_WIDTH - gap * (tiles.length - 1)) / tiles.length;
  const tileHeight = 76;
  tiles.forEach((tile, index) => {
    const x = margin + index * (tileWidth + gap);
    roundedRect(page, { x, y: y - tileHeight, width: tileWidth, height: tileHeight, radius: 6, color: tile.warn && tile.value > 0 ? tile.style.tint : COLOURS.panel, borderColor: COLOURS.rule, borderWidth: 0.75 });
    page.drawRectangle({ x: x + 12, y: y - 14, width: 22, height: 3, color: tile.style.fill });
    write(page, String(tile.value), { x: x + 12, y: y - 48, size: 28, font: fonts.bold, color: tile.value > 0 || !tile.warn ? tile.style.text : COLOURS.muted });
    write(page, tile.label, { x: x + 12, y: y - 64, size: 9, font: fonts.regular, color: COLOURS.muted, maxWidth: tileWidth - 20 });
  });
  y -= tileHeight + 26;

  // Progress: closed, then waiting for review, then open.
  write(page, 'Progress', { x: margin, y, size: 9.5, font: fonts.bold, color: COLOURS.text });
  const done = `${summary.percentClosed}% closed`;
  write(page, done, { x: margin + CONTENT_WIDTH - widthOf(done, 9.5, fonts.bold), y, size: 9.5, font: fonts.bold, color: statusStyle('closed').text });
  y -= 14;
  roundedRect(page, { x: margin, y: y - 8, width: CONTENT_WIDTH, height: 8, radius: 4, color: COLOURS.rule });
  let x = margin;
  for (const [count, key] of [[summary.closed, 'closed'], [summary.readyForReview, 'ready_for_review'], [summary.open, 'open']]) {
    if (summary.total === 0 || count === 0) continue;
    const w = (CONTENT_WIDTH * count) / summary.total;
    page.drawRectangle({ x, y: y - 8, width: w, height: 8, color: statusStyle(key).fill });
    x += w;
  }
  y -= 24;
  let legend = margin;
  for (const [count, key, label] of [[summary.closed, 'closed', 'Closed'], [summary.readyForReview, 'ready_for_review', 'Ready for review'], [summary.open, 'open', 'Open']]) {
    page.drawCircle({ x: legend + 3.5, y: y + 3, size: 3.5, color: statusStyle(key).fill });
    legend += 11 + write(page, `${label} ${count}`, { x: legend + 11, y, size: 8.5, font: fonts.regular, color: COLOURS.muted }) + 16;
  }

  // --- about this report --------------------------------------------------------
  y -= 34;
  sectionLabel(page, 'About this report', { x: margin, y, fonts });
  y -= 8;
  const included = [report.includeLocations ? 'locations on the drawing' : null, report.includePhotos ? 'photos' : null].filter(Boolean);
  const rows = [
    ['Project', report.projectName || '-'],
    ['Drawing set', report.documentName],
    ['Prepared by', report.generatedBy],
    ['Generated', stamp(report.generatedAt)],
    ['Items listed', `${report.scopeLabel} (${report.entries.length} of ${summary.total})`],
    ['Each item shows', included.length > 0 ? `Its details, ${included.join(' and ')}` : 'Its details'],
  ];
  for (const [label, value] of rows) {
    y -= 21;
    write(page, label, { x: margin, y: y + 6, size: 9, font: fonts.regular, color: COLOURS.muted });
    write(page, value, { x: margin + 120, y: y + 6, size: 10, font: fonts.bold, color: COLOURS.text, maxWidth: CONTENT_WIDTH - 120 });
    page.drawLine({ start: { x: margin, y: y - 2 }, end: { x: margin + CONTENT_WIDTH, y: y - 2 }, thickness: 0.5, color: COLOURS.rule });
  }

  // --- contents -----------------------------------------------------------------
  y -= 34;
  sectionLabel(page, 'In this report', { x: margin, y, fonts });
  const contents = [['Item list', listPage], ...(detailsPage ? [['Item details, with locations and photos', detailsPage]] : [])];
  for (const [label, at] of contents) {
    y -= 18;
    write(page, label, { x: margin, y, size: 10, font: fonts.regular, color: COLOURS.text });
    const p = `Page ${at}`;
    write(page, p, { x: margin + CONTENT_WIDTH - widthOf(p, 10, fonts.regular), y, size: 10, font: fonts.regular, color: COLOURS.muted });
  }

  write(page, 'Made with Punch List. This report shows the items as they stood when it was generated; making it locks or changes nothing.', {
    x: margin, y: 34, size: 7.5, font: fonts.regular, color: COLOURS.faint, maxWidth: CONTENT_WIDTH,
  });
}

// =============================================================================
// THE ITEM LIST
// =============================================================================

function columnsFor(includePhotos) {
  const columns = [
    { key: 'number', label: 'No.', width: 34 },
    { key: 'sheet', label: 'Sheet', width: 62 },
    { key: 'description', label: 'Description', width: includePhotos ? 190 : 196 },
    { key: 'status', label: 'Status', width: 100 },
    { key: 'details', label: 'Details', width: includePhotos ? 102 : 140 },
    ...(includePhotos ? [{ key: 'photos', label: 'Photos', width: 44 }] : []),
  ];
  let x = PAGE.margin;
  for (const column of columns) {
    column.x = x;
    x += column.width;
  }
  return columns;
}

function drawItemList({ pdf, report, fonts, photosByItem }) {
  const columns = columnsFor(report.includePhotos);
  const col = Object.fromEntries(columns.map((column) => [column.key, column]));
  const pad = 6;

  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.top;
  write(page, 'Item list', { x: PAGE.margin, y: y - 18, size: 18, font: fonts.bold, color: COLOURS.ink });
  const count = report.entries.length;
  write(page, `${count} item${count === 1 ? '' : 's'}  -  ${report.scopeLabel}  -  numbered as on the drawing`, {
    x: PAGE.margin, y: y - 34, size: 9.5, font: fonts.regular, color: COLOURS.muted,
  });
  y -= 50;

  const head = () => {
    page.drawRectangle({ x: PAGE.margin, y: y - 22, width: CONTENT_WIDTH, height: 22, color: COLOURS.brandTint });
    for (const column of columns) {
      write(page, column.label.toUpperCase(), { x: column.x + pad, y: y - 14.5, size: 7.5, font: fonts.bold, color: COLOURS.brandDeep });
    }
    y -= 22;
  };
  head();

  if (count === 0) {
    write(page, 'No items match this report. Every item on the drawing set falls outside what was asked for.', {
      x: PAGE.margin + pad, y: y - 20, size: 9.5, font: fonts.regular, color: COLOURS.muted, maxWidth: CONTENT_WIDTH - pad * 2,
    });
    return;
  }

  report.entries.forEach((entry, index) => {
    const description = linesOf(entry.descriptionForPrint, col.description.width - pad * 2, 9.5, fonts.regular);
    const details = entry.details
      .slice(0, 3)
      .flatMap(({ label, value }) => linesOf(`${label}: ${value}`, col.details.width - pad * 2, 8, fonts.regular));
    const overdue = report.isOverdue(entry);
    const height = Math.max(description.length * 12.5, details.length * 10.5, overdue ? 32 : 18) + 14;

    if (y - height < PAGE.bottom) {
      page = pdf.addPage([PAGE.width, PAGE.height]);
      y = PAGE.top;
      head();
    }

    if (index % 2 === 1) page.drawRectangle({ x: PAGE.margin, y: y - height, width: CONTENT_WIDTH, height, color: COLOURS.panel });
    const top = y - 15;

    write(page, String(entry.number), { x: col.number.x + pad, y: top, size: 9.5, font: fonts.bold, color: COLOURS.ink });
    write(page, entry.sheetLabel, { x: col.sheet.x + pad, y: top, size: 9, font: fonts.regular, color: COLOURS.text, maxWidth: col.sheet.width - pad * 2 });
    description.forEach((line, n) =>
      write(page, line, { x: col.description.x + pad, y: top - n * 12.5, size: 9.5, font: entry.description ? fonts.regular : fonts.bold, color: entry.description ? COLOURS.text : COLOURS.muted }),
    );
    const style = statusStyle(entry.statusKey);
    pill(page, style.label, { x: col.status.x + pad, y: top + 3, size: 6.8, font: fonts.bold, fill: style.tint, text: style.text });
    if (overdue) {
      const late = statusStyle('open');
      pill(page, 'OVERDUE', { x: col.status.x + pad, y: top - 12, size: 6.8, font: fonts.bold, fill: late.fill, text: COLOURS.white });
    }
    details.forEach((line, n) => write(page, line, { x: col.details.x + pad, y: top - n * 10.5, size: 8, font: fonts.regular, color: COLOURS.muted }));
    if (col.photos) {
      const photos = photosByItem.get(entry.itemId)?.length ?? 0;
      write(page, photos > 0 ? String(photos) : '-', { x: col.photos.x + pad, y: top, size: 9, font: fonts.regular, color: photos > 0 ? COLOURS.text : COLOURS.faint });
    }

    y -= height;
    page.drawLine({ start: { x: PAGE.margin, y }, end: { x: PAGE.margin + CONTENT_WIDTH, y }, thickness: 0.5, color: COLOURS.rule });
  });
}

// =============================================================================
// A PAGE PER ITEM
// =============================================================================

const VIEW = { width: 316, height: 226 };
const PHOTO = { columns: 2, gap: 16, imageHeight: 168 };

async function drawItem(ctx, entry) {
  const { pdf, report, fonts, photosByItem, sections, views, image } = ctx;
  const style = statusStyle(entry.statusKey);
  const overdue = report.isOverdue(entry);

  const newPage = (continued) => {
    const page = pdf.addPage([PAGE.width, PAGE.height]);
    let y = PAGE.top - 6;
    write(page, `Item ${entry.number}${continued ? ' (continued)' : ''}`, { x: PAGE.margin, y, size: 10.5, font: fonts.bold, color: COLOURS.brand });
    // Status at the right, and overdue beside it.
    let right = PAGE.margin + CONTENT_WIDTH;
    const statusWidth = widthOf(style.label, 7.2, fonts.bold) + 7.2 * 1.7;
    right -= statusWidth;
    pill(page, style.label, { x: right, y: y + 3.5, size: 7.2, font: fonts.bold, fill: style.tint, text: style.text });
    if (overdue) {
      const lateWidth = widthOf('OVERDUE', 7.2, fonts.bold) + 7.2 * 1.7;
      right -= lateWidth + 6;
      pill(page, 'OVERDUE', { x: right, y: y + 3.5, size: 7.2, font: fonts.bold, fill: statusStyle('open').fill, text: COLOURS.white });
    }
    y -= 26;
    return { page, y };
  };

  let { page, y } = newPage(false);

  // What it is.
  const heading = linesOf(entry.descriptionForPrint, CONTENT_WIDTH, 17, fonts.bold);
  heading.slice(0, 4).forEach((line, n) => {
    const last = n === 3 && heading.length > 4;
    write(page, last ? `${line}...` : line, { x: PAGE.margin, y: y - n * 21, size: 17, font: fonts.bold, color: entry.description ? COLOURS.ink : COLOURS.muted });
  });
  y -= Math.min(heading.length, 4) * 21 + 2;
  const location = report.locationOf(entry);
  const where = location ? report.sheetTitleOf(entry) : 'Not on a sheet';
  write(page, `${where}${entry.raisedOn ? `   -   Raised ${entry.raisedOn}` : ''}`, {
    x: PAGE.margin, y, size: 9.5, font: fonts.regular, color: COLOURS.muted, maxWidth: CONTENT_WIDTH,
  });
  y -= 14;
  page.drawLine({ start: { x: PAGE.margin, y }, end: { x: PAGE.margin + CONTENT_WIDTH, y }, thickness: 0.75, color: COLOURS.rule });
  y -= 22;

  // Where it is, and what is recorded about it, side by side.
  const sheet = report.includeLocations && location ? await views.sheet(location.pageIndex) : null;
  const facts = [
    ['Status', style.label === 'READY FOR REVIEW' ? 'Ready for review' : capitalise(style.label), style.text],
    ['Sheet', location ? entry.sheetLabel : 'Not on a sheet'],
    ...(entry.raisedOn ? [['Raised on', entry.raisedOn]] : []),
    ...(overdue ? [['Overdue', 'Past its due date', statusStyle('open').text]] : []),
    ...entry.details.map(({ label, value }) => [label, value]),
  ];

  let bottom;
  if (sheet) {
    sectionLabel(page, 'Location on the drawing', { x: PAGE.margin, y, fonts });
    const box = { x: PAGE.margin, y: y - 10 - VIEW.height, width: VIEW.width, height: VIEW.height };
    drawLocation(page, sheet, location, entry, style, box, fonts);
    write(page, report.sheetTitleOf(entry), {
      x: PAGE.margin, y: box.y - 13, size: 8.5, font: fonts.regular, color: COLOURS.muted, maxWidth: VIEW.width,
    });
    const factsX = PAGE.margin + VIEW.width + 22;
    const factsBottom = drawFacts(page, facts, { x: factsX, y, width: PAGE.margin + CONTENT_WIDTH - factsX, fonts });
    bottom = Math.min(box.y - 22, factsBottom);
  } else {
    bottom = drawFacts(page, facts, { x: PAGE.margin, y, width: CONTENT_WIDTH, fonts, columns: 2 });
  }

  // Whatever else is printed about it — what was said about it, say — full
  // width under the details, and before the photos, which can run for pages.
  for (const content of sections.map((byItem) => byItem.get(entry.itemId)).filter(Boolean)) {
    ({ page, y: bottom } = drawSection(page, content, { y: bottom, fonts, newPage }));
  }

  if (!report.includePhotos) return;

  // The photos, two to a row, continued over as many pages as they need.
  const photos = photosByItem.get(entry.itemId) ?? [];
  y = bottom - 18;
  sectionLabel(page, photos.length === 0 ? 'Photos' : `Photos (${photos.length})`, { x: PAGE.margin, y, fonts });
  y -= 10;
  if (photos.length === 0) {
    write(page, 'No photos attached.', { x: PAGE.margin, y: y - 12, size: 9.5, font: fonts.regular, color: COLOURS.muted });
    return;
  }

  const cellWidth = (CONTENT_WIDTH - PHOTO.gap * (PHOTO.columns - 1)) / PHOTO.columns;
  const cellHeight = PHOTO.imageHeight + 34;
  let next = 0;
  while (next < photos.length) {
    const rows = Math.floor((y - PAGE.bottom + PHOTO.gap) / (cellHeight + PHOTO.gap));
    if (rows < 1) {
      ({ page, y } = newPage(true));
      sectionLabel(page, `Photos (${photos.length}), continued`, { x: PAGE.margin, y, fonts });
      y -= 10;
      continue;
    }
    for (let slot = 0; slot < rows * PHOTO.columns && next < photos.length; slot++, next++) {
      const x = PAGE.margin + (slot % PHOTO.columns) * (cellWidth + PHOTO.gap);
      const top = y - Math.floor(slot / PHOTO.columns) * (cellHeight + PHOTO.gap);
      drawPhoto(page, photos[next], await image(photos[next]), { x, top, width: cellWidth, fonts });
    }
    if (next < photos.length) {
      ({ page, y } = newPage(true));
      sectionLabel(page, `Photos (${photos.length}), continued`, { x: PAGE.margin, y, fonts });
      y -= 10;
    }
  }
}

/** The view of the drawing around the item, its pin, and a key plan in the corner. */
function drawLocation(page, sheet, location, entry, style, box, fonts) {
  roundedRect(page, { ...box, radius: 4, color: COLOURS.white });
  const focus = sheet.toDisplay(location.x, location.y);
  // About a quarter of the sheet's width across the view, within limits: close
  // enough to read the room, far enough out to see which room it is.
  const span = Math.min(Math.max(sheet.display.width * 0.25, 240), 900);
  const { focus: at, window } = drawWindow(page, sheet, focus, { ...box, zoom: box.width / span });

  page.drawCircle({ x: at.x, y: at.y, size: 21, color: style.fill, opacity: 0.16 });
  page.drawCircle({ x: at.x, y: at.y, size: 10, color: style.fill, borderColor: COLOURS.white, borderWidth: 1.8 });
  const number = String(entry.number);
  const size = number.length > 2 ? 6.5 : 8;
  write(page, number, { x: at.x - widthOf(number, size, fonts.bold) / 2, y: at.y - size * 0.36, size, font: fonts.bold, color: COLOURS.white });

  // The key plan: the whole sheet, with the part shown above outlined — in
  // the corner of the view furthest from the pin, so it never covers it.
  const inset = { width: 96, height: 66 };
  const pinOnRight = at.x > box.x + box.width / 2;
  const pinOnTop = at.y > box.y + box.height / 2;
  inset.x = pinOnRight ? box.x + 7 : box.x + box.width - inset.width - 7;
  inset.y = pinOnTop ? box.y + 7 : box.y + box.height - inset.height - 7;
  page.drawRectangle({ ...inset, color: COLOURS.white, borderColor: COLOURS.faint, borderWidth: 0.5 });
  const onKey = drawWhole(page, sheet, { x: inset.x + 3, y: inset.y + 3, width: inset.width - 6, height: inset.height - 6 });
  const corner = onKey({ x: window.left, y: window.bottom });
  const far = onKey({ x: window.left + window.width, y: window.bottom + window.height });
  page.drawRectangle({
    x: Math.max(corner.x, inset.x + 1),
    y: Math.max(corner.y, inset.y + 1),
    width: Math.min(far.x, inset.x + inset.width - 1) - Math.max(corner.x, inset.x + 1),
    height: Math.min(far.y, inset.y + inset.height - 1) - Math.max(corner.y, inset.y + 1),
    borderColor: COLOURS.brand,
    borderWidth: 1,
    color: COLOURS.brand,
    opacity: 0.08,
  });
  const dot = onKey(focus);
  page.drawCircle({ x: dot.x, y: dot.y, size: 2.2, color: style.fill });

  roundedRect(page, { ...box, radius: 4, borderColor: COLOURS.rule, borderWidth: 1 });
}

/**
 * Label over value, down a column — or two columns when there is no view of
 * the drawing beside them.
 * @returns {number} The y below the last fact.
 */
function drawFacts(page, facts, { x, y, width, fonts, columns = 1 }) {
  sectionLabel(page, 'Details', { x, y, fonts });
  const gap = 18;
  const columnWidth = (width - gap * (columns - 1)) / columns;
  const tops = Array.from({ length: columns }, () => y - 18);
  facts.forEach(([label, value, colour], index) => {
    const column = index % columns;
    let at = tops[column];
    const cx = x + column * (columnWidth + gap);
    write(page, label, { x: cx, y: at, size: 8, font: fonts.regular, color: COLOURS.muted, maxWidth: columnWidth });
    at -= 13;
    for (const line of linesOf(value, columnWidth, 10, fonts.bold).slice(0, 4)) {
      write(page, line, { x: cx, y: at, size: 10, font: fonts.bold, color: colour ?? COLOURS.text });
      at -= 13;
    }
    tops[column] = at - 7;
  });
  return Math.min(...tops);
}

/**
 * A section from domain/itempages: a label, then each entry — who and when in
 * bold over what was said — with replies indented behind a rule. Wherever the
 * next line would not fit it carries on under "Item n (continued)", so nothing
 * said is ever cut off.
 *
 * @returns {{ page: import('pdf-lib').PDFPage, y: number }} The y below the
 *          section, as drawFacts returns, and the page it ended on.
 */
function drawSection(page, content, { y, fonts, newPage }) {
  const LINE = 12.5;
  const continued = () => {
    ({ page, y } = newPage(true));
    sectionLabel(page, `${content.heading}, continued`, { x: PAGE.margin, y, fonts });
    at = y - 18;
  };

  // The label keeps the first entry's lead and a line of what was said.
  y -= 18;
  if (y - 18 - 13 - LINE < PAGE.bottom) ({ page, y } = newPage(true));
  sectionLabel(page, content.heading, { x: PAGE.margin, y, fonts });
  let at = y - 18;

  for (const entry of content.entries) {
    const indent = entry.depth > 0 ? 20 : 0;
    const x = PAGE.margin + indent;
    const width = CONTENT_WIDTH - indent;
    if (at - 13 - LINE < PAGE.bottom) continued();

    let ruleTop = at + 9;
    const rule = () => {
      if (indent > 0) page.drawLine({ start: { x: x - 10, y: ruleTop }, end: { x: x - 10, y: at + LINE - 3 }, thickness: 1.5, color: COLOURS.brandLine });
    };

    write(page, entry.lead, { x, y: at, size: 8.5, font: fonts.bold, color: COLOURS.muted, maxWidth: width });
    at -= 13;
    for (const line of linesOf(entry.text, width, 9.5, fonts.regular)) {
      if (at < PAGE.bottom) {
        rule();
        continued();
        ruleTop = at + 9;
      }
      write(page, line, { x, y: at, size: 9.5, font: fonts.regular, color: COLOURS.text });
      at -= LINE;
    }
    rule();
    at -= 7;
  }
  return { page, y: at + LINE };
}

function drawPhoto(page, photo, embedded, { x, top, width, fonts }) {
  const height = PHOTO.imageHeight;
  const boxBottom = top - height;
  roundedRect(page, { x, y: boxBottom, width, height, radius: 4, color: COLOURS.panel });
  if (embedded) {
    const scale = Math.min(width / embedded.width, height / embedded.height);
    const w = embedded.width * scale;
    const h = embedded.height * scale;
    page.drawImage(embedded, { x: x + (width - w) / 2, y: boxBottom + (height - h) / 2, width: w, height: h });
  } else {
    write(page, 'Photo not available', { x: x + 12, y: boxBottom + height / 2 - 4, size: 9.5, font: fonts.regular, color: COLOURS.muted });
  }
  roundedRect(page, { x, y: boxBottom, width, height, radius: 4, borderColor: COLOURS.rule, borderWidth: 0.75 });

  let y = boxBottom - 13;
  if (photo.caption) {
    write(page, photo.caption, { x, y, size: 9, font: fonts.bold, color: COLOURS.text, maxWidth: width });
    y -= 11.5;
  }
  const added = photo.addedAt instanceof Date && !Number.isNaN(photo.addedAt.valueOf())
    ? `, ${CalendarDate.fromLocalDate(photo.addedAt)}`
    : '';
  write(page, `Added by ${photo.addedBy}${added}`, { x, y, size: 8, font: fonts.regular, color: COLOURS.muted, maxWidth: width });
}

// =============================================================================
// RUNNING HEADS
// =============================================================================

function drawRunningHeads({ pdf, report, fonts }) {
  const pages = pdf.getPages();
  const total = pages.length;
  pages.forEach((page, index) => {
    if (index === 0) return;
    const { margin, height } = PAGE;
    drawLogoMark(page, { x: margin, y: height - 50, size: 15 });
    let x = margin + 21;
    x += write(page, 'Punch list report', { x, y: height - 45.5, size: 9, font: fonts.bold, color: COLOURS.brand });
    if (report.projectName) write(page, `  -  ${report.projectName}`, { x, y: height - 45.5, size: 9, font: fonts.regular, color: COLOURS.muted, maxWidth: 230 });
    const set = report.documentName;
    const setWidth = Math.min(widthOf(set, 9, fonts.regular), 200);
    write(page, set, { x: margin + CONTENT_WIDTH - setWidth, y: height - 45.5, size: 9, font: fonts.regular, color: COLOURS.muted, maxWidth: 200 });
    page.drawLine({ start: { x: margin, y: height - 58 }, end: { x: margin + CONTENT_WIDTH, y: height - 58 }, thickness: 0.75, color: COLOURS.rule });

    page.drawLine({ start: { x: margin, y: 44 }, end: { x: margin + CONTENT_WIDTH, y: 44 }, thickness: 0.5, color: COLOURS.rule });
    write(page, `Generated ${stamp(report.generatedAt)} by ${report.generatedBy}`, { x: margin, y: 30, size: 7.5, font: fonts.regular, color: COLOURS.muted, maxWidth: 400 });
    const number = `Page ${index + 1} of ${total}`;
    write(page, number, { x: margin + CONTENT_WIDTH - widthOf(number, 7.5, fonts.regular), y: 30, size: 7.5, font: fonts.regular, color: COLOURS.muted });
  });
}

function capitalise(text) {
  const lower = String(text).toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
