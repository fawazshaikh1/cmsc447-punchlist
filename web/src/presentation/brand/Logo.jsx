import { useId } from 'react';

import './brand.css';

/**
 * The Punch List mark.
 *
 * ===========================================================================
 * WHAT IT IS
 * ===========================================================================
 * A location pin with a tick in it, standing over the dimension line of a
 * drawing — the slash ticks at either end are how an architect ends a
 * dimension — on a sky-blue tile.
 *
 *   the pin        what the app does: put an item exactly where it is on the
 *                  drawing
 *   the tick       what the item is for: getting it done and signed off
 *   the dimension  where it happens: on construction drawings
 *
 * One 48-unit grid, drawn here and again in the PDF report
 * (infrastructure/reports/reportStyle.js) and the favicon, so the three are
 * the same mark. It holds up at 16px: the pin and tick survive, the dimension
 * line becomes a hairline under them.
 *
 * @param {object} props
 * @param {number} [props.size] Width and height in px.
 * @param {'tile'|'inverse'} [props.variant] `tile`: blue tile, white pin — on
 *        white. `inverse`: white tile, blue pin — on the blue header.
 * @param {string} [props.title] Give only when the mark stands alone, with no
 *        "Punch List" written beside it.
 */
export function LogoMark({ size = 32, variant = 'tile', title }) {
  const id = useId();
  const gradient = `${id}-sky`;
  const inverse = variant === 'inverse';
  const pinColour = inverse ? '#0978bd' : '#ffffff';
  const tickColour = inverse ? '#ffffff' : '#0978bd';

  return (
    <svg
      className="logo-mark"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38b6f4" />
          <stop offset="1" stopColor="#0872b6" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="11" fill={inverse ? '#ffffff' : `url(#${gradient})`} />
      <path
        d="M10 38.5H38M8.5 40.5L11.5 36.5M36.5 40.5L39.5 36.5"
        fill="none"
        stroke={pinColour}
        strokeOpacity="0.75"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M24 35.5C24 35.5 14 26.4 14 19a10 10 0 0 1 20 0c0 7.4-10 16.5-10 16.5z" fill={pinColour} />
      <path
        d="M19.3 19.4l3.3 3.3 6.2-6.5"
        fill="none"
        stroke={tickColour}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The mark with the product's name beside it.
 *
 * @param {object} props
 * @param {number} [props.size] The mark's size; the name scales with it.
 * @param {'tile'|'inverse'} [props.variant]
 * @param {string} [props.className]
 */
export function Logo({ size = 32, variant = 'tile', className = '' }) {
  return (
    <span className={`logo logo-${variant} ${className}`.trim()} style={{ '--logo-size': `${size}px` }}>
      <LogoMark size={size} variant={variant} />
      <span className="logo-name">
        Punch<span className="logo-name-light"> List</span>
      </span>
    </span>
  );
}
