import { ServerProbe } from '../../domain/ports/ServerProbe';
import { HttpJsonClient } from '../persistence/HttpJsonClient';

/**
 * Asks `GET /api/health` (backend/main.go). TIER 3. The service worker never
 * answers this from its cache, so a reply means the server is really there.
 */
export class HttpServerProbe extends ServerProbe {
  /**
   * @param {string} baseUrl e.g. '/api'.
   * @param {typeof fetch} [fetchFn]
   */
  constructor(baseUrl, fetchFn) {
    super();
    this.http = new HttpJsonClient(baseUrl, fetchFn);
  }

  async ping() {
    await this.http.request('/health', { cache: 'no-store' });
  }
}
