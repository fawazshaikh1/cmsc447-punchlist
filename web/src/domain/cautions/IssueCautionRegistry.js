import { assertInstanceOf } from '../support/contracts';
import { IssueCaution } from './IssueCaution';

/**
 * @typedef {object} RaisedCaution
 * @property {string} id The caution's id.
 * @property {number} count How many of the markups it applies to.
 * @property {string} headline
 * @property {string} detail
 */

/**
 * Every caution the issue question can raise.
 *
 * ExportService asks this registry about the markups an issue would lock and
 * passes on whatever comes back; the question renders it. Neither has to be
 * edited when a caution is added.
 */
export class IssueCautionRegistry {
  /** @type {Map<string, IssueCaution>} */
  static #cautions = new Map();

  static #ID = /^[a-z][a-z0-9-]*$/;

  constructor() {
    throw new TypeError('IssueCautionRegistry is static and cannot be instantiated.');
  }

  /** @param {IssueCaution} caution */
  static register(caution) {
    assertInstanceOf(caution, IssueCaution, 'issue caution');

    const id = caution.getId();
    if (typeof id !== 'string' || !IssueCautionRegistry.#ID.test(id)) {
      throw new TypeError(
        `${caution.constructor.name}.getId() must be lowercase and hyphenated, received ${JSON.stringify(id)}.`,
      );
    }

    if (this.#cautions.has(id)) {
      // Same dev/production split as every registry: a duplicate in
      // development is Vite re-running the module on save.
      if (!import.meta.env?.DEV) {
        throw new Error(`An issue caution is already registered under "${id}".`);
      }
      console.warn(`[IssueCautionRegistry] Re-registering "${id}". Expected during hot reload.`);
    }

    this.#cautions.set(id, caution);
  }

  /**
   * The cautions that apply to the markups an issue would lock, each with how
   * many it applies to and what to say, in registration order. One that
   * applies to none is left out. One that throws is left out too, with a
   * warning: a buggy caution must not take the question down, because the
   * question is the last thing standing between the user and a permanent act.
   *
   * @param {import('../annotations/Annotation').Annotation[]} annotations
   * @returns {RaisedCaution[]}
   */
  static cautionsFor(annotations) {
    const raised = [];
    for (const caution of this.#cautions.values()) {
      try {
        const count = annotations.filter((annotation) => caution.appliesTo(annotation) === true).length;
        if (count > 0) {
          const { headline, detail } = caution.describe(count);
          raised.push({ id: caution.getId(), count, headline, detail });
        }
      } catch (error) {
        console.warn(`[IssueCautionRegistry] "${caution.getId()}" failed; leaving it out.`, error);
      }
    }
    return raised;
  }

  /** @returns {IssueCaution[]} */
  static all() {
    return [...this.#cautions.values()];
  }
}
