import {
  clip,
  concatTransformationMatrix,
  drawObject,
  endPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
} from 'pdf-lib';

/**
 * Views of the drawing for the report: the part of a sheet around an item,
 * and the whole sheet small, as a key plan.
 *
 * ===========================================================================
 * THE DRAWING IS EMBEDDED ONCE PER SHEET, AND CLIPPED, NOT CROPPED
 * ===========================================================================
 * pdf-lib can embed a page cropped to a box, but every crop is a new copy of
 * the sheet's content — and an architectural sheet's content is the heavy
 * part of the file. Twenty items on one floor plan would carry twenty copies
 * of the floor plan. Instead each sheet is embedded once, whole, as a form,
 * and every view draws that one form scaled and moved into place inside a
 * clipping rectangle. The views stay vector, so the linework is as sharp
 * printed as it is on screen.
 *
 * ---------------------------------------------------------------------------
 * ROTATED SHEETS
 * ---------------------------------------------------------------------------
 * A sheet with /Rotate is shown turned by every viewer, and by the app. A view
 * drawn from the page's own coordinates would come out sideways, so points
 * are first turned into DISPLAY space — the sheet as a person sees it, origin
 * bottom-left — and the form is drawn through the matching matrix.
 */
export class PlanViews {
  /**
   * @param {import('pdf-lib').PDFDocument} pdf The report being written.
   * @param {ArrayBuffer|Uint8Array|null} sourceBytes The drawing set.
   */
  constructor(pdf, sourceBytes) {
    this.pdf = pdf;
    this.sourceBytes = sourceBytes;
    this.source = null;
    this.sheets = new Map();
  }

  /**
   * The sheet at `pageIndex`, embedded the first time it is asked for — or
   * null when there is no drawing, the page does not exist, or it cannot be
   * read. A report without a view is still a report.
   *
   * @param {number} pageIndex
   * @returns {Promise<Sheet|null>}
   */
  async sheet(pageIndex) {
    if (!this.sourceBytes) return null;
    if (this.sheets.has(pageIndex)) return this.sheets.get(pageIndex);

    let sheet = null;
    try {
      if (!this.source) {
        const bytes = this.sourceBytes instanceof Uint8Array ? this.sourceBytes : new Uint8Array(this.sourceBytes);
        this.source = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      }
      if (pageIndex >= 0 && pageIndex < this.source.getPageCount()) {
        const page = this.source.getPage(pageIndex);
        const box = page.getCropBox();
        const bounds = { left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height };
        const embedded = await this.pdf.embedPage(page, bounds);
        sheet = new Sheet(embedded, box, page.getRotation().angle);
      }
    } catch {
      sheet = null;
    }
    this.sheets.set(pageIndex, sheet);
    return sheet;
  }
}

/** One embedded sheet, and how its page coordinates turn into what a person sees. */
export class Sheet {
  constructor(embedded, box, rotation) {
    this.embedded = embedded;
    this.left = box.x;
    this.bottom = box.y;
    this.width = box.width;
    this.height = box.height;
    this.rotation = (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;

    const quarter = this.rotation === 90 || this.rotation === 270;
    /** The sheet as displayed. */
    this.display = { width: quarter ? this.height : this.width, height: quarter ? this.width : this.height };

    // From the form's own space (the crop box moved to the origin) to display
    // space. Clockwise, as /Rotate is.
    const W = this.width;
    const H = this.height;
    this.matrix = {
      0: [1, 0, 0, 1, 0, 0],
      90: [0, -1, 1, 0, 0, W],
      180: [-1, 0, 0, -1, W, H],
      270: [0, 1, -1, 0, H, 0],
    }[this.rotation];
  }

  /**
   * A point on the page, in PDF user space, as it appears on the displayed sheet.
   * @returns {{ x: number, y: number }}
   */
  toDisplay(ux, uy) {
    const x = ux - this.left;
    const y = uy - this.bottom;
    const [a, b, c, d, e, f] = this.matrix;
    return { x: a * x + c * y + e, y: b * x + d * y + f };
  }
}

/**
 * Draws a window of `sheet` into a box on `page`, `zoom` report points to a
 * sheet point, centred on `focus` where the sheet allows — near an edge the
 * window stops at the edge, so the view is never half empty.
 *
 * @param {import('pdf-lib').PDFPage} page
 * @param {Sheet} sheet
 * @param {{ x: number, y: number }} focus In display space.
 * @param {{ x: number, y: number, width: number, height: number, zoom: number }} box
 * @returns {{ focus: { x: number, y: number }, window: { left: number, bottom: number, width: number, height: number } }}
 *          Where the focus landed on the page, and which part of the sheet is shown.
 */
export function drawWindow(page, sheet, focus, { x, y, width, height, zoom }) {
  const span = { width: width / zoom, height: height / zoom };
  const place = (centre, size, whole) =>
    size >= whole ? (whole - size) / 2 : Math.min(Math.max(centre - size / 2, 0), whole - size);
  const left = place(focus.x, span.width, sheet.display.width);
  const bottom = place(focus.y, span.height, sheet.display.height);

  paint(page, sheet, { clipTo: { x, y, width, height }, zoom, tx: x - left * zoom, ty: y - bottom * zoom });

  return {
    focus: { x: x + (focus.x - left) * zoom, y: y + (focus.y - bottom) * zoom },
    window: { left, bottom, width: span.width, height: span.height },
  };
}

/**
 * The whole sheet, fitted into a box and centred in it — the key plan.
 * @returns {(point: { x: number, y: number }) => { x: number, y: number }}
 *          Turns a display-space point into a point on the page.
 */
export function drawWhole(page, sheet, { x, y, width, height }) {
  const zoom = Math.min(width / sheet.display.width, height / sheet.display.height);
  const ox = x + (width - sheet.display.width * zoom) / 2;
  const oy = y + (height - sheet.display.height * zoom) / 2;
  paint(page, sheet, { clipTo: { x, y, width, height }, zoom, tx: ox, ty: oy });
  return (point) => ({ x: ox + point.x * zoom, y: oy + point.y * zoom });
}

function paint(page, sheet, { clipTo, zoom, tx, ty }) {
  const [a, b, c, d, e, f] = sheet.matrix;
  const name = page.node.newXObject('Plan', sheet.embedded.ref);
  page.pushOperators(
    pushGraphicsState(),
    rectangle(clipTo.x, clipTo.y, clipTo.width, clipTo.height),
    clip(),
    endPath(),
    concatTransformationMatrix(zoom * a, zoom * b, zoom * c, zoom * d, zoom * e + tx, zoom * f + ty),
    drawObject(name),
    popGraphicsState(),
  );
}
