import { useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '../components/Icon';
import { SyncPanel } from './SyncPanel';
import { useSyncStatus } from './useSyncStatus';
import './offline.css';

/**
 * The top bar's word on working offline (SCRUM-87). Absent while the server
 * answers and nothing waits — the usual case needs no announcing. Otherwise:
 *
 *   Offline                 the server cannot be reached; work is kept here
 *   Offline · 3 waiting     and three changes are kept
 *   Syncing 3…              they are being sent
 *   3 waiting               the server is back; they go in a moment
 *   2 not applied           the server's copy won; tap to see what and why
 *
 * Tapping it lists what is waiting and what was not applied. Renders nothing
 * in browser mode.
 */
export function SyncStatus() {
  const sync = useSyncStatus();
  const [open, setOpen] = useState(false);
  if (!sync) return null;

  const { online, syncing, conflicts, lastError } = sync.state;
  const waiting = sync.waiting.length;
  if (online && !syncing && waiting === 0 && conflicts.length === 0 && !lastError) return null;

  const { label, icon, tone, title } = describeStatus({ online, syncing, waiting, conflicts: conflicts.length, lastError });

  return (
    <>
      <button
        type="button"
        className={`btn sync-status is-${tone}`}
        onClick={() => setOpen(true)}
        title={title}
        aria-label={title}
      >
        <Icon name={icon} size={18} />
        <span className="btn-label">{label}</span>
        {waiting + conflicts.length > 0 && <span className="sync-count" aria-hidden="true">{waiting || conflicts.length}</span>}
      </button>
      {open && createPortal(<SyncPanel sync={sync} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function describeStatus({ online, syncing, waiting, conflicts, lastError }) {
  if (!online) {
    return {
      label: waiting > 0 ? `Offline · ${waiting} waiting` : 'Offline',
      icon: 'alert',
      tone: 'offline',
      title:
        waiting > 0
          ? `Offline — ${plural(waiting, 'change is', 'changes are')} kept on this device and will be sent when the server answers`
          : 'Offline — changes you make are kept on this device',
    };
  }
  if (syncing) return { label: `Syncing ${waiting}…`, icon: 'rotate', tone: 'syncing', title: `Sending ${plural(waiting, 'change', 'changes')} made offline` };
  if (waiting > 0) {
    return {
      label: `${waiting} waiting`,
      icon: 'upload',
      tone: lastError ? 'error' : 'syncing',
      title: lastError ?? `${plural(waiting, 'change', 'changes')} made offline will be sent in a moment`,
    };
  }
  if (conflicts > 0) {
    return { label: `${conflicts} not applied`, icon: 'alert', tone: 'conflict', title: `${plural(conflicts, 'change was', 'changes were')} not applied — the server's copy was kept` };
  }
  return { label: 'Sync problem', icon: 'alert', tone: 'error', title: lastError };
}
