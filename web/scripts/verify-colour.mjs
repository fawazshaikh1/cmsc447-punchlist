/**
 * Checks the colour maths behind the markup colour picker's hue disc.
 *
 * ===========================================================================
 * WHY THIS EXISTS
 * ===========================================================================
 * The tool rail offered four fixed swatches. A markup can now be any colour,
 * picked the way a paint program picks one: a disc where the angle is the hue
 * and the distance from the centre is the saturation, a brightness slider
 * beside it, and the hex code for anyone who has one from a drawing standard.
 *
 * The disc is drawn from these numbers and read back through them, so a sign
 * error would show red where the pointer says blue, or move the marker away
 * from the colour that was just picked. The geometry is asserted here, where
 * neither the canvas nor the pointer can hide it.
 *
 *     npm run verify -- colour
 */
import assert from 'node:assert/strict';

import { Colour, HueDisc, RecentColours } from '../src/domain/colour/index.js';
import { MarkupStyle } from '../src/domain/annotations/MarkupStyle.js';

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

const close = (actual, expected, epsilon, message) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${message}: expected ${expected}, got ${actual}`);

// --- Colour -------------------------------------------------------------------

check('a hex code reads into its channels and back, in lowercase', () => {
  const colour = Colour.fromHex('#E8342A');
  assert.deepEqual([colour.red, colour.green, colour.blue], [232, 52, 42]);
  assert.equal(colour.toHex(), '#e8342a');
});

check('the short form #rgb is the long form doubled', () => {
  assert.equal(Colour.fromHex('#0af').toHex(), '#00aaff');
});

check('a malformed hex code is refused rather than guessed at', () => {
  for (const bad of ['', 'red', '#12345', '#1234567', '#ggg000', null, undefined, 42]) {
    assert.throws(() => Colour.fromHex(bad), RangeError, `"${bad}" should be refused`);
  }
});

check('parse is forgiving about what a person types, and says null otherwise', () => {
  assert.equal(Colour.parse(' 0EA5E9 ')?.toHex(), '#0ea5e9');
  assert.equal(Colour.parse('#abc')?.toHex(), '#aabbcc');
  assert.equal(Colour.parse('abc')?.toHex(), '#aabbcc');
  assert.equal(Colour.parse('#0ea5e'), null);
  assert.equal(Colour.parse('sky'), null);
  assert.equal(Colour.parse(''), null);
});

check('the primaries and greys have the hue, saturation and value a picker expects', () => {
  const red = Colour.fromHex('#ff0000').toHsv();
  assert.deepEqual([red.hue, red.saturation, red.value], [0, 1, 1]);

  const green = Colour.fromHex('#00ff00').toHsv();
  assert.equal(green.hue, 120);

  const blue = Colour.fromHex('#0000ff').toHsv();
  assert.equal(blue.hue, 240);

  const grey = Colour.fromHex('#808080').toHsv();
  assert.equal(grey.hue, 0, 'a grey has no hue, and says 0 rather than NaN');
  assert.equal(grey.saturation, 0);
  close(grey.value, 128 / 255, 1e-9, 'grey value');

  const black = Colour.fromHex('#000000').toHsv();
  assert.deepEqual([black.hue, black.saturation, black.value], [0, 0, 0]);
});

check('every markup colour survives hex -> HSV -> hex unchanged', () => {
  for (const hex of ['#e8342a', '#d08700', '#1f9d4d', '#1f5fd4', '#0ea5e9', '#7c3aed', '#111827', '#ffffff', '#010203']) {
    const back = Colour.fromHsv(Colour.fromHex(hex).toHsv()).toHex();
    assert.equal(back, hex, `${hex} came back as ${back}`);
  }
});

check('fromHsv wraps the hue and clamps saturation and value', () => {
  assert.equal(Colour.fromHsv({ hue: 360, saturation: 1, value: 1 }).toHex(), '#ff0000');
  assert.equal(Colour.fromHsv({ hue: -120, saturation: 1, value: 1 }).toHex(), '#0000ff');
  assert.equal(Colour.fromHsv({ hue: 60, saturation: 2, value: 5 }).toHex(), '#ffff00');
  assert.equal(Colour.fromHsv({ hue: 200, saturation: -1, value: 0.5 }).toHex(), '#808080');
});

check('readable text on a swatch is white on dark colours and dark on light ones', () => {
  assert.equal(Colour.fromHex('#1f5fd4').readableText(), '#ffffff');
  assert.equal(Colour.fromHex('#111827').readableText(), '#ffffff');
  assert.equal(Colour.fromHex('#fde047').readableText(), '#111827');
  assert.equal(Colour.fromHex('#ffffff').readableText(), '#111827');
});

check('a picked colour is something a markup accepts', () => {
  const style = new MarkupStyle(Colour.fromHsv({ hue: 275, saturation: 0.7, value: 0.8 }).toHex(), 2);
  assert.match(style.color, /^#[0-9a-f]{6}$/);
});

// --- HueDisc ------------------------------------------------------------------

check('the centre of the disc is white at full brightness, whatever the hue', () => {
  const disc = new HueDisc(100);
  const centre = disc.hsvAt(100, 100);
  assert.equal(centre.saturation, 0);
});

check('red is to the right of the centre, and the hues run anticlockwise', () => {
  const disc = new HueDisc(100);
  const right = disc.hsvAt(199, 100);
  close(right.hue, 0, 1, 'right edge hue');
  close(right.saturation, 0.99, 0.01, 'right edge saturation');

  // Up the screen is a smaller y. 90 degrees anticlockwise of red is up.
  close(disc.hsvAt(100, 1).hue, 90, 1, 'top hue');
  close(disc.hsvAt(1, 100).hue, 180, 1, 'left hue (cyan)');
  close(disc.hsvAt(100, 199).hue, 270, 1, 'bottom hue');
});

check('outside the disc is nothing, unless the pointer is being dragged', () => {
  const disc = new HueDisc(100);
  assert.equal(disc.hsvAt(0, 0), null, 'a corner of the square is outside the circle');
  const dragged = disc.hsvAt(400, 100, { clamp: true });
  close(dragged.hue, 0, 1e-9, 'dragged hue');
  assert.equal(dragged.saturation, 1, 'dragged past the edge pins to full saturation');
});

check('a colour is drawn where it is read back from', () => {
  const disc = new HueDisc(80);
  for (const hex of ['#e8342a', '#1f9d4d', '#1f5fd4', '#d08700', '#7c3aed', '#0ea5e9']) {
    const hsv = Colour.fromHex(hex).toHsv();
    const { x, y } = disc.pointOf(Colour.fromHex(hex));
    const read = disc.hsvAt(x, y);
    close(read.hue, hsv.hue, 1e-6, `${hex} hue`);
    close(read.saturation, hsv.saturation, 1e-6, `${hex} saturation`);
  }
});

check('a grey sits at the centre of the disc', () => {
  const disc = new HueDisc(50);
  assert.deepEqual(disc.pointOf(Colour.fromHex('#777777')), { x: 50, y: 50 });
});

check('painting fills the circle, leaves the corners clear and softens the edge', () => {
  const disc = new HueDisc(20);
  const pixels = new Uint8ClampedArray(disc.size * disc.size * 4);
  disc.paint(pixels, 1);

  const at = (x, y) => Array.from(pixels.slice((y * disc.size + x) * 4, (y * disc.size + x) * 4 + 4));
  assert.equal(at(0, 0)[3], 0, 'a corner is transparent');
  assert.equal(at(20, 20)[3], 255, 'the middle is opaque');

  // Just inside the right edge, level with the centre: red at full saturation.
  const [r, g, b, a] = at(39, 20);
  assert.ok(r > 230 && g < 40 && b < 40, `expected red at the right edge, got ${[r, g, b]}`);
  assert.ok(a > 0 && a <= 255);

  const edge = [];
  for (let x = 0; x < disc.size; x++) edge.push(at(x, 20)[3]);
  assert.ok(edge.some((alpha) => alpha > 0 && alpha < 255), 'the rim is anti-aliased, not a staircase');
});

check('painting at half brightness darkens the whole disc', () => {
  const disc = new HueDisc(10);
  const pixels = new Uint8ClampedArray(disc.size * disc.size * 4);
  disc.paint(pixels, 0.5);
  // In HSV the brightest channel IS the value, so no painted pixel may have a
  // channel above half of 255 — and every one has a channel at it.
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3] === 0) continue;
    assert.equal(Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]), 128);
  }
});

check('a disc needs a positive radius', () => {
  assert.throws(() => new HueDisc(0), RangeError);
  assert.throws(() => new HueDisc(Number.NaN), RangeError);
});

// --- RecentColours ------------------------------------------------------------

check('the colour used last comes first, once', () => {
  const recent = new RecentColours().with('#e8342a').with('#1f5fd4').with('#E8342A');
  assert.deepEqual(recent.list, ['#e8342a', '#1f5fd4']);
});

check('only the last eight are kept', () => {
  let recent = new RecentColours();
  for (let i = 0; i < 12; i++) recent = recent.with(`#0000${String(i).padStart(2, '0')}`);
  assert.equal(recent.list.length, RecentColours.LIMIT);
  assert.equal(recent.list[0], '#000011');
});

check('what was saved comes back, and anything malformed is dropped', () => {
  const saved = JSON.parse(JSON.stringify(new RecentColours().with('#123456').with(Colour.fromHex('#abcdef'))));
  assert.deepEqual(RecentColours.fromJSON(saved).list, ['#abcdef', '#123456']);
  assert.deepEqual(RecentColours.fromJSON(['#123456', 'blue', 7, null, '#123456']).list, ['#123456']);
  assert.deepEqual(RecentColours.fromJSON('nonsense').list, []);
});

// --- runner -------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error.message}`);
  }
}

console.log(failed === 0 ? `\nAll ${checks.length} colour checks passed.` : `\n${failed} of ${checks.length} colour checks FAILED.`);
process.exit(failed === 0 ? 0 : 1);
