import { Logo } from '../brand/Logo';
import { Icon } from '../components/Icon';
import './sessionFrame.css';

/**
 * The frame every signed-out screen sits in — signing in, choosing a project,
 * a server that does not answer: the product beside the form on a wide
 * screen, the form alone on a narrow one.
 *
 * @param {object} props
 * @param {React.ReactNode} props.children
 * @param {boolean} [props.wide]
 */
export function SessionScreen({ children, wide = false }) {
  return (
    <main className="session-screen">
      <section className="session-hero" aria-label="About Punch List">
        <Logo variant="inverse" size={40} />
        <div className="session-hero-copy">
          <h2>Every punch item on the drawing, through to close&#8209;out.</h2>
          <ul>
            <li>
              <Icon name="pin" size={18} /> Pin items exactly where they are on the sheets
            </li>
            <li>
              <Icon name="camera" size={18} /> Photos, trades, people and due dates on each one
            </li>
            <li>
              <Icon name="report" size={18} /> Send the punch list as a PDF report in one click
            </li>
          </ul>
        </div>
        <p className="session-hero-foot">For general contractors, trades and owners working the same set of drawings.</p>
      </section>

      <div className="session-panel">
        <div className={wide ? 'session-card session-card-wide' : 'session-card'}>
          <Logo size={34} className="session-brand" />
          {children}
        </div>
      </div>
    </main>
  );
}
