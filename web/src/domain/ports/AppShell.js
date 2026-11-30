import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * CONTRACT — keeps the app itself on this device, so it opens with no
 * connection (FR-7.1).
 *
 * Everything else offline is the domain's own work; this is the one part only
 * the browser can do — answering the page's own requests (its scripts, its
 * styles, the last answer to each read) when the network does not. In the
 * browser that is a service worker (ServiceWorkerAppShell, public/sw.js).
 */
export class AppShell {
  static REQUIRED = ['keep'];

  constructor() {
    enforceContract(this, new.target, AppShell);
  }

  /**
   * Starts keeping the app on this device. Safe to call more than once, and
   * resolves quietly where the browser cannot (no service workers, not a
   * secure origin): the app still works online.
   * @returns {Promise<void>}
   */
  keep() {
    return abstractMethod('AppShell', 'keep');
  }
}
