/**
 * A colour as a person picks one, and as a markup stores one.
 *
 * ===========================================================================
 * WHY TWO DESCRIPTIONS OF THE SAME THING
 * ===========================================================================
 * A markup keeps `#rrggbb` (see MarkupStyle) because that is what a PDF, an
 * SVG and the server all understand. Nobody picks a colour that way, though:
 * a colour picker is hue (which colour), saturation (how strong) and value
 * (how bright) — HSV — because those are the three things a person adjusts
 * separately. This class is the one place the two are converted, so the disc,
 * the slider, the hex box and the stored style can never disagree about what
 * colour is selected.
 *
 * Channels are whole numbers 0–255. HSV is fractional and is never rounded
 * here, so a colour taken apart into HSV and put back together returns the
 * exact same hex code — the picker opening on a markup's colour must not
 * nudge it by one step just by being opened.
 */
export class Colour {
  /**
   * @param {number} red   0–255, whole.
   * @param {number} green 0–255, whole.
   * @param {number} blue  0–255, whole.
   */
  constructor(red, green, blue) {
    for (const [name, channel] of [['red', red], ['green', green], ['blue', blue]]) {
      if (!Number.isInteger(channel) || channel < 0 || channel > 255) {
        throw new RangeError(`Colour ${name} must be a whole number from 0 to 255, received ${channel}.`);
      }
    }
    this.red = red;
    this.green = green;
    this.blue = blue;
    Object.freeze(this);
  }

  /**
   * `#rrggbb` or `#rgb`, in either case. Anything else is refused: a stored
   * colour that cannot be read is a bug to surface, not a colour to guess.
   *
   * @param {string} hex
   * @returns {Colour}
   */
  static fromHex(hex) {
    const colour = typeof hex === 'string' && hex.startsWith('#') ? Colour.parse(hex) : null;
    if (!colour) throw new RangeError(`A colour must be written #rrggbb or #rgb, received "${hex}".`);
    return colour;
  }

  /**
   * What someone typed into a hex box: with or without the `#`, either case,
   * surrounding spaces ignored. Null when it is not (yet) a colour, so the box
   * can wait for the last digit rather than complain about the first.
   *
   * @param {string} text
   * @returns {Colour|null}
   */
  static parse(text) {
    if (typeof text !== 'string') return null;
    const digits = text.trim().replace(/^#/, '');
    if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(digits)) return null;
    const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
    return new Colour(
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    );
  }

  /**
   * @param {{ hue: number, saturation: number, value: number }} hsv Hue in
   *        degrees (wrapped, so 360 and -120 work), saturation and value
   *        0–1 (clamped — a pointer dragged past the end of a slider still
   *        means "all the way").
   * @returns {Colour}
   */
  static fromHsv({ hue, saturation, value }) {
    const [red, green, blue] = hsvToRgb(hue, saturation, value);
    return new Colour(Math.round(red * 255), Math.round(green * 255), Math.round(blue * 255));
  }

  /**
   * Hue in degrees [0, 360), saturation and value 0–1. A grey has no hue and
   * reports 0 — never NaN, which would put the disc's marker nowhere.
   *
   * @returns {{ hue: number, saturation: number, value: number }}
   */
  toHsv() {
    const r = this.red / 255;
    const g = this.green / 255;
    const b = this.blue / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;

    let hue = 0;
    if (chroma > 0) {
      if (max === r) hue = 60 * (((g - b) / chroma) % 6);
      else if (max === g) hue = 60 * ((b - r) / chroma + 2);
      else hue = 60 * ((r - g) / chroma + 4);
    }
    if (hue < 0) hue += 360;

    return { hue, saturation: max === 0 ? 0 : chroma / max, value: max };
  }

  /** `#rrggbb`, lowercase — the form MarkupStyle stores. */
  toHex() {
    return `#${[this.red, this.green, this.blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  }

  /** @param {Colour} other */
  equals(other) {
    return other instanceof Colour && other.red === this.red && other.green === this.green && other.blue === this.blue;
  }

  /**
   * Relative luminance as WCAG defines it: 0 for black, 1 for white.
   * @returns {number}
   */
  get luminance() {
    const linear = (channel) => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(this.red) + 0.7152 * linear(this.green) + 0.0722 * linear(this.blue);
  }

  /**
   * White or near-black, whichever reads better on this colour — for the tick
   * on a selected swatch, which has to be visible on yellow and on navy alike.
   *
   * @returns {'#ffffff'|'#111827'}
   */
  readableText() {
    const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const onWhite = contrast(this.luminance, 1);
    const onDark = contrast(this.luminance, DARK_TEXT_LUMINANCE);
    return onWhite >= onDark ? '#ffffff' : '#111827';
  }
}

/** Luminance of #111827, the dark text colour above. */
const DARK_TEXT_LUMINANCE = 0.0133;

/**
 * HSV to fractional RGB. Shared with HueDisc, which paints thousands of pixels
 * and has no use for a frozen object per pixel.
 *
 * @param {number} hue Degrees, any value.
 * @param {number} saturation Clamped to 0–1.
 * @param {number} value Clamped to 0–1.
 * @returns {[number, number, number]} Each 0–1.
 */
export function hsvToRgb(hue, saturation, value) {
  const h = (((Number(hue) || 0) % 360) + 360) % 360;
  const s = clamp01(saturation);
  const v = clamp01(value);

  const chroma = v * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - chroma;

  let rgb;
  if (h < 60) rgb = [chroma, x, 0];
  else if (h < 120) rgb = [x, chroma, 0];
  else if (h < 180) rgb = [0, chroma, x];
  else if (h < 240) rgb = [0, x, chroma];
  else if (h < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];

  return [rgb[0] + m, rgb[1] + m, rgb[2] + m];
}

function clamp01(n) {
  const number = Number(n);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}
