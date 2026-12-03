import { useCallback, useState } from 'react';

import { RecentColours } from '../../domain/colour';

/** Where this device keeps them — a convenience, so per device is enough. */
const KEY = 'punchlist.recentColours';

function load() {
  try {
    return RecentColours.fromJSON(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return new RecentColours();
  }
}

/**
 * The colours picked last on this device, newest first. Storage that is full
 * or switched off costs only the row of recent swatches, so it never throws.
 *
 * @returns {{ recent: string[], remember: (hex: string) => void }}
 */
export function useRecentColours() {
  const [recent, setRecent] = useState(load);

  const remember = useCallback((hex) => {
    setRecent((current) => {
      const next = current.with(hex);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Private browsing or full storage: the list lasts as long as the page.
      }
      return next;
    });
  }, []);

  return { recent: recent.list, remember };
}
