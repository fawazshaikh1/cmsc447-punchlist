import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { MarkupStyle } from '../../domain/annotations';
import { Colour } from '../../domain/colour';
import { Icon } from '../components/Icon';
import { useDismiss } from '../shell/useDismiss';
import { ColourPicker } from './ColourPicker';
import { MARKUP_COLOURS } from './markupColours';
import './colour.css';

/** The weights a markup can be drawn at, in points on the sheet. */
const WEIGHTS = Object.freeze([
  { width: 1, label: 'Thin' },
  { width: 2, label: 'Medium' },
  { width: 4, label: 'Thick' },
  { width: 7, label: 'Heavy' },
]);

/**
 * The tool rail's colour and weight: one button that shows both, opening a
 * panel with the colour picker and the line weights.
 *
 * It hands back a whole MarkupStyle, as the swatches it replaces did — the
 * editor decides what that means: the style of the next markup, and of the
 * selected one when that has a style and may be changed.
 *
 * @param {object} props
 * @param {MarkupStyle} props.style
 * @param {(style: MarkupStyle) => void} props.onChangeStyle
 */
export function MarkupStyleControl({ style, onChangeStyle }) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const button = useRef(null);
  const panel = useRef(null);
  const titleId = useId();
  useDismiss(open, () => setOpen(false), [button, panel]);

  const named = MARKUP_COLOURS.find((colour) => colour.hex === style.color)?.name.split(' — ')[0];
  const weight = WEIGHTS.find((option) => option.width === style.strokeWidth) ?? { label: `${style.strokeWidth} pt` };
  const summary = `${named ?? style.color.toUpperCase()}, ${weight.label.toLowerCase()}`;

  const toggle = () => {
    const box = button.current.getBoundingClientRect();
    // To the right of the rail, level with the button; kept on screen once
    // its real height is known (below).
    setAnchor({ left: Math.min(box.right + 12, window.innerWidth - 336), top: box.top - 120 });
    setOpen((was) => !was);
  };

  // The panel's height depends on the recent colours and the browser, so it
  // is measured, not guessed, before it is painted.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const height = panel.current.offsetHeight;
    const top = Math.max(8, Math.min(anchor.top, window.innerHeight - height - 8));
    if (top !== anchor.top) setAnchor((current) => ({ ...current, top }));
  }, [open, anchor]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={open ? 'tool style-button is-open' : 'tool style-button'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Colour and weight: ${summary}`}
        title={`Colour and weight — ${summary}`}
        onClick={toggle}
      >
        <span className="style-button-sample" aria-hidden="true">
          <span className="style-button-dot" style={{ background: style.color, color: Colour.fromHex(style.color).readableText() }} />
          <span className="style-button-line" style={{ background: style.color, height: Math.min(6, Math.max(2, style.strokeWidth)) }} />
        </span>
        <span className="tool-label">Style</span>
      </button>

      {open && anchor && createPortal(
        <div
          ref={panel}
          className="style-panel"
          role="dialog"
          aria-labelledby={titleId}
          style={{ left: anchor.left, top: anchor.top }}
          // Keys typed here are the panel's: Delete in the hex box must not
          // delete the selected markup, and a letter must not switch tools.
          // Escape still closes it — handled here, as it no longer bubbles.
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            event.stopPropagation();
          }}
        >
          <header className="style-panel-header">
            <h2 id={titleId}>Markup style</h2>
            <button type="button" className="style-panel-close" aria-label="Close" onClick={() => setOpen(false)}>
              <Icon name="close" size={16} />
            </button>
          </header>

          <ColourPicker value={style.color} onChange={(hex) => onChangeStyle(new MarkupStyle(hex, style.strokeWidth))} />

          <div className="style-weights" role="radiogroup" aria-label="Line weight">
            <span className="colour-field-label">Line weight</span>
            <div className="style-weight-row">
              {WEIGHTS.map((option) => {
                const active = option.width === style.strokeWidth;
                return (
                  <button
                    key={option.width}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={active ? 'style-weight active' : 'style-weight'}
                    onClick={() => onChangeStyle(new MarkupStyle(style.color, option.width))}
                  >
                    <span className="style-weight-line" style={{ height: Math.max(1, option.width * 0.85), background: style.color }} aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="style-panel-note">
            Used for the next markup you draw, and for the selected one.
          </p>
        </div>,
        document.body,
      )}
    </>
  );
}
