import { useEffect, useMemo, useRef, useState } from 'react';

import { Colour, HueDisc } from '../../domain/colour';

/** How far one arrow key turns the disc: degrees of hue, or points of saturation. */
const HUE_STEP = 3;
const SATURATION_STEP = 0.03;

/**
 * The hue disc: drag around it for the hue, in and out for the saturation.
 *
 * Every number comes from domain/colour/HueDisc — this component paints what
 * it is given and reports where the pointer is. The colour under the pointer
 * is shown at once (`onPreview`), but only CHOSEN when the pointer lifts
 * (`onPick`): choosing restyles the selected markup, which saves it and adds
 * an undo step, and a drag across the disc should be one of each, not sixty.
 *
 * @param {object} props
 * @param {Colour} props.colour The colour shown — the marker sits on it and
 *        the disc is painted at its brightness.
 * @param {(colour: Colour) => void} props.onPreview While dragging.
 * @param {(colour: Colour) => void} props.onPick When the pointer lifts, or a
 *        key is let go.
 * @param {number} [props.size] Diameter in px.
 */
export function HueDiscField({ colour, onPreview, onPick, size = 184 }) {
  const disc = useMemo(() => new HueDisc(size / 2), [size]);
  const canvas = useRef(null);
  const dragging = useRef(false);
  // The colour last shown, for the key and pointer handlers that choose it.
  const latest = useRef(colour);
  useEffect(() => {
    latest.current = colour;
  });
  const { hue, saturation, value } = colour.toHsv();
  const [focused, setFocused] = useState(false);

  // Painted once, at full brightness, as a paint program's colour wheel is:
  // the slider beside it sets the brightness, and a disc darkened with it
  // would leave nothing to see — or to aim at — once a dark colour is chosen.
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(disc.size, disc.size);
    disc.paint(image.data, 1);
    context.putImageData(image, 0, 0);
  }, [disc]);

  const colourAt = (event, clamp) => {
    const box = canvas.current.getBoundingClientRect();
    const scale = disc.size / box.width;
    const at = disc.hsvAt((event.clientX - box.left) * scale, (event.clientY - box.top) * scale, { clamp });
    // Aiming at a colour on the disc while the brightness is all the way down
    // means "this colour", not "black that remembers a hue".
    return at ? Colour.fromHsv({ ...at, value: value < 0.15 ? 1 : value }) : null;
  };

  const marker = disc.pointOf(colour);

  const nudge = (event) => {
    const moves = {
      ArrowLeft: { hue: hue + HUE_STEP, saturation },
      ArrowRight: { hue: hue - HUE_STEP, saturation },
      ArrowUp: { hue, saturation: Math.min(1, saturation + SATURATION_STEP) },
      ArrowDown: { hue, saturation: Math.max(0, saturation - SATURATION_STEP) },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onPreview(Colour.fromHsv({ ...move, value }));
  };

  return (
    <div
      className={focused ? 'hue-disc is-focused' : 'hue-disc'}
      style={{ width: size, height: size }}
      role="slider"
      tabIndex={0}
      aria-label="Hue and saturation"
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(hue)}
      aria-valuetext={`Hue ${Math.round(hue)} degrees, saturation ${Math.round(saturation * 100)} percent`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={nudge}
      onKeyUp={(event) => {
        if (event.key.startsWith('Arrow')) onPick(latest.current);
      }}
      onPointerDown={(event) => {
        const picked = colourAt(event, false);
        if (!picked) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true;
        onPreview(picked);
      }}
      onPointerMove={(event) => {
        if (!dragging.current) return;
        const picked = colourAt(event, true);
        if (picked) onPreview(picked);
      }}
      onPointerUp={(event) => {
        if (!dragging.current) return;
        dragging.current = false;
        onPick(colourAt(event, true) ?? latest.current);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      <canvas ref={canvas} width={disc.size} height={disc.size} aria-hidden="true" />
      <span
        className="hue-disc-marker"
        aria-hidden="true"
        style={{
          left: `${(marker.x / disc.size) * 100}%`,
          top: `${(marker.y / disc.size) * 100}%`,
          background: colour.toHex(),
        }}
      />
    </div>
  );
}
