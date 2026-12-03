import { useId, useState } from 'react';

import { REPORT_SCOPES, ReportScope } from '../../domain/reports';
import { Icon } from '../components/Icon';
import { PageHeader } from '../shell/PageHeader';
import { useReport } from './useReport';
import './reports.css';

/**
 * Reports: the punch list as a PDF anyone on the project can make, at any
 * time, without issuing or locking anything.
 *
 * Three choices and a button: which drawing set, which items, and what each
 * item's page shows. The report is of the drawing set that is open — its
 * items are numbered as on that set's sheets — so choosing another set opens
 * it, and this page stays where it is.
 *
 * @param {object} props
 * @param {boolean} props.hasDrawing A drawing set is open and ready.
 * @param {boolean} props.isLoading One is being opened.
 * @param {string|null} props.documentName
 * @param {number} props.pageCount
 * @param {() => object} props.request What the report is made of — the open
 *        set's file, sheet ids and names, and the project's name. A function,
 *        read at the moment the button is pressed.
 * @param {React.ReactNode} props.chooser How another set is picked: the
 *        project's drawings, or a file from the device in browser mode.
 */
export function ReportsPage({ hasDrawing, isLoading, documentName, pageCount, request, chooser }) {
  const { busy, message, error, generate } = useReport();
  const [scope, setScope] = useState(ReportScope.ALL);
  const [includeLocations, setIncludeLocations] = useState(true);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [choosing, setChoosing] = useState(false);
  const id = useId();

  const run = () => void generate({ ...request(), scope, includeLocations, includePhotos });

  return (
    <div className="page reports-page">
      <PageHeader
        eyebrow={<><Icon name="report" size={14} /> Reports</>}
        title="Punch list report"
        description="A PDF to send to the owner, the architect or a trade: a cover with the totals, the list of items, and a page for every item showing where it is on the drawing, what is recorded about it, and its photos. Making one changes nothing on the drawings."
      />

      <div className="report-layout">
        <section className="card report-builder" aria-label="Report options">
          <Step number={1} title="Drawing set">
            {hasDrawing ? (
              <div className="report-set">
                <span className="report-set-icon" aria-hidden="true">
                  <Icon name="plans" size={20} />
                </span>
                <span className="report-set-text">
                  <strong>{documentName}</strong>
                  <span className="muted small">
                    {pageCount} sheet{pageCount === 1 ? '' : 's'} · items are numbered as on these sheets
                  </span>
                </span>
                <button type="button" className="btn ghost" onClick={() => setChoosing((was) => !was)} aria-expanded={choosing}>
                  {choosing ? 'Keep this set' : 'Choose another'}
                </button>
              </div>
            ) : (
              <p className="report-set-empty">
                {isLoading ? 'Opening the drawing set…' : 'Choose the drawing set to report on.'}
              </p>
            )}
            {(choosing || !hasDrawing) && <div className="report-chooser">{chooser}</div>}
          </Step>

          <Step number={2} title="Which items">
            <div className="report-scopes" role="radiogroup" aria-label="Which items">
              {REPORT_SCOPES.map((option) => (
                <label key={option.id} className={option.id === scope ? 'report-scope is-checked' : 'report-scope'}>
                  <input type="radio" name={`${id}-scope`} value={option.id} checked={option.id === scope} onChange={() => setScope(option.id)} />
                  <span className="report-scope-text">
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </Step>

          <Step number={3} title="On each item's page">
            <div className="report-options">
              <label className="report-option">
                <input type="checkbox" checked={includeLocations} onChange={(event) => setIncludeLocations(event.target.checked)} />
                <span className="report-option-text">
                  <strong>Where it is on the drawing</strong>
                  <span>A close-up of the sheet around its pin, with a key plan of the whole sheet.</span>
                </span>
              </label>
              <label className="report-option">
                <input type="checkbox" checked={includePhotos} onChange={(event) => setIncludePhotos(event.target.checked)} />
                <span className="report-option-text">
                  <strong>Photos</strong>
                  <span>Every photo attached to the item, with its caption and who took it.</span>
                </span>
              </label>
            </div>
          </Step>

          <footer className="report-actions">
            <button type="button" className="btn primary btn-large" disabled={!hasDrawing || busy} onClick={run}>
              <Icon name={busy ? 'clock' : 'download'} size={20} />
              {busy ? 'Making the report…' : 'Generate PDF report'}
            </button>
            {message && (
              <p className={busy ? 'report-status' : 'report-status is-done'} role="status">
                {!busy && <Icon name="checkCircle" size={18} />} {message}
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                <Icon name="alert" size={18} /> The report could not be made: {error}
              </p>
            )}
          </footer>
        </section>

        <div className="report-preview" aria-hidden="true">
          <p className="report-preview-label">What you get</p>
          <div className="preview-sheet preview-cover">
            <div className="preview-band">
              <span className="preview-mark" />
              <span className="preview-title" />
              <span className="preview-subtitle" />
            </div>
            <div className="preview-tiles">
              <span className="tile-open" />
              <span className="tile-review" />
              <span className="tile-closed" />
              <span className="tile-late" />
            </div>
            <span className="preview-bar" />
            <span className="preview-line" />
            <span className="preview-line short" />
          </div>
          <div className="preview-sheet preview-item">
            <span className="preview-heading" />
            <div className="preview-item-body">
              <span className="preview-plan">
                <span className="preview-pin" />
              </span>
              <span className="preview-facts">
                <span />
                <span />
                <span />
              </span>
            </div>
            <div className="preview-photos">
              <span />
              <span />
            </div>
          </div>
          <ul className="report-contents">
            <li><Icon name="checkCircle" size={16} /> Cover with the totals and progress</li>
            <li><Icon name="checkCircle" size={16} /> Every item in one list, numbered as on the drawing</li>
            <li><Icon name="checkCircle" size={16} /> A page per item: location, details, photos</li>
            <li><Icon name="checkCircle" size={16} /> Page numbers, who made it and when</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function Step({ number, title, children }) {
  return (
    <div className="report-step">
      <h2 className="report-step-title">
        <span className="report-step-number" aria-hidden="true">{number}</span>
        {title}
      </h2>
      {children}
    </div>
  );
}
