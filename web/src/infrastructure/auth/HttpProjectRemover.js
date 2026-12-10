import { ProjectRemover } from '../../domain/ports/ProjectRemover';
import { HttpJsonClient } from '../persistence/HttpJsonClient';

/**
 * Deletes a project through the Go API. TIER 3.
 *
 *   DELETE /api/projects/{id}   {name}   -> 204
 *                                        -> 400 the name does not match
 *                                        -> 403 not an admin on it
 */
export class HttpProjectRemover extends ProjectRemover {
  /**
   * @param {string} baseUrl e.g. '/api'
   * @param {typeof fetch} [fetchFn] Injectable so tests need no network.
   */
  constructor(baseUrl, fetchFn) {
    super();
    this.http = new HttpJsonClient(baseUrl, fetchFn);
  }

  async remove(projectId, typedName) {
    await this.http.sendJson('DELETE', `/projects/${HttpJsonClient.segment(projectId)}`, { name: typedName });
  }
}
