import { Colour } from './Colour';

/**
 * The colours someone used last, newest first — the row of "recent" swatches
 * under the picker, so the custom colour picked for fire-stopping this morning
 * is one tap away this afternoon.
 *
 * Immutable: `with` returns a new list. Kept per device by the presentation
 * tier; this class only decides what the list is.
 */
export class RecentColours {
  /** How many are kept — one row of swatches. */
  static LIMIT = 8;

  /** @param {string[]} [hexes] Newest first. Invalid and repeated ones are dropped. */
  constructor(hexes = []) {
    const kept = [];
    for (const hex of Array.isArray(hexes) ? hexes : []) {
      const colour = typeof hex === 'string' ? Colour.parse(hex) : null;
      if (!colour || !hex.trim().startsWith('#')) continue;
      const normal = colour.toHex();
      if (!kept.includes(normal)) kept.push(normal);
      if (kept.length === RecentColours.LIMIT) break;
    }
    this.list = Object.freeze(kept);
    Object.freeze(this);
  }

  /**
   * @param {Colour|string} colour Used just now.
   * @returns {RecentColours}
   */
  with(colour) {
    const hex = colour instanceof Colour ? colour.toHex() : Colour.fromHex(colour).toHex();
    return new RecentColours([hex, ...this.list.filter((other) => other !== hex)]);
  }

  /** @returns {string[]} */
  toJSON() {
    return [...this.list];
  }

  /**
   * Whatever was saved — which, coming from storage, may be anything at all.
   * @param {unknown} raw
   * @returns {RecentColours}
   */
  static fromJSON(raw) {
    return new RecentColours(Array.isArray(raw) ? raw : []);
  }
}
