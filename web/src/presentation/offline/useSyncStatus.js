import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import { useServices } from '../ServiceContainer';

/** How often to try again while something waits or the server is away. */
const EVERY_MS = 15_000;
/** After the server answers again, a moment for the read in flight to finish. */
const SOON_MS = 800;

const noStatus = () => () => {};

/**
 * Working offline, for the top bar (SCRUM-86, 87): the status, and the
 * syncing that keeps it moving.
 *
 * iPad Safari has no Background Sync, so the page drives it — when the
 * browser says it is online, every 15 seconds while anything waits or the
 * server is away, as soon as the server is heard from again with something
 * waiting, and when the person asks.
 *
 * A sync that changed what is on the server — applied changes, or found that
 * the server's copy won — is followed by the same re-read the screens do when
 * the person comes back to the tab, so the sheet, the punch list and the
 * Tasks tab show the server's version without a reload.
 *
 * @returns {null|{
 *   state: import('../../domain/offline').OfflineStatus['state'],
 *   waiting: import('../../domain/offline').PendingChange[],
 *   syncNow: () => Promise<void>,
 *   dismiss: (conflictId: string) => Promise<void>,
 *   describe: (change: import('../../domain/offline').PendingChange) => string|null,
 * }>} Null in browser mode, which is never offline from anything.
 */
export function useSyncStatus() {
  const { offline } = useServices();
  const state = useSyncExternalStore(
    useCallback((onChange) => (offline ? offline.status.subscribe(onChange) : noStatus()), [offline]),
    useCallback(() => offline?.status.state ?? null, [offline]),
  );
  // A sync stopped by a server error waits for the next interval rather than
  // being tried again the moment it ends.
  const lastStop = useRef(null);

  const syncNow = useCallback(async () => {
    if (!offline) return;
    const report = await offline.sync();
    lastStop.current = report.stopped;
    if (report.applied > 0 || report.conflicts.length > 0) window.dispatchEvent(new Event('focus'));
  }, [offline]);

  useEffect(() => {
    if (!offline) return undefined;
    void offline.start();
    const onOnline = () => void syncNow();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [offline, syncNow]);

  const waitingCount = state?.waiting.length ?? 0;
  const online = state?.online ?? true;
  const syncing = state?.syncing ?? false;

  useEffect(() => {
    if (!offline || (waitingCount === 0 && online)) return undefined;
    const timer = setInterval(() => {
      if (waitingCount > 0) void syncNow();
      else void offline.check();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [offline, waitingCount, online, syncNow]);

  useEffect(() => {
    if (!offline || !online || syncing || waitingCount === 0 || lastStop.current === 'error') return undefined;
    const timer = setTimeout(() => void syncNow(), SOON_MS);
    return () => clearTimeout(timer);
  }, [offline, online, syncing, waitingCount, syncNow]);

  const waiting = useMemo(() => (state?.waiting ?? []).filter((change) => change.isVisible), [state]);

  const dismiss = useCallback((conflictId) => offline.dismiss(conflictId), [offline]);
  const describe = useCallback((change) => offline.describe(change), [offline]);

  if (!offline || !state) return null;
  return { state, waiting, syncNow, dismiss, describe };
}
