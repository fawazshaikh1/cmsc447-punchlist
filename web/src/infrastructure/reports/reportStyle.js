import { LineCapStyle, rgb, StandardFonts } from 'pdf-lib';

import { sanitize, wrap } from '../export/PunchListPageWriter';

/**
 * The look of the punch list report, shared by its pages.
 *
 * Letter, portrait: a report is printed in an office and read at a desk, not
 * unrolled on a tailgate like the drawings it describes. Colours follow the
 * app — the sky blue of its header for the report's own chrome, and the
 * status colours of the pins for the items — so the PDF and the screen are
 * visibly one product.
 *
 * Every string is drawn through `sanitize` (the schedule writer's): the
 * standard fonts throw on anything outside WinAnsi, and descriptions are
 * typed by anyone, with any characters.
 */

export const PAGE = Object.freeze({
  width: 612,
  height: 792,
  margin: 40,
  /** Where content starts below the running header, and stops above the footer. */
  top: 792 - 74,
  bottom: 58,
});

export const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;

const hex = (value) => rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);

export const COLOURS = Object.freeze({
  brand: hex('#0978bd'),
  brandDeep: hex('#075a8e'),
  brandTint: hex('#e8f4fd'),
  brandLine: hex('#bfe0f7'),
  ink: hex('#0f172a'),
  text: hex('#1e293b'),
  muted: hex('#64748b'),
  faint: hex('#94a3b8'),
  rule: hex('#e2e8f0'),
  panel: hex('#f8fafc'),
  white: rgb(1, 1, 1),
});

/** The pin colours, with a pale tint for pills and darker words for text on it. */
const STATUS = Object.freeze({
  open: { fill: hex('#e8342a'), tint: hex('#fdeceb'), text: hex('#b42318'), label: 'OPEN' },
  ready_for_review: { fill: hex('#d08700'), tint: hex('#fdf3df'), text: hex('#8a5300'), label: 'READY FOR REVIEW' },
  closed: { fill: hex('#1f9d4d'), tint: hex('#e6f5ec'), text: hex('#136c34'), label: 'CLOSED' },
});

/** @param {string} statusKey A PinStatus. */
export function statusStyle(statusKey) {
  return STATUS[statusKey] ?? { fill: COLOURS.muted, tint: COLOURS.panel, text: COLOURS.text, label: String(statusKey ?? '').toUpperCase() };
}

/** @param {import('pdf-lib').PDFDocument} pdf */
export async function embedFonts(pdf) {
  return {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
}

/**
 * `drawText` that cannot throw, and that shortens a line with "..." rather
 * than letting it run off the page or into the next column.
 *
 * @returns {number} The width drawn.
 */
export function write(page, value, { x, y, size, font, color = COLOURS.text, maxWidth, opacity }) {
  let line = sanitize(value);
  if (maxWidth && font.widthOfTextAtSize(line, size) > maxWidth) {
    while (line.length > 1 && font.widthOfTextAtSize(`${line}...`, size) > maxWidth) line = line.slice(0, -1);
    line = `${line.trimEnd()}...`;
  }
  page.drawText(line, { x, y, size, font, color, ...(opacity === undefined ? {} : { opacity }) });
  return font.widthOfTextAtSize(line, size);
}

/** Lines of `value` that fit `width`. Never empty: '' is one blank line. */
export function linesOf(value, width, size, font) {
  return wrap(value, width, size, font);
}

export function widthOf(value, size, font) {
  return font.widthOfTextAtSize(sanitize(value), size);
}

/**
 * A rectangle with rounded corners. `x`, `y` is the bottom-left, as with
 * `drawRectangle`.
 */
export function roundedRect(page, { x, y, width, height, radius = 4, color, borderColor, borderWidth = 0, opacity }) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  // SVG coordinates: y grows down from the top-left corner, which is (x, y + height).
  const path = [
    `M ${r} 0`,
    `H ${width - r}`,
    `A ${r} ${r} 0 0 1 ${width} ${r}`,
    `V ${height - r}`,
    `A ${r} ${r} 0 0 1 ${width - r} ${height}`,
    `H ${r}`,
    `A ${r} ${r} 0 0 1 0 ${height - r}`,
    `V ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    'Z',
  ].join(' ');
  page.drawSvgPath(path, {
    x,
    y: y + height,
    ...(color ? { color } : {}),
    ...(borderColor && borderWidth > 0 ? { borderColor, borderWidth } : {}),
    ...(opacity === undefined ? {} : { opacity }),
  });
}

/**
 * A status pill — "OPEN" on pale red — with its left edge at `x` and its
 * baseline box centred on `y`. Returns its width, so pills can sit in a row.
 */
export function pill(page, label, { x, y, size = 7.5, font, fill, text }) {
  const padX = size * 0.85;
  const height = size * 2.1;
  const width = widthOf(label, size, font) + padX * 2;
  roundedRect(page, { x, y: y - height / 2, width, height, radius: height / 2, color: fill });
  write(page, label, { x: x + padX, y: y - size * 0.36, size, font, color: text });
  return width;
}

/**
 * The Punch List mark: a location pin with a tick in it, standing over the
 * dimension line of a drawing, on a sky-blue tile. The same geometry as
 * presentation/brand/Logo.jsx, on its 48-unit grid.
 *
 * @param {object} options
 * @param {number} options.x Left edge.
 * @param {number} options.y Bottom edge.
 * @param {number} options.size Width and height.
 * @param {boolean} [options.inverse] White tile and blue pin, for a blue band.
 */
export function drawLogoMark(page, { x, y, size, inverse = false }) {
  const scale = size / 48;
  const tile = inverse ? COLOURS.white : COLOURS.brand;
  const mark = inverse ? COLOURS.brand : COLOURS.white;
  const top = y + size;

  page.drawSvgPath(
    'M 11 0 H 37 A 11 11 0 0 1 48 11 V 37 A 11 11 0 0 1 37 48 H 11 A 11 11 0 0 1 0 37 V 11 A 11 11 0 0 1 11 0 Z',
    { x, y: top, scale, color: tile },
  );
  // The dimension line and its two architectural ticks.
  page.drawSvgPath('M 10 38.5 H 38 M 8.5 40.5 L 11.5 36.5 M 36.5 40.5 L 39.5 36.5', {
    x,
    y: top,
    scale,
    borderColor: mark,
    // In path units: the scale applies to the stroke as well as the path.
    borderWidth: 1.6,
    borderLineCap: LineCapStyle.Round,
    borderOpacity: 0.75,
  });
  page.drawSvgPath('M 24 35.5 C 24 35.5 14 26.4 14 19 A 10 10 0 0 1 34 19 C 34 26.4 24 35.5 24 35.5 Z', {
    x,
    y: top,
    scale,
    color: mark,
  });
  page.drawSvgPath('M 19.3 19.4 L 22.6 22.7 L 28.8 16.2', {
    x,
    y: top,
    scale,
    borderColor: tile,
    borderWidth: 2.8,
    borderLineCap: LineCapStyle.Round,
  });
}

/** "2 December 2026". */
export function longDate(date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** "2 Dec 2026, 3:00 pm" — when it was made, for the footer. */
export function stamp(date) {
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

/** A small capital label over a section — "LOCATION", "PHOTOS (3)". */
export function sectionLabel(page, label, { x, y, fonts, color = COLOURS.muted, size = 7.5 }) {
  write(page, String(label).toUpperCase(), { x, y, size, font: fonts.bold, color });
}
