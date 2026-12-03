import { useEffect, useRef } from 'react';

/**
 * Closes a menu or popover the way people expect: a press anywhere outside
 * it, Escape, or the window changing size (it was placed against a button,
 * and would float away from it).
 *
 * The parts that count as "inside" — the button that opened it and the
 * popover, which is usually portalled elsewhere in the page — are passed as
 * refs.
 *
 * @param {boolean} open
 * @param {() => void} onDismiss
 * @param {React.RefObject<HTMLElement>[]} inside
 */
export function useDismiss(open, onDismiss, inside) {
  // The latest of each, for listeners attached once per opening.
  const dismiss = useRef(onDismiss);
  const parts = useRef(inside);
  useEffect(() => {
    dismiss.current = onDismiss;
    parts.current = inside;
  });

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!parts.current.some((ref) => ref.current?.contains(event.target))) dismiss.current();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') dismiss.current();
    };
    const close = () => dismiss.current();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
    };
  }, [open]);
}
