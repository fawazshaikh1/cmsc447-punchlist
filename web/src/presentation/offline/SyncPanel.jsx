import { useState } from 'react';

import { placeOf } from '../../domain/offline';
import { ListDialog } from '../reversals/ListDialog';
import { messageOf } from '../reversals/messageOf';

/** Why the server's copy was kept, as the person is told it. */
const BECAUSE = Object.freeze({
  changed: 'Someone else changed it while you were offline. Their version is kept.',
  deleted: 'It was deleted on the server while you were offline, so it stays deleted.',
  issued: 'It was issued while you were offline, which locks it.',
  refused: 'The server did not accept it.',
});

const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function where(change) {
  const place = placeOf(change);
  return place ? `${place.documentName} · sheet ${place.sheetNumber}` : null;
}

/**
 * What is waiting on this device and what the server did not apply — the
 * visible conflict list D9 promises (SCRUM-87).
 *
 * @param {object} props
 * @param {NonNullable<ReturnType<typeof import('./useSyncStatus').useSyncStatus>>} props.sync
 * @param {() => void} props.onClose
 */
export function SyncPanel({ sync, onClose }) {
  const { state, waiting, syncNow, dismiss, describe } = sync;
  const [error, setError] = useState(null);

  const intro = !state.online
    ? 'The server can’t be reached. What you do is kept on this device and sent, in order, as soon as it answers.'
    : waiting.length > 0
      ? 'These changes were made offline and are being sent to the server.'
      : state.conflicts.length > 0
        ? 'Nothing is waiting. The changes below were not applied, because the server’s copy won.'
        : 'Everything you did offline has reached the server.';

  const run = (action) => () => {
    setError(null);
    action().catch((cause) => setError(messageOf(cause)));
  };

  return (
    <ListDialog title="Working offline" onClose={onClose}>
      <p className="offline-intro muted">{intro}</p>
      {state.lastError && (
        <p className="error" role="alert">
          {state.lastError}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {waiting.length > 0 && (
        <section aria-label="Waiting to sync">
          <h3 className="offline-heading">Waiting to sync ({waiting.length})</h3>
          <ul className="offline-list">
            {waiting.map((change) => (
              <li key={change.id} className="offline-row">
                <span className="offline-title">{describe(change)}</span>
                <span className="offline-meta muted">{[where(change), time(change.at)].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.conflicts.length > 0 && (
        <section aria-label="Not applied">
          <h3 className="offline-heading">Not applied — the server’s copy was kept</h3>
          <ul className="offline-list">
            {state.conflicts.map((conflict) => {
              const shown = conflict.changes.find((change) => change.isVisible) ?? conflict.changes[0];
              return (
                <li key={conflict.id} className="offline-row is-conflict">
                  <span className="offline-text">
                    <span className="offline-title">{describe(shown) ?? 'A change'}</span>
                    <span className="offline-meta">
                      {BECAUSE[conflict.reason]} {conflict.message}
                    </span>
                    <span className="offline-meta muted">
                      {[where(conflict), `made ${time(shown.at)}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <button type="button" className="btn ghost" onClick={run(() => dismiss(conflict.id))}>
                    Dismiss
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="offline-actions">
        <button
          type="button"
          className="btn primary"
          disabled={!state.online || state.syncing || waiting.length === 0}
          onClick={run(syncNow)}
        >
          {state.syncing ? 'Syncing…' : 'Sync now'}
        </button>
      </div>
    </ListDialog>
  );
}
