import { useState } from 'react';

import { ProjectDeletion } from '../../../domain/projects';
import { useConfirmation } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { useTextPrompt } from '../../components/PromptDialog';
import { messageOf } from '../../reversals/messageOf';
import { useServices } from '../../ServiceContainer';
import { useSession } from '../../session/useSession';
import { HomeCardRegistry } from './HomeCardRegistry';
import './homeCards.css';

/**
 * Deletes the open project — for its admins only, and in server mode only
 * (browser mode has no projects, so no remover is wired).
 *
 * Two steps, because it cannot be undone and takes the project away from
 * everyone on it: a warning that says what goes and what does not, then the
 * project's name typed back. A wrong name stops there; the server checks it
 * again. Once it is gone the person lands on their list of projects.
 */
export function DeleteProjectCard() {
  const { project, switchProject } = useSession();
  const { projectRemover } = useServices();
  const { ask: confirm, dialog: confirmDialog } = useConfirmation();
  const { ask: askText, dialog: promptDialog } = useTextPrompt();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!projectRemover || !ProjectDeletion.mayDelete(project)) return null;

  const deleteProject = async () => {
    setError(null);
    const sure = await confirm({
      title: `Delete ${project.name}?`,
      body: (
        <>
          <p>
            Everything in it is deleted, for everyone on it: its drawings, punch items, photos, comments and issue
            history.
          </p>
          <p>
            <strong>This cannot be undone.</strong> Reports and issued PDFs already sent are not affected.
          </p>
        </>
      ),
      confirmLabel: 'Continue',
      cancelLabel: 'Keep it',
      tone: 'danger',
    });
    if (!sure) return;

    const typed = await askText({
      title: 'Type the project name to delete it',
      label: `Project name — ${project.name}`,
      placeholder: project.name,
      confirmLabel: 'Delete project',
    });
    if (typed === null) return;
    if (!ProjectDeletion.nameMatches(project, typed)) {
      setError(`That is not the project's name, so nothing was deleted. Type “${project.name}” exactly.`);
      return;
    }

    setBusy(true);
    try {
      await projectRemover.remove(project.id, typed);
      await switchProject();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  };

  return (
    <section className="card home-delete" aria-label="Delete this project">
      <h2 className="card-title">Delete this project</h2>
      <p className="muted small">
        Removes it for everyone on it, with its drawings, items, photos and history. Only admins see this.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn home-delete-button" disabled={busy} onClick={() => void deleteProject()}>
        <Icon name="trash" size={18} />
        <span className="btn-label">{busy ? 'Deleting…' : 'Delete project'}</span>
      </button>
      {confirmDialog}
      {promptDialog}
    </section>
  );
}

HomeCardRegistry.register('delete-project', DeleteProjectCard);
