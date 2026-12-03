import { useId, useState } from 'react';

import { Colour } from '../../domain/colour';
import { Icon } from '../components/Icon';
import { HueDiscField } from './HueDiscField';
import { BASIC_COLOURS, MARKUP_COLOURS } from './markupColours';
import { useRecentColours } from './useRecentColours';

/**
 * Pick any colour: the disc for hue and saturation, the slider for
 * brightness, the hex box for an exact code, the eyedropper (where the
 * browser has one) for a colour already on the screen, and swatches for the
 * colours that mean something and the ones used lately.
 *
 * What is being dragged is shown at once; only what is let go of is chosen
 * (`onChange`), so a drag is one change to the selected markup, not dozens.
 *
 * @param {object} props
 * @param {string} props.value '#rrggbb'.
 * @param {(hex: string) => void} props.onChange A colour was chosen.
 */
export function ColourPicker({ value, onChange }) {
  const id = useId();
  const chosen = Colour.parse(value) ?? Colour.fromHex('#e8342a');
  const chosenHex = chosen.toHex();
  // What the controls show: the chosen colour, or the one being dragged, and
  // the hex box as typed. Reset when the colour is chosen from outside —
  // another markup selected, an undo — during render rather than in an
  // effect, so the old colour is never painted first.
  const [shown, setShown] = useState({ from: chosenHex, draft: chosen, hexText: chosenHex });
  if (shown.from !== chosenHex) setShown({ from: chosenHex, draft: chosen, hexText: chosenHex });
  const { draft, hexText } = shown;
  const setHexText = (text) => setShown((current) => ({ ...current, hexText: text }));
  const { recent, remember } = useRecentColours();
  const canSample = typeof globalThis.EyeDropper === 'function';

  const preview = (colour) => setShown((current) => ({ ...current, draft: colour, hexText: colour.toHex() }));

  const choose = (colour) => {
    preview(colour);
    remember(colour.toHex());
    if (colour.toHex() !== chosenHex) onChange(colour.toHex());
  };

  const { hue, saturation, value: brightness } = draft.toHsv();
  const fullBrightness = Colour.fromHsv({ hue, saturation, value: 1 }).toHex();

  const commitHex = () => {
    const typed = Colour.parse(hexText);
    if (typed) choose(typed);
    else setHexText(draft.toHex());
  };

  const sample = async () => {
    try {
      const result = await new globalThis.EyeDropper().open();
      const picked = Colour.parse(result?.sRGBHex ?? '');
      if (picked) choose(picked);
    } catch {
      // Escape pressed: nothing was picked, and nothing needs saying.
    }
  };

  return (
    <div className="colour-picker">
      <div className="colour-picker-main">
        <HueDiscField colour={draft} onPreview={preview} onPick={choose} />

        <div className="colour-picker-side">
          <div className="colour-compare" aria-hidden="true">
            <span className="colour-compare-new" style={{ background: draft.toHex() }} />
            <span className="colour-compare-old" style={{ background: chosenHex }} />
          </div>
          <span className="colour-compare-caption">New · Current</span>

          <label className="colour-hex" htmlFor={`${id}-hex`}>
            <span className="colour-field-label">Hex</span>
            <span className="colour-hex-box">
              <span aria-hidden="true">#</span>
              <input
                id={`${id}-hex`}
                value={hexText.replace(/^#/, '')}
                maxLength={7}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setHexText(event.target.value)}
                onBlur={commitHex}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitHex();
                  }
                }}
              />
            </span>
          </label>

          {canSample && (
            <button type="button" className="colour-sample" onClick={() => void sample()} title="Pick a colour from anywhere on the screen">
              <Icon name="eyedropper" size={16} />
              Pick from screen
            </button>
          )}
        </div>
      </div>

      <label className="colour-brightness" htmlFor={`${id}-brightness`}>
        <span className="colour-field-label">
          Brightness <span className="colour-field-value">{Math.round(brightness * 100)}%</span>
        </span>
        <input
          id={`${id}-brightness`}
          type="range"
          min={0}
          max={100}
          value={Math.round(brightness * 100)}
          style={{ '--track': `linear-gradient(90deg, #000000, ${fullBrightness})` }}
          onChange={(event) => preview(Colour.fromHsv({ hue, saturation, value: Number(event.target.value) / 100 }))}
          onPointerUp={() => choose(draft)}
          onKeyUp={() => choose(draft)}
        />
      </label>

      <SwatchRow label="Punch colours" colours={MARKUP_COLOURS} current={chosenHex} onPick={choose} />
      <SwatchRow label="Basic colours" colours={BASIC_COLOURS} current={chosenHex} onPick={choose} />
      {recent.length > 0 && (
        <SwatchRow
          label="Recent"
          colours={recent.map((hex) => ({ hex, name: `Recent colour ${hex}` }))}
          current={chosenHex}
          onPick={choose}
        />
      )}
    </div>
  );
}

function SwatchRow({ label, colours, current, onPick }) {
  return (
    <div className="colour-swatches" role="radiogroup" aria-label={label}>
      <span className="colour-field-label">{label}</span>
      <div className="colour-swatch-row">
        {colours.map(({ hex, name }) => {
          const colour = Colour.fromHex(hex);
          const active = colour.toHex() === current;
          return (
            <button
              key={hex}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={name}
              title={name}
              className={active ? 'colour-swatch active' : 'colour-swatch'}
              style={{ background: hex, color: colour.readableText() }}
              onClick={() => onPick(colour)}
            >
              {active && <Icon name="check" size={14} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
