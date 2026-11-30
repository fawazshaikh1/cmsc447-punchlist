import { documentNameOf } from '../documents/sheetNames';

/**
 * Where a change was made, for listing it: the drawing, and the sheet's place
 * in it ("Set.pdf", sheet 3). Null for a change not on a sheet.
 *
 * @param {{ sheetId: string|null }} change
 * @returns {{ documentName: string, sheetNumber: number }|null}
 */
export function placeOf(change) {
  const documentName = documentNameOf(change?.sheetId);
  const page = /#(\d+)$/.exec(change?.sheetId ?? '');
  return documentName && page ? { documentName, sheetNumber: Number(page[1]) + 1 } : null;
}
