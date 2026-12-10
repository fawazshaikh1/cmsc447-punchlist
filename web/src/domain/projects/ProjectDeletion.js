import { ProjectRole } from './ProjectRole';

/**
 * Who may delete a project, and what they must type to confirm it.
 *
 * Deleting a project takes everything in it with it — drawings, punch items,
 * photos, comments, issue history — for everyone on it, and cannot be undone.
 * So it is an admin's decision only, and it is confirmed by typing the
 * project's name rather than by one more tap on a button a thumb can hit by
 * mistake. The server asks both questions again; these answer them early, so
 * the button is not offered to someone it would refuse.
 */
export class ProjectDeletion {
  constructor() {
    throw new TypeError('ProjectDeletion is static and cannot be instantiated.');
  }

  /**
   * @param {import('./Project').Project|null} project
   * @returns {boolean}
   */
  static mayDelete(project) {
    return project?.role === ProjectRole.ADMIN;
  }

  /**
   * Exactly the project's name — same case, same words. Spaces around it are
   * forgiven, because a phone keyboard adds one after a word.
   *
   * @param {import('./Project').Project} project
   * @param {unknown} typed
   * @returns {boolean}
   */
  static nameMatches(project, typed) {
    return typeof typed === 'string' && typed.trim() !== '' && typed.trim() === project.name;
  }
}
