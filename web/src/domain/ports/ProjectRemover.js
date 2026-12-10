import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * PORT — deletes a whole project, as the signed-in person.
 *
 * Its own port rather than one more method on ProjectRepository: every
 * implementation of that contract would otherwise have had to learn to delete
 * a project, and browser mode — which has no projects to delete — would have
 * had to pretend to. Server mode wires this; browser mode leaves it null.
 *
 * Whether the person may is the server's decision (an admin, with the name
 * typed back — see ProjectDeletion); a refusal arrives as a thrown error
 * carrying the server's explanation.
 */
export class ProjectRemover {
  static REQUIRED = ['remove'];

  constructor() {
    enforceContract(this, new.target, ProjectRemover);
  }

  /**
   * Deletes the project and everything in it, for everyone on it.
   * @param {number} projectId
   * @param {string} typedName The project's name, as the person typed it.
   * @returns {Promise<void>}
   */
  async remove(projectId, typedName) {
    return abstractMethod('ProjectRemover', 'remove', projectId, typedName);
  }
}
