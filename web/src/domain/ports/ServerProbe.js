import { enforceContract, abstractMethod } from '../support/contracts';

/**
 * CONTRACT — "is the server there?", asked while nothing else is.
 *
 * With nothing waiting to sync and nothing being read, the app would not
 * otherwise notice the connection coming back, and the top bar would keep
 * saying Offline.
 */
export class ServerProbe {
  static REQUIRED = ['ping'];

  constructor() {
    enforceContract(this, new.target, ServerProbe);
  }

  /**
   * Resolves when the server answers; rejects with ServerUnreachableError
   * when nothing does.
   * @returns {Promise<void>}
   */
  ping() {
    return abstractMethod('ServerProbe', 'ping');
  }
}
