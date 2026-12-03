import { useRef } from 'react';

import { Icon } from '../components/Icon';

/**
 * The rail down the left: the project's sections, each one tap from any other.
 *
 * Tabs, because that is what they are — one view of the project shown at a
 * time — so a screen reader announces "Tasks, tab, 3 of 4" and the arrow keys
 * move along them. Kept narrow, an icon over a word, so beside a drawing it
 * takes little more room than a margin.
 *
 * @param {object} props
 * @param {{ id: string, label: string, icon: string, hint?: string }[]} props.items
 * @param {string} props.view The section showing.
 * @param {(id: string) => void} props.onChange
 */
export function ProjectNav({ items, view, onChange }) {
  const list = useRef(null);

  const move = (event) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(event.key in keys) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const index = items.findIndex((item) => item.id === view);
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + keys[event.key] + items.length) % items.length;
    onChange(items[next].id);
    list.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };

  return (
    <nav className="app-nav" aria-label="Project">
      <div ref={list} className="app-nav-list" role="tablist" aria-orientation="vertical" aria-label="Sections" onKeyDown={move}>
        {items.map((item) => {
          const selected = item.id === view;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={selected ? 'app-nav-item is-active' : 'app-nav-item'}
              title={item.hint ?? item.label}
              onClick={() => onChange(item.id)}
            >
              <Icon name={item.icon} size={22} />
              <span className="app-nav-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
