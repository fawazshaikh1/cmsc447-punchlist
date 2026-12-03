import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ROLE_DESCRIPTIONS } from '../../domain/projects';
import { Icon } from '../components/Icon';
import { SessionStatus, useSession } from '../session/useSession';
import { useDismiss } from './useDismiss';

/**
 * The open project, in the header, and every other project one tap away —
 * without signing out, which was the only way back to the list before.
 *
 * Choosing a project opens it straight away (the app starts afresh in it, as
 * SessionGate keys the app by project). "All projects" goes to the project
 * list, where a new one can be started.
 *
 * Renders nothing in browser mode, where there are no projects.
 */
export function ProjectSwitcher() {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [error, setError] = useState(null);
  const button = useRef(null);
  const menu = useRef(null);
  const menuId = useId();
  useDismiss(open, () => setOpen(false), [button, menu]);

  if (session.status !== SessionStatus.READY) return null;
  const { project, projects } = session;

  const act = (work) => async () => {
    setOpen(false);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <div className="project-switcher">
      <button
        ref={button}
        type="button"
        className="project-switcher-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        // The visible name and role, then what the button does.
        aria-label={`${project.name}, ${ROLE_DESCRIPTIONS[project.role].label} — switch project`}
        title="Switch project"
        onClick={() => {
          const box = button.current.getBoundingClientRect();
          setAnchor({ top: box.bottom + 8, left: box.left });
          setOpen((was) => !was);
        }}
      >
        <span className="project-switcher-icon" aria-hidden="true">
          <Icon name="building" size={18} />
        </span>
        <span className="project-switcher-text">
          <span className="project-switcher-name">{project.name}</span>
          <span className="project-switcher-role">{ROLE_DESCRIPTIONS[project.role].label}</span>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>

      {open && anchor && createPortal(
        <div ref={menu} id={menuId} role="menu" className="menu-popover project-menu" style={{ top: anchor.top, left: anchor.left }}>
          <p className="menu-heading">Your projects</p>
          {projects.map((other) => {
            const current = other.id === project.id;
            return (
              <button
                key={other.id}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                className={current ? 'menu-item is-current' : 'menu-item'}
                onClick={current ? () => setOpen(false) : act(() => session.chooseProject(other))}
              >
                <span className="menu-item-avatar" aria-hidden="true">{initials(other.name)}</span>
                <span className="menu-item-text">
                  <span className="menu-item-title">{other.name}</span>
                  <span className="menu-item-caption">{ROLE_DESCRIPTIONS[other.role].label}</span>
                </span>
                {current && <Icon name="check" size={16} />}
              </button>
            );
          })}
          <div className="menu-divider" role="separator" />
          <button type="button" role="menuitem" className="menu-item" onClick={act(session.switchProject)}>
            <span className="menu-item-icon" aria-hidden="true">
              <Icon name="plus" size={16} />
            </span>
            <span className="menu-item-text">
              <span className="menu-item-title">All projects, or start a new one</span>
            </span>
          </button>
        </div>,
        document.body,
      )}

      {error && (
        <p className="error header-error" role="alert" onClick={() => setError(null)}>
          <Icon name="alert" size={16} /> {error}
        </p>
      )}
    </div>
  );
}

/** "Engineering Building" -> "EB". */
function initials(name) {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}
