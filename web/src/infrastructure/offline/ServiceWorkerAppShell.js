import { AppShell } from '../../domain/ports/AppShell';

/**
 * Keeps the app on this device with the service worker in `public/sw.js`.
 * TIER 3. See that file for what is kept and what is never kept.
 *
 * ===========================================================================
 * THE FIRST VISIT
 * ===========================================================================
 * A service worker only sees requests made after it takes over, and by then
 * this page has loaded its scripts and styles already — so the first visit
 * would leave nothing to open offline. Once the worker is ready the page
 * sends it the URLs it loaded, and the worker fetches and keeps them.
 *
 * It also asks the browser to keep this site's storage (Safari otherwise
 * clears a site's data after weeks unused — an app added to the Home Screen
 * is exempt). Refused or unavailable, work offline still lasts as long as the
 * browser keeps it.
 */
export class ServiceWorkerAppShell extends AppShell {
  /**
   * @param {string} [scriptUrl]
   * @param {object} [browser] Injectable for tests.
   */
  constructor(scriptUrl = '/sw.js', browser = globalThis) {
    super();
    this.scriptUrl = scriptUrl;
    this.browser = browser;
    /** @type {Promise<void>|null} */
    this.started = null;
  }

  keep() {
    if (!this.started) this.started = this.#register().catch(() => {});
    return this.started;
  }

  async #register() {
    const { navigator, location, performance } = this.browser;
    const workers = navigator?.serviceWorker;
    if (!workers || !this.browser.isSecureContext) return;

    await workers.register(this.scriptUrl, { scope: '/' });
    const ready = await workers.ready;

    const here = location.origin;
    const loaded = [location.href, ...(performance?.getEntriesByType?.('resource') ?? []).map((entry) => entry.name)]
      .filter((url) => url.startsWith(here) && !new URL(url).pathname.startsWith('/api/'));
    ready.active?.postMessage({ type: 'keep', urls: [...new Set(loaded)] });

    await navigator.storage?.persist?.().catch(() => false);
  }
}
