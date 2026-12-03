import { Logo } from '../brand/Logo';
import { Icon } from '../components/Icon';
import { ProjectSwitcher } from './ProjectSwitcher';
import { SessionStatus, useSession } from '../session/useSession';

/**
 * The bar across the top of every screen once a project is open.
 *
 *   the mark       Home, from anywhere, in one tap — the project's front page
 *   the project    which one is open, and every other one a tap away
 *   the trail      where you are: the section, and the drawing when one is open
 *   the end        what is waiting to sync, and the account menu
 *
 * Before this the way back to the start was to sign out and in again.
 *
 * @param {object} props
 * @param {() => void} props.onHome
 * @param {{ label: string, onClick?: () => void }[]} [props.crumbs] Where you
 *        are, outermost first. The last is the current place and is not a link.
 * @param {React.ReactNode} [props.children] The end of the bar — sync status
 *        and the account menu. A slot, so the header names neither.
 */
export function AppHeader({ onHome, crumbs = [], children }) {
  const session = useSession();
  const browserMode = session.status === SessionStatus.BROWSER;

  return (
    <header className="app-header">
      <button type="button" className="app-header-home" onClick={onHome} aria-label="Punch List — home" title="Home">
        <Logo variant="inverse" size={30} />
      </button>

      <span className="app-header-rule" aria-hidden="true" />

      {browserMode ? (
        <span className="app-header-device" title="Nothing is sent to a server: markups are kept in this browser.">
          <Icon name="file" size={16} /> Working on this device
        </span>
      ) : (
        <ProjectSwitcher />
      )}

      {crumbs.length > 0 && (
        <nav className="app-breadcrumbs" aria-label="You are here">
          <ol>
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <li key={`${index}-${crumb.label}`}>
                  <Icon name="chevronRight" size={14} />
                  {crumb.onClick && !last ? (
                    <button type="button" className="app-crumb" onClick={crumb.onClick}>
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="app-crumb is-current" aria-current={last ? 'page' : undefined} title={crumb.label}>
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <div className="app-header-end">{children}</div>
    </header>
  );
}
