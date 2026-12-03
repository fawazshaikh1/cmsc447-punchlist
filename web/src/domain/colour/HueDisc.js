import { Colour, hsvToRgb } from './Colour';

/**
 * The geometry of a hue disc: the round colour picker of a paint program.
 *
 * ===========================================================================
 * THE MAPPING
 * ===========================================================================
 *   angle from the centre      hue — red to the right, then anticlockwise
 *                              through yellow, green, cyan, blue and magenta
 *   distance from the centre   saturation — grey in the middle, full colour
 *                              at the rim
 *   (brightness)               not on the disc: a slider beside it, passed
 *                              to `paint` as `value`
 *
 * Positions are in pixels from the disc's top-left corner, the way a pointer
 * event and a canvas both count them — so y grows DOWN the screen and "up" is
 * a smaller y. The one sign that turns screen y into a mathematical angle is
 * here, once, rather than in the component that reads the pointer and again
 * in the one that draws the marker.
 *
 * Domain, not presentation, because it is arithmetic and nothing else: the
 * component hands it a pixel buffer and a pointer position, and never does a
 * sum of its own.
 */
export class HueDisc {
  /** @param {number} radius In pixels, > 0. */
  constructor(radius) {
    if (!(Number.isFinite(radius) && radius > 0)) {
      throw new RangeError(`A hue disc needs a positive radius, received ${radius}.`);
    }
    this.radius = radius;
    Object.freeze(this);
  }

  /** Width and height of the square the disc is drawn in. */
  get size() {
    return Math.round(this.radius * 2);
  }

  /**
   * The hue and saturation under a point.
   *
   * @param {number} x Pixels from the left edge.
   * @param {number} y Pixels from the top edge.
   * @param {{ clamp?: boolean }} [options] `clamp` for a drag: a pointer that
   *        leaves the disc keeps steering the hue around its rim instead of
   *        dropping the colour.
   * @returns {{ hue: number, saturation: number } | null} Null outside the
   *          disc when not clamping.
   */
  hsvAt(x, y, { clamp = false } = {}) {
    const dx = x - this.radius;
    const dy = this.radius - y; // up the screen is up the axis
    const distance = Math.hypot(dx, dy);
    if (distance > this.radius && !clamp) return null;

    let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (hue < 0) hue += 360;
    return { hue: distance === 0 ? 0 : hue, saturation: Math.min(1, distance / this.radius) };
  }

  /**
   * Where a colour sits on the disc — the marker's centre. Brightness is the
   * slider's business and does not move it.
   *
   * @param {Colour} colour
   * @returns {{ x: number, y: number }}
   */
  pointOf(colour) {
    const { hue, saturation } = colour.toHsv();
    const angle = (hue * Math.PI) / 180;
    return {
      x: this.radius + saturation * this.radius * Math.cos(angle),
      y: this.radius - saturation * this.radius * Math.sin(angle),
    };
  }

  /**
   * Fills an RGBA buffer `size` × `size` (a canvas ImageData's `data`) with
   * the disc at one brightness. The rim gets one pixel of partial alpha, so
   * the circle is round rather than stepped.
   *
   * @param {Uint8ClampedArray} pixels Length size * size * 4.
   * @param {number} value Brightness 0–1.
   */
  paint(pixels, value) {
    const size = this.size;
    if (pixels.length < size * size * 4) {
      throw new RangeError(`A ${size}px disc needs ${size * size * 4} bytes of pixels, received ${pixels.length}.`);
    }
    const r = this.radius;

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        // The centre of the pixel, not its corner: otherwise the disc sits
        // half a pixel up and to the left of where the pointer reads it.
        const dx = px + 0.5 - r;
        const dy = r - (py + 0.5);
        const distance = Math.hypot(dx, dy);
        const offset = (py * size + px) * 4;
        const coverage = Math.min(1, Math.max(0, r + 0.5 - distance));

        if (coverage === 0) {
          pixels[offset + 3] = 0;
          continue;
        }

        let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (hue < 0) hue += 360;
        const [red, green, blue] = hsvToRgb(hue, Math.min(1, distance / r), value);
        pixels[offset] = Math.round(red * 255);
        pixels[offset + 1] = Math.round(green * 255);
        pixels[offset + 2] = Math.round(blue * 255);
        pixels[offset + 3] = Math.round(coverage * 255);
      }
    }
  }
}

export { Colour };
