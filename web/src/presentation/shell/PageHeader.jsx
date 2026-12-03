/**
 * The top of a page: what it is, a line about it, and what can be done there.
 * One component so every page lines up the same way.
 *
 * @param {object} props
 * @param {React.ReactNode} [props.eyebrow] A small line above the title.
 * @param {React.ReactNode} props.title
 * @param {React.ReactNode} [props.description]
 * @param {React.ReactNode} [props.actions] Buttons, right-aligned.
 */
export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
