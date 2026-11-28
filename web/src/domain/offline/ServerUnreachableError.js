/**
 * "Nothing answered": the network failed, or whatever sits in front of the
 * API answered for a server that is not there (502, 503, 504).
 *
 * ===========================================================================
 * WHY IT IS ITS OWN TYPE
 * ===========================================================================
 * Working offline (SCRUM-59) turns on one question about a failed write:
 * did the server refuse it, or did it never hear it? A refusal is final — the
 * change must not be kept and sent again. Silence is not — the change is kept
 * on this device and sent when the server answers. The two used to arrive as
 * the same plain Error with different sentences in them, and a decision that
 * reads sentences breaks the first time someone improves the wording.
 *
 * The message is unchanged — "Cannot reach the Punch List server at /api. Is
 * the backend running?" — so every banner that already shows it reads the
 * same. `name` is left as Error's own for the same reason.
 */
export class ServerUnreachableError extends Error {
  /**
   * @param {string} message
   * @param {{ cause?: unknown }} [options]
   */
  constructor(message, options) {
    super(message, options);
  }

  /**
   * @param {unknown} error
   * @returns {error is ServerUnreachableError}
   */
  static is(error) {
    return error instanceof ServerUnreachableError;
  }
}
