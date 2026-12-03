import { useContext, useEffect, useState } from 'react';

import { ItemSummary } from '../../domain/reports';
import { useServices } from '../ServiceContainer';
import { SessionContext } from '../session/useSession';

/**
 * Where the open project's punch list stands — read when the home page is
 * shown, so it is current every time someone comes back to it.
 *
 * @returns {{ summary: ItemSummary|null, error: string|null }}
 *          `summary` is null while loading, and in browser mode.
 */
export function useProjectSummary() {
  const { projects } = useServices();
  const project = useContext(SessionContext)?.project ?? null;
  const [state, setState] = useState({ summary: null, error: null });

  useEffect(() => {
    if (!project || !projects) return undefined;
    let live = true;
    projects.items(project.id).then(
      (items) => {
        if (live) setState({ summary: ItemSummary.of(items, { today: new Date() }), error: null });
      },
      (cause) => {
        if (live) setState({ summary: null, error: cause instanceof Error ? cause.message : String(cause) });
      },
    );
    return () => {
      live = false;
    };
  }, [project, projects]);

  return state;
}
