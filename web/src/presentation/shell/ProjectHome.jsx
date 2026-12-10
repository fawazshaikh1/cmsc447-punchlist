import { useState } from 'react';
import { createPortal } from 'react-dom';

import { ROLE_DESCRIPTIONS } from '../../domain/projects';
import { Icon } from '../components/Icon';
import { DrawingList } from '../library/DrawingList';
import { MembersDialog } from '../session/MembersDialog';
import { useSession } from '../session/useSession';
import { HomeCardRegistry } from './homeCards';
import { PageHeader } from './PageHeader';
import { useProjectSummary } from './useProjectSummary';

/**
 * A project's front page — where signing in lands, and where the mark in the
 * header always comes back to.
 *
 * What a superintendent wants first thing: how the punch list stands (open,
 * waiting for review, closed, overdue), the drawings, and the next thing to
 * do — carry on with the sheet they had open, open the task list, send a
 * report, see who is on the project.
 *
 * @param {object} props
 * @param {(file: File) => void} props.onOpenFile A PDF picked from the device.
 * @param {(drawing: import('../../domain/library').LibraryDrawing) => void} props.onOpenDrawing
 * @param {number} props.libraryVersion
 * @param {() => void} props.onLibraryChanged
 * @param {(drawing, drawings) => React.ReactNode} [props.rowExtras]
 * @param {string|null} [props.openName] The drawing open in Sheets, if any.
 * @param {string|null} [props.openSheet] Its sheet, as named — "A-101".
 * @param {(view: string) => void} props.onGo Another section.
 */
export function ProjectHome({ onOpenFile, onOpenDrawing, libraryVersion, onLibraryChanged, rowExtras, openName, openSheet, onGo }) {
  const { account, project } = useSession();
  const { summary, error } = useProjectSummary();
  const [showPeople, setShowPeople] = useState(false);
  const role = ROLE_DESCRIPTIONS[project.role];
  const count = (value) => (summary ? value : '–');

  const stats = [
    { key: 'open', label: 'Open', value: count(summary?.open), hint: 'Still to be done' },
    { key: 'review', label: 'Ready for review', value: count(summary?.readyForReview), hint: 'Waiting to be checked' },
    { key: 'closed', label: 'Closed', value: count(summary?.closed), hint: 'Checked and signed off' },
    { key: 'overdue', label: 'Overdue', value: count(summary?.overdue), hint: 'Open past the due date' },
  ];

  return (
    <div className="page home-page">
      <PageHeader
        eyebrow={<><Icon name="building" size={14} /> Project overview</>}
        title={project.name}
        description={
          <>
            Signed in as <strong>{account.displayName}</strong>
            {account.company ? `, ${account.company}` : ''} — <span title={role.summary}>{role.label}</span> on this project
          </>
        }
        actions={
          <>
            <label className="btn file-button" title="Open a PDF from this device">
              <Icon name="upload" size={18} />
              <span className="btn-label">Open drawing</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onOpenFile(file);
                  event.target.value = '';
                }}
              />
            </label>
            <button type="button" className="btn primary" onClick={() => onGo('reports')}>
              <Icon name="report" size={18} />
              <span className="btn-label">Generate report</span>
            </button>
          </>
        }
      />

      {openName && (
        <div className="home-continue" role="status">
          <span className="home-continue-icon" aria-hidden="true">
            <Icon name="plans" size={20} />
          </span>
          <span className="home-continue-text">
            <strong>Carry on where you were</strong>
            <span>
              {openName}
              {openSheet ? ` · ${openSheet}` : ''}
            </span>
          </span>
          <button type="button" className="btn primary" onClick={() => onGo('sheets')}>
            Back to the sheet <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}

      <section className="home-stats" aria-label="The punch list at a glance">
        {stats.map((stat) => (
          <button key={stat.key} type="button" className={`stat-card stat-${stat.key}`} onClick={() => onGo('tasks')} title={`${stat.hint} — see them in Tasks`}>
            <span className="stat-label">
              <span className="stat-dot" aria-hidden="true" />
              {stat.label}
            </span>
            <span className="stat-value">{stat.value}</span>
            <span className="stat-hint">{stat.hint}</span>
          </button>
        ))}
      </section>
      {error && (
        <p className="error" role="alert">
          <Icon name="alert" size={18} /> Could not read the punch list: {error}
        </p>
      )}

      <div className="home-grid">
        <section className="card home-drawings">
          <DrawingList
            onOpen={onOpenDrawing}
            version={libraryVersion}
            onChanged={onLibraryChanged}
            openName={openName}
            rowExtras={rowExtras}
          />
        </section>

        <div className="home-side">
          <section className="card home-progress" aria-label="Progress">
            <h2 className="card-title">Progress</h2>
            {summary ? (
              <>
                <p className="progress-figure">
                  <strong>{summary.percentClosed}%</strong> closed
                  <span className="muted"> · {summary.total} item{summary.total === 1 ? '' : 's'} in all</span>
                </p>
                <div className="progress-bar" aria-hidden="true">
                  {summary.total > 0 && (
                    <>
                      <span className="progress-closed" style={{ width: `${(summary.closed / summary.total) * 100}%` }} />
                      <span className="progress-review" style={{ width: `${(summary.readyForReview / summary.total) * 100}%` }} />
                      <span className="progress-open" style={{ width: `${(summary.open / summary.total) * 100}%` }} />
                    </>
                  )}
                </div>
                {summary.total === 0 && <p className="muted small">No punch items yet. Open a drawing and drop a pin to raise one.</p>}
              </>
            ) : (
              !error && <p className="muted small">Reading the punch list…</p>
            )}
          </section>

          <section className="card home-shortcuts" aria-label="Shortcuts">
            <h2 className="card-title">Get things done</h2>
            <Shortcut icon="plans" title="Mark up the sheets" text="Pins, clouds, photos on the drawings" onClick={() => onGo('sheets')} />
            <Shortcut icon="tasks" title="Work through the task list" text="Every item, on every drawing" onClick={() => onGo('tasks')} />
            <Shortcut icon="report" title="Send a punch list report" text="A PDF with locations and photos" onClick={() => onGo('reports')} />
            <Shortcut icon="people" title="People on this project" text="Who is on it, and their roles" onClick={() => setShowPeople(true)} />
          </section>

          {HomeCardRegistry.all().map(({ id, Component }) => (
            <Component key={id} />
          ))}
        </div>
      </div>

      {showPeople && createPortal(<MembersDialog onClose={() => setShowPeople(false)} />, document.body)}
    </div>
  );
}

function Shortcut({ icon, title, text, onClick }) {
  return (
    <button type="button" className="shortcut" onClick={onClick}>
      <span className="shortcut-icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span className="shortcut-text">
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      <Icon name="chevronRight" size={18} />
    </button>
  );
}
